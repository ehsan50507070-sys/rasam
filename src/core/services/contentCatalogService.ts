import type { IAdminRepository } from '../abstractions/adminRepository';
import type {
  CatalogCursorPayload,
  CatalogSearchEngineKind,
  CatalogSearchEngineStats,
  ICatalogSearchEngine,
  SearchIndexDocument,
} from '../abstractions/catalogSearchEngine';
import type { IClock } from '../abstractions/IClock';
import type { IContentRepository } from '../abstractions/contentRepository';
import type { ISearchNormalizer } from '../abstractions/searchNormalizer';
import type { ITaxonomyRepository } from '../abstractions/taxonomyRepository';
import {
  CONTENT_FORMATS,
  ContentStatus,
  type AudienceLevel,
  type ContentAgeGroup,
  type ContentFormat,
  type ContentItem,
  type ContentPerson,
  type ContentTag,
  type ContentTopic,
  type TargetGender,
} from '../domain/content';
import type {
  AgeGroup,
  ImpactLevel,
  Person,
  Tag,
  Topic,
} from '../domain/taxonomy';
import type { SupportedLanguage } from '../domain/i18n';
import {
  applyAgeGroupRulesWithMeta,
  isContentAllowedForAgeGroup,
  type AgePriorityGroup,
} from './ageRuleService';
import { normalizeDigits } from './identifierService';
import {
  filterContentsByLanguageWithFallback,
  normalizeSupportedLanguage,
} from './localizationService';
import { subscribeCatalogInvalidation } from './catalogCacheInvalidation';
import {
  normalizeAudienceLevel,
  normalizeImpactTier,
  normalizeTargetGender,
} from './contentIdentityService';
import { LocalInvertedSearchIndex } from './invertedSearchIndex';
import { defaultSearchNormalizer } from './searchNormalizer';

export type CatalogSortOption = 'latest' | 'most_viewed' | 'most_liked';

export const DEFAULT_CATALOG_PAGE_SIZE = 12;
export const DEFAULT_CATALOG_CACHE_TTL_MS = 60_000;

const VALID_CURSOR_SORTS = new Set<CatalogSortOption>(['latest', 'most_viewed', 'most_liked']);

function toBase64UrlAscii(rawAscii: string): string {
  let base64: string;
  if (typeof btoa === 'function') {
    base64 = btoa(rawAscii);
  } else {
    base64 = Buffer.from(rawAscii, 'utf8').toString('base64');
  }
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64UrlAscii(encoded: string): string {
  const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const padLength = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLength);
  if (typeof atob === 'function') {
    return atob(padded);
  }
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function encodeCatalogCursor(payload: CatalogCursorPayload): string {
  const json = JSON.stringify({
    sort: payload.sort,
    lastPriorityGroup: payload.lastPriorityGroup,
    lastSortValue: payload.lastSortValue,
    lastId: payload.lastId,
  });
  return toBase64UrlAscii(json);
}

export function decodeCatalogCursor(
  cursor: string | null | undefined,
): CatalogCursorPayload | null {
  if (!cursor || typeof cursor !== 'string') {
    return null;
  }
  const trimmed = cursor.trim();
  if (!trimmed || trimmed.length > 512) {
    return null;
  }
  try {
    const raw = fromBase64UrlAscii(trimmed);
    const parsed = JSON.parse(raw) as Partial<CatalogCursorPayload> | null;
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }
    if (
      typeof parsed.sort !== 'string' ||
      !VALID_CURSOR_SORTS.has(parsed.sort as CatalogSortOption)
    ) {
      return null;
    }
    if (
      typeof parsed.lastPriorityGroup !== 'number' ||
      !Number.isInteger(parsed.lastPriorityGroup) ||
      parsed.lastPriorityGroup < 1 ||
      parsed.lastPriorityGroup > 3
    ) {
      return null;
    }
    if (typeof parsed.lastSortValue !== 'number' || !Number.isFinite(parsed.lastSortValue)) {
      return null;
    }
    if (
      typeof parsed.lastId !== 'number' ||
      !Number.isInteger(parsed.lastId) ||
      parsed.lastId <= 0
    ) {
      return null;
    }
    return {
      sort: parsed.sort as CatalogSortOption,
      lastPriorityGroup: parsed.lastPriorityGroup,
      lastSortValue: parsed.lastSortValue,
      lastId: parsed.lastId,
    };
  } catch {
    return null;
  }
}

