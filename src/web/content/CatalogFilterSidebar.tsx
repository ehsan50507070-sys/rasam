import { ChevronDown, ChevronLeft, Search, Sparkles } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import {
  CONTENT_FORMATS,
  type AudienceLevel,
  type ContentFormat,
  type TargetGender,
} from '../../core/domain/content';
import {
  getCanonicalDisplayAgeGroups,
  type AgeGroup,
  type Topic,
} from '../../core/domain/taxonomy';
import type {
  CatalogFacetsCounts,
  CatalogTaxonomyLists,
} from '../../core/services/contentCatalogService';
import { defaultSearchNormalizer } from '../../core/services/searchNormalizer';
import { buildTopicTree, type TopicTreeNode } from '../../core/services/taxonomyService';
import { formatNumber, toPersianDigits } from '../resources/formatters';
import type { ResourceKey } from '../resources/fa';
import { t } from '../resources/i18n';
import { useAgeVisualTheme } from '../components/themes/AgeThemeController';
import { VisualElementSlot } from '../components/themes/VisualElementSlot';
import type { CatalogFilterState } from './catalogHashParams';

export interface CatalogFilterSidebarProps {
  state: CatalogFilterState;
  taxonomy: CatalogTaxonomyLists;
  facetsCounts: CatalogFacetsCounts;
  activeAgeGroup: AgeGroup | null;
  effectiveAgeGroupIds?: readonly number[];
  onToggleTopic: (topicId: number) => void;
  onToggleFormat: (format: ContentFormat) => void;
  onToggleTag: (tagId: number) => void;
  onTogglePerson: (personId: number) => void;
  onToggleImpact?: (impactId: number) => void;
  onToggleAgeGroup: (ageGroupId: number) => void;
  onShowAllAges?: () => void;
  onToggleOnlyNab: () => void;
  onChangeTargetGender: (gender: TargetGender) => void;
  onChangeAudienceLevel: (level: AudienceLevel | 'all') => void;
  onToggleInternationalOnly: () => void;
  onClearAll: () => void;
}

interface CollapsibleSectionProps {
  title: string;
  defaultOpen?: boolean;
  children: ReactNode;
}

