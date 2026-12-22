import type { IContentRepository } from '../abstractions/contentRepository';
import type { ITaxonomyRepository } from '../abstractions/taxonomyRepository';
import {
  ContentStatus,
  isContentSoftDeleted,
  type ContentItem,
} from '../domain/content';
import {
  expandAgeGroupIdsWithLegacyAlias,
  normalizeToCanonicalAgeKey,
  type AgeGroup,
  type Topic,
} from '../domain/taxonomy';
import { getCanonicalAgeKeysForContent } from './ageRuleService';
import { SearchNormalizer } from './searchNormalizer';

export interface RecommendationContentSnapshot {
  item: ContentItem;
  topicIds: readonly number[];
  tagIds: readonly number[];
  personIds: readonly number[];
  ageGroupIds: readonly number[];
}

export interface RelatedTopicSuggestion {
  topic: Topic;
  score: number;
  contentCount: number;
  reason: 'tree' | 'cooccurrence';
}

export interface SeeAlsoRecommendationItem {
  item: ContentItem;
  ageGroupIds: number[];
  primaryTopicName: string | null;
  routeHash: string;
  score: number;
}

export interface RelatedTopicsQueryInput {
  selectedTopicIds?: readonly number[];
  searchQuery?: string;
  activeAgeGroup?: AgeGroup | null;
  selectedAgeGroupIds?: readonly number[];
  limit?: number;
}

export interface SeeAlsoQueryInput {
  currentContentId: number;
  activeAgeGroup?: AgeGroup | null;
  selectedAgeGroupIds?: readonly number[];
  locale?: 'fa' | 'en';
  limit?: number;
}

export const MIN_TOPIC_AUTOCOMPLETE_CHARS = 2;

export type TopicAutocompleteMatchType =
  | 'starts_with'
  | 'word_starts_with'
  | 'includes'
  | 'related';

export interface TopicAutocompleteItem {
  topic: Topic;
  title: string;
  parentTitle: string | null;
  publishedCount: number;
  matchType: TopicAutocompleteMatchType;
  score: number;
}

export interface TopicAutocompleteQueryInput {
  query: string;
  activeAgeGroup?: AgeGroup | null;
  selectedAgeGroupIds?: readonly number[];
  language?: 'fa' | 'en';
  maxDirect?: number;
  maxRelated?: number;
}

export interface TopicAutocompleteResult {
  normalizedQuery: string;
  directMatches: TopicAutocompleteItem[];
  relatedSuggestions: TopicAutocompleteItem[];
}

/**
 * Backend-ready Strategy interface so local IndexedDB similarity can later be
 * swapped transparently for an API / vector-search backend provider.
 */
export interface IRecommendationProvider {
  getRelatedTopics(input: RelatedTopicsQueryInput): Promise<RelatedTopicSuggestion[]>;
  getSeeAlsoRecommendations(input: SeeAlsoQueryInput): Promise<SeeAlsoRecommendationItem[]>;
  suggestTopicsForQuery(input: TopicAutocompleteQueryInput): Promise<TopicAutocompleteResult>;
}

function getChildAgeGroupIdSet(
  allAgeGroups: readonly AgeGroup[],
  activeAgeGroup?: AgeGroup | null,
): Set<number> {
  const ids = new Set<number>();
  for (const group of allAgeGroups) {
    if (normalizeToCanonicalAgeKey(group.key) === 'child') {
      ids.add(group.id);
    }
  }
  if (activeAgeGroup && normalizeToCanonicalAgeKey(activeAgeGroup.key) === 'child') {
    ids.add(activeAgeGroup.id);
  }
  return ids;
}

function buildDescendantTopicMap(topics: readonly Topic[]): Map<number, Set<number>> {
  const childrenByParent = new Map<number, number[]>();
  for (const topic of topics) {
    if (topic.parentId !== null) {
      const list = childrenByParent.get(topic.parentId) ?? [];
      list.push(topic.id);
      childrenByParent.set(topic.parentId, list);
    }
  }

  const descendantsMap = new Map<number, Set<number>>();
  for (const topic of topics) {
    const visited = new Set<number>([topic.id]);
    const stack = [topic.id];
    while (stack.length > 0) {
      const current = stack.pop()!;
      const children = childrenByParent.get(current) ?? [];
      for (const childId of children) {
        if (!visited.has(childId)) {
          visited.add(childId);
          stack.push(childId);
        }
      }
    }
    descendantsMap.set(topic.id, visited);
  }
  return descendantsMap;
}

