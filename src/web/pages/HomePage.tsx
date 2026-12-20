import { BookOpen, HeartHandshake, MessageSquarePlus, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  normalizeAgeGroupIdsToCanonical,
  resolveCanonicalAgeGroup,
  type CanonicalAgeGroupKey,
} from '../../core/domain/taxonomy';
import type { HomePageData } from '../../core/services/homePageService';
import { useAuth } from '../auth/AuthContext';
import { HeroSlider } from '../components/HeroSlider';
import { HomeShelfRow } from '../components/HomeShelfRow';
import { ContinueWatchingSection } from '../components/educator/ContinueWatchingSection';
import { useAgeVisualTheme } from '../components/themes/AgeThemeController';
import { AgeThemeHeroBanner } from '../components/themes/AgeThemeHeroBanner';
import { VisualElementSlot } from '../components/themes/VisualElementSlot';
import { Alert, Button } from '../components/ui';
import {
  loadTemporaryAgeFilter,
  saveTemporaryAgeFilter,
} from '../content/catalogHashParams';
import { useAge } from '../context/AgeContext';
import { useLocale } from '../context/LocaleContext';
import { MainLayout } from '../layouts/MainLayout';
import { formatNumber } from '../resources/formatters';
import { t } from '../resources/i18n';
import { navigateToHash } from '../router/HashRouter';
import { appContainer } from '../services/appContainer';

export interface HomePageProps {
  currentRoute: string;
}

