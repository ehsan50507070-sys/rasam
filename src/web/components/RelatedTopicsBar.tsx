import { Compass } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AgeGroup } from '../../core/domain/taxonomy';
import type { RelatedTopicSuggestion } from '../../core/services/recommendationService';
import { formatNumber } from '../resources/formatters';
import { t } from '../resources/i18n';
import { appContainer } from '../services/appContainer';

export interface RelatedTopicsBarProps {
  selectedTopicIds: readonly number[];
  searchQuery: string;
  activeAgeGroup: AgeGroup | null;
  selectedAgeGroupIds: readonly number[];
  onSelectTopic: (topicId: number) => void;
}

export function RelatedTopicsBar({
  selectedTopicIds,
  searchQuery,
  activeAgeGroup,
  selectedAgeGroupIds,
  onSelectTopic,
}: RelatedTopicsBarProps) {
  const [suggestions, setSuggestions] = useState<RelatedTopicSuggestion[]>([]);

  const topicKey = selectedTopicIds.join(',');
  const ageKey = selectedAgeGroupIds.join(',');
  const trimmedQuery = searchQuery.trim();
  const shouldLoad = selectedTopicIds.length > 0 || trimmedQuery.length >= 2;

  useEffect(() => {
    if (!shouldLoad) {
      setSuggestions([]);
      return;
    }

    let active = true;
    const loadRelated = async () => {
      await appContainer.ensureInitializedAtStartup();
      const items = await appContainer.recommendationService.getRelatedTopicsAsync({
        selectedTopicIds,
        searchQuery: trimmedQuery,
        activeAgeGroup,
        selectedAgeGroupIds,
        limit: 6,
      });
      if (active) {
        setSuggestions(items);
      }
    };

    void loadRelated();
    return () => {
      active = false;
    };
  }, [shouldLoad, topicKey, trimmedQuery, activeAgeGroup, ageKey]);

  if (suggestions.length === 0) {
    return null;
  }

  return (
    <section
      aria-label={t('catalog.relatedTopics.ariaLabel')}
      className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] px-3.5 py-3 sm:px-4 sm:py-3.5 space-y-2.5"
    >
      <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-[var(--color-text)]">
        <Compass className="w-4 h-4 text-[var(--color-primary)] shrink-0" aria-hidden="true" />
        <span>{t('catalog.relatedTopics.title')}</span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {suggestions.map(({ topic, contentCount }) => (
          <button
            key={topic.id}
            type="button"
            onClick={() => onSelectTopic(topic.id)}
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1 text-xs font-medium rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] text-[var(--color-text)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-primary)]"
          >
            <span>{topic.name}</span>
            <span className="text-[11px] text-[var(--color-muted)] tabular-nums-strict">
              ({t('catalog.relatedTopics.countLabel', { count: formatNumber(contentCount) })})
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
