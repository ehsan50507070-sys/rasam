import type { IContentRequestRepository } from '../abstractions/contentRequestRepository';
import type { IClock } from '../abstractions/IClock';
import {
  ContentRequestStatus,
  type ContentRequestItem,
} from '../domain/requests';

export type ClubAdapterMode = 'local_preview' | 'backend_http';

export type ClubActivityType =
  | 'daily_login'
  | 'content_view'
  | 'game_complete'
  | 'content_submission_approved'
  | 'cultural_vow_participation_approved';

export const ALL_CLUB_ACTIVITY_TYPES: readonly ClubActivityType[] = [
  'daily_login',
  'content_view',
  'game_complete',
  'content_submission_approved',
  'cultural_vow_participation_approved',
] as const;

export interface ClubRulesConfig {
  /** Coins awarded per unique content item viewed/read */
  contentViewCoins: number;
  /** Minimum real cumulative playback percent for Video, Film, Audio (10..100) */
  minMediaWatchPercent: number;
  /** Minimum active visible dwell seconds for Article, Book, PDF, Image, Presentation (5..600) */
  minNonMediaViewSeconds: number;
  /** Daily coin cap from content views/reads */
  dailyContentCoinCap: number;
  /** Coins awarded per valid completed educational game run */
  gameCompleteCoins: number;
  /** Minimum active gameplay duration in seconds to earn club coins */
  minGameDurationSeconds: number;
  /** Daily coin cap from educational games */
  dailyGameCoinCap: number;
  /** Coins awarded once when admin approves a user's content submission */
  approvedContentSubmissionCoins: number;
  /** Coins awarded once when admin accepts/completes a user's NON-FINANCIAL cultural vow */
  approvedNonFinancialVowCoins: number;
  /** Exact 7-day progressive login streak coin rewards (Day 1..Day 7) */
  dailyStreakRewards: [number, number, number, number, number, number, number];
  /**
   * Overall daily coin cap for automatic activities (content views, game completions,
   * and daily login claims). Admin-approved contribution rewards (content submissions
   * and non-financial cultural vows) are intentionally exempt so delayed admin reviews
   * never penalize contributors.
   */
  dailyTotalCoinCap: number;
}

export const DEFAULT_CLUB_RULES_CONFIG: Readonly<ClubRulesConfig> = Object.freeze({
  contentViewCoins: 5,
  minMediaWatchPercent: 60,
  minNonMediaViewSeconds: 30,
  dailyContentCoinCap: 50,
  gameCompleteCoins: 10,
  minGameDurationSeconds: 30,
  dailyGameCoinCap: 50,
  approvedContentSubmissionCoins: 25,
  approvedNonFinancialVowCoins: 30,
  dailyStreakRewards: [5, 10, 15, 20, 25, 35, 50] as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ],
  dailyTotalCoinCap: 150,
});

export interface ClubLedgerEntry {
  id: number;
  userId: number;
  userDisplayName: string;
  activityType: ClubActivityType;
  delta: number;
  title: string;
  dedupKey: string;
  /** Local calendar date key YYYY-MM-DD */
  dateKey: string;
  metadata?: Record<string, string | number | boolean>;
  createdAt: string;
}

export interface ClubDailyStreakState {
  userId: number;
  /** Last claimed day index (0 if never claimed or streak expired, 1..7 otherwise) */
  currentDayIndex: number;
  /** Next day index that will be awarded on claim (1..7) */
  nextClaimDayIndex: number;
  /** Local YYYY-MM-DD of the most recent claim, or null */
  lastClaimDate: string | null;
  claimedToday: boolean;
  todayDateKey: string;
  /** Coins user will receive (or already received today if claimedToday) */
  todayRewardCoins: number;
  streakRewards: [number, number, number, number, number, number, number];
  /** Whether the previous streak was reset due to a missed day or completed 7-day cycle */
  wasResetForNewCycle: boolean;
}

