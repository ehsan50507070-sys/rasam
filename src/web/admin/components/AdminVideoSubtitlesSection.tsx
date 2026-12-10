import { Captions, Check, Link2, Plus, Trash2, Upload } from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import {
  CONTENT_LANGUAGE_CODES,
  CONTENT_LANGUAGE_LABELS,
  ContentFileKind,
  FileStorageType,
  type ContentLanguageCode,
} from '../../../core/domain/content';
import type { SaveContentFileInput } from '../../../core/services/contentManagementService';
import { validateExternalUrl } from '../../../core/services/externalLinkService';
import { normalizeContentLanguageCode } from '../../../core/services/subtitleService';
import { useAuth } from '../../auth/AuthContext';
import { Alert, Button, FormField, type SelectOption } from '../../components/ui';
import type { ResourceKey } from '../../resources/fa';
import { t } from '../../resources/i18n';
import { appContainer } from '../../services/appContainer';

export interface AdminVideoSubtitlesSectionProps {
  files: SaveContentFileInput[];
  onChangeFiles: (updater: (prev: SaveContentFileInput[]) => SaveContentFileInput[]) => void;
  onTrackUploadedKey?: (storageKey: string) => void;
}

const SUBTITLE_LANGUAGE_OPTIONS: SelectOption[] = CONTENT_LANGUAGE_CODES.map((code) => ({
  value: code,
  label: `${CONTENT_LANGUAGE_LABELS[code]} (${code})`,
}));

