import { useEffect, useMemo, useState } from 'react';
import {
  resolveCanonicalAgeGroup,
  type Topic,
} from '../../../core/domain/taxonomy';
import { useAge } from '../../context/AgeContext';
import { t } from '../../resources/i18n';
import { navigateToHash } from '../../router/HashRouter';
import { appContainer } from '../../services/appContainer';
import { useAgeVisualTheme } from '../themes/AgeThemeController';
import { ChildSparkleBurst } from './ChildSparkleBurst';

export interface ChildTopicBubblesBarProps {
  /** Preloaded taxonomy topics when used inside CatalogExplorerView; fetched dynamically when omitted */
  topics?: readonly Topic[];
  /** Optional topic facet counts to prioritize topics that contain child content */
  topicCounts?: Record<number, number>;
  /** Currently selected topic IDs (for active highlight inside Content Bank) */
  selectedTopicIds?: readonly number[];
  /** Optional selection handler (Content Bank); if omitted (HomePage), navigates to #/content?topics=<id> */
  onSelectTopic?: (topicId: number | null) => void;
  /** Optional container classes */
  className?: string;
}

type BubbleIconKind = 'all' | 'story' | 'star' | 'leaf' | 'globe' | 'heart' | 'rocket';

const CYCLING_ICONS: readonly BubbleIconKind[] = [
  'story',
  'star',
  'leaf',
  'globe',
  'heart',
  'rocket',
];

function resolveBubbleIconKind(topicName: string, index: number): BubbleIconKind {
  const lower = topicName.toLowerCase();
  if (/قصه|داستان|کتاب|شعر|ادب|story|book|tale|poem/.test(lower)) {
    return 'story';
  }
  if (/طبیعت|حیوان|محیط|گیاه|زمین|nature|animal|plant|earth/.test(lower)) {
    return 'leaf';
  }
  if (/علم|دانش|فضا|آسمان|فناوری|هوش|science|space|tech|math/.test(lower)) {
    return 'rocket';
  }
  if (/اخلاق|خانواده|دوست|مهربان|عشق|زندگی|family|kind|moral|heart/.test(lower)) {
    return 'heart';
  }
  if (/تاریخ|ایران|جهان|فرهنگ|سفر|history|world|culture|iran/.test(lower)) {
    return 'globe';
  }
  if (/قرآن|دین|امام|پیامبر|نماز|معارف|quran|faith|star/.test(lower)) {
    return 'star';
  }
  return CYCLING_ICONS[index % CYCLING_ICONS.length];
}

