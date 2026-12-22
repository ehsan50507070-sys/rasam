import type { IContentRequestRepository } from '../abstractions/contentRequestRepository';
import type { IClock } from '../abstractions/IClock';
import {
  ContentRequestStatus,
  type ContentRequestItem,
} from '../domain/requests';
import {
  validateClubExternalHttpsUrl,
  validateClubStoreImageDataUrl,
} from './clubStoreImageService';
import { normalizeIranianMobile, toLatinDigits } from './phoneNormalizer';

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
  | 'wheel_coin_reward'
  | 'lottery_ticket_purchase'
  | 'lottery_ticket_refund';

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
  'lottery_ticket_purchase',
  'lottery_ticket_refund',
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

export type ClubStoreDeliveryType =
  | 'instant_code'
  | 'instant_file'
  | 'manual_delivery';

export type ClubStoreCodeMode = 'single_shared' | 'unique_pool';

/**
 * Shared delivery configuration used across Club Store items,
 * Wheel of Fortune `custom_prize` segments, and Multi-Winner Lotteries.
 */
export interface PrizeDeliveryConfig {
  /** Defaults to 'manual_delivery' for full backward compatibility */
  deliveryType: ClubStoreDeliveryType;
  /** Used when deliveryType === 'instant_code' */
  codeMode?: ClubStoreCodeMode;
  sharedCode?: string;
  uniqueCodes?: string[];
  /** Used when deliveryType === 'instant_file' */
  digitalFileId?: string;
  digitalFileName?: string;
  digitalExternalUrl?: string;
}

export interface ShippingAddressInfo {
  recipientName: string;
  mobilePhone: string;
  provinceCity?: string;
  fullAddress: string;
  postalCode: string;
  userNote?: string;
  submittedAt: string;
}

export interface ShippingAddressInput {
  recipientName: string;
  mobilePhone: string;
  provinceCity?: string;
  fullAddress: string;
  postalCode: string;
  userNote?: string;
}

export interface ClubOrderUserProfileContact {
  email?: string | null;
  mobile?: string | null;
}

export interface ClubStoreItem extends PrizeDeliveryConfig {
  id: string;
  title: string;
  description: string;
  imageDataUrl?: string;
  coinPrice: number;
  /** null means unlimited stock (for unique_pool, always synced with uniqueCodes.length) */
  stock: number | null;
  isActive: boolean;
  /** Used when deliveryType === 'manual_delivery' */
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
  deliveryType?: ClubStoreDeliveryType;
  codeMode?: ClubStoreCodeMode;
  sharedCode?: string | null;
  uniqueCodes?: readonly string[] | string | null;
  digitalFileId?: string | null;
  digitalFileName?: string | null;
  digitalExternalUrl?: string | null;
  deliveryHint?: string;
  order?: number;
}

export type ClubOrderSource = 'store' | 'wheel' | 'lottery';

export type ClubOrderStatus =
  | 'awaiting_address'
  | 'pending_delivery'
  | 'delivered'
  | 'cancelled';

export interface ClubOrder {
  id: number;
  userId: number;
  userDisplayName: string;
  source: ClubOrderSource;
  itemId?: string;
  itemTitle: string;
  coinCost: number;
  deliveryType: ClubStoreDeliveryType;
  deliveredCode?: string;
  deliveredFileId?: string;
  deliveredFileName?: string;
  deliveredExternalUrl?: string;
  shippingInfo?: ShippingAddressInfo;
  trackingOrDeliveryCode?: string;
  deliveredAt?: string;
  userNote?: string;
  status: ClubOrderStatus;
  adminNote?: string;
  refunded?: boolean;
  stockRestored?: boolean;
  /** Optional read-time enrichment for admin delivery desk (never persisted in order record) */
  userProfileContact?: ClubOrderUserProfileContact;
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
    | 'INVALID_SHIPPING_INFO'
    | 'INVALID_INPUT';
  errorCode?: string;
}

export interface ClubSubmitShippingInfoOutcome {
  ok: boolean;
  order?: ClubOrder;
  reasonCode?:
    | 'ORDER_NOT_FOUND'
    | 'FORBIDDEN'
    | 'ORDER_NOT_EDITABLE'
    | 'INVALID_SHIPPING_INFO';
  errorCode?: string;
}

export interface ClubUpdateOrderStatusPayload {
  orderId: number;
  status: ClubOrderStatus;
  adminNote?: string;
  trackingOrDeliveryCode?: string;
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

/** Maximum bonus free spins a user can earn from landing on 'extra_spin' in one calendar day */
export const CLUB_WHEEL_MAX_DAILY_EXTRA_SPINS = 5;

export type ClubWheelRewardType =
  | 'coins'
  | 'custom_prize'
  | 'extra_spin'
  | 'empty';

export interface ClubWheelSegment {
  id: string;
  label: string;
  rewardType: ClubWheelRewardType;
  coinAmount?: number;
  prizeTitle?: string;
  /** Optional PrizeDeliveryConfig fields used when rewardType === 'custom_prize' (default 'manual_delivery') */
  deliveryType?: ClubStoreDeliveryType;
  codeMode?: ClubStoreCodeMode;
  sharedCode?: string;
  uniqueCodes?: string[];
  digitalFileId?: string;
  digitalFileName?: string;
  digitalExternalUrl?: string;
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
    weight: 28,
    colorHex: '#0f766e',
    isActive: true,
  },
  {
    id: 'tpl_extra_spin_1',
    label: 'شانس مجدد',
    rewardType: 'extra_spin',
    weight: 16,
    colorHex: '#0284c7',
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
    id: 'tpl_empty_1',
    label: 'پوچ',
    rewardType: 'empty',
    weight: 20,
    colorHex: '#64748b',
    isActive: true,
  },
  {
    id: 'tpl_prize_book',
    label: 'هدیه فرهنگی',
    rewardType: 'custom_prize',
    prizeTitle: 'کتاب هدیه فرهنگی رسام',
    weight: 6,
    colorHex: '#7c2d12',
    isActive: true,
  },
  {
    id: 'tpl_coins_50',
    label: '۵۰ سکه ویژه',
    rewardType: 'coins',
    coinAmount: 50,
    weight: 12,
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
  bonusFreeSpinsEarnedToday: number;
  maxBonusSpinsPerDay: number;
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
  grantedExtraSpin: boolean;
  extraSpinCapReached?: boolean;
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

// ============================================================================
// Part 4-C: Multi-Winner Lotteries & Dual SMS Campaigns (All Age Groups)
// ============================================================================

export type ClubLotteryStatus = 'draft' | 'open' | 'closed' | 'drawn' | 'cancelled';

export interface ClubLotteryWinner {
  rank: number;
  userId: number;
  userDisplayName: string;
  ticketsHeld: number;
  drawnAt: string;
}

export interface ClubLottery {
  id: string;
  title: string;
  description: string;
  prizeTitle: string;
  imageDataUrl?: string;
  /** Defaults to 'manual_delivery' for full backward compatibility */
  deliveryType?: ClubStoreDeliveryType;
  codeMode?: ClubStoreCodeMode;
  sharedCode?: string;
  uniqueCodes?: string[];
  digitalFileId?: string;
  digitalFileName?: string;
  digitalExternalUrl?: string;
  ticketCoinCost: number;
  /** null = unlimited tickets per user */
  maxTicketsPerUser: number | null;
  /** Default 1, min 1; unique winners selected without replacement */
  winnerCount: number;
  /** Scheduled draw ISO timestamp */
  drawAt: string;
  status: ClubLotteryStatus;
  winners: ClubLotteryWinner[];
  drawnAt?: string;
  totalTicketsAtDraw?: number;
  totalParticipantsAtDraw?: number;
  createdAt: string;
  updatedAt: string;
}

export interface ClubLotteryInput {
  id?: string;
  title: string;
  description?: string;
  prizeTitle: string;
  imageDataUrl?: string | null;
  deliveryType?: ClubStoreDeliveryType;
  codeMode?: ClubStoreCodeMode;
  sharedCode?: string | null;
  uniqueCodes?: readonly string[] | string | null;
  digitalFileId?: string | null;
  digitalFileName?: string | null;
  digitalExternalUrl?: string | null;
  ticketCoinCost: number;
  maxTicketsPerUser: number | null;
  winnerCount: number;
  drawAt: string;
  status?: 'draft' | 'open' | 'closed';
}

export interface ClubLotteriesConfig {
  lotteriesEnabled: boolean;
  /** Always defaults to [] — 100% admin-controlled */
  lotteries: ClubLottery[];
}

export const DEFAULT_CLUB_LOTTERIES_CONFIG: Readonly<ClubLotteriesConfig> =
  Object.freeze({
    lotteriesEnabled: true,
    lotteries: [] as ClubLottery[],
  });

export interface ClubLotteryTicket {
  id: number;
  lotteryId: string;
  userId: number;
  userDisplayName: string;
  ticketCount: number;
  totalCoinCost: number;
  refunded?: boolean;
  createdAt: string;
}

export interface ClubLotteryParticipantSummary {
  userId: number;
  userDisplayName: string;
  totalTickets: number;
  totalCoinCost: number;
}

export interface ClubLotteryEntryOutcome {
  ok: boolean;
  entered: boolean;
  ticket?: ClubLotteryTicket;
  totalUserTicketsInLottery: number;
  newBalance: number;
  reasonCode?:
    | 'LOTTERY_NOT_FOUND'
    | 'LOTTERY_NOT_OPEN'
    | 'MAX_TICKETS_EXCEEDED'
    | 'INSUFFICIENT_BALANCE'
    | 'INVALID_INPUT';
}

export interface ClubLotteryDrawOutcome {
  ok: boolean;
  lottery?: ClubLottery;
  winners: ClubLotteryWinner[];
  createdOrders: ClubOrder[];
  reasonCode?:
    | 'LOTTERY_NOT_FOUND'
    | 'ALREADY_DRAWN'
    | 'LOTTERY_CANCELLED'
    | 'LOTTERY_NOT_DRAWABLE'
    | 'NO_PARTICIPANTS'
    | 'INSUFFICIENT_UNIQUE_CODES';
}

export interface ClubLotteryCancelOutcome {
  ok: boolean;
  lottery?: ClubLottery;
  refundedTicketsCount: number;
  refundedCoinsTotal: number;
  reasonCode?: 'LOTTERY_NOT_FOUND' | 'CANNOT_CANCEL_DRAWN' | 'ALREADY_CANCELLED';
}

export type ClubSmsCampaignType = 'lottery_announcement' | 'lottery_result';

export type ClubSmsDispatchMode = 'immediate' | 'scheduled';

export type ClubSmsCampaignStatus =
  | 'sent_preview'
  | 'scheduled_for_server'
  | 'cancelled';

export interface ClubSmsCampaign {
  id: number;
  lotteryId: string;
  lotteryTitle: string;
  campaignType: ClubSmsCampaignType;
  audienceLabel: string;
  messageText: string;
  dispatchMode: ClubSmsDispatchMode;
  scheduledAt?: string;
  status: ClubSmsCampaignStatus;
  totalAudienceCount: number;
  validPhoneCount: number;
  missingPhoneCount: number;
  /** Masked Iranian mobile previews only (e.g. 0912***4567) */
  sampleMaskedRecipients: string[];
  adapterMode: string;
  createdByAdmin: string;
  createdAt: string;
  executedAt?: string;
}

export interface ClubSmsAudiencePreview {
  lotteryId: string;
  lotteryTitle: string;
  campaignType: ClubSmsCampaignType;
  totalAudienceCount: number;
  validPhoneCount: number;
  missingPhoneCount: number;
  sampleMaskedRecipients: string[];
}

export interface CreateClubSmsCampaignRecordInput {
  actorAdminId: number;
  createdByAdmin: string;
  lotteryId: string;
  lotteryTitle: string;
  campaignType: ClubSmsCampaignType;
  audienceLabel: string;
  messageText: string;
  dispatchMode: ClubSmsDispatchMode;
  scheduledAt?: string;
  status: ClubSmsCampaignStatus;
  totalAudienceCount: number;
  validPhoneCount: number;
  missingPhoneCount: number;
  sampleMaskedRecipients: string[];
  adapterMode: string;
  executedAt?: string;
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
      shippingInfo?: ShippingAddressInput;
    },
    storeItems: readonly ClubStoreItem[],
    persistStoreItems: (nextItems: ClubStoreItem[]) => Promise<void>,
    now?: Date,
  ): Promise<ClubStorePurchaseOutcome>;
  listUserOrders(userId: number): Promise<ClubOrder[]>;
  listAllOrders(): Promise<ClubOrder[]>;
  submitOrderShippingInfo(
    payload: {
      orderId: number;
      userId: number;
      shippingInfo: ShippingAddressInput;
    },
    now?: Date,
  ): Promise<ClubSubmitShippingInfoOutcome>;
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
    persistWheelConfig?: (nextConfig: ClubWheelConfig) => Promise<void>,
  ): Promise<ClubWheelSpinOutcome>;
  listLotteryTickets(lotteryId?: string): Promise<ClubLotteryTicket[]>;
  listUserLotteryTickets(userId: number): Promise<ClubLotteryTicket[]>;
  enterLottery(
    payload: {
      userId: number;
      userDisplayName: string;
      lotteryId: string;
      ticketCount: number;
    },
    lotteries: readonly ClubLottery[],
    now?: Date,
  ): Promise<ClubLotteryEntryOutcome>;
  executeLotteryDraw(
    lotteryId: string,
    lotteries: readonly ClubLottery[],
    persistLotteries: (nextLotteries: ClubLottery[]) => Promise<void>,
    now?: Date,
    randomFn?: () => number,
  ): Promise<ClubLotteryDrawOutcome>;
  cancelLottery(
    lotteryId: string,
    refundTickets: boolean,
    lotteries: readonly ClubLottery[],
    persistLotteries: (nextLotteries: ClubLottery[]) => Promise<void>,
    now?: Date,
  ): Promise<ClubLotteryCancelOutcome>;
  listSmsCampaigns(): Promise<ClubSmsCampaign[]>;
  createSmsCampaignRecord(
    input: CreateClubSmsCampaignRecordInput,
    now?: Date,
  ): Promise<ClubSmsCampaign>;
  updateSmsCampaignRecord(
    campaignId: number,
    patch: { messageText: string; scheduledAt: string },
    now?: Date,
  ): Promise<ClubSmsCampaign | null>;
  cancelSmsCampaignRecord(
    campaignId: number,
    now?: Date,
  ): Promise<ClubSmsCampaign | null>;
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