export interface CatalogDataset {
  items: readonly ContentItem[];
  topics: readonly Topic[];
  tags: readonly Tag[];
  persons: readonly Person[];
  impactLevels: readonly ImpactLevel[];
  ageGroups: readonly AgeGroup[];
  contentTopics: readonly ContentTopic[];
  contentTags: readonly ContentTag[];
  contentPersons: readonly ContentPerson[];
  contentAgeGroups: readonly ContentAgeGroup[];
}

export interface PublicCatalogQuery {
  query?: string;
  topicIds?: readonly number[];
  tagIds?: readonly number[];
  personIds?: readonly number[];
  formats?: readonly ContentFormat[];
  impactLevelIds?: readonly number[];
  filterAgeGroupIds?: readonly number[];
  /** Stage 42 lightweight identity filters */
  targetGender?: TargetGender;
  audienceLevel?: AudienceLevel | 'all';
  isInternationalOnly?: boolean;
  onlyNab?: boolean;
  sort?: CatalogSortOption;
  page?: number;
  pageSize?: number;
  /** Optional opaque keyset cursor for O(1)-stable deep pagination */
  cursor?: string | null;
  activeAgeGroup: AgeGroup | null;
  language?: SupportedLanguage;
}

export interface CatalogContentCardItem {
  item: ContentItem;
  topicIds: number[];
  tagIds: number[];
  personIds: number[];
  ageGroupIds: number[];
  primaryTopicName: string | null;
  priorityGroup: AgePriorityGroup;
}

export interface CatalogFacetsCounts {
  topics: Record<number, number>;
  tags: Record<number, number>;
  persons: Record<number, number>;
  formats: Record<ContentFormat, number>;
  impactLevels: Record<number, number>;
  ageGroups: Record<number, number>;
  /** Stage 42 optional facet counts (populated by queryPublicCatalog) */
  nabCount?: number;
  internationalCount?: number;
  targetGenders?: Record<TargetGender, number>;
  audienceLevels?: Record<AudienceLevel, number>;
}

export interface PublicCatalogResult {
  items: CatalogContentCardItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  nextCursor: string | null;
  hasMore: boolean;
  facetsCounts: CatalogFacetsCounts;
  expandedTopicIds: number[];
}

function parseTimestampMs(iso: string | null | undefined): number {
  if (!iso) {
    return 0;
  }
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
}

function buildLinkMap(links: ReadonlyArray<{ contentId: number }>, readTargetId: (link: never) => number): Map<number, number[]> {
  const map = new Map<number, number[]>();
  for (const link of links) {
    const targetId = readTargetId(link as never);
    const list = map.get(link.contentId);
    if (list) {
      list.push(targetId);
    } else {
      map.set(link.contentId, [targetId]);
    }
  }
  return map;
}

function createEmptyFormatsRecord(): Record<ContentFormat, number> {
  const rec = {} as Record<ContentFormat, number>;
  for (const format of CONTENT_FORMATS) {
    rec[format] = 0;
  }
  return rec;
}

function computePriorityGroup(
  itemAgeGroupIds: readonly number[],
  activeAgeGroup: AgeGroup | null,
): AgePriorityGroup {
  if (!activeAgeGroup) {
    return itemAgeGroupIds.length === 0 ? 2 : 3;
  }
  if (itemAgeGroupIds.includes(activeAgeGroup.id)) {
    return 1;
  }
  if (itemAgeGroupIds.length === 0) {
    return 2;
  }
  return 3;
}

/**
 * Recursively collects each selected topicId along with all descendants in the topic tree.
 * Uses a Set to guard against malformed cyclic parent chains.
 */
