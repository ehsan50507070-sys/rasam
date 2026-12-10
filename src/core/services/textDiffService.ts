import type {
  ContentRevision,
  ContentRevisionSourceSnapshot,
} from '../domain/revisions';

export type TextDiffSegmentType = 'equal' | 'added' | 'removed';

export interface TextDiffSegment {
  type: TextDiffSegmentType;
  text: string;
}

export interface TextDiffResult {
  segments: TextDiffSegment[];
  addedCount: number;
  removedCount: number;
  hasChanges: boolean;
  mode: 'word' | 'line';
}

export type MetadataChangeField =
  | 'format'
  | 'languageCode'
  | 'isFeatured'
  | 'readWatchMinutes'
  | 'thumbnailKey'
  | 'statusAtSnapshot'
  | 'sources'
  | 'topicIds'
  | 'tagIds'
  | 'personIds'
  | 'ageGroupIds';

export interface ContentRevisionMetadataChange {
  field: MetadataChangeField;
  before: string;
  after: string;
}

export interface ContentRevisionComparison {
  titleDiff: TextDiffResult;
  summaryDiff: TextDiffResult;
  bodyDiff: TextDiffResult;
  metadataChanges: ContentRevisionMetadataChange[];
}

const WORD_DIFF_MAX_COMBINED_TOKENS = 1200;
const LINE_LCS_MAX_COMBINED_LINES = 1600;

function decodeBasicHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&zwnj;/gi, '\u200c')
    .replace(/&zwj;/gi, '\u200d')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&')
    .replace(/&#(\d+);/g, (_match, dec: string) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_match, hex: string) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    });
}

/**
 * Safely converts sanitized block HTML into clean, readable plain-text lines
 * without any DOM dependency so it runs identically in browsers and Node tests.
 */
