import type {
  CatalogSearchEngineStats,
  ICatalogSearchEngine,
  SearchIndexDocument,
} from '../abstractions/catalogSearchEngine';
import type { IClock } from '../abstractions/IClock';
import type { ISearchNormalizer } from '../abstractions/searchNormalizer';
import { defaultSearchNormalizer } from './searchNormalizer';

const DIGIT_ONLY_REGEX = /^\d+$/;
const MAX_PREFIX_TOKEN_MATCHES = 250;

function isIndexableToken(token: string): boolean {
  return token.length >= 2 || DIGIT_ONLY_REGEX.test(token);
}

function extractDocumentTokens(
  doc: SearchIndexDocument,
  normalizer: ISearchNormalizer,
): Set<string> {
  const combinedRaw =
    doc.searchText && doc.searchText.trim().length > 0
      ? `${doc.title ?? ''} ${doc.summary ?? ''} ${doc.searchText}`
      : `${doc.title ?? ''} ${doc.summary ?? ''}`;

  const normalized = normalizer.normalize(combinedRaw);
  const tokens = new Set<string>();
  if (!normalized) {
    return tokens;
  }

  const rawWords = normalized.split(' ');
  for (let i = 0; i < rawWords.length; i += 1) {
    const word = rawWords[i];
    if (!word) {
      continue;
    }
    if (isIndexableToken(word)) {
      tokens.add(word);
    }
    // Index joined form for Persian می / نمی prefixes so spaced and joined queries unify in O(1)
    if ((word === 'می' || word === 'نمی') && i + 1 < rawWords.length) {
      const nextWord = rawWords[i + 1];
      if (nextWord && nextWord.length >= 2) {
        tokens.add(`${word}${nextWord}`);
      }
    }
  }

  return tokens;
}

function lowerBound(sortedList: readonly string[], target: string): number {
  let lo = 0;
  let hi = sortedList.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (sortedList[mid] < target) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo;
}

export class LocalInvertedSearchIndex implements ICatalogSearchEngine {
  public readonly engineKind = 'local_inverted_index' as const;

  private readonly normalizer: ISearchNormalizer;
  private readonly clock?: IClock;
  private readonly tokenToDocIds = new Map<string, Set<number>>();
  private readonly docToTokens = new Map<number, Set<string>>();
  private sortedTokens: string[] = [];
  private isVocabDirty = false;
  private lastBuiltAt: string | null = null;

  constructor(normalizer: ISearchNormalizer = defaultSearchNormalizer, clock?: IClock) {
    this.normalizer = normalizer;
    this.clock = clock;
  }

  private nowIso(): string {
    return this.clock ? this.clock.nowUtcIso() : new Date().toISOString();
  }

  private ensureSortedVocabulary(): void {
    if (!this.isVocabDirty) {
      return;
    }
    this.sortedTokens = Array.from(this.tokenToDocIds.keys()).sort();
    this.isVocabDirty = false;
  }

  public rebuildIndex(documents: readonly SearchIndexDocument[]): void {
    this.tokenToDocIds.clear();
    this.docToTokens.clear();

    for (let i = 0; i < documents.length; i += 1) {
      const doc = documents[i];
      if (!Number.isInteger(doc.contentId) || doc.contentId <= 0) {
        continue;
      }
      const tokens = extractDocumentTokens(doc, this.normalizer);
      this.docToTokens.set(doc.contentId, tokens);
      for (const token of tokens) {
        let posting = this.tokenToDocIds.get(token);
        if (!posting) {
          posting = new Set<number>();
          this.tokenToDocIds.set(token, posting);
        }
        posting.add(doc.contentId);
      }
    }

    this.isVocabDirty = true;
    this.lastBuiltAt = this.nowIso();
  }

  public upsertDocument(doc: SearchIndexDocument): void {
    if (!Number.isInteger(doc.contentId) || doc.contentId <= 0) {
      return;
    }
    this.removeDocument(doc.contentId);

    const tokens = extractDocumentTokens(doc, this.normalizer);
    this.docToTokens.set(doc.contentId, tokens);
    for (const token of tokens) {
      let posting = this.tokenToDocIds.get(token);
      if (!posting) {
        posting = new Set<number>();
        this.tokenToDocIds.set(token, posting);
        this.isVocabDirty = true;
      }
      posting.add(doc.contentId);
    }

    this.lastBuiltAt = this.nowIso();
  }

