export type ContentFormat =
  | 'Video'
  | 'Audio'
  | 'Article'
  | 'Image'
  | 'Pdf'
  | 'Presentation'
  | 'Book'
  | 'Film';

export const CONTENT_FORMATS: readonly ContentFormat[] = [
  'Video',
  'Audio',
  'Article',
  'Image',
  'Pdf',
  'Presentation',
  'Book',
  'Film',
] as const;

export enum ContentStatus {
  Draft = 1,
  Published = 2,
  Archived = 3,
}

export const CONTENT_LANGUAGE_CODES = ['fa', 'en', 'ar', 'tr', 'ur', 'fr'] as const;

export type ContentLanguageCode = (typeof CONTENT_LANGUAGE_CODES)[number];

export const CONTENT_LANGUAGE_LABELS: Readonly<Record<ContentLanguageCode, string>> = Object.freeze({
  fa: 'فارسی',
  en: 'English',
  ar: 'العربية',
  tr: 'Türkçe',
  ur: 'اردو',
  fr: 'Français',
});

export enum ContentFileKind {
  Main = 1,
  Preview = 2,
  Attachment = 3,
  Subtitle = 4,
  StreamManifest = 5,
}

export const VIDEO_QUALITY_LABELS = [
  'auto',
  '2160p',
  '1080p',
  '720p',
  '480p',
  '360p',
  '240p',
] as const;

export type VideoQualityLabel = (typeof VIDEO_QUALITY_LABELS)[number];

export type AdaptiveStreamProtocol = 'hls' | 'dash' | 'progressive';

export enum FileStorageType {
  Local = 1,
  S3 = 2,
  External = 3,
}

export type TargetGender = 'all' | 'male' | 'female';
export const TARGET_GENDER_VALUES: readonly TargetGender[] = ['all', 'male', 'female'] as const;

export type AudienceLevel = 'public' | 'elite';
export const AUDIENCE_LEVEL_VALUES: readonly AudienceLevel[] = ['public', 'elite'] as const;

export type ContentImpactTier = 'nab' | 'normal';
export const CONTENT_IMPACT_TIERS: readonly ContentImpactTier[] = ['normal', 'nab'] as const;

export interface ContentItem {
  id: number;
  /** Maximum 200 characters */
  title: string;
  /** Maximum 220 characters, unique */
  slug: string;
  /** Maximum 600 characters */
  summary: string;
  body: string | null;
  format: ContentFormat;
  impactLevelId: number | null;
  status: ContentStatus;
  /** ISO 8601 UTC timestamp */
  publishedAt: string | null;
  readWatchMinutes: number | null;
  thumbnailKey: string | null;
  isFeatured: boolean;
  /** Default 'fa' */
  languageCode: string;
  searchText: string;
  viewCount: number;
  downloadCount: number;
  likeCount: number;
  /** Simple numeric reference; foreign key will be wired in Stage 4 */
  createdById: number;
  /** ISO 8601 UTC timestamp */
  createdAt: string;
  /** ISO 8601 UTC timestamp */
  updatedAt: string;
  /** Stage 42: Target gender suitability (default 'all') */
  targetGender?: TargetGender;
  /** Stage 42: Editorial publication date string (Jalali or Gregorian, distinct from createdAt) */
  publishedDate?: string | null;
  /** Stage 42: Precise duration in seconds (for video/audio/film or timed media) */
  durationSeconds?: number | null;
  /** Stage 42: Suitable for international audience (default false) */
  isInternational?: boolean;
  /** Stage 42: Audience depth level (default 'public') */
  audienceLevel?: AudienceLevel;
  /** Stage 42: 4-digit production year (Jalali or Gregorian; synced with FilmInfo.releaseYear for films) */
  productionYear?: number | null;
  /** Stage 42: Optional periodic review due date (for seasonal/time-sensitive content) */
  reviewDueDate?: string | null;
  /** Stage 42: Optional speaker / presenter name alongside personIds */
  speakerName?: string | null;
  /** Stage 42: Simplified 2-tier editorial impact ('nab' | 'normal'), synced with impactLevelId */
  impactTier?: ContentImpactTier;
  /** Stage 45: Soft-delete timestamp (ISO 8601 UTC). Null/undefined means active. */
  deletedAt?: string | null;
  /** Stage 45: Actor identifier / display name who moved this content to 30-day trash */
  deletedBy?: string;
  /** Stage 45: Optional deletion reason (e.g., duplicate or outdated) */
  deleteReason?: string;
  /** Stage 45: Scheduled permanent purge timestamp (ISO 8601 UTC, exactly 30 days after deletedAt) */
  purgeAt?: string | null;
  /** Stage 45: Fast SHA-256 media fingerprints of attached media/video files for duplicate detection */
  mediaFingerprints?: string[];
  /** Stage 45: Transparent SuperAdmin override audit trail when allowing a flagged duplicate */
  duplicateOverride?: DuplicateOverrideAudit;
  /** Stage 46: ISO 8601 UTC timestamp of the last moderator review confirmation */
  lastReviewedAt?: string | null;
  /** Stage 46: Display name or identifier of the moderator who last reviewed this content */
  lastReviewedBy?: string;
  /** Stage 46: Optional short moderator review note */
  lastReviewNote?: string;
}

export interface DuplicateOverrideAudit {
  approvedBy: string;
  approvedAt: string;
  matchedIds: string[];
  note?: string;
}

export function isContentSoftDeleted(
  item: { deletedAt?: string | null } | null | undefined,
): boolean {
  return typeof item?.deletedAt === 'string' && item.deletedAt.trim().length > 0;
}

export interface ContentSource {
  id: number;
  contentId: number;
  /** Required, maximum 300 characters */
  title: string;
  url: string | null;
  /** Maximum 500 characters */
  note: string | null;
  sortOrder: number;
}

export interface ContentFile {
  id: number;
  contentId: number;
  kind: ContentFileKind;
  storageType: FileStorageType;
  storageKey: string | null;
  externalUrl: string | null;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number | null;
  /** Default true */
  isDownloadable: boolean;
  sortOrder: number;
  /** Optional subtitle language code (for ContentFileKind.Subtitle) */
  subtitleLang?: ContentLanguageCode | null;
  /** Optional human-readable subtitle track label (e.g. فارسی, English) */
  subtitleLabel?: string | null;
  /** Whether this subtitle track is the default track */
  isDefaultTrack?: boolean;
  /** Optional video quality label (e.g. '1080p', '720p', '480p', 'auto') */
  qualityLabel?: VideoQualityLabel | null;
  /** Optional video bitrate in kilobits per second */
  bandwidthKbps?: number | null;
  /** Optional streaming protocol for video or manifest files */
  streamProtocol?: AdaptiveStreamProtocol | null;
}

export interface ContentTranslationLink {
  id: number;
  /** Shared group identifier linking equivalent translations */
  groupKey: string;
  /** Unique per content item */
  contentId: number;
  languageCode: ContentLanguageCode;
  /** ISO 8601 UTC timestamp */
  createdAt: string;
}

export interface ContentTopic {
  contentId: number;
  topicId: number;
}

export interface ContentTag {
  contentId: number;
  tagId: number;
}

export interface ContentPerson {
  contentId: number;
  personId: number;
}

export interface ContentAgeGroup {
  contentId: number;
  ageGroupId: number;
}