export function parseClubUniqueCodesList(
  raw: readonly string[] | string | null | undefined,
): string[] {
  const sourceLines = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.split(/\r?\n/)
      : [];
  const cleaned: string[] = [];
  for (const line of sourceLines) {
    if (typeof line !== 'string') {
      continue;
    }
    const normalized = sanitizeClubText(line, 160);
    if (normalized.length > 0) {
      cleaned.push(normalized);
      if (cleaned.length >= 5000) {
        break;
      }
    }
  }
  return cleaned;
}

export function getEffectiveStoreItemStock(
  item: Pick<ClubStoreItem, 'deliveryType' | 'codeMode' | 'uniqueCodes' | 'stock'>,
): number | null {
  if (item.deliveryType === 'instant_code' && item.codeMode === 'unique_pool') {
    return Array.isArray(item.uniqueCodes) ? item.uniqueCodes.length : 0;
  }
  return item.stock;
}

export function normalizeStoreDeliveryType(raw: unknown): ClubStoreDeliveryType {
  if (raw === 'instant_code' || raw === 'instant_file' || raw === 'manual_delivery') {
    return raw;
  }
  return 'manual_delivery';
}

export function normalizeIranianPostalCode(
  raw: string | null | undefined,
): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const normalized = toLatinDigits(raw)
    .replace(/[\s\-_\u200c\u200e\u200f]/g, '')
    .trim();
  if (!/^\d{10}$/.test(normalized)) {
    return null;
  }
  return normalized;
}

export function validateShippingAddressInput(
  input: ShippingAddressInput | null | undefined,
  nowIso: string,
):
  | { valid: true; normalized: ShippingAddressInfo }
  | { valid: false; errorCode: string } {
  if (!input || typeof input !== 'object') {
    return { valid: false, errorCode: 'MISSING_SHIPPING_INFO' };
  }
  const recipientName = sanitizeClubText(input.recipientName, 100);
  if (recipientName.length < 2) {
    return { valid: false, errorCode: 'INVALID_RECIPIENT_NAME' };
  }
  const normalizedMobile = normalizeIranianMobile(input.mobilePhone);
  if (!normalizedMobile) {
    return { valid: false, errorCode: 'INVALID_MOBILE_PHONE' };
  }
  const fullAddress = sanitizeClubText(input.fullAddress, 500);
  if (fullAddress.length < 5) {
    return { valid: false, errorCode: 'INVALID_FULL_ADDRESS' };
  }
  const normalizedPostalCode = normalizeIranianPostalCode(input.postalCode);
  if (!normalizedPostalCode) {
    return { valid: false, errorCode: 'INVALID_POSTAL_CODE' };
  }
  const provinceCity = sanitizeClubText(input.provinceCity ?? '', 100);
  const userNote = sanitizeClubText(input.userNote ?? '', 400);

  return {
    valid: true,
    normalized: {
      recipientName,
      mobilePhone: normalizedMobile,
      ...(provinceCity ? { provinceCity } : {}),
      fullAddress,
      postalCode: normalizedPostalCode,
      ...(userNote ? { userNote } : {}),
      submittedAt: nowIso,
    },
  };
}

export function parseShippingAddressInfo(raw: unknown): ShippingAddressInfo | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return undefined;
  }
  const rec = raw as Record<string, unknown>;
  const recipientName = sanitizeClubText(
    typeof rec.recipientName === 'string' ? rec.recipientName : '',
    100,
  );
  const mobilePhone =
    normalizeIranianMobile(
      typeof rec.mobilePhone === 'string' ? rec.mobilePhone : '',
    ) ??
    sanitizeClubText(typeof rec.mobilePhone === 'string' ? rec.mobilePhone : '', 24);
  const fullAddress = sanitizeClubText(
    typeof rec.fullAddress === 'string' ? rec.fullAddress : '',
    500,
  );
  const postalCode =
    normalizeIranianPostalCode(
      typeof rec.postalCode === 'string' ? rec.postalCode : '',
    ) ??
    sanitizeClubText(typeof rec.postalCode === 'string' ? rec.postalCode : '', 20);
  if (!recipientName || !fullAddress) {
    return undefined;
  }
  const provinceCity = sanitizeClubText(
    typeof rec.provinceCity === 'string' ? rec.provinceCity : '',
    100,
  );
  const userNote = sanitizeClubText(
    typeof rec.userNote === 'string' ? rec.userNote : '',
    400,
  );
  const submittedAt =
    typeof rec.submittedAt === 'string' && rec.submittedAt.trim().length > 0
      ? rec.submittedAt.trim()
      : new Date(0).toISOString();

  return {
    recipientName,
    mobilePhone,
    ...(provinceCity ? { provinceCity } : {}),
    fullAddress,
    postalCode,
    ...(userNote ? { userNote } : {}),
    submittedAt,
  };
}

export function isWheelSegmentExhausted(seg: ClubWheelSegment): boolean {
  if (seg.rewardType !== 'custom_prize') {
    return false;
  }
  const deliveryType = normalizeStoreDeliveryType(seg.deliveryType);
  if (deliveryType === 'instant_code') {
    if (seg.codeMode === 'unique_pool') {
      return parseClubUniqueCodesList(seg.uniqueCodes).length === 0;
    }
    return !seg.sharedCode || !seg.sharedCode.trim();
  }
  if (deliveryType === 'instant_file') {
    return !seg.digitalFileId?.trim() && !seg.digitalExternalUrl?.trim();
  }
  return false;
}

function parsePrizeDeliveryFieldsFromRecord(
  rec: Record<string, unknown>,
): PrizeDeliveryConfig {
  const deliveryType = normalizeStoreDeliveryType(rec.deliveryType);
  const codeMode: ClubStoreCodeMode | undefined =
    deliveryType === 'instant_code'
      ? rec.codeMode === 'unique_pool'
        ? 'unique_pool'
        : 'single_shared'
      : undefined;
  const sharedCode =
    deliveryType === 'instant_code' && codeMode === 'single_shared'
      ? sanitizeClubText(typeof rec.sharedCode === 'string' ? rec.sharedCode : '', 160) ||
        undefined
      : undefined;
  const uniqueCodes =
    deliveryType === 'instant_code' && codeMode === 'unique_pool'
      ? parseClubUniqueCodesList(
          Array.isArray(rec.uniqueCodes)
            ? (rec.uniqueCodes as string[])
            : typeof rec.uniqueCodes === 'string'
              ? rec.uniqueCodes
              : [],
        )
      : undefined;

  const digitalFileId =
    deliveryType === 'instant_file' &&
    typeof rec.digitalFileId === 'string' &&
    rec.digitalFileId.trim().length > 0
      ? rec.digitalFileId.trim().slice(0, 200)
      : undefined;
  const digitalFileName =
    deliveryType === 'instant_file' &&
    typeof rec.digitalFileName === 'string' &&
    rec.digitalFileName.trim().length > 0
      ? sanitizeClubText(rec.digitalFileName, 180)
      : undefined;
  const urlCheck =
    deliveryType === 'instant_file'
      ? validateClubExternalHttpsUrl(rec.digitalExternalUrl)
      : { valid: true, normalized: undefined };
  const digitalExternalUrl = urlCheck.valid ? urlCheck.normalized : undefined;

  return {
    deliveryType,
    ...(codeMode ? { codeMode } : {}),
    ...(sharedCode ? { sharedCode } : {}),
    ...(uniqueCodes ? { uniqueCodes } : {}),
    ...(digitalFileId ? { digitalFileId } : {}),
    ...(digitalFileName ? { digitalFileName } : {}),
    ...(digitalExternalUrl ? { digitalExternalUrl } : {}),
  };
}