export function HomePage({ currentRoute }: HomePageProps) {
  const { currentUser, isAuthReady, isContentRequestsEnabled } = useAuth();
  const { activeAgeGroups, effectiveAgeGroup, isAgeReady } = useAge();
  const {
    activeAgeTheme,
    autoAgeThemeEnabled,
    setAutoAgeThemeEnabled,
    setSelectedFilterAgeKeys,
  } = useAgeVisualTheme();
  const canonicalActiveAge = useMemo(
    () => resolveCanonicalAgeGroup(effectiveAgeGroup, activeAgeGroups),
    [effectiveAgeGroup, activeAgeGroups],
  );
  const { language } = useLocale();

  const [homeAgeSelection, setHomeAgeSelection] = useState<{
    ids: number[];
    cleared: boolean;
  }>(() => {
    const saved = loadTemporaryAgeFilter();
    if (saved) {
      return { ids: saved.filterAgeGroupIds, cleared: saved.ageFilterCleared };
    }
    return { ids: [], cleared: false };
  });

  const effectiveHomeAgeIds = useMemo<number[]>(() => {
    if (homeAgeSelection.cleared) {
      return [];
    }
    if (homeAgeSelection.ids.length > 0) {
      return normalizeAgeGroupIdsToCanonical(homeAgeSelection.ids, activeAgeGroups);
    }
    return canonicalActiveAge ? [canonicalActiveAge.id] : [];
  }, [homeAgeSelection, activeAgeGroups, canonicalActiveAge]);

  const effectiveHomeAgeKeys = useMemo<CanonicalAgeGroupKey[]>(() => {
    const keyById = new Map(activeAgeGroups.map((g) => [g.id, g.key]));
    return effectiveHomeAgeIds
      .map((id) => keyById.get(id))
      .filter((k): k is CanonicalAgeGroupKey => k === 'child' || k === 'teen' || k === 'youth');
  }, [activeAgeGroups, effectiveHomeAgeIds]);

  useEffect(() => {
    setSelectedFilterAgeKeys(effectiveHomeAgeKeys);
  }, [effectiveHomeAgeKeys, setSelectedFilterAgeKeys]);

  const handleToggleHomeAge = useCallback(
    (ageGroupId: number) => {
      const exists = effectiveHomeAgeIds.includes(ageGroupId);
      const nextIds = exists
        ? effectiveHomeAgeIds.filter((id) => id !== ageGroupId)
        : [...effectiveHomeAgeIds, ageGroupId];
      const nextCleared = nextIds.length === 0;
      setHomeAgeSelection({ ids: nextIds, cleared: nextCleared });
      saveTemporaryAgeFilter({
        filterAgeGroupIds: nextIds,
        ageFilterCleared: nextCleared,
      });
    },
    [effectiveHomeAgeIds],
  );

  const handleShowAllAgesOnHome = useCallback(() => {
    setHomeAgeSelection({ ids: [], cleared: true });
    saveTemporaryAgeFilter({ filterAgeGroupIds: [], ageFilterCleared: true });
    setSelectedFilterAgeKeys([]);
  }, [setSelectedFilterAgeKeys]);

  const singleSelectedHomeAgeGroup = useMemo(() => {
    if (effectiveHomeAgeIds.length === 1) {
      return activeAgeGroups.find((g) => g.id === effectiveHomeAgeIds[0]) ?? null;
    }
    return null;
  }, [effectiveHomeAgeIds, activeAgeGroups]);

  const [homeData, setHomeData] = useState<HomePageData>({
    slides: [],
    shelves: [],
    itemsPerShelf: 12,
  });
  const [thumbnailUrls, setThumbnailUrls] = useState<Record<number, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isCulturalVowEnabled, setIsCulturalVowEnabled] = useState(false);

  useEffect(() => {
    let active = true;
    const loadExtensionFlags = async () => {
      try {
        await appContainer.ensureInitializedAtStartup();
        const flags =
          await appContainer.extensionSettingsService.getPublicExtensionFlagsAsync();
        if (active) {
          setIsCulturalVowEnabled(flags.culturalVowEnabled);
        }
      } catch {
        if (active) {
          setIsCulturalVowEnabled(false);
        }
      }
    };
    void loadExtensionFlags();
    const onExtChanged = () => {
      void loadExtensionFlags();
    };
    window.addEventListener('meraj:extensions-changed', onExtChanged);
    return () => {
      active = false;
      window.removeEventListener('meraj:extensions-changed', onExtChanged);
    };
  }, []);
  const [personalizationRevision, setPersonalizationRevision] = useState(0);

  useEffect(() => {
    const handlePersonalizationChanged = () => {
      setPersonalizationRevision((prev) => prev + 1);
    };
    window.addEventListener('meraj:personalization-changed', handlePersonalizationChanged);
    return () => {
      window.removeEventListener('meraj:personalization-changed', handlePersonalizationChanged);
    };
  }, []);

  useEffect(() => {
    if (!isAgeReady || !isAuthReady) {
      return;
    }

    let active = true;
    const createdUrls: string[] = [];

    const loadHomePage = async () => {
      setIsLoading(true);
      try {
        await appContainer.ensureInitializedAtStartup();
        const visitorId = appContainer.visitorIdStorage.getOrCreateVisitorId();
        const queryAgeGroup = homeAgeSelection.cleared
          ? null
          : effectiveHomeAgeIds.length === 1
            ? singleSelectedHomeAgeGroup
            : effectiveHomeAgeIds.length > 1
              ? null
              : effectiveAgeGroup;
        const data = await appContainer.homePageService.getHomePageDataAsync(
          queryAgeGroup,
          {
            user: currentUser,
            visitorId,
            language,
            strictAgeFilter: Boolean(queryAgeGroup),
          },
        );
        if (!active) {
          return;
        }
        setHomeData(data);

        const uniqueThumbItems = new Map<number, string>();
        for (const shelfModel of data.shelves) {
          for (const entry of shelfModel.items) {
            if (entry.item.thumbnailKey && !uniqueThumbItems.has(entry.item.id)) {
              uniqueThumbItems.set(entry.item.id, entry.item.thumbnailKey);
            }
          }
        }

        const nextUrls: Record<number, string> = {};
        await Promise.all(
          Array.from(uniqueThumbItems.entries()).map(async ([contentId, thumbKey]) => {
            const media = await appContainer.fileUploadService.openPublicMediaAsync(
              thumbKey,
            );
            if (!active || !media.ok || !media.bytes || !media.metadata) {
              return;
            }
            const copy = new Uint8Array(media.bytes.byteLength);
            copy.set(media.bytes);
            const blob = new Blob([copy.buffer], { type: media.metadata.mimeType });
            const objectUrl = URL.createObjectURL(blob);
            createdUrls.push(objectUrl);
            nextUrls[contentId] = objectUrl;
          }),
        );

        if (active) {
          setThumbnailUrls(nextUrls);
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    };

    void loadHomePage();

    return () => {
      active = false;
      for (const url of createdUrls) {
        URL.revokeObjectURL(url);
      }
    };
  }, [
    effectiveAgeGroup,
    homeAgeSelection.cleared,
    effectiveHomeAgeIds.length,
    singleSelectedHomeAgeGroup,
    isAgeReady,
    isAuthReady,
    currentUser,
    personalizationRevision,
    language,
  ]);

  const showAccountDeletedBanner = useMemo(() => {
    const qIdx = currentRoute.indexOf('?');
    if (qIdx === -1) {
      return false;
    }
    const params = new URLSearchParams(currentRoute.slice(qIdx + 1));
    return params.get('accountDeleted') === '1';
  }, [currentRoute]);

  return (
    <MainLayout currentRoute={currentRoute}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-8 sm:space-y-10">
        {showAccountDeletedBanner && (
          <Alert
            variant="success"
            title={t('home.accountDeletedBannerTitle')}
            message={t('home.accountDeletedBannerBody')}
            onDismiss={() => navigateToHash('/')}
          />
        )}

        {/* Stage 43 + Stage 48: Quick 3-Age Checkbox Filter Strip + Subtle Auto-Theme Toggle */}
        <section
          aria-label={t('catalog.filters.ageGroup')}
          className="rounded-[var(--radius-card)] bg-[var(--color-surface)] border border-[var(--color-border)] p-3.5 sm:p-4 space-y-3 shadow-[var(--shadow-card)]"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[var(--color-text)]">
                <Sparkles
                  className="w-4 h-4 text-[var(--color-primary)] shrink-0"
                  aria-hidden="true"
                />
                <span>{t('catalog.filters.ageGroup')}:</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeAgeGroups.map((group) => {
                  const isChecked = effectiveHomeAgeIds.includes(group.id);
                  const rangeLabel =
                    group.maxAge !== null
                      ? t('catalog.filters.ageRangeBetween', {
                          min: formatNumber(group.minAge),
                          max: formatNumber(group.maxAge),
                        })
                      : t('catalog.filters.ageRangePlus', {
                          min: formatNumber(group.minAge),
                        });
                  return (
                    <label
                      key={group.id}
                      data-age-active={
                        isChecked && effectiveHomeAgeIds.length === 1 && autoAgeThemeEnabled
                          ? 'true'
                          : undefined
                      }
                      className="rassam-age-checkbox-row rassam-touch-target inline-flex items-center gap-2 border border-[var(--color-border)] bg-[var(--color-surface-alt)] px-3 py-1.5 text-xs sm:text-sm text-[var(--color-text)] cursor-pointer select-none hover:border-[var(--color-primary)]"
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => handleToggleHomeAge(group.id)}
                        className="w-4 h-4 rounded accent-[var(--color-primary)] shrink-0"
                      />
                      <span className="font-semibold whitespace-nowrap">{group.name}</span>
                      <span className="text-[11px] text-[var(--color-muted)] whitespace-nowrap">
                        ({rangeLabel})
                      </span>
                    </label>
                  );
                })}
                {effectiveHomeAgeIds.length > 0 && (
                  <button
                    type="button"
                    onClick={handleShowAllAgesOnHome}
                    className="text-xs font-semibold text-[var(--color-primary)] hover:underline underline-offset-4 px-1.5 whitespace-nowrap"
                  >
                    {t('theme48.banner.showAllAges')}
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--color-muted)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoAgeThemeEnabled}
                  onChange={(e) => setAutoAgeThemeEnabled(e.target.checked)}
                  className="w-3.5 h-3.5 rounded accent-[var(--color-primary)] shrink-0"
                />
                <span className="whitespace-nowrap">{t('theme48.toggle.label')}</span>
              </label>

              <a
                href="#/content"
                className="text-xs font-semibold text-[var(--color-primary)] hover:underline underline-offset-4 whitespace-nowrap"
              >
                {t('home.page.filterAgesInBankLink')}
              </a>
            </div>
          </div>
        </section>

        {/* Stage 48: Lazy Age-Specific Hero Banner (supports admin replacement on home_hero) */}
        <AgeThemeHeroBanner
          activeTheme={activeAgeTheme}
          slot="home_hero"
          onShowAllAges={handleShowAllAgesOnHome}
        />

        {/* Stage 48: Additional non-replacement admin visual elements in home_hero */}
        <VisualElementSlot slot="home_hero" onlyReplaceDefault={false} />

        {/* Hero Slider */}
        {!isLoading && homeData.slides.length > 0 && (
          <HeroSlider slides={homeData.slides} ageGroups={activeAgeGroups} />
        )}

        {/* Stage 47: Continue Watching (hidden automatically when empty) */}
        <ContinueWatchingSection />

        {/* Stage 48: Home Mid Visual Slot between Hero/Continue Watching and Shelves */}
        <VisualElementSlot slot="home_mid" />

        {/* Home Shelves */}
        {isLoading ? (
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-8 text-center text-sm text-[var(--color-muted)]">
            {t('home.page.loading')}
          </div>
        ) : homeData.shelves.length === 0 ? (
          <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-8 sm:p-10 text-center space-y-4">
            <BookOpen
              className="w-9 h-9 mx-auto text-[var(--color-muted)]"
              aria-hidden="true"
            />
            <div className="space-y-2 max-w-xl mx-auto">
              <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)]">
                {t('home.page.emptyFallbackTitle')}
              </h2>
              <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
                {t('home.page.emptyFallbackBody')}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <Button
                variant="primary"
                onClick={() => navigateToHash('/content')}
                startIcon={<BookOpen className="w-4 h-4" />}
              >
                {t('home.page.exploreCatalogButton')}
              </Button>
              {isContentRequestsEnabled && (
                <Button
                  variant="outline"
                  onClick={() => navigateToHash('/requests')}
                  startIcon={<MessageSquarePlus className="w-4 h-4" />}
                >
                  {t('home.page.requestContentButton')}
                </Button>
              )}
            </div>
          </section>
        ) : (
          <div className="space-y-9 sm:space-y-11">
            {homeData.shelves.map((shelfModel) => (
              <HomeShelfRow
                key={shelfModel.shelf.id}
                shelfModel={shelfModel}
                thumbnailUrls={thumbnailUrls}
              />
            ))}
          </div>
        )}

        {/* Pack 2 Patch: Cultural Vow Participation Invitation Banner (hidden completely when disabled) */}
        {isCulturalVowEnabled && (
          <section
            aria-label={t('home.culturalVowBanner.title')}
            className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] flex items-center justify-center shrink-0">
                <HeartHandshake
                  className="w-5 h-5 text-[var(--color-primary)]"
                  aria-hidden="true"
                />
              </div>
              <div className="min-w-0 space-y-1">
                <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)]">
                  {t('home.culturalVowBanner.title')}
                </h2>
                <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
                  {t('home.culturalVowBanner.subtitle')}
                </p>
              </div>
            </div>

            <div className="shrink-0">
              <Button
                type="button"
                variant="primary"
                startIcon={<HeartHandshake className="w-4 h-4" />}
                onClick={() => navigateToHash('/cultural-vow')}
              >
                {t('home.culturalVowBanner.cta')}
              </Button>
            </div>
          </section>
        )}
      </div>
    </MainLayout>
  );
}