export interface ClubDailyQuotaSummary {
  dateKey: string;
  contentCoinsToday: number;
  gameCoinsToday: number;
  dailyLoginCoinsToday: number;
  autoTotalCoinsToday: number;
}

export interface GrantActivityCoinsPayload {
  userId: number;
  userDisplayName: string;
  activityType: ClubActivityType;
  coins: number;
  title: string;
  dedupKey: string;
  /**
   * Automatic activities (content_view, game_complete, daily_login) respect
   * category & dailyTotalCoinCap. Admin-approved rewards are exempt from dailyTotalCoinCap.
   */
  subjectToDailyTotalCap: boolean;
  categoryDailyCap?: number;
  metadata?: Record<string, string | number | boolean>;
}

export interface ClubCoinGrantOutcome {
  ok: boolean;
  granted: boolean;
  coinsGranted: number;
  balance: number;
  entry?: ClubLedgerEntry;
  reasonCode?:
    | 'ALREADY_CLAIMED'
    | 'DAILY_CATEGORY_CAP_REACHED'
    | 'DAILY_TOTAL_CAP_REACHED'
    | 'ZERO_REWARD'
    | 'INVALID_INPUT';
}

export interface ClubDailyLoginClaimOutcome {
  ok: boolean;
  claimed: boolean;
  coinsGranted: number;
  dayIndex: number;
  balance: number;
  entry?: ClubLedgerEntry;
  streakState: ClubDailyStreakState;
  reasonCode?: 'ALREADY_CLAIMED_TODAY' | 'DAILY_TOTAL_CAP_REACHED' | 'ZERO_REWARD';
}

export interface ClubBackendAdapter {
  readonly mode: ClubAdapterMode;
  getUserBalance(userId: number): Promise<number>;
  listUserLedger(userId: number): Promise<ClubLedgerEntry[]>;
  listAllLedger(): Promise<ClubLedgerEntry[]>;
  getDailyQuotaSummary(userId: number, now?: Date): Promise<ClubDailyQuotaSummary>;
  getDailyStreakState(
    userId: number,
    rules: ClubRulesConfig,
    now?: Date,
  ): Promise<ClubDailyStreakState>;
  claimDailyLoginReward(
    userId: number,
    userDisplayName: string,
    rules: ClubRulesConfig,
    now?: Date,
  ): Promise<ClubDailyLoginClaimOutcome>;
  grantActivityCoins(
    payload: GrantActivityCoinsPayload,
    rules: ClubRulesConfig,
    now?: Date,
  ): Promise<ClubCoinGrantOutcome>;
}

// ============================================================================
// Pure Calendar, Validation & Serialization Helpers
// ============================================================================

/**
 * Formats a Date into local calendar date key `YYYY-MM-DD`.
 * Used strictly as the canonical day boundary for 7-day login streaks and daily caps.
 */
export function getLocalCalendarDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Computes exact whole-day difference `laterYmd - earlierYmd` using UTC midnight
 * of the parsed calendar components so DST transitions never cause 23h/25h drift.
 */
export function diffCalendarDays(earlierYmd: string, laterYmd: string): number {
  const m1 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(earlierYmd.trim());
  const m2 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(laterYmd.trim());
  if (!m1 || !m2) {
    return Number.NaN;
  }
  const t1 = Date.UTC(Number(m1[1]), Number(m1[2]) - 1, Number(m1[3]));
  const t2 = Date.UTC(Number(m2[1]), Number(m2[2]) - 1, Number(m2[3]));
  return Math.round((t2 - t1) / 86_400_000);
}

export function sanitizeClubText(raw: string | null | undefined, maxLen: number): string {
  if (!raw || typeof raw !== 'string') {
    return '';
  }
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function clampInt(raw: unknown, min: number, max: number, fallback: number): number {
  const parsed =
    typeof raw === 'number'
      ? Math.floor(raw)
      : typeof raw === 'string' && raw.trim().length > 0
        ? Number.parseInt(raw.trim(), 10)
        : Number.NaN;
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, parsed));
}

