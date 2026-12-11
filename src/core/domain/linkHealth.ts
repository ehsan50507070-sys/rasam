import type { ContentStatus } from './content';

export type LinkOrigin = 'source' | 'external_file' | 'body_anchor';

export type LinkHealthStatus = 'ok' | 'broken' | 'timeout' | 'cors_opaque' | 'invalid';

export interface ExtractedContentLink {
  contentId: number;
  contentTitle: string;
  contentSlug: string;
  contentStatus: ContentStatus;
  origin: LinkOrigin;
  /** Source title, external file name, or anchor text */
  label: string;
  rawUrl: string;
}

export interface LinkCheckEntry {
  id: number;
  contentId: number;
  contentTitle: string;
  contentSlug: string;
  contentStatus: ContentStatus;
  origin: LinkOrigin;
  label: string;
  url: string;
  status: LinkHealthStatus;
  httpStatus: number | null;
  latencyMs: number | null;
  errorMessage: string | null;
  /** ISO 8601 UTC timestamp */
  checkedAt: string;
}

export interface LinkScanSummary {
  totalChecked: number;
  okCount: number;
  brokenCount: number;
  timeoutCount: number;
  corsOpaqueCount: number;
  invalidCount: number;
  lastScannedAt: string | null;
  /** True when lastScannedAt is null or older than 14 days */
  isStale: boolean;
}
