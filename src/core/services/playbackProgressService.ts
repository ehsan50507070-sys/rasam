import type { IClock } from '../abstractions/IClock';
import type { IContentRepository } from '../abstractions/contentRepository';
import type { ILogger } from '../abstractions/ILogger';
import type { IPlaybackProgressRepository } from '../abstractions/playbackProgressRepository';
import { ContentStatus, isContentSoftDeleted } from '../domain/content';
import {
  buildPlaybackProgressId,
  type ContinueWatchingItem,
  type PlaybackProgressRecord,
} from '../domain/playbackProgress';

export const PLAYBACK_MIN_SAVE_SECONDS = 5;
export const PLAYBACK_THROTTLE_DELTA_SECONDS = 5;
export const PLAYBACK_COMPLETED_RATIO = 0.95;
export const PLAYBACK_COMPLETED_REMAINING_SECONDS = 10;
export const PLAYBACK_COMPLETED_MIN_DURATION_SECONDS = 60;
export const PLAYBACK_MAX_RECORDS_PER_SCOPE = 200;

export interface SavePlaybackProgressInput {
  viewerScope: string;
  contentId: number | string;
  positionSeconds: number;
  durationSeconds: number;
  /** When true (e.g. pause / ended / visibilitychange / unmount), skips delta throttling */
  forceFlush?: boolean;
  /** Explicit completion flag (e.g. HTMLMediaElement `ended` event) */
  ended?: boolean;
}

export interface SavePlaybackProgressResult {
  saved: boolean;
  reason?: 'below_min_threshold' | 'throttled' | 'invalid_input' | 'saved' | 'completed';
  record?: PlaybackProgressRecord;
}

export function isPlaybackCompleted(
  positionSeconds: number,
  durationSeconds: number,
  ended = false,
): boolean {
  if (ended) {
    return true;
  }
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    return false;
  }
  const ratio = positionSeconds / durationSeconds;
  if (ratio >= PLAYBACK_COMPLETED_RATIO) {
    return true;
  }
  if (
    durationSeconds > PLAYBACK_COMPLETED_MIN_DURATION_SECONDS &&
    durationSeconds - positionSeconds <= PLAYBACK_COMPLETED_REMAINING_SECONDS
  ) {
    return true;
  }
  return false;
}

/**
 * Stage 47 Resume Playback Service.
 * Handles throttled IndexedDB writes, smart thresholds (<5s ignored, >=95% completed),
 * 200-record LRU eviction per viewerScope, and trash/unpublished filtering.
 */
export class PlaybackProgressService {
  private readonly repository: IPlaybackProgressRepository;
  private readonly contentRepository: IContentRepository;
  private readonly clock: IClock;
  private readonly logger: ILogger;

  /** In-memory last persisted second per composite id for delta throttling */
  private readonly lastSavedPosition = new Map<string, number>();

  constructor(deps: {
    repository: IPlaybackProgressRepository;
    contentRepository: IContentRepository;
    clock: IClock;
    logger: ILogger;
  }) {
    this.repository = deps.repository;
    this.contentRepository = deps.contentRepository;
    this.clock = deps.clock;
    this.logger = deps.logger;
  }

  public async getProgressAsync(
    viewerScope: string,
    contentId: number | string,
  ): Promise<PlaybackProgressRecord | null> {
    const scope = viewerScope.trim();
    const cid = String(contentId).trim();
    if (!scope || !cid) return null;
    const id = buildPlaybackProgressId(scope, cid);
    const existing = await this.repository.getByIdAsync(id);
    if (!existing) return null;
    if (existing.completed || existing.positionSeconds < PLAYBACK_MIN_SAVE_SECONDS) {
      return existing;
    }
    return existing;
  }

  /**
   * Returns a resumable position in seconds ONLY if the clip is genuinely in-progress
   * (>= 5s and not completed). Returns `null` if finished or unstarted.
   */
  public async getResumablePositionAsync(
    viewerScope: string,
    contentId: number | string,
  ): Promise<number | null> {
    const rec = await this.getProgressAsync(viewerScope, contentId);
    if (!rec || rec.completed || rec.positionSeconds < PLAYBACK_MIN_SAVE_SECONDS) {
      return null;
    }
    return rec.positionSeconds;
  }