function isSnapshotAllowedForRelatedTopics(
  snapshot: RecommendationContentSnapshot,
  allAgeGroups: readonly AgeGroup[],
  activeAgeGroup: AgeGroup | null | undefined,
  selectedAgeGroupIds: readonly number[] | undefined,
): boolean {
  if (snapshot.item.status !== ContentStatus.Published || isContentSoftDeleted(snapshot.item)) {
    return false;
  }

  const childIds = getChildAgeGroupIdSet(allAgeGroups, activeAgeGroup);

  if (selectedAgeGroupIds && selectedAgeGroupIds.length > 0) {
    const expanded = new Set<number>(
      expandAgeGroupIdsWithLegacyAlias(selectedAgeGroupIds, allAgeGroups),
    );
    return snapshot.ageGroupIds.some((id) => expanded.has(id));
  }

  if (activeAgeGroup && normalizeToCanonicalAgeKey(activeAgeGroup.key) === 'child') {
    return snapshot.ageGroupIds.some((id) => childIds.has(id));
  }

  return true;
}

/**
 * Pure algorithm computing 3–6 clickable related topics for Search & Content Bank.
 * Rules:
 * 1. Combines topic tree hierarchy (children, parent, siblings) + content/tag co-occurrence.
 * 2. Strict anti-dead-end: excludes any topic with 0 eligible published items in the active age filter.
 * 3. Strict child zero-leak: in child mode, only topics with child-eligible published content are counted.
 */