export function expandTopicIdsWithDescendants(
  selectedTopicIds: readonly number[] | undefined,
  topics: readonly Topic[],
): number[] {
  if (!selectedTopicIds || selectedTopicIds.length === 0) {
    return [];
  }

  const childrenByParent = new Map<number, number[]>();
  for (const topic of topics) {
    if (topic.parentId !== null) {
      const list = childrenByParent.get(topic.parentId);
      if (list) {
        list.push(topic.id);
      } else {
        childrenByParent.set(topic.parentId, [topic.id]);
      }
    }
  }

  const visited = new Set<number>();
  const queue: number[] = [];

  for (const rawId of selectedTopicIds) {
    if (Number.isInteger(rawId) && rawId > 0 && !visited.has(rawId)) {
      visited.add(rawId);
      queue.push(rawId);
    }
  }

  let cursor = 0;
  while (cursor < queue.length) {
    const currentId = queue[cursor++];
    const children = childrenByParent.get(currentId);
    if (children) {
      for (const childId of children) {
        if (!visited.has(childId)) {
          visited.add(childId);
          queue.push(childId);
        }
      }
    }
  }

  return Array.from(visited);
}

interface CompiledSearchQuery {
  hasQuery: boolean;
  normalizedQuery: string;
  compactQuery: string;
  tokens: string[];
}

function compileSearchQuery(rawQuery: string | undefined, normalizer: ISearchNormalizer): CompiledSearchQuery {
  const normalizedQuery = normalizer.normalize(rawQuery ?? '');
  if (!normalizedQuery) {
    return {
      hasQuery: false,
      normalizedQuery: '',
      compactQuery: '',
      tokens: [],
    };
  }
  return {
    hasQuery: true,
    normalizedQuery,
    compactQuery: normalizedQuery.replace(/\s+/g, ''),
    tokens: normalizedQuery.split(' ').filter((t) => t.length > 0),
  };
}

function matchesCompiledQuery(
  item: ContentItem,
  compiled: CompiledSearchQuery,
  normalizer: ISearchNormalizer,
): boolean {
  if (!compiled.hasQuery) {
    return true;
  }

  const combinedRaw =
    item.searchText && item.searchText.trim().length > 0
      ? `${item.title} ${item.summary} ${item.searchText}`
      : `${item.title} ${item.summary}`;
  const normHaystack = normalizer.normalize(combinedRaw);

  if (normHaystack.includes(compiled.normalizedQuery)) {
    return true;
  }

  const compactHaystack = normHaystack.replace(/\s+/g, '');
  if (compiled.compactQuery.length >= 2 && compactHaystack.includes(compiled.compactQuery)) {
    return true;
  }

  if (compiled.tokens.length > 1) {
    return compiled.tokens.every(
      (token) => normHaystack.includes(token) || compactHaystack.includes(token),
    );
  }

  return false;
}

function hasAnyMatch(candidateIds: readonly number[], targetSet: ReadonlySet<number>): boolean {
  for (let i = 0; i < candidateIds.length; i += 1) {
    if (targetSet.has(candidateIds[i])) {
      return true;
    }
  }
  return false;
}

/**
 * Pure Section 3.2 / 3.7 / 3.8 public catalog query engine.
 * Designed with O(1) Map/Set lookups to handle 1,000+ items well below 2 seconds.
 */
