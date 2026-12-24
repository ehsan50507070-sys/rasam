import {
  BookOpen,
  FileText,
  Film,
  Headphones,
  Image as ImageIcon,
  Presentation,
  Search,
  Sparkles,
  Video,
  X,
} from 'lucide-react';
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import type { ContentFormat } from '../../core/domain/content';
import type { AgeGroup } from '../../core/domain/taxonomy';
import {
  MIN_TOPIC_AUTOCOMPLETE_CHARS,
  type ContentSearchResult,
  type ContentSearchSuggestionItem,
} from '../../core/services/recommendationService';
import { defaultSearchNormalizer } from '../../core/services/searchNormalizer';
import { useLocale } from '../context/LocaleContext';
import type { ResourceKey } from '../resources/fa';
import { t } from '../resources/i18n';
import { appContainer } from '../services/appContainer';
import { Button } from './ui';

export interface TopicSearchInputProps {
  inputId: string;
  value: string;
  onChange: (nextValue: string) => void;
  onSubmitTextSearch: (query: string) => void;
  onSelectContent: (item: ContentSearchSuggestionItem) => void;
  activeAgeGroup: AgeGroup | null;
  selectedAgeGroupIds?: readonly number[];
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  inputClassName?: string;
  /** When true, renders a primary submit Button beside the input (used on Content Bank & Search pages). */
  showPrimarySubmitButton?: boolean;
  submitButtonLabel?: string;
}

const AUTOCOMPLETE_DEBOUNCE_MS = 120;

const EMPTY_CONTENT_AUTOCOMPLETE: ContentSearchResult = {
  normalizedQuery: '',
  directContents: [],
  recommendedContents: [],
};

