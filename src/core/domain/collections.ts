import { ContentStatus } from './content';

export type CollectionKind = 'Dossier' | 'Course' | 'Series';

export const COLLECTION_KINDS: readonly CollectionKind[] = [
  'Dossier',
  'Course',
  'Series',
] as const;

export type CollectionStatus = ContentStatus;

export interface Collection {
  id: number;
  /** Maximum 200 characters */
  title: string;
  /** Unique, maximum 220 characters */
  slug: string;
  /** Maximum 600 characters */
  summary: string;
  /** Sanitized HTML intro */
  editorialIntro: string | null;
  kind: CollectionKind;
  status: CollectionStatus;
  coverImageKey: string | null;
  isFeatured: boolean;
  /** Default 'fa' */
  languageCode: string;
  /** Empty array [] means universal / all ages */
  ageGroupIds: number[];
  topicIds: number[];
  /** ISO 8601 UTC timestamp */
  publishedAt: string | null;
  createdById: number;
  /** ISO 8601 UTC timestamp */
  createdAt: string;
  /** ISO 8601 UTC timestamp */
  updatedAt: string;
}

export interface CollectionItem {
  id: number;
  collectionId: number;
  /** References existing ContentItem.id */
  contentId: number;
  /** Optional chapter/module heading */
  sectionTitle: string | null;
  /** Short editorial note for this step, max 300 characters */
  stepNote: string | null;
  sortOrder: number;
}

export interface CollectionProgress {
  /** `${actorKey}:${collectionId}` */
  key: string;
  collectionId: number;
  /** `user:${userId}` or `guest:${visitorId}` */
  actorKey: string;
  completedContentIds: number[];
  lastContentId: number | null;
  /** ISO 8601 UTC timestamp */
  updatedAt: string;
}