export function AdminVideoSubtitlesSection({
  files,
  onChangeFiles,
  onTrackUploadedKey,
}: AdminVideoSubtitlesSectionProps) {
  const { currentUser } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [newLang, setNewLang] = useState<ContentLanguageCode>('fa');
  const [newLabel, setNewLabel] = useState<string>(CONTENT_LANGUAGE_LABELS.fa);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [showExternalForm, setShowExternalForm] = useState<boolean>(false);
  const [externalUrl, setExternalUrl] = useState<string>('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  const subtitleEntries = files
    .map((file, index) => ({ file, index }))
    .filter((entry) => entry.file.kind === ContentFileKind.Subtitle);

  const handleSelectNewLang = (raw: string) => {
    const nextLang = normalizeContentLanguageCode(raw);
    const prevDefaultLabel = CONTENT_LANGUAGE_LABELS[newLang];
    setNewLang(nextLang);
    if (!newLabel.trim() || newLabel.trim() === prevDefaultLabel) {
      setNewLabel(CONTENT_LANGUAGE_LABELS[nextLang]);
    }
  };

  const handleUploadSubtitleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }

    setFeedback(null);
    setIsUploading(true);
    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      const res = await appContainer.contentManagementService.uploadContentFileAsync(
        currentUser,
        {
          bytes,
          originalFileName: file.name,
        },
      );

      if (!res.ok || !res.data) {
        setFeedback({
          type: 'error',
          text: t((res.messageKey as ResourceKey) ?? 'storage.error.generic'),
        });
        return;
      }

      const meta = res.data;
      onTrackUploadedKey?.(meta.storageKey);

      const resolvedLabel = newLabel.trim() || CONTENT_LANGUAGE_LABELS[newLang];
      const shouldBeDefault = subtitleEntries.length === 0;

      onChangeFiles((prev) => [
        ...prev,
        {
          kind: ContentFileKind.Subtitle,
          storageType: FileStorageType.Local,
          storageKey: meta.storageKey,
          externalUrl: null,
          originalFileName: meta.originalFileName,
          mimeType: meta.mimeType,
          sizeBytes: meta.sizeBytes,
          isDownloadable: false,
          sortOrder: prev.length + 1,
          subtitleLang: newLang,
          subtitleLabel: resolvedLabel,
          isDefaultTrack: shouldBeDefault,
        },
      ]);

      setFeedback({ type: 'success', text: t('admin.subtitles.feedback.added') });
    } finally {
      setIsUploading(false);
    }
  };

  const handleAddExternalSubtitle = () => {
    setFeedback(null);
    const check = validateExternalUrl(externalUrl);
    if (!check.isValid || !check.normalizedUrl) {
      setFeedback({ type: 'error', text: t('admin.subtitles.error.invalidUrl') });
      return;
    }

    const resolvedLabel = newLabel.trim() || CONTENT_LANGUAGE_LABELS[newLang];
    const shouldBeDefault = subtitleEntries.length === 0;
    const derivedFileName =
      check.normalizedUrl.split('/').pop()?.split('?')[0]?.trim() ||
      `subtitle-${newLang}.vtt`;

    onChangeFiles((prev) => [
      ...prev,
      {
        kind: ContentFileKind.Subtitle,
        storageType: FileStorageType.External,
        storageKey: null,
        externalUrl: check.normalizedUrl,
        originalFileName: derivedFileName,
        mimeType: 'text/vtt',
        sizeBytes: null,
        isDownloadable: false,
        sortOrder: prev.length + 1,
        subtitleLang: newLang,
        subtitleLabel: resolvedLabel,
        isDefaultTrack: shouldBeDefault,
      },
    ]);

    setExternalUrl('');
    setShowExternalForm(false);
    setFeedback({ type: 'success', text: t('admin.subtitles.feedback.added') });
  };

  const handleUpdateSubtitleLang = (fileIndex: number, rawLang: string) => {
    const nextLang = normalizeContentLanguageCode(rawLang);
    onChangeFiles((prev) =>
      prev.map((item, idx) => {
        if (idx !== fileIndex) {
          return item;
        }
        const prevLang = normalizeContentLanguageCode(item.subtitleLang);
        const currentLabel = (item.subtitleLabel ?? '').trim();
        const nextLabel =
          !currentLabel || currentLabel === CONTENT_LANGUAGE_LABELS[prevLang]
            ? CONTENT_LANGUAGE_LABELS[nextLang]
            : currentLabel;
        return {
          ...item,
          subtitleLang: nextLang,
          subtitleLabel: nextLabel,
        };
      }),
    );
  };

  const handleUpdateSubtitleLabel = (fileIndex: number, label: string) => {
    onChangeFiles((prev) =>
      prev.map((item, idx) =>
        idx === fileIndex ? { ...item, subtitleLabel: label } : item,
      ),
    );
  };

  const handleToggleDefaultTrack = (fileIndex: number) => {
    onChangeFiles((prev) =>
      prev.map((item, idx) => {
        if (item.kind !== ContentFileKind.Subtitle) {
          return item;
        }
        if (idx === fileIndex) {
          return { ...item, isDefaultTrack: !item.isDefaultTrack };
        }
        return { ...item, isDefaultTrack: false };
      }),
    );
  };

  const handleRemoveSubtitle = (fileIndex: number) => {
    onChangeFiles((prev) =>
      prev
        .filter((_, idx) => idx !== fileIndex)
        .map((item, idx) => ({ ...item, sortOrder: idx + 1 })),
    );
  };

  return (
    <div className="pt-5 border-t border-[var(--color-border)] space-y-4">
      <div className="space-y-1">
        <h3 className="text-sm sm:text-base font-bold text-[var(--color-text)] flex items-center gap-2">
          <Captions className="w-4 h-4 text-[var(--color-primary)] shrink-0" aria-hidden="true" />
          <span>{t('admin.subtitles.sectionTitle')}</span>
        </h3>
        <p className="text-xs text-[var(--color-muted)] leading-relaxed">
          {t('admin.subtitles.sectionHint')}
        </p>
      </div>

      {feedback && (
        <Alert
          variant={feedback.type === 'success' ? 'success' : 'error'}
          message={feedback.text}
          onDismiss={() => setFeedback(null)}
        />
      )}

      {/* Add New Subtitle Controls */}
      <div className="p-4 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField
            id="new-subtitle-lang"
            label={t('admin.subtitles.langLabel')}
            kind="select"
            value={newLang}
            onChange={handleSelectNewLang}
            options={SUBTITLE_LANGUAGE_OPTIONS}
          />
          <FormField
            id="new-subtitle-label"
            label={t('admin.subtitles.trackLabel')}
            value={newLabel}
            onChange={setNewLabel}
            placeholder={t('admin.subtitles.trackLabelPlaceholder')}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={fileInputRef}
            type="file"
            accept=".vtt,.srt,text/vtt,application/x-subrip"
            onChange={(e) => void handleUploadSubtitleFile(e)}
            className="hidden"
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={isUploading}
            onClick={() => fileInputRef.current?.click()}
            startIcon={<Upload className="w-4 h-4" />}
          >
            {isUploading
              ? t('admin.subtitles.uploading')
              : t('admin.subtitles.uploadButton')}
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowExternalForm((prev) => !prev)}
            startIcon={<Link2 className="w-4 h-4" />}
          >
            {t('admin.subtitles.externalToggle')}
          </Button>
        </div>

        {showExternalForm && (
          <div className="pt-3 border-t border-[var(--color-border)] flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1 min-w-0">
              <FormField
                id="external-subtitle-url"
                label={t('admin.subtitles.externalUrlLabel')}
                value={externalUrl}
                onChange={setExternalUrl}
                placeholder={t('admin.subtitles.externalUrlPlaceholder')}
              />
            </div>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={handleAddExternalSubtitle}
              startIcon={<Plus className="w-4 h-4" />}
            >
              {t('admin.subtitles.externalAddButton')}
            </Button>
          </div>
        )}
      </div>

      {/* Existing Subtitle Tracks */}
      {subtitleEntries.length === 0 ? (
        <p className="text-xs text-[var(--color-muted)] py-3 text-center border border-dashed border-[var(--color-border)] rounded-[var(--radius-control)]">
          {t('admin.subtitles.empty')}
        </p>
      ) : (
        <ul className="divide-y divide-[var(--color-border)] border border-[var(--color-border)] rounded-[var(--radius-control)] bg-[var(--color-surface)]">
          {subtitleEntries.map(({ file, index }) => {
            const lang = normalizeContentLanguageCode(file.subtitleLang);
            const isExternal = file.storageType === FileStorageType.External;
            const isDefault = Boolean(file.isDefaultTrack);

            return (
              <li
                key={`subtitle-${file.storageKey ?? file.externalUrl ?? index}-${index}`}
                className="p-3.5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-muted)]">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                    <span dir="ltr" className="font-mono font-semibold text-[var(--color-text)] truncate max-w-xs">
                      {file.originalFileName}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {isExternal
                        ? t('admin.subtitles.sourceExternal')
                        : t('admin.subtitles.sourceLocal')}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      aria-pressed={isDefault}
                      onClick={() => handleToggleDefaultTrack(index)}
                      className={`inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-[var(--radius-control)] border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        isDefault
                          ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                          : 'bg-[var(--color-surface-alt)] text-[var(--color-text)] border-[var(--color-border)] hover:border-[var(--color-border-strong)]'
                      }`}
                    >
                      {isDefault && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                      <span>
                        {isDefault
                          ? t('admin.subtitles.defaultTrack')
                          : t('admin.subtitles.setAsDefault')}
                      </span>
                    </button>

                    <Button
                      type="button"
                      size="sm"
                      variant="danger"
                      onClick={() => handleRemoveSubtitle(index)}
                      startIcon={<Trash2 className="w-3.5 h-3.5" />}
                    >
                      {t('admin.subtitles.removeButton')}
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <FormField
                    id={`subtitle-lang-${index}`}
                    label={t('admin.subtitles.langLabel')}
                    kind="select"
                    value={lang}
                    onChange={(val) => handleUpdateSubtitleLang(index, val)}
                    options={SUBTITLE_LANGUAGE_OPTIONS}
                  />
                  <FormField
                    id={`subtitle-label-${index}`}
                    label={t('admin.subtitles.trackLabel')}
                    value={file.subtitleLabel ?? CONTENT_LANGUAGE_LABELS[lang]}
                    onChange={(val) => handleUpdateSubtitleLabel(index, val)}
                    placeholder={t('admin.subtitles.trackLabelPlaceholder')}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
