import type { IPlaybackProgressRepository } from '../../core/abstractions/playbackProgressRepository';
import type { PlaybackProgressRecord } from '../../core/domain/playbackProgress';
import { IndexedDbDataStore } from './IndexedDbDataStore';
import { STORE_NAMES } from './migrations';

export class IndexedDbPlaybackProgressRepository implements IPlaybackProgressRepository {
  private readonly store: IndexedDbDataStore;

  constructor(store: IndexedDbDataStore) {
    this.store = store;
  }

  public async getByIdAsync(id: string): Promise<PlaybackProgressRecord | null> {
    const clean = id.trim();
    if (!clean) return null;
    return this.store.getByKey<PlaybackProgressRecord>(STORE_NAMES.PLAYBACK_PROGRESS, clean);
  }

  public async getByViewerScopeAsync(viewerScope: string): Promise<PlaybackProgressRecord[]> {
    const scope = viewerScope.trim();
    if (!scope) return [];
    try {
      const rows = await this.store.getAllByIndex<PlaybackProgressRecord>(
        STORE_NAMES.PLAYBACK_PROGRESS,
        'viewerScope',
        scope,
      );
      return rows.sort(
        (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt) || a.id.localeCompare(b.id),
      );
    } catch {
      const all = await this.getAllAsync();
      return all.filter((r) => r.viewerScope === scope);
    }
  }

  public async getAllAsync(): Promise<PlaybackProgressRecord[]> {
    const rows = await this.store.getAll<PlaybackProgressRecord>(STORE_NAMES.PLAYBACK_PROGRESS);
    return rows.sort(
      (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt) || a.id.localeCompare(b.id),
    );
  }

  public async saveAsync(record: PlaybackProgressRecord): Promise<PlaybackProgressRecord> {
    const normalized: PlaybackProgressRecord = {
      id: record.id.trim(),
      viewerScope: record.viewerScope.trim(),
      contentId: String(record.contentId).trim(),
      positionSeconds: Math.max(0, Math.floor(record.positionSeconds || 0)),
      durationSeconds: Math.max(0, Math.floor(record.durationSeconds || 0)),
      completed: Boolean(record.completed),
      updatedAt: record.updatedAt,
    };
    await this.store.putRecord(STORE_NAMES.PLAYBACK_PROGRESS, normalized);
    return normalized;
  }

  public async deleteByIdAsync(id: string): Promise<void> {
    const clean = id.trim();
    if (!clean) return;
    await this.store.deleteByKey(STORE_NAMES.PLAYBACK_PROGRESS, clean);
  }

  public async deleteByIdsAsync(ids: readonly string[]): Promise<void> {
    for (const id of ids) {
      await this.deleteByIdAsync(id);
    }
  }
}