export function computeRelatedTopics(params: {
  topics: readonly Topic[];
  snapshots: readonly RecommendationContentSnapshot[];
  allAgeGroups: readonly AgeGroup[];
  selectedTopicIds?: readonly number[];
  searchQuery?: string;
  activeAgeGroup?: AgeGroup | null;
  selectedAgeGroupIds?: readonly number[];
  normalizer?: SearchNormalizer;
  limit?: number;
}): RelatedTopicSuggestion[] {
  const {
    topics,
    snapshots,
    allAgeGroups,
    selectedTopicIds = [],
    searchQuery = '',
    activeAgeGroup = null,
    selectedAgeGroupIds = [],
    normalizer = new SearchNormalizer(),
    limit = 6,
  } = params;

  const maxResults = Math.max(1, Math.min(6, Math.floor(limit)));
  const activeTopics = topics.filter((t) => t.isActive);
  if (activeTopics.length === 0) {
    return [];
  }

  const eligibleSnapshots = snapshots.filter((snap) =>
    isSnapshotAllowedForRelatedTopics(snap, allAgeGroups, activeAgeGroup, selectedAgeGroupIds),
  );
  if (eligibleSnapshots.length === 0) {
    return [];
  }

  const topicById = new Map<number, Topic>(activeTopics.map((t) => [t.id, t]));
  const descendantsByTopic = buildDescendantTopicMap(activeTopics);

  // Compute eligible content count per topic (including descendants, matching catalog tree filter)
  const contentCountByTopic = new Map<number, number>();
  for (const topic of activeTopics) {
    const branchIds = descendantsByTopic.get(topic.id) ?? new Set<number>([topic.id]);
    let count = 0;
    for (const snap of eligibleSnapshots) {
      if (snap.topicIds.some((tid) => branchIds.has(tid))) {
        count += 1;
      }
    }
    contentCountByTopic.set(topic.id, count);
  }

  const selectedSet = new Set<number>(selectedTopicIds.filter((id) => topicById.has(id)));
  const seedTopicIds = new Set<number>(selectedSet);

  // If no explicit topic filter is selected, infer seeds from search query
  const normalizedQuery = normalizer.normalize(searchQuery);
  if (seedTopicIds.size === 0 && normalizedQuery.length >= 2) {
    const queryTokens = normalizedQuery.split(' ').filter((tok) => tok.length >= 2);
    for (const topic of activeTopics) {
      const normName = normalizer.normalize(topic.name);
      const normSlug = normalizer.normalize(topic.slug);
      if (
        normName.includes(normalizedQuery) ||
        normSlug.includes(normalizedQuery) ||
        (queryTokens.length > 0 && queryTokens.every((tok) => normName.includes(tok)))
      ) {
        seedTopicIds.add(topic.id);
      }
    }

    // Also inspect top matching content items to discover seed topics
    if (seedTopicIds.size < 2) {
      for (const snap of eligibleSnapshots) {
        const haystack =
          snap.item.searchText ||
          normalizer.normalize(`${snap.item.title} ${snap.item.summary}`);
        if (haystack.includes(normalizedQuery)) {
          for (const tid of snap.topicIds) {
            if (topicById.has(tid)) {
              seedTopicIds.add(tid);
            }
          }
        }
      }
    }
  }

  if (seedTopicIds.size === 0) {
    return [];
  }

  const scoreByTopic = new Map<number, { score: number; reason: 'tree' | 'cooccurrence' }>();
  const addScore = (topicId: number, points: number, reason: 'tree' | 'cooccurrence') => {
    if (selectedSet.has(topicId)) {
      return;
    }
    if (!topicById.has(topicId)) {
      return;
    }
    if ((contentCountByTopic.get(topicId) ?? 0) <= 0) {
      return;
    }
    const prev = scoreByTopic.get(topicId);
    if (!prev) {
      scoreByTopic.set(topicId, { score: points, reason });
    } else {
      scoreByTopic.set(topicId, {
        score: prev.score + points,
        reason: prev.reason === 'tree' || reason === 'tree' ? 'tree' : 'cooccurrence',
      });
    }
  };

  // 1. Tree-family scoring (direct children, direct parent, siblings)
  for (const seedId of seedTopicIds) {
    const seed = topicById.get(seedId);
    if (!seed) {
      continue;
    }

    // Direct parent
    if (seed.parentId !== null && !selectedSet.has(seed.parentId)) {
      addScore(seed.parentId, 5, 'tree');
    }

    for (const candidate of activeTopics) {
      if (candidate.id === seedId || selectedSet.has(candidate.id)) {
        continue;
      }
      if (candidate.parentId === seedId) {
        // Direct child
        addScore(candidate.id, 6, 'tree');
      } else if (seed.parentId !== null && candidate.parentId === seed.parentId) {
        // Sibling
        addScore(candidate.id, 4, 'tree');
      }
    }

    // If seed came from a search query (not selected), include the matched topic itself as a strong chip
    if (!selectedSet.has(seedId)) {
      addScore(seedId, 7, 'tree');
    }
  }

  // 2. Co-occurrence scoring across eligible published content & shared tags
  const seedBranchIds = new Set<number>();
  for (const seedId of seedTopicIds) {
    const branch = descendantsByTopic.get(seedId);
    if (branch) {
      for (const id of branch) {
        seedBranchIds.add(id);
      }
    } else {
      seedBranchIds.add(seedId);
    }
  }

  const seedTagIds = new Set<number>();
  for (const snap of eligibleSnapshots) {
    const inSeed = snap.topicIds.some((tid) => seedBranchIds.has(tid));
    if (!inSeed) {
      continue;
    }
    for (const tid of snap.topicIds) {
      if (!seedTopicIds.has(tid)) {
        addScore(tid, 3, 'cooccurrence');
      }
    }
    for (const tagId of snap.tagIds) {
      seedTagIds.add(tagId);
    }
  }

  if (seedTagIds.size > 0) {
    for (const snap of eligibleSnapshots) {
      const sharesTag = snap.tagIds.some((tagId) => seedTagIds.has(tagId));
      if (!sharesTag) {
        continue;
      }
      for (const tid of snap.topicIds) {
        if (!seedTopicIds.has(tid)) {
          addScore(tid, 1, 'cooccurrence');
        }
      }
    }
  }

  const ranked: RelatedTopicSuggestion[] = [];
  for (const [topicId, info] of scoreByTopic.entries()) {
    const topic = topicById.get(topicId);
    const contentCount = contentCountByTopic.get(topicId) ?? 0;
    if (!topic || contentCount <= 0 || info.score <= 0) {
      continue;
    }
    ranked.push({
      topic,
      score: info.score,
      contentCount,
      reason: info.reason,
    });
  }

  ranked.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    if (b.contentCount !== a.contentCount) {
      return b.contentCount - a.contentCount;
    }
    if (a.topic.sortOrder !== b.topic.sortOrder) {
      return a.topic.sortOrder - b.topic.sortOrder;
    }
    return a.topic.id - b.topic.id;
  });

  return ranked.slice(0, maxResults);
}

