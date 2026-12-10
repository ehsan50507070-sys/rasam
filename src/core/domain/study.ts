import type { ContentFormat } from './content';

export type StudyEntryKind = 'highlight' | 'note' | 'timestamp';

export type HighlightColor = 'yellow' | 'green' | 'blue';

export const HIGHLIGHT_COLORS: readonly HighlightColor[] = [
  'yellow',
  'green',
  'blue',
] as const;

export interface StudyEntry {
  id: number;
  actorKey: string;
  contentId: number;
  contentSlug: string;
  contentTitle: string;
  kind: StudyEntryKind;
  quoteText: string | null;
  noteText: string;
  highlightColor: HighlightColor;
  timestampSeconds: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface OfflinePackSource {
  title: string;
  url: string | null;
  note: string | null;
}

export interface OfflineContentPack {
  contentId: number;
  slug: string;
  title: string;
  summary: string;
  format: ContentFormat;
  bodyHtml: string | null;
  sources: OfflinePackSource[];
  ageGroupIds: number[];
  estimatedBytes: number;
  savedAt: string;
  updatedAt: string;
}