export function queryPublicCatalog(
  dataset: CatalogDataset,
  query: PublicCatalogQuery,
  normalizer: ISearchNormalizer = defaultSearchNormalizer,
  candidateIds?: ReadonlySet<number> | null,
): PublicCatalogResult {
  const topicsByContent = buildLinkMap(
    dataset.contentTopics,
    (l: ContentTopic) => l.topicId,
  );
  const tagsByContent = buildLinkMap(
    dataset.contentTags,
    (l: ContentTag) => l.tagId,
  );
  const personsByContent = buildLinkMap(
    dataset.contentPersons,
    (l: ContentPerson) => l.personId,
  );
  const ageGroupsByContent = buildLinkMap(
    dataset.contentAgeGroups,
    (l: ContentAgeGroup) => l.ageGroupId,
  );

  const topicNameById = new Map<number, string>();
  const topicParentById = new Map<number, number | null>();
  for (const topic of dataset.topics) {
    topicNameById.set(topic.id, topic.name);
    topicParentById.set(topic.id, topic.parentId);
  }

  const expandedTopicIds = expandTopicIdsWithDescendants(query.topicIds, dataset.topics);
  const topicFilterSet = new Set<number>(expandedTopicIds);
  const tagFilterSet = new Set<number>(query.tagIds ?? []);
  const personFilterSet = new Set<number>(query.personIds ?? []);
  const formatFilterSet = new Set<ContentFormat>(query.formats ?? []);
  const impactFilterSet = new Set<number>(query.impactLevelIds ?? []);
  const ageFilterSet = new Set<number>(query.filterAgeGroupIds ?? []);

  const compiledQuery = compileSearchQuery(query.query, normalizer);

  const facetsCounts: CatalogFacetsCounts = {
    topics: {},
    tags: {},
    persons: {},
    formats: createEmptyFormatsRecord(),
    impactLevels: {},
    ageGroups: {},
    nabCount: 0,
    internationalCount: 0,
    targetGenders: { all: 0, male: 0, female: 0 },
    audienceLevels: { public: 0, elite: 0 },
  };

  interface PreparedCandidate {
    item: ContentItem;
    topicIds: number[];
    tagIds: number[];
    personIds: number[];
    ageGroupIds: number[];
    primaryTopicName: string | null;
  }

  const matchedCandidates: PreparedCandidate[] = [];

  const ageSafePublishedItems: ContentItem[] = [];
  for (let i = 0; i < dataset.items.length; i += 1) {
    const item = dataset.items[i];
    // Rule 1: Published only
    if (item.status !== ContentStatus.Published) {
      continue;
    }
    const ageGroupIds = ageGroupsByContent.get(item.id) ?? [];
    // Rule 2: Active AgeGroup Section 3.2 hard filter (non-bypassable for child)
    if (!isContentAllowedForAgeGroup(ageGroupIds, query.activeAgeGroup)) {
      continue;
    }
    ageSafePublishedItems.push(item);
  }

  const activeLanguage = normalizeSupportedLanguage(query.language);
  const languageFilteredItems = filterContentsByLanguageWithFallback(
    ageSafePublishedItems,
    activeLanguage,
  );

  for (let i = 0; i < languageFilteredItems.length; i += 1) {
    const item = languageFilteredItems[i];
    const ageGroupIds = ageGroupsByContent.get(item.id) ?? [];

    // Rule 5: Normalized search query filter (uses O(1) inverted index candidate set when available)
    if (compiledQuery.hasQuery) {
      if (candidateIds !== undefined && candidateIds !== null) {
        if (!candidateIds.has(item.id)) {
          continue;
        }
      } else if (!matchesCompiledQuery(item, compiledQuery, normalizer)) {
        continue;
      }
    }

    const topicIds = topicsByContent.get(item.id) ?? [];
    const tagIds = tagsByContent.get(item.id) ?? [];
    const personIds = personsByContent.get(item.id) ?? [];

    // Accumulate facet counts across age-safe, search-matched published items
    facetsCounts.formats[item.format] = (facetsCounts.formats[item.format] ?? 0) + 1;

    if (item.impactLevelId !== null) {
      facetsCounts.impactLevels[item.impactLevelId] =
        (facetsCounts.impactLevels[item.impactLevelId] ?? 0) + 1;
    }

    // Topic facet count includes ancestor propagation (deduplicated per content item)
    if (topicIds.length > 0) {
      const countedTopicsForItem = new Set<number>();
      for (let t = 0; t < topicIds.length; t += 1) {
        let cursor: number | null = topicIds[t];
        let depthGuard = 0;
        while (cursor !== null && !countedTopicsForItem.has(cursor) && depthGuard < 16) {
          countedTopicsForItem.add(cursor);
          facetsCounts.topics[cursor] = (facetsCounts.topics[cursor] ?? 0) + 1;
          cursor = topicParentById.get(cursor) ?? null;
          depthGuard += 1;
        }
      }
    }

    for (let t = 0; t < tagIds.length; t += 1) {
      const tid = tagIds[t];
      facetsCounts.tags[tid] = (facetsCounts.tags[tid] ?? 0) + 1;
    }

    for (let p = 0; p < personIds.length; p += 1) {
      const pid = personIds[p];
      facetsCounts.persons[pid] = (facetsCounts.persons[pid] ?? 0) + 1;
    }

    for (let a = 0; a < ageGroupIds.length; a += 1) {
      const aid = ageGroupIds[a];
      facetsCounts.ageGroups[aid] = (facetsCounts.ageGroups[aid] ?? 0) + 1;
    }

    const itemImpactTier = normalizeImpactTier(item, dataset.impactLevels);
    const itemTargetGender = normalizeTargetGender(item.targetGender);
    const itemAudienceLevel = normalizeAudienceLevel(item.audienceLevel);
    const itemIsInternational = Boolean(item.isInternational);

    if (itemImpactTier === 'nab') {
      facetsCounts.nabCount = (facetsCounts.nabCount ?? 0) + 1;
    }
    if (itemIsInternational) {
      facetsCounts.internationalCount = (facetsCounts.internationalCount ?? 0) + 1;
    }
    if (facetsCounts.targetGenders) {
      facetsCounts.targetGenders[itemTargetGender] =
        (facetsCounts.targetGenders[itemTargetGender] ?? 0) + 1;
    }
    if (facetsCounts.audienceLevels) {
      facetsCounts.audienceLevels[itemAudienceLevel] =
        (facetsCounts.audienceLevels[itemAudienceLevel] ?? 0) + 1;
    }

    // Rule 3 & 4: AND across groups, OR within each group
    if (topicFilterSet.size > 0 && !hasAnyMatch(topicIds, topicFilterSet)) {
      continue;
    }
    if (tagFilterSet.size > 0 && !hasAnyMatch(tagIds, tagFilterSet)) {
      continue;
    }
    if (personFilterSet.size > 0 && !hasAnyMatch(personIds, personFilterSet)) {
      continue;
    }
    if (formatFilterSet.size > 0 && !formatFilterSet.has(item.format)) {
      continue;
    }
    if (
      impactFilterSet.size > 0 &&
      (item.impactLevelId === null || !impactFilterSet.has(item.impactLevelId))
    ) {
      continue;
    }
    if (ageFilterSet.size > 0 && !hasAnyMatch(ageGroupIds, ageFilterSet)) {
      continue;
    }
    // Stage 42 lightweight identity & 2-tier Nab filters
    if (query.onlyNab === true && itemImpactTier !== 'nab') {
      continue;
    }
    if (query.isInternationalOnly === true && !itemIsInternational) {
      continue;
    }
    if (query.targetGender && query.targetGender !== 'all' && itemTargetGender !== query.targetGender) {
      continue;
    }
    if (
      query.audienceLevel &&
      query.audienceLevel !== 'all' &&
      itemAudienceLevel !== query.audienceLevel
    ) {
      continue;
    }

    const primaryTopicName =
      topicIds.length > 0 ? (topicNameById.get(topicIds[0]) ?? null) : null;

    matchedCandidates.push({
      item,
      topicIds,
      tagIds,
      personIds,
      ageGroupIds,
      primaryTopicName,
    });
  }

  // Rule 6: Sorting
  const sortMode: CatalogSortOption = query.sort ?? 'latest';
  let sortedEntries: CatalogContentCardItem[];

  if (sortMode === 'latest') {
    const prioritized = applyAgeGroupRulesWithMeta(
      matchedCandidates.map((c) => ({
        item: c,
        ageGroupIds: c.ageGroupIds,
        publishedAt: c.item.publishedAt,
        createdAt: c.item.createdAt,
        id: c.item.id,
      })),
      query.activeAgeGroup,
    );

    sortedEntries = prioritized.map((entry) => ({
      item: entry.item.item,
      topicIds: entry.item.topicIds,
      tagIds: entry.item.tagIds,
      personIds: entry.item.personIds,
      ageGroupIds: entry.item.ageGroupIds,
      primaryTopicName: entry.item.primaryTopicName,
      priorityGroup: entry.priorityGroup,
    }));
  } else {
    sortedEntries = matchedCandidates
      .map((c) => ({
        item: c.item,
        topicIds: c.topicIds,
        tagIds: c.tagIds,
        personIds: c.personIds,
        ageGroupIds: c.ageGroupIds,
        primaryTopicName: c.primaryTopicName,
        priorityGroup: computePriorityGroup(c.ageGroupIds, query.activeAgeGroup),
      }))
      .sort((a, b) => {
        const primaryMetric =
          sortMode === 'most_viewed'
            ? b.item.viewCount - a.item.viewCount
            : b.item.likeCount - a.item.likeCount;
        if (primaryMetric !== 0) {
          return primaryMetric;
        }
        if (a.priorityGroup !== b.priorityGroup) {
          return a.priorityGroup - b.priorityGroup;
        }
        const pubDiff = parseTimestampMs(b.item.publishedAt) - parseTimestampMs(a.item.publishedAt);
        if (pubDiff !== 0) {
          return pubDiff;
        }
        const createdDiff = parseTimestampMs(b.item.createdAt) - parseTimestampMs(a.item.createdAt);
        if (createdDiff !== 0) {
          return createdDiff;
        }
        return b.item.id - a.item.id;
      });
  }

  // Rule 7: Pagination (Keyset Cursor or Offset)
  const rawPageSize = query.pageSize ?? DEFAULT_CATALOG_PAGE_SIZE;
  const pageSize =
    Number.isFinite(rawPageSize) && rawPageSize >= 1
      ? Math.floor(rawPageSize)
      : DEFAULT_CATALOG_PAGE_SIZE;
  const totalCount = sortedEntries.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  const getEntrySortValue = (entry: CatalogContentCardItem): number => {
    if (sortMode === 'most_viewed') {
      return entry.item.viewCount;
    }
    if (sortMode === 'most_liked') {
      return entry.item.likeCount;
    }
    const pubMs = parseTimestampMs(entry.item.publishedAt);
    return pubMs !== 0 ? pubMs : parseTimestampMs(entry.item.createdAt);
  };

  const isStrictlyAfterCursor = (
    entry: CatalogContentCardItem,
    decoded: CatalogCursorPayload,
  ): boolean => {
    const sortVal = getEntrySortValue(entry);
    if (sortMode === 'latest') {
      if (query.activeAgeGroup !== null && entry.priorityGroup !== decoded.lastPriorityGroup) {
        return entry.priorityGroup > decoded.lastPriorityGroup;
      }
      if (sortVal !== decoded.lastSortValue) {
        return sortVal < decoded.lastSortValue;
      }
      return entry.item.id < decoded.lastId;
    }

    if (sortVal !== decoded.lastSortValue) {
      return sortVal < decoded.lastSortValue;
    }
    if (entry.priorityGroup !== decoded.lastPriorityGroup) {
      return entry.priorityGroup > decoded.lastPriorityGroup;
    }
    return entry.item.id < decoded.lastId;
  };

  const decodedCursor = decodeCatalogCursor(query.cursor);
  let startIndex: number;
  let page: number;

  if (decodedCursor && decodedCursor.sort === sortMode) {
    // Prefer exact lastId position for deterministic continuation even on identical timestamps,
    // and fall back to tuple comparison if lastId was deleted/filtered between requests.
    const exactIndex = sortedEntries.findIndex((entry) => entry.item.id === decodedCursor.lastId);
    if (exactIndex >= 0) {
      startIndex = exactIndex + 1;
    } else {
      const nextIdx = sortedEntries.findIndex((entry) =>
        isStrictlyAfterCursor(entry, decodedCursor),
      );
      startIndex = nextIdx >= 0 ? nextIdx : totalCount;
    }
    page = Math.min(totalPages, Math.floor(startIndex / pageSize) + 1);
  } else {
    const rawPage = query.page ?? 1;
    page =
      Number.isFinite(rawPage) && rawPage >= 1
        ? Math.min(Math.floor(rawPage), totalPages)
        : 1;
    startIndex = (page - 1) * pageSize;
  }

  const endIndex = Math.min(totalCount, startIndex + pageSize);
  const pagedItems = sortedEntries.slice(startIndex, endIndex);
  const hasMore = endIndex < totalCount;
  let nextCursor: string | null = null;
  if (hasMore && pagedItems.length > 0) {
    const lastEntry = pagedItems[pagedItems.length - 1];
    nextCursor = encodeCatalogCursor({
      sort: sortMode,
      lastPriorityGroup: lastEntry.priorityGroup,
      lastSortValue: getEntrySortValue(lastEntry),
      lastId: lastEntry.item.id,
    });
  }

  return {
    items: pagedItems,
    totalCount,
    page,
    pageSize,
    totalPages,
    nextCursor,
    hasMore,
    facetsCounts,
    expandedTopicIds,
  };
}

