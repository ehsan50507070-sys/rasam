import type { IAdminRepository } from '../abstractions/adminRepository';
import type { IAuthRepository, ISessionTokenStore } from '../abstractions/authRepository';
import type { IClock } from '../abstractions/IClock';
import type { ILogger } from '../abstractions/ILogger';
import type { IPasswordHasher } from '../abstractions/passwordHasher';
import type { AppUser } from '../domain/auth';
import type { PermissionKey } from '../domain/permissions';
import {
  DEFAULT_SMS_OTP_CONFIG,
  SMS_OTP_SETTING_KEYS,
  type IOtpChallengeStore,
  type OtpErrorCode,
  type OtpPurpose,
  type OtpRequestResult,
  type SmsNotificationBatchInput,
  type SmsNotificationBatchResult,
  type SmsOtpAdapter,
  type SmsOtpAdapterMode,
  type SmsOtpConfig,
  type SmsOtpHealthStatus,
} from '../ports/smsOtpAdapter';
import {
  BackendHttpSmsOtpAdapter,
  isValidSmsBackendBaseUrl,
} from '../../infrastructure/sms/backendHttpSmsOtpAdapter';
import { MockLocalSmsOtpAdapter } from '../../infrastructure/sms/mockLocalSmsOtpAdapter';
import { getSessionDurationMs } from './authService';
import { resolvePostLoginRedirect } from './navigationGuardService';
import { PermissionPolicyService } from './permissionPolicyService';
import { maskIranianMobile, normalizeIranianMobile } from './phoneNormalizer';

export const SMS_OTP_SETTINGS_PERMISSION: PermissionKey = 'settings.manage';

export interface OtpLoginVerifyResult {
  ok: boolean;
  errorCode?: OtpErrorCode | 'ACCOUNT_INACTIVE';
  messageKey?: string;
  user?: AppUser;
  isNewUser?: boolean;
  redirectTo?: string;
  remainingAttempts?: number;
  lockedUntil?: number;
}

export type BindPhoneErrorCode =
  | OtpErrorCode
  | 'AUTH_REQUIRED'
  | 'ACCOUNT_INACTIVE'
  | 'PHONE_ALREADY_SET'
  | 'PHONE_ALREADY_EXISTS';

export interface BindPhoneOtpRequestResult extends Omit<OtpRequestResult, 'errorCode'> {
  errorCode?: BindPhoneErrorCode;
}

export interface BindPhoneVerifyResult {
  ok: boolean;
  errorCode?: BindPhoneErrorCode;
  messageKey?: string;
  user?: AppUser;
  remainingAttempts?: number;
  lockedUntil?: number;
}

export interface SmsOtpConfigSaveResult {
  ok: boolean;
  statusCode: 200 | 400 | 403 | 404;
  config?: SmsOtpConfig;
  messageKey?: string;
}

/**
 * Stage 47 Orchestrating OTP Auth Service.
 * - Reads/writes non-sensitive SMS OTP adapter config via SiteSettings (included in `.bak`)
 * - Delegates request/verify to active SmsOtpAdapter (`mock_local` or `backend_http`)
 * - Enforces Least Privilege: auto-created mobile accounts ALWAYS get `role: 'Member'` (NEVER admin/staff)
 * - Seamlessly creates standard UserSession compatible with existing `AuthService` & `AuthContext`
 */
export class OtpAuthService {
  private readonly authRepository: IAuthRepository;
  private readonly adminRepository: IAdminRepository;
  private readonly passwordHasher: IPasswordHasher;
  private readonly sessionTokenStore: ISessionTokenStore;
  private readonly policyService: PermissionPolicyService;
  private readonly clock: IClock;
  private readonly logger: ILogger;
  private readonly mockAdapter: MockLocalSmsOtpAdapter;
  private readonly backendAdapter: BackendHttpSmsOtpAdapter;
  private readonly customAdapterOverride?: SmsOtpAdapter;

  private cachedConfig: SmsOtpConfig = { ...DEFAULT_SMS_OTP_CONFIG };

