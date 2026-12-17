import {
  ArrowDown,
  ArrowUp,
  Captions,
  FileUp,
  Link2,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  ContentFileKind,
  FileStorageType,
  VIDEO_QUALITY_LABELS,
  type VideoQualityLabel,
} from '../../../../core/domain/content';
import { validateExternalUrl } from '../../../../core/services/externalLinkService';
import {
  getAcceptAttributeForContentFormat,
  getAllowedExtensionsForContentFormat,
  validateFileCompatibilityWithContentFormat,
} from '../../../../core/services/fileValidationService';
import { Alert, Button, FormField, Tag } from '../../../components/ui';
import type { ResourceKey } from '../../../resources/fa';
import { toPersianDigits } from '../../../resources/formatters';
import { t } from '../../../resources/i18n';
import { AdminAdaptiveStreamSection } from '../../components/AdminAdaptiveStreamSection';
import { AdminVideoSubtitlesSection } from '../../components/AdminVideoSubtitlesSection';
import {
  formatFileSize,
  getFileKindResourceKey,
  type ContentFormFilesTabProps,
} from './types';

export function ContentFormFilesTab({
  format,
  files,
  onChangeFiles,
  newFileKind,
  onNewFileKindChange,
  fileKindOptions,
  newLocalDownloadable,
  onNewLocalDownloadableChange,
  isUploadingFile,
  localFileInputRef,
  onPickLocalContentFile,
  externalUrlInput,
  onExternalUrlInputChange,
  externalPreviewCheck,
  externalNameInput,
  onExternalNameInputChange,
  onAddExternalFile,
  onToggleFileDownloadable,
  onMoveFile,
  onRemoveFileAt,
  subtitleCount = 0,
  showSubtitlesTab = false,
  onOpenSubtitlesTab,
}: ContentFormFilesTabProps) {
  const isVideoOrFilm = format === 'Video' || format === 'Film';
  const acceptAttr = getAcceptAttributeForContentFormat(format, newFileKind);
  const allowedMainExtensions = getAllowedExtensionsForContentFormat(
    format,
    ContentFileKind.Main,
  );
  const allowedForSelectedKind = getAllowedExtensionsForContentFormat(format, newFileKind);
  const incompatibleMainFiles = files.filter((file) => {
    if (file.kind !== ContentFileKind.Main || file.storageType !== FileStorageType.Local) {
      return false;
    }
    return !validateFileCompatibilityWithContentFormat(
      format,
      file.kind,
      file.originalFileName,
      file.mimeType,
    ).isValid;
  });

  const displayedFiles = files
    .map((file, idx) => ({ file, idx }))
    .filter(
      ({ file }) =>
        !isVideoOrFilm ||
        (file.kind !== ContentFileKind.Subtitle &&
          file.kind !== ContentFileKind.StreamManifest),
    );

  return (
    <section className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-6">
      {incompatibleMainFiles.length > 0 && (
        <Alert
          variant="error"
          title={t('admin.content.error.formatFileMismatch')}
          message={t('admin.content.error.formatFileMismatchDetailed', {
            format: t(`content.format.${format}` as ResourceKey),
            allowed: allowedMainExtensions.map((ext) => `.${ext}`).join('، '),
          })}
        />
      )}

      <div className="max-w-xs">
        <FormField
          id="new-file-kind"
          label={t('admin.content.files.kindLabel')}
          kind="select"
          value={String(newFileKind)}
          onChange={(val) => onNewFileKindChange(Number(val) as ContentFileKind)}
          options={fileKindOptions}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Method A: Private Local Upload */}
        <div className="p-4 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] space-y-3">
          <h2 className="text-sm font-bold text-[var(--color-text)] flex items-center gap-2">
            <FileUp className="w-4 h-4 text-[var(--color-primary)] shrink-0" aria-hidden="true" />
            <span>{t('admin.content.files.localTitle')}</span>
          </h2>
          <p className="text-xs text-[var(--color-muted)] leading-relaxed">
            {t('admin.content.files.localHint')}
          </p>
          <p className="text-xs font-medium text-[var(--color-text)] bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-control)] px-2.5 py-1.5">
            {t('admin.content.files.allowedExtensionsHint', {
              format: t(`content.format.${format}` as ResourceKey),
              allowed:
                newFileKind === ContentFileKind.Attachment
                  ? t('admin.content.files.allowedAnySafe')
                  : allowedForSelectedKind.map((ext) => `.${ext}`).join('، '),
            })}
          </p>

          <label className="inline-flex items-center gap-2 text-xs sm:text-sm text-[var(--color-text)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={newLocalDownloadable}
              onChange={(e) => onNewLocalDownloadableChange(e.target.checked)}
              className="w-4 h-4 accent-[var(--color-primary)]"
            />
            <span>{t('admin.content.files.downloadableLabel')}</span>
          </label>

          <div>
            <input
              ref={localFileInputRef}
              type="file"
              accept={acceptAttr}
              onChange={(e) => void onPickLocalContentFile(e)}
              className="hidden"
            />
            <Button
              variant="secondary"
              disabled={isUploadingFile}
              onClick={() => localFileInputRef.current?.click()}
              startIcon={<Upload className="w-4 h-4" />}
            >
              {isUploadingFile
                ? t('admin.content.files.uploading')
                : t('admin.content.files.pickFileButton')}
            </Button>
          </div>
        </div>

        {/* Method B: External Link */}
        <div className="p-4 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] space-y-3">
          <h2 className="text-sm font-bold text-[var(--color-text)] flex items-center gap-2">
            <Link2 className="w-4 h-4 text-[var(--color-primary)] shrink-0" aria-hidden="true" />
            <span>{t('admin.content.files.externalTitle')}</span>
          </h2>

          <FormField
            id="external-file-url"
            label={t('admin.content.files.externalUrlLabel')}
            value={externalUrlInput}
            onChange={onExternalUrlInputChange}
            placeholder={t('admin.content.files.externalUrlPlaceholder')}
          />

          {externalPreviewCheck?.isValid && (
            <div>
              <Tag
                variant={externalPreviewCheck.isEmbedAllowed ? 'success' : 'neutral'}
                label={
                  externalPreviewCheck.isEmbedAllowed
                    ? t('admin.content.files.embedAllowedBadge')
                    : t('admin.content.files.externalLinkOnlyBadge')
                }
              />
            </div>
          )}

          <FormField
            id="external-file-name"
            label={t('admin.content.files.externalNameLabel')}
            value={externalNameInput}
            onChange={onExternalNameInputChange}
            placeholder={t('admin.content.files.externalNamePlaceholder')}
          />

          <p className="text-xs text-[var(--color-muted)]">
            {t('admin.content.files.externalNotDownloadableNote')}
          </p>

          <Button
            variant="outline"
            onClick={onAddExternalFile}
            startIcon={<Plus className="w-4 h-4" />}
          >
            {t('admin.content.files.addExternalButton')}
          </Button>
        </div>
      </div>

      {/* Attached Files List (non-subtitle files when Video/Film) */}
      <div className="space-y-3">
        {displayedFiles.length === 0 ? (
          <p className="text-xs sm:text-sm text-[var(--color-muted)] py-4 text-center border border-dashed border-[var(--color-border)] rounded-[var(--radius-control)]">
            {t('admin.content.files.empty')}
          </p>
        ) : (
          <ul className="divide-y divide-[var(--color-border)] border border-[var(--color-border)] rounded-[var(--radius-control)]">
            {displayedFiles.map(({ file, idx }) => {
              const isExternal = file.storageType === FileStorageType.External;
              const extValidation =
                isExternal && file.externalUrl
                  ? validateExternalUrl(file.externalUrl)
                  : null;

              return (
                <li
                  key={`${file.storageKey ?? file.externalUrl ?? idx}-${idx}`}
                  className="p-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-[var(--color-text)]">
                        {file.originalFileName}
                      </span>
                      <Tag label={t(getFileKindResourceKey(file.kind))} variant="neutral" />
                      <Tag
                        label={
                          isExternal
                            ? t('content.storageType.External')
                            : t('content.storageType.Local')
                        }
                        variant={isExternal ? 'accent' : 'primary'}
                      />
                      {extValidation && (
                        <Tag
                          label={
                            extValidation.isEmbedAllowed
                              ? t('admin.content.files.embedAllowedBadge')
                              : t('admin.content.files.externalLinkOnlyBadge')
                          }
                          variant={extValidation.isEmbedAllowed ? 'success' : 'neutral'}
                        />
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--color-muted)] tabular-nums-strict">
                      <span>{formatFileSize(file.sizeBytes)}</span>
                      {isExternal && file.externalUrl ? (
                        <span dir="ltr" className="font-mono truncate max-w-xs">
                          {file.externalUrl}
                        </span>
                      ) : file.storageKey ? (
                        <span dir="ltr" className="font-mono truncate max-w-xs">
                          {file.storageKey}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {isVideoOrFilm && file.kind === ContentFileKind.Main && (
                      <label className="inline-flex items-center gap-1.5 text-xs text-[var(--color-text)]">
                        <span className="text-[var(--color-muted)] whitespace-nowrap">
                          {t('admin.content.files.qualityLabel')}:
                        </span>
                        <select
                          aria-label={t('admin.content.files.qualityLabel')}
                          value={file.qualityLabel ?? ''}
                          onChange={(e) => {
                            const val = e.target.value as VideoQualityLabel | '';
                            onChangeFiles((prev) =>
                              prev.map((item, fIdx) =>
                                fIdx === idx
                                  ? {
                                      ...item,
                                      qualityLabel: val ? val : null,
                                    }
                                  : item,
                              ),
                            );
                          }}
                          className="min-h-[32px] px-2 py-1 text-xs rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text)]"
                        >
                          <option value="">{t('admin.content.files.qualityUnset')}</option>
                          {VIDEO_QUALITY_LABELS.filter((q) => q !== 'auto').map((q) => (
                            <option key={q} value={q}>
                              {q}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}

                    <label className="inline-flex items-center gap-1.5 text-xs text-[var(--color-text)] select-none">
                      <input
                        type="checkbox"
                        checked={isExternal ? false : file.isDownloadable}
                        disabled={isExternal}
                        onChange={(e) => onToggleFileDownloadable(idx, e.target.checked)}
                        className="w-4 h-4 accent-[var(--color-primary)]"
                      />
                      <span>{t('admin.content.files.downloadableLabel')}</span>
                    </label>

                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={idx === 0}
                      aria-label={t('admin.content.files.moveUp')}
                      onClick={() => onMoveFile(idx, -1)}
                      startIcon={<ArrowUp className="w-3.5 h-3.5" />}
                    >
                      {toPersianDigits(idx + 1)}
                    </Button>

                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={idx === files.length - 1}
                      aria-label={t('admin.content.files.moveDown')}
                      onClick={() => onMoveFile(idx, 1)}
                      startIcon={<ArrowDown className="w-3.5 h-3.5" />}
                    >
                      {t('admin.content.files.sortLabel')}
                    </Button>

                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => onRemoveFileAt(idx)}
                      startIcon={<Trash2 className="w-3.5 h-3.5" />}
                    >
                      {t('admin.content.files.remove')}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {showSubtitlesTab && onOpenSubtitlesTab && (
        <div className="pt-5 border-t border-[var(--color-border)] flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <h3 className="text-sm font-bold text-[var(--color-text)] flex items-center gap-2">
              <Captions className="w-4 h-4 text-[var(--color-primary)] shrink-0" aria-hidden="true" />
              <span>{t('admin.subtitles44.filesTabBridgeTitle')}</span>
            </h3>
            <p className="text-xs text-[var(--color-muted)] tabular-nums-strict">
              {t('admin.subtitles44.filesTabBridgeDesc', {
                count: toPersianDigits(subtitleCount),
              })}
            </p>
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={onOpenSubtitlesTab}>
            {t('admin.subtitles44.filesTabBridgeCta')}
          </Button>
        </div>
      )}

      {isVideoOrFilm && (
        <>
          <AdminAdaptiveStreamSection files={files} onChangeFiles={onChangeFiles} />
          {files.some((f) => f.kind === ContentFileKind.Subtitle) && (
            <AdminVideoSubtitlesSection files={files} onChangeFiles={onChangeFiles} />
          )}
        </>
      )}
    </section>
  );
}

export default ContentFormFilesTab;
