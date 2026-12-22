import type { IClock } from '../../core/abstractions/IClock';
import type { ILogger } from '../../core/abstractions/ILogger';
import {
  DEFAULT_SMS_OTP_CONFIG,
  type IOtpChallengeStore,
  type OtpChallengeRecord,
  type OtpRequestInput,
  type OtpRequestResult,
  type OtpVerifyInput,
  type OtpVerifyResult,
  type SmsNotificationBatchInput,
  type SmsNotificationBatchResult,
  type SmsOtpAdapter,
  type SmsOtpConfig,
  type SmsOtpHealthStatus,
} from '../../core/ports/smsOtpAdapter';
import {
  maskIranianMobile,
  normalizeIranianMobile,
  toLatinDigits,
} from '../../core/services/phoneNormalizer';

const ROLLING_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const LOCKOUT_DURATION_MS = 5 * 60 * 1000; // 5 minutes after max failed attempts

const utf8Encoder = new TextEncoder();

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

/**
 * Pure-JS RFC 6234 SHA-256 fallback ONLY for runtimes without WebCrypto `crypto.subtle`.
 */
function sha256FallbackHex(input: string): string {
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const msg = utf8Encoder.encode(input);
  const bitLen = msg.length * 8;
  const paddedLen = Math.ceil((msg.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(msg);
  padded[msg.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;
  const W = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      W[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
      const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }
    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((v) => v.toString(16).padStart(8, '0'))
    .join('');
}

export async function hashOtpCodeWithSalt(code: string, salt: string): Promise<string> {
  const payload = `rassam-otp-v1:${salt}:${code}`;
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.subtle) {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', utf8Encoder.encode(payload));
    return bytesToHex(new Uint8Array(digest));
  }
  return sha256FallbackHex(payload);
}

function generateCryptoSaltHex(byteLength = 16): string {
  const buf = new Uint8Array(byteLength);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(buf);
    return bytesToHex(buf);
  }
  throw new Error('Cryptographically secure random source (crypto.getRandomValues) is required');
}

/**
 * Generates an unbiased cryptographic N-digit numeric OTP using `crypto.getRandomValues` (NEVER Math.random).
 */
export function generateCryptoOtpCode(length = 6): string {
  if (typeof globalThis === 'undefined' || !globalThis.crypto?.getRandomValues) {
    throw new Error('Cryptographically secure random source (crypto.getRandomValues) is required');
  }
  const safeLen = Math.max(4, Math.min(8, Math.floor(length)));
  const minVal = 10 ** (safeLen - 1);
  const range = 9 * minVal;
  const maxUnbiased = Math.floor(0x100000000 / range) * range;
  const buf = new Uint32Array(1);
  let raw = 0;
  do {
    globalThis.crypto.getRandomValues(buf);
    raw = buf[0];
  } while (raw >= maxUnbiased);
  return String(minVal + (raw % range));
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Secure Local Mock SMS OTP Adapter (Stage 47).
 * - Generates codes with `crypto.getRandomValues`
 * - Stores ONLY salted SHA-256 hashes (NEVER plain text) in `otpChallenges`
 * - Enforces resend cooldown, 3 req / 15 min rate limit, 120s TTL, 5 max attempts lockout, and single-use replay invalidation
 */
export class MockLocalSmsOtpAdapter implements SmsOtpAdapter {
  public readonly mode = 'mock_local' as const;
  public readonly providerLabel = 'شبیه‌ساز محلی امن (Mock Local)';

  private readonly challengeStore: IOtpChallengeStore;
  private readonly clock: IClock;
  private readonly logger: ILogger;
  private readonly getConfig: () => SmsOtpConfig;

  constructor(deps: {
    challengeStore: IOtpChallengeStore;
    clock: IClock;
    logger: ILogger;
    getConfig?: () => SmsOtpConfig;
  }) {
    this.challengeStore = deps.challengeStore;
    this.clock = deps.clock;
    this.logger = deps.logger;
    this.getConfig = deps.getConfig ?? (() => ({ ...DEFAULT_SMS_OTP_CONFIG }));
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

    const cfg = this.getConfig();
    const nowMs = this.clock.now().getTime();
    const existing = await this.challengeStore.getAsync(normalizedPhone);

    // 1. Check active lockout after repeated failed attempts
    if (existing?.lockedUntil && existing.lockedUntil > nowMs) {
      const remainingSec = Math.max(1, Math.ceil((existing.lockedUntil - nowMs) / 1000));
      return {
        ok: false,
        errorCode: 'MAX_ATTEMPTS_EXCEEDED',
        messageKey: 'auth47.otp.error.maxAttempts',
        normalizedPhone,
        maskedPhone: maskIranianMobile(normalizedPhone),
        cooldownSeconds: remainingSec,
        resendAvailableAt: existing.lockedUntil,
      };
    }

    // 2. Check resend cooldown
    if (existing && existing.resendAvailableAt > nowMs) {
      const remainingSec = Math.max(1, Math.ceil((existing.resendAvailableAt - nowMs) / 1000));
      return {
        ok: false,
        errorCode: 'COOLDOWN_ACTIVE',
        messageKey: 'auth47.otp.error.cooldownActive',
        normalizedPhone,
        maskedPhone: maskIranianMobile(normalizedPhone),
        cooldownSeconds: remainingSec,
        resendAvailableAt: existing.resendAvailableAt,
      };
    }

    // 3. Check rolling 15-minute window rate limit (max 3 requests)
    const recentRequests = (existing?.requestTimestamps ?? []).filter(
      (ts) => nowMs - ts < ROLLING_WINDOW_MS,
    );
    const maxReqs = Math.max(1, cfg.maxRequestsPer15Min || DEFAULT_SMS_OTP_CONFIG.maxRequestsPer15Min);
    if (recentRequests.length >= maxReqs) {
      const oldestTs = Math.min(...recentRequests);
      const waitSec = Math.max(1, Math.ceil((oldestTs + ROLLING_WINDOW_MS - nowMs) / 1000));
      return {
        ok: false,
        errorCode: 'RATE_LIMITED',
        messageKey: 'auth47.otp.error.rateLimited',
        normalizedPhone,
        maskedPhone: maskIranianMobile(normalizedPhone),
        cooldownSeconds: waitSec,
        resendAvailableAt: oldestTs + ROLLING_WINDOW_MS,
      };
    }

    // 4. Generate cryptographic OTP & salted SHA-256 hash (plain-text code is NEVER stored)
    const codeLength = Math.max(4, Math.min(8, cfg.codeLength || DEFAULT_SMS_OTP_CONFIG.codeLength));
    const cooldownSec = Math.max(10, Math.min(600, cfg.cooldownSeconds || DEFAULT_SMS_OTP_CONFIG.cooldownSeconds));
    const ttlSec = Math.max(30, Math.min(600, cfg.ttlSeconds || DEFAULT_SMS_OTP_CONFIG.ttlSeconds));
    const maxAttempts = Math.max(1, Math.min(10, cfg.maxAttempts || DEFAULT_SMS_OTP_CONFIG.maxAttempts));

    const rawCode = generateCryptoOtpCode(codeLength);
    const salt = generateCryptoSaltHex(16);
    const codeHash = await hashOtpCodeWithSalt(rawCode, salt);
    const expiresAt = nowMs + ttlSec * 1000;
    const resendAvailableAt = nowMs + cooldownSec * 1000;

    const challenge: OtpChallengeRecord = {
      phoneNormalized: normalizedPhone,
      codeHash,
      salt,
      expiresAt,
      resendAvailableAt,
      attempts: 0,
      maxAttempts,
      requestTimestamps: [...recentRequests, nowMs],
    };

    await this.challengeStore.saveAsync(challenge);

    this.logger.info('SMS_OTP_MOCK_REQUESTED', {
      maskedPhone: maskIranianMobile(normalizedPhone),
      purpose: input.purpose,
      locale: input.locale,
      ttlSec,
    });

    return {
      ok: true,
      normalizedPhone,
      maskedPhone: maskIranianMobile(normalizedPhone),
      cooldownSeconds: cooldownSec,
      resendAvailableAt,
      expiresInSeconds: ttlSec,
      expiresAt,
      // Returned ONLY in mock_local mode for local preview/training; never persisted
      devPreviewCode: rawCode,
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

    const nowMs = this.clock.now().getTime();
    const challenge = await this.challengeStore.getAsync(normalizedPhone);
    if (!challenge) {
      return {
        ok: false,
        errorCode: 'EXPIRED',
        messageKey: 'auth47.otp.error.expired',
        normalizedPhone,
      };
    }

    if (challenge.lockedUntil && challenge.lockedUntil > nowMs) {
      return {
        ok: false,
        errorCode: 'MAX_ATTEMPTS_EXCEEDED',
        messageKey: 'auth47.otp.error.maxAttempts',
        normalizedPhone,
        remainingAttempts: 0,
        lockedUntil: challenge.lockedUntil,
      };
    }

    if (!challenge.codeHash || challenge.expiresAt <= nowMs) {
      return {
        ok: false,
        errorCode: 'EXPIRED',
        messageKey: 'auth47.otp.error.expired',
        normalizedPhone,
      };
    }

    const candidateHash = await hashOtpCodeWithSalt(cleanCode, challenge.salt);
    if (!timingSafeEqualHex(candidateHash, challenge.codeHash)) {
      const nextAttempts = challenge.attempts + 1;
      const reachedLimit = nextAttempts >= challenge.maxAttempts;
      const lockedUntil = reachedLimit ? nowMs + LOCKOUT_DURATION_MS : undefined;

      await this.challengeStore.saveAsync({
        ...challenge,
        attempts: nextAttempts,
        // Immediately invalidate codeHash once max attempts are exhausted
        codeHash: reachedLimit ? '' : challenge.codeHash,
        expiresAt: reachedLimit ? nowMs : challenge.expiresAt,
        lockedUntil,
      });

      return {
        ok: false,
        errorCode: reachedLimit ? 'MAX_ATTEMPTS_EXCEEDED' : 'INVALID_CODE',
        messageKey: reachedLimit
          ? 'auth47.otp.error.maxAttempts'
          : 'auth47.otp.error.invalidCode',
        normalizedPhone,
        remainingAttempts: Math.max(0, challenge.maxAttempts - nextAttempts),
        lockedUntil,
      };
    }

    // Single-use invariant: immediately delete challenge to prevent Replay Attacks
    await this.challengeStore.deleteAsync(normalizedPhone);

    this.logger.info('SMS_OTP_MOCK_VERIFIED', {
      maskedPhone: maskIranianMobile(normalizedPhone),
    });

    return {
      ok: true,
      normalizedPhone,
    };
  }

  public async getHealthStatus(): Promise<SmsOtpHealthStatus> {
    return {
      ok: true,
      mode: 'mock_local',
      message: 'شبیه‌ساز محلی امن آماده است (بدون نیاز به کلید API، کدها به‌صورت SHA-256 نمک‌دار نگهداری می‌شوند).',
    };
  }

  public async sendNotificationBatchAsync(
    input: SmsNotificationBatchInput,
  ): Promise<SmsNotificationBatchResult> {
    this.logger.info('CLUB_LOTTERY_SMS_MOCK_DISPATCHED', {
      campaignType: input.campaignType,
      lotteryId: input.lotteryId,
      recipientCount: input.recipientCount,
      sampleMaskedRecipients: input.maskedRecipients.slice(0, 5),
      messageLength: input.messageText.length,
    });
    return {
      ok: true,
      acceptedCount: Math.max(0, Math.floor(input.recipientCount)),
      adapterMode: this.mode,
      providerLabel: this.providerLabel,
    };
  }
}
