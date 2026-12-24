import { BookOpen, HeartHandshake, MessageSquarePlus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  normalizeAgeGroupIdsToCanonical,
  resolveCanonicalAgeGroup,
  type CanonicalAgeGroupKey,
} from '../../core/domain/taxonomy';
import type { HomePageData } from '../../core/services/homePageService';
import { useAuth } from '../auth/AuthContext';
import { HeroSlider } from '../components/HeroSlider';
import { HomeShelfRow } from '../components/HomeShelfRow';
import { ChildMascot } from '../components/child/ChildMascot';
import { ChildTopicBubblesBar } from '../components/child/ChildTopicBubblesBar';
import { ContinueWatchingSection } from '../components/educator/ContinueWatchingSection';
import { AGE_FILTER_CHANGED_EVENT } from '../components/layout/AgeFilterDropdown';
import { useAgeVisualTheme } from '../components/themes/AgeThemeController';
import { VisualElementSlot } from '../components/themes/VisualElementSlot';
import { Alert, Button } from '../components/ui';
import { loadTemporaryAgeFilter } from '../content/catalogHashParams';
import { useAge } from '../context/AgeContext';
import { useLocale } from '../context/LocaleContext';
import { MainLayout } from '../layouts/MainLayout';
import { t } from '../resources/i18n';
import { navigateToHash } from '../router/HashRouter';
import { appContainer } from '../services/appContainer';

export interface HomePageProps {
  currentRoute: string;
}

export function HomePage({ currentRoute }: HomePageProps) {
  const { currentUser, isAuthReady, isContentRequestsEnabled } = useAuth();
  const { activeAgeGroups, effectiveAgeGroup, isAgeReady } = useAge();
  const { activeAgeTheme, setSelectedFilterAgeKeys } = useAgeVisualTheme();
  const isChildMode = activeAgeTheme === 'child';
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

  useEffect(() => {
    const syncFromHeader = () => {
      const saved = loadTemporaryAgeFilter();
      if (saved) {
        setHomeAgeSelection({ ids: saved.filterAgeGroupIds, cleared: saved.ageFilterCleared });
      } else {
        setHomeAgeSelection({ ids: [], cleared: false });
      }
    };
    window.addEventListener(AGE_FILTER_CHANGED_EVENT, syncFromHeader);
    return () => {
      window.removeEventListener(AGE_FILTER_CHANGED_EVENT, syncFromHeader);
    };
  }, []);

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

        {/* Stage 48: Additional non-replacement admin visual elements in home_hero */}
        <VisualElementSlot slot="home_hero" onlyReplaceDefault={false} />

        {/* Hero Slider */}
        {!isLoading && homeData.slides.length > 0 && (
          <HeroSlider slides={homeData.slides} ageGroups={activeAgeGroups} />
        )}

        {/* Stage 5-A: Colorful Visual Topic Bubbles Bar (Child Mode ONLY) */}
        {isChildMode && <ChildTopicBubblesBar />}

        {/* Stage 47: Continue Watching (hidden automatically when empty) */}
        <ContinueWatchingSection />

        {/* Stage 48: Home Mid Visual Slot between Hero/Continue Watching and Shelves */}
        <VisualElementSlot slot="home_mid" />

        {/* Home Shelves */}
        {isLoading ? (
          <div className="bg-[var(--bg-surface,var(--color-surface))] border border-[var(--border-subtle,var(--color-border))] rounded-[16px] shadow-[var(--shadow-card)] p-8 text-center text-sm text-[var(--text-secondary,var(--color-muted))]">
            {t('home.page.loading')}
          </div>
        ) : homeData.shelves.length === 0 ? (
          isChildMode ? (
            <section
              data-testid="child-home-empty"
              className="bg-[var(--bg-surface,var(--color-surface))] border-2 border-[var(--border-subtle,var(--color-border))] rounded-[24px] shadow-[var(--shadow-card)] p-8 sm:p-10 text-center space-y-4"
            >
              <div className="flex justify-center">
                <ChildMascot variant="empty" size="lg" />
              </div>
              <div className="space-y-2 max-w-xl mx-auto">
                <h2 className="text-lg sm:text-xl font-extrabold text-[var(--text-primary,var(--color-text))]">
                  {t('child5a.empty.homeTitle')}
                </h2>
                <p className="text-sm sm:text-base text-[var(--text-secondary,var(--color-muted))] leading-relaxed">
                  {t('child5a.empty.homeBody')}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <Button
                  variant="primary"
                  onClick={() => navigateToHash('/content')}
                  startIcon={<BookOpen className="w-4 h-4" />}
                >
                  {t('child5a.empty.exploreButton')}
                </Button>
              </div>
            </section>
          ) : (
            <section className="bg-[var(--bg-surface,var(--color-surface))] border border-[var(--border-subtle,var(--color-border))] rounded-[16px] shadow-[var(--shadow-card)] p-8 sm:p-10 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-full bg-[var(--brand-primary-soft,#E6F4F7)] text-[var(--brand-primary,#0E7490)] flex items-center justify-center">
                <BookOpen
                  className="w-7 h-7"
                  aria-hidden="true"
                />
              </div>
              <div className="space-y-2 max-w-xl mx-auto">
                <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary,var(--color-text))]">
                  {t('home.page.emptyFallbackTitle')}
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-secondary,var(--color-muted))] leading-relaxed">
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
          )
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

        {/* Pack 2 Patch + Stage 2: Cultural Vow Participation Banner (hidden in Child Mode per Stage 5-A) */}
        {!isChildMode && isCulturalVowEnabled && (
          <section
            aria-label={t('home.culturalVowBanner.title')}
            className="bg-[image:var(--vow-bg)] bg-[var(--bg-surface,var(--color-surface))] border border-[var(--vow-border,var(--border-subtle))] rounded-[16px] shadow-[var(--shadow-card)] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-[12px] bg-[var(--vow-icon-bg,#FDF1E7)] text-[var(--vow-icon-color,#C86D2D)] border-0 flex items-center justify-center shrink-0">
                <HeartHandshake
                  className="w-5 h-5"
                  aria-hidden="true"
                />
              </div>
              <div className="min-w-0 space-y-1">
                <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary,var(--color-text))]">
                  {t('home.culturalVowBanner.title')}
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-secondary,var(--color-muted))] leading-relaxed">
                  {t('home.culturalVowBanner.subtitle')}
                </p>
              </div>
            </div>

            <div className="shrink-0 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => navigateToHash('/cultural-vow')}
                className="inline-flex items-center justify-center gap-2 min-h-[42px] w-full sm:w-auto px-4 py-2 text-sm font-medium rounded-[var(--radius-control)] bg-[var(--vow-btn-bg,#C86D2D)] hover:bg-[var(--vow-btn-hover,#B05D24)] text-[var(--vow-btn-text,#FFFFFF)] border-0 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--vow-btn-bg,#C86D2D)]"
              >
                <HeartHandshake className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t('home.culturalVowBanner.cta')}</span>
              </button>
            </div>
          </section>
        )}
      </div>
    </MainLayout>
  );
}