  public removeDocument(contentId: number): void {
    const existingTokens = this.docToTokens.get(contentId);
    if (!existingTokens) {
      return;
    }
    for (const token of existingTokens) {
      const posting = this.tokenToDocIds.get(token);
      if (posting) {
        posting.delete(contentId);
        if (posting.size === 0) {
          this.tokenToDocIds.delete(token);
          this.isVocabDirty = true;
        }
      }
    }
    this.docToTokens.delete(contentId);
  }

  public searchIds(normalizedQuery: string): Set<number> | null {
    const normalized = this.normalizer.normalize(normalizedQuery ?? '');
    if (!normalized) {
      return null;
    }

    const queryTokens = normalized
      .split(' ')
      .filter((token) => token.length > 0 && isIndexableToken(token));

    if (queryTokens.length === 0) {
      return null;
    }

    this.ensureSortedVocabulary();

    const perTokenMatches: Set<number>[] = [];

    for (let i = 0; i < queryTokens.length; i += 1) {
      const prefix = queryTokens[i];
      const startIndex = lowerBound(this.sortedTokens, prefix);

      let matchedSet: Set<number> | null = null;
      let prefixTokenCount = 0;

      for (
        let idx = startIndex;
        idx < this.sortedTokens.length && prefixTokenCount < MAX_PREFIX_TOKEN_MATCHES;
        idx += 1
      ) {
        const vocabToken = this.sortedTokens[idx];
        if (!vocabToken.startsWith(prefix)) {
          break;
        }
        prefixTokenCount += 1;
        const posting = this.tokenToDocIds.get(vocabToken);
        if (!posting || posting.size === 0) {
          continue;
        }
        if (matchedSet === null) {
          matchedSet = new Set<number>(posting);
        } else {
          for (const docId of posting) {
            matchedSet.add(docId);
          }
        }
      }

      if (!matchedSet || matchedSet.size === 0) {
        return new Set<number>();
      }
      perTokenMatches.push(matchedSet);
    }

    if (perTokenMatches.length === 1) {
      return perTokenMatches[0];
    }

    // Intersect smallest posting set first for optimal multi-token AND performance
    perTokenMatches.sort((a, b) => a.size - b.size);
    const result = new Set<number>();
    const smallest = perTokenMatches[0];

    for (const docId of smallest) {
      let matchesAll = true;
      for (let i = 1; i < perTokenMatches.length; i += 1) {
        if (!perTokenMatches[i].has(docId)) {
          matchesAll = false;
          break;
        }
      }
      if (matchesAll) {
        result.add(docId);
      }
    }

    return result;
  }

  public searchIdsWithExpandedGroups(
    expandedGroups: readonly (readonly string[])[],
  ): Set<number> | null {
    if (!expandedGroups || expandedGroups.length === 0) {
      return null;
    }

    const groupMatchSets: Set<number>[] = [];

    for (let g = 0; g < expandedGroups.length; g += 1) {
      const alternatives = expandedGroups[g];
      if (!alternatives || alternatives.length === 0) {
        continue;
      }

      let hasIndexableAlternative = false;
      const groupUnion = new Set<number>();

      for (let a = 0; a < alternatives.length; a += 1) {
        const phraseMatches = this.searchIds(alternatives[a]);
        if (phraseMatches === null) {
          continue;
        }
        hasIndexableAlternative = true;
        for (const docId of phraseMatches) {
          groupUnion.add(docId);
        }
      }

      if (!hasIndexableAlternative) {
        continue;
      }
      if (groupUnion.size === 0) {
        return new Set<number>();
      }
      groupMatchSets.push(groupUnion);
    }

    if (groupMatchSets.length === 0) {
      return null;
    }
    if (groupMatchSets.length === 1) {
      return groupMatchSets[0];
    }

    groupMatchSets.sort((a, b) => a.size - b.size);
    const result = new Set<number>();
    const smallest = groupMatchSets[0];

    for (const docId of smallest) {
      let matchesAll = true;
      for (let i = 1; i < groupMatchSets.length; i += 1) {
        if (!groupMatchSets[i].has(docId)) {
          matchesAll = false;
          break;
        }
      }
      if (matchesAll) {
        result.add(docId);
      }
    }

    return result;
  }

  public getStats(): CatalogSearchEngineStats {
    return {
      documentCount: this.docToTokens.size,
      tokenCount: this.tokenToDocIds.size,
      lastBuiltAt: this.lastBuiltAt,
    };
  }
}
