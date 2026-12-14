import type { PlaybackProgressRecord } from '../domain/playbackProgress';

export interface IPlaybackProgressRepository {
  getByIdAsync(id: string): Promise<PlaybackProgressRecord | null>;
  getByViewerScopeAsync(viewerScope: string): Promise<PlaybackProgressRecord[]>;
  getAllAsync(): Promise<PlaybackProgressRecord[]>;
  saveAsync(record: PlaybackProgressRecord): Promise<PlaybackProgressRecord>;
  deleteByIdAsync(id: string): Promise<void>;
  deleteByIdsAsync(ids: readonly string[]): Promise<void>;
}
