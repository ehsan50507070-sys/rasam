import { Component, lazy, Suspense, useMemo, type ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';
import type { VisualPlacementSlot } from '../../../core/domain/visualElements';
import type { AgeVisualTheme } from '../../../core/services/ageThemeService';
import {
  getMatchingVisualElements,
  resolvePublicPageFilterKey,
} from '../../../core/services/visualElementsService';
import type { ResourceKey } from '../../resources/fa';
import { t } from '../../resources/i18n';
import { useThemeSync } from './ThemeSyncController';
import { VisualElementSlot } from './VisualElementSlot';

// 3 separate dynamic import chunks — ZERO bytes loaded when activeTheme === 'default'
const LazyChildThemeVisuals = lazy(
  () => import('./illustrations/ChildThemeVisuals'),
);
const LazyTeenThemeVisuals = lazy(
  () => import('./illustrations/TeenThemeVisuals'),
);
const LazyYouthThemeVisuals = lazy(
  () => import('./illustrations/YouthThemeVisuals'),
);

interface ThemeVisualErrorBoundaryState {
  hasError: boolean;
}

class ThemeVisualErrorBoundary extends Component<
  { children: ReactNode },
  ThemeVisualErrorBoundaryState
> {
  public state: ThemeVisualErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): ThemeVisualErrorBoundaryState {
    return { hasError: true };
  }

  public override render(): ReactNode {
    if (this.state.hasError) {
      return null;
    }
    return this.props.children;
  }
}

export interface AgeThemeHeroBannerProps {
  activeTheme: AgeVisualTheme;
  onShowAllAges?: () => void;
  /** Optional visual placement slot so admin banners with replaceDefaultIllustration can replace default SVG */
  slot?: VisualPlacementSlot;
  className?: string;
}

function getBannerCopyKeys(theme: Exclude<AgeVisualTheme, 'default'>): {
  badgeKey: ResourceKey;
  titleKey: ResourceKey;
  subtitleKey: ResourceKey;
} {
  switch (theme) {
    case 'child':
      return {
        badgeKey: 'theme48.banner.child.label',
        titleKey: 'theme48.banner.child.title',
        subtitleKey: 'theme48.banner.child.subtitle',
      };
    case 'teen':
      return {
        badgeKey: 'theme48.banner.teen.label',
        titleKey: 'theme48.banner.teen.title',
        subtitleKey: 'theme48.banner.teen.subtitle',
      };
    case 'youth':
      return {
        badgeKey: 'theme48.banner.youth.label',
        titleKey: 'theme48.banner.youth.title',
        subtitleKey: 'theme48.banner.youth.subtitle',
      };
  }
}

function renderLazyThemeVisual(theme: Exclude<AgeVisualTheme, 'default'>): ReactNode {
  switch (theme) {
    case 'child':
      return <LazyChildThemeVisuals className="w-full h-full max-h-[124px] object-contain" />;
    case 'teen':
      return <LazyTeenThemeVisuals className="w-full h-full max-h-[124px] object-contain" />;
    case 'youth':
      return <LazyYouthThemeVisuals className="w-full h-full max-h-[124px] object-contain" />;
  }
}

/**
 * CLS-locked (fixed min-height: 136px) Age-Adaptive Visual Hero Banner.
 * Renders nothing on `'default'` so default page loads zero extra SVG bytes.
 * Supports admin `replaceDefaultIllustration` banner replacement on the matching slot.
 */
export function AgeThemeHeroBanner({
  activeTheme,
  onShowAllAges,
  slot,
  className = '',
}: AgeThemeHeroBannerProps) {
  const {
    visualElements,
    routeScope,
    currentHashRoute,
    viewportWidth,
    isDarkTheme,
  } = useThemeSync();

  const replacementAdminVisual = useMemo(() => {
    if (!slot) {
      return null;
    }
    const matched = getMatchingVisualElements(visualElements, {
      routeScope,
      slot,
      pageFilter: resolvePublicPageFilterKey(currentHashRoute),
      viewportWidth,
      activeAgeTheme: activeTheme,
      isDarkTheme,
    });
    return matched.find((item) => item.replaceDefaultIllustration) ?? null;
  }, [
    slot,
    visualElements,
    routeScope,
    currentHashRoute,
    viewportWidth,
    activeTheme,
    isDarkTheme,
  ]);

  if (activeTheme === 'default') {
    return null;
  }

  const { badgeKey, titleKey, subtitleKey } = getBannerCopyKeys(activeTheme);

  return (
    <section
      aria-label={t(titleKey)}
      data-age-banner={activeTheme}
      className={`rassam-theme-banner flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 ${className}`.trim()}
    >
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--color-primary)]">
          <span>{t(badgeKey)}</span>
        </div>
        <h2 className="text-lg sm:text-xl font-bold text-[var(--color-text)] leading-snug">
          {t(titleKey)}
        </h2>
        <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed max-w-2xl">
          {t(subtitleKey)}
        </p>

        {onShowAllAges && (
          <div className="pt-1">
            <button
              type="button"
              onClick={onShowAllAges}
              className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-control)] border border-[var(--border-subtle,var(--color-border))] bg-[var(--bg-surface,var(--color-surface))] text-[var(--text-primary,var(--color-text))] hover:border-[var(--brand-primary,var(--color-primary))] hover:text-[var(--brand-primary,var(--color-primary))] transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t('theme48.banner.showAllAges')}</span>
            </button>
          </div>
        )}
      </div>

      {/* Fixed-height illustration slot (CLS = 0) */}
      <div className="w-full sm:w-64 lg:w-72 h-[112px] sm:h-[120px] shrink-0 flex items-center justify-center overflow-hidden">
        {replacementAdminVisual && slot ? (
          <VisualElementSlot slot={slot} onlyReplaceDefault={true} />
        ) : (
          <ThemeVisualErrorBoundary>
            <Suspense
              fallback={
                <div
                  className="rassam-theme-banner-skeleton"
                  aria-hidden="true"
                />
              }
            >
              {renderLazyThemeVisual(activeTheme)}
            </Suspense>
          </ThemeVisualErrorBoundary>
        )}
      </div>
    </section>
  );
}
