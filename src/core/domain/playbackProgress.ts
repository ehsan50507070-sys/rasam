import type { ContentItem } from './content';

/**
 * Persistent media playback progress record stored in IndexedDB (`playbackProgress`).
 * Enables Resume Playback across sessions for logged-in users (`user:<id>`) and guests (`anon`).
 */
export interface PlaybackProgressRecord {
  /** Composite key: `${viewerScope}:${contentId}` */
  id: string;
  /** Viewer scope: `user:<id>` or `anon` */
  viewerScope: string;
  /** Content identifier (stringified numeric id) */
  contentId: string;
  /** Current playback position in non-negative whole seconds */
  positionSeconds: number;
  /** Total media duration in non-negative whole seconds */
  durationSeconds: number;
  /** True once progress reaches >= 95% (or <= 10s left for clips > 60s) */
  completed: boolean;
  /** ISO 8601 UTC timestamp of last update */
  updatedAt: string;
}

export interface ContinueWatchingItem {
  progress: PlaybackProgressRecord;
  item: ContentItem;
  percentComplete: number;
  remainingSeconds: number;
}

export function buildPlaybackProgressId(viewerScope: string, contentId: string | number): string {
  return `${viewerScope.trim()}:${String(contentId).trim()}`;
}

export function resolveViewerScope(userId: number | null | undefined): string {
  if (typeof userId === 'number' && Number.isInteger(userId) && userId > 0) {
    return `user:${userId}`;
  }
  return 'anon';
}
