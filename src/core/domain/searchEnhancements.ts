/**
 * Stage 43b: Search Synonyms (Query Expansion) & Zero-Result Search Radar domain models.
 */

export interface SearchSynonymGroup {
  id: number;
  /** Distinct terms considered equivalent at search query-time (e.g. ['کارتون', 'انیمیشن', 'پویانمایی']) */
  terms: string[];
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ZeroResultAgeScope = 'child' | 'teen' | 'youth' | 'all';

export const ZERO_RESULT_AGE_SCOPES: readonly ZeroResultAgeScope[] = [
  'child',
  'teen',
  'youth',
  'all',
] as const;

export interface ZeroResultSearchRecord {
  /** Composite key: `${normalizedQuery}::${ageScope}` */
  key: string;
  /** Most recent raw query entered by a user */
  query: string;
  /** Persian-normalized query string */
  normalizedQuery: string;
  ageScope: ZeroResultAgeScope;
  /** Aggregated zero-result occurrences */
  count: number;
  lastSearchedAt: string;
  addressed: boolean;
  addressedAt: string | null;
}

export const MAX_ZERO_RESULT_RECORDS = 500;
export const ZERO_RESULT_MIN_QUERY_LENGTH = 2;
export const ZERO_RESULT_DEBOUNCE_MS = 800;
export const ZERO_RESULT_DEDUP_WINDOW_MS = 10 * 60 * 1000;

export const DEFAULT_SEARCH_SYNONYM_GROUPS: readonly (readonly string[])[] = [
  ['کارتون', 'انیمیشن', 'پویانمایی'],
  ['هوش مصنوعی', 'AI', 'ای آی'],
  ['کلیپ', 'ویدیو', 'فیلم کوتاه'],
  ['پادکست', 'صوت', 'کتاب صوتی'],
  ['جزوه', 'PDF', 'کتابچه'],
] as const;
