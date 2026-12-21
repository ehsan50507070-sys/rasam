import type { IAdminRepository } from '../abstractions/adminRepository';
import type { IClock } from '../abstractions/IClock';
import type { ILogger } from '../abstractions/ILogger';
import type { AppUser } from '../domain/auth';
import type { ContentFormat } from '../domain/content';
import {
  EXTENSION_CLUB_RULES_CONFIG_KEY,
  ExtensionSettingsService,
} from './extensionSettingsService';
import {
  parseClubRulesConfigJson,
  sanitizeClubText,
  validateClubRulesInput,
  type ClubActivityType,
  type ClubAdapterMode,
  type ClubBackendAdapter,
  type ClubDailyQuotaSummary,
  type ClubDailyStreakState,
  type ClubLedgerEntry,
  type ClubRulesConfig,
} from './clubBackendAdapter';
import { PermissionPolicyService } from './permissionPolicyService';

export interface ClubServiceDependencies {
  adapter: ClubBackendAdapter;
  adminRepository: IAdminRepository;
  extensionSettingsService: ExtensionSettingsService;
  permissionPolicyService: PermissionPolicyService;
  clock: IClock;
  logger: ILogger;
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
  private readonly clock: IClock;
  private readonly logger: ILogger;

  constructor(deps: ClubServiceDependencies) {
    this.adapter = deps.adapter;
    this.adminRepository = deps.adminRepository;
    this.extensionSettingsService = deps.extensionSettingsService;
    this.permissionPolicyService = deps.permissionPolicyService;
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
    const rules = await this.getRulesConfigAsync();
    const [balance, streakState, quotaToday, ledger] = await Promise.all([
      this.adapter.getUserBalance(actor.id),
      this.adapter.getDailyStreakState(actor.id, rules, effectiveNow),
      this.adapter.getDailyQuotaSummary(actor.id, effectiveNow),
      this.adapter.listUserLedger(actor.id),
    ]);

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
}
