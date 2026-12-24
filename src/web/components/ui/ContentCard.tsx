import {
  BookOpen,
  Clapperboard,
  Clock,
  Globe,
  Headphones,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import type { ContentFormat } from '../../../core/domain/content';
import { formatDurationSeconds } from '../../../core/services/contentIdentityService';
import { formatNumber } from '../../resources/formatters';
import { getActiveLanguage, t } from '../../resources/i18n';
import { useAgeVisualTheme } from '../themes/AgeThemeController';
import { VisualElementSlot } from '../themes/VisualElementSlot';

export interface ContentCardProps {
  title: string;
  formatLabel: string;
  formatType?: ContentFormat;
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

function resolveChildFormatBadge(formatType: ContentFormat | undefined, fallbackLabel: string) {
  switch (formatType) {
    case 'Film':
    case 'Video':
      return {
        label: t('child5a.badge.film'),
        badgeClass: 'bg-[#0E7490] text-white',
        icon: <Clapperboard className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
        fallbackIcon: <Clapperboard className="w-11 h-11 text-[#0E7490]" aria-hidden="true" />,
      };
    case 'Book':
    case 'Article':
    case 'Pdf':
      return {
        label: t('child5a.badge.book'),
        badgeClass: 'bg-[#BE5626] text-white',
        icon: <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
        fallbackIcon: <BookOpen className="w-11 h-11 text-[#BE5626]" aria-hidden="true" />,
      };
    case 'Audio':
      return {
        label: t('child5a.badge.audio'),
        badgeClass: 'bg-[#15803D] text-white',
        icon: <Headphones className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
        fallbackIcon: <Headphones className="w-11 h-11 text-[#15803D]" aria-hidden="true" />,
      };
    default:
      return {
        label: fallbackLabel,
        badgeClass: 'bg-[#0E7490] text-white',
        icon: <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
        fallbackIcon: <Sparkles className="w-11 h-11 text-[#0E7490]" aria-hidden="true" />,
      };
  }
}

export function ContentCard({
  title,
  formatLabel,
  formatType,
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
  const { activeAgeTheme } = useAgeVisualTheme();
  const isChildMode = activeAgeTheme === 'child';
  const [imageError, setImageError] = useState(false);
  const showFallback = !thumbnailUrl || imageError;
  const isFa = getActiveLanguage() === 'fa';

  if (isChildMode) {
    const childBadge = resolveChildFormatBadge(formatType, formatLabel);
    const childPosterContent = (
      <>
        {/* Tall Poster / Book-Cover Visual Area (~68% of card height) */}
        <div className="aspect-[4/3] w-full overflow-hidden bg-[var(--bg-surface-muted,var(--color-surface-alt))] relative">
          {showFallback ? (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2.5 p-5 bg-[var(--bg-surface-muted,var(--color-surface-alt))]">
              <div className="w-18 h-18 rounded-[20px] bg-[var(--bg-surface,var(--color-surface))] shadow-sm flex items-center justify-center">
                {childBadge.fallbackIcon}
              </div>
              <span className="text-xs font-bold text-[var(--text-secondary,var(--color-muted))] line-clamp-1">
                {topicLabel}
              </span>
            </div>
          ) : (
            <img
              src={thumbnailUrl}
              alt={thumbnailAlt ?? title}
              referrerPolicy="no-referrer"
              onError={() => setImageError(true)}
              className="rassam-card-cover-img w-full h-full object-cover"
            />
          )}

          {/* Single Clear Colorful Content-Type Badge */}
          <div className="absolute top-3 start-3 pointer-events-none">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold shadow-sm ${childBadge.badgeClass}`}
            >
              {childBadge.icon}
              <span>{childBadge.label}</span>
            </span>
          </div>

          <VisualElementSlot slot="content_bank_card_corner" />
        </div>

        {/* Clean Title-Only Strip (zero adult summary/date/views/tags clutter) */}
        <div className="p-4 flex-1 flex items-center text-start">
          <h3 className="text-base sm:text-[17px] font-extrabold text-[var(--text-primary,var(--color-text))] leading-snug line-clamp-2">
            {title}
          </h3>
        </div>
      </>
    );

    const childCardClasses =
      'rassam-content-card group w-full h-full text-start bg-[var(--bg-surface)] border-2 border-[var(--border-subtle)] rounded-[22px] shadow-[var(--shadow-card)] overflow-hidden flex flex-col focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)]';

    if (onSelect) {
      return (
        <button
          type="button"
          data-testid="child-poster-card"
          onClick={onSelect}
          className={childCardClasses}
        >
          {childPosterContent}
        </button>
      );
    }

    return (
      <article data-testid="child-poster-card" className={childCardClasses}>
        {childPosterContent}
      </article>
    );
  }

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
            className="rassam-card-cover-img w-full h-full object-cover"
          />
        )}

        {hasBadges && (
          <div className="absolute top-2 start-2 flex flex-wrap items-center gap-1.5 pointer-events-none">
            {isNab && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-semibold rounded-full bg-[var(--brand-accent-soft)] text-[var(--brand-accent)] shadow-sm">
                <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>{t('ui.contentCard.nabBadge')}</span>
              </span>
            )}
            {isElite && (
              <span className="rassam-child-hide-dense inline-flex items-center px-2.5 py-0.5 text-[11px] font-semibold rounded-full bg-[var(--bg-surface)]/95 text-[var(--text-primary)] border border-[var(--border-subtle)] shadow-sm">
                {t('ui.contentCard.eliteBadge')}
              </span>
            )}
            {isInternational && (
              <span className="rassam-child-hide-dense inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-semibold rounded-full bg-[var(--bg-surface)]/95 text-[var(--brand-primary)] border border-[var(--border-subtle)] shadow-sm">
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
          <div className="rassam-youth-meta-emphasis flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--text-muted)]">
            <span className="inline-flex items-center px-2 py-0.5 rounded-full font-semibold bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]">
              {formatLabel}
            </span>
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
        className="rassam-content-card rassam-card-interactive group w-full h-full text-start bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[16px] shadow-[var(--shadow-card)] overflow-hidden flex flex-col focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)]"
      >
        {cardContent}
      </button>
    );
  }

  return (
    <article className="rassam-content-card group w-full h-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[16px] shadow-[var(--shadow-card)] overflow-hidden flex flex-col">
      {cardContent}
    </article>
  );
}