function evaluateTopicTextMatch(
  normalizedText: string,
  normalizedQuery: string,
  compactQuery: string,
  queryTokens: readonly string[],
  tierOffset: number,
): { matchType: 'starts_with' | 'word_starts_with' | 'includes'; score: number } | null {
  if (!normalizedText) {
    return null;
  }

  const compactText = normalizedText.replace(/\s+/g, '');

  if (
    normalizedText.startsWith(normalizedQuery) ||
    (compactQuery.length >= MIN_TOPIC_AUTOCOMPLETE_CHARS &&
      compactText.startsWith(compactQuery))
  ) {
    return { matchType: 'starts_with', score: 300 - tierOffset };
  }

  const words = normalizedText.split(' ').filter((w) => w.length > 0);
  if (
    words.some((word) => word.startsWith(normalizedQuery)) ||
    (queryTokens.length > 1 &&
      queryTokens.every(
        (tok) => words.some((word) => word.startsWith(tok)) || normalizedText.includes(tok),
      ) &&
      words.some((word) => word.startsWith(queryTokens[0])))
  ) {
    return { matchType: 'word_starts_with', score: 220 - tierOffset };
  }

  if (
    normalizedText.includes(normalizedQuery) ||
    (compactQuery.length >= MIN_TOPIC_AUTOCOMPLETE_CHARS &&
      compactText.includes(compactQuery))
  ) {
    return { matchType: 'includes', score: 140 - tierOffset };
  }

  if (
    queryTokens.length > 1 &&
    queryTokens.every((tok) => normalizedText.includes(tok) || compactText.includes(tok))
  ) {
    return { matchType: 'includes', score: 120 - tierOffset };
  }

  return null;
}

/**
 * Pure Search Autocomplete engine for live topic suggestions while typing (>= 2 normalized chars).
 * Guarantees:
 * 1. Returns empty arrays whenever trimmed/normalized query has < 2 characters.
 * 2. Splits results cleanly into `directMatches` (startsWith > word-start > includes)
 *    and `relatedSuggestions` (tree family + content/tag co-occurrence) with zero duplicates.
 * 3. Anti-dead-end: only topics with publishedCount >= 1 in the active age filter are suggested.
 * 4. Strict child zero-leak: when activeAgeGroup is 'child', only topics containing at least
 *    one Published, non-deleted content explicitly tagged with 'child' can ever be suggested.
 */