export interface CatalogTaxonomyLists {
  topics: Topic[];
  tags: Tag[];
  persons: Person[];
  impactLevels: ImpactLevel[];
  ageGroups: AgeGroup[];
}

export interface ContentCatalogServiceOptions {
  cacheTtlMs?: number;
  searchEngine?: ICatalogSearchEngine;
  clock?: IClock;
}

export interface CatalogPerformanceStats {
  engineKind: CatalogSearchEngineKind;
  cacheHits: number;
  cacheMisses: number;
  lastLoadedAt: string | null;
  cacheTtlMs: number;
  isCacheWarm: boolean;
  indexStats: CatalogSearchEngineStats;
}

export class ContentCatalogService {
  private readonly contentRepository: IContentRepository;
  private readonly taxonomyRepository: ITaxonomyRepository;
  private readonly adminRepository: IAdminRepository;
  private readonly searchNormalizer: ISearchNormalizer;
  private readonly searchEngine: ICatalogSearchEngine;
  private readonly cacheTtlMs: number;
  private readonly clock?: IClock;

  private cachedBundle: {
    dataset: CatalogDataset;
    taxonomy: CatalogTaxonomyLists;
  } | null = null;
  private cachedAtMs = 0;
  private lastLoadedAt: string | null = null;
  private cacheHits = 0;
  private cacheMisses = 0;

