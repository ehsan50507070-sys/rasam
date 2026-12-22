import type { IAdminRepository } from '../abstractions/adminRepository';
import type { IFileStorage } from '../abstractions/fileStorage';
import type { IClock } from '../abstractions/IClock';
import type { ILogger } from '../abstractions/ILogger';
import type { AppUser } from '../domain/auth';
import type { ContentFormat } from '../domain/content';
import {
  EXTENSION_CLUB_RULES_CONFIG_KEY,
  EXTENSION_CLUB_STORE_ENABLED_KEY,
  EXTENSION_CLUB_STORE_ITEMS_KEY,
  EXTENSION_CLUB_WHEEL_CONFIG_KEY,
  ExtensionSettingsService,
  parseExtensionBooleanSetting,
} from './extensionSettingsService';
import {
  parseClubRulesConfigJson,
  parseClubStoreItemsJson,
  parseClubWheelConfigJson,
  sanitizeClubText,
  validateClubRulesInput,
  validateClubStoreItemInput,
  validateClubWheelConfigInput,
  type ClubActivityType,
  type ClubAdapterMode,
  type ClubBackendAdapter,
  type ClubDailyQuotaSummary,
  type ClubDailyStreakState,
  type ClubLedgerEntry,
  type ClubOrder,
  type ClubOrderSource,
  type ClubOrderStatus,
  type ClubRulesConfig,
  type ClubStoreItem,
  type ClubStoreItemInput,
  type ClubStorePurchaseOutcome,
  type ClubUpdateOrderStatusPayload,
  type ClubWheelConfig,
  type ClubWheelSpinOutcome,
  type ClubWheelUserStatus,
} from './clubBackendAdapter';
import { validateClubDigitalFileBytes } from './clubStoreImageService';
import { PermissionPolicyService } from './permissionPolicyService';

export interface ClubServiceDependencies {
  adapter: ClubBackendAdapter;
  adminRepository: IAdminRepository;
  extensionSettingsService: ExtensionSettingsService;
  permissionPolicyService: PermissionPolicyService;
  fileStorage?: IFileStorage;
  clock: IClock;
  logger: ILogger;
}

export interface ClubUploadedDigitalFileInfo {
  fileId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface ClubOrderDigitalFileDownload {
  bytes: Uint8Array;
  fileName: string;
  mimeType: string;
}

export interface ClubServiceResult<T = undefined> {
  ok: boolean;
  statusCode: 200 | 201 | 400 | 401 | 403 | 404;
  data?: T;
  errorCode?: string;
  messageKey?: string;
}

export interface ClubUserDashboardData {
  adapterMode: ClubAdapterMode;
  clubEnabled: boolean;
  balance: number;
  streakState: ClubDailyStreakState;
  quotaToday: ClubDailyQuotaSummary;
  rules: ClubRulesConfig;
  ledger: ClubLedgerEntry[];
  storeEnabled: boolean;
  storeItems: ClubStoreItem[];
  wheelConfig: ClubWheelConfig;
  wheelStatus: ClubWheelUserStatus;
  orders: ClubOrder[];
}

export interface ClubAdminOrdersFilter {
  source?: ClubOrderSource | 'all';
  status?: ClubOrderStatus | 'all';
  query?: string;
}

export interface ClaimContentRewardInput {
  contentId: number | string;
  contentTitle: string;
  format: ContentFormat;
  /** Real cumulative watched percentage (0..100) for Video/Film/Audio */
  watchedPercent?: number;
  /** Active visible dwell seconds for non-media formats or external media without duration */
  activeSeconds?: number;
  /** True when Video/Film/Audio is hosted externally/embed with unknown duration */
  isExternalMediaWithoutDuration?: boolean;
}

export interface ClaimGameRewardInput {
  gameId: number;
  gameTitle: string;
  sessionId: string;
  elapsedSeconds: number;
}

export interface GrantContentSubmissionRewardInput {
  submissionId: number;
  targetUserId: number;
  targetUserDisplayName: string;
  submissionTitle: string;
}

export interface GrantCulturalVowRewardInput {
  vowId: number;
  vowKind: 'participation' | 'donation';
  targetUserId: number;
  targetUserDisplayName: string;
  vowTitle: string;
}

export interface ClubCoinRewardResponse {
  granted: boolean;
  coinsGranted: number;
  balance: number;
  entry?: ClubLedgerEntry;
  reasonCode?: string;
}

export interface ClubAdminLedgerFilter {
  activityType?: ClubActivityType | 'all';
  query?: string;
}

export function isClubMediaFormat(format: ContentFormat): boolean {
  return format === 'Video' || format === 'Film' || format === 'Audio';
}

export class ClubService {
  private readonly adapter: ClubBackendAdapter;
  private readonly adminRepository: IAdminRepository;
  private readonly extensionSettingsService: ExtensionSettingsService;
  private readonly permissionPolicyService: PermissionPolicyService;
  private readonly fileStorage?: IFileStorage;
  private readonly clock: IClock;
  private readonly logger: ILogger;

  constructor(deps: ClubServiceDependencies) {
    this.adapter = deps.adapter;
    this.adminRepository = deps.adminRepository;
    this.extensionSettingsService = deps.extensionSettingsService;
    this.permissionPolicyService = deps.permissionPolicyService;
    this.fileStorage = deps.fileStorage;
    this.clock = deps.clock;
    this.logger = deps.logger;
  }

  public getAdapterMode(): ClubAdapterMode {
    return this.adapter.mode;
  }