export function computeTopicSuggestionsForQuery(params: {
  query: string;
  topics: readonly Topic[];
  snapshots: readonly RecommendationContentSnapshot[];
  allAgeGroups: readonly AgeGroup[];
  activeAgeGroup?: AgeGroup | null;
  selectedAgeGroupIds?: readonly number[];
  language?: 'fa' | 'en';
  normalizer?: SearchNormalizer;
  maxDirect?: number;
  maxRelated?: number;
}): TopicAutocompleteResult {
  const {
    query,
    topics,
    snapshots,
    allAgeGroups,
    activeAgeGroup = null,
    selectedAgeGroupIds = [],
    normalizer = new SearchNormalizer(),
    maxDirect = 5,
    maxRelated = 4,
  } = params;

  const trimmed = (query ?? '').trim();
  const normalizedQuery = normalizer.normalize(trimmed);
  const compactQuery = normalizedQuery.replace(/\s+/g, '');

  if (
    normalizedQuery.length < MIN_TOPIC_AUTOCOMPLETE_CHARS ||
    compactQuery.length < MIN_TOPIC_AUTOCOMPLETE_CHARS
  ) {
    return {
      normalizedQuery: '',
      directMatches: [],
      relatedSuggestions: [],
    };
  }

  const directLimit = Math.max(0, Math.min(10, Math.floor(maxDirect)));
  const relatedLimit = Math.max(0, Math.min(10, Math.floor(maxRelated)));

  const activeTopics = topics.filter((t) => t.isActive);
  if (activeTopics.length === 0) {
    return { normalizedQuery, directMatches: [], relatedSuggestions: [] };
  }

  const eligibleSnapshots = snapshots.filter((snap) =>
    isSnapshotAllowedForRelatedTopics(snap, allAgeGroups, activeAgeGroup, selectedAgeGroupIds),
  );
  if (eligibleSnapshots.length === 0) {
    return { normalizedQuery, directMatches: [], relatedSuggestions: [] };
  }

  const topicById = new Map<number, Topic>(activeTopics.map((t) => [t.id, t]));
  const descendantsByTopic = buildDescendantTopicMap(activeTopics);

  // Compute eligible published count per topic (including descendants, matching catalog tree filter)
  const publishedCountByTopic = new Map<number, number>();
  for (const topic of activeTopics) {
    const branchIds = descendantsByTopic.get(topic.id) ?? new Set<number>([topic.id]);
    let count = 0;
    for (const snap of eligibleSnapshots) {
      if (snap.topicIds.some((tid) => branchIds.has(tid))) {
        count += 1;
      }
    }
    publishedCountByTopic.set(topic.id, count);
  }

  const resolveParentTitle = (topic: Topic): string | null => {
    if (topic.parentId === null) {
      return null;
    }
    return topicById.get(topic.parentId)?.name ?? null;
  };

  const queryTokens = normalizedQuery.split(' ').filter((tok) => tok.length > 0);

  // 1. Direct topic title/slug matches
  const directCandidates: TopicAutocompleteItem[] = [];
  for (const topic of activeTopics) {
    const publishedCount = publishedCountByTopic.get(topic.id) ?? 0;
    if (publishedCount <= 0) {
      continue;
    }

    const normName = normalizer.normalize(topic.name);
    const normSlug = normalizer.normalize(topic.slug.replace(/[-_]+/g, ' '));

    const nameMatch = evaluateTopicTextMatch(
      normName,
      normalizedQuery,
      compactQuery,
      queryTokens,
      0,
    );
    const slugMatch =
      nameMatch === null
        ? evaluateTopicTextMatch(normSlug, normalizedQuery, compactQuery, queryTokens, 25)
        : null;

    const bestMatch = nameMatch ?? slugMatch;
    if (!bestMatch) {
      continue;
    }

    directCandidates.push({
      topic,
      title: topic.name,
      parentTitle: resolveParentTitle(topic),
      publishedCount,
      matchType: bestMatch.matchType,
      score: bestMatch.score,
    });
  }

  directCandidates.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    if (b.publishedCount !== a.publishedCount) {
      return b.publishedCount - a.publishedCount;
    }
    if (a.topic.sortOrder !== b.topic.sortOrder) {
      return a.topic.sortOrder - b.topic.sortOrder;
    }
    return a.topic.id - b.topic.id;
  });

  const directMatches = directCandidates.slice(0, directLimit);
  const directIds = new Set<number>(directMatches.map((item) => item.topic.id));

  // 2. Related & similar topics (strictly non-overlapping with directMatches)
  const relatedScores = new Map<number, number>();
  const addRelatedScore = (topicId: number, points: number) => {
    if (directIds.has(topicId) || !topicById.has(topicId)) {
      return;
    }
    if ((publishedCountByTopic.get(topicId) ?? 0) <= 0) {
      return;
    }
    relatedScores.set(topicId, (relatedScores.get(topicId) ?? 0) + points);
  };

  if (directIds.size > 0) {
    // 2a. Tree family of directly matched topics (children, parent, siblings)
    for (const seedId of directIds) {
      const seed = topicById.get(seedId);
      if (!seed) {
        continue;
      }
      if (seed.parentId !== null) {
        addRelatedScore(seed.parentId, 5);
      }
      for (const candidate of activeTopics) {
        if (candidate.id === seedId || directIds.has(candidate.id)) {
          continue;
        }
        if (candidate.parentId === seedId) {
          addRelatedScore(candidate.id, 6);
        } else if (seed.parentId !== null && candidate.parentId === seed.parentId) {
          addRelatedScore(candidate.id, 4);
        }
      }
    }

    // 2b. Co-occurring topics on shared eligible published content & shared tags
    const seedBranchIds = new Set<number>();
    for (const seedId of directIds) {
      const branch = descendantsByTopic.get(seedId);
      if (branch) {
        for (const id of branch) {
          seedBranchIds.add(id);
        }
      } else {
        seedBranchIds.add(seedId);
      }
    }

    const seedTagIds = new Set<number>();
    for (const snap of eligibleSnapshots) {
      if (!snap.topicIds.some((tid) => seedBranchIds.has(tid))) {
        continue;
      }
      for (const tid of snap.topicIds) {
        if (!directIds.has(tid)) {
          addRelatedScore(tid, 3);
        }
      }
      for (const tagId of snap.tagIds) {
        seedTagIds.add(tagId);
      }
    }

    if (seedTagIds.size > 0) {
      for (const snap of eligibleSnapshots) {
        if (!snap.tagIds.some((tagId) => seedTagIds.has(tagId))) {
          continue;
        }
        for (const tid of snap.topicIds) {
          if (!directIds.has(tid)) {
            addRelatedScore(tid, 1);
          }
        }
      }
    }
  } else {
    // Fallback: if no topic title directly matches, infer related topics from matching eligible published items
    for (const snap of eligibleSnapshots) {
      const haystack =
        snap.item.searchText ||
        normalizer.normalize(`${snap.item.title} ${snap.item.summary}`);
      const compactHay = haystack.replace(/\s+/g, '');
      const matchesContent =
        haystack.includes(normalizedQuery) ||
        (compactQuery.length >= MIN_TOPIC_AUTOCOMPLETE_CHARS &&
          compactHay.includes(compactQuery));
      if (!matchesContent) {
        continue;
      }
      for (const tid of snap.topicIds) {
        addRelatedScore(tid, 3);
      }
    }
  }

  const relatedCandidates: TopicAutocompleteItem[] = [];
  for (const [topicId, score] of relatedScores.entries()) {
    const topic = topicById.get(topicId);
    const publishedCount = publishedCountByTopic.get(topicId) ?? 0;
    if (!topic || publishedCount <= 0 || score <= 0 || directIds.has(topicId)) {
      continue;
    }
    relatedCandidates.push({
      topic,
      title: topic.name,
      parentTitle: resolveParentTitle(topic),
      publishedCount,
      matchType: 'related',
      score,
    });
  }

  relatedCandidates.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    if (b.publishedCount !== a.publishedCount) {
      return b.publishedCount - a.publishedCount;
    }
    if (a.topic.sortOrder !== b.topic.sortOrder) {
      return a.topic.sortOrder - b.topic.sortOrder;
    }
    return a.topic.id - b.topic.id;
  });

  return {
    normalizedQuery,
    directMatches,
    relatedSuggestions: relatedCandidates.slice(0, relatedLimit),
  };
}

