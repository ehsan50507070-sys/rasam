export type SmsOtpAdapterMode = 'mock_local' | 'backend_http';

export type OtpPurpose = 'login' | 'verify_phone';

export type OtpErrorCode =
  | 'INVALID_PHONE'
  | 'COOLDOWN_ACTIVE'
  | 'RATE_LIMITED'
  | 'EXPIRED'
  | 'INVALID_CODE'
  | 'MAX_ATTEMPTS_EXCEEDED'
  | 'PROVIDER_UNAVAILABLE'
  | 'NETWORK_ERROR';

export interface OtpRequestInput {
  phone: string;
  locale: 'fa' | 'en';
  purpose: OtpPurpose;
}

export interface OtpRequestResult {
  ok: boolean;
  errorCode?: OtpErrorCode;
  messageKey?: string;
  /** Normalized Iranian mobile (09xxxxxxxxx) when valid */
  normalizedPhone?: string;
  /** Masked phone for safe UI display (e.g. 0912***6789) */
  maskedPhone?: string;
  /** Seconds until resend becomes available */
  cooldownSeconds?: number;
  /** Epoch ms when resend becomes available (persists countdown across refresh) */
  resendAvailableAt?: number;
  /** Code expiry duration in seconds */
  expiresInSeconds?: number;
  /** Epoch ms when code expires */
  expiresAt?: number;
  /**
   * ONLY populated in `mock_local` adapter mode for frontend testing/training.
   * NEVER populated in `backend_http` mode and NEVER persisted in plain text.
   */
  devPreviewCode?: string;
}

export interface OtpVerifyInput {
  phone: string;
  code: string;
}

export interface OtpVerifyResult {
  ok: boolean;
  errorCode?: OtpErrorCode;
  messageKey?: string;
  normalizedPhone?: string;
  remainingAttempts?: number;
  lockedUntil?: number;
  /** Optional backend session/verification token in `backend_http` mode */
  verifiedToken?: string;
}

export interface SmsOtpHealthStatus {
  ok: boolean;
  mode: SmsOtpAdapterMode;
  message: string;
}

export interface SmsNotificationBatchInput {
  campaignId?: number;
  campaignType: 'lottery_announcement' | 'lottery_result';
  lotteryId: string;
  /** Masked phone previews ONLY (never logged in raw form) */
  maskedRecipients: readonly string[];
  recipientCount: number;
  messageText: string;
}

export interface SmsNotificationBatchResult {
  ok: boolean;
  acceptedCount: number;
  adapterMode: SmsOtpAdapterMode;
  providerLabel: string;
}

/**
 * Standard SMS Provider Port (Hexagonal Architecture).
 * Allows zero-friction switching between local secure mock mode and
 * Chabokan backend HTTP endpoints without modifying any auth or Club UI logic.
 */
export interface SmsOtpAdapter {
  readonly mode: SmsOtpAdapterMode;
  readonly providerLabel: string;
  requestOtp(input: OtpRequestInput): Promise<OtpRequestResult>;
  verifyOtp(input: OtpVerifyInput): Promise<OtpVerifyResult>;
  getHealthStatus(): Promise<SmsOtpHealthStatus>;
  /** Optional bulk/campaign SMS dispatch hook (Part 4-C Club Lottery notifications) */
  sendNotificationBatchAsync?(
    input: SmsNotificationBatchInput,
  ): Promise<SmsNotificationBatchResult>;
}

/**
 * Ephemeral OTP challenge stored ONLY in `otpChallenges` (strictly excluded from `.bak` backups).
 * Plain-text OTP codes are NEVER stored — only salted SHA-256 hashes.
 */
export interface OtpChallengeRecord {
  /** Primary key: normalized Iranian mobile `09xxxxxxxxx` */
  phoneNormalized: string;
  /** Salted SHA-256 hex digest of the OTP code (never plain text!) */
  codeHash: string;
  /** Random cryptographic salt (hex) */
  salt: string;
  /** Epoch ms when challenge expires */
  expiresAt: number;
  /** Epoch ms when resend cooldown ends */
  resendAvailableAt: number;
  /** Failed verification attempts counter */
  attempts: number;
  /** Max allowed verification attempts before lockout (default 5) */
  maxAttempts: number;
  /** Timestamps (epoch ms) of OTP requests within rolling 15-minute window */
  requestTimestamps: number[];
  /** Optional temporary lockout timestamp (epoch ms) after max failed attempts */
  lockedUntil?: number;
}

export interface IOtpChallengeStore {
  getAsync(phoneNormalized: string): Promise<OtpChallengeRecord | null>;
  saveAsync(record: OtpChallengeRecord): Promise<void>;
  deleteAsync(phoneNormalized: string): Promise<void>;
}

/**
 * Non-sensitive SMS OTP adapter configuration (safe for SiteSettings & `.bak`).
 * Real SMS panel API keys/secrets MUST NEVER exist here — they live strictly on the backend server `.env`.
 */
export interface SmsOtpConfig {
  mode: SmsOtpAdapterMode;
  backendBaseUrl: string;
  codeLength: number;
  cooldownSeconds: number;
  ttlSeconds: number;
  maxAttempts: number;
  maxRequestsPer15Min: number;
}

export const SMS_OTP_SETTING_KEYS = {
  MODE: 'SmsOtp.Mode',
  BACKEND_BASE_URL: 'SmsOtp.BackendBaseUrl',
  COOLDOWN_SECONDS: 'SmsOtp.CooldownSeconds',
  TTL_SECONDS: 'SmsOtp.TtlSeconds',
} as const;

export const DEFAULT_SMS_OTP_CONFIG: Readonly<SmsOtpConfig> = Object.freeze({
  mode: 'mock_local',
  backendBaseUrl: '/api/auth/otp',
  codeLength: 6,
  cooldownSeconds: 60,
  ttlSeconds: 120,
  maxAttempts: 5,
  maxRequestsPer15Min: 3,
});
