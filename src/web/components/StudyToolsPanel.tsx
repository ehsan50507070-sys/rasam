import {
  Bookmark,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Edit3,
  Highlighter,
  Plus,
  StickyNote,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  HIGHLIGHT_COLORS,
  type HighlightColor,
  type StudyEntry,
  type StudyEntryKind,
} from '../../core/domain/study';
import {
  exportStudyEntriesAsMarkdown,
  exportStudyEntriesAsPlainText,
  formatStudyTimestamp,
} from '../../core/services/studyToolsService';
import { formatDate, formatNumber } from '../resources/formatters';
import { getActiveLanguage, t } from '../resources/i18n';
import { Button } from './ui';

export interface StudyToolsPanelProps {
  contentId: number;
  contentSlug: string;
  contentTitle: string;
  supportsTimestamps?: boolean;
  currentMediaSeconds?: number;
  entries: StudyEntry[];
  isLoading?: boolean;
  draftHighlight?: { quoteText: string; highlightColor: HighlightColor } | null;
  draftTimestampSeconds?: number | null;
  highlightedEntryId?: number | null;
  onClearDraft?: () => void;
  onCreateEntry: (input: {
    kind: StudyEntryKind;
    quoteText?: string | null;
    noteText: string;
    highlightColor: HighlightColor;
    timestampSeconds?: number | null;
  }) => Promise<void>;
  onUpdateEntry: (
    entryId: number,
    patch: { noteText: string; highlightColor: HighlightColor },
  ) => Promise<void>;
  onDeleteEntry: (entryId: number) => Promise<void>;
  onSeekTimestamp?: (seconds: number) => void;
}

type FilterTab = 'all' | StudyEntryKind;

function triggerTextDownload(filename: string, content: string, mimeType: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return;
  }
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function getColorBorderClass(color: HighlightColor): string {
  switch (color) {
    case 'green':
      return 'border-s-4 border-s-emerald-400';
    case 'blue':
      return 'border-s-4 border-s-sky-400';
    case 'yellow':
    default:
      return 'border-s-4 border-s-amber-400';
  }
}

function getColorDotClass(color: HighlightColor): string {
  switch (color) {
    case 'green':
      return 'bg-emerald-300 border-emerald-500/70';
    case 'blue':
      return 'bg-sky-300 border-sky-500/70';
    case 'yellow':
    default:
      return 'bg-amber-300 border-amber-500/70';
  }
}

