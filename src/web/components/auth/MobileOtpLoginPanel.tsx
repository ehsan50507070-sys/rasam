import { ArrowRight, CheckCircle2, KeyRound, ShieldAlert, Smartphone } from 'lucide-react';
import { useEffect, useState, type ClipboardEvent, type FormEvent } from 'react';
import {
  normalizeIranianMobile,
  toLatinDigits,
} from '../../../core/services/phoneNormalizer';
import { useAuth } from '../../auth/AuthContext';
import { toPersianDigits } from '../../resources/formatters';
import type { ResourceKey } from '../../resources/fa';
import { t } from '../../resources/i18n';
import { navigateToHash } from '../../router/HashRouter';
import { appContainer } from '../../services/appContainer';
import { Alert, Button } from '../ui';

const OTP_UI_STATE_STORAGE_KEY = 'rassam_stage47_otp_ui_v1';

interface StoredOtpUiState {
  mobile: string;
  resendAvailableAt: number;
  expiresAt: number;
  mode: 'mock_local' | 'backend_http';
}

function readStoredOtpUiState(): StoredOtpUiState | null {
  if (typeof window === 'undefined' || !window.sessionStorage) return null;
  try {
    const raw = window.sessionStorage.getItem(OTP_UI_STATE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredOtpUiState>;
    if (
      typeof parsed.mobile !== 'string' ||
      typeof parsed.resendAvailableAt !== 'number' ||
      typeof parsed.expiresAt !== 'number'
    ) {
      return null;
    }
    if (Date.now() > parsed.expiresAt) {
      window.sessionStorage.removeItem(OTP_UI_STATE_STORAGE_KEY);
      return null;
    }
    return {
      mobile: parsed.mobile,
      resendAvailableAt: parsed.resendAvailableAt,
      expiresAt: parsed.expiresAt,
      mode: parsed.mode === 'backend_http' ? 'backend_http' : 'mock_local',
    };
  } catch {
    return null;
  }
}

function writeStoredOtpUiState(state: StoredOtpUiState | null): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    if (!state) {
      window.sessionStorage.removeItem(OTP_UI_STATE_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(OTP_UI_STATE_STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export interface MobileOtpLoginPanelProps {
  returnUrl: string | null;
}

export function MobileOtpLoginPanel({ returnUrl }: MobileOtpLoginPanelProps) {
  const { refreshAuthState } = useAuth();

  const initialRestored = readStoredOtpUiState();
  const [step, setStep] = useState<'phone' | 'verify'>(initialRestored ? 'verify' : 'phone');
  const [phoneInput, setPhoneInput] = useState<string>(initialRestored?.mobile ?? '');
  const [normalizedPhone, setNormalizedPhone] = useState<string>(initialRestored?.mobile ?? '');
  const [otpCode, setOtpCode] = useState<string>('');
  const [resendAvailableAt, setResendAvailableAt] = useState<number>(
    initialRestored?.resendAvailableAt ?? 0,
  );
  const [remainingCooldownSec, setRemainingCooldownSec] = useState<number>(() =>
    initialRestored
      ? Math.max(0, Math.ceil((initialRestored.resendAvailableAt - Date.now()) / 1000))
      : 0,
  );
  const [devPreviewCode, setDevPreviewCode] = useState<string | null>(null);
  const [activeMode, setActiveMode] = useState<'mock_local' | 'backend_http'>(
    initialRestored?.mode ?? 'mock_local',
  );
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  useEffect(() => {
    if (resendAvailableAt <= Date.now()) {
      setRemainingCooldownSec(0);
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.ceil((resendAvailableAt - Date.now()) / 1000));
      setRemainingCooldownSec(rem);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [resendAvailableAt]);

  const formatStage47OtpError = (
    errorCode: string | undefined,
    messageKey: string | undefined,
    opts?: {
      resendAvailableAt?: number;
      remainingAttempts?: number;
      lockedUntil?: number;
    },
  ): string => {
    if (errorCode === 'COOLDOWN_ACTIVE' && opts?.resendAvailableAt) {
      const sec = Math.max(1, Math.ceil((opts.resendAvailableAt - Date.now()) / 1000));
      return t('auth47.otp.error.cooldown', { seconds: toPersianDigits(sec) });
    }
    if (errorCode === 'MAX_ATTEMPTS_EXCEEDED' && opts?.lockedUntil) {
      const min = Math.max(1, Math.ceil((opts.lockedUntil - Date.now()) / 60000));
      return t('auth47.otp.error.lockedOut', { minutes: toPersianDigits(min) });
    }
    if (errorCode === 'INVALID_CODE' && typeof opts?.remainingAttempts === 'number') {
      return t('auth47.otp.error.invalidCodeAttempts', {
        remaining: toPersianDigits(opts.remainingAttempts),
      });
    }
    return t((messageKey ?? 'auth47.otp.error.generic') as ResourceKey);
  };

  const handleRequestOtp = async (mobileToUse: string) => {
    setErrorMessage(null);
    setInfoMessage(null);

    const normalized = normalizeIranianMobile(mobileToUse);
    if (!normalized) {
      setErrorMessage(t('auth47.otp.error.invalidMobile'));
      return;
    }

    setIsSubmitting(true);
    try {
      const [cfg, res] = await Promise.all([
        appContainer.otpAuthService.getConfigAsync(),
        appContainer.otpAuthService.requestLoginOtpAsync(normalized),
      ]);
      setActiveMode(cfg.mode);

      if (!res.ok) {
        if (res.errorCode === 'COOLDOWN_ACTIVE' && res.resendAvailableAt) {
          setNormalizedPhone(normalized);
          setResendAvailableAt(res.resendAvailableAt);
          setStep('verify');
        }
        setErrorMessage(
          formatStage47OtpError(res.errorCode, res.messageKey, {
            resendAvailableAt: res.resendAvailableAt,
          }),
        );
        return;
      }

      setNormalizedPhone(normalized);
      setOtpCode('');
      setDevPreviewCode(res.devPreviewCode ?? null);
      const nextResendAt = res.resendAvailableAt ?? Date.now() + 60_000;
      const nextExpiresAt = res.expiresAt ?? Date.now() + 120_000;
      setResendAvailableAt(nextResendAt);
      writeStoredOtpUiState({
        mobile: normalized,
        resendAvailableAt: nextResendAt,
        expiresAt: nextExpiresAt,
        mode: cfg.mode,
      });
      setInfoMessage(
        t('auth47.otp.sentSuccess', { phone: toPersianDigits(normalized) }),
      );
      setStep('verify');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePhoneSubmit = (e: FormEvent) => {
    e.preventDefault();
    void handleRequestOtp(phoneInput);
  };

  const handleOtpCodeInputChange = (raw: string) => {
    const cleaned = toLatinDigits(raw).replace(/\D/g, '').slice(0, 6);
    setOtpCode(cleaned);
  };

  const handleOtpPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text');
    const digits = toLatinDigits(pasted).replace(/\D/g, '').slice(0, 6);
    if (digits.length > 0) {
      e.preventDefault();
      setOtpCode(digits);
    }
  };

  const handleVerifySubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    if (otpCode.length !== 6) {
      setErrorMessage(t('auth47.otp.error.codeLength'));
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await appContainer.otpAuthService.verifyAndLoginWithOtpAsync(
        normalizedPhone,
        otpCode,
        returnUrl,
      );

      if (!res.ok) {
        setErrorMessage(
          formatStage47OtpError(res.errorCode, res.messageKey, {
            remainingAttempts: res.remainingAttempts,
            lockedUntil: res.lockedUntil,
          }),
        );
        return;
      }

      writeStoredOtpUiState(null);
      setDevPreviewCode(null);
      await refreshAuthState();
      navigateToHash(res.redirectTo ?? '/');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditPhone = () => {
    setStep('phone');
    setOtpCode('');
    setErrorMessage(null);
    setInfoMessage(null);
    setDevPreviewCode(null);
    writeStoredOtpUiState(null);
  };

  if (step === 'phone') {
    return (
      <form onSubmit={handlePhoneSubmit} className="space-y-4" noValidate>
        {errorMessage && <Alert variant="error" message={errorMessage} />}

        <div className="space-y-1.5">
          <label
            htmlFor="stage47-otp-mobile"
            className="block text-xs sm:text-sm font-semibold text-[var(--color-text)]"
          >
            {t('auth47.otp.mobileLabel')}
          </label>
          <div className="relative">
            <input
              id="stage47-otp-mobile"
              type="tel"
              dir="ltr"
              inputMode="tel"
              autoComplete="tel-national"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="09123456789"
              className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-sm font-mono bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] rounded-[var(--radius-control)] transition-colors focus:outline-none focus:border-[var(--brand-primary)] focus:ring-2 focus:ring-[var(--brand-primary)]/20"
              required
            />
            <Smartphone
              className="w-4 h-4 text-[var(--color-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
          </div>
          <p className="text-xs text-[var(--color-muted)] leading-relaxed">
            {t('auth47.otp.mobileHint')}
          </p>
        </div>

        <Button type="submit" variant="primary" fullWidth disabled={isSubmitting}>
          {isSubmitting ? t('auth47.otp.sendingButton') : t('auth47.otp.sendButton')}
        </Button>
      </form>
    );
  }

  return (
    <form onSubmit={(e) => void handleVerifySubmit(e)} className="space-y-4" noValidate>
      {errorMessage && <Alert variant="error" message={errorMessage} />}
      {infoMessage && <Alert variant="info" message={infoMessage} />}

      {devPreviewCode && activeMode === 'mock_local' && (
        <div
          role="status"
          className="rounded-[12px] border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] p-3.5 space-y-1.5"
        >
          <div className="flex items-center gap-2 text-xs font-bold text-[var(--color-warning-text)]">
            <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('auth47.otp.devPreviewTitle')}</span>
          </div>
          <p className="text-xs text-[var(--text-primary)] leading-relaxed">
            {t('auth47.otp.devPreviewDesc')}:{' '}
            <code
              dir="ltr"
              className="inline-block font-mono text-sm font-extrabold tracking-widest px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--brand-primary)]"
            >
              {devPreviewCode}
            </code>
          </p>
        </div>
      )}

      <div className="flex items-center justify-between gap-3 p-3 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] text-xs sm:text-sm">
        <span dir="ltr" className="font-mono font-semibold text-[var(--color-text)] tabular-nums-strict">
          {toPersianDigits(normalizedPhone)}
        </span>
        <button
          type="button"
          onClick={handleEditPhone}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-primary)] hover:underline underline-offset-4"
        >
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{t('auth47.otp.editPhone')}</span>
        </button>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="stage47-otp-code"
          className="block text-xs sm:text-sm font-semibold text-[var(--color-text)]"
        >
          {t('auth47.otp.codeLabel')}
        </label>
        <div className="relative">
          <input
            id="stage47-otp-code"
            type="text"
            dir="ltr"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={otpCode}
            onChange={(e) => handleOtpCodeInputChange(e.target.value)}
            onPaste={handleOtpPaste}
            placeholder="••••••"
            className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 text-center text-lg font-mono tracking-[0.4em] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] rounded-[var(--radius-control)] transition-colors focus:outline-none focus:border-[var(--brand-primary)] focus:ring-2 focus:ring-[var(--brand-primary)]/20"
            required
          />
          <KeyRound
            className="w-4 h-4 text-[var(--color-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
        </div>
        <p className="text-xs text-[var(--color-muted)]">{t('auth47.otp.codeHint')}</p>
      </div>

      <Button
        type="submit"
        variant="primary"
        fullWidth
        disabled={isSubmitting || otpCode.length !== 6}
        startIcon={<CheckCircle2 className="w-4 h-4" />}
      >
        {isSubmitting ? t('auth47.otp.verifyingButton') : t('auth47.otp.verifyButton')}
      </Button>

      <div className="flex items-center justify-between gap-3 pt-1 text-xs">
        {remainingCooldownSec > 0 ? (
          <span className="text-[var(--color-muted)] tabular-nums-strict">
            {t('auth47.otp.resendCountdown', {
              seconds: toPersianDigits(remainingCooldownSec),
            })}
          </span>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleRequestOtp(normalizedPhone)}
            disabled={isSubmitting}
          >
            {t('auth47.otp.resendButton')}
          </Button>
        )}
      </div>
    </form>
  );
}