export function resolveContentRouteHash(item: Pick<ContentItem, 'format' | 'slug'>): string {
  const encodedSlug = encodeURIComponent(item.slug);
  if (item.format === 'Film') {
    return `#/films/${encodedSlug}`;
  }
  if (item.format === 'Book') {
    return `#/books/${encodedSlug}`;
  }
  return `#/content/${encodedSlug}`;
}

function parseTimestampMs(iso: string | null | undefined): number {
  if (!iso) {
    return 0;
  }
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
}

/**
 * Pure algorithm computing 4–6 "See Also" recommendations for detail pages.
 * Scoring:
 * - Shared topic: +4 each (+2 if sharing parent topic without direct overlap)
 * - Shared tag: +2 each
 * - Shared person: +2 each (+2 if matching normalized non-empty speakerName)
 * - Same format: +1
 * - International bonus (EN locale + isInternational): +2
 *
 * STRICT CHILD RED LINE (ZERO LEAK):
 * If active age filter is `child` OR `currentSnapshot` is exclusively `child`,
 * candidates MUST explicitly have a `child` ageGroupId. Non-child and untagged items are NEVER returned.
 */
export function computeSeeAlsoRecommendations(params: {
  currentSnapshot: RecommendationContentSnapshot;
  allSnapshots: readonly RecommendationContentSnapshot[];
  topics: readonly Topic[];
  allAgeGroups: readonly AgeGroup[];
  activeAgeGroup?: AgeGroup | null;
  selectedAgeGroupIds?: readonly number[];
  locale?: 'fa' | 'en';
  limit?: number;
}): SeeAlsoRecommendationItem[] {
  const {
    currentSnapshot,
    allSnapshots,
    topics,
    allAgeGroups,
    activeAgeGroup = null,
    selectedAgeGroupIds = [],
    locale = 'fa',
    limit = 6,
  } = params;

  const maxResults = Math.max(1, Math.min(6, Math.floor(limit)));
  const childIdSet = getChildAgeGroupIdSet(allAgeGroups, activeAgeGroup);

  // Determine strict child isolation
  const isActiveAgeChild =
    activeAgeGroup !== null && normalizeToCanonicalAgeKey(activeAgeGroup.key) === 'child';
  const selectedCanonicalKeys = getCanonicalAgeKeysForContent(selectedAgeGroupIds, allAgeGroups);
  const isSelectedOnlyChild =
    selectedCanonicalKeys.length === 1 && selectedCanonicalKeys[0] === 'child';
  const currentCanonicalKeys = getCanonicalAgeKeysForContent(
    currentSnapshot.ageGroupIds,
    allAgeGroups,
  );
  const isCurrentExclusivelyChild =
    currentCanonicalKeys.length === 1 && currentCanonicalKeys[0] === 'child';

  const enforceStrictChildOnly =
    isActiveAgeChild || isSelectedOnlyChild || isCurrentExclusivelyChild;

  const expandedSelectedAges =
    selectedAgeGroupIds.length > 0
      ? new Set<number>(expandAgeGroupIdsWithLegacyAlias(selectedAgeGroupIds, allAgeGroups))
      : null;

  const topicById = new Map<number, Topic>(topics.map((t) => [t.id, t]));
  const currentTopicSet = new Set<number>(currentSnapshot.topicIds);
  const currentParentTopicSet = new Set<number>();
  for (const tid of currentSnapshot.topicIds) {
    const parentId = topicById.get(tid)?.parentId;
    if (parentId !== null && parentId !== undefined) {
      currentParentTopicSet.add(parentId);
    }
  }
  const currentTagSet = new Set<number>(currentSnapshot.tagIds);
  const currentPersonSet = new Set<number>(currentSnapshot.personIds);
  const currentSpeakerNorm = (currentSnapshot.item.speakerName ?? '').trim().toLowerCase();

  const scored: SeeAlsoRecommendationItem[] = [];

  for (const candidate of allSnapshots) {
    if (candidate.item.id === currentSnapshot.item.id) {
      continue;
    }
    if (candidate.item.status !== ContentStatus.Published || isContentSoftDeleted(candidate.item)) {
      continue;
    }

    // Strict Child Red Line: zero leak!
    if (enforceStrictChildOnly) {
      const hasExplicitChildAge = candidate.ageGroupIds.some((id) => childIdSet.has(id));
      if (!hasExplicitChildAge) {
        continue;
      }
    } else if (expandedSelectedAges) {
      const matchesSelectedAge = candidate.ageGroupIds.some((id) =>
        expandedSelectedAges.has(id),
      );
      if (!matchesSelectedAge) {
        continue;
      }
    }

    let score = 0;

    // 1. Shared topics (+4 each)
    let sharedTopicCount = 0;
    let sharesParentTopic = false;
    for (const tid of candidate.topicIds) {
      if (currentTopicSet.has(tid)) {
        sharedTopicCount += 1;
      } else {
        const parentId = topicById.get(tid)?.parentId;
        if (parentId !== null && parentId !== undefined && currentParentTopicSet.has(parentId)) {
          sharesParentTopic = true;
        }
      }
    }
    score += sharedTopicCount * 4;
    if (sharedTopicCount === 0 && sharesParentTopic) {
      score += 2;
    }

    // 2. Shared tags (+2 each)
    for (const tagId of candidate.tagIds) {
      if (currentTagSet.has(tagId)) {
        score += 2;
      }
    }

    // 3. Shared persons (+2 each) and matching speakerName (+2)
    for (const personId of candidate.personIds) {
      if (currentPersonSet.has(personId)) {
        score += 2;
      }
    }
    const candidateSpeakerNorm = (candidate.item.speakerName ?? '').trim().toLowerCase();
    if (currentSpeakerNorm.length >= 2 && candidateSpeakerNorm === currentSpeakerNorm) {
      score += 2;
    }

    // 4. Same format (+1)
    if (candidate.item.format === currentSnapshot.item.format) {
      score += 1;
    }

    // 5. International bonus in EN mode (+2)
    if (locale === 'en' && candidate.item.isInternational === true) {
      score += 2;
    }

    // Require genuine topical/tag/person similarity (avoid surfacing totally unrelated items)
    if (score <= 0) {
      continue;
    }

    const firstTopicId = candidate.topicIds[0];
    const primaryTopicName =
      firstTopicId !== undefined ? topicById.get(firstTopicId)?.name ?? null : null;

    scored.push({
      item: candidate.item,
      ageGroupIds: [...candidate.ageGroupIds],
      primaryTopicName,
      routeHash: resolveContentRouteHash(candidate.item),
      score,
    });
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    const pubDiff = parseTimestampMs(b.item.publishedAt) - parseTimestampMs(a.item.publishedAt);
    if (pubDiff !== 0) {
      return pubDiff;
    }
    if (b.item.viewCount !== a.item.viewCount) {
      return b.item.viewCount - a.item.viewCount;
    }
    return b.item.id - a.item.id;
  });

  return scored.slice(0, maxResults);
}