  constructor(deps: {
    authRepository: IAuthRepository;
    adminRepository: IAdminRepository;
    challengeStore: IOtpChallengeStore;
    passwordHasher: IPasswordHasher;
    sessionTokenStore: ISessionTokenStore;
    policyService: PermissionPolicyService;
    clock: IClock;
    logger: ILogger;
    adapterOverride?: SmsOtpAdapter;
  }) {
    this.authRepository = deps.authRepository;
    this.adminRepository = deps.adminRepository;
    this.passwordHasher = deps.passwordHasher;
    this.sessionTokenStore = deps.sessionTokenStore;
    this.policyService = deps.policyService;
    this.clock = deps.clock;
    this.logger = deps.logger;
    this.customAdapterOverride = deps.adapterOverride;

    this.mockAdapter = new MockLocalSmsOtpAdapter({
      challengeStore: deps.challengeStore,
      clock: deps.clock,
      logger: deps.logger,
      getConfig: () => this.cachedConfig,
    });
    this.backendAdapter = new BackendHttpSmsOtpAdapter({
      getConfig: () => this.cachedConfig,
    });
  }

  public async getConfigAsync(): Promise<SmsOtpConfig> {
    try {
      const [modeRow, urlRow, cooldownRow, ttlRow] = await Promise.all([
        this.adminRepository.getSiteSettingByKey(SMS_OTP_SETTING_KEYS.MODE),
        this.adminRepository.getSiteSettingByKey(SMS_OTP_SETTING_KEYS.BACKEND_BASE_URL),
        this.adminRepository.getSiteSettingByKey(SMS_OTP_SETTING_KEYS.COOLDOWN_SECONDS),
        this.adminRepository.getSiteSettingByKey(SMS_OTP_SETTING_KEYS.TTL_SECONDS),
      ]);

      const mode: SmsOtpAdapterMode =
        modeRow?.value === 'backend_http' ? 'backend_http' : 'mock_local';
      const backendBaseUrl =
        urlRow?.value && isValidSmsBackendBaseUrl(urlRow.value)
          ? urlRow.value.trim()
          : DEFAULT_SMS_OTP_CONFIG.backendBaseUrl;
      const parsedCooldown = cooldownRow?.value ? Number.parseInt(cooldownRow.value, 10) : NaN;
      const parsedTtl = ttlRow?.value ? Number.parseInt(ttlRow.value, 10) : NaN;

      this.cachedConfig = {
        ...DEFAULT_SMS_OTP_CONFIG,
        mode,
        backendBaseUrl,
        cooldownSeconds:
          Number.isFinite(parsedCooldown) && parsedCooldown >= 15 && parsedCooldown <= 600
            ? parsedCooldown
            : DEFAULT_SMS_OTP_CONFIG.cooldownSeconds,
        ttlSeconds:
          Number.isFinite(parsedTtl) && parsedTtl >= 30 && parsedTtl <= 600
            ? parsedTtl
            : DEFAULT_SMS_OTP_CONFIG.ttlSeconds,
      };
    } catch {
      this.cachedConfig = { ...DEFAULT_SMS_OTP_CONFIG };
    }
    return { ...this.cachedConfig };
  }