  constructor(
    contentRepository: IContentRepository,
    taxonomyRepository: ITaxonomyRepository,
    adminRepository: IAdminRepository,
    searchNormalizer: ISearchNormalizer,
    options?: ContentCatalogServiceOptions,
  ) {
    this.contentRepository = contentRepository;
    this.taxonomyRepository = taxonomyRepository;
    this.adminRepository = adminRepository;
    this.searchNormalizer = searchNormalizer;
    this.clock = options?.clock;
    this.cacheTtlMs =
      typeof options?.cacheTtlMs === 'number' && Number.isFinite(options.cacheTtlMs) && options.cacheTtlMs >= 0
        ? options.cacheTtlMs
        : DEFAULT_CATALOG_CACHE_TTL_MS;
    this.searchEngine =
      options?.searchEngine ?? new LocalInvertedSearchIndex(searchNormalizer, options?.clock);

    const handleRepoMutated = (): void => {
      this.invalidateCache();
    };
    subscribeCatalogInvalidation(this.contentRepository, handleRepoMutated);
    subscribeCatalogInvalidation(this.taxonomyRepository, handleRepoMutated);
  }

  private nowMs(): number {
    return this.clock ? Date.parse(this.clock.nowUtcIso()) : Date.now();
  }

  private nowIso(): string {
    return this.clock ? this.clock.nowUtcIso() : new Date().toISOString();
  }

