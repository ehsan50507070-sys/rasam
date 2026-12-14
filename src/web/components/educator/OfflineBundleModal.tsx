import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Download,
  FileCode2,
  FileJson,
  Film,
  Subtitles,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  triggerZipDownloadWithCleanup,
  type OfflineBundleInspection,
} from '../../../core/services/offlineBundleService';
import { formatFileSizeParts, toPersianDigits } from '../../resources/formatters';
import { t } from '../../resources/i18n';
import { appContainer } from '../../services/appContainer';
import { Button } from '../ui';

export interface OfflineBundleModalProps {
  isOpen: boolean;
  contentId: number;
  contentTitle: string;
  onClose: () => void;
}

export function OfflineBundleModal({
  isOpen,
  contentId,
  contentTitle,
  onClose,
}: OfflineBundleModalProps) {
  const [inspection, setInspection] = useState<OfflineBundleInspection | null>(null);
  const [isInspecting, setIsInspecting] = useState<boolean>(false);
  const [isBuilding, setIsBuilding] = useState<boolean>(false);
  const [progressPercent, setProgressPercent] = useState<number>(0);
  const [progressStage, setProgressStage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    let active = true;
    setIsInspecting(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    setProgressPercent(0);
    setProgressStage('');

    void (async () => {
      try {
        const result = await appContainer.offlineBundleService.inspectBundleAsync(contentId);
        if (!active) return;
        setInspection(result);
        if (!result.ok) {
          setErrorMessage(
            t((result.messageKey ?? 'educator47.bundle.error.generic') as Parameters<typeof t>[0]),
          );
        }
      } catch {
        if (active) {
          setErrorMessage(t('educator47.bundle.error.generic'));
        }
      } finally {
        if (active) {
          setIsInspecting(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [isOpen, contentId]);

  if (!isOpen) {
    return null;
  }

  const sizeParts = inspection ? formatFileSizeParts(inspection.estimatedBytes ?? null) : null;

  const handleBuildAndDownload = async () => {
    if (isBuilding) return;
    setIsBuilding(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    setProgressPercent(10);
    setProgressStage('educator47.bundle.progress.collecting');

    try {
      const result = await appContainer.offlineBundleService.buildOfflineBundleAsync(contentId, {
        onProgress: (percent, stageKey) => {
          setProgressPercent(percent);
          setProgressStage(stageKey);
        },
      });

      if (!result.ok || !result.zipBytes || !result.zipFileName) {
        setErrorMessage(
          t((result.messageKey ?? 'educator47.bundle.error.generic') as Parameters<typeof t>[0]),
        );
        return;
      }

      triggerZipDownloadWithCleanup(result.zipBytes, result.zipFileName);
      setProgressPercent(100);
      setSuccessMessage(
        t('educator47.bundle.downloadSuccess', { fileName: result.zipFileName }),
      );
    } catch {
      setErrorMessage(t('educator47.bundle.error.generic'));
    } finally {
      setIsBuilding(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="offline-bundle-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isBuilding) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-lg rounded-[var(--radius-card)] bg-[var(--color-surface)] border border-[var(--color-border)] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[var(--color-border)] bg-[var(--color-surface-alt)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-[var(--radius-control)] bg-[var(--color-primary-button)]/10 text-[var(--color-primary)] flex items-center justify-center shrink-0">
              <Archive className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="offline-bundle-modal-title"
                className="text-base font-bold text-[var(--color-text)] truncate"
              >
                {t('educator47.bundle.modalTitle')}
              </h2>
              <p className="text-xs text-[var(--color-muted)] truncate">{contentTitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isBuilding}
            aria-label={t('common.close')}
            className="p-1.5 rounded-[var(--radius-control)] text-[var(--color-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface)] transition-colors disabled:opacity-50"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
            {t('educator47.bundle.modalSubtitle')}
          </p>

          {isInspecting ? (
            <div className="py-6 text-center text-sm text-[var(--color-muted)]">
              {t('educator47.bundle.inspecting')}
            </div>
          ) : inspection && inspection.ok ? (
            <div className="space-y-3">
              {/* Included Files Preview */}
              <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[var(--color-text)]">
                    {t('educator47.bundle.includedItemsTitle')}
                  </span>
                  {sizeParts && (
                    <span className="text-[var(--color-muted)] tabular-nums-strict">
                      {t('educator47.bundle.estimatedSize', {
                        size: t(`contentDetail.sizeUnit.${sizeParts.unit}`, {
                          value: sizeParts.value,
                        }),
                      })}
                    </span>
                  )}
                </div>

                <ul className="space-y-1.5 text-xs text-[var(--color-text)]">
                  <li className="flex items-center gap-2">
                    <Film className="w-3.5 h-3.5 text-[var(--color-primary)] shrink-0" aria-hidden="true" />
                    <span>
                      {inspection.mediaIncluded
                        ? t('educator47.bundle.itemMediaLocal', {
                            fileName: inspection.mediaFileName ?? '',
                          })
                        : t('educator47.bundle.itemMediaExternalNotice')}
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Subtitles className="w-3.5 h-3.5 text-[var(--color-primary)] shrink-0" aria-hidden="true" />
                    <span>
                      {(inspection.subtitleCount ?? 0) > 0
                        ? t('educator47.bundle.itemSubtitlesCount', {
                            count: toPersianDigits(inspection.subtitleCount ?? 0),
                          })
                        : t('educator47.bundle.itemSubtitlesNone')}
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <FileCode2 className="w-3.5 h-3.5 text-[var(--color-primary)] shrink-0" aria-hidden="true" />
                    <span>{t('educator47.bundle.itemSpecCard')}</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <FileJson className="w-3.5 h-3.5 text-[var(--color-primary)] shrink-0" aria-hidden="true" />
                    <span>{t('educator47.bundle.itemMetadataJson')}</span>
                  </li>
                </ul>
              </div>

              {/* External / Stream Notice */}
              {!inspection.mediaIncluded && (
                <div
                  role="note"
                  className="flex items-start gap-2.5 p-3 rounded-[var(--radius-control)] bg-amber-500/10 border border-amber-500/30 text-xs text-[var(--color-text)]"
                >
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="leading-relaxed">
                    {t('educator47.bundle.externalFallbackWarning')}
                  </p>
                </div>
              )}

              {/* Zip filename preview */}
              <div className="flex items-center justify-between gap-2 text-xs text-[var(--color-muted)]">
                <span>{t('educator47.bundle.outputFileNameLabel')}:</span>
                <span dir="ltr" className="font-mono text-[var(--color-text)] truncate max-w-[260px]">
                  {inspection.zipFileName}
                </span>
              </div>
            </div>
          ) : null}

          {/* Progress Bar */}
          {isBuilding && (
            <div className="space-y-1.5" role="status" aria-live="polite">
              <div className="flex items-center justify-between text-xs text-[var(--color-muted)] tabular-nums-strict">
                <span>
                  {t(
                    (progressStage || 'educator47.bundle.progress.collecting') as Parameters<
                      typeof t
                    >[0],
                  )}
                </span>
                <span>{toPersianDigits(progressPercent)}٪</span>
              </div>
              <div className="h-2 w-full rounded-full bg-[var(--color-surface-alt)] overflow-hidden border border-[var(--color-border)]">
                <div
                  className="h-full bg-[var(--color-primary-button)] transition-all duration-200"
                  style={{ width: `${Math.min(100, Math.max(5, progressPercent))}%` }}
                />
              </div>
            </div>
          )}

          {errorMessage && (
            <p
              role="alert"
              className="text-xs font-medium text-[var(--color-error-text)] bg-red-500/10 border border-red-500/25 rounded-[var(--radius-control)] px-3 py-2"
            >
              {errorMessage}
            </p>
          )}

          {successMessage && (
            <p
              role="status"
              className="flex items-center gap-2 text-xs font-medium text-[var(--color-success-text)] bg-emerald-500/10 border border-emerald-500/25 rounded-[var(--radius-control)] px-3 py-2"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{successMessage}</span>
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[var(--color-border)] bg-[var(--color-surface-alt)] flex flex-wrap items-center justify-end gap-2.5">
          <Button variant="outline" size="sm" onClick={onClose} disabled={isBuilding}>
            {t('common.close')}
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={isInspecting || isBuilding || !inspection?.ok}
            onClick={() => void handleBuildAndDownload()}
            startIcon={<Download className="w-4 h-4" />}
          >
            {isBuilding
              ? t('educator47.bundle.buildingCta')
              : t('educator47.bundle.confirmDownloadCta')}
          </Button>
        </div>
      </div>
    </div>
  );
}