  public async updateConfigAsync(
    actor: AppUser | null,
    input: {
      mode: SmsOtpAdapterMode;
      backendBaseUrl: string;
      cooldownSeconds: number;
      ttlSeconds: number;
    },
  ): Promise<SmsOtpConfigSaveResult> {
    const auth = await this.policyService.authorizePermission(
      actor,
      SMS_OTP_SETTINGS_PERMISSION,
      '#/admin/settings',
    );
    if (!auth.allowed) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        messageKey: auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    const mode: SmsOtpAdapterMode = input.mode === 'backend_http' ? 'backend_http' : 'mock_local';
    const baseUrl = (input.backendBaseUrl ?? '').trim() || DEFAULT_SMS_OTP_CONFIG.backendBaseUrl;
    if (mode === 'backend_http' && !isValidSmsBackendBaseUrl(baseUrl)) {
      return {
        ok: false,
        statusCode: 400,
        messageKey: 'admin.settings.smsOtp.error.invalidEndpoint',
      };
    }

    const cooldownSeconds = Math.floor(Number(input.cooldownSeconds));
    const ttlSeconds = Math.floor(Number(input.ttlSeconds));
    if (
      !Number.isFinite(cooldownSeconds) ||
      cooldownSeconds < 15 ||
      cooldownSeconds > 600 ||
      !Number.isFinite(ttlSeconds) ||
      ttlSeconds < 30 ||
      ttlSeconds > 600
    ) {
      return {
        ok: false,
        statusCode: 400,
        messageKey: 'admin.settings.smsOtp.error.invalidTiming',
      };
    }

    await this.adminRepository.upsertSiteSettings([
      { key: SMS_OTP_SETTING_KEYS.MODE, value: mode },
      { key: SMS_OTP_SETTING_KEYS.BACKEND_BASE_URL, value: baseUrl },
      { key: SMS_OTP_SETTING_KEYS.COOLDOWN_SECONDS, value: String(cooldownSeconds) },
      { key: SMS_OTP_SETTING_KEYS.TTL_SECONDS, value: String(ttlSeconds) },
    ]);

    this.cachedConfig = {
      ...DEFAULT_SMS_OTP_CONFIG,
      mode,
      backendBaseUrl: baseUrl,
      cooldownSeconds,
      ttlSeconds,
    };

    this.logger.info('SMS_OTP_ADAPTER_CONFIG_UPDATED', {
      actorId: actor?.id,
      mode,
      backendBaseUrl: baseUrl,
      cooldownSeconds,
      ttlSeconds,
    });

    return {
      ok: true,
      statusCode: 200,
      config: { ...this.cachedConfig },
    };
  }

  public async getActiveAdapterAsync(): Promise<SmsOtpAdapter> {
    if (this.customAdapterOverride) {
      return this.customAdapterOverride;
    }
    const cfg = await this.getConfigAsync();
    return cfg.mode === 'backend_http' ? this.backendAdapter : this.mockAdapter;
  }

  public async checkActiveAdapterHealthAsync(): Promise<SmsOtpHealthStatus> {
    const adapter = await this.getActiveAdapterAsync();
    return adapter.getHealthStatus();
  }

  public async requestLoginOtpAsync(
    rawPhone: string,
    locale: 'fa' | 'en' = 'fa',
    purpose: OtpPurpose = 'login',
  ): Promise<OtpRequestResult> {
    const adapter = await this.getActiveAdapterAsync();
    return adapter.requestOtp({ phone: rawPhone, locale, purpose });
  }

