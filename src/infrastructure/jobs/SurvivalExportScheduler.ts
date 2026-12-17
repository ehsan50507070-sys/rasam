import type { IClock } from '../../core/abstractions/IClock';
import type { IDataStore } from '../../core/abstractions/IDataStore';
import type { ILogger } from '../../core/abstractions/ILogger';
import type { ISurvivalExportRepository } from '../../core/abstractions/survivalExportRepository';
import {
  SURVIVAL_EXPORT_INTERVAL_MS,
  type SurvivalExportRecord,
  type SurvivalPurgeReport,
} from '../../core/domain/survivalExport';
import type { SurvivalExportService } from '../../core/services/survivalExportService';

export const SURVIVAL_LAST_AUTO_EXPORT_META_KEY =
  'stage40_survival_last_auto_export_at_v1' as const;

export const DEFAULT_SURVIVAL_INTERVAL_MS = SURVIVAL_EXPORT_INTERVAL_MS;
export const DEV_TEST_SURVIVAL_INTERVAL_MS = 60 * 1000;

const NORMAL_POLL_MS = 15 * 60 * 1000;
const DEV_TEST_POLL_MS = 5 * 1000;

export interface SurvivalSchedulerState {
  isRunning: boolean;
  isDevOneMinuteMode: boolean;
  intervalMs: number;
  lastAutoExportAt: string | null;
  nextAutoExportAt: string | null;
  lastTickAt: string | null;
  lastPurgeReport: SurvivalPurgeReport | null;
}

export interface SurvivalSchedulerTickResult {
  purgeReport: SurvivalPurgeReport;
  createdRecord: SurvivalExportRecord | null;
  skippedReason?: 'BUSY' | 'NOT_DUE';
}

export interface SurvivalExportSchedulerOptions {
  survivalExportService: SurvivalExportService;
  repository: ISurvivalExportRepository;
  dataStore: IDataStore;
  clock: IClock;
  logger: ILogger;
  intervalMs?: number;
}

export const SURVIVAL_SCHEDULER_ANCHOR_STORAGE_KEY =
  'rassam_survival_scheduler_anchor_v1' as const;

function readPersistedSurvivalAnchorMs(): number | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    const raw = window.localStorage.getItem(SURVIVAL_SCHEDULER_ANCHOR_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

function writePersistedSurvivalAnchorMs(ms: number): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    if (Number.isFinite(ms) && ms > 0) {
      window.localStorage.setItem(
        SURVIVAL_SCHEDULER_ANCHOR_STORAGE_KEY,
        String(Math.floor(ms)),
      );
    }
  } catch {
    // Ignore storage errors
  }
}

export class SurvivalExportScheduler {
  private readonly survivalExportService: SurvivalExportService;
  private readonly repository: ISurvivalExportRepository;
  private readonly dataStore: IDataStore;
  private readonly clock: IClock;
  private readonly logger: ILogger;

  private intervalMs: number;
  private initialAnchorMs: number;
  private isDevOneMinuteModeFlag = false;
  private timerHandle: ReturnType<typeof setInterval> | null = null;
  private isTickInProgress = false;
  private lastAutoExportAt: string | null = null;
  private lastTickAt: string | null = null;
  private lastPurgeReport: SurvivalPurgeReport | null = null;
  private readonly listeners = new Set<() => void>();

  constructor(options: SurvivalExportSchedulerOptions) {
    this.survivalExportService = options.survivalExportService;
    this.repository = options.repository;
    this.dataStore = options.dataStore;
    this.clock = options.clock;
    this.logger = options.logger;
    this.intervalMs = options.intervalMs ?? DEFAULT_SURVIVAL_INTERVAL_MS;

    const persisted = readPersistedSurvivalAnchorMs();
    if (persisted !== null) {
      this.initialAnchorMs = persisted;
    } else {
      this.initialAnchorMs = this.clock.now().getTime();
      writePersistedSurvivalAnchorMs(this.initialAnchorMs);
    }
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitChange(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch {
        // Ignore subscriber error
      }
    }
  }

  public isDevOneMinuteMode(): boolean {
    return this.isDevOneMinuteModeFlag;
  }

  public getState(): SurvivalSchedulerState {
    let nextAutoExportAt: string | null = null;
    if (this.lastAutoExportAt) {
      const lastMs = Date.parse(this.lastAutoExportAt);
      if (Number.isFinite(lastMs)) {
        nextAutoExportAt = new Date(lastMs + this.intervalMs).toISOString();
      }
    } else {
      nextAutoExportAt = new Date(this.initialAnchorMs + this.intervalMs).toISOString();
    }

    return {
      isRunning: this.timerHandle !== null,
      isDevOneMinuteMode: this.isDevOneMinuteModeFlag,
      intervalMs: this.intervalMs,
      lastAutoExportAt: this.lastAutoExportAt,
      nextAutoExportAt,
      lastTickAt: this.lastTickAt,
      lastPurgeReport: this.lastPurgeReport ? { ...this.lastPurgeReport } : null,
    };
  }

