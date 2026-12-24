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
      className={`bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[16px] shadow-[var(--shadow-card)] text-center space-y-4 ${
        compact ? 'px-5 py-8 sm:px-6 sm:py-9' : 'px-6 py-10 sm:px-8 sm:py-12'
      }`}
    >
      <div className="w-14 h-14 mx-auto rounded-full bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center shrink-0">
        <Lock className="w-6 h-6" aria-hidden="true" />
      </div>
      <div className="space-y-2 max-w-md mx-auto">
        <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)] leading-snug">
          {t(titleKey)}
        </h2>
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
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