function validatePrizeDeliveryConfigInput(
  input: {
    deliveryType?: ClubStoreDeliveryType;
    codeMode?: ClubStoreCodeMode;
    sharedCode?: string | null;
    uniqueCodes?: readonly string[] | string | null;
    digitalFileId?: string | null;
    digitalFileName?: string | null;
    digitalExternalUrl?: string | null;
  },
  options: {
    allowEmptyUniquePool?: boolean;
    minUniqueCodes?: number;
  } = {},
):
  | { valid: true; normalized: PrizeDeliveryConfig }
  | { valid: false; errorCode: string } {
  const deliveryType = normalizeStoreDeliveryType(input.deliveryType);
  if (deliveryType === 'manual_delivery') {
    return { valid: true, normalized: { deliveryType: 'manual_delivery' } };
  }
  if (deliveryType === 'instant_code') {
    const codeMode: ClubStoreCodeMode =
      input.codeMode === 'unique_pool' ? 'unique_pool' : 'single_shared';
    if (codeMode === 'single_shared') {
      const cleanedShared = sanitizeClubText(input.sharedCode ?? '', 160);
      if (cleanedShared.length < 2) {
        return { valid: false, errorCode: 'INVALID_SHARED_CODE' };
      }
      return {
        valid: true,
        normalized: {
          deliveryType: 'instant_code',
          codeMode: 'single_shared',
          sharedCode: cleanedShared,
        },
      };
    }
    const parsedCodes = parseClubUniqueCodesList(input.uniqueCodes);
    const minRequired = options.minUniqueCodes ?? (options.allowEmptyUniquePool ? 0 : 1);
    if (parsedCodes.length < minRequired) {
      return {
        valid: false,
        errorCode:
          minRequired > 1
            ? 'INSUFFICIENT_UNIQUE_CODES_FOR_WINNERS'
            : 'INVALID_UNIQUE_CODES',
      };
    }
    return {
      valid: true,
      normalized: {
        deliveryType: 'instant_code',
        codeMode: 'unique_pool',
        uniqueCodes: parsedCodes,
      },
    };
  }

  // instant_file
  const rawFileId =
    typeof input.digitalFileId === 'string' ? input.digitalFileId.trim() : '';
  const rawFileName =
    typeof input.digitalFileName === 'string'
      ? sanitizeClubText(input.digitalFileName, 180)
      : '';
  const urlCheck = validateClubExternalHttpsUrl(input.digitalExternalUrl);
  if (!urlCheck.valid) {
    return { valid: false, errorCode: 'INVALID_DIGITAL_URL' };
  }
  const digitalFileId = rawFileId.length > 0 ? rawFileId.slice(0, 200) : undefined;
  const digitalFileName = digitalFileId ? rawFileName || 'digital-reward' : undefined;
  const digitalExternalUrl = urlCheck.normalized;
  if (!digitalFileId && !digitalExternalUrl) {
    return { valid: false, errorCode: 'MISSING_DIGITAL_DELIVERY_ASSET' };
  }
  return {
    valid: true,
    normalized: {
      deliveryType: 'instant_file',
      ...(digitalFileId ? { digitalFileId } : {}),
      ...(digitalFileName ? { digitalFileName } : {}),
      ...(digitalExternalUrl ? { digitalExternalUrl } : {}),
    },
  };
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
      const deliveryType = normalizeStoreDeliveryType(rec.deliveryType);
      const codeMode: ClubStoreCodeMode | undefined =
        deliveryType === 'instant_code'
          ? rec.codeMode === 'unique_pool'
            ? 'unique_pool'
            : 'single_shared'
          : undefined;
      const sharedCode =
        deliveryType === 'instant_code' && codeMode === 'single_shared'
          ? sanitizeClubText(typeof rec.sharedCode === 'string' ? rec.sharedCode : '', 160) ||
            undefined
          : undefined;
      const uniqueCodes =
        deliveryType === 'instant_code' && codeMode === 'unique_pool'
          ? parseClubUniqueCodesList(
              Array.isArray(rec.uniqueCodes)
                ? (rec.uniqueCodes as string[])
                : typeof rec.uniqueCodes === 'string'
                  ? rec.uniqueCodes
                  : [],
            )
          : undefined;

      const digitalFileId =
        deliveryType === 'instant_file' &&
        typeof rec.digitalFileId === 'string' &&
        rec.digitalFileId.trim().length > 0
          ? rec.digitalFileId.trim().slice(0, 200)
          : undefined;
      const digitalFileName =
        deliveryType === 'instant_file' &&
        typeof rec.digitalFileName === 'string' &&
        rec.digitalFileName.trim().length > 0
          ? sanitizeClubText(rec.digitalFileName, 180)
          : undefined;
      const urlCheck =
        deliveryType === 'instant_file'
          ? validateClubExternalHttpsUrl(rec.digitalExternalUrl)
          : { valid: true, normalized: undefined };
      const digitalExternalUrl = urlCheck.valid ? urlCheck.normalized : undefined;

      const rawStock: number | null =
        rec.stock === null || rec.stock === undefined
          ? null
          : clampInt(rec.stock, 0, 1_000_000, 0);
      const stock: number | null =
        deliveryType === 'instant_code' && codeMode === 'unique_pool'
          ? (uniqueCodes?.length ?? 0)
          : rawStock;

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
        deliveryType,
        ...(codeMode ? { codeMode } : {}),
        ...(sharedCode ? { sharedCode } : {}),
        ...(uniqueCodes ? { uniqueCodes } : {}),
        ...(digitalFileId ? { digitalFileId } : {}),
        ...(digitalFileName ? { digitalFileName } : {}),
        ...(digitalExternalUrl ? { digitalExternalUrl } : {}),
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
  const deliveryType = normalizeStoreDeliveryType(
    input.deliveryType ?? existing?.deliveryType ?? 'manual_delivery',
  );

  let codeMode: ClubStoreCodeMode | undefined;
  let sharedCode: string | undefined;
  let uniqueCodes: string[] | undefined;
  let digitalFileId: string | undefined;
  let digitalFileName: string | undefined;
  let digitalExternalUrl: string | undefined;
  let normalizedStock: number | null = input.stock;

  if (deliveryType === 'instant_code') {
    codeMode = input.codeMode === 'unique_pool' ? 'unique_pool' : 'single_shared';
    if (codeMode === 'single_shared') {
      const cleanedShared = sanitizeClubText(input.sharedCode ?? '', 160);
      if (cleanedShared.length < 2) {
        return { valid: false, errorCode: 'INVALID_SHARED_CODE' };
      }
      sharedCode = cleanedShared;
      if (
        normalizedStock !== null &&
        (!Number.isInteger(normalizedStock) ||
          normalizedStock < 0 ||
          normalizedStock > 1_000_000)
      ) {
        return { valid: false, errorCode: 'INVALID_STOCK' };
      }
    } else {
      const parsedCodes = parseClubUniqueCodesList(input.uniqueCodes);
      if (parsedCodes.length === 0 && !existing) {
        return { valid: false, errorCode: 'INVALID_UNIQUE_CODES' };
      }
      uniqueCodes = parsedCodes;
      normalizedStock = parsedCodes.length;
    }
  } else if (deliveryType === 'instant_file') {
    if (
      normalizedStock !== null &&
      (!Number.isInteger(normalizedStock) ||
        normalizedStock < 0 ||
        normalizedStock > 1_000_000)
    ) {
      return { valid: false, errorCode: 'INVALID_STOCK' };
    }
    const rawFileId =
      typeof input.digitalFileId === 'string' ? input.digitalFileId.trim() : '';
    const rawFileName =
      typeof input.digitalFileName === 'string'
        ? sanitizeClubText(input.digitalFileName, 180)
        : '';
    const urlCheck = validateClubExternalHttpsUrl(input.digitalExternalUrl);
    if (!urlCheck.valid) {
      return { valid: false, errorCode: 'INVALID_DIGITAL_URL' };
    }
    if (rawFileId.length > 0) {
      digitalFileId = rawFileId.slice(0, 200);
      digitalFileName = rawFileName || 'digital-reward';
    }
    if (urlCheck.normalized) {
      digitalExternalUrl = urlCheck.normalized;
    }
    if (!digitalFileId && !digitalExternalUrl) {
      return { valid: false, errorCode: 'MISSING_DIGITAL_DELIVERY_ASSET' };
    }
  } else {
    if (
      normalizedStock !== null &&
      (!Number.isInteger(normalizedStock) ||
        normalizedStock < 0 ||
        normalizedStock > 1_000_000)
    ) {
      return { valid: false, errorCode: 'INVALID_STOCK' };
    }
  }

  const imgCheck = validateClubStoreImageDataUrl(input.imageDataUrl);
  if (!imgCheck.valid) {
    return { valid: false, errorCode: 'INVALID_ITEM_IMAGE' };
  }

  const description = sanitizeClubText(input.description ?? '', 500);
  const deliveryHint =
    deliveryType === 'manual_delivery'
      ? sanitizeClubText(input.deliveryHint ?? '', 240)
      : '';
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
      stock: normalizedStock,
      isActive: Boolean(input.isActive),
      deliveryType,
      ...(codeMode ? { codeMode } : {}),
      ...(sharedCode ? { sharedCode } : {}),
      ...(uniqueCodes ? { uniqueCodes } : {}),
      ...(digitalFileId ? { digitalFileId } : {}),
      ...(digitalFileName ? { digitalFileName } : {}),
      ...(digitalExternalUrl ? { digitalExternalUrl } : {}),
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
        s.rewardType === 'extra_spin' ||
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
        const delivery = parsePrizeDeliveryFieldsFromRecord(s);
        segments.push({
          id,
          label,
          rewardType: 'custom_prize',
          prizeTitle,
          ...delivery,
          weight,
          colorHex,
          isActive: s.isActive !== false,
        });
      } else if (rewardType === 'extra_spin') {
        segments.push({
          id,
          label,
          rewardType: 'extra_spin',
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
  existingSegments?: readonly ClubWheelSegment[],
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

  const existingById = new Map<string, ClubWheelSegment>();
  if (existingSegments) {
    for (const seg of existingSegments) {
      existingById.set(seg.id, seg);
    }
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
      const deliveryCheck = validatePrizeDeliveryConfigInput(seg, {
        allowEmptyUniquePool: existingById.has(id),
      });
      if (!deliveryCheck.valid) {
        return { valid: false, errorCode: deliveryCheck.errorCode };
      }
      normalizedSegments.push({
        id,
        label,
        rewardType: 'custom_prize',
        prizeTitle,
        ...deliveryCheck.normalized,
        weight: seg.weight,
        colorHex,
        isActive: Boolean(seg.isActive),
      });
    } else if (seg.rewardType === 'extra_spin') {
      normalizedSegments.push({
        id,
        label,
        rewardType: 'extra_spin',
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

function isValidLotteryStatus(value: unknown): value is ClubLotteryStatus {
  return (
    value === 'draft' ||
    value === 'open' ||
    value === 'closed' ||
    value === 'drawn' ||
    value === 'cancelled'
  );
}

function normalizeLotteryWinner(raw: unknown): ClubLotteryWinner | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const rank =
    typeof obj.rank === 'number' && Number.isInteger(obj.rank) && obj.rank >= 1
      ? obj.rank
      : null;
  const userId =
    typeof obj.userId === 'number' && Number.isInteger(obj.userId) && obj.userId > 0
      ? obj.userId
      : typeof obj.userId === 'string' && /^\d+$/.test(obj.userId.trim())
        ? Number.parseInt(obj.userId.trim(), 10)
        : null;
  if (!rank || !userId) return null;
  const userDisplayName =
    sanitizeClubText(
      typeof obj.userDisplayName === 'string' ? obj.userDisplayName : '',
      100,
    ) || `#${userId}`;
  const ticketsHeld =
    typeof obj.ticketsHeld === 'number' && Number.isFinite(obj.ticketsHeld)
      ? Math.max(1, Math.floor(obj.ticketsHeld))
      : 1;
  const drawnAt =
    typeof obj.drawnAt === 'string' && obj.drawnAt.trim()
      ? obj.drawnAt.trim()
      : new Date(0).toISOString();
  return { rank, userId, userDisplayName, ticketsHeld, drawnAt };
}

function parseLotteryArray(rawArr: unknown[]): ClubLottery[] {
  const result: ClubLottery[] = [];
  const seenIds = new Set<string>();
  for (const entry of rawArr) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim().slice(0, 64) : '';
    const title = sanitizeClubText(typeof obj.title === 'string' ? obj.title : '', 140);
    const prizeTitle = sanitizeClubText(
      typeof obj.prizeTitle === 'string' ? obj.prizeTitle : '',
      140,
    );
    if (!id || seenIds.has(id) || title.length < 2 || prizeTitle.length < 2) {
      continue;
    }
    seenIds.add(id);

    const imgCheck = validateClubStoreImageDataUrl(obj.imageDataUrl);
    const imageDataUrl = imgCheck.valid ? imgCheck.normalized : undefined;
    const ticketCoinCost = clampInt(obj.ticketCoinCost, 1, 100_000, 10);
    const maxTicketsPerUser =
      obj.maxTicketsPerUser === null || obj.maxTicketsPerUser === undefined
        ? null
        : clampInt(obj.maxTicketsPerUser, 1, 10_000, 1);
    const winnerCount = clampInt(obj.winnerCount, 1, 500, 1);
    const drawAt =
      typeof obj.drawAt === 'string' && !Number.isNaN(Date.parse(obj.drawAt))
        ? new Date(obj.drawAt).toISOString()
        : new Date().toISOString();
    const status: ClubLotteryStatus = isValidLotteryStatus(obj.status)
      ? obj.status
      : 'draft';
    const winners = Array.isArray(obj.winners)
      ? obj.winners
          .map(normalizeLotteryWinner)
          .filter((w): w is ClubLotteryWinner => w !== null)
          .sort((a, b) => a.rank - b.rank)
      : [];
    const createdAt =
      typeof obj.createdAt === 'string' && obj.createdAt.trim()
        ? obj.createdAt.trim()
        : new Date(0).toISOString();
    const updatedAt =
      typeof obj.updatedAt === 'string' && obj.updatedAt.trim()
        ? obj.updatedAt.trim()
        : createdAt;

    const delivery = parsePrizeDeliveryFieldsFromRecord(obj);

    result.push({
      id,
      title,
      description: sanitizeClubText(
        typeof obj.description === 'string' ? obj.description : '',
        600,
      ),
      prizeTitle,
      ...delivery,
      ...(imageDataUrl ? { imageDataUrl } : {}),
      ticketCoinCost,
      maxTicketsPerUser,
      winnerCount,
      drawAt,
      status,
      winners,
      ...(typeof obj.drawnAt === 'string' && obj.drawnAt.trim()
        ? { drawnAt: obj.drawnAt.trim() }
        : {}),
      ...(typeof obj.totalTicketsAtDraw === 'number' &&
      Number.isFinite(obj.totalTicketsAtDraw)
        ? { totalTicketsAtDraw: Math.max(0, Math.floor(obj.totalTicketsAtDraw)) }
        : {}),
      ...(typeof obj.totalParticipantsAtDraw === 'number' &&
      Number.isFinite(obj.totalParticipantsAtDraw)
        ? {
            totalParticipantsAtDraw: Math.max(
              0,
              Math.floor(obj.totalParticipantsAtDraw),
            ),
          }
        : {}),
      createdAt,
      updatedAt,
    });
  }

  return result.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function parseClubLotteriesConfigJson(
  raw: string | null | undefined,
): ClubLotteriesConfig {
  if (!raw || typeof raw !== 'string' || !raw.trim()) {
    return {
      lotteriesEnabled: DEFAULT_CLUB_LOTTERIES_CONFIG.lotteriesEnabled,
      lotteries: [],
    };
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return {
        lotteriesEnabled: true,
        lotteries: parseLotteryArray(parsed),
      };
    }
    if (parsed && typeof parsed === 'object') {
      const obj = parsed as Record<string, unknown>;
      const lotteriesEnabled =
        typeof obj.lotteriesEnabled === 'boolean' ? obj.lotteriesEnabled : true;
      const listRaw = Array.isArray(obj.lotteries) ? obj.lotteries : [];
      return {
        lotteriesEnabled,
        lotteries: parseLotteryArray(listRaw),
      };
    }
    return { lotteriesEnabled: true, lotteries: [] };
  } catch {
    return { lotteriesEnabled: true, lotteries: [] };
  }
}

export function serializeClubLotteriesConfig(config: ClubLotteriesConfig): string {
  return JSON.stringify({
    lotteriesEnabled: Boolean(config.lotteriesEnabled),
    lotteries: config.lotteries,
  });
}

export function validateClubLotteryInput(
  input: ClubLotteryInput,
  nowIso: string,
  existing?: ClubLottery,
): { valid: true; normalized: ClubLottery } | { valid: false; errorCode: string } {
  const title = sanitizeClubText(input.title, 140);
  if (title.length < 2) {
    return { valid: false, errorCode: 'INVALID_LOTTERY_TITLE' };
  }
  const prizeTitle = sanitizeClubText(input.prizeTitle, 140);
  if (prizeTitle.length < 2) {
    return { valid: false, errorCode: 'INVALID_LOTTERY_PRIZE' };
  }
  if (
    typeof input.ticketCoinCost !== 'number' ||
    !Number.isInteger(input.ticketCoinCost) ||
    input.ticketCoinCost < 1 ||
    input.ticketCoinCost > 100_000
  ) {
    return { valid: false, errorCode: 'INVALID_TICKET_COST' };
  }
  if (
    input.maxTicketsPerUser !== null &&
    (typeof input.maxTicketsPerUser !== 'number' ||
      !Number.isInteger(input.maxTicketsPerUser) ||
      input.maxTicketsPerUser < 1 ||
      input.maxTicketsPerUser > 10_000)
  ) {
    return { valid: false, errorCode: 'INVALID_MAX_TICKETS' };
  }
  if (
    typeof input.winnerCount !== 'number' ||
    !Number.isInteger(input.winnerCount) ||
    input.winnerCount < 1 ||
    input.winnerCount > 500
  ) {
    return { valid: false, errorCode: 'INVALID_WINNER_COUNT' };
  }
  const drawMs = Date.parse((input.drawAt ?? '').trim());
  if (!Number.isFinite(drawMs)) {
    return { valid: false, errorCode: 'INVALID_DRAW_DATE' };
  }
  const imgCheck = validateClubStoreImageDataUrl(input.imageDataUrl);
  if (!imgCheck.valid) {
    return { valid: false, errorCode: 'INVALID_LOTTERY_IMAGE' };
  }
  if (existing && (existing.status === 'drawn' || existing.status === 'cancelled')) {
    return { valid: false, errorCode: 'LOTTERY_IMMUTABLE' };
  }

  const deliveryCheck = validatePrizeDeliveryConfigInput(input, {
    minUniqueCodes: input.winnerCount,
  });
  if (!deliveryCheck.valid) {
    return { valid: false, errorCode: deliveryCheck.errorCode };
  }

  const nextStatus: ClubLotteryStatus =
    input.status === 'open' || input.status === 'closed' || input.status === 'draft'
      ? input.status
      : existing?.status ?? 'draft';

  const id =
    existing?.id ||
    (input.id && input.id.trim().length > 0
      ? input.id.trim().slice(0, 64)
      : generateClubRecordId('lottery'));

  return {
    valid: true,
    normalized: {
      id,
      title,
      description: sanitizeClubText(input.description ?? '', 600),
      prizeTitle,
      ...deliveryCheck.normalized,
      ...(imgCheck.normalized ? { imageDataUrl: imgCheck.normalized } : {}),
      ticketCoinCost: input.ticketCoinCost,
      maxTicketsPerUser: input.maxTicketsPerUser,
      winnerCount: input.winnerCount,
      drawAt: new Date(drawMs).toISOString(),
      status: nextStatus,
      winners: existing?.winners ?? [],
      ...(existing?.drawnAt ? { drawnAt: existing.drawnAt } : {}),
      ...(existing?.totalTicketsAtDraw !== undefined
        ? { totalTicketsAtDraw: existing.totalTicketsAtDraw }
        : {}),
      ...(existing?.totalParticipantsAtDraw !== undefined
        ? { totalParticipantsAtDraw: existing.totalParticipantsAtDraw }
        : {}),
      createdAt: existing?.createdAt ?? nowIso,
      updatedAt: nowIso,
    },
  };
}

export function aggregateLotteryParticipants(
  tickets: readonly ClubLotteryTicket[],
): ClubLotteryParticipantSummary[] {
  const byUser = new Map<number, ClubLotteryParticipantSummary>();
  for (const ticket of tickets) {
    if (ticket.refunded) continue;
    const prev = byUser.get(ticket.userId);
    if (prev) {
      prev.totalTickets += ticket.ticketCount;
      prev.totalCoinCost += ticket.totalCoinCost;
      if (ticket.userDisplayName) {
        prev.userDisplayName = ticket.userDisplayName;
      }
    } else {
      byUser.set(ticket.userId, {
        userId: ticket.userId,
        userDisplayName: ticket.userDisplayName,
        totalTickets: ticket.ticketCount,
        totalCoinCost: ticket.totalCoinCost,
      });
    }
  }
  return Array.from(byUser.values()).sort((a, b) => {
    if (b.totalTickets !== a.totalTickets) return b.totalTickets - a.totalTickets;
    return a.userId - b.userId;
  });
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
  deliveryType?: ClubStoreDeliveryType;
  deliveredCode?: string;
  deliveredFileId?: string;
  deliveredFileName?: string;
  deliveredExternalUrl?: string;
  shippingInfo?: ShippingAddressInfo;
  trackingOrDeliveryCode?: string;
  deliveredAt?: string;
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
  grantedExtraSpin?: boolean;
  orderId?: number;
}

interface ClubLotteryTicketStoredPayload {
  lotteryId: string;
  userDisplayName: string;
  ticketCount: number;
  totalCoinCost: number;
  refunded?: boolean;
}

interface ClubSmsCampaignStoredPayload {
  lotteryId: string;
  lotteryTitle: string;
  campaignType: ClubSmsCampaignType;
  audienceLabel: string;
  messageText: string;
  dispatchMode: ClubSmsDispatchMode;
  scheduledAt?: string;
  campaignStatus: ClubSmsCampaignStatus;
  totalAudienceCount: number;
  validPhoneCount: number;
  missingPhoneCount: number;
  sampleMaskedRecipients: string[];
  adapterMode: string;
  createdByAdmin: string;
  executedAt?: string;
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
  const source: ClubOrderSource =
    payload.source === 'wheel'
      ? 'wheel'
      : payload.source === 'lottery'
        ? 'lottery'
        : 'store';
  const status: ClubOrderStatus =
    payload.orderStatus === 'awaiting_address' ||
    payload.orderStatus === 'delivered' ||
    payload.orderStatus === 'cancelled'
      ? payload.orderStatus
      : 'pending_delivery';
  const deliveryType = normalizeStoreDeliveryType(payload.deliveryType);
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
  const deliveredCode =
    typeof payload.deliveredCode === 'string' && payload.deliveredCode.trim().length > 0
      ? payload.deliveredCode.trim()
      : undefined;
  const deliveredFileId =
    typeof payload.deliveredFileId === 'string' &&
    payload.deliveredFileId.trim().length > 0
      ? payload.deliveredFileId.trim()
      : undefined;
  const deliveredFileName =
    typeof payload.deliveredFileName === 'string' &&
    payload.deliveredFileName.trim().length > 0
      ? payload.deliveredFileName.trim()
      : undefined;
  const urlCheck = validateClubExternalHttpsUrl(payload.deliveredExternalUrl);
  const deliveredExternalUrl = urlCheck.valid ? urlCheck.normalized : undefined;
  const shippingInfo = parseShippingAddressInfo(payload.shippingInfo);
  const trackingOrDeliveryCode =
    typeof payload.trackingOrDeliveryCode === 'string' &&
    payload.trackingOrDeliveryCode.trim().length > 0
      ? sanitizeClubText(payload.trackingOrDeliveryCode, 160)
      : undefined;
  const deliveredAt =
    typeof payload.deliveredAt === 'string' && payload.deliveredAt.trim().length > 0
      ? payload.deliveredAt.trim()
      : undefined;
  const userNote =
    typeof payload.userNote === 'string' && payload.userNote.trim().length > 0
      ? payload.userNote.trim()
      : shippingInfo?.userNote || undefined;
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
    deliveryType,
    ...(deliveredCode ? { deliveredCode } : {}),
    ...(deliveredFileId ? { deliveredFileId } : {}),
    ...(deliveredFileName ? { deliveredFileName } : {}),
    ...(deliveredExternalUrl ? { deliveredExternalUrl } : {}),
    ...(shippingInfo ? { shippingInfo } : {}),
    ...(trackingOrDeliveryCode ? { trackingOrDeliveryCode } : {}),
    ...(deliveredAt ? { deliveredAt } : {}),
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
    payload.rewardType === 'coins' ||
    payload.rewardType === 'custom_prize' ||
    payload.rewardType === 'extra_spin'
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
    grantedExtraSpin: Boolean(payload.grantedExtraSpin),
    ...(typeof payload.orderId === 'number' ? { orderId: payload.orderId } : {}),
    createdAt: item.createdAt,
  };
}

function toClubLotteryTicket(item: ContentRequestItem): ClubLotteryTicket | null {
  if (item.recordType !== 'club_lottery_ticket') {
    return null;
  }
  const payload = safeParseJsonObject(item.payloadJson);
  if (!payload || typeof payload.lotteryId !== 'string' || !payload.lotteryId.trim()) {
    return null;
  }
  const ticketCount =
    typeof payload.ticketCount === 'number' && Number.isFinite(payload.ticketCount)
      ? Math.max(1, Math.floor(payload.ticketCount))
      : 1;
  const totalCoinCost =
    typeof payload.totalCoinCost === 'number' && Number.isFinite(payload.totalCoinCost)
      ? Math.max(0, Math.floor(payload.totalCoinCost))
      : 0;
  return {
    id: item.id,
    lotteryId: payload.lotteryId.trim(),
    userId: item.userId,
    userDisplayName:
      typeof payload.userDisplayName === 'string' && payload.userDisplayName.trim()
        ? payload.userDisplayName.trim()
        : `#${item.userId}`,
    ticketCount,
    totalCoinCost,
    refunded: Boolean(payload.refunded),
    createdAt: item.createdAt,
  };
}

function toClubSmsCampaign(item: ContentRequestItem): ClubSmsCampaign | null {
  if (item.recordType !== 'club_sms_campaign') {
    return null;
  }
  const payload = safeParseJsonObject(item.payloadJson);
  if (!payload || typeof payload.lotteryId !== 'string' || !payload.lotteryId.trim()) {
    return null;
  }
  const campaignType: ClubSmsCampaignType =
    payload.campaignType === 'lottery_result'
      ? 'lottery_result'
      : 'lottery_announcement';
  const dispatchMode: ClubSmsDispatchMode =
    payload.dispatchMode === 'scheduled' ? 'scheduled' : 'immediate';
  const status: ClubSmsCampaignStatus =
    payload.campaignStatus === 'scheduled_for_server' ||
    payload.campaignStatus === 'cancelled'
      ? payload.campaignStatus
      : 'sent_preview';
  const sampleMaskedRecipients = Array.isArray(payload.sampleMaskedRecipients)
    ? payload.sampleMaskedRecipients
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .slice(0, 12)
    : [];

  return {
    id: item.id,
    lotteryId: payload.lotteryId.trim(),
    lotteryTitle:
      typeof payload.lotteryTitle === 'string' && payload.lotteryTitle.trim()
        ? payload.lotteryTitle.trim()
        : item.title,
    campaignType,
    audienceLabel:
      typeof payload.audienceLabel === 'string' ? payload.audienceLabel : '',
    messageText:
      typeof payload.messageText === 'string' ? payload.messageText : item.description,
    dispatchMode,
    ...(typeof payload.scheduledAt === 'string' && payload.scheduledAt.trim()
      ? { scheduledAt: payload.scheduledAt.trim() }
      : {}),
    status,
    totalAudienceCount:
      typeof payload.totalAudienceCount === 'number' &&
      Number.isFinite(payload.totalAudienceCount)
        ? Math.max(0, Math.floor(payload.totalAudienceCount))
        : 0,
    validPhoneCount:
      typeof payload.validPhoneCount === 'number' &&
      Number.isFinite(payload.validPhoneCount)
        ? Math.max(0, Math.floor(payload.validPhoneCount))
        : 0,
    missingPhoneCount:
      typeof payload.missingPhoneCount === 'number' &&
      Number.isFinite(payload.missingPhoneCount)
        ? Math.max(0, Math.floor(payload.missingPhoneCount))
        : 0,
    sampleMaskedRecipients,
    adapterMode:
      typeof payload.adapterMode === 'string' && payload.adapterMode.trim()
        ? payload.adapterMode.trim()
        : 'mock_local',
    createdByAdmin:
      typeof payload.createdByAdmin === 'string' && payload.createdByAdmin.trim()
        ? payload.createdByAdmin.trim()
        : `#${item.userId}`,
    createdAt: item.createdAt,
    ...(typeof payload.executedAt === 'string' && payload.executedAt.trim()
      ? { executedAt: payload.executedAt.trim() }
      : {}),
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
      shippingInfo?: ShippingAddressInput;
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

    const deliveryType = normalizeStoreDeliveryType(target.deliveryType);
    const isUniqueCodePool =
      deliveryType === 'instant_code' && target.codeMode === 'unique_pool';
    const currentPool = isUniqueCodePool
      ? parseClubUniqueCodesList(target.uniqueCodes)
      : [];

    if (isUniqueCodePool) {
      if (currentPool.length <= 0) {
        return {
          ok: false,
          purchased: false,
          newBalance: currentBalance,
          reasonCode: 'OUT_OF_STOCK',
        };
      }
    } else if (deliveryType === 'instant_code') {
      if (!target.sharedCode || !target.sharedCode.trim()) {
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
    } else if (deliveryType === 'instant_file') {
      if (!target.digitalFileId?.trim() && !target.digitalExternalUrl?.trim()) {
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
    } else if (target.stock !== null && target.stock <= 0) {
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

    const nowIso = effectiveNow.toISOString();
    let normalizedShippingInfo: ShippingAddressInfo | undefined;
    if (deliveryType === 'manual_delivery') {
      const shippingCheck = validateShippingAddressInput(
        payload.shippingInfo,
        nowIso,
      );
      if (!shippingCheck.valid) {
        return {
          ok: false,
          purchased: false,
          newBalance: currentBalance,
          reasonCode: 'INVALID_SHIPPING_INFO',
          errorCode: shippingCheck.errorCode,
        };
      }
      normalizedShippingInfo = shippingCheck.normalized;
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
        deliveryType,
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

    let updatedItem: ClubStoreItem = target;
    let deliveredCode: string | undefined;
    let deliveredFileId: string | undefined;
    let deliveredFileName: string | undefined;
    let deliveredExternalUrl: string | undefined;

    if (isUniqueCodePool) {
      const [poppedCode, ...remainingCodes] = currentPool;
      deliveredCode = poppedCode;
      updatedItem = {
        ...target,
        uniqueCodes: remainingCodes,
        stock: remainingCodes.length,
        updatedAt: nowIso,
      };
      const nextItems = storeItems.map((it, i) => (i === idx ? updatedItem : it));
      await persistStoreItems(nextItems);
    } else {
      if (deliveryType === 'instant_code') {
        deliveredCode = target.sharedCode?.trim();
      } else if (deliveryType === 'instant_file') {
        deliveredFileId = target.digitalFileId?.trim() || undefined;
        deliveredFileName = target.digitalFileName?.trim() || undefined;
        deliveredExternalUrl = target.digitalExternalUrl?.trim() || undefined;
      }
      if (target.stock !== null) {
        updatedItem = {
          ...target,
          stock: Math.max(0, target.stock - 1),
          updatedAt: nowIso,
        };
        const nextItems = storeItems.map((it, i) => (i === idx ? updatedItem : it));
        await persistStoreItems(nextItems);
      }
    }

    const isInstantDelivery =
      deliveryType === 'instant_code' || deliveryType === 'instant_file';
    const orderStatus: ClubOrderStatus = isInstantDelivery
      ? 'delivered'
      : 'pending_delivery';
    const safeUserNote =
      deliveryType === 'manual_delivery'
        ? sanitizeClubText(
            normalizedShippingInfo?.userNote || payload.userNote || '',
            400,
          )
        : '';
    const safeDisplayName =
      sanitizeClubText(payload.userDisplayName, 100) || `#${userId}`;

    const orderPayload: ClubOrderStoredPayload = {
      userDisplayName: safeDisplayName,
      source: 'store',
      itemId: target.id,
      itemTitle: target.title,
      coinCost: target.coinPrice,
      deliveryType,
      ...(deliveredCode ? { deliveredCode } : {}),
      ...(deliveredFileId ? { deliveredFileId } : {}),
      ...(deliveredFileName ? { deliveredFileName } : {}),
      ...(deliveredExternalUrl ? { deliveredExternalUrl } : {}),
      ...(normalizedShippingInfo ? { shippingInfo: normalizedShippingInfo } : {}),
      ...(isInstantDelivery ? { deliveredAt: nowIso } : {}),
      ...(safeUserNote ? { userNote: safeUserNote } : {}),
      orderStatus,
      refunded: false,
      stockRestored: false,
    };

    const createdOrderRaw = await this.requestRepo.createContentRequest({
      userId,
      title: target.title,
      description: safeUserNote || `store_order:${target.id}`,
      link: null,
      status: isInstantDelivery
        ? ContentRequestStatus.Done
        : ContentRequestStatus.Submitted,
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

  public async submitOrderShippingInfo(
    payload: {
      orderId: number;
      userId: number;
      shippingInfo: ShippingAddressInput;
    },
    now?: Date,
  ): Promise<ClubSubmitShippingInfoOutcome> {
    const effectiveNow = now ?? this.clock.now();
    const raw = await this.requestRepo.getContentRequestById(payload.orderId);
    if (!raw || raw.recordType !== 'club_order') {
      return { ok: false, reasonCode: 'ORDER_NOT_FOUND' };
    }
    const existing = toClubOrder(raw);
    if (!existing) {
      return { ok: false, reasonCode: 'ORDER_NOT_FOUND' };
    }
    if (existing.userId !== Math.floor(payload.userId)) {
      return { ok: false, reasonCode: 'FORBIDDEN' };
    }
    if (
      existing.status !== 'awaiting_address' &&
      existing.status !== 'pending_delivery'
    ) {
      return { ok: false, reasonCode: 'ORDER_NOT_EDITABLE' };
    }

    const nowIso = effectiveNow.toISOString();
    const check = validateShippingAddressInput(payload.shippingInfo, nowIso);
    if (!check.valid) {
      return {
        ok: false,
        reasonCode: 'INVALID_SHIPPING_INFO',
        errorCode: check.errorCode,
      };
    }

    const nextStatus: ClubOrderStatus =
      existing.status === 'awaiting_address' ? 'pending_delivery' : existing.status;
    const nextUserNote = check.normalized.userNote || existing.userNote;

    const nextPayload: ClubOrderStoredPayload = {
      userDisplayName: existing.userDisplayName,
      source: existing.source,
      ...(existing.itemId ? { itemId: existing.itemId } : {}),
      itemTitle: existing.itemTitle,
      coinCost: existing.coinCost,
      deliveryType: existing.deliveryType,
      ...(existing.deliveredCode ? { deliveredCode: existing.deliveredCode } : {}),
      ...(existing.deliveredFileId
        ? { deliveredFileId: existing.deliveredFileId }
        : {}),
      ...(existing.deliveredFileName
        ? { deliveredFileName: existing.deliveredFileName }
        : {}),
      ...(existing.deliveredExternalUrl
        ? { deliveredExternalUrl: existing.deliveredExternalUrl }
        : {}),
      shippingInfo: check.normalized,
      ...(existing.trackingOrDeliveryCode
        ? { trackingOrDeliveryCode: existing.trackingOrDeliveryCode }
        : {}),
      ...(existing.deliveredAt ? { deliveredAt: existing.deliveredAt } : {}),
      ...(nextUserNote ? { userNote: nextUserNote } : {}),
      orderStatus: nextStatus,
      ...(existing.adminNote ? { adminNote: existing.adminNote } : {}),
      refunded: Boolean(existing.refunded),
      stockRestored: Boolean(existing.stockRestored),
    };

    const updatedRaw: ContentRequestItem = {
      ...raw,
      status: ContentRequestStatus.Submitted,
      updatedAt: nowIso,
      payloadJson: JSON.stringify(nextPayload),
    };
    await this.requestRepo.updateContentRequest(updatedRaw);

    return {
      ok: true,
      order: toClubOrder(updatedRaw)!,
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
      payload.status !== 'awaiting_address' &&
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
        if (itemIdx >= 0) {
          const item = storeItems[itemIdx];
          if (
            item.deliveryType === 'instant_code' &&
            item.codeMode === 'unique_pool' &&
            existing.deliveredCode
          ) {
            const existingCodes = parseClubUniqueCodesList(item.uniqueCodes);
            const nextCodes = [existing.deliveredCode, ...existingCodes];
            const nextItems = storeItems.map((it, idx) =>
              idx === itemIdx
                ? {
                    ...it,
                    uniqueCodes: nextCodes,
                    stock: nextCodes.length,
                    updatedAt: effectiveNow.toISOString(),
                  }
                : it,
            );
            await persistStoreItems(nextItems);
            stockRestoredNow = true;
          } else if (item.stock !== null) {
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
        }
        stockRestored = true;
      }
    }

    const nowIso = effectiveNow.toISOString();
    const safeAdminNote =
      payload.adminNote !== undefined
        ? sanitizeClubText(payload.adminNote, 500)
        : (existing.adminNote ?? '');
    const safeTrackingCode =
      payload.trackingOrDeliveryCode !== undefined
        ? sanitizeClubText(payload.trackingOrDeliveryCode, 160)
        : (existing.trackingOrDeliveryCode ?? '');
    const deliveredAt =
      payload.status === 'delivered'
        ? (existing.deliveredAt ?? nowIso)
        : existing.deliveredAt;

    const nextPayload: ClubOrderStoredPayload = {
      userDisplayName: existing.userDisplayName,
      source: existing.source,
      ...(existing.itemId ? { itemId: existing.itemId } : {}),
      itemTitle: existing.itemTitle,
      coinCost: existing.coinCost,
      deliveryType: existing.deliveryType,
      ...(existing.deliveredCode ? { deliveredCode: existing.deliveredCode } : {}),
      ...(existing.deliveredFileId
        ? { deliveredFileId: existing.deliveredFileId }
        : {}),
      ...(existing.deliveredFileName
        ? { deliveredFileName: existing.deliveredFileName }
        : {}),
      ...(existing.deliveredExternalUrl
        ? { deliveredExternalUrl: existing.deliveredExternalUrl }
        : {}),
      ...(existing.shippingInfo ? { shippingInfo: existing.shippingInfo } : {}),
      ...(safeTrackingCode ? { trackingOrDeliveryCode: safeTrackingCode } : {}),
      ...(deliveredAt ? { deliveredAt } : {}),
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
      updatedAt: nowIso,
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
    const eligibleSegments = activeSegments.filter((s) => !isWheelSegmentExhausted(s));
    const userBalance = await this.getUserBalance(userId);

    const byUser = await this.requestRepo.getContentRequestsByUserId(userId);
    let freeSpinsUsedToday = 0;
    let paidSpinsUsedToday = 0;
    let bonusFreeSpinsEarnedToday = 0;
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
      if (parsed.grantedExtraSpin) {
        bonusFreeSpinsEarnedToday += 1;
      }
    }

    bonusFreeSpinsEarnedToday = Math.min(
      CLUB_WHEEL_MAX_DAILY_EXTRA_SPINS,
      bonusFreeSpinsEarnedToday,
    );

    const totalFreeSpinsAllowanceToday =
      config.freeSpinsPerDay + bonusFreeSpinsEarnedToday;
    const freeSpinsRemainingToday = Math.max(
      0,
      totalFreeSpinsAllowanceToday - freeSpinsUsedToday,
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
        bonusFreeSpinsEarnedToday,
        maxBonusSpinsPerDay: CLUB_WHEEL_MAX_DAILY_EXTRA_SPINS,
        paidSpinsUsedToday,
        paidSpinsRemainingToday,
        nextSpinMode: 'none',
        nextSpinCoinCost: 0,
        userBalance,
        reasonCode: 'WHEEL_DISABLED',
      };
    }

    if (activeSegments.length < 2 || eligibleSegments.length < 1) {
      return {
        enabled: true,
        canSpin: false,
        activeSegmentsCount: activeSegments.length,
        freeSpinsUsedToday,
        freeSpinsRemainingToday,
        bonusFreeSpinsEarnedToday,
        maxBonusSpinsPerDay: CLUB_WHEEL_MAX_DAILY_EXTRA_SPINS,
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
        bonusFreeSpinsEarnedToday,
        maxBonusSpinsPerDay: CLUB_WHEEL_MAX_DAILY_EXTRA_SPINS,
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
          bonusFreeSpinsEarnedToday,
          maxBonusSpinsPerDay: CLUB_WHEEL_MAX_DAILY_EXTRA_SPINS,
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
        bonusFreeSpinsEarnedToday,
        maxBonusSpinsPerDay: CLUB_WHEEL_MAX_DAILY_EXTRA_SPINS,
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
      bonusFreeSpinsEarnedToday,
      maxBonusSpinsPerDay: CLUB_WHEEL_MAX_DAILY_EXTRA_SPINS,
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
    persistWheelConfig?: (nextConfig: ClubWheelConfig) => Promise<void>,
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
        grantedExtraSpin: false,
        newBalance: statusBefore.userBalance,
        status: statusBefore,
        reasonCode: statusBefore.reasonCode ?? 'DAILY_LIMIT_REACHED',
      };
    }

    const activeSegments = config.segments.filter((s) => s.isActive && s.weight > 0);
    const eligibleSegments = activeSegments.filter((s) => !isWheelSegmentExhausted(s));
    if (activeSegments.length < 2 || eligibleSegments.length < 1) {
      return {
        ok: false,
        spun: false,
        segmentIndex: -1,
        coinsSpent: 0,
        coinsWon: 0,
        grantedExtraSpin: false,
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
          grantedExtraSpin: false,
          newBalance: refreshed.userBalance,
          status: refreshed,
          reasonCode: 'INSUFFICIENT_BALANCE',
        };
      }
      currentBalance = debit.balance;
    }

    // 2. Server-authoritative weighted random segment pick (excluding exhausted unique_pool segments)
    const totalWeight = eligibleSegments.reduce((sum, seg) => sum + seg.weight, 0);
    const rawUnit = randomFn ? randomFn() : getSecureUnitRandom();
    const clampedUnit = Math.min(0.999999999, Math.max(0, Number.isFinite(rawUnit) ? rawUnit : 0));
    let cursor = clampedUnit * totalWeight;
    let pickedEligibleIdx = eligibleSegments.length - 1;
    for (let i = 0; i < eligibleSegments.length; i += 1) {
      cursor -= eligibleSegments[i].weight;
      if (cursor < 0) {
        pickedEligibleIdx = i;
        break;
      }
    }
    const winningSegment = eligibleSegments[pickedEligibleIdx];
    const visualIndex = Math.max(
      0,
      activeSegments.findIndex((s) => s.id === winningSegment.id),
    );

    // 3. Apply prize immediately inside adapter
    const nowIso = effectiveNow.toISOString();
    const todayDateKey = getLocalCalendarDateKey(effectiveNow);
    const safeDisplayName =
      sanitizeClubText(userDisplayName, 100) || `#${userId}`;

    let effectiveConfig: ClubWheelConfig = config;
    let coinsWon = 0;
    let grantedExtraSpin = false;
    let extraSpinCapReached = false;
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
      const deliveryType = normalizeStoreDeliveryType(winningSegment.deliveryType);
      let deliveredCode: string | undefined;
      let deliveredFileId: string | undefined;
      let deliveredFileName: string | undefined;
      let deliveredExternalUrl: string | undefined;

      if (deliveryType === 'instant_code') {
        if (winningSegment.codeMode === 'unique_pool') {
          const currentPool = parseClubUniqueCodesList(winningSegment.uniqueCodes);
          const [poppedCode, ...remainingCodes] = currentPool;
          deliveredCode = poppedCode;
          effectiveConfig = {
            ...config,
            segments: config.segments.map((seg) =>
              seg.id === winningSegment.id
                ? { ...seg, uniqueCodes: remainingCodes }
                : seg,
            ),
          };
          if (persistWheelConfig) {
            await persistWheelConfig(effectiveConfig);
          }
        } else {
          deliveredCode = winningSegment.sharedCode?.trim() || undefined;
        }
      } else if (deliveryType === 'instant_file') {
        deliveredFileId = winningSegment.digitalFileId?.trim() || undefined;
        deliveredFileName = winningSegment.digitalFileName?.trim() || undefined;
        deliveredExternalUrl = winningSegment.digitalExternalUrl?.trim() || undefined;
      }

      const isInstantDelivery =
        deliveryType === 'instant_code' || deliveryType === 'instant_file';
      const orderStatus: ClubOrderStatus = isInstantDelivery
        ? 'delivered'
        : 'awaiting_address';

      const orderPayload: ClubOrderStoredPayload = {
        userDisplayName: safeDisplayName,
        source: 'wheel',
        itemId: winningSegment.id,
        itemTitle: prizeTitle,
        coinCost: 0,
        deliveryType,
        ...(deliveredCode ? { deliveredCode } : {}),
        ...(deliveredFileId ? { deliveredFileId } : {}),
        ...(deliveredFileName ? { deliveredFileName } : {}),
        ...(deliveredExternalUrl ? { deliveredExternalUrl } : {}),
        ...(isInstantDelivery ? { deliveredAt: nowIso } : {}),
        orderStatus,
        refunded: false,
        stockRestored: false,
      };
      const createdRaw = await this.requestRepo.createContentRequest({
        userId,
        title: prizeTitle,
        description: `wheel_prize:${winningSegment.id}:${spinToken}`,
        link: null,
        status: isInstantDelivery
          ? ContentRequestStatus.Done
          : ContentRequestStatus.Submitted,
        adminNote: null,
        linkedContentId: null,
        createdAt: nowIso,
        updatedAt: nowIso,
        recordType: 'club_order',
        payloadJson: JSON.stringify(orderPayload),
      });
      createdOrder = toClubOrder(createdRaw) ?? undefined;
    } else if (winningSegment.rewardType === 'extra_spin') {
      if (statusBefore.bonusFreeSpinsEarnedToday < CLUB_WHEEL_MAX_DAILY_EXTRA_SPINS) {
        grantedExtraSpin = true;
      } else {
        extraSpinCapReached = true;
      }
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
      grantedExtraSpin,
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
      effectiveConfig,
      effectiveNow,
    );

    return {
      ok: true,
      spun: true,
      segmentIndex: visualIndex,
      segment: winningSegment,
      spinMode,
      coinsSpent,
      coinsWon,
      grantedExtraSpin,
      extraSpinCapReached,
      newBalance: currentBalance,
      ...(createdOrder ? { orderId: createdOrder.id, order: createdOrder } : {}),
      status: updatedStatus,
    };
  }

  // =========================================================================
  // Part 4-C: Multi-Winner Lotteries & Dual SMS Campaigns
  // =========================================================================

  public async listLotteryTickets(lotteryId?: string): Promise<ClubLotteryTicket[]> {
    const all = await this.requestRepo.getAllContentRequests();
    const tickets: ClubLotteryTicket[] = [];
    for (const raw of all) {
      const parsed = toClubLotteryTicket(raw);
      if (!parsed) continue;
      if (lotteryId && parsed.lotteryId !== lotteryId) continue;
      tickets.push(parsed);
    }
    return tickets.sort((a, b) => {
      const cmp = b.createdAt.localeCompare(a.createdAt);
      return cmp !== 0 ? cmp : b.id - a.id;
    });
  }

  public async listUserLotteryTickets(userId: number): Promise<ClubLotteryTicket[]> {
    const byUser = await this.requestRepo.getContentRequestsByUserId(userId);
    const tickets: ClubLotteryTicket[] = [];
    for (const raw of byUser) {
      const parsed = toClubLotteryTicket(raw);
      if (parsed) {
        tickets.push(parsed);
      }
    }
    return tickets.sort((a, b) => {
      const cmp = b.createdAt.localeCompare(a.createdAt);
      return cmp !== 0 ? cmp : b.id - a.id;
    });
  }

  public async enterLottery(
    payload: {
      userId: number;
      userDisplayName: string;
      lotteryId: string;
      ticketCount: number;
    },
    lotteries: readonly ClubLottery[],
    now?: Date,
  ): Promise<ClubLotteryEntryOutcome> {
    const effectiveNow = now ?? this.clock.now();
    const balanceBefore = await this.getUserBalance(payload.userId);
    const lotteryId = (payload.lotteryId ?? '').trim();
    const ticketCount =
      typeof payload.ticketCount === 'number' && Number.isInteger(payload.ticketCount)
        ? payload.ticketCount
        : 0;

    if (!lotteryId || ticketCount < 1 || ticketCount > 10_000) {
      return {
        ok: false,
        entered: false,
        totalUserTicketsInLottery: 0,
        newBalance: balanceBefore,
        reasonCode: 'INVALID_INPUT',
      };
    }

    const lottery = lotteries.find((l) => l.id === lotteryId);
    if (!lottery) {
      return {
        ok: false,
        entered: false,
        totalUserTicketsInLottery: 0,
        newBalance: balanceBefore,
        reasonCode: 'LOTTERY_NOT_FOUND',
      };
    }

    const existingUserTickets = (await this.listUserLotteryTickets(payload.userId))
      .filter((t) => t.lotteryId === lottery.id && !t.refunded)
      .reduce((sum, t) => sum + t.ticketCount, 0);

    if (lottery.status !== 'open') {
      return {
        ok: false,
        entered: false,
        totalUserTicketsInLottery: existingUserTickets,
        newBalance: balanceBefore,
        reasonCode: 'LOTTERY_NOT_OPEN',
      };
    }

    if (
      lottery.maxTicketsPerUser !== null &&
      existingUserTickets + ticketCount > lottery.maxTicketsPerUser
    ) {
      return {
        ok: false,
        entered: false,
        totalUserTicketsInLottery: existingUserTickets,
        newBalance: balanceBefore,
        reasonCode: 'MAX_TICKETS_EXCEEDED',
      };
    }

    const totalCoinCost = lottery.ticketCoinCost * ticketCount;
    if (balanceBefore < totalCoinCost) {
      return {
        ok: false,
        entered: false,
        totalUserTicketsInLottery: existingUserTickets,
        newBalance: balanceBefore,
        reasonCode: 'INSUFFICIENT_BALANCE',
      };
    }

    const ticketToken = generateClubRecordId('ltkt');
    const safeDisplayName =
      sanitizeClubText(payload.userDisplayName, 100) || `#${payload.userId}`;

    const debit = await this.appendSignedLedgerEntryAsync({
      userId: payload.userId,
      userDisplayName: safeDisplayName,
      activityType: 'lottery_ticket_purchase',
      delta: -totalCoinCost,
      title: `ثبت ${ticketCount} شانس در قرعه‌کشی «${lottery.title}»`,
      dedupKey: `lottery_ticket:${lottery.id}:${payload.userId}:${ticketToken}`,
      now: effectiveNow,
      metadata: {
        lotteryId: lottery.id,
        ticketCount,
      },
    });

    if (!debit.created) {
      return {
        ok: false,
        entered: false,
        totalUserTicketsInLottery: existingUserTickets,
        newBalance: debit.balance,
        reasonCode: 'INSUFFICIENT_BALANCE',
      };
    }

    const nowIso = effectiveNow.toISOString();
    const storedPayload: ClubLotteryTicketStoredPayload = {
      lotteryId: lottery.id,
      userDisplayName: safeDisplayName,
      ticketCount,
      totalCoinCost,
      refunded: false,
    };

    const createdRaw = await this.requestRepo.createContentRequest({
      userId: payload.userId,
      title: lottery.title,
      description: `lottery_ticket:${lottery.id}:${ticketToken}`,
      link: null,
      status: ContentRequestStatus.Done,
      adminNote: null,
      linkedContentId: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      recordType: 'club_lottery_ticket',
      payloadJson: JSON.stringify(storedPayload),
    });

    const ticket = toClubLotteryTicket(createdRaw) ?? undefined;
    return {
      ok: true,
      entered: true,
      ticket,
      totalUserTicketsInLottery: existingUserTickets + ticketCount,
      newBalance: debit.balance,
    };
  }

  public async executeLotteryDraw(
    lotteryId: string,
    lotteries: readonly ClubLottery[],
    persistLotteries: (nextLotteries: ClubLottery[]) => Promise<void>,
    now?: Date,
    randomFn?: () => number,
  ): Promise<ClubLotteryDrawOutcome> {
    const effectiveNow = now ?? this.clock.now();
    const target = lotteries.find((l) => l.id === lotteryId);
    if (!target) {
      return {
        ok: false,
        winners: [],
        createdOrders: [],
        reasonCode: 'LOTTERY_NOT_FOUND',
      };
    }
    if (target.status === 'drawn') {
      return {
        ok: false,
        lottery: target,
        winners: target.winners,
        createdOrders: [],
        reasonCode: 'ALREADY_DRAWN',
      };
    }
    if (target.status === 'cancelled') {
      return {
        ok: false,
        lottery: target,
        winners: [],
        createdOrders: [],
        reasonCode: 'LOTTERY_CANCELLED',
      };
    }
    if (target.status !== 'open' && target.status !== 'closed') {
      return {
        ok: false,
        lottery: target,
        winners: [],
        createdOrders: [],
        reasonCode: 'LOTTERY_NOT_DRAWABLE',
      };
    }

    const lotteryTickets = (await this.listLotteryTickets(target.id)).filter(
      (t) => !t.refunded,
    );
    const participants = aggregateLotteryParticipants(lotteryTickets);
    if (participants.length === 0) {
      return {
        ok: false,
        lottery: target,
        winners: [],
        createdOrders: [],
        reasonCode: 'NO_PARTICIPANTS',
      };
    }

    const totalTicketsAtDraw = participants.reduce((sum, p) => sum + p.totalTickets, 0);
    const totalParticipantsAtDraw = participants.length;
    const nowIso = effectiveNow.toISOString();

    const deliveryType = normalizeStoreDeliveryType(target.deliveryType);
    const isUniqueCodePool =
      deliveryType === 'instant_code' && target.codeMode === 'unique_pool';
    const currentPool = isUniqueCodePool
      ? parseClubUniqueCodesList(target.uniqueCodes)
      : [];

    // Weighted Sampling Without Replacement: higher ticket count -> higher win probability,
    // and each unique user can win AT MOST ONCE in a lottery.
    const pool = participants.map((p) => ({ ...p }));
    const targetWinnerCount = Math.min(Math.max(1, target.winnerCount), pool.length);

    if (isUniqueCodePool && currentPool.length < targetWinnerCount) {
      return {
        ok: false,
        lottery: target,
        winners: [],
        createdOrders: [],
        reasonCode: 'INSUFFICIENT_UNIQUE_CODES',
      };
    }

    const winners: ClubLotteryWinner[] = [];

    for (let rank = 1; rank <= targetWinnerCount; rank += 1) {
      const remainingWeight = pool.reduce((sum, p) => sum + p.totalTickets, 0);
      const rawUnit = randomFn ? randomFn() : getSecureUnitRandom();
      const clampedUnit = Math.min(
        0.999999999,
        Math.max(0, Number.isFinite(rawUnit) ? rawUnit : 0),
      );
      let cursor = clampedUnit * remainingWeight;
      let pickedIdx = pool.length - 1;
      for (let idx = 0; idx < pool.length; idx += 1) {
        cursor -= pool[idx].totalTickets;
        if (cursor < 0) {
          pickedIdx = idx;
          break;
        }
      }
      const picked = pool[pickedIdx];
      winners.push({
        rank,
        userId: picked.userId,
        userDisplayName: picked.userDisplayName,
        ticketsHeld: picked.totalTickets,
        drawnAt: nowIso,
      });
      pool.splice(pickedIdx, 1);
    }

    const allocatedCodes = isUniqueCodePool ? currentPool.slice(0, winners.length) : [];
    const remainingUniqueCodes = isUniqueCodePool
      ? currentPool.slice(winners.length)
      : target.uniqueCodes;

    const updatedLottery: ClubLottery = {
      ...target,
      ...(isUniqueCodePool ? { uniqueCodes: remainingUniqueCodes } : {}),
      status: 'drawn',
      winners,
      drawnAt: nowIso,
      totalTicketsAtDraw,
      totalParticipantsAtDraw,
      updatedAt: nowIso,
    };

    const nextLotteries = lotteries.map((l) =>
      l.id === target.id ? updatedLottery : l,
    );
    await persistLotteries(nextLotteries);

    // Automatically register each winner's prize in ClubOrder (idempotent dedupKey)
    const existingAllReqs = await this.requestRepo.getAllContentRequests();
    const createdOrders: ClubOrder[] = [];
    const orderTitle = `${target.title} — ${target.prizeTitle}`;
    const isInstantDelivery =
      deliveryType === 'instant_code' || deliveryType === 'instant_file';

    for (let i = 0; i < winners.length; i += 1) {
      const winner = winners[i];
      const winDedup = `lottery_win_order:${target.id}:${winner.userId}`;
      const alreadyExists = existingAllReqs.some(
        (r) => r.recordType === 'club_order' && r.description === winDedup,
      );
      if (alreadyExists) {
        continue;
      }

      const deliveredCode =
        deliveryType === 'instant_code'
          ? isUniqueCodePool
            ? allocatedCodes[i]
            : target.sharedCode?.trim() || undefined
          : undefined;
      const deliveredFileId =
        deliveryType === 'instant_file'
          ? target.digitalFileId?.trim() || undefined
          : undefined;
      const deliveredFileName =
        deliveryType === 'instant_file'
          ? target.digitalFileName?.trim() || undefined
          : undefined;
      const deliveredExternalUrl =
        deliveryType === 'instant_file'
          ? target.digitalExternalUrl?.trim() || undefined
          : undefined;

      const orderStatus: ClubOrderStatus = isInstantDelivery
        ? 'delivered'
        : 'awaiting_address';

      const orderPayload: ClubOrderStoredPayload = {
        userDisplayName: winner.userDisplayName,
        source: 'lottery',
        itemId: target.id,
        itemTitle: orderTitle,
        coinCost: 0,
        deliveryType,
        ...(deliveredCode ? { deliveredCode } : {}),
        ...(deliveredFileId ? { deliveredFileId } : {}),
        ...(deliveredFileName ? { deliveredFileName } : {}),
        ...(deliveredExternalUrl ? { deliveredExternalUrl } : {}),
        ...(isInstantDelivery ? { deliveredAt: nowIso } : {}),
        orderStatus,
        refunded: false,
        stockRestored: false,
      };
      const createdRaw = await this.requestRepo.createContentRequest({
        userId: winner.userId,
        title: orderTitle,
        description: winDedup,
        link: null,
        status: isInstantDelivery
          ? ContentRequestStatus.Done
          : ContentRequestStatus.Submitted,
        adminNote: null,
        linkedContentId: null,
        createdAt: nowIso,
        updatedAt: nowIso,
        recordType: 'club_order',
        payloadJson: JSON.stringify(orderPayload),
      });
      const parsedOrder = toClubOrder(createdRaw);
      if (parsedOrder) {
        createdOrders.push(parsedOrder);
      }
    }

    return {
      ok: true,
      lottery: updatedLottery,
      winners,
      createdOrders,
    };
  }

  public async cancelLottery(
    lotteryId: string,
    refundTickets: boolean,
    lotteries: readonly ClubLottery[],
    persistLotteries: (nextLotteries: ClubLottery[]) => Promise<void>,
    now?: Date,
  ): Promise<ClubLotteryCancelOutcome> {
    const effectiveNow = now ?? this.clock.now();
    const target = lotteries.find((l) => l.id === lotteryId);
    if (!target) {
      return {
        ok: false,
        refundedTicketsCount: 0,
        refundedCoinsTotal: 0,
        reasonCode: 'LOTTERY_NOT_FOUND',
      };
    }
    if (target.status === 'drawn') {
      return {
        ok: false,
        lottery: target,
        refundedTicketsCount: 0,
        refundedCoinsTotal: 0,
        reasonCode: 'CANNOT_CANCEL_DRAWN',
      };
    }
    if (target.status === 'cancelled') {
      return {
        ok: false,
        lottery: target,
        refundedTicketsCount: 0,
        refundedCoinsTotal: 0,
        reasonCode: 'ALREADY_CANCELLED',
      };
    }

    const nowIso = effectiveNow.toISOString();
    let refundedTicketsCount = 0;
    let refundedCoinsTotal = 0;

    if (refundTickets) {
      const allReqs = await this.requestRepo.getAllContentRequests();
      for (const raw of allReqs) {
        const ticket = toClubLotteryTicket(raw);
        if (!ticket || ticket.lotteryId !== target.id || ticket.refunded) {
          continue;
        }
        if (ticket.totalCoinCost > 0) {
          const credit = await this.appendSignedLedgerEntryAsync({
            userId: ticket.userId,
            userDisplayName: ticket.userDisplayName,
            activityType: 'lottery_ticket_refund',
            delta: ticket.totalCoinCost,
            title: `بازگشت سکه لغو قرعه‌کشی «${target.title}»`,
            dedupKey: `lottery_refund:${ticket.id}`,
            now: effectiveNow,
            metadata: {
              lotteryId: target.id,
              ticketId: ticket.id,
            },
          });
          if (credit.created) {
            refundedCoinsTotal += ticket.totalCoinCost;
          }
        }
        refundedTicketsCount += ticket.ticketCount;
        const nextPayload: ClubLotteryTicketStoredPayload = {
          lotteryId: ticket.lotteryId,
          userDisplayName: ticket.userDisplayName,
          ticketCount: ticket.ticketCount,
          totalCoinCost: ticket.totalCoinCost,
          refunded: true,
        };
        await this.requestRepo.updateContentRequest({
          ...raw,
          status: ContentRequestStatus.Rejected,
          updatedAt: nowIso,
          payloadJson: JSON.stringify(nextPayload),
        });
      }
    }

    const updatedLottery: ClubLottery = {
      ...target,
      status: 'cancelled',
      updatedAt: nowIso,
    };
    const nextLotteries = lotteries.map((l) =>
      l.id === target.id ? updatedLottery : l,
    );
    await persistLotteries(nextLotteries);

    return {
      ok: true,
      lottery: updatedLottery,
      refundedTicketsCount,
      refundedCoinsTotal,
    };
  }

  public async listSmsCampaigns(): Promise<ClubSmsCampaign[]> {
    const all = await this.requestRepo.getAllContentRequests();
    const list: ClubSmsCampaign[] = [];
    for (const raw of all) {
      const parsed = toClubSmsCampaign(raw);
      if (parsed) {
        list.push(parsed);
      }
    }
    return list.sort((a, b) => {
      const cmp = b.createdAt.localeCompare(a.createdAt);
      return cmp !== 0 ? cmp : b.id - a.id;
    });
  }

  public async createSmsCampaignRecord(
    input: CreateClubSmsCampaignRecordInput,
    now?: Date,
  ): Promise<ClubSmsCampaign> {
    const effectiveNow = now ?? this.clock.now();
    const nowIso = effectiveNow.toISOString();
    const storedPayload: ClubSmsCampaignStoredPayload = {
      lotteryId: input.lotteryId,
      lotteryTitle: input.lotteryTitle,
      campaignType: input.campaignType,
      audienceLabel: input.audienceLabel,
      messageText: input.messageText,
      dispatchMode: input.dispatchMode,
      ...(input.scheduledAt ? { scheduledAt: input.scheduledAt } : {}),
      campaignStatus: input.status,
      totalAudienceCount: input.totalAudienceCount,
      validPhoneCount: input.validPhoneCount,
      missingPhoneCount: input.missingPhoneCount,
      sampleMaskedRecipients: input.sampleMaskedRecipients.slice(0, 12),
      adapterMode: input.adapterMode,
      createdByAdmin: input.createdByAdmin,
      ...(input.executedAt ? { executedAt: input.executedAt } : {}),
    };

    const createdRaw = await this.requestRepo.createContentRequest({
      userId: input.actorAdminId,
      title: input.lotteryTitle,
      description: `sms_campaign:${input.campaignType}:${input.lotteryId}`,
      link: null,
      status:
        input.status === 'sent_preview'
          ? ContentRequestStatus.Done
          : input.status === 'cancelled'
            ? ContentRequestStatus.Rejected
            : ContentRequestStatus.Submitted,
      adminNote: null,
      linkedContentId: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      recordType: 'club_sms_campaign',
      payloadJson: JSON.stringify(storedPayload),
    });

    return toClubSmsCampaign(createdRaw)!;
  }

  public async updateSmsCampaignRecord(
    campaignId: number,
    patch: { messageText: string; scheduledAt: string },
    now?: Date,
  ): Promise<ClubSmsCampaign | null> {
    const effectiveNow = now ?? this.clock.now();
    const raw = await this.requestRepo.getContentRequestById(campaignId);
    if (!raw || raw.recordType !== 'club_sms_campaign') {
      return null;
    }
    const existing = toClubSmsCampaign(raw);
    if (!existing || existing.status !== 'scheduled_for_server') {
      return null;
    }
    const nextPayload: ClubSmsCampaignStoredPayload = {
      lotteryId: existing.lotteryId,
      lotteryTitle: existing.lotteryTitle,
      campaignType: existing.campaignType,
      audienceLabel: existing.audienceLabel,
      messageText: patch.messageText,
      dispatchMode: existing.dispatchMode,
      scheduledAt: patch.scheduledAt,
      campaignStatus: existing.status,
      totalAudienceCount: existing.totalAudienceCount,
      validPhoneCount: existing.validPhoneCount,
      missingPhoneCount: existing.missingPhoneCount,
      sampleMaskedRecipients: existing.sampleMaskedRecipients,
      adapterMode: existing.adapterMode,
      createdByAdmin: existing.createdByAdmin,
      ...(existing.executedAt ? { executedAt: existing.executedAt } : {}),
    };
    const updatedRaw: ContentRequestItem = {
      ...raw,
      updatedAt: effectiveNow.toISOString(),
      payloadJson: JSON.stringify(nextPayload),
    };
    await this.requestRepo.updateContentRequest(updatedRaw);
    return toClubSmsCampaign(updatedRaw);
  }

  public async cancelSmsCampaignRecord(
    campaignId: number,
    now?: Date,
  ): Promise<ClubSmsCampaign | null> {
    const effectiveNow = now ?? this.clock.now();
    const raw = await this.requestRepo.getContentRequestById(campaignId);
    if (!raw || raw.recordType !== 'club_sms_campaign') {
      return null;
    }
    const existing = toClubSmsCampaign(raw);
    if (!existing || existing.status !== 'scheduled_for_server') {
      return null;
    }
    const nextPayload: ClubSmsCampaignStoredPayload = {
      lotteryId: existing.lotteryId,
      lotteryTitle: existing.lotteryTitle,
      campaignType: existing.campaignType,
      audienceLabel: existing.audienceLabel,
      messageText: existing.messageText,
      dispatchMode: existing.dispatchMode,
      ...(existing.scheduledAt ? { scheduledAt: existing.scheduledAt } : {}),
      campaignStatus: 'cancelled',
      totalAudienceCount: existing.totalAudienceCount,
      validPhoneCount: existing.validPhoneCount,
      missingPhoneCount: existing.missingPhoneCount,
      sampleMaskedRecipients: existing.sampleMaskedRecipients,
      adapterMode: existing.adapterMode,
      createdByAdmin: existing.createdByAdmin,
      ...(existing.executedAt ? { executedAt: existing.executedAt } : {}),
    };
    const updatedRaw: ContentRequestItem = {
      ...raw,
      status: ContentRequestStatus.Rejected,
      updatedAt: effectiveNow.toISOString(),
      payloadJson: JSON.stringify(nextPayload),
    };
    await this.requestRepo.updateContentRequest(updatedRaw);
    return toClubSmsCampaign(updatedRaw);
  }
}