export function htmlToReadableLines(html: string | null | undefined): string {
  if (typeof html !== 'string' || html.trim().length === 0) {
    return '';
  }

  const strippedDangerous = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, '')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, '');

  const withBreaks = strippedDangerous
    .replace(/\r\n?/g, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<hr\s*\/?>/gi, '\n---\n')
    .replace(/<li\b[^>]*>/gi, '\n• ')
    .replace(/<\/(p|div|h1|h2|h3|h4|h5|h6|li|blockquote|pre|ul|ol|tr)>/gi, '\n')
    .replace(/<(p|div|h1|h2|h3|h4|h5|h6|blockquote|pre)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '');

  const decoded = decodeBasicHtmlEntities(withBreaks);

  return decoded
    .split('\n')
    .map((line) => line.replace(/[ \t]{2,}/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function tokenizeWordsPreservingWhitespace(text: string): string[] {
  if (!text) {
    return [];
  }
  return text.match(/\S+|\s+/g) ?? [];
}

function tokenizeLinesPreservingNewlines(text: string): string[] {
  if (!text) {
    return [];
  }
  const rawLines = text.split('\n');
  return rawLines.map((line, index) =>
    index < rawLines.length - 1 ? `${line}\n` : line,
  );
}

function mergeAdjacentSegments(segments: TextDiffSegment[]): TextDiffSegment[] {
  if (segments.length <= 1) {
    return segments;
  }
  const merged: TextDiffSegment[] = [];
  for (const seg of segments) {
    if (!seg.text) {
      continue;
    }
    const prev = merged[merged.length - 1];
    if (prev && prev.type === seg.type) {
      prev.text += seg.text;
    } else {
      merged.push({ type: seg.type, text: seg.text });
    }
  }
  return merged;
}

function runLcsTokenDiff(
  a: readonly string[],
  b: readonly string[],
  mode: 'word' | 'line',
): TextDiffResult {
  // Trim common prefix & suffix first to keep DP matrix tiny
  let prefixLen = 0;
  const minLen = Math.min(a.length, b.length);
  while (prefixLen < minLen && a[prefixLen] === b[prefixLen]) {
    prefixLen += 1;
  }

  let suffixLen = 0;
  while (
    suffixLen < minLen - prefixLen &&
    a[a.length - 1 - suffixLen] === b[b.length - 1 - suffixLen]
  ) {
    suffixLen += 1;
  }

  const midA = a.slice(prefixLen, a.length - suffixLen);
  const midB = b.slice(prefixLen, b.length - suffixLen);

  const rawSegments: TextDiffSegment[] = [];
  if (prefixLen > 0) {
    rawSegments.push({ type: 'equal', text: a.slice(0, prefixLen).join('') });
  }

  let addedCount = 0;
  let removedCount = 0;

  const countToken = (token: string): number => {
    if (mode === 'word') {
      return token.trim().length > 0 ? 1 : 0;
    }
    return token.replace(/\n/g, '').trim().length > 0 ? 1 : 0;
  };

  if (midA.length === 0 && midB.length === 0) {
    // Identical
  } else if (midA.length === 0) {
    for (const tok of midB) {
      rawSegments.push({ type: 'added', text: tok });
      addedCount += countToken(tok);
    }
  } else if (midB.length === 0) {
    for (const tok of midA) {
      rawSegments.push({ type: 'removed', text: tok });
      removedCount += countToken(tok);
    }
  } else if (midA.length + midB.length > LINE_LCS_MAX_COMBINED_LINES) {
    // Safety cap for exceptionally huge documents to guarantee zero main-thread freeze
    for (const tok of midA) {
      rawSegments.push({ type: 'removed', text: tok });
      removedCount += countToken(tok);
    }
    for (const tok of midB) {
      rawSegments.push({ type: 'added', text: tok });
      addedCount += countToken(tok);
    }
  } else {
    const m = midA.length;
    const n = midB.length;
    const cols = n + 1;
    const dp = new Uint32Array((m + 1) * cols);

    for (let i = m - 1; i >= 0; i -= 1) {
      const rowOffset = i * cols;
      const nextRowOffset = (i + 1) * cols;
      const tokA = midA[i];
      for (let j = n - 1; j >= 0; j -= 1) {
        if (tokA === midB[j]) {
          dp[rowOffset + j] = dp[nextRowOffset + j + 1] + 1;
        } else {
          const down = dp[nextRowOffset + j];
          const right = dp[rowOffset + j + 1];
          dp[rowOffset + j] = down >= right ? down : right;
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (midA[i] === midB[j]) {
        rawSegments.push({ type: 'equal', text: midA[i] });
        i += 1;
        j += 1;
      } else if (dp[(i + 1) * cols + j] >= dp[i * cols + (j + 1)]) {
        rawSegments.push({ type: 'removed', text: midA[i] });
        removedCount += countToken(midA[i]);
        i += 1;
      } else {
        rawSegments.push({ type: 'added', text: midB[j] });
        addedCount += countToken(midB[j]);
        j += 1;
      }
    }
    while (i < m) {
      rawSegments.push({ type: 'removed', text: midA[i] });
      removedCount += countToken(midA[i]);
      i += 1;
    }
    while (j < n) {
      rawSegments.push({ type: 'added', text: midB[j] });
      addedCount += countToken(midB[j]);
      j += 1;
    }
  }

  if (suffixLen > 0) {
    rawSegments.push({
      type: 'equal',
      text: a.slice(a.length - suffixLen).join(''),
    });
  }

  const merged = mergeAdjacentSegments(rawSegments);
  const hasChanges = merged.some((seg) => seg.type !== 'equal');

  return {
    segments: merged,
    addedCount,
    removedCount,
    hasChanges,
    mode,
  };
}

/**
 * Pure-TypeScript LCS diff. Uses word-level mode up to 1,200 combined tokens,
 * and automatically switches to line-level mode for longer articles.
 */
export function computeTextDiff(
  beforeText: string,
  afterText: string,
): TextDiffResult {
  const safeBefore = (beforeText ?? '').replace(/\r\n?/g, '\n');
  const safeAfter = (afterText ?? '').replace(/\r\n?/g, '\n');

  const beforeWords = tokenizeWordsPreservingWhitespace(safeBefore);
  const afterWords = tokenizeWordsPreservingWhitespace(safeAfter);

  if (beforeWords.length + afterWords.length <= WORD_DIFF_MAX_COMBINED_TOKENS) {
    return runLcsTokenDiff(beforeWords, afterWords, 'word');
  }

  const beforeLines = tokenizeLinesPreservingNewlines(safeBefore);
  const afterLines = tokenizeLinesPreservingNewlines(safeAfter);
  return runLcsTokenDiff(beforeLines, afterLines, 'line');
}

function normalizeSortedIds(ids: readonly number[] | null | undefined): string {
  if (!Array.isArray(ids) || ids.length === 0) {
    return '[]';
  }
  return JSON.stringify([...ids].sort((a, b) => a - b));
}

function formatIdsDisplay(ids: readonly number[] | null | undefined): string {
  if (!Array.isArray(ids) || ids.length === 0) {
    return '0';
  }
  const sorted = [...ids].sort((a, b) => a - b);
  return `${sorted.length} (#${sorted.join(', #')})`;
}

function parseSourcesForDisplay(json: string): ContentRevisionSourceSnapshot[] {
  try {
    const parsed: unknown = JSON.parse(json);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed
      .filter(
        (item): item is ContentRevisionSourceSnapshot =>
          Boolean(item) && typeof item === 'object' && typeof (item as { title?: unknown }).title === 'string',
      )
      .map((item, idx) => ({
        title: item.title,
        url: typeof item.url === 'string' ? item.url : null,
        note: typeof item.note === 'string' ? item.note : null,
        sortOrder: typeof item.sortOrder === 'number' ? item.sortOrder : idx,
      }));
  } catch {
    return [];
  }
}

export function compareContentRevisions(
  fromRev: ContentRevision,
  toRev: ContentRevision,
): ContentRevisionComparison {
  const titleDiff = computeTextDiff(fromRev.title, toRev.title);
  const summaryDiff = computeTextDiff(fromRev.summary, toRev.summary);
  const bodyDiff = computeTextDiff(
    htmlToReadableLines(fromRev.body),
    htmlToReadableLines(toRev.body),
  );

  const metadataChanges: ContentRevisionMetadataChange[] = [];

  if (fromRev.format !== toRev.format) {
    metadataChanges.push({
      field: 'format',
      before: fromRev.format,
      after: toRev.format,
    });
  }

  if (fromRev.languageCode !== toRev.languageCode) {
    metadataChanges.push({
      field: 'languageCode',
      before: fromRev.languageCode,
      after: toRev.languageCode,
    });
  }

  if (fromRev.isFeatured !== toRev.isFeatured) {
    metadataChanges.push({
      field: 'isFeatured',
      before: String(fromRev.isFeatured),
      after: String(toRev.isFeatured),
    });
  }

  if (fromRev.readWatchMinutes !== toRev.readWatchMinutes) {
    metadataChanges.push({
      field: 'readWatchMinutes',
      before: fromRev.readWatchMinutes === null ? '-' : String(fromRev.readWatchMinutes),
      after: toRev.readWatchMinutes === null ? '-' : String(toRev.readWatchMinutes),
    });
  }

  if ((fromRev.thumbnailKey ?? null) !== (toRev.thumbnailKey ?? null)) {
    metadataChanges.push({
      field: 'thumbnailKey',
      before: fromRev.thumbnailKey ?? '-',
      after: toRev.thumbnailKey ?? '-',
    });
  }

  if (fromRev.statusAtSnapshot !== toRev.statusAtSnapshot) {
    metadataChanges.push({
      field: 'statusAtSnapshot',
      before: String(fromRev.statusAtSnapshot),
      after: String(toRev.statusAtSnapshot),
    });
  }

  const fromSources = parseSourcesForDisplay(fromRev.sourcesSnapshotJson);
  const toSources = parseSourcesForDisplay(toRev.sourcesSnapshotJson);
  if (JSON.stringify(fromSources) !== JSON.stringify(toSources)) {
    metadataChanges.push({
      field: 'sources',
      before:
        fromSources.length === 0
          ? '0'
          : `${fromSources.length} (${fromSources.map((s) => s.title).join('، ')})`,
      after:
        toSources.length === 0
          ? '0'
          : `${toSources.length} (${toSources.map((s) => s.title).join('، ')})`,
    });
  }

  if (normalizeSortedIds(fromRev.topicIds) !== normalizeSortedIds(toRev.topicIds)) {
    metadataChanges.push({
      field: 'topicIds',
      before: formatIdsDisplay(fromRev.topicIds),
      after: formatIdsDisplay(toRev.topicIds),
    });
  }

  if (normalizeSortedIds(fromRev.tagIds) !== normalizeSortedIds(toRev.tagIds)) {
    metadataChanges.push({
      field: 'tagIds',
      before: formatIdsDisplay(fromRev.tagIds),
      after: formatIdsDisplay(toRev.tagIds),
    });
  }

  if (normalizeSortedIds(fromRev.personIds) !== normalizeSortedIds(toRev.personIds)) {
    metadataChanges.push({
      field: 'personIds',
      before: formatIdsDisplay(fromRev.personIds),
      after: formatIdsDisplay(toRev.personIds),
    });
  }

  if (normalizeSortedIds(fromRev.ageGroupIds) !== normalizeSortedIds(toRev.ageGroupIds)) {
    metadataChanges.push({
      field: 'ageGroupIds',
      before: formatIdsDisplay(fromRev.ageGroupIds),
      after: formatIdsDisplay(toRev.ageGroupIds),
    });
  }

  return {
    titleDiff,
    summaryDiff,
    bodyDiff,
    metadataChanges,
  };
}
