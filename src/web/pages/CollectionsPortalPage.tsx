import {
  BookOpen,
  Clock,
  FolderKanban,
  Layers,
  ListOrdered,
  Search,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  COLLECTION_KINDS,
  type CollectionKind,
} from '../../core/domain/collections';
import {
  buildCollectionActorKey,
  type PublicCollectionListItem,
} from '../../core/services/collectionService';
import { useAuth } from '../auth/AuthContext';
import { Button, Pagination } from '../components/ui';
import { useAge } from '../context/AgeContext';
import { useLocale } from '../context/LocaleContext';
import { usePageMeta } from '../hooks/usePageMeta';
import { MainLayout } from '../layouts/MainLayout';
import type { ResourceKey } from '../resources/fa';
import { formatNumber } from '../resources/formatters';
import { t } from '../resources/i18n';
import { navigateToHash } from '../router/HashRouter';
import { appContainer } from '../services/appContainer';

export interface CollectionsPortalPageProps {
  currentRoute: string;
}

function getKindIcon(kind: CollectionKind) {
  switch (kind) {
    case 'Course':
      return <BookOpen className="w-6 h-6 text-[var(--color-primary)]" aria-hidden="true" />;
    case 'Series':
      return <ListOrdered className="w-6 h-6 text-[var(--color-primary)]" aria-hidden="true" />;
    case 'Dossier':
    default:
      return <FolderKanban className="w-6 h-6 text-[var(--color-primary)]" aria-hidden="true" />;
  }
}

function getKindLabelKey(kind: CollectionKind | 'all'): ResourceKey {
  return `collections.kind.${kind}` as ResourceKey;
}