export function parseClubRulesConfigJson(
  rawJson: string | null | undefined,
): ClubRulesConfig {
  const fallback: ClubRulesConfig = {
    ...DEFAULT_CLUB_RULES_CONFIG,
    dailyStreakRewards: [...DEFAULT_CLUB_RULES_CONFIG.dailyStreakRewards] as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ],
  };

  if (!rawJson || typeof rawJson !== 'string') {
    return fallback;
  }

  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object') {
      return fallback;
    }
    const rec = parsed as Record<string, unknown>;
    const rawStreak = Array.isArray(rec.dailyStreakRewards)
      ? rec.dailyStreakRewards
      : [];
    const streakRewards: [number, number, number, number, number, number, number] = [
      clampInt(rawStreak[0], 0, 2000, fallback.dailyStreakRewards[0]),
      clampInt(rawStreak[1], 0, 2000, fallback.dailyStreakRewards[1]),
      clampInt(rawStreak[2], 0, 2000, fallback.dailyStreakRewards[2]),
      clampInt(rawStreak[3], 0, 2000, fallback.dailyStreakRewards[3]),
      clampInt(rawStreak[4], 0, 2000, fallback.dailyStreakRewards[4]),
      clampInt(rawStreak[5], 0, 2000, fallback.dailyStreakRewards[5]),
      clampInt(rawStreak[6], 0, 2000, fallback.dailyStreakRewards[6]),
    ];

    return {
      contentViewCoins: clampInt(rec.contentViewCoins, 0, 1000, fallback.contentViewCoins),
      minMediaWatchPercent: clampInt(
        rec.minMediaWatchPercent,
        10,
        100,
        fallback.minMediaWatchPercent,
      ),
      minNonMediaViewSeconds: clampInt(
        rec.minNonMediaViewSeconds,
        5,
        600,
        fallback.minNonMediaViewSeconds,
      ),
      dailyContentCoinCap: clampInt(
        rec.dailyContentCoinCap,
        0,
        10000,
        fallback.dailyContentCoinCap,
      ),
      gameCompleteCoins: clampInt(
        rec.gameCompleteCoins,
        0,
        1000,
        fallback.gameCompleteCoins,
      ),
      minGameDurationSeconds: clampInt(
        rec.minGameDurationSeconds,
        5,
        600,
        fallback.minGameDurationSeconds,
      ),
      dailyGameCoinCap: clampInt(rec.dailyGameCoinCap, 0, 10000, fallback.dailyGameCoinCap),
      approvedContentSubmissionCoins: clampInt(
        rec.approvedContentSubmissionCoins,
        0,
        2000,
        fallback.approvedContentSubmissionCoins,
      ),
      approvedNonFinancialVowCoins: clampInt(
        rec.approvedNonFinancialVowCoins,
        0,
        2000,
        fallback.approvedNonFinancialVowCoins,
      ),
      dailyStreakRewards: streakRewards,
      dailyTotalCoinCap: clampInt(
        rec.dailyTotalCoinCap,
        0,
        20000,
        fallback.dailyTotalCoinCap,
      ),
    };
  } catch {
    return fallback;
  }
}

