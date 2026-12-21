import { X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ClubActivityType } from '../../../core/services/clubBackendAdapter';
import { toPersianDigits } from '../../resources/formatters';
import { t } from '../../resources/i18n';
import { navigateToHash } from '../../router/HashRouter';

export const CLUB_COIN_EARNED_EVENT = 'meraj:club-coin-earned';
export const CLUB_STATE_CHANGED_EVENT = 'meraj:club-state-changed';

export interface ClubCoinEarnedEventDetail {
  coins: number;
  balance: number;
  activityType: ClubActivityType;
  title?: string;
}

export function emitClubCoinEarnedToast(detail: ClubCoinEarnedEventDetail): void {
  if (typeof window === 'undefined') {
    return;
  }
  window.dispatchEvent(
    new CustomEvent<ClubCoinEarnedEventDetail>(CLUB_COIN_EARNED_EVENT, {
      detail,
    }),
  );
  window.dispatchEvent(new CustomEvent(CLUB_STATE_CHANGED_EVENT));
}

export function ClubCoinIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle
        cx="12"
        cy="12"
        r="9.5"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <circle
        cx="12"
        cy="12"
        r="6.2"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeDasharray="2 2"
      />
      <path
        d="M12 7.8v8.4M9.6 10.2c0-1 .9-1.7 2.4-1.7s2.4.7 2.4 1.7c0 1.1-.8 1.5-2.4 1.8-1.6.3-2.4.8-2.4 1.9 0 1 .9 1.7 2.4 1.7s2.4-.7 2.4-1.7"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ClubRewardToast() {
  const [toast, setToast] = useState<ClubCoinEarnedEventDetail | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    const clearTimer = () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };

    const handleEarned = (event: Event) => {
      const custom = event as CustomEvent<ClubCoinEarnedEventDetail>;
      const detail = custom.detail;
      if (!detail || !Number.isFinite(detail.coins) || detail.coins <= 0) {
        return;
      }
      clearTimer();
      setToast(detail);
      timerRef.current = window.setTimeout(() => {
        setToast(null);
        timerRef.current = null;
      }, 4800);
    };

    window.addEventListener(CLUB_COIN_EARNED_EVENT, handleEarned);
    return () => {
      clearTimer();
      window.removeEventListener(CLUB_COIN_EARNED_EVENT, handleEarned);
    };
  }, []);

  if (!toast) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 inset-x-3 sm:inset-x-auto sm:end-5 z-50 max-w-sm ms-auto"
    >
      <div className="bg-[var(--color-surface)] border border-[var(--color-primary)]/45 rounded-[var(--radius-card)] shadow-[var(--shadow-elevated)] px-4 py-3 flex items-start gap-3">
        <div className="w-9 h-9 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] text-[var(--color-primary)] flex items-center justify-center shrink-0 mt-0.5">
          <ClubCoinIcon className="w-5 h-5" />
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-xs sm:text-sm font-bold text-[var(--color-text)] tabular-nums-strict">
            {t('club.toast.coinsEarned', {
              coins: toPersianDigits(toast.coins),
            })}
          </p>
          <p className="text-[11px] text-[var(--color-muted)] tabular-nums-strict">
            {t('club.toast.balanceSummary', {
              balance: toPersianDigits(toast.balance),
            })}
          </p>
          <button
            type="button"
            onClick={() => {
              setToast(null);
              navigateToHash('/club');
            }}
            className="text-[11px] font-semibold text-[var(--color-primary)] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
          >
            {t('club.toast.openClubLink')}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setToast(null)}
          aria-label={t('common.close')}
          className="p-1 rounded-[var(--radius-control)] text-[var(--color-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-alt)] transition-colors shrink-0"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
