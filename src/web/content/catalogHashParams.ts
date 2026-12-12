import {
  CONTENT_FORMATS,
  type AudienceLevel,
  type ContentFormat,
  type TargetGender,
} from '../../core/domain/content';
import type { CatalogSortOption } from '../../core/services/contentCatalogService';
import { normalizeDigits } from '../../core/services/identifierService';

export interface CatalogFilterState {
  query: string;
  topicIds: number[];
  tagIds: number[];
  personIds: number[];
  formats: ContentFormat[];
  impactLevelIds: number[];
  filterAgeGroupIds: number[];
  /** Stage 43: true when user explicitly cleared age checkboxes (ages=all) to view all content */
  ageFilterCleared: boolean;
  targetGender: TargetGender;
  audienceLevel: AudienceLevel | 'all';
  isInternationalOnly: boolean;
  onlyNab: boolean;
  sort: CatalogSortOption;
  page: number;
}

export const EMPTY_CATALOG_FILTER_STATE: CatalogFilterState = {
  query: '',
  topicIds: [],
  tagIds: [],
  personIds: [],
  formats: [],
  impactLevelIds: [],
  filterAgeGroupIds: [],
  ageFilterCleared: false,
  targetGender: 'all',
  audienceLevel: 'all',
  isInternationalOnly: false,
  onlyNab: false,
  sort: 'latest',
  page: 1,
};

function parsePositiveIntList(raw: string | null): number[] {
  if (!raw) {
    return [];
  }
  const normalized = normalizeDigits(raw);
  const parts = normalized.split(',');
  const out: number[] = [];
  const seen = new Set<number>();
  for (const part of parts) {
    const trimmed = part.trim();
    if (!/^\d+$/.test(trimmed)) {
      continue;
    }
    const val = Number.parseInt(trimmed, 10);
    if (Number.isInteger(val) && val > 0 && !seen.has(val)) {
      seen.add(val);
      out.push(val);
    }
  }
  return out;
}

function parseFormatList(raw: string | null): ContentFormat[] {
  if (!raw) {
    return [];
  }
  const formatLookup = new Map<string, ContentFormat>(
    CONTENT_FORMATS.map((fmt) => [fmt.toLowerCase(), fmt]),
  );
  const parts = raw.split(',');
  const out: ContentFormat[] = [];
  const seen = new Set<ContentFormat>();
  for (const part of parts) {
    const matched = formatLookup.get(part.trim().toLowerCase());
    if (matched && !seen.has(matched)) {
      seen.add(matched);
      out.push(matched);
    }
  }
  return out;
}

function parseTargetGenderParam(raw: string | null): TargetGender {
  const normalized = (raw ?? '').trim().toLowerCase();
  if (normalized === 'male' || normalized === 'female') {
    return normalized;
  }
  return 'all';
}

function parseAudienceLevelParam(raw: string | null): AudienceLevel | 'all' {
  const normalized = (raw ?? '').trim().toLowerCase();
  if (normalized === 'public' || normalized === 'elite') {
    return normalized;
  }
  return 'all';
}

function parseBooleanParam(raw: string | null): boolean {
  const normalized = (raw ?? '').trim().toLowerCase();
  return normalized === '1' || normalized === 'true' || normalized === 'yes';
}

function parseSortOption(raw: string | null): CatalogSortOption {
  if (raw === 'most_viewed' || raw === 'most_liked' || raw === 'latest') {
    return raw;
  }
  return 'latest';
}

function parsePageNumber(raw: string | null): number {
  if (!raw) {
    return 1;
  }
  const normalized = normalizeDigits(raw).trim();
  if (!/^\d+$/.test(normalized)) {
    return 1;
  }
  const val = Number.parseInt(normalized, 10);
  return Number.isInteger(val) && val >= 1 ? val : 1;
}

export function parseCatalogHashState(rawHash: string): CatalogFilterState {
  const qIndex = rawHash.indexOf('?');
  if (qIndex === -1) {
    return { ...EMPTY_CATALOG_FILTER_STATE };
  }

  const params = new URLSearchParams(rawHash.slice(qIndex + 1));
  const rawAges = (params.get('ages') ?? '').trim().toLowerCase();
  const ageFilterCleared = rawAges === 'all';
  const filterAgeGroupIds = ageFilterCleared ? [] : parsePositiveIntList(rawAges);

  return {
    query: (params.get('q') ?? '').trim(),
    topicIds: parsePositiveIntList(params.get('topics')),
    tagIds: parsePositiveIntList(params.get('tags')),
    personIds: parsePositiveIntList(params.get('persons')),
    formats: parseFormatList(params.get('formats')),
    impactLevelIds: parsePositiveIntList(params.get('impacts')),
    filterAgeGroupIds,
    ageFilterCleared,
    targetGender: parseTargetGenderParam(params.get('gender')),
    audienceLevel: parseAudienceLevelParam(params.get('level')),
    isInternationalOnly: parseBooleanParam(params.get('intl')),
    onlyNab: parseBooleanParam(params.get('nab')),
    sort: parseSortOption(params.get('sort')),
    page: parsePageNumber(params.get('page')),
  };
}

