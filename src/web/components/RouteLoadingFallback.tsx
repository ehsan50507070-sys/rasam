import { Loader2 } from 'lucide-react';
import { t } from '../resources/i18n';

export interface RouteLoadingFallbackProps {
  compact?: boolean;
}

export function RouteLoadingFallback({ compact = false }: RouteLoadingFallbackProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={`w-full flex items-center justify-center px-4 ${
        compact ? 'min-h-[32vh] py-10' : 'min-h-[60vh] py-16'
      }`}
    >
      <div className="inline-flex items-center gap-3 rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)] px-5 py-3.5 shadow-[var(--shadow-card)] text-sm font-medium text-[var(--color-muted)]">
        <Loader2
          className="w-5 h-5 text-[var(--color-primary)] animate-spin shrink-0"
          aria-hidden="true"
        />
        <span>{t('common.loadingRoute')}</span>
      </div>
    </div>
  );
}

export default RouteLoadingFallback;