  private isCacheValid(nowMs: number): boolean {
    if (!this.cachedBundle || this.cacheTtlMs <= 0) {
      return false;
    }
    return nowMs - this.cachedAtMs < this.cacheTtlMs;
  }

  public invalidateCache(): void {
    this.cachedBundle = null;
    this.cachedAtMs = 0;
  }

  public getPerformanceStats(): CatalogPerformanceStats {
    const nowMs = this.nowMs();
    return {
      engineKind: this.searchEngine.engineKind,
      cacheHits: this.cacheHits,
      cacheMisses: this.cacheMisses,
      lastLoadedAt: this.lastLoadedAt,
      cacheTtlMs: this.cacheTtlMs,
      isCacheWarm: this.isCacheValid(nowMs),
      indexStats: this.searchEngine.getStats(),
    };
  }

  public async getPublicPageSize(): Promise<number> {
    const setting = await this.adminRepository.getSiteSettingByKey('Home.ItemsPerShelf');
    if (!setting) {
      return DEFAULT_CATALOG_PAGE_SIZE;
    }
    const normalized = normalizeDigits(setting.value).trim();
    const parsed = Number.parseInt(normalized, 10);
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 100) {
      return parsed;
    }
    return DEFAULT_CATALOG_PAGE_SIZE;
  }

  public async loadCatalogDataset(): Promise<{
    dataset: CatalogDataset;
    taxonomy: CatalogTaxonomyLists;
  }> {
    const nowMs = this.nowMs();
    if (this.isCacheValid(nowMs) && this.cachedBundle) {
      this.cacheHits += 1;
      return this.cachedBundle;
    }

    this.cacheMisses += 1;

    const [
      items,
      topics,
      tags,
      persons,
      impactLevels,
      ageGroups,
      contentTopics,
      contentTags,
      contentPersons,
      contentAgeGroups,
    ] = await Promise.all([
      this.contentRepository.getAllContentItems(),
      this.taxonomyRepository.getAllTopics(),
      this.taxonomyRepository.getAllTags(),
      this.taxonomyRepository.getAllPersons(),
      this.taxonomyRepository.getAllImpactLevels(),
      this.taxonomyRepository.getAllAgeGroups(),
      this.contentRepository.getAllContentTopics(),
      this.contentRepository.getAllContentTags(),
      this.contentRepository.getAllContentPersons(),
      this.contentRepository.getAllContentAgeGroups(),
    ]);

    const sortedTopics = [...topics].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
    const sortedImpacts = [...impactLevels].sort(
      (a, b) => a.sortOrder - b.sortOrder || a.id - b.id,
    );
    const sortedAges = [...ageGroups].sort(
      (a, b) => a.sortOrder - b.sortOrder || a.id - b.id,
    );
    const sortedTags = [...tags].sort((a, b) => a.name.localeCompare(b.name, 'fa'));
    const sortedPersons = [...persons].sort((a, b) => a.name.localeCompare(b.name, 'fa'));

    const bundle = {
      dataset: {
        items,
        topics: sortedTopics,
        tags: sortedTags,
        persons: sortedPersons,
        impactLevels: sortedImpacts,
        ageGroups: sortedAges,
        contentTopics,
        contentTags,
        contentPersons,
        contentAgeGroups,
      },
      taxonomy: {
        topics: sortedTopics,
        tags: sortedTags,
        persons: sortedPersons,
        impactLevels: sortedImpacts,
        ageGroups: sortedAges,
      },
    };

    const indexDocs: SearchIndexDocument[] = [];
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item.status === ContentStatus.Published) {
        indexDocs.push({
          contentId: item.id,
          searchText: item.searchText,
          title: item.title,
          summary: item.summary,
        });
      }
    }
    this.searchEngine.rebuildIndex(indexDocs);

    this.cachedBundle = bundle;
    this.cachedAtMs = this.nowMs();
    this.lastLoadedAt = this.nowIso();

    return bundle;
  }

  public async queryCatalogAsync(query: PublicCatalogQuery): Promise<{
    result: PublicCatalogResult;
    taxonomy: CatalogTaxonomyLists;
  }> {
    const [{ dataset, taxonomy }, defaultPageSize] = await Promise.all([
      this.loadCatalogDataset(),
      query.pageSize ? Promise.resolve(query.pageSize) : this.getPublicPageSize(),
    ]);

    const normalizedQuery = query.query
      ? this.searchNormalizer.normalize(query.query)
      : '';
    const candidateIds = normalizedQuery
      ? this.searchEngine.searchIds(normalizedQuery)
      : null;

    const result = queryPublicCatalog(
      dataset,
      {
        ...query,
        pageSize: query.pageSize ?? defaultPageSize,
      },
      this.searchNormalizer,
      candidateIds,
    );

    return {
      result,
      taxonomy,
    };
  }
}