export function StudyToolsPanel({
  contentSlug,
  contentTitle,
  supportsTimestamps = false,
  currentMediaSeconds = 0,
  entries,
  isLoading = false,
  draftHighlight = null,
  draftTimestampSeconds = null,
  highlightedEntryId = null,
  onClearDraft,
  onCreateEntry,
  onUpdateEntry,
  onDeleteEntry,
  onSeekTimestamp,
}: StudyToolsPanelProps) {
  const [isExpanded, setIsExpanded] = useState<boolean>(true);
  const [activeFilter, setActiveFilter] = useState<FilterTab>('all');

  const [newKind, setNewKind] = useState<StudyEntryKind>('note');
  const [newQuote, setNewQuote] = useState<string>('');
  const [newNote, setNewNote] = useState<string>('');
  const [newColor, setNewColor] = useState<HighlightColor>('yellow');
  const [newTimestamp, setNewTimestamp] = useState<number>(0);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editNote, setEditNote] = useState<string>('');
  const [editColor, setEditColor] = useState<HighlightColor>('yellow');
  const [isSavingEdit, setIsSavingEdit] = useState<boolean>(false);

  useEffect(() => {
    if (draftHighlight) {
      setIsExpanded(true);
      setNewKind('highlight');
      setNewQuote(draftHighlight.quoteText);
      setNewColor(draftHighlight.highlightColor);
      setNewNote('');
    }
  }, [draftHighlight]);

  useEffect(() => {
    if (typeof draftTimestampSeconds === 'number' && Number.isFinite(draftTimestampSeconds)) {
      setIsExpanded(true);
      setNewKind('timestamp');
      setNewTimestamp(Math.max(0, Math.floor(draftTimestampSeconds)));
      setNewQuote('');
    }
  }, [draftTimestampSeconds]);

  useEffect(() => {
    if (highlightedEntryId !== null) {
      setIsExpanded(true);
      setActiveFilter('all');
    }
  }, [highlightedEntryId]);

  const filteredEntries = useMemo(() => {
    if (activeFilter === 'all') {
      return entries;
    }
    return entries.filter((entry) => entry.kind === activeFilter);
  }, [entries, activeFilter]);

  const hasTimestampEntries = useMemo(
    () => entries.some((entry) => entry.kind === 'timestamp'),
    [entries],
  );

  const handleSubmitNew = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting) {
      return;
    }
    if (newKind === 'note' && !newNote.trim()) {
      return;
    }
    if (newKind === 'highlight' && !newQuote.trim()) {
      return;
    }

    setIsSubmitting(true);
    try {
      await onCreateEntry({
        kind: newKind,
        quoteText: newKind === 'highlight' ? newQuote.trim() : null,
        noteText: newNote.trim(),
        highlightColor: newColor,
        timestampSeconds: newKind === 'timestamp' ? newTimestamp : null,
      });
      setNewNote('');
      setNewQuote('');
      setNewKind('note');
      onClearDraft?.();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStartEdit = (entry: StudyEntry) => {
    setEditingId(entry.id);
    setEditNote(entry.noteText);
    setEditColor(entry.highlightColor);
  };

  const handleSaveEdit = async (entryId: number) => {
    if (isSavingEdit) {
      return;
    }
    setIsSavingEdit(true);
    try {
      await onUpdateEntry(entryId, {
        noteText: editNote,
        highlightColor: editColor,
      });
      setEditingId(null);
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleExport = (format: 'md' | 'txt') => {
    const lang = getActiveLanguage();
    const safeSlug = (contentSlug || 'study-notes').replace(/[^a-zA-Z0-9_-]/g, '-');
    if (format === 'md') {
      const md = exportStudyEntriesAsMarkdown(entries, {
        documentTitle: contentTitle,
        language: lang,
      });
      triggerTextDownload(`${safeSlug}-notes.md`, md, 'text/markdown');
    } else {
      const txt = exportStudyEntriesAsPlainText(entries, {
        documentTitle: contentTitle,
        language: lang,
      });
      triggerTextDownload(`${safeSlug}-notes.txt`, txt, 'text/plain');
    }
  };

  return (
    <section
      aria-label={t('study.panel.heading')}
      className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] overflow-hidden"
    >
      {/* Collapsible Header */}
      <div className="px-5 py-4 sm:px-6 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] bg-[var(--color-surface-alt)]/60">
        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          aria-expanded={isExpanded}
          className="inline-flex items-center gap-2 text-start font-bold text-base sm:text-lg text-[var(--color-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)] rounded-sm"
        >
          <StickyNote className="w-5 h-5 text-[var(--color-primary)] shrink-0" aria-hidden="true" />
          <span>{t('study.panel.heading')}</span>
          <span className="text-xs font-semibold text-[var(--color-muted)] tabular-nums-strict">
            ({formatNumber(entries.length)})
          </span>
          {isExpanded ? (
            <ChevronUp className="w-4 h-4 text-[var(--color-muted)]" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[var(--color-muted)]" aria-hidden="true" />
          )}
        </button>

        {entries.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleExport('md')}
              startIcon={<Download className="w-3.5 h-3.5" />}
            >
              {t('study.export.markdown')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleExport('txt')}
              startIcon={<Download className="w-3.5 h-3.5" />}
            >
              {t('study.export.plainText')}
            </Button>
          </div>
        )}
      </div>

      {isExpanded && (
        <div className="p-5 sm:p-6 space-y-5">
          {/* Quick Entry Form */}
          <form
            onSubmit={(e) => void handleSubmitNew(e)}
            className="p-4 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  aria-pressed={newKind === 'note'}
                  onClick={() => setNewKind('note')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-control)] border transition-colors ${
                    newKind === 'note'
                      ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                      : 'bg-[var(--color-surface)] text-[var(--color-text)] border-[var(--color-border)]'
                  }`}
                >
                  <StickyNote className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t('study.kind.note')}</span>
                </button>
                <button
                  type="button"
                  aria-pressed={newKind === 'highlight'}
                  onClick={() => setNewKind('highlight')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-control)] border transition-colors ${
                    newKind === 'highlight'
                      ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                      : 'bg-[var(--color-surface)] text-[var(--color-text)] border-[var(--color-border)]'
                  }`}
                >
                  <Highlighter className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t('study.kind.highlight')}</span>
                </button>
                {supportsTimestamps && (
                  <button
                    type="button"
                    aria-pressed={newKind === 'timestamp'}
                    onClick={() => {
                      setNewKind('timestamp');
                      setNewTimestamp(Math.max(0, Math.floor(currentMediaSeconds)));
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-control)] border transition-colors ${
                      newKind === 'timestamp'
                        ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                        : 'bg-[var(--color-surface)] text-[var(--color-text)] border-[var(--color-border)]'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t('study.kind.timestamp')}</span>
                  </button>
                )}
              </div>

              {newKind === 'highlight' && (
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-[var(--color-muted)]">
                    {t('study.color.label')}:
                  </span>
                  {HIGHLIGHT_COLORS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      aria-pressed={newColor === color}
                      aria-label={t(`study.color.${color}` as 'study.color.yellow')}
                      onClick={() => setNewColor(color)}
                      className={`w-5 h-5 rounded-full border transition-transform ${getColorDotClass(color)} ${
                        newColor === color ? 'ring-2 ring-offset-1 ring-[var(--color-primary)] scale-110' : ''
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>

            {newKind === 'highlight' && (
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[var(--color-muted)]">
                  {t('study.form.quoteLabel')}
                </label>
                <textarea
                  rows={2}
                  value={newQuote}
                  onChange={(e) => setNewQuote(e.target.value)}
                  placeholder={t('study.form.quotePlaceholder')}
                  className="w-full px-3 py-2 text-xs sm:text-sm rounded-[var(--radius-control)] bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)]"
                />
              </div>
            )}

            {newKind === 'timestamp' && (
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="font-medium text-[var(--color-muted)]">
                  {t('study.form.timestampLabel')}:
                </span>
                <span
                  dir="ltr"
                  className="font-mono font-semibold px-2.5 py-1 rounded-[var(--radius-control)] bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-primary)] tabular-nums-strict"
                >
                  {formatStudyTimestamp(newTimestamp)}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setNewTimestamp(Math.max(0, Math.floor(currentMediaSeconds)))
                  }
                  className="text-[var(--color-primary)] hover:underline font-medium"
                >
                  {t('study.timestamp.captureCurrent')}
                </button>
              </div>
            )}

            <div className="space-y-1">
              <label className="block text-xs font-medium text-[var(--color-muted)]">
                {t('study.form.noteLabel')}
              </label>
              <textarea
                rows={2}
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                placeholder={t('study.form.notePlaceholder')}
                className="w-full px-3 py-2 text-xs sm:text-sm rounded-[var(--radius-control)] bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-[var(--color-muted)]">
                {t('study.panel.privateHint')}
              </p>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={
                  isSubmitting ||
                  (newKind === 'note' && !newNote.trim()) ||
                  (newKind === 'highlight' && !newQuote.trim())
                }
                startIcon={<Plus className="w-4 h-4" />}
              >
                {t('study.form.saveButton')}
              </Button>
            </div>
          </form>

          {/* Filter Strip */}
          {entries.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-b border-[var(--color-border)] pb-3">
              {(
                [
                  { id: 'all', label: t('study.filter.all') },
                  { id: 'highlight', label: t('study.filter.highlights') },
                  { id: 'note', label: t('study.filter.notes') },
                  ...(supportsTimestamps || hasTimestampEntries
                    ? [{ id: 'timestamp' as FilterTab, label: t('study.filter.timestamps') }]
                    : []),
                ] as { id: FilterTab; label: string }[]
              ).map((tab) => {
                const active = activeFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setActiveFilter(tab.id)}
                    className={`px-3 py-1 text-xs font-semibold rounded-[var(--radius-control)] border transition-colors ${
                      active
                        ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                        : 'bg-[var(--color-surface-alt)] text-[var(--color-text)] border-[var(--color-border)] hover:border-[var(--color-border-strong)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Entries List */}
          {isLoading ? (
            <p className="text-xs text-[var(--color-muted)] py-4 text-center">
              {t('catalog.loading')}
            </p>
          ) : filteredEntries.length === 0 ? (
            <p className="text-xs sm:text-sm text-[var(--color-muted)] py-4 text-center">
              {t('study.panel.empty')}
            </p>
          ) : (
            <ul className="space-y-3">
              {filteredEntries.map((entry) => {
                const isEditing = editingId === entry.id;
                const isFocused = highlightedEntryId === entry.id;
                return (
                  <li
                    key={entry.id}
                    className={`p-4 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)]/60 border transition-colors space-y-2 ${
                      entry.kind === 'highlight' ? getColorBorderClass(entry.highlightColor) : ''
                    } ${
                      isFocused
                        ? 'border-[var(--color-primary)] ring-2 ring-[var(--color-primary)]/25'
                        : 'border-[var(--color-border)]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-muted)]">
                      <div className="flex items-center gap-2">
                        {entry.kind === 'highlight' && (
                          <Highlighter className="w-3.5 h-3.5 text-[var(--color-primary)]" aria-hidden="true" />
                        )}
                        {entry.kind === 'note' && (
                          <StickyNote className="w-3.5 h-3.5 text-[var(--color-primary)]" aria-hidden="true" />
                        )}
                        {entry.kind === 'timestamp' && (
                          <Bookmark className="w-3.5 h-3.5 text-[var(--color-primary)]" aria-hidden="true" />
                        )}
                        <span className="font-semibold text-[var(--color-text)]">
                          {t(`study.kind.${entry.kind}` as 'study.kind.note')}
                        </span>
                        {entry.kind === 'timestamp' && entry.timestampSeconds !== null && (
                          <button
                            type="button"
                            onClick={() => onSeekTimestamp?.(entry.timestampSeconds ?? 0)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 font-mono text-[11px] font-semibold rounded bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-primary)] hover:border-[var(--color-primary)] tabular-nums-strict"
                            dir="ltr"
                          >
                            {formatStudyTimestamp(entry.timestampSeconds)}
                          </button>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums-strict">
                          {formatDate(entry.updatedAt)}
                        </span>
                      </div>

                      {!isEditing && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(entry)}
                            aria-label={t('study.action.edit')}
                            className="p-1.5 rounded hover:bg-[var(--color-surface)] text-[var(--color-muted)] hover:text-[var(--color-text)]"
                          >
                            <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteEntry(entry.id)}
                            aria-label={t('study.action.delete')}
                            className="p-1.5 rounded hover:bg-[var(--color-surface)] text-[var(--color-muted)] hover:text-[var(--color-error-text)]"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>

                    {entry.quoteText && (
                      <blockquote className="text-xs sm:text-sm italic text-[var(--color-text)] bg-[var(--color-surface)] px-3 py-2 rounded border border-[var(--color-border)] leading-relaxed">
                        «{entry.quoteText}»
                      </blockquote>
                    )}

                    {isEditing ? (
                      <div className="space-y-2.5 pt-1">
                        {entry.kind === 'highlight' && (
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs text-[var(--color-muted)]">
                              {t('study.color.label')}:
                            </span>
                            {HIGHLIGHT_COLORS.map((color) => (
                              <button
                                key={color}
                                type="button"
                                aria-pressed={editColor === color}
                                aria-label={t(`study.color.${color}` as 'study.color.yellow')}
                                onClick={() => setEditColor(color)}
                                className={`w-5 h-5 rounded-full border ${getColorDotClass(color)} ${
                                  editColor === color
                                    ? 'ring-2 ring-offset-1 ring-[var(--color-primary)]'
                                    : ''
                                }`}
                              />
                            ))}
                          </div>
                        )}
                        <textarea
                          rows={2}
                          value={editNote}
                          onChange={(e) => setEditNote(e.target.value)}
                          className="w-full px-3 py-2 text-xs sm:text-sm rounded-[var(--radius-control)] bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)]"
                        />
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="primary"
                            disabled={isSavingEdit}
                            onClick={() => void handleSaveEdit(entry.id)}
                          >
                            {t('study.action.saveChanges')}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setEditingId(null)}
                          >
                            {t('study.action.cancel')}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      entry.noteText && (
                        <p className="text-xs sm:text-sm text-[var(--color-text)] whitespace-pre-wrap leading-relaxed">
                          {entry.noteText}
                        </p>
                      )
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

export default StudyToolsPanel;
