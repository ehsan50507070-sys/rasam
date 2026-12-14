import { AlertTriangle, ExternalLink, RotateCcw, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import type {
  DuplicateCheckResult,
  DuplicateMatch,
  DuplicateMatchReason,
} from '../../../core/services/duplicateDetectionService';
import { useAuth } from '../../auth/AuthContext';
import { Button } from '../../components/ui';
import type { ResourceKey } from '../../resources/fa';
import { toPersianDigits } from '../../resources/formatters';
import { t } from '../../resources/i18n';
import { navigateToHash } from '../../router/HashRouter';
import { appContainer } from '../../services/appContainer';

export interface DuplicateWarningCardProps {
  duplicateCheck: DuplicateCheckResult;
  canOverride: boolean;
  overrideConfirmed: boolean;
  onOverrideConfirmedChange: (checked: boolean) => void;
  overrideNote: string;
  onOverrideNoteChange: (note: string) => void;
  onRestoredFromTrash?: (contentId: number, title: string) => void;
  compact?: boolean;
}

function getReasonLabelKey(reason: DuplicateMatchReason): ResourceKey {
  switch (reason) {
    case 'canonical_url':
      return 'admin.duplicates45.reason.canonicalUrl';
    case 'file_fingerprint':
      return 'admin.duplicates45.reason.fileFingerprint';
    case 'summary_body':
      return 'admin.duplicates45.reason.summaryBody';
    case 'title_similarity':
    default:
      return 'admin.duplicates45.reason.titleSimilarity';
  }
}

export function DuplicateWarningCard({
  duplicateCheck,
  canOverride,
  overrideConfirmed,
  onOverrideConfirmedChange,
  overrideNote,
  onOverrideNoteChange,
  onRestoredFromTrash,
  compact = false,
}: DuplicateWarningCardProps) {
  const { currentUser } = useAuth();
  const [restoringId, setRestoringId] = useState<number | null>(null);
  const [restoreFeedback, setRestoreFeedback] = useState<string | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  if (!duplicateCheck.isBlocked || duplicateCheck.matches.length === 0) {
    return null;
  }

  const handleRestoreMatch = async (match: DuplicateMatch) => {
    if (match.contentId === null) return;
    setRestoringId(match.contentId);
    setRestoreError(null);
    setRestoreFeedback(null);
    try {
      const res = await appContainer.trashService.restoreContent(match.contentId, currentUser);
      if (res.ok && res.data) {
        setRestoreFeedback(
          t('admin.duplicates45.restoredFromTrashSuccess', { title: res.data.item.title }),
        );
        onRestoredFromTrash?.(res.data.item.id, res.data.item.title);
      } else {
        setRestoreError(
          res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('admin.trash45.error.restoreFailed'),
        );
      }
    } finally {
      setRestoringId(null);
    }
  };

  return (
    <section
      role="alert"
      aria-live="polite"
      className={`rounded-[var(--radius-card)] border border-[var(--color-error-border)] bg-[var(--color-error-bg)] text-[var(--color-error-text)] ${
        compact ? 'p-4 space-y-3' : 'p-4 sm:p-5 space-y-4'
      }`}
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1 min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm sm:text-base font-bold">
              {t('admin.duplicates45.cardTitle')}
            </h3>
            <span className="text-xs font-semibold tabular-nums">
              {t('admin.duplicates45.highestScore', {
                score: toPersianDigits(duplicateCheck.highestScore),
              })}
            </span>
          </div>
          <p className="text-xs sm:text-sm leading-relaxed opacity-90">
            {canOverride
              ? t('admin.duplicates45.cardSubtitleSuperAdmin')
              : t('admin.duplicates45.cardSubtitleBlocked')}
          </p>
        </div>
      </div>

      {restoreFeedback && (
        <div className="rounded-[var(--radius-control)] border border-[var(--color-success-border)] bg-[var(--color-success-bg)] text-[var(--color-success-text)] px-3 py-2 text-xs font-medium">
          {restoreFeedback}
        </div>
      )}
      {restoreError && (
        <div className="rounded-[var(--radius-control)] border border-[var(--color-error-border)] bg-[var(--color-surface)] text-[var(--color-error-text)] px-3 py-2 text-xs font-medium">
          {restoreError}
        </div>
      )}

      <ul className="divide-y divide-[var(--color-border)] rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]">
        {duplicateCheck.matches.slice(0, 5).map((match, idx) => {
          const isRestoring = match.contentId !== null && restoringId === match.contentId;
          const reasonLabels = match.reasons
            .map((r) => t(getReasonLabelKey(r)))
            .join(' · ');

          return (
            <li
              key={`${match.contentId ?? 'batch'}-${match.batchBlockIndex ?? idx}-${idx}`}
              className="px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs sm:text-sm">
                  <span className="font-bold text-[var(--color-text)] break-words">
                    {match.title}
                  </span>
                  <span className="text-[var(--color-muted)]" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-semibold text-[var(--color-error-text)] tabular-nums">
                    {t('admin.duplicates45.scorePercent', {
                      score: toPersianDigits(match.score),
                    })}
                  </span>
                  {match.inTrash && (
                    <>
                      <span className="text-[var(--color-muted)]" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-xs font-semibold text-[var(--color-warning-text)]">
                        {t('admin.duplicates45.inTrashMarker')}
                      </span>
                    </>
                  )}
                  {match.batchBlockIndex !== undefined && (
                    <>
                      <span className="text-[var(--color-muted)]" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-xs font-semibold text-[var(--color-warning-text)] tabular-nums">
                        {t('admin.duplicates45.batchBlockMarker', {
                          index: toPersianDigits(match.batchBlockIndex + 1),
                        })}
                      </span>
                    </>
                  )}
                </div>
                <p className="text-xs text-[var(--color-muted)] break-words">
                  {reasonLabels}
                  {match.matchedValue ? (
                    <span dir="ltr" className="mx-1.5 font-mono text-[11px] opacity-80">
                      ({match.matchedValue})
                    </span>
                  ) : null}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {match.inTrash && match.contentId !== null && (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={isRestoring}
                    onClick={() => void handleRestoreMatch(match)}
                    startIcon={<RotateCcw className="w-3.5 h-3.5" />}
                    className="whitespace-nowrap shrink-0"
                  >
                    {isRestoring
                      ? t('admin.trash45.restoring')
                      : t('admin.duplicates45.restoreFromTrashAction')}
                  </Button>
                )}

                {!match.inTrash && match.contentId !== null && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => navigateToHash(`/admin/content/edit/${match.contentId}`)}
                    startIcon={<ExternalLink className="w-3.5 h-3.5" />}
                    className="whitespace-nowrap shrink-0"
                  >
                    {t('admin.duplicates45.openExistingAction')}
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {canOverride ? (
        <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] p-3.5 space-y-2.5">
          <label className="flex items-start gap-2.5 text-xs sm:text-sm cursor-pointer select-none">
            <input
              type="checkbox"
              checked={overrideConfirmed}
              onChange={(e) => onOverrideConfirmedChange(e.target.checked)}
              className="w-4 h-4 mt-0.5 accent-[var(--color-primary)] shrink-0"
            />
            <span className="font-semibold flex items-center gap-1.5">
              <ShieldCheck
                className="w-4 h-4 text-[var(--color-primary)] shrink-0"
                aria-hidden="true"
              />
              <span>{t('admin.duplicates45.overrideCheckboxLabel')}</span>
            </span>
          </label>

          {overrideConfirmed && (
            <div className="space-y-1">
              <label
                htmlFor="duplicate-override-note-input"
                className="block text-xs text-[var(--color-muted)]"
              >
                {t('admin.duplicates45.overrideNoteLabel')}
              </label>
              <input
                id="duplicate-override-note-input"
                type="text"
                maxLength={240}
                value={overrideNote}
                onChange={(e) => onOverrideNoteChange(e.target.value)}
                placeholder={t('admin.duplicates45.overrideNotePlaceholder')}
                className="w-full rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-1.5 text-xs sm:text-sm text-[var(--color-text)]"
              />
            </div>
          )}
        </div>
      ) : (
        <p className="text-xs font-semibold">
          {t('admin.duplicates45.onlySuperAdminOverrideNote')}
        </p>
      )}
    </section>
  );
}
