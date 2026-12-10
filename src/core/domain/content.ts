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
