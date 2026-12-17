import type { IClock } from '../../core/abstractions/IClock';
import type { ILogger } from '../../core/abstractions/ILogger';
import type {
  IBackupLogRepository,
  IBackupService,
} from '../../core/abstractions/backupService';

export const WEEKLY_BACKUP_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;
export const DEV_TEST_BACKUP_INTERVAL_MS = 60 * 1000;

export interface BackupSchedulerState {
  isRunning: boolean;
  intervalMs: number;
  isDevOneMinuteMode: boolean;
  lastScheduledSucceededAt: string | null;
  nextRunAtIso: string;
}

export const BACKUP_SCHEDULER_ANCHOR_STORAGE_KEY =
  'rassam_backup_scheduler_anchor_v1' as const;

function readPersistedAnchorMs(storageKey: string): number | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) {
      return null;
    }
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

function writePersistedAnchorMs(storageKey: string, valueMs: number): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    if (Number.isFinite(valueMs) && valueMs > 0) {
      window.localStorage.setItem(storageKey, String(Math.floor(valueMs)));
    }
  } catch {
    // Ignore storage quota/security errors
  }
}

export interface BackupSchedulerDependencies {
  backupService: IBackupService;
  backupLogRepository: IBackupLogRepository;
  clock: IClock;
  logger?: ILogger;
  intervalMs?: number;
  anchorStorageKey?: string;
}

export class BackupScheduler {
  private readonly backupService: IBackupService;
  private readonly backupLogRepository: IBackupLogRepository;
  private readonly clock: IClock;
  private readonly logger?: ILogger;
  private readonly anchorStorageKey: string;
  private readonly listeners = new Set<() => void>();

  private intervalMs: number;
  private isRunning = false;
  private isTickInProgress = false;
  private modeAnchorMs: number;
  private lastScheduledSucceededAt: string | null = null;
  private timerHandle: ReturnType<typeof setInterval> | null = null;

  constructor(deps: BackupSchedulerDependencies) {
    this.backupService = deps.backupService;
    this.backupLogRepository = deps.backupLogRepository;
    this.clock = deps.clock;
    this.logger = deps.logger;
    this.intervalMs = deps.intervalMs ?? WEEKLY_BACKUP_INTERVAL_MS;
    this.anchorStorageKey =
      deps.anchorStorageKey ?? BACKUP_SCHEDULER_ANCHOR_STORAGE_KEY;

    const persisted = readPersistedAnchorMs(this.anchorStorageKey);
    if (persisted !== null && this.intervalMs === WEEKLY_BACKUP_INTERVAL_MS) {
      this.modeAnchorMs = persisted;
    } else {
      this.modeAnchorMs = this.clock.now().getTime();
      if (this.intervalMs === WEEKLY_BACKUP_INTERVAL_MS) {
        writePersistedAnchorMs(this.anchorStorageKey, this.modeAnchorMs);
      }
    }
  }

  public start(): void {
    if (this.isRunning) {
      return;
    }
    this.isRunning = true;
    this.resetPollingTimer();
    void this.tickAsync();
    this.notifyListeners();
  }

  public stop(): void {
    this.isRunning = false;
    if (this.timerHandle !== null) {
      clearInterval(this.timerHandle);
      this.timerHandle = null;
    }
    this.notifyListeners();
  }

  public setIntervalMs(nextIntervalMs: number): void {
    const safeMs = Math.max(1000, Math.floor(nextIntervalMs));
    this.intervalMs = safeMs;
    if (safeMs === WEEKLY_BACKUP_INTERVAL_MS) {
      const persisted = readPersistedAnchorMs(this.anchorStorageKey);
      this.modeAnchorMs = persisted ?? this.clock.now().getTime();
      if (persisted === null) {
        writePersistedAnchorMs(this.anchorStorageKey, this.modeAnchorMs);
      }
    } else {
      this.modeAnchorMs = this.clock.now().getTime();
    }
    if (this.isRunning) {
      this.resetPollingTimer();
    }
    this.notifyListeners();
  }

  public setDevOneMinuteMode(enabled: boolean): void {
    this.setIntervalMs(
      enabled ? DEV_TEST_BACKUP_INTERVAL_MS : WEEKLY_BACKUP_INTERVAL_MS,
    );
  }

  public isDevOneMinuteMode(): boolean {
    return this.intervalMs === DEV_TEST_BACKUP_INTERVAL_MS;
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private resolveReferenceMs(lastRunMs: number): number {
    if (Number.isFinite(lastRunMs)) {
      if (this.isDevOneMinuteMode()) {
        return Math.max(lastRunMs, this.modeAnchorMs);
      }
      return lastRunMs;
    }
    return this.modeAnchorMs;
  }

  public getState(): BackupSchedulerState {
    const lastSucceededMs = this.lastScheduledSucceededAt
      ? Date.parse(this.lastScheduledSucceededAt)
      : NaN;
    const referenceMs = this.resolveReferenceMs(lastSucceededMs);
    const nextRunAtIso = new Date(referenceMs + this.intervalMs).toISOString();

    return {
      isRunning: this.isRunning,
      intervalMs: this.intervalMs,
      isDevOneMinuteMode: this.isDevOneMinuteMode(),
      lastScheduledSucceededAt: this.lastScheduledSucceededAt,
      nextRunAtIso,
    };
  }

  public async tickAsync(): Promise<{ executed: boolean; backupLogId?: number }> {
    if (this.isTickInProgress) {
      return { executed: false };
    }

    this.isTickInProgress = true;
    try {
      const logs = await this.backupLogRepository.listBackupLogsAsync();
      const latestSucceeded = [...logs]
        .filter((l) => l.status === 'Succeeded')
        .sort((a, b) => {
          const cmp = b.startedAt.localeCompare(a.startedAt);
          return cmp !== 0 ? cmp : b.id - a.id;
        })[0];

      const prevLastAt = this.lastScheduledSucceededAt;
      this.lastScheduledSucceededAt = latestSucceeded?.startedAt ?? null;
      if (prevLastAt !== this.lastScheduledSucceededAt) {
        this.notifyListeners();
      }

      const lastRunMs = latestSucceeded ? Date.parse(latestSucceeded.startedAt) : NaN;
      const referenceMs = this.resolveReferenceMs(lastRunMs);
      const nowMs = this.clock.now().getTime();

      if (nowMs - referenceMs < this.intervalMs) {
        return { executed: false };
      }

      const result = await this.backupService.runBackupAsync('SYSTEM', 'Scheduled');
      if (result.ok && result.backupLog) {
        this.lastScheduledSucceededAt = result.backupLog.startedAt;
        this.notifyListeners();
        return {
          executed: true,
          backupLogId: result.backupLog.id,
        };
      }

      return { executed: false };
    } catch (error) {
      this.logger?.error('BACKUP_SCHEDULER_TICK_FAILED', {
        error: error instanceof Error ? error.message : String(error),
      });
      return { executed: false };
    } finally {
      this.isTickInProgress = false;
    }
  }

  private resetPollingTimer(): void {
    if (this.timerHandle !== null) {
      clearInterval(this.timerHandle);
      this.timerHandle = null;
    }
    const cadenceMs = Math.max(
      1000,
      Math.min(Math.floor(this.intervalMs / 12), 60_000),
    );
    this.timerHandle = setInterval(() => {
      void this.tickAsync();
    }, cadenceMs);
  }

  private notifyListeners(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch {
        // Ignore subscriber errors
      }
    }
  }
}
