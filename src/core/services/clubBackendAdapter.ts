import type { IContentRequestRepository } from '../abstractions/contentRequestRepository';
import type { IClock } from '../abstractions/IClock';
import {
  ContentRequestStatus,
  type ContentRequestItem,
} from '../domain/requests';
import { validateClubStoreImageDataUrl } from './clubStoreImageService';

export type ClubAdapterMode = 'local_preview' | 'backend_http';

export type ClubActivityType =
  | 'daily_login'
  | 'content_view'
  | 'game_complete'
  | 'content_submission_approved'
  | 'cultural_vow_participation_approved'
  | 'store_purchase'
  | 'order_refund'
  | 'wheel_spin_cost'
  | 'wheel_coin_reward';

export const ALL_CLUB_ACTIVITY_TYPES: readonly ClubActivityType[] = [
  'daily_login',
  'content_view',
  'game_complete',
  'content_submission_approved',
  'cultural_vow_participation_approved',
  'store_purchase',
  'order_refund',
  'wheel_spin_cost',
  'wheel_coin_reward',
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

export interface ClubStoreItem {
  id: string;
  title: string;
  description: string;
  imageDataUrl?: string;
  coinPrice: number;
  /** null means unlimited stock */
  stock: number | null;
  isActive: boolean;
  deliveryHint?: string;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export interface ClubStoreItemInput {
  id?: string;
  title: string;
  description?: string;
  imageDataUrl?: string | null;
  coinPrice: number;
  stock: number | null;
  isActive: boolean;
  deliveryHint?: string;
  order?: number;
}

export type ClubOrderSource = 'store' | 'wheel';

export type ClubOrderStatus = 'pending_delivery' | 'delivered' | 'cancelled';

export interface ClubOrder {
  id: number;
  userId: number;
  userDisplayName: string;
  source: ClubOrderSource;
  itemId?: string;
  itemTitle: string;
  coinCost: number;
  userNote?: string;
  status: ClubOrderStatus;
  adminNote?: string;
  refunded?: boolean;
  stockRestored?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ClubStorePurchaseOutcome {
  ok: boolean;
  purchased: boolean;
  order?: ClubOrder;
  newBalance: number;
  updatedItem?: ClubStoreItem;
  reasonCode?:
    | 'ITEM_NOT_FOUND'
    | 'ITEM_INACTIVE'
    | 'OUT_OF_STOCK'
    | 'INSUFFICIENT_BALANCE'
    | 'INVALID_INPUT';
}

export interface ClubUpdateOrderStatusPayload {
  orderId: number;
  status: ClubOrderStatus;
  adminNote?: string;
  refundCoinsOnCancel?: boolean;
  restoreStockOnCancel?: boolean;
  actorAdminId?: number;
}

export interface ClubUpdateOrderStatusOutcome {
  ok: boolean;
  order?: ClubOrder;
  refundedCoins: number;
  stockRestoredNow: boolean;
  reasonCode?: 'ORDER_NOT_FOUND' | 'INVALID_STATUS';
}

export type ClubWheelRewardType = 'coins' | 'custom_prize' | 'empty';

export interface ClubWheelSegment {
  id: string;
  label: string;
  rewardType: ClubWheelRewardType;
  coinAmount?: number;
  prizeTitle?: string;
  weight: number;
  colorHex: string;
  isActive: boolean;
}

export interface ClubWheelConfig {
  enabled: boolean;
  /** Daily free spins per user (0 disables free spins; default 1) */
  freeSpinsPerDay: number;
  /** Whether paid coin spins are allowed (default false) */
  paidSpinEnabled: boolean;
  /** Coin cost per paid spin (default 20) */
  paidSpinCoinCost: number;
  /** Max paid spins allowed per day (default 3) */
  maxPaidSpinsPerDay: number;
  /** Always defaults to [] — 100% admin-controlled */
  segments: ClubWheelSegment[];
}

export const DEFAULT_CLUB_WHEEL_CONFIG: Readonly<ClubWheelConfig> = Object.freeze({
  enabled: true,
  freeSpinsPerDay: 1,
  paidSpinEnabled: false,
  paidSpinCoinCost: 20,
  maxPaidSpinsPerDay: 3,
  segments: [] as ClubWheelSegment[],
});

/**
 * Optional suggested wheel template loaded ONLY when an admin manually clicks
 * the "Load suggested template" button in AdminClubPage (never auto-seeded).
 */
export const SUGGESTED_CLUB_WHEEL_SEGMENTS: readonly ClubWheelSegment[] = [
  {
    id: 'tpl_coins_10',
    label: '۱۰ سکه',
    rewardType: 'coins',
    coinAmount: 10,
    weight: 30,
    colorHex: '#0f766e',
    isActive: true,
  },
  {
    id: 'tpl_empty_1',
    label: 'شانس مجدد',
    rewardType: 'empty',
    weight: 25,
    colorHex: '#64748b',
    isActive: true,
  },
  {
    id: 'tpl_coins_25',
    label: '۲۵ سکه',
    rewardType: 'coins',
    coinAmount: 25,
    weight: 18,
    colorHex: '#b45309',
    isActive: true,
  },
  {
    id: 'tpl_coins_5',
    label: '۵ سکه',
    rewardType: 'coins',
    coinAmount: 5,
    weight: 18,
    colorHex: '#0369a1',
    isActive: true,
  },
  {
    id: 'tpl_prize_book',
    label: 'هدیه فرهنگی',
    rewardType: 'custom_prize',
    prizeTitle: 'کتاب هدیه فرهنگی رسام',
    weight: 4,
    colorHex: '#7c2d12',
    isActive: true,
  },
  {
    id: 'tpl_coins_50',
    label: '۵۰ سکه ویژه',
    rewardType: 'coins',
    coinAmount: 50,
    weight: 5,
    colorHex: '#047857',
    isActive: true,
  },
];

export interface ClubWheelUserStatus {
  enabled: boolean;
  canSpin: boolean;
  activeSegmentsCount: number;
  freeSpinsUsedToday: number;
  freeSpinsRemainingToday: number;
  paidSpinsUsedToday: number;
  paidSpinsRemainingToday: number;
  nextSpinMode: 'free' | 'paid' | 'none';
  nextSpinCoinCost: number;
  userBalance: number;
  reasonCode?:
    | 'WHEEL_DISABLED'
    | 'INSUFFICIENT_SEGMENTS'
    | 'DAILY_LIMIT_REACHED'
    | 'INSUFFICIENT_BALANCE';
}

export interface ClubWheelSpinOutcome {
  ok: boolean;
  spun: boolean;
  segmentIndex: number;
  segment?: ClubWheelSegment;
  spinMode?: 'free' | 'paid';
  coinsSpent: number;
  coinsWon: number;
  newBalance: number;
  orderId?: number;
  order?: ClubOrder;
  status: ClubWheelUserStatus;
  reasonCode?:
    | 'WHEEL_DISABLED'
    | 'INSUFFICIENT_SEGMENTS'
    | 'DAILY_LIMIT_REACHED'
    | 'INSUFFICIENT_BALANCE'
    | 'INVALID_INPUT';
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
  purchaseStoreItem(
    payload: {
      userId: number;
      userDisplayName: string;
      itemId: string;
      userNote?: string;
    },
    storeItems: readonly ClubStoreItem[],
    persistStoreItems: (nextItems: ClubStoreItem[]) => Promise<void>,
    now?: Date,
  ): Promise<ClubStorePurchaseOutcome>;
  listUserOrders(userId: number): Promise<ClubOrder[]>;
  listAllOrders(): Promise<ClubOrder[]>;
  updateOrderStatus(
    payload: ClubUpdateOrderStatusPayload,
    storeItems: readonly ClubStoreItem[],
    persistStoreItems: (nextItems: ClubStoreItem[]) => Promise<void>,
    now?: Date,
  ): Promise<ClubUpdateOrderStatusOutcome>;
  getWheelUserStatus(
    userId: number,
    config: ClubWheelConfig,
    now?: Date,
  ): Promise<ClubWheelUserStatus>;
  spinWheel(
    userId: number,
    userDisplayName: string,
    config: ClubWheelConfig,
    now?: Date,
    randomFn?: () => number,
  ): Promise<ClubWheelSpinOutcome>;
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

const SAFE_HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

function generateClubRecordId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function parseClubStoreItemsJson(
  rawJson: string | null | undefined,
): ClubStoreItem[] {
  if (!rawJson || typeof rawJson !== 'string') {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) {
      return [];
    }
    const items: ClubStoreItem[] = [];
    for (let i = 0; i < parsed.length; i += 1) {
      const entry = parsed[i];
      if (!entry || typeof entry !== 'object') {
        continue;
      }
      const rec = entry as Record<string, unknown>;
      const title = sanitizeClubText(
        typeof rec.title === 'string' ? rec.title : '',
        120,
      );
      if (title.length < 2) {
        continue;
      }
      const coinPrice = clampInt(rec.coinPrice, 1, 1_000_000, 0);
      if (coinPrice < 1) {
        continue;
      }
      const stock: number | null =
        rec.stock === null || rec.stock === undefined
          ? null
          : clampInt(rec.stock, 0, 1_000_000, 0);
      const imgCheck = validateClubStoreImageDataUrl(rec.imageDataUrl);
      const imageDataUrl = imgCheck.valid ? imgCheck.normalized : undefined;
      const id =
        typeof rec.id === 'string' && rec.id.trim().length > 0
          ? rec.id.trim().slice(0, 64)
          : generateClubRecordId('item');
      const description = sanitizeClubText(
        typeof rec.description === 'string' ? rec.description : '',
        500,
      );
      const deliveryHint = sanitizeClubText(
        typeof rec.deliveryHint === 'string' ? rec.deliveryHint : '',
        240,
      );
      const order =
        typeof rec.order === 'number' && Number.isFinite(rec.order)
          ? Math.max(0, Math.floor(rec.order))
          : i;
      const createdAt =
        typeof rec.createdAt === 'string' && rec.createdAt.trim().length > 0
          ? rec.createdAt.trim()
          : new Date(0).toISOString();
      const updatedAt =
        typeof rec.updatedAt === 'string' && rec.updatedAt.trim().length > 0
          ? rec.updatedAt.trim()
          : createdAt;

      items.push({
        id,
        title,
        description,
        ...(imageDataUrl ? { imageDataUrl } : {}),
        coinPrice,
        stock,
        isActive: rec.isActive !== false,
        ...(deliveryHint ? { deliveryHint } : {}),
        order,
        createdAt,
        updatedAt,
      });
    }
    return items.sort((a, b) => a.order - b.order);
  } catch {
    return [];
  }
}

export function validateClubStoreItemInput(
  input: ClubStoreItemInput,
  nowIso: string,
  existing?: ClubStoreItem,
): { valid: true; normalized: ClubStoreItem } | { valid: false; errorCode: string } {
  const title = sanitizeClubText(input.title, 120);
  if (title.length < 2) {
    return { valid: false, errorCode: 'INVALID_ITEM_TITLE' };
  }
  if (
    !Number.isInteger(input.coinPrice) ||
    input.coinPrice < 1 ||
    input.coinPrice > 1_000_000
  ) {
    return { valid: false, errorCode: 'INVALID_COIN_PRICE' };
  }
  if (
    input.stock !== null &&
    (!Number.isInteger(input.stock) || input.stock < 0 || input.stock > 1_000_000)
  ) {
    return { valid: false, errorCode: 'INVALID_STOCK' };
  }
  const imgCheck = validateClubStoreImageDataUrl(input.imageDataUrl);
  if (!imgCheck.valid) {
    return { valid: false, errorCode: 'INVALID_ITEM_IMAGE' };
  }

  const description = sanitizeClubText(input.description ?? '', 500);
  const deliveryHint = sanitizeClubText(input.deliveryHint ?? '', 240);
  const id =
    existing?.id ??
    (typeof input.id === 'string' && input.id.trim().length > 0
      ? input.id.trim().slice(0, 64)
      : generateClubRecordId('item'));
  const order =
    typeof input.order === 'number' && Number.isFinite(input.order)
      ? Math.max(0, Math.floor(input.order))
      : (existing?.order ?? 0);

  return {
    valid: true,
    normalized: {
      id,
      title,
      description,
      ...(imgCheck.normalized ? { imageDataUrl: imgCheck.normalized } : {}),
      coinPrice: input.coinPrice,
      stock: input.stock,
      isActive: Boolean(input.isActive),
      ...(deliveryHint ? { deliveryHint } : {}),
      order,
      createdAt: existing?.createdAt ?? nowIso,
      updatedAt: nowIso,
    },
  };
}

export function parseClubWheelConfigJson(
  rawJson: string | null | undefined,
): ClubWheelConfig {
  const fallback: ClubWheelConfig = {
    ...DEFAULT_CLUB_WHEEL_CONFIG,
    segments: [],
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
    const rawSegments = Array.isArray(rec.segments) ? rec.segments : [];
    const segments: ClubWheelSegment[] = [];
    for (let i = 0; i < rawSegments.length; i += 1) {
      const seg = rawSegments[i];
      if (!seg || typeof seg !== 'object') {
        continue;
      }
      const s = seg as Record<string, unknown>;
      const label = sanitizeClubText(
        typeof s.label === 'string' ? s.label : '',
        48,
      );
      if (label.length < 1) {
        continue;
      }
      const rewardType: ClubWheelRewardType =
        s.rewardType === 'coins' ||
        s.rewardType === 'custom_prize' ||
        s.rewardType === 'empty'
          ? s.rewardType
          : 'empty';
      const weight = clampInt(s.weight, 1, 100, 10);
      const colorHex =
        typeof s.colorHex === 'string' && SAFE_HEX_COLOR_REGEX.test(s.colorHex.trim())
          ? s.colorHex.trim()
          : '#0f766e';
      const id =
        typeof s.id === 'string' && s.id.trim().length > 0
          ? s.id.trim().slice(0, 64)
          : generateClubRecordId('seg');

      if (rewardType === 'coins') {
        const coinAmount = clampInt(s.coinAmount, 1, 100_000, 5);
        segments.push({
          id,
          label,
          rewardType: 'coins',
          coinAmount,
          weight,
          colorHex,
          isActive: s.isActive !== false,
        });
      } else if (rewardType === 'custom_prize') {
        const prizeTitle =
          sanitizeClubText(
            typeof s.prizeTitle === 'string' ? s.prizeTitle : label,
            120,
          ) || label;
        segments.push({
          id,
          label,
          rewardType: 'custom_prize',
          prizeTitle,
          weight,
          colorHex,
          isActive: s.isActive !== false,
        });
      } else {
        segments.push({
          id,
          label,
          rewardType: 'empty',
          weight,
          colorHex,
          isActive: s.isActive !== false,
        });
      }
    }

    return {
      enabled: rec.enabled !== false,
      freeSpinsPerDay: clampInt(
        rec.freeSpinsPerDay,
        0,
        20,
        fallback.freeSpinsPerDay,
      ),
      paidSpinEnabled: Boolean(rec.paidSpinEnabled),
      paidSpinCoinCost: clampInt(
        rec.paidSpinCoinCost,
        1,
        10_000,
        fallback.paidSpinCoinCost,
      ),
      maxPaidSpinsPerDay: clampInt(
        rec.maxPaidSpinsPerDay,
        0,
        50,
        fallback.maxPaidSpinsPerDay,
      ),
      segments,
    };
  } catch {
    return fallback;
  }
}

export function validateClubWheelConfigInput(
  input: ClubWheelConfig,
): { valid: true; normalized: ClubWheelConfig } | { valid: false; errorCode: string } {
  const checkInt = (val: number, min: number, max: number) =>
    Number.isInteger(val) && val >= min && val <= max;

  if (!checkInt(input.freeSpinsPerDay, 0, 20)) {
    return { valid: false, errorCode: 'INVALID_FREE_SPINS' };
  }
  if (!checkInt(input.paidSpinCoinCost, 1, 10_000)) {
    return { valid: false, errorCode: 'INVALID_PAID_SPIN_COST' };
  }
  if (!checkInt(input.maxPaidSpinsPerDay, 0, 50)) {
    return { valid: false, errorCode: 'INVALID_MAX_PAID_SPINS' };
  }
  if (!Array.isArray(input.segments) || input.segments.length > 24) {
    return { valid: false, errorCode: 'INVALID_SEGMENTS_LIST' };
  }

  const normalizedSegments: ClubWheelSegment[] = [];
  for (let i = 0; i < input.segments.length; i += 1) {
    const seg = input.segments[i];
    const label = sanitizeClubText(seg.label, 48);
    if (label.length < 1) {
      return { valid: false, errorCode: 'INVALID_SEGMENT_LABEL' };
    }
    if (!checkInt(seg.weight, 1, 100)) {
      return { valid: false, errorCode: 'INVALID_SEGMENT_WEIGHT' };
    }
    const colorHex = (seg.colorHex ?? '').trim();
    if (!SAFE_HEX_COLOR_REGEX.test(colorHex)) {
      return { valid: false, errorCode: 'INVALID_SEGMENT_COLOR' };
    }
    const id =
      typeof seg.id === 'string' && seg.id.trim().length > 0
        ? seg.id.trim().slice(0, 64)
        : generateClubRecordId('seg');

    if (seg.rewardType === 'coins') {
      if (!checkInt(Number(seg.coinAmount), 1, 100_000)) {
        return { valid: false, errorCode: 'INVALID_SEGMENT_COINS' };
      }
      normalizedSegments.push({
        id,
        label,
        rewardType: 'coins',
        coinAmount: Number(seg.coinAmount),
        weight: seg.weight,
        colorHex,
        isActive: Boolean(seg.isActive),
      });
    } else if (seg.rewardType === 'custom_prize') {
      const prizeTitle = sanitizeClubText(seg.prizeTitle ?? '', 120);
      if (prizeTitle.length < 2) {
        return { valid: false, errorCode: 'INVALID_SEGMENT_PRIZE_TITLE' };
      }
      normalizedSegments.push({
        id,
        label,
        rewardType: 'custom_prize',
        prizeTitle,
        weight: seg.weight,
        colorHex,
        isActive: Boolean(seg.isActive),
      });
    } else if (seg.rewardType === 'empty') {
      normalizedSegments.push({
        id,
        label,
        rewardType: 'empty',
        weight: seg.weight,
        colorHex,
        isActive: Boolean(seg.isActive),
      });
    } else {
      return { valid: false, errorCode: 'INVALID_SEGMENT_TYPE' };
    }
  }

  return {
    valid: true,
    normalized: {
      enabled: Boolean(input.enabled),
      freeSpinsPerDay: input.freeSpinsPerDay,
      paidSpinEnabled: Boolean(input.paidSpinEnabled),
      paidSpinCoinCost: input.paidSpinCoinCost,
      maxPaidSpinsPerDay: input.maxPaidSpinsPerDay,
      segments: normalizedSegments,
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

interface ClubOrderStoredPayload {
  userDisplayName: string;
  source: ClubOrderSource;
  itemId?: string;
  itemTitle: string;
  coinCost: number;
  userNote?: string;
  orderStatus: ClubOrderStatus;
  adminNote?: string;
  refunded?: boolean;
  stockRestored?: boolean;
}

interface ClubWheelSpinStoredPayload {
  userDisplayName: string;
  dateKey: string;
  spinMode: 'free' | 'paid';
  segmentId: string;
  segmentLabel: string;
  rewardType: ClubWheelRewardType;
  coinsSpent: number;
  coinsWon: number;
  orderId?: number;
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

function toClubOrder(item: ContentRequestItem): ClubOrder | null {
  if (item.recordType !== 'club_order') {
    return null;
  }
  const payload = safeParseJsonObject(item.payloadJson);
  if (!payload) {
    return null;
  }
  const source: ClubOrderSource = payload.source === 'wheel' ? 'wheel' : 'store';
  const status: ClubOrderStatus =
    payload.orderStatus === 'delivered' || payload.orderStatus === 'cancelled'
      ? payload.orderStatus
      : 'pending_delivery';
  const itemTitle =
    typeof payload.itemTitle === 'string' && payload.itemTitle.trim().length > 0
      ? payload.itemTitle.trim()
      : item.title;
  const userDisplayName =
    typeof payload.userDisplayName === 'string' &&
    payload.userDisplayName.trim().length > 0
      ? payload.userDisplayName.trim()
      : `#${item.userId}`;
  const coinCost =
    typeof payload.coinCost === 'number' && Number.isFinite(payload.coinCost)
      ? Math.max(0, Math.floor(payload.coinCost))
      : 0;
  const itemId =
    typeof payload.itemId === 'string' && payload.itemId.trim().length > 0
      ? payload.itemId.trim()
      : undefined;
  const userNote =
    typeof payload.userNote === 'string' && payload.userNote.trim().length > 0
      ? payload.userNote.trim()
      : undefined;
  const adminNote =
    typeof payload.adminNote === 'string' && payload.adminNote.trim().length > 0
      ? payload.adminNote.trim()
      : item.adminNote?.trim() || undefined;

  return {
    id: item.id,
    userId: item.userId,
    userDisplayName,
    source,
    ...(itemId ? { itemId } : {}),
    itemTitle,
    coinCost,
    ...(userNote ? { userNote } : {}),
    status,
    ...(adminNote ? { adminNote } : {}),
    refunded: Boolean(payload.refunded),
    stockRestored: Boolean(payload.stockRestored),
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

function toClubWheelSpinRecord(
  item: ContentRequestItem,
): (ClubWheelSpinStoredPayload & { id: number; userId: number; createdAt: string }) | null {
  if (item.recordType !== 'club_wheel_spin') {
    return null;
  }
  const payload = safeParseJsonObject(item.payloadJson);
  if (!payload || typeof payload.dateKey !== 'string') {
    return null;
  }
  const spinMode: 'free' | 'paid' = payload.spinMode === 'paid' ? 'paid' : 'free';
  const rewardType: ClubWheelRewardType =
    payload.rewardType === 'coins' || payload.rewardType === 'custom_prize'
      ? payload.rewardType
      : 'empty';
  return {
    id: item.id,
    userId: item.userId,
    userDisplayName:
      typeof payload.userDisplayName === 'string'
        ? payload.userDisplayName
        : `#${item.userId}`,
    dateKey: payload.dateKey,
    spinMode,
    segmentId: typeof payload.segmentId === 'string' ? payload.segmentId : '',
    segmentLabel:
      typeof payload.segmentLabel === 'string' ? payload.segmentLabel : item.title,
    rewardType,
    coinsSpent:
      typeof payload.coinsSpent === 'number' && Number.isFinite(payload.coinsSpent)
        ? Math.max(0, Math.floor(payload.coinsSpent))
        : 0,
    coinsWon:
      typeof payload.coinsWon === 'number' && Number.isFinite(payload.coinsWon)
        ? Math.max(0, Math.floor(payload.coinsWon))
        : 0,
    ...(typeof payload.orderId === 'number' ? { orderId: payload.orderId } : {}),
    createdAt: item.createdAt,
  };
}

function getSecureUnitRandom(): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] / 0x1_0000_0000;
  }
  return Math.random();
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

  private async appendSignedLedgerEntryAsync(params: {
    userId: number;
    userDisplayName: string;
    activityType: ClubActivityType;
    delta: number;
    title: string;
    dedupKey: string;
    now: Date;
    metadata?: Record<string, string | number | boolean>;
  }): Promise<{ created: boolean; balance: number; entry?: ClubLedgerEntry }> {
    const userId = Math.floor(params.userId);
    const dedupKey = sanitizeClubText(params.dedupKey, 180);
    const existingEntries = await this.readUserLedgerItemsAsync(userId);
    let currentBalance = 0;
    for (const e of existingEntries) {
      currentBalance += e.delta;
    }
    currentBalance = Math.max(0, currentBalance);

    if (existingEntries.some((e) => e.dedupKey === dedupKey)) {
      return { created: false, balance: currentBalance };
    }

    const delta = Math.trunc(params.delta);
    if (delta === 0) {
      return { created: false, balance: currentBalance };
    }
    if (delta < 0 && currentBalance + delta < 0) {
      return { created: false, balance: currentBalance };
    }

    const nowIso = params.now.toISOString();
    const todayDateKey = getLocalCalendarDateKey(params.now);
    const safeTitle = sanitizeClubText(params.title, 180) || params.activityType;
    const safeDisplayName =
      sanitizeClubText(params.userDisplayName, 100) || `#${userId}`;

    const storedPayload: ClubLedgerStoredPayload = {
      userDisplayName: safeDisplayName,
      activityType: params.activityType,
      delta,
      dedupKey,
      dateKey: todayDateKey,
      subjectToDailyTotalCap: false,
      ...(params.metadata ? { metadata: params.metadata } : {}),
    };

    const createdItem = await this.requestRepo.createContentRequest({
      userId,
      title: safeTitle,
      description: `${params.activityType}:${dedupKey}`,
      link: null,
      status: ContentRequestStatus.Done,
      adminNote: null,
      linkedContentId: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      recordType: 'club_ledger',
      payloadJson: JSON.stringify(storedPayload),
    });

    const entry = toClubLedgerEntry(createdItem)!;
    return {
      created: true,
      balance: Math.max(0, currentBalance + delta),
      entry,
    };
  }

  public async purchaseStoreItem(
    payload: {
      userId: number;
      userDisplayName: string;
      itemId: string;
      userNote?: string;
    },
    storeItems: readonly ClubStoreItem[],
    persistStoreItems: (nextItems: ClubStoreItem[]) => Promise<void>,
    now?: Date,
  ): Promise<ClubStorePurchaseOutcome> {
    const effectiveNow = now ?? this.clock.now();
    const userId = Math.floor(payload.userId);
    const currentBalance = await this.getUserBalance(userId);
    if (userId <= 0 || !payload.itemId?.trim()) {
      return {
        ok: false,
        purchased: false,
        newBalance: currentBalance,
        reasonCode: 'INVALID_INPUT',
      };
    }

    const idx = storeItems.findIndex((i) => i.id === payload.itemId);
    if (idx < 0) {
      return {
        ok: false,
        purchased: false,
        newBalance: currentBalance,
        reasonCode: 'ITEM_NOT_FOUND',
      };
    }

    const target = storeItems[idx];
    if (!target.isActive) {
      return {
        ok: false,
        purchased: false,
        newBalance: currentBalance,
        reasonCode: 'ITEM_INACTIVE',
      };
    }

    if (target.stock !== null && target.stock <= 0) {
      return {
        ok: false,
        purchased: false,
        newBalance: currentBalance,
        reasonCode: 'OUT_OF_STOCK',
      };
    }

    if (currentBalance < target.coinPrice) {
      return {
        ok: false,
        purchased: false,
        newBalance: currentBalance,
        reasonCode: 'INSUFFICIENT_BALANCE',
      };
    }

    const purchaseToken = generateClubRecordId('ord');
    const debit = await this.appendSignedLedgerEntryAsync({
      userId,
      userDisplayName: payload.userDisplayName,
      activityType: 'store_purchase',
      delta: -target.coinPrice,
      title: `خرید از فروشگاه کلاب: ${target.title}`,
      dedupKey: `store_purchase:${userId}:${target.id}:${purchaseToken}`,
      now: effectiveNow,
      metadata: {
        itemId: target.id,
        coinPrice: target.coinPrice,
      },
    });

    if (!debit.created) {
      return {
        ok: false,
        purchased: false,
        newBalance: debit.balance,
        reasonCode: 'INSUFFICIENT_BALANCE',
      };
    }

    const nowIso = effectiveNow.toISOString();
    let updatedItem: ClubStoreItem = target;
    if (target.stock !== null) {
      updatedItem = {
        ...target,
        stock: Math.max(0, target.stock - 1),
        updatedAt: nowIso,
      };
      const nextItems = storeItems.map((it, i) => (i === idx ? updatedItem : it));
      await persistStoreItems(nextItems);
    }

    const safeUserNote = sanitizeClubText(payload.userNote ?? '', 400);
    const safeDisplayName =
      sanitizeClubText(payload.userDisplayName, 100) || `#${userId}`;

    const orderPayload: ClubOrderStoredPayload = {
      userDisplayName: safeDisplayName,
      source: 'store',
      itemId: target.id,
      itemTitle: target.title,
      coinCost: target.coinPrice,
      ...(safeUserNote ? { userNote: safeUserNote } : {}),
      orderStatus: 'pending_delivery',
      refunded: false,
      stockRestored: false,
    };

    const createdOrderRaw = await this.requestRepo.createContentRequest({
      userId,
      title: target.title,
      description: safeUserNote || `store_order:${target.id}`,
      link: null,
      status: ContentRequestStatus.Submitted,
      adminNote: null,
      linkedContentId: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      recordType: 'club_order',
      payloadJson: JSON.stringify(orderPayload),
    });

    return {
      ok: true,
      purchased: true,
      order: toClubOrder(createdOrderRaw)!,
      newBalance: debit.balance,
      updatedItem,
    };
  }

  public async listUserOrders(userId: number): Promise<ClubOrder[]> {
    const byUser = await this.requestRepo.getContentRequestsByUserId(userId);
    const orders: ClubOrder[] = [];
    for (const raw of byUser) {
      const parsed = toClubOrder(raw);
      if (parsed) {
        orders.push(parsed);
      }
    }
    return orders.sort((a, b) => {
      const cmp = b.createdAt.localeCompare(a.createdAt);
      return cmp !== 0 ? cmp : b.id - a.id;
    });
  }

  public async listAllOrders(): Promise<ClubOrder[]> {
    const all = await this.requestRepo.getAllContentRequests();
    const orders: ClubOrder[] = [];
    for (const raw of all) {
      const parsed = toClubOrder(raw);
      if (parsed) {
        orders.push(parsed);
      }
    }
    return orders.sort((a, b) => {
      const cmp = b.createdAt.localeCompare(a.createdAt);
      return cmp !== 0 ? cmp : b.id - a.id;
    });
  }

  public async updateOrderStatus(
    payload: ClubUpdateOrderStatusPayload,
    storeItems: readonly ClubStoreItem[],
    persistStoreItems: (nextItems: ClubStoreItem[]) => Promise<void>,
    now?: Date,
  ): Promise<ClubUpdateOrderStatusOutcome> {
    const effectiveNow = now ?? this.clock.now();
    const raw = await this.requestRepo.getContentRequestById(payload.orderId);
    if (!raw || raw.recordType !== 'club_order') {
      return {
        ok: false,
        refundedCoins: 0,
        stockRestoredNow: false,
        reasonCode: 'ORDER_NOT_FOUND',
      };
    }

    const existing = toClubOrder(raw);
    if (!existing) {
      return {
        ok: false,
        refundedCoins: 0,
        stockRestoredNow: false,
        reasonCode: 'ORDER_NOT_FOUND',
      };
    }

    if (
      payload.status !== 'pending_delivery' &&
      payload.status !== 'delivered' &&
      payload.status !== 'cancelled'
    ) {
      return {
        ok: false,
        refundedCoins: 0,
        stockRestoredNow: false,
        reasonCode: 'INVALID_STATUS',
      };
    }

    let refunded = Boolean(existing.refunded);
    let refundedCoins = 0;
    let stockRestored = Boolean(existing.stockRestored);
    let stockRestoredNow = false;

    if (payload.status === 'cancelled' && existing.source === 'store') {
      // Idempotent coin refund (ONLY once per orderId)
      if (payload.refundCoinsOnCancel && existing.coinCost > 0 && !refunded) {
        const refundOutcome = await this.appendSignedLedgerEntryAsync({
          userId: existing.userId,
          userDisplayName: existing.userDisplayName,
          activityType: 'order_refund',
          delta: existing.coinCost,
          title: `بازگشت سکه لغو سفارش: ${existing.itemTitle}`,
          dedupKey: `order_refund:${existing.id}`,
          now: effectiveNow,
          metadata: {
            orderId: existing.id,
            ...(payload.actorAdminId ? { adminId: payload.actorAdminId } : {}),
          },
        });
        if (refundOutcome.created) {
          refundedCoins = existing.coinCost;
        }
        refunded = true;
      }

      // Idempotent stock restore (ONLY once per orderId)
      if (payload.restoreStockOnCancel && existing.itemId && !stockRestored) {
        const itemIdx = storeItems.findIndex((i) => i.id === existing.itemId);
        if (itemIdx >= 0 && storeItems[itemIdx].stock !== null) {
          const nextItems = storeItems.map((it, idx) =>
            idx === itemIdx
              ? {
                  ...it,
                  stock: (it.stock ?? 0) + 1,
                  updatedAt: effectiveNow.toISOString(),
                }
              : it,
          );
          await persistStoreItems(nextItems);
          stockRestoredNow = true;
        }
        stockRestored = true;
      }
    }

    const safeAdminNote =
      payload.adminNote !== undefined
        ? sanitizeClubText(payload.adminNote, 500)
        : (existing.adminNote ?? '');

    const nextPayload: ClubOrderStoredPayload = {
      userDisplayName: existing.userDisplayName,
      source: existing.source,
      ...(existing.itemId ? { itemId: existing.itemId } : {}),
      itemTitle: existing.itemTitle,
      coinCost: existing.coinCost,
      ...(existing.userNote ? { userNote: existing.userNote } : {}),
      orderStatus: payload.status,
      ...(safeAdminNote ? { adminNote: safeAdminNote } : {}),
      refunded,
      stockRestored,
    };

    const mappedReqStatus =
      payload.status === 'delivered'
        ? ContentRequestStatus.Done
        : payload.status === 'cancelled'
          ? ContentRequestStatus.Rejected
          : ContentRequestStatus.Submitted;

    const updatedRaw: ContentRequestItem = {
      ...raw,
      status: mappedReqStatus,
      adminNote: safeAdminNote || null,
      updatedAt: effectiveNow.toISOString(),
      payloadJson: JSON.stringify(nextPayload),
    };
    await this.requestRepo.updateContentRequest(updatedRaw);

    return {
      ok: true,
      order: toClubOrder(updatedRaw)!,
      refundedCoins,
      stockRestoredNow,
    };
  }

  public async getWheelUserStatus(
    userId: number,
    config: ClubWheelConfig,
    now?: Date,
  ): Promise<ClubWheelUserStatus> {
    const effectiveNow = now ?? this.clock.now();
    const todayDateKey = getLocalCalendarDateKey(effectiveNow);
    const activeSegments = config.segments.filter((s) => s.isActive && s.weight > 0);
    const userBalance = await this.getUserBalance(userId);

    const byUser = await this.requestRepo.getContentRequestsByUserId(userId);
    let freeSpinsUsedToday = 0;
    let paidSpinsUsedToday = 0;
    for (const raw of byUser) {
      const parsed = toClubWheelSpinRecord(raw);
      if (!parsed || parsed.dateKey !== todayDateKey) {
        continue;
      }
      if (parsed.spinMode === 'paid') {
        paidSpinsUsedToday += 1;
      } else {
        freeSpinsUsedToday += 1;
      }
    }

    const freeSpinsRemainingToday = Math.max(
      0,
      config.freeSpinsPerDay - freeSpinsUsedToday,
    );
    const paidSpinsRemainingToday = config.paidSpinEnabled
      ? Math.max(0, config.maxPaidSpinsPerDay - paidSpinsUsedToday)
      : 0;

    if (!config.enabled) {
      return {
        enabled: false,
        canSpin: false,
        activeSegmentsCount: activeSegments.length,
        freeSpinsUsedToday,
        freeSpinsRemainingToday,
        paidSpinsUsedToday,
        paidSpinsRemainingToday,
        nextSpinMode: 'none',
        nextSpinCoinCost: 0,
        userBalance,
        reasonCode: 'WHEEL_DISABLED',
      };
    }

    if (activeSegments.length < 2) {
      return {
        enabled: true,
        canSpin: false,
        activeSegmentsCount: activeSegments.length,
        freeSpinsUsedToday,
        freeSpinsRemainingToday,
        paidSpinsUsedToday,
        paidSpinsRemainingToday,
        nextSpinMode: 'none',
        nextSpinCoinCost: 0,
        userBalance,
        reasonCode: 'INSUFFICIENT_SEGMENTS',
      };
    }

    if (freeSpinsRemainingToday > 0) {
      return {
        enabled: true,
        canSpin: true,
        activeSegmentsCount: activeSegments.length,
        freeSpinsUsedToday,
        freeSpinsRemainingToday,
        paidSpinsUsedToday,
        paidSpinsRemainingToday,
        nextSpinMode: 'free',
        nextSpinCoinCost: 0,
        userBalance,
      };
    }

    if (config.paidSpinEnabled && paidSpinsRemainingToday > 0) {
      if (userBalance < config.paidSpinCoinCost) {
        return {
          enabled: true,
          canSpin: false,
          activeSegmentsCount: activeSegments.length,
          freeSpinsUsedToday,
          freeSpinsRemainingToday,
          paidSpinsUsedToday,
          paidSpinsRemainingToday,
          nextSpinMode: 'paid',
          nextSpinCoinCost: config.paidSpinCoinCost,
          userBalance,
          reasonCode: 'INSUFFICIENT_BALANCE',
        };
      }
      return {
        enabled: true,
        canSpin: true,
        activeSegmentsCount: activeSegments.length,
        freeSpinsUsedToday,
        freeSpinsRemainingToday,
        paidSpinsUsedToday,
        paidSpinsRemainingToday,
        nextSpinMode: 'paid',
        nextSpinCoinCost: config.paidSpinCoinCost,
        userBalance,
      };
    }

    return {
      enabled: true,
      canSpin: false,
      activeSegmentsCount: activeSegments.length,
      freeSpinsUsedToday,
      freeSpinsRemainingToday,
      paidSpinsUsedToday,
      paidSpinsRemainingToday,
      nextSpinMode: 'none',
      nextSpinCoinCost: 0,
      userBalance,
      reasonCode: 'DAILY_LIMIT_REACHED',
    };
  }

  public async spinWheel(
    userId: number,
    userDisplayName: string,
    config: ClubWheelConfig,
    now?: Date,
    randomFn?: () => number,
  ): Promise<ClubWheelSpinOutcome> {
    const effectiveNow = now ?? this.clock.now();
    const statusBefore = await this.getWheelUserStatus(userId, config, effectiveNow);

    if (!statusBefore.canSpin || statusBefore.nextSpinMode === 'none') {
      return {
        ok: false,
        spun: false,
        segmentIndex: -1,
        coinsSpent: 0,
        coinsWon: 0,
        newBalance: statusBefore.userBalance,
        status: statusBefore,
        reasonCode: statusBefore.reasonCode ?? 'DAILY_LIMIT_REACHED',
      };
    }

    const activeSegments = config.segments.filter((s) => s.isActive && s.weight > 0);
    if (activeSegments.length < 2) {
      return {
        ok: false,
        spun: false,
        segmentIndex: -1,
        coinsSpent: 0,
        coinsWon: 0,
        newBalance: statusBefore.userBalance,
        status: statusBefore,
        reasonCode: 'INSUFFICIENT_SEGMENTS',
      };
    }

    const spinMode = statusBefore.nextSpinMode;
    const spinToken = generateClubRecordId('spin');
    let currentBalance = statusBefore.userBalance;
    let coinsSpent = 0;

    // 1. Deduct paid spin coins atomically if paid mode
    if (spinMode === 'paid') {
      coinsSpent = config.paidSpinCoinCost;
      const debit = await this.appendSignedLedgerEntryAsync({
        userId,
        userDisplayName,
        activityType: 'wheel_spin_cost',
        delta: -coinsSpent,
        title: 'چرخش گردونه شانس (با سکه)',
        dedupKey: `wheel_spin_cost:${userId}:${spinToken}`,
        now: effectiveNow,
        metadata: { spinToken },
      });
      if (!debit.created) {
        const refreshed = await this.getWheelUserStatus(userId, config, effectiveNow);
        return {
          ok: false,
          spun: false,
          segmentIndex: -1,
          coinsSpent: 0,
          coinsWon: 0,
          newBalance: refreshed.userBalance,
          status: refreshed,
          reasonCode: 'INSUFFICIENT_BALANCE',
        };
      }
      currentBalance = debit.balance;
    }

    // 2. Server-authoritative weighted random segment pick
    const totalWeight = activeSegments.reduce((sum, seg) => sum + seg.weight, 0);
    const rawUnit = randomFn ? randomFn() : getSecureUnitRandom();
    const clampedUnit = Math.min(0.999999999, Math.max(0, Number.isFinite(rawUnit) ? rawUnit : 0));
    let cursor = clampedUnit * totalWeight;
    let pickedIndex = activeSegments.length - 1;
    for (let i = 0; i < activeSegments.length; i += 1) {
      cursor -= activeSegments[i].weight;
      if (cursor < 0) {
        pickedIndex = i;
        break;
      }
    }
    const winningSegment = activeSegments[pickedIndex];

    // 3. Apply prize immediately inside adapter
    const nowIso = effectiveNow.toISOString();
    const todayDateKey = getLocalCalendarDateKey(effectiveNow);
    const safeDisplayName =
      sanitizeClubText(userDisplayName, 100) || `#${userId}`;

    let coinsWon = 0;
    let createdOrder: ClubOrder | undefined;

    if (winningSegment.rewardType === 'coins' && (winningSegment.coinAmount ?? 0) > 0) {
      const amount = Math.floor(winningSegment.coinAmount ?? 0);
      const credit = await this.appendSignedLedgerEntryAsync({
        userId,
        userDisplayName: safeDisplayName,
        activityType: 'wheel_coin_reward',
        delta: amount,
        title: `جایزه گردونه شانس: ${winningSegment.label}`,
        dedupKey: `wheel_coin_reward:${userId}:${spinToken}`,
        now: effectiveNow,
        metadata: {
          spinToken,
          segmentId: winningSegment.id,
        },
      });
      if (credit.created) {
        coinsWon = amount;
        currentBalance = credit.balance;
      }
    } else if (winningSegment.rewardType === 'custom_prize') {
      const prizeTitle =
        sanitizeClubText(winningSegment.prizeTitle || winningSegment.label, 120) ||
        winningSegment.label;
      const orderPayload: ClubOrderStoredPayload = {
        userDisplayName: safeDisplayName,
        source: 'wheel',
        itemId: winningSegment.id,
        itemTitle: prizeTitle,
        coinCost: 0,
        orderStatus: 'pending_delivery',
        refunded: false,
        stockRestored: false,
      };
      const createdRaw = await this.requestRepo.createContentRequest({
        userId,
        title: prizeTitle,
        description: `wheel_prize:${winningSegment.id}:${spinToken}`,
        link: null,
        status: ContentRequestStatus.Submitted,
        adminNote: null,
        linkedContentId: null,
        createdAt: nowIso,
        updatedAt: nowIso,
        recordType: 'club_order',
        payloadJson: JSON.stringify(orderPayload),
      });
      createdOrder = toClubOrder(createdRaw) ?? undefined;
    }

    // 4. Record isolated wheel spin history
    const spinPayload: ClubWheelSpinStoredPayload = {
      userDisplayName: safeDisplayName,
      dateKey: todayDateKey,
      spinMode,
      segmentId: winningSegment.id,
      segmentLabel: winningSegment.label,
      rewardType: winningSegment.rewardType,
      coinsSpent,
      coinsWon,
      ...(createdOrder ? { orderId: createdOrder.id } : {}),
    };
    await this.requestRepo.createContentRequest({
      userId,
      title: `Wheel Spin: ${winningSegment.label}`,
      description: `${spinMode}:${todayDateKey}:${spinToken}`,
      link: null,
      status: ContentRequestStatus.Done,
      adminNote: null,
      linkedContentId: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      recordType: 'club_wheel_spin',
      payloadJson: JSON.stringify(spinPayload),
    });

    const updatedStatus = await this.getWheelUserStatus(
      userId,
      config,
      effectiveNow,
    );

    return {
      ok: true,
      spun: true,
      segmentIndex: pickedIndex,
      segment: winningSegment,
      spinMode,
      coinsSpent,
      coinsWon,
      newBalance: currentBalance,
      ...(createdOrder ? { orderId: createdOrder.id, order: createdOrder } : {}),
      status: updatedStatus,
    };
  }
}
