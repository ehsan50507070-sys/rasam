import {
  DEFAULT_SMS_OTP_CONFIG,
  type OtpErrorCode,
  type OtpRequestInput,
  type OtpRequestResult,
  type OtpVerifyInput,
  type OtpVerifyResult,
  type SmsOtpAdapter,
  type SmsOtpConfig,
  type SmsOtpHealthStatus,
} from '../../core/ports/smsOtpAdapter';
import {
  maskIranianMobile,
  normalizeIranianMobile,
  toLatinDigits,
} from '../../core/services/phoneNormalizer';

const REQUEST_TIMEOUT_MS = 10_000;

/**
 * Validates that a backend SMS OTP base URL is safe:
 * - Relative API path starting with `/api/` (recommended on Chabokan same-origin deployment)
 * - Or explicit `https://` URL (never `javascript:`, `data:`, or arbitrary insecure external `http://`)
 */
export function isValidSmsBackendBaseUrl(raw: string | null | undefined): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 300) return false;
  if (trimmed.startsWith('/api/')) {
    return !trimmed.includes('..') && !/[\s"'<>]/.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

function mapHttpErrorCode(status: number, bodyCode?: string): OtpErrorCode {
  const known: readonly OtpErrorCode[] = [
    'INVALID_PHONE',
    'COOLDOWN_ACTIVE',
    'RATE_LIMITED',
    'EXPIRED',
    'INVALID_CODE',
    'MAX_ATTEMPTS_EXCEEDED',
    'PROVIDER_UNAVAILABLE',
    'NETWORK_ERROR',
  ];
  if (bodyCode && (known as readonly string[]).includes(bodyCode)) {
    return bodyCode as OtpErrorCode;
  }
  if (status === 429) return 'RATE_LIMITED';
  if (status === 400 || status === 401) return 'INVALID_CODE';
  if (status === 410) return 'EXPIRED';
  if (status === 423) return 'MAX_ATTEMPTS_EXCEEDED';
  if (status >= 500) return 'PROVIDER_UNAVAILABLE';
  return 'NETWORK_ERROR';
}

function mapErrorCodeToMessageKey(code: OtpErrorCode): string {
  switch (code) {
    case 'INVALID_PHONE':
      return 'auth47.otp.error.invalidPhone';
    case 'COOLDOWN_ACTIVE':
      return 'auth47.otp.error.cooldownActive';
    case 'RATE_LIMITED':
      return 'auth47.otp.error.rateLimited';
    case 'EXPIRED':
      return 'auth47.otp.error.expired';
    case 'INVALID_CODE':
      return 'auth47.otp.error.invalidCode';
    case 'MAX_ATTEMPTS_EXCEEDED':
      return 'auth47.otp.error.maxAttempts';
    case 'PROVIDER_UNAVAILABLE':
      return 'auth47.otp.error.providerUnavailable';
    default:
      return 'auth47.otp.error.networkError';
  }
}

/**
 * Production-ready Backend HTTP SMS OTP Adapter for Chabokan deployment.
 * Calls `/api/auth/otp/request` and `/api/auth/otp/verify` with a 10s AbortController timeout.
 * Zero SMS provider secrets or API keys exist in the browser — they live exclusively in server `.env`.
 */
export class BackendHttpSmsOtpAdapter implements SmsOtpAdapter {
  public readonly mode = 'backend_http' as const;
  public readonly providerLabel = 'سرور بک‌اند چابکان (Backend HTTP)';

  private readonly getConfig: () => SmsOtpConfig;
  private readonly fetchImpl: typeof fetch;

  constructor(deps?: {
    getConfig?: () => SmsOtpConfig;
    fetchImpl?: typeof fetch;
  }) {
    this.getConfig = deps?.getConfig ?? (() => ({ ...DEFAULT_SMS_OTP_CONFIG, mode: 'backend_http' }));
    this.fetchImpl = deps?.fetchImpl ?? ((...args) => fetch(...args));
  }

  private async postJsonWithTimeout(
    url: string,
    payload: Record<string, unknown>,
  ): Promise<{ ok: boolean; status: number; body: Record<string, unknown> } | { networkError: true }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await this.fetchImpl(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      let body: Record<string, unknown> = {};
      try {
        body = (await response.json()) as Record<string, unknown>;
      } catch {
        body = {};
      }
      return { ok: response.ok, status: response.status, body };
    } catch {
      return { networkError: true };
    } finally {
      clearTimeout(timer);
    }
  }

  public async requestOtp(input: OtpRequestInput): Promise<OtpRequestResult> {
    const normalizedPhone = normalizeIranianMobile(input.phone);
    if (!normalizedPhone) {
      return {
        ok: false,
        errorCode: 'INVALID_PHONE',
        messageKey: 'auth47.otp.error.invalidPhone',
      };
    }

    const baseUrl = this.getConfig().backendBaseUrl;
    if (!isValidSmsBackendBaseUrl(baseUrl)) {
      return {
        ok: false,
        errorCode: 'PROVIDER_UNAVAILABLE',
        messageKey: 'auth47.otp.error.providerUnavailable',
      };
    }

    const endpoint = `${normalizeBaseUrl(baseUrl)}/request`;
    const res = await this.postJsonWithTimeout(endpoint, {
      phone: normalizedPhone,
      locale: input.locale,
      purpose: input.purpose,
    });

    if ('networkError' in res) {
      return {
        ok: false,
        errorCode: 'NETWORK_ERROR',
        messageKey: 'auth47.otp.error.networkError',
        normalizedPhone,
        maskedPhone: maskIranianMobile(normalizedPhone),
      };
    }

    if (!res.ok) {
      const errorCode = mapHttpErrorCode(
        res.status,
        typeof res.body.errorCode === 'string' ? res.body.errorCode : undefined,
      );
      return {
        ok: false,
        errorCode,
        messageKey: mapErrorCodeToMessageKey(errorCode),
        normalizedPhone,
        maskedPhone: maskIranianMobile(normalizedPhone),
        cooldownSeconds:
          typeof res.body.cooldownSeconds === 'number' ? res.body.cooldownSeconds : undefined,
      };
    }

    const cooldownSec =
      typeof res.body.cooldownSeconds === 'number'
        ? res.body.cooldownSeconds
        : this.getConfig().cooldownSeconds;
    const ttlSec =
      typeof res.body.expiresInSeconds === 'number'
        ? res.body.expiresInSeconds
        : this.getConfig().ttlSeconds;
    const nowMs = Date.now();

    return {
      ok: true,
      normalizedPhone,
      maskedPhone: maskIranianMobile(normalizedPhone),
      cooldownSeconds: cooldownSec,
      resendAvailableAt: nowMs + cooldownSec * 1000,
      expiresInSeconds: ttlSec,
      expiresAt: nowMs + ttlSec * 1000,
      // NEVER returns devPreviewCode in backend_http mode
    };
  }

  public async verifyOtp(input: OtpVerifyInput): Promise<OtpVerifyResult> {
    const normalizedPhone = normalizeIranianMobile(input.phone);
    if (!normalizedPhone) {
      return {
        ok: false,
        errorCode: 'INVALID_PHONE',
        messageKey: 'auth47.otp.error.invalidPhone',
      };
    }

    const cleanCode = toLatinDigits(input.code).replace(/\s+/g, '').trim();
    if (!/^\d{4,8}$/.test(cleanCode)) {
      return {
        ok: false,
        errorCode: 'INVALID_CODE',
        messageKey: 'auth47.otp.error.invalidCode',
        normalizedPhone,
      };
    }

    const baseUrl = this.getConfig().backendBaseUrl;
    if (!isValidSmsBackendBaseUrl(baseUrl)) {
      return {
        ok: false,
        errorCode: 'PROVIDER_UNAVAILABLE',
        messageKey: 'auth47.otp.error.providerUnavailable',
      };
    }

    const endpoint = `${normalizeBaseUrl(baseUrl)}/verify`;
    const res = await this.postJsonWithTimeout(endpoint, {
      phone: normalizedPhone,
      code: cleanCode,
    });

    if ('networkError' in res) {
      return {
        ok: false,
        errorCode: 'NETWORK_ERROR',
        messageKey: 'auth47.otp.error.networkError',
        normalizedPhone,
      };
    }

    if (!res.ok) {
      const errorCode = mapHttpErrorCode(
        res.status,
        typeof res.body.errorCode === 'string' ? res.body.errorCode : undefined,
      );
      return {
        ok: false,
        errorCode,
        messageKey: mapErrorCodeToMessageKey(errorCode),
        normalizedPhone,
        remainingAttempts:
          typeof res.body.remainingAttempts === 'number'
            ? res.body.remainingAttempts
            : undefined,
      };
    }

    return {
      ok: true,
      normalizedPhone,
      verifiedToken:
        typeof res.body.verifiedToken === 'string' ? res.body.verifiedToken : undefined,
    };
  }

  public async getHealthStatus(): Promise<SmsOtpHealthStatus> {
    const baseUrl = this.getConfig().backendBaseUrl;
    if (!isValidSmsBackendBaseUrl(baseUrl)) {
      return {
        ok: false,
        mode: 'backend_http',
        message: 'نشانی Endpoint سرور معتبر نیست (باید با https:// یا /api/ شروع شود).',
      };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await this.fetchImpl(`${normalizeBaseUrl(baseUrl)}/health`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (res.ok) {
        return {
          ok: true,
          mode: 'backend_http',
          message: 'اتصال به سرویس پیامک سرور بک‌اند با موفقیت تأیید شد.',
        };
      }
      return {
        ok: false,
        mode: 'backend_http',
        message: `پاسخ غیرمنتظره از سرور پیامک (کد وضعیت ${res.status}).`,
      };
    } catch {
      return {
        ok: false,
        mode: 'backend_http',
        message: 'سرور بک‌اند پیامک در دسترس نیست یا هنوز راه‌اندازی نشده است.',
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