  private isAuthenticatedActiveUser(actor: AppUser | null): actor is AppUser {
    return Boolean(actor && actor.isActive && actor.id > 0);
  }

  private async authorizeClubAdminAsync(actor: AppUser | null) {
    return this.permissionPolicyService.authorizeAnyPermission(
      actor,
      ['settings.manage', 'requests.manage'],
      '#/admin/club',
    );
  }

  public async isClubModuleEnabledAsync(): Promise<boolean> {
    const flags = await this.extensionSettingsService.getPublicExtensionFlagsAsync();
    return flags.clubModuleEnabled;
  }

  public async getRulesConfigAsync(): Promise<ClubRulesConfig> {
    const setting = await this.adminRepository.getSiteSettingByKey(
      EXTENSION_CLUB_RULES_CONFIG_KEY,
    );
    return parseClubRulesConfigJson(setting?.value);
  }

  public async saveRulesConfigAsync(
    actor: AppUser | null,
    input: ClubRulesConfig,
  ): Promise<ClubServiceResult<ClubRulesConfig>> {
    const auth = await this.authorizeClubAdminAsync(actor);
    if (!auth.allowed || !actor) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey:
          auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    const validation = validateClubRulesInput(input);
    if (!validation.valid) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: validation.errorCode,
        messageKey: 'admin.club.error.invalidRules',
      };
    }

    await this.adminRepository.upsertSiteSettings([
      {
        key: EXTENSION_CLUB_RULES_CONFIG_KEY,
        value: JSON.stringify(validation.normalized),
      },
    ]);

    this.logger.info('ADMIN_CLUB_RULES_UPDATED', {
      actorId: actor.id,
      minMediaWatchPercent: validation.normalized.minMediaWatchPercent,
      minNonMediaViewSeconds: validation.normalized.minNonMediaViewSeconds,
      dailyTotalCoinCap: validation.normalized.dailyTotalCoinCap,
    });

