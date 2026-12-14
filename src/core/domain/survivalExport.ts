export const SURVIVAL_EXPORT_INTERVAL_DAYS = 3;
export const SURVIVAL_EXPORT_INTERVAL_MS =
  SURVIVAL_EXPORT_INTERVAL_DAYS * 24 * 60 * 60 * 1000;

export const SURVIVAL_EXPORT_IDLE_TTL_DAYS = 14;
export const SURVIVAL_EXPORT_IDLE_TTL_MS =
  SURVIVAL_EXPORT_IDLE_TTL_DAYS * 24 * 60 * 60 * 1000;

export const EXCEL_SAFE_CELL_MAX_CHARS = 32000;
/** Stage 44: Strict safe chunk ceiling per Excel cell (< Excel hard 32,767-char limit) */
export const EXCEL_SUBTITLE_CHUNK_MAX_CHARS = 30000;

export type SurvivalExportFormat = 'excel_xls' | 'csv_flat' | 'smart_template_txt';

export type SurvivalExportTrigger = 'Scheduled' | 'Manual';

export type SurvivalExportStorageTarget = 'local_db' | 'host_storage';

export interface SurvivalExportCounts {
  contents: number;
  sources: number;
  files: number;
  subtitles?: number;
  redirects?: number;
  films: number;
  books: number;
  collections: number;
  translations: number;
  topics: number;
  tags: number;
  persons: number;
  games: number;
  comments: number;
  requests: number;
  polls?: number;
  pollResponses?: number;
}

export interface SurvivalExportRecord {
  id: number;
  fileName: string;
  format: SurvivalExportFormat;
  mimeType: string;
  trigger: SurvivalExportTrigger;
  storageTarget: SurvivalExportStorageTarget;
  hostStorageKey: string | null;
  sizeBytes: number;
  sha256: string;
  counts: SurvivalExportCounts;
  createdAt: string;
  lastAccessedAt: string | null;
  accessCount: number;
  expiresAt: string;
  isPinned: boolean;
  createdByUserId: number | null;
}

export interface SurvivalExportBlobRecord {
  exportId: number;
  bytes: ArrayBuffer;
}

export interface SurvivalPurgeReport {
  purgedCount: number;
  freedBytes: number;
  purgedIds: number[];
  checkedAt: string;
}