const PERSIAN_ARABIC_DIGITS_MAP: Record<string, string> = {
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

function normalizeSingleCharForHighlight(ch: string): string {
  if (ch in PERSIAN_ARABIC_DIGITS_MAP) {
    return PERSIAN_ARABIC_DIGITS_MAP[ch];
  }
  if (ch === '\u064A' || ch === '\u0649') {
    return '\u06CC';
  }
  if (ch === '\u0643') {
    return '\u06A9';
  }
  if (ch === '\u0629') {
    return '\u0647';
  }
  if (ch === '\u0623' || ch === '\u0625' || ch === '\u0671') {
    return '\u0627';
  }
  if (
    ch === '\u0640' ||
    ch === '\u200c' ||
    /[\u064B-\u065F\u0670\u06D6-\u06ED]/.test(ch)
  ) {
    return '';
  }
  return ch.toLowerCase();
}

/**
 * Safely locates the start/end character range in the original `title`
 * matching a normalized Persian/Arabic/English query — with zero HTML injection.
 */
export function findSafeHighlightRange(
  title: string,
  rawQuery: string,
): { start: number; end: number } | null {
  const normQuery = defaultSearchNormalizer.normalize(rawQuery);
  if (normQuery.length < MIN_TOPIC_AUTOCOMPLETE_CHARS) {
    return null;
  }

  const chars: string[] = [];
  const origIdx: number[] = [];
  let prevWasSpace = false;

  for (let i = 0; i < title.length; i += 1) {
    const rawCh = title[i];
    if (rawCh === '\u200c' || /\s/.test(rawCh)) {
      if (chars.length > 0 && !prevWasSpace) {
        chars.push(' ');
        origIdx.push(i);
        prevWasSpace = true;
      }
      continue;
    }
    const mapped = normalizeSingleCharForHighlight(rawCh);
    if (!mapped) {
      continue;
    }
    if (!/[\p{L}\p{N}]/u.test(mapped)) {
      if (chars.length > 0 && !prevWasSpace) {
        chars.push(' ');
        origIdx.push(i);
        prevWasSpace = true;
      }
      continue;
    }
    chars.push(mapped);
    origIdx.push(i);
    prevWasSpace = false;
  }

  const normalizedTitle = chars.join('');
  const matchStart = normalizedTitle.indexOf(normQuery);
  const matchLen = normQuery.length;

  // Fallback to compact (no-space) comparison for ZWNJ/joined Persian words (e.g. "کتابخوانی" vs "کتاب‌خوانی")
  if (matchStart === -1) {
    const compactChars: string[] = [];
    const compactOrigIdx: number[] = [];
    for (let i = 0; i < chars.length; i += 1) {
      if (chars[i] !== ' ') {
        compactChars.push(chars[i]);
        compactOrigIdx.push(origIdx[i]);
      }
    }
    const compactQuery = normQuery.replace(/\s+/g, '');
    const compactMatch = compactChars.join('').indexOf(compactQuery);
    if (compactMatch === -1 || compactQuery.length < MIN_TOPIC_AUTOCOMPLETE_CHARS) {
      return null;
    }
    const start = compactOrigIdx[compactMatch];
    const end = compactOrigIdx[compactMatch + compactQuery.length - 1] + 1;
    return start !== undefined && end !== undefined ? { start, end } : null;
  }

  const start = origIdx[matchStart];
  const end = origIdx[matchStart + matchLen - 1] + 1;
  return start !== undefined && end !== undefined ? { start, end } : null;
}

function renderSafeHighlightedTitle(title: string, rawQuery: string): ReactNode {
  const range = findSafeHighlightRange(title, rawQuery);
  if (!range || range.start < 0 || range.end > title.length || range.start >= range.end) {
    return title;
  }

  const before = title.slice(0, range.start);
  const match = title.slice(range.start, range.end);
  const after = title.slice(range.end);

  return (
    <>
      {before}
      <mark className="bg-[var(--brand-primary-soft,rgba(14,116,144,0.14))] text-[var(--brand-primary,var(--color-primary))] font-bold rounded-[4px] px-0.5">
        {match}
      </mark>
      {after}
    </>
  );
}

function renderFormatIcon(format: ContentFormat): ReactNode {
  const cls = 'w-4 h-4 text-[var(--color-primary)] shrink-0';
  switch (format) {
    case 'Video':
      return <Video className={cls} aria-hidden="true" />;
    case 'Film':
      return <Film className={cls} aria-hidden="true" />;
    case 'Audio':
      return <Headphones className={cls} aria-hidden="true" />;
    case 'Book':
      return <BookOpen className={cls} aria-hidden="true" />;
    case 'Image':
      return <ImageIcon className={cls} aria-hidden="true" />;
    case 'Presentation':
      return <Presentation className={cls} aria-hidden="true" />;
    case 'Pdf':
    case 'Article':
    default:
      return <FileText className={cls} aria-hidden="true" />;
  }
}

function formatDirectMatchReason(item: ContentSearchSuggestionItem): string | null {
  if (!item.matchLabel) {
    return null;
  }
  if (item.matchReason === 'topic') {
    return t('searchAutocomplete.matchReason.topic', { value: item.matchLabel });
  }
  if (item.matchReason === 'person') {
    return t('searchAutocomplete.matchReason.person', { value: item.matchLabel });
  }
  if (item.matchReason === 'tag') {
    return t('searchAutocomplete.matchReason.tag', { value: item.matchLabel });
  }
  return null;
}

type FlatSelectableOption =
  | { kind: 'content'; item: ContentSearchSuggestionItem; domId: string }
  | { kind: 'text_search'; domId: string };

export function TopicSearchInput({
  inputId,
  value,
  onChange,
  onSubmitTextSearch,
  onSelectContent,
  activeAgeGroup,
  selectedAgeGroupIds,
  placeholder,
  ariaLabel,
  className = '',
  inputClassName = '',
  showPrimarySubmitButton = false,
  submitButtonLabel,
}: TopicSearchInputProps) {
  const { language } = useLocale();
  const [autocomplete, setAutocomplete] = useState<ContentSearchResult>(
    EMPTY_CONTENT_AUTOCOMPLETE,
  );
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [dropdownOpen, setDropdownOpen] = useState<boolean>(false);
  const [activeIndex, setActiveIndex] = useState<number>(-1);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const requestSeqRef = useRef<number>(0);
  const listboxId = useId();

  const trimmedValue = value.trim();
  const normalizedQuery = useMemo(
    () => defaultSearchNormalizer.normalize(trimmedValue),
    [trimmedValue],
  );
  const meetsMinLength =
    normalizedQuery.replace(/\s+/g, '').length >= MIN_TOPIC_AUTOCOMPLETE_CHARS;

  const selectedAgeKey = selectedAgeGroupIds?.join(',') ?? '';

  // Close on outside click
  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, []);

  // Debounced two-section live content suggestions (only when >= 2 normalized chars)
  useEffect(() => {
    if (!meetsMinLength) {
      requestSeqRef.current += 1;
      setAutocomplete(EMPTY_CONTENT_AUTOCOMPLETE);
      setIsLoading(false);
      setActiveIndex(-1);
      return;
    }

    let cancelled = false;
    const seq = ++requestSeqRef.current;
    setIsLoading(true);

    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          await appContainer.ensureInitializedAtStartup();
          const result = await appContainer.recommendationService.suggestContentSearch({
            query: trimmedValue,
            activeAgeGroup,
            selectedAgeGroupIds,
            language,
            maxDirect: 5,
            maxRecommended: 4,
          });
          if (!cancelled && requestSeqRef.current === seq) {
            setAutocomplete(result);
            setIsLoading(false);
            setActiveIndex(-1);
          }
        } catch {
          if (!cancelled && requestSeqRef.current === seq) {
            setAutocomplete(EMPTY_CONTENT_AUTOCOMPLETE);
            setIsLoading(false);
          }
        }
      })();
    }, AUTOCOMPLETE_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [meetsMinLength, trimmedValue, activeAgeGroup, selectedAgeKey, language]);

  const shouldShowDropdown = dropdownOpen && meetsMinLength;

  const flatOptions = useMemo<FlatSelectableOption[]>(() => {
    if (!shouldShowDropdown) {
      return [];
    }
    const list: FlatSelectableOption[] = [];
    autocomplete.directContents.forEach((item) => {
      list.push({
        kind: 'content',
        item,
        domId: `${listboxId}-direct-${item.id}`,
      });
    });
    autocomplete.recommendedContents.forEach((item) => {
      list.push({
        kind: 'content',
        item,
        domId: `${listboxId}-rec-${item.id}`,
      });
    });
    list.push({
      kind: 'text_search',
      domId: `${listboxId}-text-search`,
    });
    return list;
  }, [shouldShowDropdown, autocomplete, listboxId]);

  const activeDescendantId =
    shouldShowDropdown && activeIndex >= 0 && activeIndex < flatOptions.length
      ? flatOptions[activeIndex].domId
      : undefined;

  const closeDropdown = () => {
    setDropdownOpen(false);
    setActiveIndex(-1);
  };

  const handleChooseContent = (item: ContentSearchSuggestionItem) => {
    closeDropdown();
    onSelectContent(item);
  };

  const handleChooseTextSearch = () => {
    closeDropdown();
    onSubmitTextSearch(trimmedValue);
  };

  const handleFormSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (shouldShowDropdown && activeIndex >= 0 && activeIndex < flatOptions.length) {
      const selected = flatOptions[activeIndex];
      if (selected.kind === 'content') {
        handleChooseContent(selected.item);
        return;
      }
      handleChooseTextSearch();
      return;
    }
    handleChooseTextSearch();
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      if (dropdownOpen) {
        event.preventDefault();
        closeDropdown();
      }
      return;
    }

    if (!shouldShowDropdown || flatOptions.length === 0) {
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1 >= flatOptions.length ? 0 : prev + 1));
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? flatOptions.length - 1 : prev - 1));
      return;
    }
  };

  const handleClear = () => {
    onChange('');
    setAutocomplete(EMPTY_CONTENT_AUTOCOMPLETE);
    setIsLoading(false);
    closeDropdown();
    inputRef.current?.focus();
  };

  const directCount = autocomplete.directContents.length;
  const hasAnySuggestions =
    autocomplete.directContents.length > 0 || autocomplete.recommendedContents.length > 0;

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <form
        onSubmit={handleFormSubmit}
        className={
          showPrimarySubmitButton
            ? 'flex flex-col sm:flex-row gap-2.5 w-full'
            : 'relative flex items-center w-full'
        }
      >
        <div className="relative flex items-center flex-1 min-w-0">
          <label htmlFor={inputId} className="sr-only">
            {ariaLabel ?? t('layout.header.searchAriaLabel')}
          </label>
          <input
            ref={inputRef}
            id={inputId}
            type="text"
            inputMode="search"
            role="combobox"
            aria-expanded={shouldShowDropdown}
            aria-controls={listboxId}
            aria-autocomplete="list"
            aria-activedescendant={activeDescendantId}
            autoComplete="off"
            value={value}
            onFocus={() => {
              if (meetsMinLength) {
                setDropdownOpen(true);
              }
            }}
            onChange={(event) => {
              const next = event.target.value;
              onChange(next);
              const nextNorm = defaultSearchNormalizer.normalize(next.trim());
              setDropdownOpen(
                nextNorm.replace(/\s+/g, '').length >= MIN_TOPIC_AUTOCOMPLETE_CHARS,
              );
              setActiveIndex(-1);
            }}
            onKeyDown={handleKeyDown}
            placeholder={placeholder ?? t('liveSearch.placeholder')}
            className={`w-full ps-9 pe-9 py-1.5 text-sm bg-[var(--bg-surface-muted,var(--color-surface-alt))] text-[var(--text-primary,var(--color-text))] placeholder:text-[var(--text-muted,var(--color-muted))] border border-[var(--border-subtle,var(--color-border))] rounded-[var(--radius-control)] transition-colors outline-none focus:bg-[var(--bg-surface,var(--color-surface))] focus:border-[var(--brand-primary,var(--color-primary))] focus:ring-2 focus:ring-[var(--brand-primary,var(--color-primary))]/15 ${
              showPrimarySubmitButton ? 'min-h-[44px]' : 'min-h-[40px]'
            } ${inputClassName}`}
          />

          {/* Search icon / submit button at start side */}
          {showPrimarySubmitButton ? (
            <Search
              className="w-4 h-4 text-[var(--text-muted,var(--color-muted))] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
          ) : (
            <button
              type="submit"
              aria-label={submitButtonLabel ?? t('liveSearch.button')}
              className="absolute start-2 top-1/2 -translate-y-1/2 text-[var(--text-muted,var(--color-muted))] hover:text-[var(--brand-primary,var(--color-primary))] p-1 rounded-sm transition-colors focus-visible:outline-2 focus-visible:outline-[var(--brand-primary,var(--color-primary))]"
            >
              <Search className="w-4 h-4" aria-hidden="true" />
            </button>
          )}

          {/* Quick clear button (×) at end side */}
          {value.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              aria-label={t('searchAutocomplete.clearAria')}
              className="absolute end-2 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-6 h-6 rounded-full text-[var(--text-muted,var(--color-muted))] hover:text-[var(--text-primary,var(--color-text))] hover:bg-[var(--bg-surface,var(--color-surface))] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--brand-primary,var(--color-primary))]"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {showPrimarySubmitButton && (
          <Button type="submit" variant="primary" className="min-h-[44px] px-5 shrink-0">
            {submitButtonLabel ?? t('liveSearch.button')}
          </Button>
        )}
      </form>

      {/* Two-Section Live Content Autocomplete Dropdown */}
      {shouldShowDropdown && (
        <div
          id={listboxId}
          role="listbox"
          aria-label={t('searchAutocomplete.listboxAria')}
          className="absolute start-0 end-0 top-full mt-1.5 z-[60] bg-[var(--bg-surface,var(--color-surface))] border border-[var(--border-subtle,var(--color-border))] rounded-[var(--radius-card)] shadow-[var(--shadow-modal)] overflow-hidden"
        >
          <div className="max-h-[60vh] overflow-y-auto divide-y divide-[var(--border-subtle,var(--color-border))]">
            {/* Section 1: Direct Content Matches ("محتوا") */}
            {autocomplete.directContents.length > 0 && (
              <div className="py-1.5">
                <div className="px-3.5 py-1 text-[11px] font-bold text-[var(--text-muted,var(--color-muted))] flex items-center gap-1.5">
                  <FileText
                    className="w-3.5 h-3.5 text-[var(--brand-primary,var(--color-primary))] shrink-0"
                    aria-hidden="true"
                  />
                  <span>{t('searchAutocomplete.contentHeading')}</span>
                </div>
                <ul className="space-y-0.5">
                  {autocomplete.directContents.map((item, idx) => {
                    const isActive = activeIndex === idx;
                    const optionDomId = `${listboxId}-direct-${item.id}`;
                    const formatLabel = t(`catalog.format.${item.format}` as ResourceKey);
                    const reasonText = formatDirectMatchReason(item);
                    const showTopicSubtitle =
                      Boolean(item.primaryTopicTitle) &&
                      !(
                        item.matchReason === 'topic' &&
                        item.matchLabel === item.primaryTopicTitle
                      );
                    return (
                      <li
                        key={item.id}
                        id={optionDomId}
                        role="option"
                        aria-selected={isActive}
                      >
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleChooseContent(item);
                          }}
                          onMouseEnter={() => setActiveIndex(idx)}
                          className={`w-full text-start px-3.5 py-2 flex items-center justify-between gap-2.5 transition-colors ${
                            isActive
                              ? 'bg-[var(--brand-primary-soft,var(--color-surface-alt))] text-[var(--brand-primary,var(--color-primary))]'
                              : 'text-[var(--text-primary,var(--color-text))] hover:bg-[var(--bg-surface-muted,var(--color-surface-alt))]'
                          }`}
                        >
                          <span className="flex items-start gap-2.5 min-w-0 flex-1">
                            <span className="mt-0.5">{renderFormatIcon(item.format)}</span>
                            <span className="min-w-0 flex-1 flex flex-col gap-0.5">
                              <span className="text-xs sm:text-sm font-medium truncate">
                                {item.matchReason === 'title'
                                  ? renderSafeHighlightedTitle(item.title, trimmedValue)
                                  : item.title}
                              </span>
                              {(showTopicSubtitle || reasonText) && (
                                <span className="text-[11px] text-[var(--text-muted,var(--color-muted))] truncate flex items-center gap-1.5">
                                  {showTopicSubtitle && <span>{item.primaryTopicTitle}</span>}
                                  {showTopicSubtitle && reasonText && (
                                    <span aria-hidden="true">·</span>
                                  )}
                                  {reasonText && <span>{reasonText}</span>}
                                </span>
                              )}
                            </span>
                          </span>
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded-[var(--radius-control)] bg-[var(--bg-surface-muted,var(--color-surface-alt))] border border-[var(--border-subtle,var(--color-border))] text-[var(--text-secondary,var(--color-muted))] whitespace-nowrap shrink-0">
                            {formatLabel}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {/* Section 2: Recommended / Related Content ("محتوای پیشنهادی") */}
            {autocomplete.recommendedContents.length > 0 && (
              <div className="py-1.5">
                <div className="px-3.5 py-1 text-[11px] font-bold text-[var(--text-muted,var(--color-muted))] flex items-center gap-1.5">
                  <Sparkles
                    className="w-3.5 h-3.5 text-[var(--brand-accent,var(--color-primary))] shrink-0"
                    aria-hidden="true"
                  />
                  <span>{t('searchAutocomplete.recommendedHeading')}</span>
                </div>
                <ul className="space-y-0.5">
                  {autocomplete.recommendedContents.map((item, recIdx) => {
                    const flatIdx = directCount + recIdx;
                    const isActive = activeIndex === flatIdx;
                    const optionDomId = `${listboxId}-rec-${item.id}`;
                    const formatLabel = t(`catalog.format.${item.format}` as ResourceKey);
                    return (
                      <li
                        key={item.id}
                        id={optionDomId}
                        role="option"
                        aria-selected={isActive}
                      >
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleChooseContent(item);
                          }}
                          onMouseEnter={() => setActiveIndex(flatIdx)}
                          className={`w-full text-start px-3.5 py-2 flex items-center justify-between gap-2.5 transition-colors ${
                            isActive
                              ? 'bg-[var(--brand-primary-soft,var(--color-surface-alt))] text-[var(--brand-primary,var(--color-primary))]'
                              : 'text-[var(--text-primary,var(--color-text))] hover:bg-[var(--bg-surface-muted,var(--color-surface-alt))]'
                          }`}
                        >
                          <span className="flex items-start gap-2.5 min-w-0 flex-1">
                            <span className="mt-0.5">{renderFormatIcon(item.format)}</span>
                            <span className="min-w-0 flex-1 flex flex-col gap-0.5">
                              <span className="text-xs sm:text-sm font-medium truncate">
                                {item.title}
                              </span>
                              {item.primaryTopicTitle && (
                                <span className="text-[11px] text-[var(--text-muted,var(--color-muted))] truncate">
                                  {item.primaryTopicTitle}
                                </span>
                              )}
                            </span>
                          </span>
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded-[var(--radius-control)] bg-[var(--bg-surface-muted,var(--color-surface-alt))] border border-[var(--border-subtle,var(--color-border))] text-[var(--text-secondary,var(--color-muted))] whitespace-nowrap shrink-0">
                            {formatLabel}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {/* Concise empty state when >= 2 chars have no direct or recommended items */}
            {!isLoading && !hasAnySuggestions && (
              <div className="px-3.5 py-3 text-xs text-[var(--text-muted,var(--color-muted))] text-center">
                {t('searchAutocomplete.emptyDirect')}
              </div>
            )}
          </div>

          {/* Sticky Footer Row: Full-text search across all content */}
          <div
            id={`${listboxId}-text-search`}
            role="option"
            aria-selected={activeIndex === flatOptions.length - 1}
            className="border-t border-[var(--border-subtle,var(--color-border))]"
          >
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                handleChooseTextSearch();
              }}
              onMouseEnter={() => setActiveIndex(flatOptions.length - 1)}
              className={`w-full text-start px-3.5 py-2.5 text-xs font-semibold text-[var(--brand-primary,var(--color-primary))] flex items-center gap-2 transition-colors ${
                activeIndex === flatOptions.length - 1
                  ? 'bg-[var(--brand-primary-soft,var(--color-surface-alt))] underline underline-offset-4'
                  : 'bg-[var(--bg-surface-muted,var(--color-surface-alt))] hover:bg-[var(--brand-primary-soft,var(--color-surface-alt))] hover:underline underline-offset-4'
              }`}
            >
              <Search className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {t('searchAutocomplete.fullSearchFooter', { query: trimmedValue })}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
