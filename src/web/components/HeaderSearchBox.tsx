import { useEffect, useState } from 'react';
import type { TopicAutocompleteItem } from '../../core/services/recommendationService';
import { useAge } from '../context/AgeContext';
import { t } from '../resources/i18n';
import { navigateToHash } from '../router/HashRouter';
import { TopicSearchInput } from './TopicSearchInput';

export interface HeaderSearchBoxProps {
  currentRoute: string;
  inputId: string;
  onNavigate?: () => void;
  className?: string;
}

function readQueryParamFromHash(rawHash: string): string {
  const qIndex = rawHash.indexOf('?');
  if (qIndex === -1) {
    return '';
  }
  const params = new URLSearchParams(rawHash.slice(qIndex + 1));
  return params.get('q') ?? '';
}

export function HeaderSearchBox({
  currentRoute,
  inputId,
  onNavigate,
  className = '',
}: HeaderSearchBoxProps) {
  const { effectiveAgeGroup } = useAge();
  const [query, setQuery] = useState<string>(() => readQueryParamFromHash(currentRoute));

  useEffect(() => {
    const normalizedPath = currentRoute.split('?')[0].replace(/^#/, '').toLowerCase() || '/';
    if (normalizedPath === '/search' || normalizedPath === '/content') {
      setQuery(readQueryParamFromHash(currentRoute));
    }
  }, [currentRoute]);

  const handleSubmitTextSearch = (trimmedQuery: string) => {
    onNavigate?.();
    if (trimmedQuery) {
      navigateToHash(`/search?q=${encodeURIComponent(trimmedQuery)}`);
    } else {
      navigateToHash('/search');
    }
  };

  const handleSelectTopic = (item: TopicAutocompleteItem) => {
    setQuery('');
    onNavigate?.();
    navigateToHash(`/content?topics=${item.topic.id}`);
  };

  return (
    <TopicSearchInput
      inputId={inputId}
      value={query}
      onChange={setQuery}
      onSubmitTextSearch={handleSubmitTextSearch}
      onSelectTopic={handleSelectTopic}
      activeAgeGroup={effectiveAgeGroup}
      placeholder={t('liveSearch.placeholder')}
      ariaLabel={t('layout.header.searchAriaLabel')}
      submitButtonLabel={t('liveSearch.button')}
      className={className}
    />
  );
}
