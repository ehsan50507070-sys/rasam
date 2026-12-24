import {
  BookOpen,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type {
  BookPortalData,
  BookPortalItem,
} from '../../core/domain/portals';
import {
  normalizeAgeGroupIdsToCanonical,
  resolveCanonicalAgeGroup,
  type CanonicalAgeGroupKey,
} from '../../core/domain/taxonomy';
import { useAuth } from '../auth/AuthContext';
import { ChildMascot } from '../components/child/ChildMascot';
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

export interface BooksPortalPageProps {
  currentRoute: string;
}

interface BookShowcaseCardProps {
  entry: BookPortalItem;
  thumbnailUrl?: string;
  isChildMode?: boolean;
}

function BookShowcaseCard({ entry, thumbnailUrl, isChildMode = false }: BookShowcaseCardProps) {
  const [imgError, setImgError] = useState(false);
  const showFallback = !thumbnailUrl || imgError;
  const authorDisplay =
    entry.bookInfo.author.trim().length > 0
      ? t('books.portal.card.authorBy', { author: entry.bookInfo.author })
      : t('books.portal.card.authorUnset');
  const topicLabel = entry.primaryTopicName ?? t('catalog.generalTopic');

  if (isChildMode) {
    return (
      <button
        type="button"
        data-testid="child-poster-card"
        onClick={() => navigateToHash(`/books/${encodeURIComponent(entry.item.slug)}`)}
        className="rassam-content-card group w-full h-full text-start bg-[var(--bg-surface)] border-2 border-[var(--border-subtle)] rounded-[22px] shadow-[var(--shadow-card)] overflow-hidden flex flex-col focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)]"
      >
        <div className="aspect-[4/3] w-full overflow-hidden bg-[var(--bg-surface-muted,var(--color-surface-alt))] relative flex items-center justify-center p-4">
          {showFallback ? (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2.5 p-3">
              <div className="w-18 h-18 rounded-[20px] bg-[var(--bg-surface,var(--color-surface))] shadow-sm flex items-center justify-center">
                <BookOpen className="w-11 h-11 text-[#BE5626]" aria-hidden="true" />
              </div>
              <span className="text-xs font-bold text-[var(--text-secondary,var(--color-muted))] line-clamp-1">
                {topicLabel}
              </span>
            </div>
          ) : (
            <img
              src={thumbnailUrl}
              alt={entry.item.title}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="rassam-card-cover-img w-full h-full object-contain rounded-[12px]"
            />
          )}

          <div className="absolute top-3 start-3 pointer-events-none">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold shadow-sm bg-[#BE5626] text-white">
              <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t('child5a.badge.book')}</span>
            </span>
          </div>
        </div>

        <div className="p-4 flex-1 flex items-center text-start">
          <h3 className="text-base sm:text-[17px] font-extrabold text-[var(--text-primary,var(--color-text))] leading-snug line-clamp-2">
            {entry.item.title}
          </h3>
        </div>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => navigateToHash(`/books/${encodeURIComponent(entry.item.slug)}`)}
      className="rassam-card-interactive group w-full h-full text-start bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[16px] shadow-[var(--shadow-card)] overflow-hidden flex flex-col focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)]"
    >
      <div className="p-4 sm:p-5 pb-0 flex justify-center bg-[var(--color-surface-alt)] border-b border-[var(--color-border)]">
        <div className="w-36 sm:w-40 aspect-[2/3] rounded-t-[var(--radius-control)] border border-b-0 border-[var(--color-border)] bg-[var(--color-surface)] overflow-hidden shadow-sm">
          {showFallback ? (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2.5 p-3 text-center text-[var(--color-muted)] bg-[var(--color-surface)]">
              <BookOpen className="w-8 h-8 text-[var(--color-primary)] opacity-80" aria-hidden="true" />
              <span className="text-xs font-bold text-[var(--color-text)] line-clamp-3 leading-snug">
                {entry.item.title}
              </span>
              {entry.bookInfo.author.trim().length > 0 && (
                <span className="text-[11px] text-[var(--color-muted)] line-clamp-1">
                  {entry.bookInfo.author}
                </span>
              )}
            </div>
          ) : (
            <img
              src={thumbnailUrl}
              alt={entry.item.title}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="rassam-card-cover-img w-full h-full object-cover"
            />
          )}
        </div>
      </div>

      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3 text-start">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--text-muted)] tabular-nums-strict">
            {entry.item.isFeatured && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold bg-[var(--brand-accent-soft)] text-[var(--brand-accent)]">
                <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>{t('books.portal.featuredBadge')}</span>
              </span>
            )}
            <span className="font-semibold text-[var(--color-text)]">{topicLabel}</span>
            {entry.bookInfo.publishYear !== null && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  {t('books.portal.card.yearValue', {
                    year: toPersianDigits(entry.bookInfo.publishYear),
                  })}
                </span>
              </>
            )}
          </div>

          <h3 className="text-base font-bold text-[var(--color-text)] leading-snug line-clamp-2">
            {entry.item.title}
          </h3>

          <p className="text-xs sm:text-sm font-medium text-[var(--color-primary)] line-clamp-1">
            {authorDisplay}
          </p>

          {entry.bookInfo.publisher && (
            <p className="text-xs text-[var(--color-muted)] line-clamp-1">
              {entry.bookInfo.publisher}
            </p>
          )}

          {entry.item.summary && (
            <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed line-clamp-2">
              {entry.item.summary}
            </p>
          )}
        </div>

        <div className="pt-3 border-t border-[var(--color-border)] flex items-center justify-between gap-2 text-xs text-[var(--color-muted)] tabular-nums-strict">
          <span>
            {entry.bookInfo.pages !== null
              ? t('books.portal.card.pagesValue', {
                  pages: toPersianDigits(entry.bookInfo.pages),
                })
              : topicLabel}
          </span>
          <span className="inline-flex items-center gap-1 font-semibold text-[var(--color-primary)]">
            <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{t('books.portal.viewBookAction')}</span>
          </span>
        </div>
      </div>
    </button>
  );
}

