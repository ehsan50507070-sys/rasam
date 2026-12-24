import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { HomeShelfViewModel } from '../../core/services/homePageService';
import { ContentCard } from './ui';
import { formatNumber } from '../resources/formatters';
import type { ResourceKey } from '../resources/fa';
import { t } from '../resources/i18n';
import { navigateToHash } from '../router/HashRouter';
import { useAgeVisualTheme } from './themes/AgeThemeController';

export interface HomeShelfRowProps {
  shelfModel: HomeShelfViewModel;
  thumbnailUrls: Record<number, string>;
}

export function HomeShelfRow({ shelfModel, thumbnailUrls }: HomeShelfRowProps) {
  const { activeAgeTheme } = useAgeVisualTheme();
  const isChildMode = activeAgeTheme === 'child';
  const railRef = useRef<HTMLDivElement | null>(null);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(false);
  const [hasOverflow, setHasOverflow] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = railRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const overflow = maxScroll > 4;
    setHasOverflow(overflow);
    if (!overflow) {
      setCanScrollPrev(false);
      setCanScrollNext(false);
      return;
    }
    const distanceFromStart = Math.abs(el.scrollLeft);
    setCanScrollPrev(distanceFromStart > 4);
    setCanScrollNext(distanceFromStart < maxScroll - 4);
  }, []);

  useEffect(() => {
    updateScrollState();
    const handleResize = () => updateScrollState();
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, [shelfModel.items.length, updateScrollState]);

  const handleScrollRail = (direction: 'prev' | 'next') => {
    const el = railRef.current;
    if (!el) return;
    const isRtl =
      typeof window !== 'undefined' && window.getComputedStyle(el).direction === 'rtl';
    const step = Math.max(280, Math.round(el.clientWidth * 0.78));
    const delta =
      direction === 'next' ? (isRtl ? -step : step) : isRtl ? step : -step;
    el.scrollBy({ left: delta, behavior: 'smooth' });
  };

  if (shelfModel.items.length === 0) {
    return null;
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] pb-3">
        <div className="space-y-1 min-w-0">
          <h2 className="text-lg sm:text-xl font-bold text-[var(--color-text)] tracking-tight">
            {shelfModel.shelf.title}
          </h2>
          {shelfModel.shelf.type === 'Personalized' &&
            shelfModel.personalizedTopics &&
            shelfModel.personalizedTopics.length > 0 && (
              <p className="text-xs text-[var(--color-muted)]">
                {t('home.page.personalizedTopicsHint', {
                  topics: shelfModel.personalizedTopics
                    .map((topicScore) => topicScore.rootTopicName)
                    .join(t('home.page.topicSeparator')),
                })}
              </p>
            )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {hasOverflow && (
            <div className="hidden md:inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleScrollRail('prev')}
                disabled={!canScrollPrev}
                aria-label={t('home.shelf.scrollPrevAria')}
                className="inline-flex items-center justify-center w-8 h-8 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:bg-[var(--color-surface-alt)] disabled:opacity-35 disabled:cursor-not-allowed transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-primary)]"
              >
                <ChevronRight className="w-4 h-4 ltr:rotate-180" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => handleScrollRail('next')}
                disabled={!canScrollNext}
                aria-label={t('home.shelf.scrollNextAria')}
                className="inline-flex items-center justify-center w-8 h-8 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:bg-[var(--color-surface-alt)] disabled:opacity-35 disabled:cursor-not-allowed transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-primary)]"
              >
                <ChevronLeft className="w-4 h-4 ltr:rotate-180" aria-hidden="true" />
              </button>
            </div>
          )}

          <a
            href={shelfModel.viewAllHref}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[var(--color-primary)] hover:underline underline-offset-4 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)] rounded-sm"
          >
            <span>{t('home.page.viewAllShelf')}</span>
            <ArrowLeft className="w-3.5 h-3.5 shrink-0 ltr:rotate-180" aria-hidden="true" />
          </a>
        </div>
      </div>

      <div
        ref={railRef}
        onScroll={updateScrollState}
        className="rassam-shelf-rail rassam-child-stagger-grid flex flex-nowrap items-stretch gap-4 sm:gap-5 overflow-x-auto snap-x snap-mandatory scroll-smooth pb-2"
      >
        {shelfModel.items.map((entry) => {
          const { item, primaryTopicName } = entry;
          const formatKey = `content.format.${item.format}` as ResourceKey;
          const trendingViews7d =
            shelfModel.trendingCountsByContentId?.[item.id] ?? undefined;

          return (
            <div
              key={item.id}
              className="shrink-0 snap-start w-[82vw] max-w-[300px] sm:w-[288px] lg:w-[296px] flex flex-col gap-1.5"
            >
              {!isChildMode && trendingViews7d !== undefined && (
                <div className="px-0.5 text-xs font-medium text-[var(--color-primary)] tabular-nums-strict">
                  {t('home.page.trendingViewsBadge', {
                    count: formatNumber(trendingViews7d),
                  })}
                </div>
              )}

              <div className="flex-1 flex flex-col">
                <ContentCard
                  title={item.title}
                  formatLabel={t(formatKey)}
                  formatType={item.format}
                  durationMinutes={item.readWatchMinutes ?? 0}
                  topicLabel={primaryTopicName ?? t('home.page.generalTopic')}
                  summary={item.summary}
                  thumbnailUrl={thumbnailUrls[item.id]}
                  thumbnailAlt={item.title}
                  onSelect={() =>
                    navigateToHash(`/content/${encodeURIComponent(item.slug)}`)
                  }
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
