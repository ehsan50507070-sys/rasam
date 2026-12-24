import {
  Activity,
  CheckCircle2,
  MessageSquareCode,
  Save,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  DEFAULT_SMS_OTP_CONFIG,
  type SmsOtpAdapterMode,
  type SmsOtpConfig,
  type SmsOtpHealthStatus,
} from '../../../core/ports/smsOtpAdapter';
import { useAuth } from '../../auth/AuthContext';
import { Alert, Button, FormField, Tag } from '../../components/ui';
import { toPersianDigits } from '../../resources/formatters';
import type { ResourceKey } from '../../resources/fa';
import { t } from '../../resources/i18n';
import { appContainer } from '../../services/appContainer';

export function AdminSmsOtpSettingsPanel() {
  const { currentUser } = useAuth();
  const [config, setConfig] = useState<SmsOtpConfig>({ ...DEFAULT_SMS_OTP_CONFIG });
  const [cooldownInput, setCooldownInput] = useState<string>(
    String(DEFAULT_SMS_OTP_CONFIG.cooldownSeconds),
  );
  const [ttlInput, setTtlInput] = useState<string>(String(DEFAULT_SMS_OTP_CONFIG.ttlSeconds));
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isCheckingHealth, setIsCheckingHealth] = useState<boolean>(false);
  const [healthStatus, setHealthStatus] = useState<SmsOtpHealthStatus | null>(null);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);

  const loadConfig = useCallback(async () => {
    setIsLoading(true);
    try {
      const loaded = await appContainer.otpAuthService.getConfigAsync();
      setConfig(loaded);
      setCooldownInput(String(loaded.cooldownSeconds));
      setTtlInput(String(loaded.ttlSeconds));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    setFeedback(null);
    setIsSaving(true);
    try {
      const res = await appContainer.otpAuthService.updateConfigAsync(currentUser, {
        mode: config.mode,
        backendBaseUrl: config.backendBaseUrl.trim(),
        cooldownSeconds: Number(cooldownInput),
        ttlSeconds: Number(ttlInput),
      });

      if (!res.ok || !res.config) {
        setFeedback({
          variant: 'error',
          message: t((res.messageKey ?? 'admin.settings.smsOtp.saveError') as ResourceKey),
        });
        return;
      }

      setConfig(res.config);
      setCooldownInput(String(res.config.cooldownSeconds));
      setTtlInput(String(res.config.ttlSeconds));
      setHealthStatus(null);
      setFeedback({
        variant: 'success',
        message: t('admin.settings.smsOtp.saveSuccess'),
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleCheckHealth = async () => {
    setIsCheckingHealth(true);
    setFeedback(null);
    try {
      const status = await appContainer.otpAuthService.checkActiveAdapterHealthAsync();
      setHealthStatus(status);
    } finally {
      setIsCheckingHealth(false);
    }
  };

  return (
    <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--color-border)]">
        <div className="space-y-1 min-w-0">
          <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)] flex items-center gap-2">
            <MessageSquareCode className="w-5 h-5 text-[var(--color-primary)] shrink-0" aria-hidden="true" />
            <span>{t('admin.settings.smsOtp.title')}</span>
          </h2>
          <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
            {t('admin.settings.smsOtp.subtitle')}
          </p>
        </div>

        <Tag
          label={
            config.mode === 'backend_http'
              ? t('admin.settings.smsOtp.badgeBackend')
              : t('admin.settings.smsOtp.badgeMock')
          }
          variant={config.mode === 'backend_http' ? 'success' : 'neutral'}
        />
      </div>

      {/* Security Policy Reminder */}
      <div
        role="note"
        className="flex items-start gap-2.5 p-3.5 rounded-[var(--radius-control)] bg-[var(--color-success-bg)] border border-[var(--color-success-border)] text-xs text-[var(--color-success-text)] leading-relaxed"
      >
        <ShieldCheck className="w-4 h-4 text-[var(--color-success-text)] shrink-0 mt-0.5" aria-hidden="true" />
        <p>{t('admin.settings.smsOtp.securityNotice')}</p>
      </div>

      {feedback && (
        <Alert
          variant={feedback.variant}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      )}

      {isLoading ? (
        <p className="text-xs text-[var(--color-muted)]">{t('common.loading')}</p>
      ) : (
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField
              id="sms-otp-adapter-mode"
              kind="select"
              label={t('admin.settings.smsOtp.modeLabel')}
              value={config.mode}
              onChange={(val) =>
                setConfig((prev) => ({
                  ...prev,
                  mode: (val === 'backend_http' ? 'backend_http' : 'mock_local') as SmsOtpAdapterMode,
                }))
              }
              options={[
                {
                  value: 'mock_local',
                  label: t('admin.settings.smsOtp.modeMockOption'),
                },
                {
                  value: 'backend_http',
                  label: t('admin.settings.smsOtp.modeBackendOption'),
                },
              ]}
              hint={t('admin.settings.smsOtp.modeHint')}
            />

            <FormField
              id="sms-otp-backend-url"
              label={t('admin.settings.smsOtp.endpointLabel')}
              value={config.backendBaseUrl}
              onChange={(val) => setConfig((prev) => ({ ...prev, backendBaseUrl: val }))}
              placeholder="https://api.rassam.ir/api/auth/otp"
              hint={t('admin.settings.smsOtp.endpointHint')}
            />

            <FormField
              id="sms-otp-cooldown"
              label={t('admin.settings.smsOtp.cooldownLabel')}
              value={cooldownInput}
              onChange={setCooldownInput}
              hint={t('admin.settings.smsOtp.cooldownHint', {
                value: toPersianDigits(cooldownInput || '60'),
              })}
              required
            />

            <FormField
              id="sms-otp-ttl"
              label={t('admin.settings.smsOtp.ttlLabel')}
              value={ttlInput}
              onChange={setTtlInput}
              hint={t('admin.settings.smsOtp.ttlHint', {
                value: toPersianDigits(ttlInput || '120'),
              })}
              required
            />
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isCheckingHealth}
              onClick={() => void handleCheckHealth()}
              startIcon={<Activity className="w-4 h-4" />}
            >
              {isCheckingHealth
                ? t('admin.settings.smsOtp.healthChecking')
                : t('admin.settings.smsOtp.healthCheckButton')}
            </Button>

            <Button
              type="submit"
              variant="primary"
              disabled={isSaving}
              startIcon={<Save className="w-4 h-4" />}
            >
              {isSaving
                ? t('admin.settings.savingButton')
                : t('admin.settings.smsOtp.saveButton')}
            </Button>
          </div>
        </form>
      )}

      {healthStatus && (
        <div
          role="status"
          className={`flex items-start gap-2.5 p-3.5 rounded-[var(--radius-control)] border text-xs ${
            healthStatus.ok
              ? 'bg-[var(--color-success-bg)] border-[var(--color-success-border)] text-[var(--color-success-text)]'
              : 'bg-[var(--color-error-bg)] border-[var(--color-error-border)] text-[var(--color-error-text)]'
          }`}
        >
          {healthStatus.ok ? (
            <CheckCircle2 className="w-4 h-4 text-[var(--color-success-text)] shrink-0 mt-0.5" aria-hidden="true" />
          ) : (
            <XCircle className="w-4 h-4 text-[var(--color-error-text)] shrink-0 mt-0.5" aria-hidden="true" />
          )}
          <div className="space-y-1 min-w-0">
            <p className="font-semibold">
              {healthStatus.ok
                ? t('admin.settings.smsOtp.healthHealthy')
                : t('admin.settings.smsOtp.healthUnhealthy')}
            </p>
            <p dir="ltr" className="font-mono text-[11px] text-[var(--color-muted)] break-words">
              {healthStatus.message}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