export function hasExplicitAgesParam(rawHash: string): boolean {
  const qIndex = rawHash.indexOf('?');
  if (qIndex === -1) {
    return false;
  }
  const params = new URLSearchParams(rawHash.slice(qIndex + 1));
  return params.has('ages');
}

export const TEMPORARY_AGE_FILTER_STORAGE_KEY = 'rassam_temp_catalog_age_filter_v1';

export interface TemporaryCatalogAgeFilter {
  filterAgeGroupIds: number[];
  ageFilterCleared: boolean;
}

export function saveTemporaryAgeFilter(filter: TemporaryCatalogAgeFilter): void {
  if (typeof sessionStorage === 'undefined') {
    return;
  }
  try {
    const cleanIds = Array.from(
      new Set(
        filter.filterAgeGroupIds.filter((id) => Number.isInteger(id) && id > 0),
      ),
    );
    const payload: TemporaryCatalogAgeFilter = {
      filterAgeGroupIds: filter.ageFilterCleared ? [] : cleanIds,
      ageFilterCleared: Boolean(filter.ageFilterCleared && cleanIds.length === 0),
    };
    sessionStorage.setItem(TEMPORARY_AGE_FILTER_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota / privacy mode errors gracefully
  }
}

export function loadTemporaryAgeFilter(): TemporaryCatalogAgeFilter | null {
  if (typeof sessionStorage === 'undefined') {
    return null;
  }
  try {
    const raw = sessionStorage.getItem(TEMPORARY_AGE_FILTER_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<TemporaryCatalogAgeFilter> | null;
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }
    const cleanIds = Array.isArray(parsed.filterAgeGroupIds)
      ? Array.from(
          new Set(
            parsed.filterAgeGroupIds.filter(
              (id): id is number => typeof id === 'number' && Number.isInteger(id) && id > 0,
            ),
          ),
        )
      : [];
    const ageFilterCleared = Boolean(parsed.ageFilterCleared);
    if (!ageFilterCleared && cleanIds.length === 0) {
      return null;
    }
    return {
      filterAgeGroupIds: ageFilterCleared ? [] : cleanIds,
      ageFilterCleared,
    };
  } catch {
    return null;
  }
}

export function clearTemporaryAgeFilter(): void {
  if (typeof sessionStorage === 'undefined') {
    return;
  }
  try {
    sessionStorage.removeItem(TEMPORARY_AGE_FILTER_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function buildCatalogHash(
  basePath: '/content' | '/search',
  state: CatalogFilterState,
): string {
  const params = new URLSearchParams();
  const trimmedQuery = state.query.trim();

  if (trimmedQuery) {
    params.set('q', trimmedQuery);
  }
  if (state.topicIds.length > 0) {
    params.set('topics', state.topicIds.join(','));
  }
  if (state.formats.length > 0) {
    params.set('formats', state.formats.join(','));
  }
  if (state.tagIds.length > 0) {
    params.set('tags', state.tagIds.join(','));
  }
  if (state.personIds.length > 0) {
    params.set('persons', state.personIds.join(','));
  }
  if (state.impactLevelIds.length > 0) {
    params.set('impacts', state.impactLevelIds.join(','));
  }
  if (state.filterAgeGroupIds.length > 0) {
    params.set('ages', state.filterAgeGroupIds.join(','));
  } else if (state.ageFilterCleared) {
    params.set('ages', 'all');
  }
  if (state.targetGender !== 'all') {
    params.set('gender', state.targetGender);
  }
  if (state.audienceLevel !== 'all') {
    params.set('level', state.audienceLevel);
  }
  if (state.isInternationalOnly) {
    params.set('intl', '1');
  }
  if (state.onlyNab) {
    params.set('nab', '1');
  }
  if (state.sort !== 'latest') {
    params.set('sort', state.sort);
  }
  if (state.page > 1) {
    params.set('page', String(state.page));
  }

  const queryString = params.toString();
  return queryString ? `#${basePath}?${queryString}` : `#${basePath}`;
}