  public async saveProgressAsync(
    input: SavePlaybackProgressInput,
  ): Promise<SavePlaybackProgressResult> {
    const scope = (input.viewerScope ?? '').trim();
    const cid = String(input.contentId ?? '').trim();
    if (!scope || !cid) {
      return { saved: false, reason: 'invalid_input' };
    }

    const pos = Number.isFinite(input.positionSeconds)
      ? Math.max(0, Math.floor(input.positionSeconds))
      : 0;
    const dur = Number.isFinite(input.durationSeconds)
      ? Math.max(0, Math.floor(input.durationSeconds))
      : 0;

    const completed = isPlaybackCompleted(pos, dur, Boolean(input.ended));
    const id = buildPlaybackProgressId(scope, cid);

    if (!completed && pos < PLAYBACK_MIN_SAVE_SECONDS) {
      return { saved: false, reason: 'below_min_threshold' };
    }

    // Throttle writes unless forced (pause / ended / visibilitychange / unmount) or completed
    const lastPos = this.lastSavedPosition.get(id);
    if (
      !completed &&
      !input.forceFlush &&
      lastPos !== undefined &&
      Math.abs(pos - lastPos) < PLAYBACK_THROTTLE_DELTA_SECONDS
    ) {
      return { saved: false, reason: 'throttled' };
    }

    const record: PlaybackProgressRecord = {
      id,
      viewerScope: scope,
      contentId: cid,
      positionSeconds: completed ? 0 : pos,
      durationSeconds: dur,
      completed,
      updatedAt: this.clock.nowUtcIso(),
    };

    const saved = await this.repository.saveAsync(record);
    this.lastSavedPosition.set(id, saved.positionSeconds);

    // Enforce LRU cap (max 200 records per viewerScope)
    await this.enforceLruCapAsync(scope);

    return {
      saved: true,
      reason: completed ? 'completed' : 'saved',
      record: saved,
    };
  }

  public async resetProgressAsync(
    viewerScope: string,
    contentId: number | string,
  ): Promise<void> {
    const scope = viewerScope.trim();
    const cid = String(contentId).trim();
    if (!scope || !cid) return;
    const id = buildPlaybackProgressId(scope, cid);
    this.lastSavedPosition.delete(id);
    await this.repository.deleteByIdAsync(id);
  }

  public async removeFromContinueWatchingAsync(
    viewerScope: string,
    contentId: number | string,
  ): Promise<void> {
    await this.resetProgressAsync(viewerScope, contentId);
  }

  /**
   * Lists valid in-progress items for a viewerScope, strictly filtering out:
   * - completed items
   * - items below 5 seconds
   * - soft-deleted items in Stage 45 Trash (`deletedAt`)
   * - non-Published items (`Draft` / `Archived`)
   */
  public async getContinueWatchingList(
    viewerScope: string,
    limit = 12,
  ): Promise<ContinueWatchingItem[]> {
    const scope = viewerScope.trim();
    if (!scope) return [];

    const records = await this.repository.getByViewerScopeAsync(scope);
    const activeRecords = records.filter(
      (r) => !r.completed && r.positionSeconds >= PLAYBACK_MIN_SAVE_SECONDS,
    );
    if (activeRecords.length === 0) {
      return [];
    }

    const allItems = await this.contentRepository.getAllContentItems();
    const itemById = new Map<string, (typeof allItems)[number]>();
    for (const item of allItems) {
      itemById.set(String(item.id), item);
    }

    const sorted = [...activeRecords].sort(
      (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
    );

    const out: ContinueWatchingItem[] = [];
    const safeLimit = Math.max(1, Math.min(50, Math.floor(limit)));

    for (const progress of sorted) {
      const item = itemById.get(progress.contentId);
      if (!item) continue;
      if (isContentSoftDeleted(item)) continue;
      if (item.status !== ContentStatus.Published) continue;

      const effectiveDuration =
        progress.durationSeconds > 0
          ? progress.durationSeconds
          : (item.durationSeconds ?? (item.readWatchMinutes ? item.readWatchMinutes * 60 : 0));

      const percentComplete =
        effectiveDuration > 0
          ? Math.max(1, Math.min(99, Math.round((progress.positionSeconds / effectiveDuration) * 100)))
          : 5;
      const remainingSeconds =
        effectiveDuration > 0 ? Math.max(0, effectiveDuration - progress.positionSeconds) : 0;

      out.push({
        progress,
        item,
        percentComplete,
        remainingSeconds,
      });

      if (out.length >= safeLimit) {
        break;
      }
    }

    return out;
  }

  private async enforceLruCapAsync(viewerScope: string): Promise<void> {
    const records = await this.repository.getByViewerScopeAsync(viewerScope);
    if (records.length <= PLAYBACK_MAX_RECORDS_PER_SCOPE) {
      return;
    }
    const sorted = [...records].sort(
      (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt) || a.id.localeCompare(b.id),
    );
    const stale = sorted.slice(PLAYBACK_MAX_RECORDS_PER_SCOPE);
    if (stale.length > 0) {
      const staleIds = stale.map((r) => r.id);
      await this.repository.deleteByIdsAsync(staleIds);
      for (const id of staleIds) {
        this.lastSavedPosition.delete(id);
      }
      this.logger.info('PLAYBACK_PROGRESS_LRU_PRUNED', {
        viewerScope,
        prunedCount: staleIds.length,
      });
    }
  }
}