export function validateClubRulesInput(
  input: ClubRulesConfig,
): { valid: true; normalized: ClubRulesConfig } | { valid: false; errorCode: string } {
  const checkIntRange = (val: number, min: number, max: number) =>
    Number.isInteger(val) && val >= min && val <= max;

  if (!checkIntRange(input.minMediaWatchPercent, 10, 100)) {
    return { valid: false, errorCode: 'INVALID_MEDIA_PERCENT' };
  }
  if (!checkIntRange(input.minNonMediaViewSeconds, 5, 600)) {
    return { valid: false, errorCode: 'INVALID_NON_MEDIA_SECONDS' };
  }
  if (!checkIntRange(input.minGameDurationSeconds, 5, 600)) {
    return { valid: false, errorCode: 'INVALID_GAME_SECONDS' };
  }
  if (
    !checkIntRange(input.contentViewCoins, 0, 1000) ||
    !checkIntRange(input.gameCompleteCoins, 0, 1000) ||
    !checkIntRange(input.approvedContentSubmissionCoins, 0, 2000) ||
    !checkIntRange(input.approvedNonFinancialVowCoins, 0, 2000) ||
    !checkIntRange(input.dailyContentCoinCap, 0, 10000) ||
    !checkIntRange(input.dailyGameCoinCap, 0, 10000) ||
    !checkIntRange(input.dailyTotalCoinCap, 0, 20000)
  ) {
    return { valid: false, errorCode: 'INVALID_COIN_OR_CAP' };
  }
  if (
    !Array.isArray(input.dailyStreakRewards) ||
    input.dailyStreakRewards.length !== 7 ||
    !input.dailyStreakRewards.every((n) => checkIntRange(n, 0, 2000))
  ) {
    return { valid: false, errorCode: 'INVALID_STREAK_REWARDS' };
  }

  return {
    valid: true,
    normalized: {
      contentViewCoins: input.contentViewCoins,
      minMediaWatchPercent: input.minMediaWatchPercent,
      minNonMediaViewSeconds: input.minNonMediaViewSeconds,
      dailyContentCoinCap: input.dailyContentCoinCap,
      gameCompleteCoins: input.gameCompleteCoins,
      minGameDurationSeconds: input.minGameDurationSeconds,
      dailyGameCoinCap: input.dailyGameCoinCap,
      approvedContentSubmissionCoins: input.approvedContentSubmissionCoins,
      approvedNonFinancialVowCoins: input.approvedNonFinancialVowCoins,
      dailyStreakRewards: [
        input.dailyStreakRewards[0],
        input.dailyStreakRewards[1],
        input.dailyStreakRewards[2],
        input.dailyStreakRewards[3],
        input.dailyStreakRewards[4],
        input.dailyStreakRewards[5],
        input.dailyStreakRewards[6],
      ],
      dailyTotalCoinCap: input.dailyTotalCoinCap,
    },
  };
}

// ============================================================================
// Internal Payload Parsers for Isolated IndexedDB v35 Storage
// ============================================================================

interface ClubLedgerStoredPayload {
  userDisplayName: string;
  activityType: ClubActivityType;
  delta: number;
  dedupKey: string;
  dateKey: string;
  subjectToDailyTotalCap?: boolean;
  metadata?: Record<string, string | number | boolean>;
}

interface ClubDailyStreakStoredPayload {
  lastDayIndex: number;
  lastClaimDate: string;
}