  public async verifyAndLoginWithOtpAsync(
    rawPhone: string,
    rawCode: string,
    returnUrl?: string | null,
  ): Promise<OtpLoginVerifyResult> {
    const normalizedPhone = normalizeIranianMobile(rawPhone);
    if (!normalizedPhone) {
      return {
        ok: false,
        errorCode: 'INVALID_PHONE',
        messageKey: 'auth47.otp.error.invalidPhone',
      };
    }

    const adapter = await this.getActiveAdapterAsync();
    const verifyRes = await adapter.verifyOtp({
      phone: normalizedPhone,
      code: rawCode,
    });

    if (!verifyRes.ok) {
      return {
        ok: false,
        errorCode: verifyRes.errorCode ?? 'INVALID_CODE',
        messageKey: verifyRes.messageKey ?? 'auth47.otp.error.invalidCode',
        remainingAttempts: verifyRes.remainingAttempts,
        lockedUntil: verifyRes.lockedUntil,
      };
    }

    const now = this.clock.now();
    const nowIso = now.toISOString();

    // Find existing user by normalizedPhoneNumber OR Stage 47 `mobile` field
    let user = await this.authRepository.getUserByNormalizedPhoneNumber(normalizedPhone);
    if (!user) {
      const allUsers = await this.authRepository.getAllUsers();
      user =
        allUsers.find(
          (u) =>
            !u.isDeleted &&
            (u.mobile === normalizedPhone || u.normalizedPhoneNumber === normalizedPhone),
        ) ?? null;
    }

    let isNewUser = false;

    if (user) {
      if (!user.isActive || user.isDeleted) {
        return {
          ok: false,
          errorCode: 'ACCOUNT_INACTIVE',
          messageKey: 'auth.error.accountInactive',
        };
      }
      const updatedUser: AppUser = {
        ...user,
        mobile: normalizedPhone,
        phoneNumber: user.phoneNumber ?? normalizedPhone,
        normalizedPhoneNumber: user.normalizedPhoneNumber ?? normalizedPhone,
        phoneNumberConfirmed: true,
        lastLoginAt: nowIso,
      };
      await this.authRepository.updateUser(updatedUser);
      user = updatedUser;
    } else {
      // Least Privilege invariant: auto-registered OTP users ALWAYS receive standard `Member` role (NEVER Staff/SuperAdmin)
      const activeAgeGroups = await this.authRepository.getActiveAgeGroups();
      const defaultAgeGroupId =
        activeAgeGroups.find((g) => g.key === 'youth')?.id ?? activeAgeGroups[0]?.id ?? null;

      user = await this.authRepository.createUser({
        email: null,
        normalizedEmail: null,
        emailConfirmed: false,
        phoneNumber: normalizedPhone,
        normalizedPhoneNumber: normalizedPhone,
        mobile: normalizedPhone,
        phoneNumberConfirmed: true,
        passwordHash: null,
        passwordSalt: null,
        displayName: `کاربر ${normalizedPhone.slice(-4)}`,
        ageGroupId: defaultAgeGroupId,
        personalizationEnabled: true,
        mustChangePassword: false,
        isActive: true,
        role: 'Member',
        failedLoginCount: 0,
        lockoutEnd: null,
        createdAt: nowIso,
        lastLoginAt: nowIso,
      });
      isNewUser = true;
    }

    // Issue standard session token compatible with existing AuthService/AuthContext
    const rawSessionToken = this.passwordHasher.generateSecureRandomToken(32);
    const tokenHash = await this.passwordHasher.hashToken(rawSessionToken);
    const expiresAt = new Date(now.getTime() + getSessionDurationMs(user.role)).toISOString();

    await this.authRepository.createSession({
      userId: user.id,
      tokenHash,
      expiresAt,
      createdAt: nowIso,
    });
    this.sessionTokenStore.setRawToken(rawSessionToken);

    this.logger.info('SMS_OTP_LOGIN_SUCCESS', {
      userId: user.id,
      role: user.role,
      isNewUser,
      maskedPhone: maskIranianMobile(normalizedPhone),
      adapterMode: adapter.mode,
    });

    return {
      ok: true,
      user,
      isNewUser,
      redirectTo: resolvePostLoginRedirect(user, returnUrl ?? null),
    };
  }

  private async isPhoneTakenByAnotherUserAsync(
    normalizedPhone: string,
    excludeUserId: number,
  ): Promise<boolean> {
    const directMatch = await this.authRepository.getUserByNormalizedPhoneNumber(normalizedPhone);
    if (directMatch && !directMatch.isDeleted && directMatch.id !== excludeUserId) {
      return true;
    }
    const allUsers = await this.authRepository.getAllUsers();
    return allUsers.some(
      (u) =>
        !u.isDeleted &&
        u.id !== excludeUserId &&
        (u.normalizedPhoneNumber === normalizedPhone ||
          u.mobile === normalizedPhone ||
          normalizeIranianMobile(u.phoneNumber) === normalizedPhone),
    );
  }

  public async requestBindPhoneOtpAsync(
    actor: AppUser | null,
    rawPhone: string,
    locale: 'fa' | 'en' = 'fa',
  ): Promise<BindPhoneOtpRequestResult> {
    if (!actor || !actor.isActive || actor.isDeleted) {
      return {
        ok: false,
        errorCode: 'AUTH_REQUIRED',
        messageKey: 'profile.info.error.AUTH_REQUIRED',
      };
    }

    const user = await this.authRepository.getUserById(actor.id);
    if (!user || !user.isActive || user.isDeleted) {
      return {
        ok: false,
        errorCode: 'ACCOUNT_INACTIVE',
        messageKey: 'auth.error.accountInactive',
      };
    }

    if (user.phoneNumber || user.normalizedPhoneNumber || user.mobile) {
      return {
        ok: false,
        errorCode: 'PHONE_ALREADY_SET',
        messageKey: 'profile.contact.error.phoneAlreadySet',
      };
    }

    const normalizedPhone = normalizeIranianMobile(rawPhone);
    if (!normalizedPhone) {
      return {
        ok: false,
        errorCode: 'INVALID_PHONE',
        messageKey: 'auth47.otp.error.invalidMobile',
      };
    }

    const isTaken = await this.isPhoneTakenByAnotherUserAsync(normalizedPhone, user.id);
    if (isTaken) {
      return {
        ok: false,
        errorCode: 'PHONE_ALREADY_EXISTS',
        messageKey: 'profile.contact.error.phoneAlreadyExists',
      };
    }

    const adapter = await this.getActiveAdapterAsync();
    return adapter.requestOtp({
      phone: normalizedPhone,
      locale,
      purpose: 'verify_phone',
    });
  }