export class LocalContentSimilarityStrategy implements IRecommendationProvider {
  private readonly contentRepository: IContentRepository;
  private readonly taxonomyRepository: ITaxonomyRepository;
  private readonly normalizer: SearchNormalizer;

  constructor(
    contentRepository: IContentRepository,
    taxonomyRepository: ITaxonomyRepository,
    normalizer: SearchNormalizer,
  ) {
    this.contentRepository = contentRepository;
    this.taxonomyRepository = taxonomyRepository;
    this.normalizer = normalizer;
  }

  private async loadSnapshotsAsync(): Promise<{
    snapshots: RecommendationContentSnapshot[];
    topics: Topic[];
    allAgeGroups: AgeGroup[];
  }> {
    const [
      allItems,
      allTopics,
      allAgeGroups,
      allContentTopics,
      allContentTags,
      allContentPersons,
      allContentAgeGroups,
    ] = await Promise.all([
      this.contentRepository.getAllContentItems(),
      this.taxonomyRepository.getAllTopics(),
      this.taxonomyRepository.getAllAgeGroups(),
      this.contentRepository.getAllContentTopics(),
      this.contentRepository.getAllContentTags(),
      this.contentRepository.getAllContentPersons(),
      this.contentRepository.getAllContentAgeGroups(),
    ]);

    const topicsByContent = new Map<number, number[]>();
    for (const row of allContentTopics) {
      const list = topicsByContent.get(row.contentId) ?? [];
      list.push(row.topicId);
      topicsByContent.set(row.contentId, list);
    }

    const tagsByContent = new Map<number, number[]>();
    for (const row of allContentTags) {
      const list = tagsByContent.get(row.contentId) ?? [];
      list.push(row.tagId);
      tagsByContent.set(row.contentId, list);
    }

    const personsByContent = new Map<number, number[]>();
    for (const row of allContentPersons) {
      const list = personsByContent.get(row.contentId) ?? [];
      list.push(row.personId);
      personsByContent.set(row.contentId, list);
    }

    const agesByContent = new Map<number, number[]>();
    for (const row of allContentAgeGroups) {
      const list = agesByContent.get(row.contentId) ?? [];
      list.push(row.ageGroupId);
      agesByContent.set(row.contentId, list);
    }

    const snapshots: RecommendationContentSnapshot[] = allItems.map((item) => ({
      item,
      topicIds: topicsByContent.get(item.id) ?? [],
      tagIds: tagsByContent.get(item.id) ?? [],
      personIds: personsByContent.get(item.id) ?? [],
      ageGroupIds: agesByContent.get(item.id) ?? [],
    }));

    return { snapshots, topics: allTopics, allAgeGroups };
  }

