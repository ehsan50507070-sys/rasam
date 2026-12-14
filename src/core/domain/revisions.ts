import type {
  AudienceLevel,
  ContentFormat,
  ContentImpactTier,
  ContentStatus,
  TargetGender,
} from './content';

export type ContentRevisionEventType =
  | 'created'
  | 'updated'
  | 'published'
  | 'archived'
  | 'restored_to_draft'
  | 'rollback';

export interface ContentRevisionSourceSnapshot {
  title: string;
  url: string | null;
  note: string | null;
  sortOrder: number;
}

export interface ContentRevision {
  id: number;
  contentId: number;
  /** Strictly monotonically increasing per contentId, starting at 1 */
  versionNumber: number;
  eventType: ContentRevisionEventType;
  /** Existing 3-state status at the time of snapshot (Draft = 1, Published = 2, Archived = 3) */
  statusAtSnapshot: ContentStatus;
  title: string;
  slug: string;
  summary: string;
  /** Sanitized HTML body */
  body: string | null;
  format: ContentFormat;
  languageCode: string;
  impactLevelId: number | null;
  readWatchMinutes: number | null;
  thumbnailKey: string | null;
  isFeatured: boolean;
  /** JSON-serialized ContentRevisionSourceSnapshot[] */
  sourcesSnapshotJson: string;
  topicIds: number[];
  tagIds: number[];
  personIds: number[];
  ageGroupIds: number[];
  actorId: number;
  actorDisplayName: string;
  /** Trimmed plain text, max 300 chars */
  changeNote: string | null;
  /** Populated when eventType === 'rollback' */
  restoredFromVersion: number | null;
  /** ISO 8601 UTC timestamp */
  createdAt: string;
  /** Stage 46: Optional snapshot of Stage 42/46 editorial metadata for 1-click quick-edit rollback */
  isInternational?: boolean;
  targetGender?: TargetGender;
  audienceLevel?: AudienceLevel;
  impactTier?: ContentImpactTier;
  reviewDueDate?: string | null;
  lastReviewedAt?: string | null;
  lastReviewedBy?: string;
  lastReviewNote?: string;
}

export interface ContentRevisionSummary {
  id: number;
  contentId: number;
  versionNumber: number;
  eventType: ContentRevisionEventType;
  statusAtSnapshot: ContentStatus;
  title: string;
  slug: string;
  summary: string;
  format: ContentFormat;
  languageCode: string;
  impactLevelId: number | null;
  readWatchMinutes: number | null;
  thumbnailKey: string | null;
  isFeatured: boolean;
  sourcesCount: number;
  topicIds: number[];
  tagIds: number[];
  personIds: number[];
  ageGroupIds: number[];
  actorId: number;
  actorDisplayName: string;
  changeNote: string | null;
  restoredFromVersion: number | null;
  createdAt: string;
  isInternational?: boolean;
  targetGender?: TargetGender;
  audienceLevel?: AudienceLevel;
  impactTier?: ContentImpactTier;
  reviewDueDate?: string | null;
  lastReviewedAt?: string | null;
  lastReviewedBy?: string;
}