export function CollectionsPortalPage({
  currentRoute,
}: CollectionsPortalPageProps) {
  const { currentUser, siteTitle, isAuthReady } = useAuth();
  const { effectiveAgeGroup, isAgeReady } = useAge();
  const { language } = useLocale();

  const [kindFilter, setKindFilter] = useState<CollectionKind | 'all'>('all');
  const [searchInput, setSearchInput] = useState<string>('');
  const [appliedSearch, setAppliedSearch] = useState<string>('');
  const [page, setPage] = useState<number>(1);

  const [items, setItems] = useState<PublicCollectionListItem[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [hiddenByAgeCount, setHiddenByAgeCount] = useState<number>(0);
  const [showAllAges, setShowAllAges] = useState<boolean>(false);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [coverUrls, setCoverUrls] = useState<Record<number, string>>({});
  const coverUrlsRef = useRef<Record<number, string>>({});

  useEffect(() => {
    setShowAllAges(false);
  }, [effectiveAgeGroup?.id]);

  usePageMeta({
    currentRoute,
    siteTitle,
    pageTitle: t('meta.title.collections'),
    description: t('collections.portal.subtitle'),
  });

  const actorKey = useMemo(() => {
    const visitorId = appContainer.visitorIdStorage.getOrCreateVisitorId();
    return buildCollectionActorKey(currentUser?.id ?? null, visitorId);
  }, [currentUser?.id]);

  const loadCollections = useCallback(async () => {
    if (!isAgeReady || !isAuthReady) {
      return;
    }
    setIsLoading(true);
    try {
      await appContainer.ensureInitializedAtStartup();
      const res = await appContainer.collectionService.listPublicCollectionsAsync({
        activeAgeGroup: showAllAges ? null : effectiveAgeGroup,
        kind: kindFilter,
        search: appliedSearch,
        page,
        pageSize: 12,
        actorKey,
      });
      setItems(res.items);
      setTotalCount(res.totalCount);
      setHiddenByAgeCount(res.hiddenByAgeCount ?? 0);
      setTotalPages(res.totalPages);
    } finally {
      setIsLoading(false);
    }
  }, [
    isAgeReady,
    isAuthReady,
    effectiveAgeGroup,
    showAllAges,
    kindFilter,
    appliedSearch,
    page,
    actorKey,
  ]);

  useEffect(() => {
    void loadCollections();
  }, [loadCollections, language]);

  useEffect(() => {
    const onMutated = () => {
      void loadCollections();
    };
    window.addEventListener('meraj:collections-changed', onMutated);
    return () => {
      window.removeEventListener('meraj:collections-changed', onMutated);
    };
  }, [loadCollections]);

  // Resolve cover image blob URLs cleanly and revoke previous URLs on change/unmount
  useEffect(() => {
    let active = true;
    const createdUrls: string[] = [];

    const loadCovers = async () => {
      const nextMap: Record<number, string> = {};
      await Promise.all(
        items.map(async (entry) => {
          const key = entry.collection.coverImageKey;
          if (!key) {
            return;
          }
          try {
            const file = await appContainer.fileStorage.openReadAsync(key);
            if (!file || !active) {
              return;
            }
            const copy = new Uint8Array(file.bytes.byteLength);
            copy.set(file.bytes);
            const blob = new Blob([copy.buffer], {
              type: file.metadata.mimeType || 'image/jpeg',
            });
            const url = URL.createObjectURL(blob);
            createdUrls.push(url);
            nextMap[entry.collection.id] = url;
          } catch {
            // Fallback visual renders gracefully when cover is unavailable
          }
        }),
      );

      if (!active) {
        for (const u of createdUrls) {
          URL.revokeObjectURL(u);
        }
        return;
      }

      for (const prevUrl of Object.values(coverUrlsRef.current)) {
        URL.revokeObjectURL(prevUrl);
      }
      coverUrlsRef.current = nextMap;
      setCoverUrls(nextMap);
    };

    void loadCovers();

    return () => {
      active = false;
      for (const u of createdUrls) {
        URL.revokeObjectURL(u);
      }
    };
  }, [items]);

  useEffect(() => {
    return () => {
      for (const prevUrl of Object.values(coverUrlsRef.current)) {
        URL.revokeObjectURL(prevUrl);
      }
      coverUrlsRef.current = {};
    };
  }, []);

  const handleSearchSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setPage(1);
    setAppliedSearch(searchInput.trim());
  };

  const handleClearSearch = () => {
    setSearchInput('');
    setAppliedSearch('');
    setPage(1);
  };

  const handleSelectKind = (nextKind: CollectionKind | 'all') => {
    setKindFilter(nextKind);
    setPage(1);
  };

  const filterTabs: Array<CollectionKind | 'all'> = ['all', ...COLLECTION_KINDS];

  return (
    <MainLayout currentRoute={currentRoute}>
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-8">
        {/* Editorial Portal Header */}
        <header className="space-y-4 border-b border-[var(--color-border)] pb-6">
          <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-[var(--color-muted)]">
            <Layers className="w-4 h-4 text-[var(--color-primary)] shrink-0" aria-hidden="true" />
            <span>{t('layout.nav.collections')}</span>
            {!isLoading && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums-strict">
                  {t('collections.portal.resultsCount', {
                    count: formatNumber(totalCount),
                  })}
                </span>
              </>
            )}
          </div>

          <h1 className="text-2xl sm:text-4xl font-bold text-[var(--color-text)] leading-tight text-balance max-w-3xl">
            {t('collections.portal.title')}
          </h1>

          <p className="text-sm sm:text-base text-[var(--color-muted)] leading-relaxed max-w-2xl">
            {t('collections.portal.subtitle')}
          </p>

          {/* Interactive Kind Tabs & Search Bar */}
          <div className="pt-2 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div
              role="tablist"
              aria-label={t('collections.portal.title')}
              className="flex flex-wrap items-center gap-1.5 p-1 bg-[var(--color-surface-alt)] border border-[var(--color-border)] rounded-[var(--radius-control)] w-fit max-w-full"
            >
              {filterTabs.map((tab) => {
                const isActive = kindFilter === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => handleSelectKind(tab)}
                    className={`min-h-[40px] px-3.5 py-2 text-xs sm:text-sm font-medium rounded-[calc(var(--radius-control)-2px)] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)] ${
                      isActive
                        ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)]'
                        : 'text-[var(--color-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface)]'
                    }`}
                  >
                    {t(getKindLabelKey(tab))}
                  </button>
                );
              })}
            </div>

            <form
              onSubmit={handleSearchSubmit}
              className="flex items-center gap-2 w-full lg:w-auto lg:min-w-[320px]"
            >
              <label htmlFor="collections-search-input" className="sr-only">
                {t('collections.portal.searchLabel')}
              </label>
              <div className="relative flex-1">
                <input
                  id="collections-search-input"
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder={t('collections.portal.searchPlaceholder')}
                  className="w-full min-h-[42px] px-3.5 pe-9 text-sm bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] rounded-[var(--radius-control)] focus:outline-none focus:border-[var(--color-primary)]"
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={handleClearSearch}
                    aria-label={t('collections.portal.clearSearch')}
                    className="absolute inset-y-0 end-1.5 inline-flex items-center justify-center w-8 text-[var(--color-muted)] hover:text-[var(--color-text)]"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>
              <Button
                type="submit"
                variant="secondary"
                size="md"
                startIcon={<Search className="w-4 h-4" />}
              >
                {t('collections.portal.searchButton')}
              </Button>
            </form>
          </div>

          {effectiveAgeGroup && !showAllAges && hiddenByAgeCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-[var(--color-info-bg)] text-[var(--color-info-text)] border border-[var(--color-info-border)] rounded-[var(--radius-control)] px-3.5 py-2">
              <span>
                {t('portals.ageFilter.hiddenNotice', {
                  count: formatNumber(hiddenByAgeCount),
                  age: effectiveAgeGroup.name,
                })}
              </span>
              <button
                type="button"
                onClick={() => {
                  setPage(1);
                  setShowAllAges(true);
                }}
                className="font-bold underline underline-offset-2 hover:opacity-80"
              >
                {t('catalog.filters.showAllAges')}
              </button>
            </div>
          )}

          {effectiveAgeGroup && showAllAges && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-[var(--color-surface-alt)] text-[var(--color-text)] border border-[var(--color-border)] rounded-[var(--radius-control)] px-3.5 py-2">
              <span>{t('portals.ageFilter.showingAllNotice')}</span>
              <button
                type="button"
                onClick={() => {
                  setPage(1);
                  setShowAllAges(false);
                }}
                className="font-semibold text-[var(--color-primary)] hover:underline underline-offset-2"
              >
                {t('portals.ageFilter.backToAgeButton', { age: effectiveAgeGroup.name })}
              </button>
            </div>
          )}
        </header>

        {/* Results Grid */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] overflow-hidden p-5 space-y-4 animate-pulse"
              >
                <div className="aspect-[16/9] rounded-[calc(var(--radius-card)-4px)] bg-[var(--color-surface-alt)]" />
                <div className="h-4 w-1/3 rounded bg-[var(--color-surface-alt)]" />
                <div className="h-6 w-4/5 rounded bg-[var(--color-surface-alt)]" />
                <div className="h-4 w-full rounded bg-[var(--color-surface-alt)]" />
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-8 sm:p-12 text-center space-y-3">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] mx-auto">
              <Layers className="w-6 h-6 text-[var(--color-muted)]" aria-hidden="true" />
            </div>
            <h2 className="text-lg font-bold text-[var(--color-text)]">
              {t('collections.portal.emptyTitle')}
            </h2>
            <p className="text-sm text-[var(--color-muted)] max-w-md mx-auto leading-relaxed">
              {t('collections.portal.emptyBody')}
            </p>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              {effectiveAgeGroup && !showAllAges && hiddenByAgeCount > 0 && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setPage(1);
                    setShowAllAges(true);
                  }}
                >
                  {t('catalog.filters.showAllAges')}
                </Button>
              )}
              {(appliedSearch || kindFilter !== 'all') && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setKindFilter('all');
                    handleClearSearch();
                  }}
                >
                  {t('collections.kind.all')}
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigateToHash('/content')}
              >
                {t('home.page.exploreCatalogButton')}
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {items.map((entry) => {
              const { collection } = entry;
              const coverUrl = coverUrls[collection.id];
              const ageLabel =
                entry.ageGroups.length > 0
                  ? entry.ageGroups.map((ag) => ag.name).join('، ')
                  : t('collections.portal.allAges');
              const detailHref = `#/collections/${encodeURIComponent(collection.slug)}`;
              const hasProgress =
                entry.progress !== null &&
                entry.progress.totalCount > 0 &&
                entry.progress.completedCount > 0;

              return (
                <article
                  key={collection.id}
                  className="group bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5"
                >
                  {/* Cover or Styled Editorial Fallback */}
                  <a
                    href={detailHref}
                    className="block aspect-[16/9] bg-[var(--color-surface-alt)] border-b border-[var(--color-border)] overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
                  >
                    {coverUrl ? (
                      <img
                        src={coverUrl}
                        alt={collection.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="w-full h-full p-5 flex flex-col justify-between bg-[var(--color-surface-alt)]">
                        <div className="flex items-center justify-between text-xs text-[var(--color-muted)]">
                          <span className="font-semibold text-[var(--color-primary)]">
                            {t(getKindLabelKey(collection.kind))}
                          </span>
                          <span className="tabular-nums-strict">
                            {t('collections.portal.stepsCount', {
                              count: formatNumber(entry.visibleItemCount),
                            })}
                          </span>
                        </div>
                        <div className="flex items-end justify-between gap-3">
                          <span className="text-base sm:text-lg font-bold text-[var(--color-text)] line-clamp-2 leading-snug">
                            {collection.title}
                          </span>
                          <span className="shrink-0 w-10 h-10 rounded-[var(--radius-control)] bg-[var(--color-surface)] border border-[var(--color-border)] inline-flex items-center justify-center">
                            {getKindIcon(collection.kind)}
                          </span>
                        </div>
                      </div>
                    )}
                  </a>

                  {/* Card Body */}
                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-2.5">
                      {/* Clean Unboxed Kicker & Metadata */}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--color-muted)] tabular-nums-strict">
                        <span className="font-semibold text-[var(--color-primary)]">
                          {t(getKindLabelKey(collection.kind))}
                        </span>
                        {collection.isFeatured && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-[var(--color-text)]">
                              {t('collections.portal.featuredLabel')}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>{ageLabel}</span>
                      </div>

                      <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)] leading-snug">
                        <a
                          href={detailHref}
                          className="hover:text-[var(--color-primary)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
                        >
                          {collection.title}
                        </a>
                      </h2>

                      {collection.summary && (
                        <p className="text-sm text-[var(--color-muted)] leading-relaxed line-clamp-3">
                          {collection.summary}
                        </p>
                      )}
                    </div>

                    {/* Footer Meta & Progress */}
                    <div className="pt-3 border-t border-[var(--color-border)] space-y-2.5">
                      {hasProgress && entry.progress && (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-xs text-[var(--color-muted)] tabular-nums-strict">
                            <span>
                              {t('collections.portal.progressSummary', {
                                completed: formatNumber(entry.progress.completedCount),
                                total: formatNumber(entry.progress.totalCount),
                              })}
                            </span>
                            <span className="font-semibold text-[var(--color-text)]">
                              {t('collections.detail.progressPercent', {
                                percent: formatNumber(entry.progress.percent),
                              })}
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-[var(--color-surface-alt)] overflow-hidden">
                            <div
                              className="h-full bg-[var(--color-accent)] transition-all duration-200"
                              style={{ width: `${entry.progress.percent}%` }}
                            />
                          </div>
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2 text-xs text-[var(--color-muted)] tabular-nums-strict">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span>
                            {t('collections.portal.stepsCount', {
                              count: formatNumber(entry.visibleItemCount),
                            })}
                          </span>
                          {entry.totalEstimatedMinutes > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span>
                                  {t('collections.portal.durationMinutes', {
                                    minutes: formatNumber(entry.totalEstimatedMinutes),
                                  })}
                                </span>
                              </span>
                            </>
                          )}
                        </div>

                        <a
                          href={detailHref}
                          className="font-semibold text-[var(--color-primary)] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
                        >
                          {t('collections.portal.openAction')}
                        </a>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {!isLoading && totalPages > 1 && (
          <div className="pt-2">
            <Pagination
              currentPage={page}
              totalPages={totalPages}
              onPageChange={(nextPage) => setPage(nextPage)}
            />
          </div>
        )}
      </div>
    </MainLayout>
  );
}

export default CollectionsPortalPage;
