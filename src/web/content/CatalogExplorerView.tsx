import { BookOpen, Filter, Globe, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  AudienceLevel,
  ContentFormat,
  TargetGender,
} from '../../core/domain/content';
import {
  ZERO_RESULT_DEBOUNCE_MS,
  ZERO_RESULT_MIN_QUERY_LENGTH,
} from '../../core/domain/searchEnhancements';
import {
  getCanonicalDisplayAgeGroups,
  normalizeAgeGroupIdsToCanonical,
  resolveCanonicalAgeGroup,
  type Topic,
} from '../../core/domain/taxonomy';
import {
  DEFAULT_CATALOG_PAGE_SIZE,
  type CatalogSortOption,
  type CatalogTaxonomyLists,
  type PublicCatalogResult,
} from '../../core/services/contentCatalogService';
import {
  normalizeAudienceLevel,
  normalizeImpactTier,
} from '../../core/services/contentIdentityService';
import { resolveZeroResultAgeScope } from '../../core/services/zeroResultRadarService';
import { useAge } from '../context/AgeContext';
import { useLocale } from '../context/LocaleContext';
import {
  Breadcrumb,
  Button,
  ContentCard,
  EmptyStateCard,
  PageHeader,
  Pagination,
  type BreadcrumbItem,
} from '../components/ui';
import { ChildMascot } from '../components/child/ChildMascot';
import { ChildTopicBubblesBar } from '../components/child/ChildTopicBubblesBar';
import { ContinueWatchingSection } from '../components/educator/ContinueWatchingSection';
import { AGE_FILTER_CHANGED_EVENT } from '../components/layout/AgeFilterDropdown';
import { RelatedTopicsBar } from '../components/RelatedTopicsBar';
import { TopicSearchInput } from '../components/TopicSearchInput';
import { useAgeVisualTheme } from '../components/themes/AgeThemeController';
import { AgeThemeHeroBanner } from '../components/themes/AgeThemeHeroBanner';
import { VisualElementSlot } from '../components/themes/VisualElementSlot';
import { MainLayout } from '../layouts/MainLayout';
import { formatAgeGroupDisplayName } from '../resources/ageGroupFormatters';
import { formatNumber } from '../resources/formatters';
import type { ResourceKey } from '../resources/fa';
import { t } from '../resources/i18n';
import { navigateToHash } from '../router/HashRouter';
import { appContainer } from '../services/appContainer';
import { CatalogFilterSidebar } from './CatalogFilterSidebar';
import {
  buildCatalogHash,
  clearTemporaryAgeFilter,
  EMPTY_CATALOG_FILTER_STATE,
  hasExplicitAgesParam,
  loadTemporaryAgeFilter,
  parseCatalogHashState,
  saveTemporaryAgeFilter,
  type CatalogFilterState,
  type TemporaryCatalogAgeFilter,
} from './catalogHashParams';

export interface CatalogExplorerViewProps {
  mode: 'bank' | 'search';
  currentRoute: string;
}

const EMPTY_TAXONOMY: CatalogTaxonomyLists = {
  topics: [],
  tags: [],
  persons: [],
  impactLevels: [],
  ageGroups: [],
};

const EMPTY_RESULT: PublicCatalogResult = {
  items: [],
  totalCount: 0,
  page: 1,
  pageSize: DEFAULT_CATALOG_PAGE_SIZE,
  totalPages: 1,
  nextCursor: null,
  hasMore: false,
  facetsCounts: {
    topics: {},
    tags: {},
    persons: {},
    formats: {
      Video: 0,
      Audio: 0,
      Article: 0,
      Image: 0,
      Pdf: 0,
      Presentation: 0,
      Book: 0,
      Film: 0,
    },
    impactLevels: {},
    ageGroups: {},
  },
  expandedTopicIds: [],
};

const SORT_OPTIONS: ReadonlyArray<{ value: CatalogSortOption; labelKey: ResourceKey }> = [
  { value: 'latest', labelKey: 'catalog.sort.latest' },
  { value: 'most_viewed', labelKey: 'catalog.sort.most_viewed' },
  { value: 'most_liked', labelKey: 'catalog.sort.most_liked' },
];

function toggleArrayItem<T>(list: readonly T[], target: T): T[] {
  return list.includes(target)
    ? list.filter((item) => item !== target)
    : [...list, target];
}

function buildTopicAncestorsChain(topicId: number, topics: readonly Topic[]): Topic[] {
  const byId = new Map<number, Topic>(topics.map((topic) => [topic.id, topic]));
  const chain: Topic[] = [];
  const visited = new Set<number>();
  let cursor: number | null = topicId;

  while (cursor !== null && !visited.has(cursor)) {
    visited.add(cursor);
    const found = byId.get(cursor);
    if (!found) {
      break;
    }
    chain.push(found);
    cursor = found.parentId;
  }

  return chain.reverse();
}