export function BooksPortalPage({ currentRoute }: BooksPortalPageProps) {
  const { siteTitle, isBooksEnabled, isAuthReady } = useAuth();
  const { activeAgeGroups, effectiveAgeGroup, isAgeReady } = useAge();
  const { activeAgeTheme, setSelectedFilterAgeKeys } = useAgeVisualTheme();
  const isChildMode = activeAgeTheme === 'child';

  usePageMeta({
    currentRoute,
    siteTitle,
    description: t('books.portal.subtitle'),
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

  const [portalData, setPortalData] = useState<BookPortalData | null>(null);
  const [isDisabled, setIsDisabled] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedTopicId, setSelectedTopicId] = useState<string>('all');
  const [searchInput, setSearchInput] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [showAllAges, setShowAllAges] = useState(false);
  const [thumbUrls, setThumbUrls] = useState<Record<number, string>>({});

  useEffect(() => {
    setShowAllAges(false);
  }, [portalEffectiveAgeGroup?.id]);

  useEffect(() => {
    if (!isAgeReady || !isAuthReady) {
      return;
    }

    if (!isBooksEnabled) {
      setIsDisabled(true);
      setIsLoading(false);
      return;
    }

    let active = true;
    const loadPortal = async () => {
      setIsLoading(true);
      try {
        await appContainer.ensureInitializedAtStartup();
        const topicIdNum =
          selectedTopicId !== 'all' ? Number.parseInt(selectedTopicId, 10) : null;
        const activeAgeForQuery = showAllAges ? null : portalEffectiveAgeGroup;
        const res = await appContainer.bookPortalService.getBookPortalDataAsync(
          activeAgeForQuery,
          {
            topicId:
              typeof topicIdNum === 'number' && Number.isFinite(topicIdNum)
                ? topicIdNum
                : null,
            query: appliedQuery,
            strictAgeFilter: Boolean(activeAgeForQuery),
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

    void loadPortal();
    return () => {
      active = false;
    };
  }, [
    appliedQuery,
    portalEffectiveAgeGroup,
    isAgeReady,
    isAuthReady,
    isBooksEnabled,
    selectedTopicId,
    showAllAges,
  ]);

  const thumbLoadKey = useMemo(() => {
    if (!portalData) return '';
    return portalData.items
      .map((entry) => `${entry.item.id}:${entry.item.thumbnailKey ?? ''}`)
      .join('|');
  }, [portalData]);

  useEffect(() => {
    if (!portalData || !thumbLoadKey) {
      setThumbUrls({});
      return;
    }

    let active = true;
    const createdUrls: string[] = [];

    const uniqueEntries = new Map<number, string>();
    for (const entry of portalData.items) {
      if (entry.item.thumbnailKey) {
        uniqueEntries.set(entry.item.id, entry.item.thumbnailKey);
      }
    }

    const loadThumbs = async () => {
      const next: Record<number, string> = {};
      await Promise.all(
        Array.from(uniqueEntries.entries()).map(async ([contentId, key]) => {
          const res = await appContainer.fileUploadService.openPublicMediaAsync(key);
          if (!active || !res.ok || !res.bytes || !res.metadata) return;
          const copy = new Uint8Array(res.bytes.byteLength);
          copy.set(res.bytes);
          const blob = new Blob([copy.buffer], { type: res.metadata.mimeType });
          const url = URL.createObjectURL(blob);
          createdUrls.push(url);
          next[contentId] = url;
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
    setSearchInput('');
    setAppliedQuery('');
  };

  if (!isAgeReady || !isAuthReady) {
    return (
      <MainLayout currentRoute={currentRoute}>
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-10">
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-8 text-center text-sm text-[var(--color-muted)]">
            {t('books.portal.loading')}
          </div>
        </div>
      </MainLayout>
    );
  }

  if (!isBooksEnabled || isDisabled) {
    return <NotFoundPage currentRoute={currentRoute} />;
  }

  const totalCount = portalData?.allAllowedBooksCount ?? 0;
  const featuredBooks = portalData?.featuredBooks ?? [];
  const availableTopics = portalData?.availableTopics ?? [];
  const hasFiltersActive = selectedTopicId !== 'all' || appliedQuery.length > 0;

  return (
    <MainLayout currentRoute={currentRoute}>
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 sm:space-y-8">
        {/* Curatorial Library Heading */}
        <PageHeader
          eyebrow={t('books.portal.badge')}
          eyebrowIcon={<BookOpen aria-hidden="true" />}
          tone="brand"
          title={t('books.portal.title')}
          subtitle={t('books.portal.subtitle')}
          trailing={
            isChildMode ? (
              <div
                data-testid="child-mascot-greeting-books"
                className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-[20px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-card)]"
              >
                <ChildMascot variant="greeting" size="sm" />
                <span className="text-xs sm:text-sm font-bold text-[var(--text-primary)] leading-snug max-w-[190px]">
                  {t('child5a.mascot.booksGreeting')}
                </span>
              </div>
            ) : undefined
          }
        />

        {/* Stage 48: Admin visual placement slot for Portals Header */}
        <VisualElementSlot slot="portals_header" />

        {isLoading && !portalData ? (
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-8 text-center text-sm text-[var(--color-muted)]">
            {t('books.portal.loading')}
          </div>
        ) : (
          <>
            {/* Search & Topic Filter Toolbar */}
            <section className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[16px] shadow-[var(--shadow-card)] p-4 sm:p-5 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <label
                    htmlFor="books-topic-filter"
                    className="text-xs sm:text-sm font-semibold text-[var(--color-text)] whitespace-nowrap"
                  >
                    {t('books.portal.topicFilterLabel')}:
                  </label>
                  <select
                    id="books-topic-filter"
                    value={selectedTopicId}
                    onChange={(e) => setSelectedTopicId(e.target.value)}
                    className="min-h-[42px] px-3 py-2 text-xs sm:text-sm rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] text-[var(--color-text)] focus:outline-2 focus:outline-[var(--color-primary)]"
                  >
                    <option value="all">
                      {t('books.portal.topicFilterAll', {
                        count: toPersianDigits(totalCount),
                      })}
                    </option>
                    {availableTopics.map((topic) => (
                      <option key={topic.id} value={String(topic.id)}>
                        {topic.name}
                      </option>
                    ))}
                  </select>
                </div>

                <form
                  onSubmit={handleSearchSubmit}
                  className="flex flex-wrap items-center gap-2 w-full lg:w-auto"
                >
                  <label htmlFor="books-portal-search" className="sr-only">
                    {t('books.portal.searchLabel')}
                  </label>
                  <div className="relative flex-1 min-w-[260px] sm:w-80">
                    <Search
                      className="w-4 h-4 text-[var(--text-muted)] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="books-portal-search"
                      type="search"
                      value={searchInput}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSearchInput(val);
                        if (!val.trim()) {
                          setAppliedQuery('');
                        }
                      }}
                      placeholder={t('books.portal.searchPlaceholder')}
                      className="w-full min-h-[42px] ps-9 pe-3 py-2 text-xs sm:text-sm rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-2 focus:outline-[var(--brand-primary)]"
                    />
                  </div>
                  <Button type="submit" variant="secondary" size="sm">
                    {t('liveSearch.button')}
                  </Button>
                  {hasFiltersActive && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleClearFilters}
                      startIcon={<X className="w-4 h-4" />}
                    >
                      {t('books.portal.searchClear')}
                    </Button>
                  )}
                </form>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[var(--color-muted)] tabular-nums-strict">
                  {t('books.portal.resultsCount', {
                    count: toPersianDigits(portalData?.items.length ?? 0),
                  })}
                </p>

                {effectiveAgeGroup && !showAllAges && (portalData?.hiddenByAgeCount ?? 0) > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-xs bg-[var(--color-info-bg)] text-[var(--color-info-text)] border border-[var(--color-info-border)] rounded-[var(--radius-control)] px-3 py-1.5">
                    <span>
                      {t('portals.ageFilter.hiddenNotice', {
                        count: toPersianDigits(portalData?.hiddenByAgeCount ?? 0),
                        age: effectiveAgeGroup.name,
                      })}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAllAges(true)}
                      className="font-bold underline underline-offset-2 hover:opacity-80"
                    >
                      {t('catalog.filters.showAllAges')}
                    </button>
                  </div>
                )}

                {effectiveAgeGroup && showAllAges && (
                  <div className="flex flex-wrap items-center gap-2 text-xs bg-[var(--color-surface-alt)] text-[var(--color-text)] border border-[var(--color-border)] rounded-[var(--radius-control)] px-3 py-1.5">
                    <span>{t('portals.ageFilter.showingAllNotice')}</span>
                    <button
                      type="button"
                      onClick={() => setShowAllAges(false)}
                      className="font-semibold text-[var(--color-primary)] hover:underline underline-offset-2"
                    >
                      {t('portals.ageFilter.backToAgeButton', { age: effectiveAgeGroup.name })}
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* Empty State or Featured + Topic Shelves + Uncategorized Fallback */}
            {!portalData || portalData.items.length === 0 ? (
              <EmptyStateCard
                icon={<BookOpen aria-hidden="true" />}
                illustration={isChildMode ? <ChildMascot variant="empty" size="lg" /> : undefined}
                title={isChildMode ? t('child5a.empty.booksTitle') : t('books.portal.emptyTitle')}
                subtitle={isChildMode ? t('child5a.empty.booksBody') : t('books.portal.emptyBody')}
                actions={
                  <>
                    {!isChildMode &&
                    portalEffectiveAgeGroup &&
                    !showAllAges &&
                    (portalData?.hiddenByAgeCount ?? 0) > 0 ? (
                      <Button variant="primary" size="sm" onClick={() => setShowAllAges(true)}>
                        {t('catalog.filters.showAllAges')}
                      </Button>
                    ) : (
                      <Button variant="primary" size="sm" onClick={() => navigateToHash('/content')}>
                        {isChildMode
                          ? t('child5a.empty.exploreButton')
                          : t('books.portal.emptyCatalogButton')}
                      </Button>
                    )}
                    {hasFiltersActive && (
                      <Button variant="outline" size="sm" onClick={handleClearFilters}>
                        {t('books.portal.searchClear')}
                      </Button>
                    )}
                    {!isChildMode &&
                      portalEffectiveAgeGroup &&
                      !showAllAges &&
                      (portalData?.hiddenByAgeCount ?? 0) > 0 && (
                        <Button variant="outline" size="sm" onClick={() => navigateToHash('/content')}>
                          {t('books.portal.emptyCatalogButton')}
                        </Button>
                      )}
                  </>
                }
              />
            ) : (
              (() => {
                const shelfCoveredIds = new Set<number>();
                for (const shelf of portalData.shelves) {
                  for (const entry of shelf.items) {
                    shelfCoveredIds.add(entry.item.id);
                  }
                }
                const uncategorizedBooks = portalData.items.filter(
                  (entry) => !shelfCoveredIds.has(entry.item.id),
                );
                return (
                  <div className="space-y-9">
                    {/* Featured Books Shelf */}
                    {featuredBooks.length > 0 && (
                      <section className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--color-border)]">
                          <h2 className="text-lg sm:text-xl font-bold text-[var(--color-text)] flex items-center gap-2">
                            <Sparkles className="w-5 h-5 text-[var(--color-primary)] shrink-0" aria-hidden="true" />
                            <span>{t('books.portal.featuredSectionTitle')}</span>
                          </h2>
                          <span className="text-xs font-medium text-[var(--color-muted)] tabular-nums-strict">
                            {t('books.portal.shelf.countLabel', {
                              count: toPersianDigits(featuredBooks.length),
                            })}
                          </span>
                        </div>

                        <div className="rassam-child-stagger-grid grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
                          {featuredBooks.map((entry) => (
                            <BookShowcaseCard
                              key={`featured-${entry.item.id}`}
                              entry={entry}
                              thumbnailUrl={thumbUrls[entry.item.id]}
                              isChildMode={isChildMode}
                            />
                          ))}
                        </div>
                      </section>
                    )}

                    {/* Topic Shelves */}
                    {portalData.shelves.map((shelf) => (
                      <section key={shelf.id} className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--color-border)]">
                          <h2 className="text-lg sm:text-xl font-bold text-[var(--color-text)]">
                            {t('books.portal.shelf.topicPrefix', { topic: shelf.topic.name })}
                          </h2>
                          <span className="text-xs font-medium text-[var(--color-muted)] tabular-nums-strict">
                            {t('books.portal.shelf.countLabel', {
                              count: toPersianDigits(shelf.items.length),
                            })}
                          </span>
                        </div>

                        <div className="rassam-child-stagger-grid grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
                          {shelf.items.map((entry) => (
                            <BookShowcaseCard
                              key={`${shelf.id}-${entry.item.id}`}
                              entry={entry}
                              thumbnailUrl={thumbUrls[entry.item.id]}
                              isChildMode={isChildMode}
                            />
                          ))}
                        </div>
                      </section>
                    ))}

                    {/* Uncategorized / General Books Fallback Shelf so zero published books go unseen */}
                    {uncategorizedBooks.length > 0 && (
                      <section className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--color-border)]">
                          <h2 className="text-lg sm:text-xl font-bold text-[var(--color-text)]">
                            {t('books.portal.uncategorizedTitle')}
                          </h2>
                          <span className="text-xs font-medium text-[var(--color-muted)] tabular-nums-strict">
                            {t('books.portal.shelf.countLabel', {
                              count: toPersianDigits(uncategorizedBooks.length),
                            })}
                          </span>
                        </div>

                        <div className="rassam-child-stagger-grid grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
                          {uncategorizedBooks.map((entry) => (
                            <BookShowcaseCard
                              key={`uncat-${entry.item.id}`}
                              entry={entry}
                              thumbnailUrl={thumbUrls[entry.item.id]}
                              isChildMode={isChildMode}
                            />
                          ))}
                        </div>
                      </section>
                    )}
                  </div>
                );
              })()
            )}
          </>
        )}
      </div>
    </MainLayout>
  );
}
