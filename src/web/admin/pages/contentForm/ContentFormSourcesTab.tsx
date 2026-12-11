import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { isSafeAnchorHref } from '../../../../core/services/htmlSanitizer';
import { Alert, Button, FormField } from '../../../components/ui';
import { toPersianDigits } from '../../../resources/formatters';
import { t } from '../../../resources/i18n';
import type { ContentFormSourcesTabProps } from './types';

export function ContentFormSourcesTab({
  sources,
  sourceTitleInput,
  onSourceTitleInputChange,
  sourceUrlInput,
  onSourceUrlInputChange,
  sourceNoteInput,
  onSourceNoteInputChange,
  onAddSource,
  onMoveSource,
  onRemoveSourceAt,
}: ContentFormSourcesTabProps) {
  return (
    <section className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-5">
      <Alert variant="info" message={t('admin.content.sources.mandatoryBanner')} />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)]">
        <FormField
          id="source-title"
          label={t('admin.content.sources.titleLabel')}
          value={sourceTitleInput}
          onChange={onSourceTitleInputChange}
          placeholder={t('admin.content.sources.titlePlaceholder')}
          required
        />
        <FormField
          id="source-url"
          label={t('admin.content.sources.urlLabel')}
          value={sourceUrlInput}
          onChange={onSourceUrlInputChange}
          placeholder={t('admin.content.sources.urlPlaceholder')}
        />
        <FormField
          id="source-note"
          label={t('admin.content.sources.noteLabel')}
          value={sourceNoteInput}
          onChange={onSourceNoteInputChange}
          placeholder={t('admin.content.sources.notePlaceholder')}
        />

        <div className="md:col-span-3 flex justify-end">
          <Button
            variant="secondary"
            onClick={onAddSource}
            startIcon={<Plus className="w-4 h-4" />}
          >
            {t('admin.content.sources.addButton')}
          </Button>
        </div>
      </div>

      {sources.length === 0 ? (
        <p className="text-xs sm:text-sm text-[var(--color-muted)] py-4 text-center border border-dashed border-[var(--color-border)] rounded-[var(--radius-control)]">
          {t('admin.content.sources.empty')}
        </p>
      ) : (
        <ul className="divide-y divide-[var(--color-border)] border border-[var(--color-border)] rounded-[var(--radius-control)]">
          {sources.map((src, idx) => (
            <li
              key={`${src.title}-${idx}`}
              className="p-3.5 flex flex-wrap items-start justify-between gap-3"
            >
              <div className="min-w-0 space-y-1">
                <p className="text-sm font-semibold text-[var(--color-text)]">
                  {toPersianDigits(idx + 1)}. {src.title}
                </p>
                {src.url && isSafeAnchorHref(src.url) && (
                  <a
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    dir="ltr"
                    className="inline-block text-xs font-mono text-[var(--color-primary)] underline underline-offset-4 break-all"
                  >
                    {src.url}
                  </a>
                )}
                {src.note && (
                  <p className="text-xs text-[var(--color-muted)]">{src.note}</p>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={idx === 0}
                  aria-label={t('admin.content.files.moveUp')}
                  onClick={() => onMoveSource(idx, -1)}
                  startIcon={<ArrowUp className="w-3.5 h-3.5" />}
                >
                  {toPersianDigits(idx + 1)}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={idx === sources.length - 1}
                  aria-label={t('admin.content.files.moveDown')}
                  onClick={() => onMoveSource(idx, 1)}
                  startIcon={<ArrowDown className="w-3.5 h-3.5" />}
                >
                  {t('admin.content.files.sortLabel')}
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => onRemoveSourceAt(idx)}
                  startIcon={<Trash2 className="w-3.5 h-3.5" />}
                >
                  {t('admin.content.sources.remove')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default ContentFormSourcesTab;
