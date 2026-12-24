import {
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Mail,
  ShieldAlert,
  Smartphone,
} from 'lucide-react';
import {
  useEffect,
  useState,
  type ClipboardEvent,
  type FormEvent,
} from 'react';
import type { AppUser } from '../../../../core/domain/auth';
import {
  isValidEmail,
  normalizeEmail,
} from '../../../../core/services/authService';
import {
  normalizeIranianMobile,
  toLatinDigits,
} from '../../../../core/services/phoneNormalizer';
import { Alert, Button, Modal } from '../../../components/ui';
import type { ResourceKey } from '../../../resources/fa';
import { toPersianDigits } from '../../../resources/formatters';
import { getActiveLanguage, t } from '../../../resources/i18n';
import { appContainer } from '../../../services/appContainer';

export interface AddPhoneModalProps {
  open: boolean;
  currentUser: AppUser;
  onClose: () => void;
  onLinked: (normalizedPhone: string) => Promise<void>;
}

export function AddPhoneModal({
  open,
  currentUser,
  onClose,
  onLinked,
}: AddPhoneModalProps) {
  const [step, setStep] = useState<'phone' | 'verify'>('phone');
  const [phoneInput, setPhoneInput] = useState('');
  const [normalizedPhone, setNormalizedPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [resendAvailableAt, setResendAvailableAt] = useState(0);
  const [remainingCooldownSec, setRemainingCooldownSec] = useState(0);
  const [devPreviewCode, setDevPreviewCode] = useState<string | null>(null);
  const [activeMode, setActiveMode] = useState<'mock_local' | 'backend_http'>('mock_local');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setStep('phone');
      setPhoneInput('');
      setNormalizedPhone('');
      setOtpCode('');
      setResendAvailableAt(0);
      setRemainingCooldownSec(0);
      setDevPreviewCode(null);
      setErrorMessage(null);
      setInfoMessage(null);
      setIsSubmitting(false);
    }
  }, [open]);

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

  const formatOtpError = (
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
      const locale = getActiveLanguage() === 'en' ? 'en' : 'fa';
      const [cfg, res] = await Promise.all([
        appContainer.otpAuthService.getConfigAsync(),
        appContainer.otpAuthService.requestBindPhoneOtpAsync(currentUser, normalized, locale),
      ]);
      setActiveMode(cfg.mode);

      if (!res.ok) {
        if (res.errorCode === 'COOLDOWN_ACTIVE' && res.resendAvailableAt) {
          setNormalizedPhone(normalized);
          setResendAvailableAt(res.resendAvailableAt);
          setStep('verify');
        }
        setErrorMessage(
          formatOtpError(res.errorCode, res.messageKey, {
            resendAvailableAt: res.resendAvailableAt,
          }),
        );
        return;
      }

      setNormalizedPhone(normalized);
      setOtpCode('');
      setDevPreviewCode(res.devPreviewCode ?? null);
      setResendAvailableAt(res.resendAvailableAt ?? Date.now() + 60_000);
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

  const handleOtpInputChange = (raw: string) => {
    const cleaned = toLatinDigits(raw).replace(/\D/g, '').slice(0, 6);
    setOtpCode(cleaned);
    setErrorMessage(null);
  };

  const handleOtpPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text');
    const digits = toLatinDigits(pasted).replace(/\D/g, '').slice(0, 6);
    if (digits.length > 0) {
      e.preventDefault();
      setOtpCode(digits);
      setErrorMessage(null);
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
      const res = await appContainer.otpAuthService.verifyAndBindPhoneOtpAsync(
        currentUser,
        normalizedPhone,
        otpCode,
      );

      if (!res.ok) {
        setErrorMessage(
          formatOtpError(res.errorCode, res.messageKey, {
            remainingAttempts: res.remainingAttempts,
            lockedUntil: res.lockedUntil,
          }),
        );
        return;
      }

      await onLinked(normalizedPhone);
      onClose();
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
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('profile.contact.phoneModalTitle')}
      maxWidthClass="max-w-md"
    >
      <div className="space-y-4">
        <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
          {t('profile.contact.phoneModalSubtitle')}
        </p>

        {errorMessage && (
          <Alert
            variant="error"
            message={errorMessage}
            onDismiss={() => setErrorMessage(null)}
          />
        )}

        {step === 'phone' ? (
          <form onSubmit={handlePhoneSubmit} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <label
                htmlFor="profile-add-phone-input"
                className="block text-xs sm:text-sm font-semibold text-[var(--text-primary)]"
              >
                {t('auth47.otp.mobileLabel')}
                <span className="text-[var(--color-error-text)] ms-1" aria-hidden="true">
                  *
                </span>
              </label>
              <div className="relative">
                <input
                  id="profile-add-phone-input"
                  type="tel"
                  dir="ltr"
                  inputMode="tel"
                  autoComplete="tel-national"
                  value={phoneInput}
                  onChange={(e) => {
                    setPhoneInput(e.target.value);
                    setErrorMessage(null);
                  }}
                  placeholder="09123456789"
                  className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-sm font-mono bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] rounded-[var(--radius-control)] transition-colors focus:outline-none focus:border-[var(--brand-primary)] focus:ring-2 focus:ring-[var(--brand-primary)]/20"
                  required
                />
                <Smartphone
                  className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
              </div>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                {t('auth47.otp.mobileHint')}
              </p>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-1">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                disabled={isSubmitting}
                className="w-full sm:w-auto"
              >
                {t('profile.contact.cancelButton')}
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={isSubmitting || phoneInput.trim().length === 0}
                className="w-full sm:w-auto"
              >
                {isSubmitting
                  ? t('auth47.otp.sendingButton')
                  : t('profile.contact.phoneSendButton')}
              </Button>
            </div>
          </form>
        ) : (
          <form onSubmit={(e) => void handleVerifySubmit(e)} className="space-y-4" noValidate>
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

            <div className="flex items-center justify-between gap-3 p-3 rounded-[var(--radius-control)] bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)] text-xs sm:text-sm">
              <span
                dir="ltr"
                className="font-mono font-semibold text-[var(--text-primary)] tabular-nums-strict"
              >
                {toPersianDigits(normalizedPhone)}
              </span>
              <button
                type="button"
                onClick={handleEditPhone}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-primary)] hover:underline underline-offset-4"
              >
                <ArrowRight className="w-3.5 h-3.5 ltr:rotate-180" aria-hidden="true" />
                <span>{t('auth47.otp.editPhone')}</span>
              </button>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="profile-add-phone-otp"
                className="block text-xs sm:text-sm font-semibold text-[var(--text-primary)]"
              >
                {t('auth47.otp.codeLabel')}
                <span className="text-[var(--color-error-text)] ms-1" aria-hidden="true">
                  *
                </span>
              </label>
              <div className="relative">
                <input
                  id="profile-add-phone-otp"
                  type="text"
                  dir="ltr"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => handleOtpInputChange(e.target.value)}
                  onPaste={handleOtpPaste}
                  placeholder="••••••"
                  className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 text-center text-lg font-mono tracking-[0.4em] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] rounded-[var(--radius-control)] transition-colors focus:outline-none focus:border-[var(--brand-primary)] focus:ring-2 focus:ring-[var(--brand-primary)]/20"
                  required
                />
                <KeyRound
                  className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                {t('auth47.otp.codeHint')}
              </p>
            </div>

            <div className="flex items-center justify-between gap-3 text-xs">
              {remainingCooldownSec > 0 ? (
                <span className="text-[var(--text-secondary)] tabular-nums-strict">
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

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-1">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                disabled={isSubmitting}
                className="w-full sm:w-auto"
              >
                {t('profile.contact.cancelButton')}
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={isSubmitting || otpCode.length !== 6}
                startIcon={<CheckCircle2 className="w-4 h-4" />}
                className="w-full sm:w-auto"
              >
                {isSubmitting
                  ? t('auth47.otp.verifyingButton')
                  : t('profile.contact.phoneVerifyButton')}
              </Button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
}

export interface AddEmailModalProps {
  open: boolean;
  currentUser: AppUser;
  onClose: () => void;
  onLinked: (normalizedEmail: string) => Promise<void>;
}

export function AddEmailModal({
  open,
  currentUser,
  onClose,
  onLinked,
}: AddEmailModalProps) {
  const [emailInput, setEmailInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setEmailInput('');
      setErrorMessage(null);
      setIsSubmitting(false);
    }
  }, [open]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmed = emailInput.trim();
    if (!isValidEmail(trimmed)) {
      setErrorMessage(t('auth.error.invalidEmail'));
      return;
    }

    setIsSubmitting(true);
    try {
      const normalized = normalizeEmail(trimmed);
      const res = await appContainer.authService.addEmailToAccount({
        userId: currentUser.id,
        email: normalized,
      });

      if (!res.ok) {
        setErrorMessage(
          t((res.messageKey ?? 'auth.error.invalidEmail') as ResourceKey),
        );
        return;
      }

      await onLinked(normalized);
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('profile.contact.emailModalTitle')}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
        <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
          {t('profile.contact.emailModalSubtitle')}
        </p>

        {errorMessage && (
          <Alert
            variant="error"
            message={errorMessage}
            onDismiss={() => setErrorMessage(null)}
          />
        )}

        <div className="space-y-1.5">
          <label
            htmlFor="profile-add-email-input"
            className="block text-xs sm:text-sm font-semibold text-[var(--text-primary)]"
          >
            {t('profile.contact.emailInputLabel')}
            <span className="text-[var(--color-error-text)] ms-1" aria-hidden="true">
              *
            </span>
          </label>
          <div className="relative">
            <input
              id="profile-add-email-input"
              type="email"
              dir="ltr"
              autoComplete="email"
              value={emailInput}
              onChange={(e) => {
                setEmailInput(e.target.value);
                setErrorMessage(null);
              }}
              placeholder={t('profile.contact.emailInputPlaceholder')}
              className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-sm bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] rounded-[var(--radius-control)] transition-colors focus:outline-none focus:border-[var(--brand-primary)] focus:ring-2 focus:ring-[var(--brand-primary)]/20"
              required
            />
            <Mail
              className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-1">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isSubmitting}
            className="w-full sm:w-auto"
          >
            {t('profile.contact.cancelButton')}
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={isSubmitting || emailInput.trim().length === 0}
            startIcon={<Mail className="w-4 h-4" />}
            className="w-full sm:w-auto"
          >
            {isSubmitting
              ? t('profile.contact.emailSubmittingButton')
              : t('profile.contact.emailSubmitButton')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
