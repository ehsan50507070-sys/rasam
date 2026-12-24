import {
  Gamepad2,
  Play,
  Search,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type {
  GamePortalData,
  GamePortalItemSummary,
} from '../../core/domain/games';
import {
  getCanonicalDisplayAgeGroups,
  normalizeAgeGroupIdsToCanonical,
  resolveCanonicalAgeGroup,
  type AgeGroup,
  type CanonicalAgeGroupKey,
} from '../../core/domain/taxonomy';
import { useAuth } from '../auth/AuthContext';
import { ChildMascot } from '../components/child/ChildMascot';
import { ChildSparkleBurst } from '../components/child/ChildSparkleBurst';
import { AGE_FILTER_CHANGED_EVENT } from '../components/layout/AgeFilterDropdown';
import { useAgeVisualTheme } from '../components/themes/AgeThemeController';
import { VisualElementSlot } from '../components/themes/VisualElementSlot';
import { Button, EmptyStateCard, PageHeader } from '../components/ui';
import { loadTemporaryAgeFilter } from '../content/catalogHashParams';
import { useAge } from '../context/AgeContext';
import { usePageMeta } from '../hooks/usePageMeta';
import { MainLayout } from '../layouts/MainLayout';
import { toPersianDigits } from '../resources/formatters';
import { t } from '../resources/i18n';
import { navigateToHash } from '../router/HashRouter';
import { appContainer } from '../services/appContainer';
import { NotFoundPage } from './NotFoundPage';

export interface GamesPortalPageProps {
  currentRoute: string;
}

interface GameShowcaseCardProps {
  entry: GamePortalItemSummary;
  thumbnailUrl?: string;
  ageNameById: ReadonlyMap<number, string>;
  isChildMode?: boolean;
}

function GameShowcaseCard({
  entry,
  thumbnailUrl,
  ageNameById,
  isChildMode = false,
}: GameShowcaseCardProps) {
  const [imgError, setImgError] = useState(false);
  const [sparkleNonce, setSparkleNonce] = useState(0);
  const navTimerRef = useRef<number | null>(null);
  const showFallback = !thumbnailUrl || imgError;
  const topicLabel = entry.topicName ?? t('catalog.generalTopic');

  useEffect(() => {
    return () => {
      if (navTimerRef.current !== null) {
        window.clearTimeout(navTimerRef.current);
      }
    };
  }, []);

  const ageLabel = useMemo(() => {
    if (entry.ageGroupIds.length === 0) {
      return t('games.portal.allAgesBadge');
    }
    return entry.ageGroupIds
      .map((id) => ageNameById.get(id))
      .filter((name): name is string => Boolean(name))
      .join(t('homePreview.targetListSeparator'));
  }, [ageNameById, entry.ageGroupIds]);

  const handleChildGameEnter = () => {
    setSparkleNonce((prev) => prev + 1);
    if (navTimerRef.current !== null) {
      window.clearTimeout(navTimerRef.current);
    }
    navTimerRef.current = window.setTimeout(() => {
      navigateToHash(`/games/${encodeURIComponent(entry.game.slug)}`);
    }, 150);
  };

  if (isChildMode) {
    return (
      <button
        type="button"
        data-testid="child-poster-card"
        onClick={handleChildGameEnter}
        className="rassam-content-card relative group w-full h-full text-start bg-[var(--bg-surface)] border-2 border-[var(--border-subtle)] rounded-[22px] shadow-[var(--shadow-card)] overflow-hidden flex flex-col focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)]"
      >
        <div className="aspect-[4/3] w-full overflow-hidden bg-[var(--bg-surface-muted,var(--color-surface-alt))] relative">
          {showFallback ? (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2.5 p-5 bg-[var(--bg-surface-muted,var(--color-surface-alt))]">
              <div className="w-18 h-18 rounded-[20px] bg-[var(--bg-surface,var(--color-surface))] shadow-sm flex items-center justify-center">
                <Gamepad2 className="w-11 h-11 text-[#15803D]" aria-hidden="true" />
              </div>
              <span className="text-xs font-bold text-[var(--text-secondary,var(--color-muted))] line-clamp-1">
                {topicLabel}
              </span>
            </div>
          ) : (
            <img
              src={thumbnailUrl}
              alt={entry.game.title}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="rassam-card-cover-img w-full h-full object-cover"
            />
          )}

          <div className="absolute top-3 start-3 pointer-events-none">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold shadow-sm bg-[#15803D] text-white">
              <Gamepad2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t('child5a.badge.game')}</span>
            </span>
          </div>
          <ChildSparkleBurst burstKey={sparkleNonce} />
        </div>

        <div className="p-4 flex-1 flex items-center text-start">
          <h3 className="text-base sm:text-[17px] font-extrabold text-[var(--text-primary,var(--color-text))] leading-snug line-clamp-2">
            {entry.game.title}
          </h3>
        </div>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() =>
        navigateToHash(`/games/${encodeURIComponent(entry.game.slug)}`)
      }
      className="rassam-card-interactive group w-full h-full text-start bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[16px] shadow-[var(--shadow-card)] overflow-hidden flex flex-col focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)]"
    >
      <div className="aspect-video w-full overflow-hidden bg-[var(--color-surface-alt)] border-b border-[var(--color-border)] relative">
        {showFallback ? (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-4 text-[var(--color-muted)] bg-[var(--color-surface-alt)]">
            <Gamepad2 className="w-10 h-10 text-[var(--color-primary)] opacity-85" aria-hidden="true" />
            <span className="text-xs font-medium text-center line-clamp-1">
              {topicLabel}
            </span>
          </div>
        ) : (
          <img
            src={thumbnailUrl}
            alt={entry.game.title}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="rassam-card-cover-img w-full h-full object-cover"
          />
        )}
      </div>

      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3 text-start">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--color-muted)] tabular-nums-strict">
            <span className="font-semibold text-[var(--color-primary)]">
              {topicLabel}
            </span>
            <span aria-hidden="true">·</span>
            <span>{ageLabel}</span>
            <span aria-hidden="true">·</span>
            <span>
              {t('games.portal.maxScoreBadge', {
                score: toPersianDigits(entry.game.maxScore),
              })}
            </span>
          </div>

          {entry.game.isStudioExclusive && (
            <span className="inline-flex items-center gap-1 w-fit px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--brand-accent-soft)] text-[var(--brand-accent)]">
              <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>{t('games.portal.exclusiveBadge')}</span>
            </span>
          )}

          <h3 className="text-base font-bold text-[var(--color-text)] leading-snug line-clamp-2">
            {entry.game.title}
          </h3>

          {entry.game.description && (
            <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed line-clamp-2">
              {entry.game.description}
            </p>
          )}
        </div>

        <div className="pt-3 border-t border-[var(--color-border)] flex items-center justify-between gap-2 text-xs text-[var(--color-muted)] tabular-nums-strict">
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex items-center gap-1">
              <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {t('games.portal.playersCountLabel', {
                  count: toPersianDigits(entry.playersCount),
                })}
              </span>
            </span>
            <span className="inline-flex items-center gap-1 truncate">
              <Trophy className="w-3.5 h-3.5 shrink-0 text-[var(--color-accent)]" aria-hidden="true" />
              <span className="truncate">
                {entry.topScore !== null
                  ? t('games.portal.topScoreLabel', {
                      score: toPersianDigits(entry.topScore),
                    })
                  : t('games.portal.noRecordYet')}
              </span>
            </span>
          </div>

          <span className="inline-flex items-center gap-1 font-semibold text-[var(--color-primary)] shrink-0">
            <Play className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{t('games.portal.openAction')}</span>
          </span>
        </div>
      </div>
    </button>
  );
}

export function GamesPortalPage({ currentRoute }: GamesPortalPageProps) {
  const { siteTitle, isGamesEnabled, isAuthReady } = useAuth();
  const { effectiveAgeGroup, activeAgeGroups, isAgeReady } = useAge();
  const { activeAgeTheme, setSelectedFilterAgeKeys } = useAgeVisualTheme();
  const isChildMode = activeAgeTheme === 'child';

  usePageMeta({
    currentRoute,
    siteTitle,
    description: t('games.portal.subtitle'),
  });

  const [tempAgeSelection, setTempAgeSelection] = useState(() => loadTemporaryAgeFilter());
  useEffect(() => {
    const syncFromHeader = () => setTempAgeSelection(loadTemporaryAgeFilter());
    window.addEventListener(AGE_FILTER_CHANGED_EVENT, syncFromHeader);
    return () => window.removeEventListener(AGE_FILTER_CHANGED_EVENT, syncFromHeader);
  }, []);

  const canonicalActiveAge = useMemo(
    () => resolveCanonicalAgeGroup(effectiveAgeGroup, activeAgeGroups),
    [effectiveAgeGroup, activeAgeGroups],
  );

  const effectivePortalAgeIds = useMemo<number[]>(() => {
    if (tempAgeSelection?.ageFilterCleared) {
      return [];
    }
    if (tempAgeSelection && tempAgeSelection.filterAgeGroupIds.length > 0) {
      return normalizeAgeGroupIdsToCanonical(
        tempAgeSelection.filterAgeGroupIds,
        activeAgeGroups,
      );
    }
    return canonicalActiveAge ? [canonicalActiveAge.id] : [];
  }, [tempAgeSelection, activeAgeGroups, canonicalActiveAge]);

  const effectivePortalAgeKeys = useMemo<CanonicalAgeGroupKey[]>(() => {
    const keyById = new Map(activeAgeGroups.map((g) => [g.id, g.key]));
    return effectivePortalAgeIds
      .map((id) => keyById.get(id))
      .filter((k): k is CanonicalAgeGroupKey => k === 'child' || k === 'teen' || k === 'youth');
  }, [activeAgeGroups, effectivePortalAgeIds]);

  useEffect(() => {
    setSelectedFilterAgeKeys(effectivePortalAgeKeys);
  }, [effectivePortalAgeKeys, setSelectedFilterAgeKeys]);

  const portalEffectiveAgeGroup = useMemo(() => {
    if (tempAgeSelection?.ageFilterCleared) {
      return null;
    }
    if (effectivePortalAgeIds.length === 1) {
      return activeAgeGroups.find((g) => g.id === effectivePortalAgeIds[0]) ?? effectiveAgeGroup;
    }
    if (effectivePortalAgeIds.length > 1) {
      return null;
    }
    return effectiveAgeGroup;
  }, [tempAgeSelection, effectivePortalAgeIds, activeAgeGroups, effectiveAgeGroup]);

  const [portalData, setPortalData] = useState<GamePortalData | null>(null);
  const [isDisabled, setIsDisabled] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedTopicId, setSelectedTopicId] = useState<'all' | number>('all');
  const [selectedAgeFilterId, setSelectedAgeFilterId] = useState<'all' | number>('all');
  const [searchInput, setSearchInput] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [thumbUrls, setThumbUrls] = useState<Record<number, string>>({});

  const isChildActive = portalEffectiveAgeGroup?.key === 'child';

  useEffect(() => {
    if (isChildActive && selectedAgeFilterId !== 'all') {
      setSelectedAgeFilterId('all');
    }
  }, [isChildActive, selectedAgeFilterId]);

  const ageNameById = useMemo(() => {
    const map = new Map<number, string>();
    for (const ag of activeAgeGroups) {
      map.set(ag.id, ag.name);
    }
    return map;
  }, [activeAgeGroups]);

  const selectableAgeGroups: AgeGroup[] = useMemo(() => {
    const canonical = getCanonicalDisplayAgeGroups(activeAgeGroups);
    if (isChildActive && portalEffectiveAgeGroup) {
      return canonical.filter((g) => g.key === 'child');
    }
    return canonical;
  }, [activeAgeGroups, portalEffectiveAgeGroup, isChildActive]);

  useEffect(() => {
    if (!isAgeReady || !isAuthReady) {
      return;
    }

    if (!isGamesEnabled) {
      setIsDisabled(true);
      setIsLoading(false);
      return;
    }

    let active = true;
    const loadGamesPortal = async () => {
      setIsLoading(true);
      try {
        await appContainer.ensureInitializedAtStartup();
        const res = await appContainer.gamePortalService.getGamesPortalDataAsync(
          portalEffectiveAgeGroup,
          {
            topicId: selectedTopicId,
            ageGroupId: selectedAgeFilterId,
            query: appliedQuery,
            strictAgeFilter: Boolean(portalEffectiveAgeGroup),
          },
        );
        if (!active) return;

        if (!res.enabled) {
          setIsDisabled(true);
          setPortalData(null);
          return;
        }

        setIsDisabled(false);
        setPortalData(res.data);
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    };

    void loadGamesPortal();
    return () => {
      active = false;
    };
  }, [
    appliedQuery,
    portalEffectiveAgeGroup,
    isAgeReady,
    isAuthReady,
    isGamesEnabled,
    selectedAgeFilterId,
    selectedTopicId,
  ]);

  const thumbLoadKey = useMemo(() => {
    if (!portalData) return '';
    return portalData.items
      .map((entry) => `${entry.game.id}:${entry.game.thumbnailKey ?? ''}`)
      .join('|');
  }, [portalData]);

  useEffect(() => {
    if (!portalData || !thumbLoadKey) {
      setThumbUrls({});
      return;
    }

    let active = true;
    const createdUrls: string[] = [];

    const loadThumbs = async () => {
      const next: Record<number, string> = {};
      await Promise.all(
        portalData.items.map(async (entry) => {
          const key = entry.game.thumbnailKey;
          if (!key) return;
          const res = await appContainer.fileUploadService.openPublicMediaAsync(key);
          if (!active || !res.ok || !res.bytes || !res.metadata) return;
          const copy = new Uint8Array(res.bytes.byteLength);
          copy.set(res.bytes);
          const blob = new Blob([copy.buffer], { type: res.metadata.mimeType });
          const url = URL.createObjectURL(blob);
          createdUrls.push(url);
          next[entry.game.id] = url;
        }),
      );
      if (active) {
        setThumbUrls(next);
      }
    };

    void loadThumbs();
    return () => {
      active = false;
      for (const url of createdUrls) {
        URL.revokeObjectURL(url);
      }
    };
  }, [portalData, thumbLoadKey]);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    setAppliedQuery(searchInput.trim());
  };

  const handleClearFilters = () => {
    setSelectedTopicId('all');
    setSelectedAgeFilterId('all');
    setSearchInput('');
    setAppliedQuery('');
  };

  if (!isAgeReady || !isAuthReady) {
    return (
      <MainLayout currentRoute={currentRoute}>
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-10">
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-8 text-center text-sm text-[var(--color-muted)]">
            {t('games.portal.loading')}
          </div>
        </div>
      </MainLayout>
    );
  }

  if (!isGamesEnabled || isDisabled) {
    return <NotFoundPage currentRoute={currentRoute} />;
  }

  const hasFilters =
    selectedTopicId !== 'all' ||
    selectedAgeFilterId !== 'all' ||
    appliedQuery.length > 0;

  return (
    <MainLayout currentRoute={currentRoute}>
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 sm:space-y-8">
        <PageHeader
          eyebrow={t('games.portal.badge')}
          eyebrowIcon={<Gamepad2 aria-hidden="true" />}
          tone="brand"
          title={t('games.portal.title')}
          subtitle={t('games.portal.subtitle')}
          trailing={
            isChildMode ? (
              <div
                data-testid="child-mascot-greeting-games"
                className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-[20px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-card)]"
              >
                <ChildMascot variant="greeting" size="sm" />
                <span className="text-xs sm:text-sm font-bold text-[var(--text-primary)] leading-snug max-w-[190px]">
                  {t('child5a.mascot.gamesGreeting')}
                </span>
              </div>
            ) : undefined
          }
        />

        {/* Stage 48: Admin visual placement slot for Portals Header */}
        <VisualElementSlot slot="portals_header" />

        {/* Filter Bar */}
        <section className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[16px] shadow-[var(--shadow-card)] p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-3 space-y-1">
              <label
                htmlFor="games-portal-topic-filter"
                className="block text-xs font-medium text-[var(--color-muted)]"
              >
                {t('games.portal.topicFilterLabel')}
              </label>
              <select
                id="games-portal-topic-filter"
                value={selectedTopicId === 'all' ? 'all' : String(selectedTopicId)}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedTopicId(val === 'all' ? 'all' : Number(val));
                }}
                className="w-full min-h-[42px] px-3 py-2 text-xs sm:text-sm rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] text-[var(--color-text)] focus:outline-2 focus:outline-[var(--color-primary)]"
              >
                <option value="all">{t('games.portal.allTopicsFilter')}</option>
                {(portalData?.availableTopics ?? []).map((topic) => (
                  <option key={topic.id} value={String(topic.id)}>
                    {topic.name}
                  </option>
                ))}
              </select>
            </div>

            {!isChildActive && selectableAgeGroups.length > 0 && (
              <div className="md:col-span-3 space-y-1">
                <label
                  htmlFor="games-portal-age-filter"
                  className="block text-xs font-medium text-[var(--color-muted)]"
                >
                  {t('games.portal.ageFilterLabel')}
                </label>
                <select
                  id="games-portal-age-filter"
                  value={
                    selectedAgeFilterId === 'all'
                      ? 'all'
                      : String(selectedAgeFilterId)
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    setSelectedAgeFilterId(val === 'all' ? 'all' : Number(val));
                  }}
                  className="w-full min-h-[42px] px-3 py-2 text-xs sm:text-sm rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] text-[var(--color-text)] focus:outline-2 focus:outline-[var(--color-primary)]"
                >
                  <option value="all">{t('games.portal.allAgeGroupsFilter')}</option>
                  {selectableAgeGroups.map((ag) => (
                    <option key={ag.id} value={String(ag.id)}>
                      {ag.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <form
              onSubmit={handleSearchSubmit}
              className={`${
                isChildActive ? 'md:col-span-9' : 'md:col-span-6'
              } flex flex-wrap items-center gap-2`}
            >
              <label htmlFor="games-portal-search" className="sr-only">
                {t('games.portal.searchLabel')}
              </label>
              <div className="relative flex-1 min-w-[260px]">
                <Search
                  className="w-4 h-4 text-[var(--text-muted)] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="games-portal-search"
                  type="search"
                  value={searchInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSearchInput(val);
                    if (!val.trim()) {
                      setAppliedQuery('');
                    }
                  }}
                  placeholder={t('games.portal.searchPlaceholder')}
                  className="w-full min-h-[42px] ps-9 pe-3 py-2 text-xs sm:text-sm rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-2 focus:outline-[var(--brand-primary)]"
                />
              </div>
              <Button type="submit" variant="secondary" size="sm">
                {t('liveSearch.button')}
              </Button>
              {hasFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleClearFilters}
                  startIcon={<X className="w-4 h-4" />}
                >
                  {t('games.portal.searchClear')}
                </Button>
              )}
            </form>
          </div>

          <p className="text-xs text-[var(--color-muted)] tabular-nums-strict">
            {t('games.portal.resultsCount', {
              count: toPersianDigits(portalData?.items.length ?? 0),
            })}
          </p>
        </section>

        {/* Games Grid */}
        {isLoading && !portalData ? (
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-8 text-center text-sm text-[var(--color-muted)]">
            {t('games.portal.loading')}
          </div>
        ) : !portalData || portalData.items.length === 0 ? (
          <EmptyStateCard
            icon={<Gamepad2 aria-hidden="true" />}
            illustration={isChildMode ? <ChildMascot variant="empty" size="lg" /> : undefined}
            title={isChildMode ? t('child5a.empty.gamesTitle') : t('games.portal.emptyTitle')}
            subtitle={isChildMode ? t('child5a.empty.gamesBody') : t('games.portal.emptyBody')}
            actions={
              <>
                <Button variant="primary" size="sm" onClick={() => navigateToHash('/content')}>
                  {isChildMode
                    ? t('child5a.empty.exploreButton')
                    : t('games.portal.emptyCatalogButton')}
                </Button>
                {hasFilters && (
                  <Button variant="outline" size="sm" onClick={handleClearFilters}>
                    {t('games.portal.searchClear')}
                  </Button>
                )}
              </>
            }
          />
        ) : (
          <div className="rassam-child-stagger-grid grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
            {portalData.items.map((entry) => (
              <GameShowcaseCard
                key={entry.game.id}
                entry={entry}
                thumbnailUrl={thumbUrls[entry.game.id]}
                ageNameById={ageNameById}
                isChildMode={isChildMode}
              />
            ))}
          </div>
        )}
      </div>
    </MainLayout>
  );
}