  public async verifyAndBindPhoneOtpAsync(
    actor: AppUser | null,
    rawPhone: string,
    rawCode: string,
  ): Promise<BindPhoneVerifyResult> {
    if (!actor || !actor.isActive || actor.isDeleted) {
      return {
        ok: false,
        errorCode: 'AUTH_REQUIRED',
        messageKey: 'profile.info.error.AUTH_REQUIRED',
      };
    }

    const user = await this.authRepository.getUserById(actor.id);
    if (!user || !user.isActive || user.isDeleted) {
      return {
        ok: false,
        errorCode: 'ACCOUNT_INACTIVE',
        messageKey: 'auth.error.accountInactive',
      };
    }

    if (user.phoneNumber || user.normalizedPhoneNumber || user.mobile) {
      return {
        ok: false,
        errorCode: 'PHONE_ALREADY_SET',
        messageKey: 'profile.contact.error.phoneAlreadySet',
      };
    }

    const normalizedPhone = normalizeIranianMobile(rawPhone);
    if (!normalizedPhone) {
      return {
        ok: false,
        errorCode: 'INVALID_PHONE',
        messageKey: 'auth47.otp.error.invalidMobile',
      };
    }

    const isTaken = await this.isPhoneTakenByAnotherUserAsync(normalizedPhone, user.id);
    if (isTaken) {
      return {
        ok: false,
        errorCode: 'PHONE_ALREADY_EXISTS',
        messageKey: 'profile.contact.error.phoneAlreadyExists',
      };
    }

    const adapter = await this.getActiveAdapterAsync();
    const verifyRes = await adapter.verifyOtp({
      phone: normalizedPhone,
      code: rawCode,
    });

    if (!verifyRes.ok) {
      return {
        ok: false,
        errorCode: verifyRes.errorCode ?? 'INVALID_CODE',
        messageKey: verifyRes.messageKey ?? 'auth47.otp.error.invalidCode',
        remainingAttempts: verifyRes.remainingAttempts,
        lockedUntil: verifyRes.lockedUntil,
      };
    }

    const updatedUser: AppUser = {
      ...user,
      phoneNumber: normalizedPhone,
      normalizedPhoneNumber: normalizedPhone,
      mobile: normalizedPhone,
      phoneNumberConfirmed: true,
    };
    await this.authRepository.updateUser(updatedUser);

    this.logger.info('USER_PHONE_LINKED', {
      userId: updatedUser.id,
      maskedPhone: maskIranianMobile(normalizedPhone),
      adapterMode: adapter.mode,
    });

    return {
      ok: true,
      user: updatedUser,
    };
  }

  /**
   * Delegates bulk Club lottery notification SMS to the active SmsOtpAdapter.
   * Zero external calls in mock_local mode; never exposes secrets or raw phones in logs.
   */
  public async dispatchNotificationBatchAsync(
    input: SmsNotificationBatchInput,
  ): Promise<SmsNotificationBatchResult> {
    const adapter = await this.getActiveAdapterAsync();
    if (typeof adapter.sendNotificationBatchAsync === 'function') {
      return adapter.sendNotificationBatchAsync(input);
    }
    this.logger.info('CLUB_LOTTERY_SMS_ADAPTER_PREVIEW_DISPATCH', {
      adapterMode: adapter.mode,
      campaignType: input.campaignType,
      lotteryId: input.lotteryId,
      recipientCount: input.recipientCount,
      sampleMaskedRecipients: input.maskedRecipients.slice(0, 5),
    });
    return {
      ok: true,
      acceptedCount: Math.max(0, Math.floor(input.recipientCount)),
      adapterMode: adapter.mode,
      providerLabel: adapter.providerLabel,
    };
  }
}