    return { ok: true, statusCode: 200, data: validation.normalized };
  }

  // =========================================================================
  // Public / Member Club Dashboard & 7-Day Daily Streak
  // =========================================================================

  public async getUserDashboardAsync(
    actor: AppUser | null,
    now?: Date,
  ): Promise<ClubServiceResult<ClubUserDashboardData>> {
    const clubEnabled = await this.isClubModuleEnabledAsync();
    if (!clubEnabled) {
      return {
        ok: false,
        statusCode: 403,
        errorCode: 'CLUB_DISABLED',
        messageKey: 'club.disabled.body',
      };
    }
    if (!this.isAuthenticatedActiveUser(actor)) {
      return {
        ok: false,
        statusCode: 401,
        errorCode: 'AUTH_REQUIRED',
        messageKey: 'club.guest.title',
      };
    }

    const effectiveNow = now ?? this.clock.now();
    const [rules, storeEnabled, allStoreItems, wheelConfig] = await Promise.all([
      this.getRulesConfigAsync(),
      this.getStoreEnabledAsync(),
      this.listStoreItemsAsync(),
      this.getWheelConfigAsync(),
    ]);
    const [balance, streakState, quotaToday, ledger, orders, wheelStatus] =
      await Promise.all([
        this.adapter.getUserBalance(actor.id),
        this.adapter.getDailyStreakState(actor.id, rules, effectiveNow),
        this.adapter.getDailyQuotaSummary(actor.id, effectiveNow),
        this.adapter.listUserLedger(actor.id),
        this.adapter.listUserOrders(actor.id),
        this.adapter.getWheelUserStatus(actor.id, wheelConfig, effectiveNow),
      ]);

    const activeStoreItems = allStoreItems.filter((item) => item.isActive);

    return {
      ok: true,
      statusCode: 200,
      data: {
        adapterMode: this.adapter.mode,
        clubEnabled: true,
        balance,
        streakState,
        quotaToday,
        rules,
        ledger,
        storeEnabled,
        storeItems: activeStoreItems,
        wheelConfig,
        wheelStatus,
        orders,
      },
    };
  }

  public async claimDailyLoginRewardAsync(
    actor: AppUser | null,
    now?: Date,
  ): Promise<
    ClubServiceResult<{
      coinsGranted: number;
      dayIndex: number;
      balance: number;
      streakState: ClubDailyStreakState;
      entry?: ClubLedgerEntry;
    }>
  > {
    const clubEnabled = await this.isClubModuleEnabledAsync();
    if (!clubEnabled) {
      return {
        ok: false,
        statusCode: 403,
        errorCode: 'CLUB_DISABLED',
        messageKey: 'club.disabled.body',
      };
    }
    if (!this.isAuthenticatedActiveUser(actor)) {
      return {
        ok: false,
        statusCode: 401,
        errorCode: 'AUTH_REQUIRED',
        messageKey: 'club.guest.title',
      };
    }

    const effectiveNow = now ?? this.clock.now();
    const rules = await this.getRulesConfigAsync();
    const outcome = await this.adapter.claimDailyLoginReward(
      actor.id,
      actor.displayName,
      rules,
      effectiveNow,
    );

    if (!outcome.ok || !outcome.claimed) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: outcome.reasonCode ?? 'ALREADY_CLAIMED_TODAY',
        messageKey:
          outcome.reasonCode === 'DAILY_TOTAL_CAP_REACHED'
            ? 'club.error.dailyCapReached'
            : 'club.streak.alreadyClaimedToday',
        data: {
          coinsGranted: 0,
          dayIndex: outcome.dayIndex,
          balance: outcome.balance,
          streakState: outcome.streakState,
        },
      };
    }

    this.logger.info('CLUB_DAILY_STREAK_CLAIMED', {
      userId: actor.id,
      dayIndex: outcome.dayIndex,
      coins: outcome.coinsGranted,
    });

    return {
      ok: true,
      statusCode: 201,
      data: {
        coinsGranted: outcome.coinsGranted,
        dayIndex: outcome.dayIndex,
        balance: outcome.balance,
        streakState: outcome.streakState,
        entry: outcome.entry,
      },
    };
  }

  // =========================================================================
  // Earning Path 1: Content View / Study (All Formats — Anti-Cheat)
  // =========================================================================

  public async claimContentRewardAsync(
    actor: AppUser | null,
    input: ClaimContentRewardInput,
    now?: Date,
  ): Promise<ClubServiceResult<ClubCoinRewardResponse>> {
    const clubEnabled = await this.isClubModuleEnabledAsync();
    if (!clubEnabled) {
      return {
        ok: false,
        statusCode: 403,
        errorCode: 'CLUB_DISABLED',
        messageKey: 'club.disabled.body',
      };
    }
    if (!this.isAuthenticatedActiveUser(actor)) {
      return {
        ok: false,
        statusCode: 401,
        errorCode: 'AUTH_REQUIRED',
        messageKey: 'club.guest.title',
      };
    }

    const contentIdStr = String(input.contentId ?? '').trim();
    if (!contentIdStr) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_CONTENT_ID',
      };
    }

    const rules = await this.getRulesConfigAsync();
    if (rules.contentViewCoins <= 0) {
      const balance = await this.adapter.getUserBalance(actor.id);
      return {
        ok: true,
        statusCode: 200,
        data: { granted: false, coinsGranted: 0, balance, reasonCode: 'ZERO_REWARD' },
      };
    }

    // Verify anti-cheat engagement threshold
    const useMediaPercent =
      isClubMediaFormat(input.format) && !input.isExternalMediaWithoutDuration;
    if (useMediaPercent) {
      const pct = Number(input.watchedPercent ?? 0);
      if (!Number.isFinite(pct) || pct < rules.minMediaWatchPercent) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'THRESHOLD_NOT_MET',
        };
      }
    } else {
      const secs = Number(input.activeSeconds ?? 0);
      if (!Number.isFinite(secs) || secs < rules.minNonMediaViewSeconds) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'THRESHOLD_NOT_MET',
        };
      }
    }

    const safeTitle = sanitizeClubText(input.contentTitle, 140) || `#${contentIdStr}`;
    const outcome = await this.adapter.grantActivityCoins(
      {
        userId: actor.id,
        userDisplayName: actor.displayName,
        activityType: 'content_view',
        coins: rules.contentViewCoins,
        title: `مشاهده/مطالعه: ${safeTitle}`,
        dedupKey: `content_view:${actor.id}:${contentIdStr}`,
        subjectToDailyTotalCap: true,
        categoryDailyCap: rules.dailyContentCoinCap,
        metadata: {
          contentId: contentIdStr,
          format: input.format,
        },
      },
      rules,
      now ?? this.clock.now(),
    );

    if (outcome.granted) {
      this.logger.info('CLUB_CONTENT_COIN_GRANTED', {
        userId: actor.id,
        contentId: contentIdStr,
        coins: outcome.coinsGranted,
      });
    }

    return {
      ok: true,
      statusCode: outcome.granted ? 201 : 200,
      data: {
        granted: outcome.granted,
        coinsGranted: outcome.coinsGranted,
        balance: outcome.balance,
        entry: outcome.entry,
        reasonCode: outcome.reasonCode,
      },
    };
  }

  // =========================================================================
  // Earning Path 2: Educational Game Completion (Score/Leaderboard Decoupled)
  // =========================================================================

  public async claimGameCompleteRewardAsync(
    actor: AppUser | null,
    input: ClaimGameRewardInput,
    now?: Date,
  ): Promise<ClubServiceResult<ClubCoinRewardResponse>> {
    const clubEnabled = await this.isClubModuleEnabledAsync();
    if (!clubEnabled) {
      return {
        ok: false,
        statusCode: 403,
        errorCode: 'CLUB_DISABLED',
        messageKey: 'club.disabled.body',
      };
    }
    if (!this.isAuthenticatedActiveUser(actor)) {
      return {
        ok: false,
        statusCode: 401,
        errorCode: 'AUTH_REQUIRED',
        messageKey: 'club.guest.title',
      };
    }

    const rules = await this.getRulesConfigAsync();
    if (rules.gameCompleteCoins <= 0) {
      const balance = await this.adapter.getUserBalance(actor.id);
      return {
        ok: true,
        statusCode: 200,
        data: { granted: false, coinsGranted: 0, balance, reasonCode: 'ZERO_REWARD' },
      };
    }

    const sessionId = sanitizeClubText(input.sessionId, 80);
    if (!sessionId || !Number.isFinite(input.gameId) || input.gameId <= 0) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_GAME_SESSION',
      };
    }

    if (
      !Number.isFinite(input.elapsedSeconds) ||
      input.elapsedSeconds < rules.minGameDurationSeconds
    ) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'MIN_GAME_DURATION_NOT_MET',
      };
    }

    const safeTitle = sanitizeClubText(input.gameTitle, 140) || `#${input.gameId}`;
    const outcome = await this.adapter.grantActivityCoins(
      {
        userId: actor.id,
        userDisplayName: actor.displayName,
        activityType: 'game_complete',
        coins: rules.gameCompleteCoins,
        title: `اتمام بازی: ${safeTitle}`,
        dedupKey: `game_complete:${actor.id}:${input.gameId}:${sessionId}`,
        subjectToDailyTotalCap: true,
        categoryDailyCap: rules.dailyGameCoinCap,
        metadata: {
          gameId: input.gameId,
          elapsedSeconds: Math.floor(input.elapsedSeconds),
        },
      },
      rules,
      now ?? this.clock.now(),
    );

    if (outcome.granted) {
      this.logger.info('CLUB_GAME_COIN_GRANTED', {
        userId: actor.id,
        gameId: input.gameId,
        coins: outcome.coinsGranted,
      });
    }

    return {
      ok: true,
      statusCode: outcome.granted ? 201 : 200,
      data: {
        granted: outcome.granted,
        coinsGranted: outcome.coinsGranted,
        balance: outcome.balance,
        entry: outcome.entry,
        reasonCode: outcome.reasonCode,
      },
    };
  }

  // =========================================================================
  // Earning Path 3: Admin-Approved Content Submission
  // =========================================================================

  public async grantApprovedContentSubmissionRewardAsync(
    actor: AppUser | null,
    input: GrantContentSubmissionRewardInput,
    now?: Date,
  ): Promise<ClubServiceResult<ClubCoinRewardResponse>> {
    const auth = await this.authorizeClubAdminAsync(actor);
    if (!auth.allowed || !actor) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey:
          auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    const clubEnabled = await this.isClubModuleEnabledAsync();
    if (!clubEnabled) {
      return {
        ok: true,
        statusCode: 200,
        data: { granted: false, coinsGranted: 0, balance: 0, reasonCode: 'CLUB_DISABLED' },
      };
    }

    if (!Number.isInteger(input.targetUserId) || input.targetUserId <= 0) {
      return {
        ok: true,
        statusCode: 200,
        data: { granted: false, coinsGranted: 0, balance: 0, reasonCode: 'NO_TARGET_USER' },
      };
    }

    const rules = await this.getRulesConfigAsync();
    if (rules.approvedContentSubmissionCoins <= 0) {
      const balance = await this.adapter.getUserBalance(input.targetUserId);
      return {
        ok: true,
        statusCode: 200,
        data: { granted: false, coinsGranted: 0, balance, reasonCode: 'ZERO_REWARD' },
      };
    }

    const safeTitle =
      sanitizeClubText(input.submissionTitle, 140) || `#${input.submissionId}`;
    const outcome = await this.adapter.grantActivityCoins(
      {
        userId: input.targetUserId,
        userDisplayName: input.targetUserDisplayName || `#${input.targetUserId}`,
        activityType: 'content_submission_approved',
        coins: rules.approvedContentSubmissionCoins,
        title: `تأیید محتوای ارسالی: ${safeTitle}`,
        dedupKey: `content_submission:${input.submissionId}`,
        // Exempt from automatic dailyTotalCoinCap so admin review timing never penalizes user
        subjectToDailyTotalCap: false,
        metadata: {
          submissionId: input.submissionId,
          approvedByAdminId: actor.id,
        },
      },
      rules,
      now ?? this.clock.now(),
    );

    if (outcome.granted) {
      this.logger.info('CLUB_SUBMISSION_APPROVAL_COIN_GRANTED', {
        actorId: actor.id,
        targetUserId: input.targetUserId,
        submissionId: input.submissionId,
        coins: outcome.coinsGranted,
      });
    }

    return {
      ok: true,
      statusCode: outcome.granted ? 201 : 200,
      data: {
        granted: outcome.granted,
        coinsGranted: outcome.coinsGranted,
        balance: outcome.balance,
        entry: outcome.entry,
        reasonCode: outcome.reasonCode,
      },
    };
  }

  // =========================================================================
  // Earning Path 4: Admin-Approved Non-Financial Cultural Vow ONLY
  // =========================================================================

  public async grantApprovedNonFinancialVowRewardAsync(
    actor: AppUser | null,
    input: GrantCulturalVowRewardInput,
    now?: Date,
  ): Promise<ClubServiceResult<ClubCoinRewardResponse>> {
    const auth = await this.authorizeClubAdminAsync(actor);
    if (!auth.allowed || !actor) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey:
          auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    // HARD RULE: Financial donations MUST NEVER earn club coins
    if (input.vowKind !== 'participation') {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'FINANCIAL_VOW_NOT_ELIGIBLE',
      };
    }

    const clubEnabled = await this.isClubModuleEnabledAsync();
    if (!clubEnabled) {
      return {
        ok: true,
        statusCode: 200,
        data: { granted: false, coinsGranted: 0, balance: 0, reasonCode: 'CLUB_DISABLED' },
      };
    }

    if (!Number.isInteger(input.targetUserId) || input.targetUserId <= 0) {
      return {
        ok: true,
        statusCode: 200,
        data: { granted: false, coinsGranted: 0, balance: 0, reasonCode: 'NO_TARGET_USER' },
      };
    }

    const rules = await this.getRulesConfigAsync();
    if (rules.approvedNonFinancialVowCoins <= 0) {
      const balance = await this.adapter.getUserBalance(input.targetUserId);
      return {
        ok: true,
        statusCode: 200,
        data: { granted: false, coinsGranted: 0, balance, reasonCode: 'ZERO_REWARD' },
      };
    }

    const safeTitle = sanitizeClubText(input.vowTitle, 140) || `#${input.vowId}`;
    const outcome = await this.adapter.grantActivityCoins(
      {
        userId: input.targetUserId,
        userDisplayName: input.targetUserDisplayName || `#${input.targetUserId}`,
        activityType: 'cultural_vow_participation_approved',
        coins: rules.approvedNonFinancialVowCoins,
        title: `تأیید نذر فرهنگی مشارکتی: ${safeTitle}`,
        dedupKey: `cultural_vow_participation:${input.vowId}`,
        // Exempt from automatic dailyTotalCoinCap so admin review timing never penalizes user
        subjectToDailyTotalCap: false,
        metadata: {
          vowId: input.vowId,
          approvedByAdminId: actor.id,
        },
      },
      rules,
      now ?? this.clock.now(),
    );

    if (outcome.granted) {
      this.logger.info('CLUB_VOW_PARTICIPATION_COIN_GRANTED', {
        actorId: actor.id,
        targetUserId: input.targetUserId,
        vowId: input.vowId,
        coins: outcome.coinsGranted,
      });
    }

    return {
      ok: true,
      statusCode: outcome.granted ? 201 : 200,
      data: {
        granted: outcome.granted,
        coinsGranted: outcome.coinsGranted,
        balance: outcome.balance,
        entry: outcome.entry,
        reasonCode: outcome.reasonCode,
      },
    };
  }

  // =========================================================================
  // Admin Ledger Oversight
  // =========================================================================

  public async listAdminLedgerAsync(
    actor: AppUser | null,
    filter: ClubAdminLedgerFilter = {},
  ): Promise<ClubServiceResult<ClubLedgerEntry[]>> {
    const auth = await this.authorizeClubAdminAsync(actor);
    if (!auth.allowed || !actor) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey:
          auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    const all = await this.adapter.listAllLedger();
    const queryNorm = (filter.query ?? '').trim().toLowerCase();

    const filtered = all.filter((entry) => {
      if (
        filter.activityType &&
        filter.activityType !== 'all' &&
        entry.activityType !== filter.activityType
      ) {
        return false;
      }
      if (queryNorm) {
        const hay = [
          entry.userDisplayName,
          String(entry.userId),
          entry.title,
          entry.dedupKey,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(queryNorm)) {
          return false;
        }
      }
      return true;
    });

    return { ok: true, statusCode: 200, data: filtered };
  }

  // =========================================================================
  // Part 4-B: Club Store Configuration, CRUD & Purchases
  // =========================================================================

  public async getStoreEnabledAsync(): Promise<boolean> {
    const setting = await this.adminRepository.getSiteSettingByKey(
      EXTENSION_CLUB_STORE_ENABLED_KEY,
    );
    return parseExtensionBooleanSetting(setting?.value, true);
  }

  public async setStoreEnabledAsync(
    actor: AppUser | null,
    enabled: boolean,
  ): Promise<ClubServiceResult<boolean>> {
    const auth = await this.authorizeClubAdminAsync(actor);
    if (!auth.allowed || !actor) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey:
          auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    await this.adminRepository.upsertSiteSettings([
      {
        key: EXTENSION_CLUB_STORE_ENABLED_KEY,
        value: enabled ? '1' : '0',
      },
    ]);

    this.logger.info('ADMIN_CLUB_STORE_ENABLED_UPDATED', {
      actorId: actor.id,
      enabled,
    });

    return { ok: true, statusCode: 200, data: enabled };
  }

  public async listStoreItemsAsync(): Promise<ClubStoreItem[]> {
    const setting = await this.adminRepository.getSiteSettingByKey(
      EXTENSION_CLUB_STORE_ITEMS_KEY,
    );
    return parseClubStoreItemsJson(setting?.value);
  }

  private async persistStoreItemsAsync(items: ClubStoreItem[]): Promise<void> {
    const ordered = items.map((item, idx) => ({ ...item, order: idx }));
    await this.adminRepository.upsertSiteSettings([
      {
        key: EXTENSION_CLUB_STORE_ITEMS_KEY,
        value: JSON.stringify(ordered),
      },
    ]);
  }

  public async saveStoreItemAsync(
    actor: AppUser | null,
    input: ClubStoreItemInput,
  ): Promise<ClubServiceResult<ClubStoreItem>> {
    const auth = await this.authorizeClubAdminAsync(actor);
    if (!auth.allowed || !actor) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey:
          auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    const existingList = await this.listStoreItemsAsync();
    const existing = input.id
      ? existingList.find((i) => i.id === input.id)
      : undefined;
    const nowIso = this.clock.nowUtcIso();
    const validation = validateClubStoreItemInput(
      {
        ...input,
        order: input.order ?? existing?.order ?? existingList.length,
      },
      nowIso,
      existing,
    );
    if (!validation.valid) {
      const errorKeyMap: Record<string, string> = {
        INVALID_ITEM_IMAGE: 'admin.club.store.imageError.invalidImage',
        INVALID_SHARED_CODE: 'admin.club.store.error.invalidSharedCode',
        INVALID_UNIQUE_CODES: 'admin.club.store.error.invalidUniqueCodes',
        INVALID_DIGITAL_URL: 'admin.club.store.error.invalidDigitalUrl',
        MISSING_DIGITAL_DELIVERY_ASSET: 'admin.club.store.error.missingDigitalAsset',
      };
      return {
        ok: false,
        statusCode: 400,
        errorCode: validation.errorCode,
        messageKey:
          errorKeyMap[validation.errorCode] ?? 'admin.club.store.error.invalidItem',
      };
    }

    const nextList = existing
      ? existingList.map((it) => (it.id === existing.id ? validation.normalized : it))
      : [...existingList, validation.normalized];
    await this.persistStoreItemsAsync(nextList);

    this.logger.info('ADMIN_CLUB_STORE_ITEM_SAVED', {
      actorId: actor.id,
      itemId: validation.normalized.id,
      coinPrice: validation.normalized.coinPrice,
    });

    return {
      ok: true,
      statusCode: existing ? 200 : 201,
      data: validation.normalized,
    };
  }

  public async toggleStoreItemActiveAsync(
    actor: AppUser | null,
    itemId: string,
    isActive: boolean,
  ): Promise<ClubServiceResult<ClubStoreItem>> {
    const auth = await this.authorizeClubAdminAsync(actor);
    if (!auth.allowed || !actor) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey:
          auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    const existingList = await this.listStoreItemsAsync();
    const target = existingList.find((i) => i.id === itemId);
    if (!target) {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'ITEM_NOT_FOUND',
      };
    }

    const updated: ClubStoreItem = {
      ...target,
      isActive: Boolean(isActive),
      updatedAt: this.clock.nowUtcIso(),
    };
    await this.persistStoreItemsAsync(
      existingList.map((it) => (it.id === itemId ? updated : it)),
    );
    return { ok: true, statusCode: 200, data: updated };
  }

  public async deleteStoreItemAsync(
    actor: AppUser | null,
    itemId: string,
  ): Promise<ClubServiceResult<boolean>> {
    const auth = await this.authorizeClubAdminAsync(actor);
    if (!auth.allowed || !actor) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey:
          auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    const existingList = await this.listStoreItemsAsync();
    const nextList = existingList.filter((i) => i.id !== itemId);
    if (nextList.length === existingList.length) {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'ITEM_NOT_FOUND',
      };
    }
    await this.persistStoreItemsAsync(nextList);

    this.logger.info('ADMIN_CLUB_STORE_ITEM_DELETED', {
      actorId: actor.id,
      itemId,
    });
    return { ok: true, statusCode: 200, data: true };
  }

  public async purchaseStoreItemAsync(
    actor: AppUser | null,
    input: { itemId: string; userNote?: string },
    now?: Date,
  ): Promise<ClubServiceResult<ClubStorePurchaseOutcome>> {
    const clubEnabled = await this.isClubModuleEnabledAsync();
    if (!clubEnabled) {
      return {
        ok: false,
        statusCode: 403,
        errorCode: 'CLUB_DISABLED',
        messageKey: 'club.disabled.body',
      };
    }
    const storeEnabled = await this.getStoreEnabledAsync();
    if (!storeEnabled) {
      return {
        ok: false,
        statusCode: 403,
        errorCode: 'STORE_DISABLED',
        messageKey: 'club.store.disabled',
      };
    }
    if (!this.isAuthenticatedActiveUser(actor)) {
      return {
        ok: false,
        statusCode: 401,
        errorCode: 'AUTH_REQUIRED',
        messageKey: 'club.guest.title',
      };
    }

    const items = await this.listStoreItemsAsync();
    const outcome = await this.adapter.purchaseStoreItem(
      {
        userId: actor.id,
        userDisplayName: actor.displayName,
        itemId: input.itemId,
        userNote: input.userNote,
      },
      items,
      (nextItems) => this.persistStoreItemsAsync(nextItems),
      now ?? this.clock.now(),
    );

    if (!outcome.ok || !outcome.purchased) {
      const msgKey =
        outcome.reasonCode === 'INSUFFICIENT_BALANCE'
          ? 'club.store.error.insufficientBalance'
          : outcome.reasonCode === 'OUT_OF_STOCK'
            ? 'club.store.error.outOfStock'
            : 'club.store.error.unavailable';
      return {
        ok: false,
        statusCode: outcome.reasonCode === 'ITEM_NOT_FOUND' ? 404 : 400,
        errorCode: outcome.reasonCode ?? 'PURCHASE_FAILED',
        messageKey: msgKey,
        data: outcome,
      };
    }

    this.logger.info('CLUB_STORE_ITEM_PURCHASED', {
      userId: actor.id,
      itemId: input.itemId,
      orderId: outcome.order?.id,
    });

    return { ok: true, statusCode: 201, data: outcome };
  }

  /**
   * Admin-only upload for Club Store digital reward files (`instant_file`).
   * Validates extension & Magic Bytes (PDF/MP3/MP4/ZIP/PNG/JPG) and strictly blocks SVG/XML.
   */
  public async uploadStoreDigitalFileAsync(
    actor: AppUser | null,
    input: { originalFileName: string; bytes: Uint8Array },
  ): Promise<ClubServiceResult<ClubUploadedDigitalFileInfo>> {
    const auth = await this.authorizeClubAdminAsync(actor);
    if (!auth.allowed || !actor) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey:
          auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    if (!this.fileStorage) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'FILE_STORAGE_UNAVAILABLE',
        messageKey: 'admin.club.store.digitalFileError.invalid',
      };
    }

    const check = validateClubDigitalFileBytes(input.bytes, input.originalFileName);
    if (!check.valid || !check.detectedMime) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: check.errorCode ?? 'INVALID_FILE_MAGIC_BYTES',
        messageKey: check.messageKey ?? 'admin.club.store.digitalFileError.invalid',
      };
    }

    const stored = await this.fileStorage.saveAsync({
      bytes: input.bytes,
      originalFileName: input.originalFileName.trim().slice(0, 180),
      contentType: check.detectedMime,
      visibility: 'private',
      uploadedById: actor.id,
    });

    this.logger.info('ADMIN_CLUB_STORE_DIGITAL_FILE_UPLOADED', {
      actorId: actor.id,
      storageKey: stored.storageKey,
      mimeType: stored.mimeType,
      sizeBytes: stored.sizeBytes,
    });

    return {
      ok: true,
      statusCode: 201,
      data: {
        fileId: stored.storageKey,
        fileName: stored.originalFileName,
        mimeType: stored.mimeType,
        sizeBytes: stored.sizeBytes,
      },
    };
  }

  /**
   * Authenticated download of a purchased digital reward file.
   * Allowed ONLY for the order owner or an authorized Club admin.
   */
  public async downloadOrderDigitalFileAsync(
    actor: AppUser | null,
    orderId: number,
  ): Promise<ClubServiceResult<ClubOrderDigitalFileDownload>> {
    if (!this.isAuthenticatedActiveUser(actor)) {
      return {
        ok: false,
        statusCode: 401,
        errorCode: 'AUTH_REQUIRED',
        messageKey: 'club.guest.title',
      };
    }

    if (!this.fileStorage) {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'FILE_STORAGE_UNAVAILABLE',
        messageKey: 'club.store.error.digitalFileMissing',
      };
    }

    const ownOrders = await this.adapter.listUserOrders(actor.id);
    let targetOrder = ownOrders.find((o) => o.id === orderId);

    if (!targetOrder) {
      const adminAuth = await this.authorizeClubAdminAsync(actor);
      if (adminAuth.allowed) {
        const allOrders = await this.adapter.listAllOrders();
        targetOrder = allOrders.find((o) => o.id === orderId);
      } else {
        return {
          ok: false,
          statusCode: 403,
          errorCode: 'FORBIDDEN',
          messageKey: 'admin.forbidden.title',
        };
      }
    }

    if (!targetOrder) {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'ORDER_NOT_FOUND',
        messageKey: 'club.store.error.digitalFileMissing',
      };
    }

    if (
      targetOrder.status === 'cancelled' ||
      targetOrder.deliveryType !== 'instant_file' ||
      !targetOrder.deliveredFileId
    ) {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'DIGITAL_FILE_NOT_AVAILABLE',
        messageKey: 'club.store.error.digitalFileMissing',
      };
    }

    const loaded = await this.fileStorage.openReadAsync(targetOrder.deliveredFileId);
    if (!loaded) {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'DIGITAL_FILE_NOT_FOUND',
        messageKey: 'club.store.error.digitalFileMissing',
      };
    }

    return {
      ok: true,
      statusCode: 200,
      data: {
        bytes: loaded.bytes,
        fileName:
          targetOrder.deliveredFileName ||
          loaded.metadata.originalFileName ||
          'rassam-reward-file',
        mimeType: loaded.metadata.mimeType || 'application/octet-stream',
      },
    };
  }

  // =========================================================================
  // Part 4-B: Unified Club Orders (Store Purchases + Wheel Custom Prizes)
  // =========================================================================

  public async listUserOrdersAsync(
    actor: AppUser | null,
  ): Promise<ClubServiceResult<ClubOrder[]>> {
    const clubEnabled = await this.isClubModuleEnabledAsync();
    if (!clubEnabled) {
      return {
        ok: false,
        statusCode: 403,
        errorCode: 'CLUB_DISABLED',
        messageKey: 'club.disabled.body',
      };
    }
    if (!this.isAuthenticatedActiveUser(actor)) {
      return {
        ok: false,
        statusCode: 401,
        errorCode: 'AUTH_REQUIRED',
        messageKey: 'club.guest.title',
      };
    }

    const orders = await this.adapter.listUserOrders(actor.id);
    return { ok: true, statusCode: 200, data: orders };
  }

  public async listAdminOrdersAsync(
    actor: AppUser | null,
    filter: ClubAdminOrdersFilter = {},
  ): Promise<ClubServiceResult<ClubOrder[]>> {
    const auth = await this.authorizeClubAdminAsync(actor);
    if (!auth.allowed || !actor) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey:
          auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    const all = await this.adapter.listAllOrders();
    const q = (filter.query ?? '').trim().toLowerCase();
    const filtered = all.filter((ord) => {
      if (filter.source && filter.source !== 'all' && ord.source !== filter.source) {
        return false;
      }
      if (filter.status && filter.status !== 'all' && ord.status !== filter.status) {
        return false;
      }
      if (q) {
        const hay = [
          ord.userDisplayName,
          String(ord.userId),
          ord.itemTitle,
          ord.userNote ?? '',
          ord.adminNote ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) {
          return false;
        }
      }
      return true;
    });

    return { ok: true, statusCode: 200, data: filtered };
  }

  public async updateOrderStatusAsync(
    actor: AppUser | null,
    input: Omit<ClubUpdateOrderStatusPayload, 'actorAdminId'>,
    now?: Date,
  ): Promise<
    ClubServiceResult<{
      order: ClubOrder;
      refundedCoins: number;
      stockRestoredNow: boolean;
    }>
  > {
    const auth = await this.authorizeClubAdminAsync(actor);
    if (!auth.allowed || !actor) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey:
          auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    const items = await this.listStoreItemsAsync();
    const outcome = await this.adapter.updateOrderStatus(
      {
        ...input,
        actorAdminId: actor.id,
      },
      items,
      (nextItems) => this.persistStoreItemsAsync(nextItems),
      now ?? this.clock.now(),
    );

    if (!outcome.ok || !outcome.order) {
      return {
        ok: false,
        statusCode: outcome.reasonCode === 'ORDER_NOT_FOUND' ? 404 : 400,
        errorCode: outcome.reasonCode ?? 'UPDATE_ORDER_FAILED',
      };
    }

    this.logger.info('ADMIN_CLUB_ORDER_UPDATED', {
      actorId: actor.id,
      orderId: outcome.order.id,
      status: outcome.order.status,
      refundedCoins: outcome.refundedCoins,
      stockRestoredNow: outcome.stockRestoredNow,
    });

    return {
      ok: true,
      statusCode: 200,
      data: {
        order: outcome.order,
        refundedCoins: outcome.refundedCoins,
        stockRestoredNow: outcome.stockRestoredNow,
      },
    };
  }

  // =========================================================================
  // Part 4-B: Wheel of Fortune Configuration, Status & Server-Authoritative Spin
  // =========================================================================

  public async getWheelConfigAsync(): Promise<ClubWheelConfig> {
    const setting = await this.adminRepository.getSiteSettingByKey(
      EXTENSION_CLUB_WHEEL_CONFIG_KEY,
    );
    return parseClubWheelConfigJson(setting?.value);
  }

  public async saveWheelConfigAsync(
    actor: AppUser | null,
    input: ClubWheelConfig,
  ): Promise<ClubServiceResult<ClubWheelConfig>> {
    const auth = await this.authorizeClubAdminAsync(actor);
    if (!auth.allowed || !actor) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey:
          auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    const validation = validateClubWheelConfigInput(input);
    if (!validation.valid) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: validation.errorCode,
        messageKey: 'admin.club.wheel.error.invalidConfig',
      };
    }

    await this.adminRepository.upsertSiteSettings([
      {
        key: EXTENSION_CLUB_WHEEL_CONFIG_KEY,
        value: JSON.stringify(validation.normalized),
      },
    ]);

    this.logger.info('ADMIN_CLUB_WHEEL_CONFIG_SAVED', {
      actorId: actor.id,
      enabled: validation.normalized.enabled,
      segmentsCount: validation.normalized.segments.length,
    });

    return { ok: true, statusCode: 200, data: validation.normalized };
  }

  public async getWheelUserStatusAsync(
    actor: AppUser | null,
    now?: Date,
  ): Promise<ClubServiceResult<ClubWheelUserStatus>> {
    const clubEnabled = await this.isClubModuleEnabledAsync();
    if (!clubEnabled) {
      return {
        ok: false,
        statusCode: 403,
        errorCode: 'CLUB_DISABLED',
        messageKey: 'club.disabled.body',
      };
    }
    if (!this.isAuthenticatedActiveUser(actor)) {
      return {
        ok: false,
        statusCode: 401,
        errorCode: 'AUTH_REQUIRED',
        messageKey: 'club.guest.title',
      };
    }

    const config = await this.getWheelConfigAsync();
    const status = await this.adapter.getWheelUserStatus(
      actor.id,
      config,
      now ?? this.clock.now(),
    );
    return { ok: true, statusCode: 200, data: status };
  }

  public async spinWheelAsync(
    actor: AppUser | null,
    now?: Date,
    randomFn?: () => number,
  ): Promise<ClubServiceResult<ClubWheelSpinOutcome>> {
    const clubEnabled = await this.isClubModuleEnabledAsync();
    if (!clubEnabled) {
      return {
        ok: false,
        statusCode: 403,
        errorCode: 'CLUB_DISABLED',
        messageKey: 'club.disabled.body',
      };
    }
    if (!this.isAuthenticatedActiveUser(actor)) {
      return {
        ok: false,
        statusCode: 401,
        errorCode: 'AUTH_REQUIRED',
        messageKey: 'club.guest.title',
      };
    }

    const config = await this.getWheelConfigAsync();
    if (!config.enabled) {
      return {
        ok: false,
        statusCode: 403,
        errorCode: 'WHEEL_DISABLED',
        messageKey: 'club.wheel.disabled',
      };
    }

    const outcome = await this.adapter.spinWheel(
      actor.id,
      actor.displayName,
      config,
      now ?? this.clock.now(),
      randomFn,
    );

    if (!outcome.ok || !outcome.spun) {
      const messageKey =
        outcome.reasonCode === 'INSUFFICIENT_BALANCE'
          ? 'club.wheel.error.insufficientBalance'
          : outcome.reasonCode === 'INSUFFICIENT_SEGMENTS'
            ? 'club.wheel.error.insufficientSegments'
            : 'club.wheel.error.dailyLimitReached';
      return {
        ok: false,
        statusCode: 400,
        errorCode: outcome.reasonCode ?? 'SPIN_FAILED',
        messageKey,
        data: outcome,
      };
    }

    this.logger.info('CLUB_WHEEL_SPUN', {
      userId: actor.id,
      spinMode: outcome.spinMode,
      segmentId: outcome.segment?.id,
      coinsSpent: outcome.coinsSpent,
      coinsWon: outcome.coinsWon,
      orderId: outcome.orderId,
    });

    return { ok: true, statusCode: 201, data: outcome };
  }
}