function BubbleIcon({ kind }: { kind: BubbleIconKind }) {
  switch (kind) {
    case 'all':
      return (
        <svg viewBox="0 0 24 24" fill="none" className="block m-0 w-4 h-4 shrink-0" aria-hidden="true">
          <circle cx="7.5" cy="7.5" r="3.2" fill="currentColor" fillOpacity="0.9" />
          <circle cx="16.5" cy="7.5" r="3.2" fill="currentColor" fillOpacity="0.65" />
          <circle cx="7.5" cy="16.5" r="3.2" fill="currentColor" fillOpacity="0.65" />
          <circle cx="16.5" cy="16.5" r="3.2" fill="currentColor" fillOpacity="0.9" />
        </svg>
      );
    case 'story':
      return (
        <svg viewBox="0 0 24 24" fill="none" className="block m-0 w-4 h-4 shrink-0" aria-hidden="true">
          <path
            d="M4 6.5C4 5.4 4.9 4.5 6 4.5H10.5C11.3 4.5 12 5.2 12 6V19.5C12 18.7 11.3 18 10.5 18H6C4.9 18 4 17.1 4 16V6.5Z"
            fill="currentColor"
            fillOpacity="0.22"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M20 6.5C20 5.4 19.1 4.5 18 4.5H13.5C12.7 4.5 12 5.2 12 6V19.5C12 18.7 12.7 18 13.5 18H18C19.1 18 20 17.1 20 16V6.5Z"
            fill="currentColor"
            fillOpacity="0.14"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'star':
      return (
        <svg viewBox="0 0 24 24" fill="none" className="block m-0 w-4 h-4 shrink-0" aria-hidden="true">
          <path
            d="M12 3.2L14.6 8.5L20.4 9.3L16.2 13.4L17.2 19.2L12 16.5L6.8 19.2L7.8 13.4L3.6 9.3L9.4 8.5L12 3.2Z"
            fill="currentColor"
            fillOpacity="0.22"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'leaf':
      return (
        <svg viewBox="0 0 24 24" fill="none" className="block m-0 w-4 h-4 shrink-0" aria-hidden="true">
          <path
            d="M19 5C11.5 5 6 9.2 6 16.5C6 17.6 6.4 18.5 7 19C14.5 19 19 14.5 19 5Z"
            fill="currentColor"
            fillOpacity="0.22"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M6 19C8.8 16.2 11.5 13.5 15 10"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'globe':
      return (
        <svg viewBox="0 0 24 24" fill="none" className="block m-0 w-4 h-4 shrink-0" aria-hidden="true">
          <circle
            cx="12"
            cy="12"
            r="8.5"
            fill="currentColor"
            fillOpacity="0.18"
            stroke="currentColor"
            strokeWidth="1.8"
          />
          <path
            d="M3.8 12H20.2M12 3.5C14.4 6 15.6 8.8 15.6 12C15.6 15.2 14.4 18 12 20.5C9.6 18 8.4 15.2 8.4 12C8.4 8.8 9.6 6 12 3.5Z"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'heart':
      return (
        <svg viewBox="0 0 24 24" fill="none" className="block m-0 w-4 h-4 shrink-0" aria-hidden="true">
          <path
            d="M12 20C12 20 4.5 15.2 4.5 9.4C4.5 6.8 6.5 4.8 9 4.8C10.5 4.8 11.4 5.5 12 6.5C12.6 5.5 13.5 4.8 15 4.8C17.5 4.8 19.5 6.8 19.5 9.4C19.5 15.2 12 20 12 20Z"
            fill="currentColor"
            fillOpacity="0.22"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'rocket':
      return (
        <svg viewBox="0 0 24 24" fill="none" className="block m-0 w-4 h-4 shrink-0" aria-hidden="true">
          <path
            d="M14.5 4.5C17.8 4.5 19.5 6.2 19.5 9.5C19.5 12.6 16.5 15.8 13 17.5L10.5 15L6.5 11C8.2 7.5 11.4 4.5 14.5 4.5Z"
            fill="currentColor"
            fillOpacity="0.22"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="14.5" cy="9.5" r="1.5" fill="currentColor" />
          <path
            d="M6.5 14.5L4.5 19.5L9.5 17.5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
}

/**
 * Stage 5-A Deliverable 4: Visual colorful topic bubbles bar for Child mode (4–9).
 * Lets young children explore real topics with icons and color without typing.
 * Renders ONLY when `activeAgeTheme === 'child'`.
 */
export function ChildTopicBubblesBar({
  topics: providedTopics,
  topicCounts: providedCounts,
  selectedTopicIds = [],
  onSelectTopic,
  className = '',
}: ChildTopicBubblesBarProps) {
  const { activeAgeTheme } = useAgeVisualTheme();
  const { activeAgeGroups } = useAge();
  const isChildMode = activeAgeTheme === 'child';

  const [fetchedTopics, setFetchedTopics] = useState<Topic[]>([]);
  const [fetchedCounts, setFetchedCounts] = useState<Record<number, number>>({});
  const [sparkleTarget, setSparkleTarget] = useState<{ key: string; nonce: number }>({
    key: '',
    nonce: 0,
  });

  useEffect(() => {
    if (!isChildMode || providedTopics !== undefined) {
      return;
    }

    let active = true;
    const loadChildTopics = async () => {
      try {
        await appContainer.ensureInitializedAtStartup();
        const { taxonomy } =
          await appContainer.contentCatalogService.loadCatalogDataset();
        if (!active) return;

        const childAge =
          activeAgeGroups.find((g) => g.key === 'child') ??
          resolveCanonicalAgeGroup(
            taxonomy.ageGroups.find((g) => g.key === 'child') ?? null,
            taxonomy.ageGroups,
          );

        let counts: Record<number, number> = {};
        if (childAge) {
          const { result } = await appContainer.contentCatalogService.queryCatalogAsync({
            activeAgeGroup: childAge,
            filterAgeGroupIds: [childAge.id],
            page: 1,
            pageSize: 1,
          });
          if (!active) return;
          counts = result.facetsCounts.topics;
        }

        setFetchedTopics(taxonomy.topics);
        setFetchedCounts(counts);
      } catch {
        // Non-fatal: bar remains gracefully hidden if taxonomy cannot load
      }
    };

    void loadChildTopics();
    return () => {
      active = false;
    };
  }, [isChildMode, providedTopics, activeAgeGroups]);

  const allTopics = providedTopics ?? fetchedTopics;
  const countsMap = providedCounts ?? fetchedCounts;

  const displayTopics = useMemo<Topic[]>(() => {
    const activeOnly = allTopics.filter((topic) => topic.isActive);
    const rootTopics = activeOnly.filter((topic) => topic.parentId === null);
    const candidates = rootTopics.length > 0 ? rootTopics : activeOnly;

    return [...candidates]
      .sort((a, b) => {
        const countDiff = (countsMap[b.id] ?? 0) - (countsMap[a.id] ?? 0);
        if (countDiff !== 0) {
          return countDiff;
        }
        return a.sortOrder - b.sortOrder;
      })
      .slice(0, 12);
  }, [allTopics, countsMap]);

  if (!isChildMode || displayTopics.length === 0) {
    return null;
  }

  const isAllActive = selectedTopicIds.length === 0;

  const handleClick = (topicId: number | null) => {
    const targetKey = topicId === null ? 'all' : String(topicId);
    setSparkleTarget((prev) => ({ key: targetKey, nonce: prev.nonce + 1 }));

    if (onSelectTopic) {
      onSelectTopic(topicId);
      return;
    }
    if (topicId === null) {
      navigateToHash('/content');
    } else {
      navigateToHash(`/content?topics=${topicId}`);
    }
  };

  return (
    <section
      aria-label={t('child5a.topics.ariaLabel')}
      data-testid="child-topic-bubbles"
      className={`space-y-2.5 ${className}`}
    >
      <div className="flex items-center justify-between gap-2 px-0.5">
        <h2 className="text-sm sm:text-base font-extrabold text-[var(--text-primary,var(--color-text))]">
          {t('child5a.topics.heading')}
        </h2>
      </div>

      <div className="rassam-shelf-rail flex flex-nowrap items-center gap-2.5 sm:gap-3 overflow-x-auto py-2 px-1">
        {/* All Topics Bubble */}
        <button
          type="button"
          aria-pressed={isAllActive}
          onClick={() => handleClick(null)}
          className={`rassam-child-bubble rassam-child-bubble-all relative inline-flex items-center gap-2 min-h-[48px] px-4 py-2 rounded-full text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)] ${
            isAllActive ? 'rassam-child-bubble-active' : ''
          }`}
        >
          <span className="rassam-child-icon-alive rassam-child-bubble-icon inline-flex items-center justify-center shrink-0 p-0 leading-none w-[26px] h-[26px] rounded-full bg-white/55 dark:bg-black/20">
            <BubbleIcon kind="all" />
          </span>
          <span>{t('child5a.topics.allTopics')}</span>
          <ChildSparkleBurst
            burstKey={sparkleTarget.key === 'all' ? sparkleTarget.nonce : 0}
          />
        </button>

        {/* Dynamic Topic Bubbles */}
        {displayTopics.map((topic, index) => {
          const isSelected = selectedTopicIds.includes(topic.id);
          const paletteIndex = index % 6;
          const iconKind = resolveBubbleIconKind(topic.name, index);
          const topicKey = String(topic.id);

          return (
            <button
              key={topic.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => handleClick(topic.id)}
              className={`rassam-child-bubble rassam-child-bubble-${paletteIndex} relative inline-flex items-center gap-2 min-h-[48px] px-4 py-2 rounded-full text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)] ${
                isSelected ? 'rassam-child-bubble-active' : ''
              }`}
            >
              <span className="rassam-child-icon-alive rassam-child-bubble-icon inline-flex items-center justify-center shrink-0 p-0 leading-none w-[26px] h-[26px] rounded-full bg-white/60 dark:bg-black/20">
                <BubbleIcon kind={iconKind} />
              </span>
              <span>{topic.name}</span>
              <ChildSparkleBurst
                burstKey={sparkleTarget.key === topicKey ? sparkleTarget.nonce : 0}
              />
            </button>
          );
        })}
      </div>
    </section>
  );
}