  public setIntervalMs(ms: number): void {
    if (!Number.isFinite(ms) || ms < 1000) {
      return;
    }
    this.intervalMs = Math.floor(ms);
    this.isDevOneMinuteModeFlag = this.intervalMs === DEV_TEST_SURVIVAL_INTERVAL_MS;
    if (this.timerHandle !== null) {
      this.stop();
      this.start();
    } else {
      this.emitChange();
    }
  }

  public setDevOneMinuteMode(enabled: boolean): void {
    this.isDevOneMinuteModeFlag = enabled;
    this.intervalMs = enabled
      ? DEV_TEST_SURVIVAL_INTERVAL_MS
      : DEFAULT_SURVIVAL_INTERVAL_MS;

    if (this.timerHandle !== null) {
      this.stop();
      this.start();
    } else {
      this.emitChange();
    }
  }

  public start(): void {
    if (this.timerHandle !== null) {
      return;
    }
    const pollMs = this.isDevOneMinuteModeFlag ? DEV_TEST_POLL_MS : NORMAL_POLL_MS;
    this.timerHandle = setInterval(() => {
      void this.tickAsync();
    }, pollMs);
    this.emitChange();
    void this.tickAsync();
  }

  public stop(): void {
    if (this.timerHandle !== null) {
      clearInterval(this.timerHandle);
      this.timerHandle = null;
      this.emitChange();
    }
  }

  private async resolveLastScheduledTimestampMsAsync(): Promise<number | null> {
    let latestMs: number | null = null;

    try {
      const meta = await this.dataStore.getMeta(SURVIVAL_LAST_AUTO_EXPORT_META_KEY);
      if (meta && meta.value) {
        const parsed = Date.parse(meta.value);
        if (Number.isFinite(parsed)) {
          latestMs = parsed;
        }
      }
    } catch {
      // Ignore meta read error
    }

    try {
      const records = await this.repository.listRecordsAsync();
      for (const rec of records) {
        if (rec.trigger !== 'Scheduled') {
          continue;
        }
        const parsed = Date.parse(rec.createdAt);
        if (Number.isFinite(parsed) && (latestMs === null || parsed > latestMs)) {
          latestMs = parsed;
        }
      }
    } catch {
      // Ignore repository read error
    }

    return latestMs;
  }

  public async tickAsync(): Promise<SurvivalSchedulerTickResult> {
    if (this.isTickInProgress) {
      return {
        purgeReport: {
          purgedCount: 0,
          freedBytes: 0,
          purgedIds: [],
          checkedAt: this.clock.nowUtcIso(),
        },
        createdRecord: null,
        skippedReason: 'BUSY',
      };
    }

    this.isTickInProgress = true;
    try {
      const nowDate = this.clock.now();
      const nowMs = nowDate.getTime();
      const nowIso = nowDate.toISOString();
      this.lastTickAt = nowIso;

      // Always purge expired unused archives first
      const purgeReport =
        await this.survivalExportService.purgeExpiredUnusedExportsAsync();
      this.lastPurgeReport = purgeReport;

      const lastScheduledMs = await this.resolveLastScheduledTimestampMsAsync();
      if (lastScheduledMs !== null) {
        this.lastAutoExportAt = new Date(lastScheduledMs).toISOString();
      }

      const isDue =
        lastScheduledMs === null || nowMs - lastScheduledMs >= this.intervalMs;

      if (!isDue) {
        this.emitChange();
        return {
          purgeReport,
          createdRecord: null,
          skippedReason: 'NOT_DUE',
        };
      }

      const result = await this.survivalExportService.generateAndStoreExportAsync(
        'SYSTEM',
        'excel_xls',
        'Scheduled',
      );

      if (result.ok && result.record) {
        this.lastAutoExportAt = result.record.createdAt;
        try {
          await this.dataStore.setMeta({
            key: SURVIVAL_LAST_AUTO_EXPORT_META_KEY,
            value: result.record.createdAt,
            updatedAtUtc: nowIso,
          });
        } catch {
          // Non-fatal metadata update failure
        }
        this.emitChange();
        return {
          purgeReport,
          createdRecord: result.record,
        };
      }

      this.emitChange();
      return {
        purgeReport,
        createdRecord: null,
      };
    } catch (error) {
      this.logger.warn('SURVIVAL_SCHEDULER_TICK_FAILED', {
        error: error instanceof Error ? error.message : String(error),
      });
      this.emitChange();
      return {
        purgeReport: {
          purgedCount: 0,
          freedBytes: 0,
          purgedIds: [],
          checkedAt: this.clock.nowUtcIso(),
        },
        createdRecord: null,
      };
    } finally {
      this.isTickInProgress = false;
    }
  }
}
