import { BookOpen, Highlighter, Moon, StickyNote, Sun, X } from 'lucide-react';
import {
  createElement,
  Fragment,
  useCallback,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { HighlightColor } from '../../../core/domain/study';
import { isSafeAnchorHref, sanitizeHtml } from '../../../core/services/htmlSanitizer';
import { t } from '../../resources/i18n';

export interface ArticleHighlightItem {
  id: number;
  quoteText: string;
  highlightColor: HighlightColor;
  noteText?: string;
}

export interface SanitizedArticleBodyProps {
  html: string;
  highlights?: readonly ArticleHighlightItem[];
  onCreateHighlight?: (
    quoteText: string,
    color: HighlightColor,
    openNote?: boolean,
  ) => void;
  onSelectHighlight?: (entryId: number) => void;
  onHighlightClick?: (entryId: number) => void;
}

interface FloatingSelectionState {
  quoteText: string;
  top: number;
  left: number;
}

const ALLOWED_RENDER_TAGS = new Set([
  'p',
  'br',
  'h2',
  'h3',
  'h4',
  'strong',
  'b',
  'em',
  'i',
  'u',
  'ul',
  'ol',
  'li',
  'blockquote',
  'a',
  'hr',
  'code',
  'pre',
]);

function getHighlightMarkClassName(color: HighlightColor): string {
  switch (color) {
    case 'green':
      return 'bg-emerald-200/80 text-[var(--color-text)] rounded px-0.5 cursor-pointer hover:bg-emerald-300/80 transition-colors';
    case 'blue':
      return 'bg-sky-200/80 text-[var(--color-text)] rounded px-0.5 cursor-pointer hover:bg-sky-300/80 transition-colors';
    case 'yellow':
    default:
      return 'bg-amber-200/85 text-[var(--color-text)] rounded px-0.5 cursor-pointer hover:bg-amber-300/85 transition-colors';
  }
}

function getTagClassName(tag: string): string | undefined {
  switch (tag) {
    case 'h2':
      return 'text-lg sm:text-xl font-bold text-[var(--color-text)] mt-6 mb-2.5';
    case 'h3':
      return 'text-base sm:text-lg font-bold text-[var(--color-text)] mt-5 mb-2';
    case 'h4':
      return 'text-sm sm:text-base font-semibold text-[var(--color-text)] mt-4 mb-1.5';
    case 'p':
      return 'text-sm sm:text-base text-[var(--color-text)] leading-[1.9] mb-4';
    case 'ul':
      return 'list-disc pr-6 mb-4 space-y-1.5 text-sm sm:text-base text-[var(--color-text)] leading-[1.8]';
    case 'ol':
      return 'list-decimal pr-6 mb-4 space-y-1.5 text-sm sm:text-base text-[var(--color-text)] leading-[1.8]';
    case 'li':
      return 'leading-[1.8]';
    case 'blockquote':
      return 'my-5 px-4 py-3 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] text-sm sm:text-base italic text-[var(--color-text)] leading-[1.85]';
    case 'a':
      return 'font-medium text-[var(--color-primary)] underline underline-offset-4 hover:opacity-85';
    case 'hr':
      return 'my-6 border-t border-[var(--color-border)]';
    case 'pre':
      return 'my-4 p-3 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] overflow-x-auto text-xs font-mono';
    case 'code':
      return 'font-mono text-xs sm:text-sm bg-[var(--color-surface-alt)] px-1.5 py-0.5 rounded';
    default:
      return undefined;
  }
}

function splitTextWithHighlights(
  text: string,
  keyPrefix: string,
  sortedHighlights: readonly ArticleHighlightItem[],
  onSelectHighlight?: (entryId: number) => void,
): ReactNode {
  if (!text || sortedHighlights.length === 0) {
    return text;
  }

  const pieces: ReactNode[] = [];
  let cursor = 0;
  let segmentIndex = 0;

  while (cursor < text.length) {
    let bestIndex = -1;
    let bestHighlight: ArticleHighlightItem | null = null;

    for (const hl of sortedHighlights) {
      const needle = hl.quoteText;
      if (!needle || needle.length < 2) {
        continue;
      }
      const foundAt = text.indexOf(needle, cursor);
      if (foundAt !== -1) {
        if (
          bestIndex === -1 ||
          foundAt < bestIndex ||
          (foundAt === bestIndex &&
            bestHighlight &&
            needle.length > bestHighlight.quoteText.length)
        ) {
          bestIndex = foundAt;
          bestHighlight = hl;
        }
      }
    }

    if (bestIndex === -1 || !bestHighlight) {
      pieces.push(text.slice(cursor));
      break;
    }

    if (bestIndex > cursor) {
      pieces.push(text.slice(cursor, bestIndex));
    }

    const matchedText = text.slice(bestIndex, bestIndex + bestHighlight.quoteText.length);
    const matchedId = bestHighlight.id;
    pieces.push(
      createElement(
        'mark',
        {
          key: `${keyPrefix}-hl-${matchedId}-${segmentIndex}`,
          'data-highlight-id': matchedId,
          title: bestHighlight.noteText || undefined,
          className: getHighlightMarkClassName(bestHighlight.highlightColor),
          onClick: onSelectHighlight
            ? () => onSelectHighlight(matchedId)
            : undefined,
        },
        matchedText,
      ),
    );

    cursor = bestIndex + bestHighlight.quoteText.length;
    segmentIndex += 1;
  }

  return pieces.length === 1 ? pieces[0] : pieces;
}

function domNodeToReact(
  node: ChildNode,
  key: string,
  sortedHighlights: readonly ArticleHighlightItem[],
  onSelectHighlight?: (entryId: number) => void,
): ReactNode {
  if (node.nodeType === 3) {
    return splitTextWithHighlights(
      node.textContent ?? '',
      key,
      sortedHighlights,
      onSelectHighlight,
    );
  }
  if (node.nodeType !== 1) {
    return null;
  }

  const el = node as Element;
  const tag = el.tagName.toLowerCase();
  const children = Array.from(el.childNodes).map((child, idx) =>
    domNodeToReact(child, `${key}-${idx}`, sortedHighlights, onSelectHighlight),
  );

  if (!ALLOWED_RENDER_TAGS.has(tag)) {
    return createElement(Fragment, { key }, ...children);
  }

  if (tag === 'br' || tag === 'hr') {
    return createElement(tag, { key, className: getTagClassName(tag) });
  }

  if (tag === 'a') {
    const rawHref = el.getAttribute('href') ?? '';
    if (isSafeAnchorHref(rawHref)) {
      return createElement(
        'a',
        {
          key,
          href: rawHref,
          target: rawHref.startsWith('#') ? undefined : '_blank',
          rel: rawHref.startsWith('#') ? undefined : 'noopener noreferrer',
          className: getTagClassName('a'),
        },
        ...children,
      );
    }
    return createElement('span', { key }, ...children);
  }

  return createElement(
    tag,
    { key, className: getTagClassName(tag) },
    ...children,
  );
}

export function SanitizedArticleBody({
  html,
  highlights = [],
  onCreateHighlight,
  onSelectHighlight,
  onHighlightClick,
}: SanitizedArticleBodyProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [floatingSelection, setFloatingSelection] =
    useState<FloatingSelectionState | null>(null);
  const [readingTheme, setReadingTheme] = useState<'none' | 'light' | 'sepia' | 'dark'>('none');

  const handleHighlightActivate = useCallback(
    (entryId: number) => {
      onHighlightClick?.(entryId);
      onSelectHighlight?.(entryId);
    },
    [onHighlightClick, onSelectHighlight],
  );
  const activeHighlightCallback =
    onHighlightClick || onSelectHighlight ? handleHighlightActivate : undefined;

  const cleanHtml = useMemo(() => sanitizeHtml(html), [html]);

  const sortedHighlights = useMemo(
    () =>
      [...highlights]
        .filter((h) => h.quoteText.trim().length >= 2)
        .sort((a, b) => b.quoteText.length - a.quoteText.length),
    [highlights],
  );

  const renderedNodes = useMemo(() => {
    if (!cleanHtml) {
      return null;
    }
    if (typeof DOMParser === 'undefined') {
      const plain = cleanHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      return (
        <p className="text-sm sm:text-base text-[var(--color-text)] leading-[1.9]">
          {splitTextWithHighlights(plain, 'art-plain', sortedHighlights, activeHighlightCallback)}
        </p>
      );
    }
    const doc = new DOMParser().parseFromString(cleanHtml, 'text/html');
    return Array.from(doc.body.childNodes).map((node, idx) =>
      domNodeToReact(node, `art-${idx}`, sortedHighlights, activeHighlightCallback),
    );
  }, [cleanHtml, sortedHighlights, activeHighlightCallback]);

  const inspectSelection = useCallback(() => {
    if (!onCreateHighlight || typeof window === 'undefined') {
      return;
    }
    const container = containerRef.current;
    const selection = window.getSelection();
    if (!container || !selection || selection.isCollapsed || selection.rangeCount === 0) {
      setFloatingSelection(null);
      return;
    }

    const range = selection.getRangeAt(0);
    if (!container.contains(range.commonAncestorContainer)) {
      setFloatingSelection(null);
      return;
    }

    const quoteText = selection.toString().replace(/\s+/g, ' ').trim();
    if (quoteText.length < 2 || quoteText.length > 800) {
      setFloatingSelection(null);
      return;
    }

    const rect = range.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    const top = Math.max(0, rect.top - containerRect.top - 48);
    const centerLeft = rect.left - containerRect.left + rect.width / 2;
    const clampedLeft = Math.max(
      110,
      Math.min(centerLeft, Math.max(110, containerRect.width - 110)),
    );

    setFloatingSelection({
      quoteText,
      top,
      left: clampedLeft,
    });
  }, [onCreateHighlight]);

  const handleApplyHighlight = (color: HighlightColor, openNote = false) => {
    if (!floatingSelection || !onCreateHighlight) {
      return;
    }
    const selectedText = floatingSelection.quoteText;
    setFloatingSelection(null);
    if (typeof window !== 'undefined') {
      window.getSelection()?.removeAllRanges();
    }
    onCreateHighlight(selectedText, color, openNote);
  };

  if (!cleanHtml) {
    return null;
  }

  const isDeepReadingActive = readingTheme !== 'none';

  return (
    <div
      ref={containerRef}
      data-deep-reading={isDeepReadingActive ? 'true' : undefined}
      data-reading-theme={isDeepReadingActive ? readingTheme : undefined}
      onMouseUp={inspectSelection}
      onKeyUp={inspectSelection}
      onTouchEnd={inspectSelection}
      className={`relative w-full max-w-full box-border text-start break-words transition-colors ${
        isDeepReadingActive
          ? 'p-5 sm:p-7 rounded-[var(--radius-card)] border border-[var(--color-border)]'
          : ''
      }`}
    >
      {/* Stage 35 / Stage 48: Isolated Deep-Reading Theme Switcher (light / sepia / dark) */}
      <div
        role="group"
        aria-label={t('theme48.deepReading.toolbarAria')}
        className="mb-4 flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--color-border)]"
      >
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-muted)]">
          <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{t('theme48.deepReading.label')}</span>
        </span>
        <div className="flex flex-wrap items-center gap-1">
          {(['none', 'light', 'sepia', 'dark'] as const).map((mode) => {
            const active = readingTheme === mode;
            return (
              <button
                key={mode}
                type="button"
                aria-pressed={active}
                onClick={() => setReadingTheme(mode)}
                className={`inline-flex items-center gap-1 min-h-[30px] px-2.5 py-1 text-[11px] font-semibold rounded-[var(--radius-control)] border transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[var(--color-primary)] text-[var(--color-on-primary)] border-transparent'
                    : 'bg-[var(--color-surface-alt)] text-[var(--color-text)] border-[var(--color-border)] hover:border-[var(--color-primary)]'
                }`}
              >
                {mode === 'light' && <Sun className="w-3 h-3 shrink-0" aria-hidden="true" />}
                {mode === 'dark' && <Moon className="w-3 h-3 shrink-0" aria-hidden="true" />}
                <span>
                  {mode === 'none'
                    ? t('theme48.deepReading.modeAuto')
                    : mode === 'light'
                      ? t('theme48.deepReading.modeLight')
                      : mode === 'sepia'
                        ? t('theme48.deepReading.modeSepia')
                        : t('theme48.deepReading.modeDark')}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      {floatingSelection && onCreateHighlight && (
        <div
          role="toolbar"
          aria-label={t('study.highlight.toolbarAria')}
          style={{
            top: `${floatingSelection.top}px`,
            left: `${floatingSelection.left}px`,
          }}
          className="absolute z-30 -translate-x-1/2 flex items-center gap-1.5 px-2.5 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] border border-[var(--color-border-strong)] shadow-lg"
        >
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--color-muted)] whitespace-nowrap">
            <Highlighter className="w-3.5 h-3.5 text-[var(--color-primary)]" aria-hidden="true" />
            <span>{t('study.highlight.action')}</span>
          </span>
          <button
            type="button"
            onClick={() => handleApplyHighlight('yellow', false)}
            aria-label={t('study.color.yellow')}
            title={t('study.color.yellow')}
            className="w-6 h-6 rounded-full bg-amber-300 border border-amber-500/60 hover:scale-110 transition-transform"
          />
          <button
            type="button"
            onClick={() => handleApplyHighlight('green', false)}
            aria-label={t('study.color.green')}
            title={t('study.color.green')}
            className="w-6 h-6 rounded-full bg-emerald-300 border border-emerald-500/60 hover:scale-110 transition-transform"
          />
          <button
            type="button"
            onClick={() => handleApplyHighlight('blue', false)}
            aria-label={t('study.color.blue')}
            title={t('study.color.blue')}
            className="w-6 h-6 rounded-full bg-sky-300 border border-sky-500/60 hover:scale-110 transition-transform"
          />
          <button
            type="button"
            onClick={() => handleApplyHighlight('yellow', true)}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] text-[var(--color-text)] border border-[var(--color-border)] hover:border-[var(--color-primary)] whitespace-nowrap"
          >
            <StickyNote className="w-3 h-3" aria-hidden="true" />
            <span>{t('study.highlight.withNote')}</span>
          </button>
          <button
            type="button"
            onClick={() => setFloatingSelection(null)}
            aria-label={t('study.action.close')}
            className="p-1 text-[var(--color-muted)] hover:text-[var(--color-text)]"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
      {renderedNodes}
    </div>
  );
}
