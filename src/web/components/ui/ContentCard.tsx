import { BookOpen, Clock, Globe, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { formatDurationSeconds } from '../../../core/services/contentIdentityService';
import { formatNumber } from '../../resources/formatters';
import { getActiveLanguage, t } from '../../resources/i18n';
import { VisualElementSlot } from '../themes/VisualElementSlot';

export interface ContentCardProps {
  title: string;
  formatLabel: string;
  durationMinutes: number;
  durationSeconds?: number | null;
  topicLabel: string;
  summary?: string;
  thumbnailUrl?: string;
  thumbnailAlt?: string;
  isNab?: boolean;
  isElite?: boolean;
  isInternational?: boolean;
  onSelect?: () => void;
}

export function ContentCard({
  title,
  formatLabel,
  durationMinutes,
  durationSeconds,
  topicLabel,
  summary,
  thumbnailUrl,
  thumbnailAlt,
  isNab = false,
  isElite = false,
  isInternational = false,
  onSelect,
}: ContentCardProps) {
  const [imageError, setImageError] = useState(false);
  const showFallback = !thumbnailUrl || imageError;
  const isFa = getActiveLanguage() === 'fa';

  const formattedDuration =
    typeof durationSeconds === 'number' && durationSeconds > 0
      ? formatDurationSeconds(durationSeconds, isFa)
      : t('ui.contentCard.durationMinutes', {
          minutes: formatNumber(durationMinutes),
        });

  const hasBadges = isNab || isElite || isInternational;

  const cardContent = (
    <>
      <div className="aspect-video w-full overflow-hidden bg-[var(--color-surface-alt)] border-b border-[var(--color-border)] relative">
        {showFallback ? (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-4 text-[var(--color-muted)] bg-[var(--color-surface-alt)]">
            <BookOpen className="w-8 h-8 opacity-75" aria-hidden="true" />
            <span className="text-xs font-medium text-center line-clamp-1">{topicLabel}</span>
          </div>
        ) : (
          <img
            src={thumbnailUrl}
            alt={thumbnailAlt ?? title}
            referrerPolicy="no-referrer"
            onError={() => setImageError(true)}
            className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
          />
        )}

        {hasBadges && (
          <div className="absolute top-2 start-2 flex flex-wrap items-center gap-1.5 pointer-events-none">
            {isNab && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded-[var(--radius-control)] bg-[var(--color-primary-button)] text-[var(--color-on-primary)] shadow-sm">
                <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>{t('ui.contentCard.nabBadge')}</span>
              </span>
            )}
            {isElite && (
              <span className="rassam-child-hide-dense inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded-[var(--radius-control)] bg-[var(--color-surface)]/95 text-[var(--color-text)] border border-[var(--color-border-strong)] shadow-sm">
                {t('ui.contentCard.eliteBadge')}
              </span>
            )}
            {isInternational && (
              <span className="rassam-child-hide-dense inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-[var(--radius-control)] bg-[var(--color-surface)]/95 text-[var(--color-primary)] border border-[var(--color-border-strong)] shadow-sm">
                <Globe className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>{t('ui.contentCard.internationalBadge')}</span>
              </span>
            )}
          </div>
        )}

        {/* Stage 48: Optional admin corner sticker on content cards (non-blocking) */}
        <VisualElementSlot slot="content_bank_card_corner" />
      </div>

      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3 text-start">
        <div className="space-y-2">
          <div className="rassam-youth-meta-emphasis flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--color-muted)]">
            <span className="font-semibold text-[var(--color-text)]">{formatLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{topicLabel}</span>
          </div>

          <h3 className="text-base font-bold text-[var(--color-text)] leading-snug line-clamp-2">
            {title}
          </h3>

          {summary && (
            <p className="rassam-child-hide-dense text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed line-clamp-2">
              {summary}
            </p>
          )}
        </div>

        <div className="pt-3 border-t border-[var(--color-border)] flex items-center justify-between gap-2 text-xs text-[var(--color-muted)] tabular-nums-strict">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{formattedDuration}</span>
          </span>
          <span className="rassam-child-hide-dense font-medium text-[var(--color-text)]">{topicLabel}</span>
        </div>
      </div>
    </>
  );

  if (onSelect) {
    return (
      <button
        type="button"
        onClick={onSelect}
        className="rassam-content-card group w-full h-full text-start bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[var(--color-border-strong)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] overflow-hidden flex flex-col focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
      >
        {cardContent}
      </button>
    );
  }

  return (
    <article className="rassam-content-card group w-full h-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] overflow-hidden flex flex-col">
      {cardContent}
    </article>
  );
}