function safeParseJsonObject(raw: string | null | undefined): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'string') {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function isClubActivityType(value: unknown): value is ClubActivityType {
  return (
    typeof value === 'string' &&
    (ALL_CLUB_ACTIVITY_TYPES as readonly string[]).includes(value)
  );
}

function toClubLedgerEntry(item: ContentRequestItem): ClubLedgerEntry | null {
  if (item.recordType !== 'club_ledger') {
    return null;
  }
  const payload = safeParseJsonObject(item.payloadJson);
  if (!payload || !isClubActivityType(payload.activityType)) {
    return null;
  }
  const delta =
    typeof payload.delta === 'number' && Number.isFinite(payload.delta)
      ? Math.trunc(payload.delta)
      : 0;
  const dedupKey = typeof payload.dedupKey === 'string' ? payload.dedupKey : '';
  const dateKey = typeof payload.dateKey === 'string' ? payload.dateKey : '';
  const userDisplayName =
    typeof payload.userDisplayName === 'string' && payload.userDisplayName.trim().length > 0
      ? payload.userDisplayName.trim()
      : `#${item.userId}`;

  const metadata: Record<string, string | number | boolean> | undefined =
    payload.metadata && typeof payload.metadata === 'object' && !Array.isArray(payload.metadata)
      ? (payload.metadata as Record<string, string | number | boolean>)
      : undefined;

  return {
    id: item.id,
    userId: item.userId,
    userDisplayName,
    activityType: payload.activityType,
    delta,
    title: item.title,
    dedupKey,
    dateKey,
    ...(metadata ? { metadata } : {}),
    createdAt: item.createdAt,
  };
}

function isAutoCappedActivity(activityType: ClubActivityType): boolean {
  return (
    activityType === 'content_view' ||
    activityType === 'game_complete' ||
    activityType === 'daily_login'
  );
}

// ============================================================================
// LocalPreviewClubAdapter (IndexedDB v35 zero-migration preview adapter)
// ============================================================================

export class LocalPreviewClubAdapter implements ClubBackendAdapter {
  public readonly mode: ClubAdapterMode = 'local_preview';
  private readonly requestRepo: IContentRequestRepository;
  private readonly clock: IClock;

  constructor(requestRepo: IContentRequestRepository, clock: IClock) {
    this.requestRepo = requestRepo;
    this.clock = clock;
  }

  private async readAllLedgerItemsRawAsync(): Promise<ContentRequestItem[]> {
    const all = await this.requestRepo.getAllContentRequests();
    return all.filter((item) => item.recordType === 'club_ledger');
  }

  private async readUserLedgerItemsAsync(userId: number): Promise<ClubLedgerEntry[]> {
    const byUser = await this.requestRepo.getContentRequestsByUserId(userId);
    const entries: ClubLedgerEntry[] = [];
    for (const raw of byUser) {
      const parsed = toClubLedgerEntry(raw);
      if (parsed) {
        entries.push(parsed);
      }
    }
    return entries.sort((a, b) => {
      const cmp = b.createdAt.localeCompare(a.createdAt);
      return cmp !== 0 ? cmp : b.id - a.id;
    });
  }

  private async readUserStreakRecordAsync(
    userId: number,
  ): Promise<{ raw: ContentRequestItem; payload: ClubDailyStreakStoredPayload } | null> {
    const byUser = await this.requestRepo.getContentRequestsByUserId(userId);
    const streakRecords = byUser.filter((r) => r.recordType === 'club_daily_streak');
    if (streakRecords.length === 0) {
      return null;
    }
    const latest = streakRecords.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    const parsed = safeParseJsonObject(latest.payloadJson);
    const lastDayIndex =
      typeof parsed?.lastDayIndex === 'number' && Number.isInteger(parsed.lastDayIndex)
        ? Math.min(7, Math.max(0, parsed.lastDayIndex))
        : 0;
    const lastClaimDate =
      typeof parsed?.lastClaimDate === 'string' ? parsed.lastClaimDate.trim() : '';
    return {
      raw: latest,
      payload: { lastDayIndex, lastClaimDate },
    };
  }

  public async getUserBalance(userId: number): Promise<number> {
    const entries = await this.readUserLedgerItemsAsync(userId);
    let total = 0;
    for (const entry of entries) {
      total += entry.delta;
    }
    return Math.max(0, total);
  }

  public async listUserLedger(userId: number): Promise<ClubLedgerEntry[]> {
    return this.readUserLedgerItemsAsync(userId);
  }

  public async listAllLedger(): Promise<ClubLedgerEntry[]> {
    const rawItems = await this.readAllLedgerItemsRawAsync();
    const entries: ClubLedgerEntry[] = [];
    for (const raw of rawItems) {
      const parsed = toClubLedgerEntry(raw);
      if (parsed) {
        entries.push(parsed);
      }
    }
    return entries.sort((a, b) => {
      const cmp = b.createdAt.localeCompare(a.createdAt);
      return cmp !== 0 ? cmp : b.id - a.id;
    });
  }

  public async getDailyQuotaSummary(
    userId: number,
    now?: Date,
  ): Promise<ClubDailyQuotaSummary> {
    const todayDateKey = getLocalCalendarDateKey(now ?? this.clock.now());
    const entries = await this.readUserLedgerItemsAsync(userId);
    let contentCoinsToday = 0;
    let gameCoinsToday = 0;
    let dailyLoginCoinsToday = 0;
    let autoTotalCoinsToday = 0;

    for (const entry of entries) {
      if (entry.dateKey !== todayDateKey || entry.delta <= 0) {
        continue;
      }
      if (entry.activityType === 'content_view') {
        contentCoinsToday += entry.delta;
      } else if (entry.activityType === 'game_complete') {
        gameCoinsToday += entry.delta;
      } else if (entry.activityType === 'daily_login') {
        dailyLoginCoinsToday += entry.delta;
      }
      if (isAutoCappedActivity(entry.activityType)) {
        autoTotalCoinsToday += entry.delta;
      }
    }

    return {
      dateKey: todayDateKey,
      contentCoinsToday,
      gameCoinsToday,
      dailyLoginCoinsToday,
      autoTotalCoinsToday,
    };
  }

  public async getDailyStreakState(
    userId: number,
    rules: ClubRulesConfig,
    now?: Date,
  ): Promise<ClubDailyStreakState> {
    const effectiveNow = now ?? this.clock.now();
    const todayDateKey = getLocalCalendarDateKey(effectiveNow);
    const existing = await this.readUserStreakRecordAsync(userId);
    const streakRewards = [...rules.dailyStreakRewards] as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ];

    if (!existing || !existing.payload.lastClaimDate || existing.payload.lastDayIndex < 1) {
      return {
        userId,
        currentDayIndex: 0,
        nextClaimDayIndex: 1,
        lastClaimDate: null,
        claimedToday: false,
        todayDateKey,
        todayRewardCoins: streakRewards[0],
        streakRewards,
        wasResetForNewCycle: false,
      };
    }

    const { lastClaimDate, lastDayIndex } = existing.payload;
    const diff = diffCalendarDays(lastClaimDate, todayDateKey);

    // Already claimed today (or clock drifted backwards to same/earlier day)
    if (!Number.isFinite(diff) || diff <= 0) {
      const clampedDay = Math.min(7, Math.max(1, lastDayIndex));
      return {
        userId,
        currentDayIndex: clampedDay,
        nextClaimDayIndex: clampedDay === 7 ? 1 : clampedDay + 1,
        lastClaimDate,
        claimedToday: true,
        todayDateKey,
        todayRewardCoins: streakRewards[clampedDay - 1],
        streakRewards,
        wasResetForNewCycle: false,
      };
    }

    // Consecutive day (yesterday -> today)
    if (diff === 1) {
      if (lastDayIndex >= 7) {
        // Completed 7-day cycle -> start fresh week at Day 1
        return {
          userId,
          currentDayIndex: 0,
          nextClaimDayIndex: 1,
          lastClaimDate,
          claimedToday: false,
          todayDateKey,
          todayRewardCoins: streakRewards[0],
          streakRewards,
          wasResetForNewCycle: true,
        };
      }
      const nextDay = lastDayIndex + 1;
      return {
        userId,
        currentDayIndex: lastDayIndex,
        nextClaimDayIndex: nextDay,
        lastClaimDate,
        claimedToday: false,
        todayDateKey,
        todayRewardCoins: streakRewards[nextDay - 1],
        streakRewards,
        wasResetForNewCycle: false,
      };
    }

    // Missed at least one calendar day -> reset to Day 1
    return {
      userId,
      currentDayIndex: 0,
      nextClaimDayIndex: 1,
      lastClaimDate,
      claimedToday: false,
      todayDateKey,
      todayRewardCoins: streakRewards[0],
      streakRewards,
      wasResetForNewCycle: true,
    };
  }

  public async claimDailyLoginReward(
    userId: number,
    userDisplayName: string,
    rules: ClubRulesConfig,
    now?: Date,
  ): Promise<ClubDailyLoginClaimOutcome> {
    const effectiveNow = now ?? this.clock.now();
    const stateBefore = await this.getDailyStreakState(userId, rules, effectiveNow);
    const currentBalance = await this.getUserBalance(userId);

    if (stateBefore.claimedToday) {
      return {
        ok: false,
        claimed: false,
        coinsGranted: 0,
        dayIndex: stateBefore.currentDayIndex,
        balance: currentBalance,
        streakState: stateBefore,
        reasonCode: 'ALREADY_CLAIMED_TODAY',
      };
    }

    const nextDay = stateBefore.nextClaimDayIndex;
    const rewardCoins = rules.dailyStreakRewards[nextDay - 1] ?? 0;
    if (rewardCoins <= 0) {
      return {
        ok: false,
        claimed: false,
        coinsGranted: 0,
        dayIndex: nextDay,
        balance: currentBalance,
        streakState: stateBefore,
        reasonCode: 'ZERO_REWARD',
      };
    }

    const dedupKey = `daily_login:${userId}:${stateBefore.todayDateKey}`;
    const grantRes = await this.grantActivityCoins(
      {
        userId,
        userDisplayName,
        activityType: 'daily_login',
        coins: rewardCoins,
        title: `امتیاز روزانه ورود (روز ${nextDay} از ۷)`,
        dedupKey,
        subjectToDailyTotalCap: true,
        metadata: { dayIndex: nextDay },
      },
      rules,
      effectiveNow,
    );

    if (!grantRes.ok || !grantRes.granted) {
      return {
        ok: false,
        claimed: false,
        coinsGranted: 0,
        dayIndex: nextDay,
        balance: grantRes.balance,
        streakState: stateBefore,
        reasonCode:
          grantRes.reasonCode === 'ALREADY_CLAIMED'
            ? 'ALREADY_CLAIMED_TODAY'
            : grantRes.reasonCode === 'DAILY_TOTAL_CAP_REACHED'
              ? 'DAILY_TOTAL_CAP_REACHED'
              : 'ZERO_REWARD',
      };
    }

    // Persist updated streak state
    const existingStreak = await this.readUserStreakRecordAsync(userId);
    const nowIso = effectiveNow.toISOString();
    const nextPayload: ClubDailyStreakStoredPayload = {
      lastDayIndex: nextDay,
      lastClaimDate: stateBefore.todayDateKey,
    };

    if (existingStreak) {
      await this.requestRepo.updateContentRequest({
        ...existingStreak.raw,
        title: `Club Daily Streak #${userId}`,
        description: `Day ${nextDay} (${stateBefore.todayDateKey})`,
        payloadJson: JSON.stringify(nextPayload),
        updatedAt: nowIso,
      });
    } else {
      await this.requestRepo.createContentRequest({
        userId,
        title: `Club Daily Streak #${userId}`,
        description: `Day ${nextDay} (${stateBefore.todayDateKey})`,
        link: null,
        status: ContentRequestStatus.Done,
        adminNote: null,
        linkedContentId: null,
        createdAt: nowIso,
        updatedAt: nowIso,
        recordType: 'club_daily_streak',
        payloadJson: JSON.stringify(nextPayload),
      });
    }

    const updatedState = await this.getDailyStreakState(userId, rules, effectiveNow);
    return {
      ok: true,
      claimed: true,
      coinsGranted: grantRes.coinsGranted,
      dayIndex: nextDay,
      balance: grantRes.balance,
      entry: grantRes.entry,
      streakState: updatedState,
    };
  }

  public async grantActivityCoins(
    payload: GrantActivityCoinsPayload,
    rules: ClubRulesConfig,
    now?: Date,
  ): Promise<ClubCoinGrantOutcome> {
    const effectiveNow = now ?? this.clock.now();
    const todayDateKey = getLocalCalendarDateKey(effectiveNow);
    const userId = Math.floor(payload.userId);
    const dedupKey = sanitizeClubText(payload.dedupKey, 180);

    if (userId <= 0 || !dedupKey) {
      return {
        ok: false,
        granted: false,
        coinsGranted: 0,
        balance: 0,
        reasonCode: 'INVALID_INPUT',
      };
    }

    const existingEntries = await this.readUserLedgerItemsAsync(userId);
    let currentBalance = 0;
    for (const e of existingEntries) {
      currentBalance += e.delta;
    }
    currentBalance = Math.max(0, currentBalance);

    // 1. Strict Idempotency check across ALL user ledger records
    if (existingEntries.some((e) => e.dedupKey === dedupKey)) {
      return {
        ok: true,
        granted: false,
        coinsGranted: 0,
        balance: currentBalance,
        reasonCode: 'ALREADY_CLAIMED',
      };
    }

    const requestedCoins = Math.max(0, Math.floor(payload.coins));
    if (requestedCoins <= 0) {
      return {
        ok: true,
        granted: false,
        coinsGranted: 0,
        balance: currentBalance,
        reasonCode: 'ZERO_REWARD',
      };
    }

    let effectiveGrant = requestedCoins;
    const quota = await this.getDailyQuotaSummary(userId, effectiveNow);

    // 2. Category daily cap (e.g. dailyContentCoinCap or dailyGameCoinCap)
    if (
      typeof payload.categoryDailyCap === 'number' &&
      Number.isFinite(payload.categoryDailyCap)
    ) {
      const usedInCategory =
        payload.activityType === 'content_view'
          ? quota.contentCoinsToday
          : payload.activityType === 'game_complete'
            ? quota.gameCoinsToday
            : 0;
      const remainingCategory = Math.max(0, payload.categoryDailyCap - usedInCategory);
      if (remainingCategory <= 0) {
        return {
          ok: true,
          granted: false,
          coinsGranted: 0,
          balance: currentBalance,
          reasonCode: 'DAILY_CATEGORY_CAP_REACHED',
        };
      }
      effectiveGrant = Math.min(effectiveGrant, remainingCategory);
    }

    // 3. Overall automatic daily cap (admin-approved rewards are exempt)
    if (payload.subjectToDailyTotalCap) {
      const remainingTotal = Math.max(
        0,
        rules.dailyTotalCoinCap - quota.autoTotalCoinsToday,
      );
      if (remainingTotal <= 0) {
        return {
          ok: true,
          granted: false,
          coinsGranted: 0,
          balance: currentBalance,
          reasonCode: 'DAILY_TOTAL_CAP_REACHED',
        };
      }
      effectiveGrant = Math.min(effectiveGrant, remainingTotal);
    }

    if (effectiveGrant <= 0) {
      return {
        ok: true,
        granted: false,
        coinsGranted: 0,
        balance: currentBalance,
        reasonCode: 'DAILY_TOTAL_CAP_REACHED',
      };
    }

    const nowIso = effectiveNow.toISOString();
    const safeTitle = sanitizeClubText(payload.title, 180) || payload.activityType;
    const safeDisplayName =
      sanitizeClubText(payload.userDisplayName, 100) || `#${userId}`;

    const storedPayload: ClubLedgerStoredPayload = {
      userDisplayName: safeDisplayName,
      activityType: payload.activityType,
      delta: effectiveGrant,
      dedupKey,
      dateKey: todayDateKey,
      subjectToDailyTotalCap: payload.subjectToDailyTotalCap,
      ...(payload.metadata ? { metadata: payload.metadata } : {}),
    };

    const created = await this.requestRepo.createContentRequest({
      userId,
      title: safeTitle,
      description: `${payload.activityType}:${dedupKey}`,
      link: null,
      status: ContentRequestStatus.Done,
      adminNote: null,
      linkedContentId: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      recordType: 'club_ledger',
      payloadJson: JSON.stringify(storedPayload),
    });

    const entry = toClubLedgerEntry(created)!;
    const nextBalance = currentBalance + effectiveGrant;

    return {
      ok: true,
      granted: true,
      coinsGranted: effectiveGrant,
      balance: nextBalance,
      entry,
    };
  }
}