  public async getRelatedTopics(
    input: RelatedTopicsQueryInput,
  ): Promise<RelatedTopicSuggestion[]> {
    const { snapshots, topics, allAgeGroups } = await this.loadSnapshotsAsync();
    return computeRelatedTopics({
      topics,
      snapshots,
      allAgeGroups,
      selectedTopicIds: input.selectedTopicIds,
      searchQuery: input.searchQuery,
      activeAgeGroup: input.activeAgeGroup,
      selectedAgeGroupIds: input.selectedAgeGroupIds,
      normalizer: this.normalizer,
      limit: input.limit,
    });
  }

  public async getSeeAlsoRecommendations(
    input: SeeAlsoQueryInput,
  ): Promise<SeeAlsoRecommendationItem[]> {
    const { snapshots, topics, allAgeGroups } = await this.loadSnapshotsAsync();
    const currentSnapshot = snapshots.find((s) => s.item.id === input.currentContentId);
    if (!currentSnapshot) {
      return [];
    }

    return computeSeeAlsoRecommendations({
      currentSnapshot,
      allSnapshots: snapshots,
      topics,
      allAgeGroups,
      activeAgeGroup: input.activeAgeGroup,
      selectedAgeGroupIds: input.selectedAgeGroupIds,
      locale: input.locale,
      limit: input.limit,
    });
  }
  public async suggestTopicsForQuery(
    input: TopicAutocompleteQueryInput,
  ): Promise<TopicAutocompleteResult> {
    const normalizedPreview = this.normalizer.normalize((input.query ?? '').trim());
    if (normalizedPreview.replace(/\s+/g, '').length < MIN_TOPIC_AUTOCOMPLETE_CHARS) {
      return {
        normalizedQuery: '',
        directMatches: [],
        relatedSuggestions: [],
      };
    }

    const { snapshots, topics, allAgeGroups } = await this.loadSnapshotsAsync();
    return computeTopicSuggestionsForQuery({
      query: input.query,
      topics,
      snapshots,
      allAgeGroups,
      activeAgeGroup: input.activeAgeGroup,
      selectedAgeGroupIds: input.selectedAgeGroupIds,
      language: input.language,
      normalizer: this.normalizer,
      maxDirect: input.maxDirect,
      maxRelated: input.maxRelated,
    });
  }
}

export class RecommendationService {
  private readonly provider: IRecommendationProvider;

  constructor(provider: IRecommendationProvider) {
    this.provider = provider;
  }

  public getRelatedTopicsAsync(
    input: RelatedTopicsQueryInput,
  ): Promise<RelatedTopicSuggestion[]> {
    return this.provider.getRelatedTopics(input);
  }

  public getSeeAlsoRecommendationsAsync(
    input: SeeAlsoQueryInput,
  ): Promise<SeeAlsoRecommendationItem[]> {
    return this.provider.getSeeAlsoRecommendations(input);
  }

  public suggestTopicsForQuery(
    input: TopicAutocompleteQueryInput,
  ): Promise<TopicAutocompleteResult> {
    return this.provider.suggestTopicsForQuery(input);
  }
}