export function CatalogExplorerView({ mode, currentRoute }: CatalogExplorerViewProps) {
  const { activeAgeGroups, effectiveAgeGroup } = useAge();
  const { activeAgeTheme, setSelectedFilterAgeKeys } = useAgeVisualTheme();
  const isChildMode = activeAgeTheme === 'child';
  const { language } = useLocale();
  const basePath: '/content' | '/search' = mode === 'search' ? '/search' : '/content';

  const filterState = useMemo(() => parseCatalogHashState(currentRoute), [currentRoute]);
  const urlHasExplicitAges = useMemo(() => hasExplicitAgesParam(currentRoute), [currentRoute]);
  const [savedTempAgeFilter, setSavedTempAgeFilter] = useState<TemporaryCatalogAgeFilter | null>(
    () => loadTemporaryAgeFilter(),
  );
  const [searchInputText, setSearchInputText] = useState<string>(filterState.query);
  const [result, setResult] = useState<PublicCatalogResult>(EMPTY_RESULT);
  const [taxonomy, setTaxonomy] = useState<CatalogTaxonomyLists>(EMPTY_TAXONOMY);
  const [thumbnailUrls, setThumbnailUrls] = useState<Record<number, string>>({});
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState<boolean>(false);
  const [explicitSubmitNonce, setExplicitSubmitNonce] = useState<number>(0);
  const pendingExplicitSubmitRef = useRef<boolean>(false);

  const allKnownAgeGroups = useMemo(
    () => (taxonomy.ageGroups.length > 0 ? taxonomy.ageGroups : activeAgeGroups),
    [taxonomy.ageGroups, activeAgeGroups],
  );
  const canonicalAgeGroups = useMemo(
    () => getCanonicalDisplayAgeGroups(allKnownAgeGroups),
    [allKnownAgeGroups],
  );
  const effectiveCanonicalAge = useMemo(
    () => resolveCanonicalAgeGroup(effectiveAgeGroup, allKnownAgeGroups),
    [effectiveAgeGroup, allKnownAgeGroups],
  );

  // Sync URL explicit ages param into sessionStorage so navigating to a content detail page & returning preserves selection
  useEffect(() => {
    if (urlHasExplicitAges) {
      const nextSaved: TemporaryCatalogAgeFilter = {
        filterAgeGroupIds: filterState.ageFilterCleared ? [] : filterState.filterAgeGroupIds,
        ageFilterCleared: filterState.ageFilterCleared,
      };
      saveTemporaryAgeFilter(nextSaved);
      setSavedTempAgeFilter(nextSaved);
    } else {
      setSavedTempAgeFilter(loadTemporaryAgeFilter());
    }
  }, [urlHasExplicitAges, filterState.filterAgeGroupIds, filterState.ageFilterCleared]);

  // Listen for header AgeFilterDropdown / Child-Footer exit events
  useEffect(() => {
    const syncFromHeader = () => {
      const saved = loadTemporaryAgeFilter();
      setSavedTempAgeFilter(saved);
      if (urlHasExplicitAges) {
        navigateToHash(
          buildCatalogHash(basePath, {
            ...filterState,
            filterAgeGroupIds: saved?.filterAgeGroupIds ?? [],
            ageFilterCleared: saved?.ageFilterCleared ?? false,
            page: 1,
          }),
        );
      }
    };
    window.addEventListener(AGE_FILTER_CHANGED_EVENT, syncFromHeader);
    return () => {
      window.removeEventListener(AGE_FILTER_CHANGED_EVENT, syncFromHeader);
    };
  }, [urlHasExplicitAges, basePath, filterState]);

  const effectiveAgeFilterCleared = useMemo<boolean>(() => {
    if (urlHasExplicitAges) {
      return filterState.ageFilterCleared;
    }
    return savedTempAgeFilter?.ageFilterCleared ?? false;
  }, [urlHasExplicitAges, filterState.ageFilterCleared, savedTempAgeFilter]);

  // Stage 43 + 43b: Respect explicit URL ages or restored sessionStorage temp filter; otherwise auto-check user's canonical age group
  const effectiveFilterAgeGroupIds = useMemo<number[]>(() => {
    if (urlHasExplicitAges) {
      if (filterState.ageFilterCleared) {
        return [];
      }
      if (filterState.filterAgeGroupIds.length > 0) {
        return normalizeAgeGroupIdsToCanonical(filterState.filterAgeGroupIds, allKnownAgeGroups);
      }
    } else if (savedTempAgeFilter) {
      if (savedTempAgeFilter.ageFilterCleared) {
        return [];
      }
      if (savedTempAgeFilter.filterAgeGroupIds.length > 0) {
        return normalizeAgeGroupIdsToCanonical(
          savedTempAgeFilter.filterAgeGroupIds,
          allKnownAgeGroups,
        );
      }
    }

    if (effectiveCanonicalAge) {
      return [effectiveCanonicalAge.id];
    }
    return [];
  }, [
    urlHasExplicitAges,
    filterState.filterAgeGroupIds,
    filterState.ageFilterCleared,
    savedTempAgeFilter,
    effectiveCanonicalAge,
    allKnownAgeGroups,
  ]);

  // Stage 43b: Detect whether active catalog age filter differs from the user's default profile age
  const isTemporaryAgeFilterActive = useMemo<boolean>(() => {
    if (effectiveCanonicalAge) {
      if (effectiveAgeFilterCleared) {
        return true;
      }
      return (
        effectiveFilterAgeGroupIds.length !== 1 ||
        effectiveFilterAgeGroupIds[0] !== effectiveCanonicalAge.id
      );
    }
    return effectiveFilterAgeGroupIds.length > 0;
  }, [effectiveCanonicalAge, effectiveAgeFilterCleared, effectiveFilterAgeGroupIds]);

  const selectedCanonicalAgeNames = useMemo<string[]>(() => {
    const byId = new Map(canonicalAgeGroups.map((g) => [g.id, formatAgeGroupDisplayName(g)]));
    return effectiveFilterAgeGroupIds
      .map((id) => byId.get(id))
      .filter((name): name is string => Boolean(name));
  }, [canonicalAgeGroups, effectiveFilterAgeGroupIds, language]);

  // Stage 48: Synchronize checked age checkboxes (Single Source of Truth) into AgeThemeController
  useEffect(() => {
    const keyById = new Map(canonicalAgeGroups.map((g) => [g.id, g.key]));
    const checkedKeys = effectiveFilterAgeGroupIds
      .map((id) => keyById.get(id))
      .filter((k): k is NonNullable<typeof k> => Boolean(k));
    setSelectedFilterAgeKeys(checkedKeys);
  }, [canonicalAgeGroups, effectiveFilterAgeGroupIds, setSelectedFilterAgeKeys]);

  const sidebarFilterState = useMemo<CatalogFilterState>(
    () => ({
      ...filterState,
      filterAgeGroupIds: effectiveFilterAgeGroupIds,
      ageFilterCleared: effectiveAgeFilterCleared,
    }),
    [filterState, effectiveFilterAgeGroupIds, effectiveAgeFilterCleared],
  );

  useEffect(() => {
    setSearchInputText(filterState.query);
  }, [filterState.query]);

  useEffect(() => {
    let active = true;
    const createdUrls: string[] = [];

    const loadCatalog = async () => {
      setIsLoading(true);
      try {
        await appContainer.ensureInitializedAtStartup();
        const isAgeExplicitlyCleared =
          effectiveAgeFilterCleared && effectiveFilterAgeGroupIds.length === 0;
        const isViewingDifferentAge =
          effectiveFilterAgeGroupIds.length > 0 &&
          effectiveCanonicalAge !== null &&
          !effectiveFilterAgeGroupIds.includes(effectiveCanonicalAge.id);
        const bypassChildHardFilter = isAgeExplicitlyCleared || isViewingDifferentAge;

        const { result: queriedResult, taxonomy: loadedTaxonomy } =
          await appContainer.contentCatalogService.queryCatalogAsync({
            query: filterState.query,
            topicIds: filterState.topicIds,
            tagIds: filterState.tagIds,
            personIds: filterState.personIds,
            formats: filterState.formats,
            impactLevelIds: filterState.impactLevelIds,
            filterAgeGroupIds: effectiveFilterAgeGroupIds,
            targetGender: filterState.targetGender,
            audienceLevel: filterState.audienceLevel,
            isInternationalOnly: filterState.isInternationalOnly,
            onlyNab: filterState.onlyNab,
            sort: filterState.sort,
            page: filterState.page,
            activeAgeGroup: bypassChildHardFilter ? null : effectiveCanonicalAge,
            bypassChildHardFilter,
            language,
          });

        if (!active) {
          return;
        }
        setResult(queriedResult);
        setTaxonomy(loadedTaxonomy);

        const nextUrls: Record<number, string> = {};
        await Promise.all(
          queriedResult.items.map(async ({ item }) => {
            if (!item.thumbnailKey) {
              return;
            }
            const media = await appContainer.fileUploadService.openPublicMediaAsync(
              item.thumbnailKey,
            );
            if (!active || !media.ok || !media.bytes || !media.metadata) {
              return;
            }
            const copy = new Uint8Array(media.bytes.byteLength);
            copy.set(media.bytes);
            const blob = new Blob([copy.buffer], { type: media.metadata.mimeType });
            const url = URL.createObjectURL(blob);
            createdUrls.push(url);
            nextUrls[item.id] = url;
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

    void loadCatalog();

    return () => {
      active = false;
      for (const url of createdUrls) {
        URL.revokeObjectURL(url);
      }
    };
  }, [
    filterState,
    effectiveFilterAgeGroupIds,
    effectiveAgeFilterCleared,
    effectiveCanonicalAge,
    language,
  ]);

  // Stage 43b: Zero-Result Search Radar (800ms debounce or immediate on explicit submit)
  useEffect(() => {
    const trimmedQuery = filterState.query.trim();
    if (
      isLoading ||
      result.totalCount > 0 ||
      trimmedQuery.length < ZERO_RESULT_MIN_QUERY_LENGTH
    ) {
      return;
    }

    const ageScope = resolveZeroResultAgeScope({
      filterAgeGroupIds: effectiveFilterAgeGroupIds,
      allAgeGroups: allKnownAgeGroups,
      ageFilterCleared: effectiveAgeFilterCleared,
      activeAgeGroup: effectiveCanonicalAge,
    });

    if (pendingExplicitSubmitRef.current) {
      pendingExplicitSubmitRef.current = false;
      void appContainer.zeroResultRadarService.recordZeroResultSearchAsync({
        rawQuery: trimmedQuery,
        ageScope,
      });
      return;
    }

    const timer = window.setTimeout(() => {
      void appContainer.zeroResultRadarService.recordZeroResultSearchAsync({
        rawQuery: trimmedQuery,
        ageScope,
      });
    }, ZERO_RESULT_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
    };
  }, [
    isLoading,
    result.totalCount,
    filterState.query,
    effectiveFilterAgeGroupIds,
    effectiveAgeFilterCleared,
    allKnownAgeGroups,
    effectiveCanonicalAge,
    explicitSubmitNonce,
  ]);

  const navigateWithState = (nextState: CatalogFilterState) => {
    const hash = buildCatalogHash(basePath, nextState);
    navigateToHash(hash.slice(1));
  };

  const handleToggleTopic = (topicId: number) => {
    navigateWithState({
      ...sidebarFilterState,
      topicIds: toggleArrayItem(filterState.topicIds, topicId),
      page: 1,
    });
  };

  const handleSelectRelatedTopic = (topicId: number) => {
    const hash = buildCatalogHash('/content', {
      ...sidebarFilterState,
      query: '',
      topicIds: [topicId],
      page: 1,
    });
    navigateToHash(hash.slice(1));
  };

  const handleToggleFormat = (format: ContentFormat) => {
    navigateWithState({
      ...sidebarFilterState,
      formats: toggleArrayItem(filterState.formats, format),
      page: 1,
    });
  };

  const handleToggleTag = (tagId: number) => {
    navigateWithState({
      ...sidebarFilterState,
      tagIds: toggleArrayItem(filterState.tagIds, tagId),
      page: 1,
    });
  };

  const handleTogglePerson = (personId: number) => {
    navigateWithState({
      ...sidebarFilterState,
      personIds: toggleArrayItem(filterState.personIds, personId),
      page: 1,
    });
  };

  const handleToggleImpact = (impactId: number) => {
    navigateWithState({
      ...sidebarFilterState,
      impactLevelIds: toggleArrayItem(filterState.impactLevelIds, impactId),
      page: 1,
    });
  };

  const handleToggleAgeGroup = (ageGroupId: number) => {
    const nextAgeIds = toggleArrayItem(effectiveFilterAgeGroupIds, ageGroupId);
    const nextCleared = nextAgeIds.length === 0;
    const isBackToDefault =
      effectiveCanonicalAge !== null &&
      !nextCleared &&
      nextAgeIds.length === 1 &&
      nextAgeIds[0] === effectiveCanonicalAge.id;

    if (isBackToDefault) {
      clearTemporaryAgeFilter();
      setSavedTempAgeFilter(null);
    } else {
      const nextSaved: TemporaryCatalogAgeFilter = {
        filterAgeGroupIds: nextAgeIds,
        ageFilterCleared: nextCleared,
      };
      saveTemporaryAgeFilter(nextSaved);
      setSavedTempAgeFilter(nextSaved);
    }

    navigateWithState({
      ...sidebarFilterState,
      filterAgeGroupIds: isBackToDefault ? [] : nextAgeIds,
      ageFilterCleared: isBackToDefault ? false : nextCleared,
      page: 1,
    });
  };

  const handleShowAllAges = () => {
    const nextSaved: TemporaryCatalogAgeFilter = {
      filterAgeGroupIds: [],
      ageFilterCleared: true,
    };
    saveTemporaryAgeFilter(nextSaved);
    setSavedTempAgeFilter(nextSaved);
    navigateWithState({
      ...sidebarFilterState,
      filterAgeGroupIds: [],
      ageFilterCleared: true,
      page: 1,
    });
  };

  const handleResetToMyAge = () => {
    clearTemporaryAgeFilter();
    setSavedTempAgeFilter(null);
    navigateWithState({
      ...filterState,
      filterAgeGroupIds: [],
      ageFilterCleared: false,
      page: 1,
    });
  };

  const handleToggleOnlyNab = () => {
    navigateWithState({
      ...sidebarFilterState,
      onlyNab: !filterState.onlyNab,
      page: 1,
    });
  };

  const handleChangeTargetGender = (targetGender: TargetGender) => {
    navigateWithState({
      ...sidebarFilterState,
      targetGender,
      page: 1,
    });
  };

  const handleChangeAudienceLevel = (audienceLevel: AudienceLevel | 'all') => {
    navigateWithState({
      ...sidebarFilterState,
      audienceLevel,
      page: 1,
    });
  };

  const handleToggleInternationalOnly = () => {
    navigateWithState({
      ...sidebarFilterState,
      isInternationalOnly: !filterState.isInternationalOnly,
      page: 1,
    });
  };

  const handleSortChange = (sort: CatalogSortOption) => {
    navigateWithState({
      ...sidebarFilterState,
      sort,
      page: 1,
    });
  };

  const handlePageChange = (page: number) => {
    navigateWithState({
      ...sidebarFilterState,
      page,
    });
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleClearAll = () => {
    const nextSaved: TemporaryCatalogAgeFilter = {
      filterAgeGroupIds: [],
      ageFilterCleared: true,
    };
    saveTemporaryAgeFilter(nextSaved);
    setSavedTempAgeFilter(nextSaved);
    navigateWithState({
      ...EMPTY_CATALOG_FILTER_STATE,
      ageFilterCleared: true,
      query: mode === 'search' ? filterState.query : '',
    });
  };

  const handleClearEverythingIncludingQuery = () => {
    setSearchInputText('');
    const nextSaved: TemporaryCatalogAgeFilter = {
      filterAgeGroupIds: [],
      ageFilterCleared: true,
    };
    saveTemporaryAgeFilter(nextSaved);
    setSavedTempAgeFilter(nextSaved);
    navigateWithState({
      ...EMPTY_CATALOG_FILTER_STATE,
      ageFilterCleared: true,
    });
  };

  const handleCatalogTextSearch = (trimmedQuery: string) => {
    pendingExplicitSubmitRef.current = true;
    setExplicitSubmitNonce((n) => n + 1);
    navigateWithState({
      ...sidebarFilterState,
      query: trimmedQuery,
      page: 1,
    });
  };

  const handleAutocompleteSelectContent = (routePath: string) => {
    navigateToHash(routePath.replace(/^#/, ''));
  };

  // Build Breadcrumb items (including ancestor -> child hierarchy when exactly 1 topic is selected)
  const breadcrumbItems = useMemo<BreadcrumbItem[]>(() => {
    const items: BreadcrumbItem[] = [
      { label: t('catalog.breadcrumb.home'), href: '#/' },
      {
        label:
          mode === 'search'
            ? t('catalog.breadcrumb.search')
            : t('catalog.breadcrumb.bank'),
        href:
          mode === 'bank' && filterState.topicIds.length === 1
            ? '#/content'
            : undefined,
      },
    ];

    if (mode === 'bank' && filterState.topicIds.length === 1 && taxonomy.topics.length > 0) {
      const chain = buildTopicAncestorsChain(filterState.topicIds[0], taxonomy.topics);
      chain.forEach((topic, index) => {
        const isLast = index === chain.length - 1;
        items.push({
          label: topic.name,
          href: isLast ? undefined : `#/content?topics=${topic.id}`,
        });
      });
    }

    return items;
  }, [mode, filterState.topicIds, taxonomy.topics]);

  // Build removable active filter chips
  const activeChips = useMemo(() => {
    const topicById = new Map(taxonomy.topics.map((x) => [x.id, x.name]));
    const tagById = new Map(taxonomy.tags.map((x) => [x.id, x.name]));
    const personById = new Map(taxonomy.persons.map((x) => [x.id, x.name]));
    const impactById = new Map(taxonomy.impactLevels.map((x) => [x.id, x.name]));
    const ageById = new Map(canonicalAgeGroups.map((x) => [x.id, formatAgeGroupDisplayName(x)]));

    const chips: Array<{ key: string; label: string; onRemove: () => void }> = [];

    if (filterState.query) {
      chips.push({
        key: 'q',
        label: t('catalog.chip.query', { value: filterState.query }),
        onRemove: () =>
          navigateWithState({ ...filterState, query: '', page: 1 }),
      });
    }

    for (const id of filterState.topicIds) {
      const name = topicById.get(id) ?? formatNumber(id);
      chips.push({
        key: `topic-${id}`,
        label: t('catalog.chip.topic', { value: name }),
        onRemove: () => handleToggleTopic(id),
      });
    }

    for (const fmt of filterState.formats) {
      const label = t(`catalog.format.${fmt}` as ResourceKey);
      chips.push({
        key: `fmt-${fmt}`,
        label: t('catalog.chip.format', { value: label }),
        onRemove: () => handleToggleFormat(fmt),
      });
    }

    for (const id of filterState.tagIds) {
      const name = tagById.get(id) ?? formatNumber(id);
      chips.push({
        key: `tag-${id}`,
        label: t('catalog.chip.tag', { value: name }),
        onRemove: () => handleToggleTag(id),
      });
    }

    for (const id of filterState.personIds) {
      const name = personById.get(id) ?? formatNumber(id);
      chips.push({
        key: `person-${id}`,
        label: t('catalog.chip.person', { value: name }),
        onRemove: () => handleTogglePerson(id),
      });
    }

    for (const id of filterState.impactLevelIds) {
      const name = impactById.get(id) ?? formatNumber(id);
      chips.push({
        key: `impact-${id}`,
        label: t('catalog.chip.impact', { value: name }),
        onRemove: () => handleToggleImpact(id),
      });
    }

    for (const id of effectiveFilterAgeGroupIds) {
      const name = ageById.get(id) ?? formatNumber(id);
      chips.push({
        key: `age-${id}`,
        label: t('catalog.chip.age', { value: name }),
        onRemove: () => handleToggleAgeGroup(id),
      });
    }

    if (filterState.onlyNab) {
      chips.push({
        key: 'only-nab',
        label: t('catalog.chip.onlyNab'),
        onRemove: handleToggleOnlyNab,
      });
    }

    if (filterState.isInternationalOnly) {
      chips.push({
        key: 'only-international',
        label: t('catalog.chip.international'),
        onRemove: handleToggleInternationalOnly,
      });
    }

    if (filterState.targetGender !== 'all') {
      const genderLabel =
        filterState.targetGender === 'male'
          ? t('content.gender.male')
          : t('content.gender.female');
      chips.push({
        key: `gender-${filterState.targetGender}`,
        label: t('catalog.chip.gender', { value: genderLabel }),
        onRemove: () => handleChangeTargetGender('all'),
      });
    }

    if (filterState.audienceLevel !== 'all') {
      const levelLabel =
        filterState.audienceLevel === 'elite'
          ? t('content.audienceLevel.elite')
          : t('content.audienceLevel.public');
      chips.push({
        key: `level-${filterState.audienceLevel}`,
        label: t('catalog.chip.audienceLevel', { value: levelLabel }),
        onRemove: () => handleChangeAudienceLevel('all'),
      });
    }

    return chips;
  }, [filterState, taxonomy, canonicalAgeGroups, effectiveFilterAgeGroupIds]);

  const activeFiltersCount =
    filterState.topicIds.length +
    filterState.formats.length +
    filterState.tagIds.length +
    filterState.personIds.length +
    filterState.impactLevelIds.length +
    effectiveFilterAgeGroupIds.length +
    (filterState.onlyNab ? 1 : 0) +
    (filterState.isInternationalOnly ? 1 : 0) +
    (filterState.targetGender !== 'all' ? 1 : 0) +
    (filterState.audienceLevel !== 'all' ? 1 : 0);

  return (
    <MainLayout currentRoute={currentRoute}>
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-5 sm:space-y-6">
        {/* Breadcrumb */}
        <Breadcrumb items={breadcrumbItems} ariaLabel={t('catalog.breadcrumb.ariaLabel')} />

        {/* Open Editorial Page Header */}
        <PageHeader
          eyebrow={mode === 'search' ? t('catalog.breadcrumb.search') : t('catalog.breadcrumb.bank')}
          eyebrowIcon={<BookOpen aria-hidden="true" />}
          tone="brand"
          title={
            mode === 'search' && filterState.query
              ? t('catalog.searchPage.titleWithQuery', { query: filterState.query })
              : mode === 'search'
                ? t('catalog.searchPage.title')
                : t('catalog.page.title')
          }
          subtitle={
            mode === 'search' ? t('catalog.searchPage.subtitle') : t('catalog.page.subtitle')
          }
        />

        {/* Prominent Search Card */}
        <section className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[16px] shadow-[var(--shadow-card)] p-4 sm:p-5">
          <TopicSearchInput
            inputId={mode === 'search' ? 'search-page-query-input' : 'content-bank-query-input'}
            value={searchInputText}
            onChange={setSearchInputText}
            onSubmitTextSearch={handleCatalogTextSearch}
            onSelectContent={(item) => handleAutocompleteSelectContent(item.routePath)}
            activeAgeGroup={effectiveAgeFilterCleared ? null : effectiveCanonicalAge}
            selectedAgeGroupIds={effectiveFilterAgeGroupIds}
            placeholder={t('liveSearch.pagePlaceholder')}
            ariaLabel={t('catalog.searchPage.inputLabel')}
            showPrimarySubmitButton
            submitButtonLabel={t('liveSearch.button')}
          />
        </section>

        {/* Stage 5-A: Colorful Visual Topic Bubbles Bar at top of Content Bank (Child Mode ONLY) */}
        {isChildMode && (
          <ChildTopicBubblesBar
            topics={taxonomy.topics}
            topicCounts={result.facetsCounts.topics}
            selectedTopicIds={filterState.topicIds}
            onSelectTopic={(topicId) =>
              navigateWithState({
                ...sidebarFilterState,
                topicIds: topicId === null ? [] : [topicId],
                page: 1,
              })
            }
          />
        )}

        {/* Stage 48: Lazy Age-Specific Hero Banner (hidden in Child mode since Stage 5-B removes the duplicate wide box below topic bubbles) */}
        {!isChildMode && (
          <AgeThemeHeroBanner
            activeTheme={activeAgeTheme}
            slot="content_bank_header"
            onShowAllAges={handleShowAllAges}
          />
        )}

        {/* Stage 48: Additional non-replacement admin visuals on content_bank_header */}
        <VisualElementSlot slot="content_bank_header" onlyReplaceDefault={false} />

        {/* Stage 47: Continue Watching strip in Content Bank mode (hidden automatically when empty) */}
        {mode === 'bank' && <ContinueWatchingSection />}

        {/* Main Split Layout: Desktop 25% Filter Sidebar (Right in RTL) + 75% Results Grid (Left in RTL) */}
        <div className="flex flex-col lg:flex-row items-start gap-6">
          {/* Desktop 25% Filter Sidebar */}
          <aside className="hidden lg:block w-full lg:w-1/4 lg:min-w-[260px] shrink-0">
            <CatalogFilterSidebar
              state={sidebarFilterState}
              taxonomy={taxonomy}
              facetsCounts={result.facetsCounts}
              activeAgeGroup={effectiveCanonicalAge}
              effectiveAgeGroupIds={effectiveFilterAgeGroupIds}
              onToggleTopic={handleToggleTopic}
              onToggleFormat={handleToggleFormat}
              onToggleTag={handleToggleTag}
              onTogglePerson={handleTogglePerson}
              onToggleImpact={handleToggleImpact}
              onToggleAgeGroup={handleToggleAgeGroup}
              onShowAllAges={handleShowAllAges}
              onToggleOnlyNab={handleToggleOnlyNab}
              onChangeTargetGender={handleChangeTargetGender}
              onChangeAudienceLevel={handleChangeAudienceLevel}
              onToggleInternationalOnly={handleToggleInternationalOnly}
              onClearAll={handleClearAll}
            />
          </aside>

          {/* 75% Results Column */}
          <div className="w-full lg:flex-1 min-w-0 space-y-4">
            {/* Toolbar: Mobile Filter Trigger, Total Count, Sort Selector */}
            <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[16px] shadow-[var(--shadow-card)] p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen(true)}
                  className="lg:hidden inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs sm:text-sm font-semibold rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface-alt)] text-[var(--color-text)] whitespace-nowrap"
                >
                  <SlidersHorizontal className="w-4 h-4 text-[var(--color-primary)]" aria-hidden="true" />
                  <span>
                    {activeFiltersCount > 0
                      ? t('catalog.filters.mobileButtonCount', {
                          count: formatNumber(activeFiltersCount),
                        })
                      : t('catalog.filters.mobileButton')}
                  </span>
                </button>

                <span className="text-xs sm:text-sm font-semibold text-[var(--color-text)] tabular-nums-strict">
                  {t('catalog.resultsCount', {
                    count: formatNumber(result.totalCount),
                  })}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-[var(--color-muted)] ml-1">
                  {t('catalog.sort.label')}
                </span>
                {SORT_OPTIONS.map((option) => {
                  const isActive = filterState.sort === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => handleSortChange(option.value)}
                      className={`min-h-[36px] px-3.5 py-1.5 text-xs font-semibold rounded-full transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)] ${
                        isActive
                          ? 'bg-[var(--brand-primary)] text-[var(--brand-on-primary)]'
                          : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {t(option.labelKey)}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Removable Filter Chips */}
            {activeChips.length > 0 && (
              <div
                aria-label={t('catalog.filters.activeChipsAria')}
                className="flex flex-wrap items-center gap-2"
              >
                {activeChips.map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={chip.onRemove}
                    aria-label={t('catalog.filters.removeChipAria', { label: chip.label })}
                    className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 text-xs font-medium rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--brand-primary)] transition-colors"
                  >
                    <span>{chip.label}</span>
                    <X className="w-3.5 h-3.5 text-[var(--color-muted)] shrink-0" aria-hidden="true" />
                  </button>
                ))}

                <button
                  type="button"
                  onClick={handleClearEverythingIncludingQuery}
                  className="text-xs font-semibold text-[var(--color-primary)] hover:underline underline-offset-4 px-2 py-1 whitespace-nowrap"
                >
                  {t('catalog.filters.clearAll')}
                </button>
              </div>
            )}

            {/* Stage 43b Temporary Age Filter Indicator Banner */}
            {isTemporaryAgeFilterActive && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] border border-[var(--color-primary)]/40 text-xs text-[var(--color-text)]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Filter
                    className="w-4 h-4 text-[var(--color-primary)] shrink-0"
                    aria-hidden="true"
                  />
                  <span className="leading-relaxed">
                    {effectiveAgeFilterCleared || selectedCanonicalAgeNames.length === 0
                      ? t('catalog.tempAgeBanner.allAges')
                      : t('catalog.tempAgeBanner.customAges', {
                          ages: selectedCanonicalAgeNames.join('، '),
                        })}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  startIcon={<RotateCcw className="w-3.5 h-3.5" />}
                  onClick={handleResetToMyAge}
                  className="whitespace-nowrap shrink-0"
                >
                  {effectiveCanonicalAge
                    ? t('catalog.tempAgeBanner.resetToMyAge', {
                        age: formatAgeGroupDisplayName(effectiveCanonicalAge),
                      })
                    : t('catalog.tempAgeBanner.resetDefault')}
                </Button>
              </div>
            )}

            {/* Stage 43 Smart International Priority Notice in non-Persian UI mode */}
            {language !== 'fa' && (
              <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-[var(--radius-control)] bg-[var(--color-info-bg)] border border-[var(--color-info-border)] text-xs text-[var(--color-info-text)]">
                <Globe className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t('catalog.internationalPriorityNotice')}</span>
              </div>
            )}

            {/* UX Pack 1: Clickable Related Topics Suggestions (anti-dead-end & child-safe) */}
            <RelatedTopicsBar
              selectedTopicIds={filterState.topicIds}
              searchQuery={filterState.query}
              activeAgeGroup={effectiveAgeFilterCleared ? null : effectiveCanonicalAge}
              selectedAgeGroupIds={effectiveFilterAgeGroupIds}
              onSelectTopic={handleSelectRelatedTopic}
            />

            {/* Results Grid */}
            {isLoading ? (
              <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-10 text-center text-sm text-[var(--color-muted)]">
                {t('catalog.loading')}
              </div>
            ) : result.items.length === 0 ? (
              <EmptyStateCard
                icon={<BookOpen aria-hidden="true" />}
                illustration={isChildMode ? <ChildMascot variant="empty" size="lg" /> : undefined}
                title={isChildMode ? t('child5a.empty.catalogTitle') : t('catalog.empty.title')}
                subtitle={
                  isChildMode
                    ? t('child5a.empty.catalogBody')
                    : effectiveFilterAgeGroupIds.length > 0
                      ? t('catalog.empty.zeroLeakDesc')
                      : t('catalog.empty.desc')
                }
                actions={
                  <>
                    {isChildMode ? (
                      filterState.topicIds.length > 0 || filterState.query.length > 0 ? (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() =>
                            navigateWithState({
                              ...sidebarFilterState,
                              topicIds: [],
                              query: '',
                              page: 1,
                            })
                          }
                        >
                          {t('child5a.empty.exploreButton')}
                        </Button>
                      ) : null
                    ) : effectiveFilterAgeGroupIds.length > 0 ? (
                      <Button variant="primary" size="sm" onClick={handleShowAllAges}>
                        {t('catalog.filters.showAllAges')}
                      </Button>
                    ) : activeChips.length > 0 ? (
                      <Button variant="primary" size="sm" onClick={handleClearEverythingIncludingQuery}>
                        {t('catalog.empty.resetButton')}
                      </Button>
                    ) : null}
                    {!isChildMode && effectiveFilterAgeGroupIds.length > 0 && activeChips.length > 0 && (
                      <Button variant="outline" size="sm" onClick={handleClearEverythingIncludingQuery}>
                        {t('catalog.empty.resetButton')}
                      </Button>
                    )}
                  </>
                }
              />
            ) : (
              <>
                <div className="rassam-child-stagger-grid grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5 items-stretch">
                  {result.items.map((entry) => {
                    const formatKey = `catalog.format.${entry.item.format}` as ResourceKey;
                    const isNab = normalizeImpactTier(entry.item, taxonomy.impactLevels) === 'nab';
                    const isElite = normalizeAudienceLevel(entry.item.audienceLevel) === 'elite';
                    return (
                      <ContentCard
                        key={entry.item.id}
                        title={entry.item.title}
                        formatLabel={t(formatKey)}
                        formatType={entry.item.format}
                        durationMinutes={entry.item.readWatchMinutes ?? 0}
                        durationSeconds={entry.item.durationSeconds ?? null}
                        topicLabel={entry.primaryTopicName ?? t('catalog.generalTopic')}
                        summary={entry.item.summary}
                        thumbnailUrl={thumbnailUrls[entry.item.id]}
                        thumbnailAlt={entry.item.title}
                        isNab={isNab}
                        isElite={isElite}
                        isInternational={Boolean(entry.item.isInternational)}
                        onSelect={() =>
                          navigateToHash(`/content/${encodeURIComponent(entry.item.slug)}`)
                        }
                      />
                    );
                  })}
                </div>

                {result.totalPages > 1 && (
                  <div className="pt-4 border-t border-[var(--color-border)]">
                    <Pagination
                      currentPage={result.page}
                      totalPages={result.totalPages}
                      onPageChange={handlePageChange}
                    />
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Filter Drawer */}
      {mobileFiltersOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex flex-col bg-[var(--color-bg)]"
          role="dialog"
          aria-modal="true"
          aria-label={t('catalog.filters.title')}
        >
          <div className="flex items-center justify-between gap-3 px-4 py-3 bg-[var(--color-surface)] border-b border-[var(--color-border)]">
            <span className="text-base font-bold text-[var(--color-text)]">
              {t('catalog.filters.title')}
            </span>
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(false)}
              aria-label={t('catalog.filters.closeMobileAria')}
              className="inline-flex items-center justify-center w-10 h-10 rounded-[var(--radius-control)] text-[var(--color-muted)] hover:bg-[var(--color-surface-alt)]"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3">
            <CatalogFilterSidebar
              state={sidebarFilterState}
              taxonomy={taxonomy}
              facetsCounts={result.facetsCounts}
              activeAgeGroup={effectiveCanonicalAge}
              effectiveAgeGroupIds={effectiveFilterAgeGroupIds}
              onToggleTopic={handleToggleTopic}
              onToggleFormat={handleToggleFormat}
              onToggleTag={handleToggleTag}
              onTogglePerson={handleTogglePerson}
              onToggleImpact={handleToggleImpact}
              onToggleAgeGroup={handleToggleAgeGroup}
              onShowAllAges={handleShowAllAges}
              onToggleOnlyNab={handleToggleOnlyNab}
              onChangeTargetGender={handleChangeTargetGender}
              onChangeAudienceLevel={handleChangeAudienceLevel}
              onToggleInternationalOnly={handleToggleInternationalOnly}
              onClearAll={handleClearAll}
            />
          </div>

          <div className="p-3 bg-[var(--color-surface)] border-t border-[var(--color-border)]">
            <Button
              variant="primary"
              className="w-full min-h-[44px]"
              onClick={() => setMobileFiltersOpen(false)}
            >
              {t('catalog.filters.applyMobileButton', {
                count: formatNumber(result.totalCount),
              })}
            </Button>
          </div>
        </div>
      )}
    </MainLayout>
  );
}