function CollapsibleSection({
  title,
  defaultOpen = true,
  children,
}: CollapsibleSectionProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <div className="border-b border-[var(--color-border)] last:border-b-0 py-3.5">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-label={t('catalog.filters.expandSectionAria', { title })}
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-full flex items-center justify-between gap-2 text-right py-1 text-sm font-bold text-[var(--color-text)] hover:text-[var(--color-primary)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)] rounded-sm"
      >
        <span>{title}</span>
        <ChevronDown
          className={`w-4 h-4 text-[var(--color-muted)] shrink-0 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {isOpen && <div className="pt-3 space-y-2.5">{children}</div>}
    </div>
  );
}

function matchesSearchFilter(label: string, searchText: string): boolean {
  const normSearch = defaultSearchNormalizer.normalize(searchText);
  if (!normSearch) {
    return true;
  }
  const normLabel = defaultSearchNormalizer.normalize(label);
  if (normLabel.includes(normSearch)) {
    return true;
  }
  const compactSearch = normSearch.replace(/\s+/g, '');
  const compactLabel = normLabel.replace(/\s+/g, '');
  return compactSearch.length > 0 && compactLabel.includes(compactSearch);
}

function filterTopicTreeNodes(
  nodes: readonly TopicTreeNode[],
  searchText: string,
): TopicTreeNode[] {
  const trimmed = searchText.trim();
  if (!trimmed) {
    return [...nodes];
  }

  const out: TopicTreeNode[] = [];
  for (const node of nodes) {
    const filteredChildren = filterTopicTreeNodes(node.children, trimmed);
    const selfMatches = matchesSearchFilter(node.topic.name, trimmed);
    if (selfMatches || filteredChildren.length > 0) {
      out.push({
        ...node,
        children: filteredChildren,
      });
    }
  }
  return out;
}

interface TopicTreeRowProps {
  node: TopicTreeNode;
  selectedSet: ReadonlySet<number>;
  expandedBranchIds: Record<number, boolean>;
  forceExpandAll: boolean;
  topicCounts: Record<number, number>;
  onToggleExpandBranch: (id: number) => void;
  onToggleTopic: (id: number) => void;
}

function TopicTreeRow({
  node,
  selectedSet,
  expandedBranchIds,
  forceExpandAll,
  topicCounts,
  onToggleExpandBranch,
  onToggleTopic,
}: TopicTreeRowProps) {
  const hasChildren = node.children.length > 0;
  const isExpanded = forceExpandAll || Boolean(expandedBranchIds[node.topic.id]);
  const isChecked = selectedSet.has(node.topic.id);
  const count = topicCounts[node.topic.id] ?? 0;

  return (
    <li className="space-y-1">
      <div className="flex items-center justify-between gap-2 min-h-[34px]">
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          {hasChildren ? (
            <button
              type="button"
              onClick={() => onToggleExpandBranch(node.topic.id)}
              aria-expanded={isExpanded}
              aria-label={t('catalog.filters.expandBranchAria', { name: node.topic.name })}
              className="inline-flex items-center justify-center w-6 h-6 rounded-[var(--radius-control)] text-[var(--color-muted)] hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)] shrink-0"
            >
              {isExpanded ? (
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
          ) : (
            <span className="w-6 shrink-0" aria-hidden="true" />
          )}

          <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer py-0.5 select-none">
            <input
              type="checkbox"
              checked={isChecked}
              onChange={() => onToggleTopic(node.topic.id)}
              className="w-4 h-4 rounded accent-[var(--color-primary)] shrink-0"
            />
            <span className="text-xs sm:text-sm text-[var(--color-text)] truncate">
              {node.topic.name}
            </span>
          </label>
        </div>

        <span className="text-[11px] text-[var(--color-muted)] tabular-nums-strict shrink-0">
          {toPersianDigits(count)}
        </span>
      </div>

      {hasChildren && isExpanded && (
        <ul className="pr-4 border-r border-[var(--color-border)] space-y-1">
          {node.children.map((child) => (
            <TopicTreeRow
              key={child.topic.id}
              node={child}
              selectedSet={selectedSet}
              expandedBranchIds={expandedBranchIds}
              forceExpandAll={forceExpandAll}
              topicCounts={topicCounts}
              onToggleExpandBranch={onToggleExpandBranch}
              onToggleTopic={onToggleTopic}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

export function CatalogFilterSidebar({
  state,
  taxonomy,
  facetsCounts,
  activeAgeGroup,
  effectiveAgeGroupIds,
  onToggleTopic,
  onToggleFormat,
  onToggleTag,
  onTogglePerson,
  onToggleAgeGroup,
  onShowAllAges,
  onToggleOnlyNab,
  onChangeTargetGender,
  onChangeAudienceLevel,
  onToggleInternationalOnly,
  onClearAll,
}: CatalogFilterSidebarProps) {
  const [topicSearch, setTopicSearch] = useState('');
  const [tagSearch, setTagSearch] = useState('');
  const [personSearch, setPersonSearch] = useState('');
  const [expandedBranches, setExpandedBranches] = useState<Record<number, boolean>>({});

  const activeTopics = useMemo<Topic[]>(
    () => taxonomy.topics.filter((topic) => topic.isActive),
    [taxonomy.topics],
  );
  const topicCountMap = useMemo(() => {
    const map = new Map<number, number>();
    for (const [key, value] of Object.entries(facetsCounts.topics)) {
      map.set(Number(key), value);
    }
    return map;
  }, [facetsCounts.topics]);

  const topicTree = useMemo(
    () => buildTopicTree(activeTopics, topicCountMap),
    [activeTopics, topicCountMap],
  );
  const filteredTopicTree = useMemo(
    () => filterTopicTreeNodes(topicTree, topicSearch),
    [topicTree, topicSearch],
  );

  const selectedTopicSet = useMemo(() => new Set(state.topicIds), [state.topicIds]);
  const selectedFormatSet = useMemo(() => new Set(state.formats), [state.formats]);
  const selectedTagSet = useMemo(() => new Set(state.tagIds), [state.tagIds]);
  const selectedPersonSet = useMemo(() => new Set(state.personIds), [state.personIds]);
  const checkedAgeIds = effectiveAgeGroupIds ?? state.filterAgeGroupIds;
  const { activeAgeTheme, autoAgeThemeEnabled, setAutoAgeThemeEnabled } = useAgeVisualTheme();
  const selectedAgeSet = useMemo(() => new Set(checkedAgeIds), [checkedAgeIds]);

  const filteredTags = useMemo(
    () => taxonomy.tags.filter((tag) => matchesSearchFilter(tag.name, tagSearch)),
    [taxonomy.tags, tagSearch],
  );
  const filteredPersons = useMemo(
    () => taxonomy.persons.filter((person) => matchesSearchFilter(person.name, personSearch)),
    [taxonomy.persons, personSearch],
  );
  const activeAgeGroups = useMemo(
    () =>
      getCanonicalDisplayAgeGroups(
        taxonomy.ageGroups.filter((group) => group.isActive),
      ),
    [taxonomy.ageGroups],
  );

  const hasAnyFilter =
    state.topicIds.length > 0 ||
    state.formats.length > 0 ||
    state.tagIds.length > 0 ||
    state.personIds.length > 0 ||
    state.impactLevelIds.length > 0 ||
    checkedAgeIds.length > 0 ||
    state.onlyNab ||
    state.isInternationalOnly ||
    state.targetGender !== 'all' ||
    state.audienceLevel !== 'all';

  return (
    <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[16px] shadow-[var(--shadow-card)] p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--color-border)]">
        <h2 className="text-base font-bold text-[var(--color-text)]">
          {t('catalog.filters.title')}
        </h2>
        {hasAnyFilter && (
          <button
            type="button"
            onClick={onClearAll}
            className="text-xs font-semibold text-[var(--color-primary)] hover:underline underline-offset-4 whitespace-nowrap"
          >
            {t('catalog.filters.clearAll')}
          </button>
        )}
      </div>

      {/* 1. Hierarchical Topics Tree */}
      <CollapsibleSection title={t('catalog.filters.section.topics')} defaultOpen>
        <div className="relative">
          <input
            type="search"
            value={topicSearch}
            onChange={(e) => setTopicSearch(e.target.value)}
            placeholder={t('catalog.filters.searchTopicsPlaceholder')}
            aria-label={t('catalog.filters.searchTopicsPlaceholder')}
            className="w-full min-h-[36px] ps-8 pe-2.5 py-1 text-xs bg-[var(--bg-surface-muted)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-subtle)] rounded-[var(--radius-control)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--brand-primary)]"
          />
          <Search
            className="w-3.5 h-3.5 text-[var(--text-muted)] absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
        </div>

        {filteredTopicTree.length === 0 ? (
          <p className="text-xs text-[var(--color-muted)] py-1">
            {t('catalog.filters.noMatchInList')}
          </p>
        ) : (
          <ul className="space-y-1 max-h-64 overflow-y-auto pl-1">
            {filteredTopicTree.map((rootNode) => (
              <TopicTreeRow
                key={rootNode.topic.id}
                node={rootNode}
                selectedSet={selectedTopicSet}
                expandedBranchIds={expandedBranches}
                forceExpandAll={topicSearch.trim().length > 0}
                topicCounts={facetsCounts.topics}
                onToggleExpandBranch={(id) =>
                  setExpandedBranches((prev) => ({ ...prev, [id]: !prev[id] }))
                }
                onToggleTopic={onToggleTopic}
              />
            ))}
          </ul>
        )}
      </CollapsibleSection>

      {/* 2. Content Formats */}
      <CollapsibleSection title={t('catalog.filters.section.formats')} defaultOpen>
        <ul className="space-y-1.5">
          {CONTENT_FORMATS.map((format) => {
            const labelKey = `catalog.format.${format}` as ResourceKey;
            const count = facetsCounts.formats[format] ?? 0;
            return (
              <li key={format} className="flex items-center justify-between gap-2 min-h-[32px]">
                <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={selectedFormatSet.has(format)}
                    onChange={() => onToggleFormat(format)}
                    className="w-4 h-4 rounded accent-[var(--color-primary)] shrink-0"
                  />
                  <span className="text-xs sm:text-sm text-[var(--color-text)] truncate">
                    {t(labelKey)}
                  </span>
                </label>
                <span className="text-[11px] text-[var(--color-muted)] tabular-nums-strict shrink-0">
                  {toPersianDigits(count)}
                </span>
              </li>
            );
          })}
        </ul>
      </CollapsibleSection>

      {/* 3. Tags */}
      <CollapsibleSection title={t('catalog.filters.section.tags')} defaultOpen={state.tagIds.length > 0}>
        <div className="relative">
          <input
            type="search"
            value={tagSearch}
            onChange={(e) => setTagSearch(e.target.value)}
            placeholder={t('catalog.filters.searchTagsPlaceholder')}
            aria-label={t('catalog.filters.searchTagsPlaceholder')}
            className="w-full min-h-[36px] ps-8 pe-2.5 py-1 text-xs bg-[var(--bg-surface-muted)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-subtle)] rounded-[var(--radius-control)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--brand-primary)]"
          />
          <Search
            className="w-3.5 h-3.5 text-[var(--text-muted)] absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
        </div>

        {filteredTags.length === 0 ? (
          <p className="text-xs text-[var(--color-muted)] py-1">
            {t('catalog.filters.noMatchInList')}
          </p>
        ) : (
          <ul className="space-y-1.5 max-h-52 overflow-y-auto pl-1">
            {filteredTags.map((tag) => (
              <li key={tag.id} className="flex items-center justify-between gap-2 min-h-[32px]">
                <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={selectedTagSet.has(tag.id)}
                    onChange={() => onToggleTag(tag.id)}
                    className="w-4 h-4 rounded accent-[var(--color-primary)] shrink-0"
                  />
                  <span className="text-xs sm:text-sm text-[var(--color-text)] truncate">
                    {tag.name}
                  </span>
                </label>
                <span className="text-[11px] text-[var(--color-muted)] tabular-nums-strict shrink-0">
                  {toPersianDigits(facetsCounts.tags[tag.id] ?? 0)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CollapsibleSection>

      {/* 4. Persons */}
      <CollapsibleSection
        title={t('catalog.filters.section.persons')}
        defaultOpen={state.personIds.length > 0}
      >
        <div className="relative">
          <input
            type="search"
            value={personSearch}
            onChange={(e) => setPersonSearch(e.target.value)}
            placeholder={t('catalog.filters.searchPersonsPlaceholder')}
            aria-label={t('catalog.filters.searchPersonsPlaceholder')}
            className="w-full min-h-[36px] ps-8 pe-2.5 py-1 text-xs bg-[var(--bg-surface-muted)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-subtle)] rounded-[var(--radius-control)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--brand-primary)]"
          />
          <Search
            className="w-3.5 h-3.5 text-[var(--text-muted)] absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
        </div>

        {filteredPersons.length === 0 ? (
          <p className="text-xs text-[var(--color-muted)] py-1">
            {t('catalog.filters.noMatchInList')}
          </p>
        ) : (
          <ul className="space-y-1.5 max-h-52 overflow-y-auto pl-1">
            {filteredPersons.map((person) => (
              <li key={person.id} className="flex items-center justify-between gap-2 min-h-[32px]">
                <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={selectedPersonSet.has(person.id)}
                    onChange={() => onTogglePerson(person.id)}
                    className="w-4 h-4 rounded accent-[var(--color-primary)] shrink-0"
                  />
                  <span className="text-xs sm:text-sm text-[var(--color-text)] truncate">
                    {person.name}
                  </span>
                </label>
                <span className="text-[11px] text-[var(--color-muted)] tabular-nums-strict shrink-0">
                  {toPersianDigits(facetsCounts.persons[person.id] ?? 0)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CollapsibleSection>

      {/* 5. Stage 42: 2-Tier Impact (Nab) & Lightweight Identity Filters */}
      <CollapsibleSection
        title={t('catalog.filters.section.identity')}
        defaultOpen
      >
        <div className="space-y-3">
          {/* Only Nab toggle */}
          <div className="flex items-center justify-between gap-2 min-h-[32px]">
            <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={state.onlyNab}
                onChange={onToggleOnlyNab}
                className="w-4 h-4 rounded accent-[var(--color-primary)] shrink-0"
              />
              <span className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-[var(--color-text)] truncate">
                <Sparkles className="w-3.5 h-3.5 text-[var(--color-primary)] shrink-0" aria-hidden="true" />
                <span>{t('catalog.filters.onlyNab')}</span>
              </span>
            </label>
            <span className="text-[11px] text-[var(--color-muted)] tabular-nums-strict shrink-0">
              {toPersianDigits(facetsCounts.nabCount ?? 0)}
            </span>
          </div>

          {/* International toggle */}
          <div className="flex items-center justify-between gap-2 min-h-[32px]">
            <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={state.isInternationalOnly}
                onChange={onToggleInternationalOnly}
                className="w-4 h-4 rounded accent-[var(--color-primary)] shrink-0"
              />
              <span className="text-xs sm:text-sm text-[var(--color-text)] truncate">
                {t('catalog.filters.onlyInternational')}
              </span>
            </label>
            <span className="text-[11px] text-[var(--color-muted)] tabular-nums-strict shrink-0">
              {toPersianDigits(facetsCounts.internationalCount ?? 0)}
            </span>
          </div>

          {/* Target Gender selector */}
          <div className="space-y-1.5 pt-1">
            <p className="text-xs font-semibold text-[var(--color-muted)]">
              {t('catalog.filters.gender')}
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { value: 'all', labelKey: 'content.gender.all' },
                  { value: 'male', labelKey: 'content.gender.male' },
                  { value: 'female', labelKey: 'content.gender.female' },
                ] as ReadonlyArray<{ value: TargetGender; labelKey: ResourceKey }>
              ).map((option) => {
                const isActive = state.targetGender === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => onChangeTargetGender(option.value)}
                    className={`min-h-[32px] px-2 py-1 text-[11px] font-semibold rounded-full transition-colors ${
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

          {/* Audience Level selector */}
          <div className="space-y-1.5 pt-1">
            <p className="text-xs font-semibold text-[var(--color-muted)]">
              {t('catalog.filters.audienceLevel')}
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { value: 'all', labelKey: 'catalog.filters.allOption' },
                  { value: 'public', labelKey: 'content.audienceLevel.public' },
                  { value: 'elite', labelKey: 'content.audienceLevel.elite' },
                ] as ReadonlyArray<{ value: AudienceLevel | 'all'; labelKey: ResourceKey }>
              ).map((option) => {
                const isActive = state.audienceLevel === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => onChangeAudienceLevel(option.value)}
                    className={`min-h-[32px] px-2 py-1 text-[11px] font-semibold rounded-full transition-colors ${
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
        </div>
      </CollapsibleSection>

      {/* 6. Target Age Groups (Stage 43: 3 canonical groups + checkbox-driven control) */}
      <CollapsibleSection
        title={t('catalog.filters.section.ages')}
        defaultOpen
      >
        <p className="text-[11px] leading-relaxed text-[var(--color-muted)]">
          {t('catalog.filters.ageCheckboxHint')}
        </p>

        <ul className="space-y-1.5">
          {activeAgeGroups.map((group) => {
            const rangeText =
              group.maxAge !== null
                ? t('catalog.filters.ageRangeBetween', {
                    min: formatNumber(group.minAge),
                    max: formatNumber(group.maxAge),
                  })
                : t('catalog.filters.ageRangePlus', {
                    min: formatNumber(group.minAge),
                  });
            const isOwnAge = activeAgeGroup?.id === group.id;
            const isChecked = selectedAgeSet.has(group.id);
            const isThemeActiveForRow =
              isChecked &&
              selectedAgeSet.size === 1 &&
              autoAgeThemeEnabled &&
              activeAgeTheme === group.key;
            return (
              <li
                key={group.id}
                data-age-active={isThemeActiveForRow ? 'true' : undefined}
                className="rassam-age-checkbox-row flex items-center justify-between gap-2 min-h-[36px]"
              >
                <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => onToggleAgeGroup(group.id)}
                    className="w-4 h-4 rounded accent-[var(--color-primary)] shrink-0"
                  />
                  <span className="text-xs sm:text-sm text-[var(--color-text)] truncate">
                    <span className="font-medium">{group.name}</span>
                    <span className="text-[11px] text-[var(--color-muted)] ms-1">
                      ({rangeText})
                    </span>
                    {isOwnAge && (
                      <span className="text-[10px] text-[var(--color-primary)] font-semibold ms-1">
                        {t('catalog.filters.ownAgeBadge')}
                      </span>
                    )}
                    {isThemeActiveForRow && (
                      <span className="text-[10px] text-[var(--rassam-accent)] font-semibold ms-1">
                        · {t('theme48.filter.activeThemeTag')}
                      </span>
                    )}
                  </span>
                </label>
                <span className="text-[11px] text-[var(--color-muted)] tabular-nums-strict shrink-0">
                  {toPersianDigits(facetsCounts.ageGroups[group.id] ?? 0)}
                </span>
              </li>
            );
          })}
        </ul>

        {selectedAgeSet.size > 0 && onShowAllAges && (
          <button
            type="button"
            onClick={onShowAllAges}
            className="mt-1.5 text-[11px] font-semibold text-[var(--color-primary)] hover:underline underline-offset-4"
          >
            {t('catalog.filters.showAllAges')}
          </button>
        )}

        {/* Stage 48: Subtle educator/user opt-out for automatic age-adaptive visual theme */}
        <div className="mt-3 pt-2.5 border-t border-[var(--border-subtle,var(--color-border))]">
          <div className="flex items-start justify-between gap-2.5">
            <span className="text-[11px] leading-snug text-[var(--text-muted,var(--color-muted))] min-w-0">
              <span className="font-medium text-[var(--text-primary,var(--color-text))] block">
                {t('theme48.toggle.label')}
              </span>
              <span>{t('theme48.toggle.hint')}</span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={autoAgeThemeEnabled}
              aria-label={t('theme48.toggle.label')}
              onClick={() => setAutoAgeThemeEnabled(!autoAgeThemeEnabled)}
              className={`relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full border-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary,var(--color-primary))] ${
                autoAgeThemeEnabled
                  ? 'bg-[var(--brand-primary,var(--color-primary))]'
                  : 'bg-[var(--switch-off-track,#D6CEBF)]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`rassam-switch-thumb inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm ${
                  autoAgeThemeEnabled
                    ? 'ltr:translate-x-[18px] rtl:-translate-x-[18px]'
                    : 'ltr:translate-x-[3px] rtl:-translate-x-[3px]'
                }`}
              />
            </button>
          </div>
        </div>
      </CollapsibleSection>

      {/* Stage 48: Admin visual placement slot inside filter sidebar */}
      <VisualElementSlot slot="content_bank_filters" className="pt-3" />
    </div>
  );
}
