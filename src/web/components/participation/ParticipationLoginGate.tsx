import { Lock, LogIn, UserPlus } from 'lucide-react';
import { Button } from '../ui';
import type { ResourceKey } from '../../resources/fa';
import { t } from '../../resources/i18n';
import { navigateToHash } from '../../router/HashRouter';

export interface ParticipationLoginGateProps {
  /** Hash route (including optional ?tab=...) to return to after login/register */
  returnHash: string;
  titleKey?: ResourceKey;
  subtitleKey?: ResourceKey;
  compact?: boolean;
}

/**
 * Reusable Login Gate card matching the established Tab 1 pattern.
 * Redirects users cleanly back to the exact participation or Cultural Vow tab after authentication.
 */
export function ParticipationLoginGate({
  returnHash,
  titleKey = 'requests.guest.title',
  subtitleKey = 'requests.guest.subtitle',
  compact = false,
}: ParticipationLoginGateProps) {
  const encodedReturn = encodeURIComponent(returnHash);

  return (
    <section
      className={`bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] text-center space-y-4 ${
        compact ? 'p-5 sm:p-6' : 'p-6 sm:p-8'
      }`}
    >
      <div className="w-11 h-11 mx-auto rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] flex items-center justify-center">
        <Lock
          className="w-5 h-5 text-[var(--color-primary)]"
          aria-hidden="true"
        />
      </div>
      <div className="space-y-1.5 max-w-lg mx-auto">
        <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)]">
          {t(titleKey)}
        </h2>
        <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
          {t(subtitleKey)}
        </p>
      </div>

      <div className="pt-1 flex flex-wrap items-center justify-center gap-3">
        <Button
          type="button"
          variant="primary"
          startIcon={<LogIn className="w-4 h-4" />}
          onClick={() =>
            navigateToHash(`/account/login?returnUrl=${encodedReturn}`)
          }
        >
          {t('requests.guest.loginButton')}
        </Button>
        <Button
          type="button"
          variant="outline"
          startIcon={<UserPlus className="w-4 h-4" />}
          onClick={() =>
            navigateToHash(`/account/register?returnUrl=${encodedReturn}`)
          }
        >
          {t('requests.guest.registerButton')}
        </Button>
      </div>
    </section>
  );
}
