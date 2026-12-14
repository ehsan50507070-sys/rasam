import { AlertTriangle, ArrowLeftRight, RotateCcw, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { TrashContentEntry } from '../../../core/services/trashService';
import { useAuth } from '../../auth/AuthContext';
import { Alert, Button, Modal, Table, type TableColumn } from '../../components/ui';
import type { ResourceKey } from '../../resources/fa';
import { toPersianDigits } from '../../resources/formatters';
import { t } from '../../resources/i18n';
import { appContainer } from '../../services/appContainer';

export interface AdminTrashTabProps {
  onContentChanged?: () => void;
}

export function AdminTrashTab({ onContentChanged }: AdminTrashTabProps) {
  const { currentUser } = useAuth();
  const [entries, setEntries] = useState<TrashContentEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [mutatingId, setMutatingId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error' | 'warning';
    message: string;
  } | null>(null);
  const [purgeTarget, setPurgeTarget] = useState<TrashContentEntry | null>(null);
  const [purgeConfirmChecked, setPurgeConfirmChecked] = useState(false);

  const loadTrash = useCallback(async () => {
    setIsLoading(true);
    try {
      await appContainer.trashService.purgeExpiredTrash();
      const res = await appContainer.trashService.listTrashContentsAsync(currentUser);
      if (res.ok && res.data) {
        setEntries(res.data);
      } else if (res.messageKey) {
        setFeedback({
          variant: 'error',
          message: t(res.messageKey as ResourceKey),
        });
      }
    } finally {
      setIsLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    void loadTrash();
  }, [loadTrash]);

  const handleRestore = async (entry: TrashContentEntry) => {
    setMutatingId(entry.item.id);
    setFeedback(null);
    try {
      const res = await appContainer.trashService.restoreContent(entry.item.id, currentUser);
      if (res.ok && res.data) {
        const msg =
          res.data.removedOutgoingRedirectsCount > 0
            ? t('admin.trash45.feedback.restoredWithRedirectRemoved', {
                title: res.data.item.title,
              })
            : t('admin.trash45.feedback.restored', { title: res.data.item.title });
        setFeedback({ variant: 'success', message: msg });
        await loadTrash();
        onContentChanged?.();
      } else {
        setFeedback({
          variant: 'error',
          message: res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('admin.trash45.error.restoreFailed'),
        });
      }
    } finally {
      setMutatingId(null);
    }
  };

  const handleConfirmPermanentDelete = async () => {
    if (!purgeTarget || !purgeConfirmChecked) return;
    setMutatingId(purgeTarget.item.id);
    setFeedback(null);
    try {
      const res = await appContainer.trashService.permanentlyDeleteContent(
        purgeTarget.item.id,
        currentUser,
      );
      if (res.ok) {
        setFeedback({
          variant: 'warning',
          message: t('admin.trash45.feedback.purged', { title: purgeTarget.item.title }),
        });
        setPurgeTarget(null);
        setPurgeConfirmChecked(false);
        await loadTrash();
        onContentChanged?.();
      } else {
        setFeedback({
          variant: 'error',
          message: res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('admin.trash45.error.deleteUnsupported'),
        });
      }
    } finally {
      setMutatingId(null);
    }
  };

  const columns: TableColumn<TrashContentEntry>[] = [
    {
      key: 'title',
      header: t('admin.trash45.col.title'),
      render: (entry) => (
        <div className="space-y-1 min-w-[220px]">
          <p className="font-semibold text-[var(--color-text)] line-clamp-1">
            {entry.item.title}
          </p>
          <p dir="ltr" className="text-[11px] font-mono text-[var(--color-muted)] truncate">
            /{entry.item.slug}
          </p>
          {entry.outgoingRedirect && (
            <p className="text-xs text-[var(--color-primary)] flex items-center gap-1">
              <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {t('admin.trash45.redirectedToTarget', {
                  target:
                    entry.redirectTargetTitle || `#${entry.outgoingRedirect.targetContentId}`,
                })}
              </span>
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'reason',
      header: t('admin.trash45.col.reason'),
      render: (entry) => (
        <div className="space-y-0.5 text-xs text-[var(--color-muted)] max-w-[220px]">
          <p className="text-[var(--color-text)] break-words">
            {entry.item.deleteReason || '—'}
          </p>
          {entry.item.deletedBy && (
            <p className="text-[11px]">{entry.item.deletedBy}</p>
          )}
        </div>
      ),
    },
    {
      key: 'remaining',
      header: t('admin.trash45.col.remainingDays'),
      numeric: true,
      render: (entry) => (
        <div className="space-y-0.5 text-xs tabular-nums">
          <p className="font-semibold text-[var(--color-text)]">
            {t('admin.trash45.remainingDaysValue', {
              days: toPersianDigits(entry.remainingDays),
            })}
          </p>
          {entry.item.deletedAt && (
            <p dir="ltr" className="text-[11px] font-mono text-[var(--color-muted)]">
              {appContainer.clock.toJalali(new Date(entry.item.deletedAt))}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      header: t('admin.trash45.col.actions'),
      render: (entry) => {
        const busy = mutatingId === entry.item.id;
        return (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => void handleRestore(entry)}
              startIcon={<RotateCcw className="w-3.5 h-3.5" />}
              className="whitespace-nowrap shrink-0"
            >
              {busy ? t('admin.trash45.restoring') : t('admin.trash45.restoreAction')}
            </Button>

            <Button
              size="sm"
              variant="danger"
              disabled={busy}
              onClick={() => {
                setPurgeTarget(entry);
                setPurgeConfirmChecked(false);
              }}
              startIcon={<Trash2 className="w-3.5 h-3.5" />}
              className="whitespace-nowrap shrink-0"
            >
              {t('admin.trash45.permanentDeleteAction')}
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-4">
      <div className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1 max-w-3xl">
          <h2 className="text-base font-bold text-[var(--color-text)]">
            {t('admin.trash45.sectionTitle')}
          </h2>
          <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
            {t('admin.trash45.sectionDesc')}
          </p>
        </div>
        <span className="text-xs font-semibold text-[var(--color-muted)] tabular-nums">
          {t('admin.trash45.countLabel', { count: toPersianDigits(entries.length) })}
        </span>
      </div>

      {feedback && (
        <Alert
          variant={feedback.variant}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      )}

      {isLoading ? (
        <div className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)] p-8 text-center text-sm text-[var(--color-muted)]">
          {t('admin.trash45.loading')}
        </div>
      ) : (
        <Table
          columns={columns}
          rows={entries}
          getRowKey={(entry) => String(entry.item.id)}
          emptyText={t('admin.trash45.emptyText')}
        />
      )}

      {/* Double-confirmation permanent delete modal */}
      <Modal
        open={Boolean(purgeTarget)}
        onClose={() => {
          setPurgeTarget(null);
          setPurgeConfirmChecked(false);
        }}
        title={t('admin.trash45.purgeModalTitle')}
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => {
                setPurgeTarget(null);
                setPurgeConfirmChecked(false);
              }}
              disabled={mutatingId !== null}
            >
              {t('admin.content.common.cancel')}
            </Button>
            <Button
              variant="danger"
              disabled={!purgeConfirmChecked || mutatingId !== null}
              onClick={() => void handleConfirmPermanentDelete()}
              startIcon={<Trash2 className="w-4 h-4" />}
            >
              {t('admin.trash45.purgeModalSubmit')}
            </Button>
          </>
        }
      >
        <div className="space-y-4 text-sm text-[var(--color-text)]">
          <p className="leading-relaxed">
            {purgeTarget
              ? t('admin.trash45.purgeModalBody', { title: purgeTarget.item.title })
              : ''}
          </p>

          {purgeTarget && purgeTarget.incomingRedirectsCount > 0 && (
            <div className="rounded-[var(--radius-control)] border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] text-[var(--color-warning-text)] p-3 flex items-start gap-2 text-xs leading-relaxed">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                {t('admin.trash45.incomingRedirectsWarning', {
                  count: toPersianDigits(purgeTarget.incomingRedirectsCount),
                })}
              </span>
            </div>
          )}

          <label className="flex items-start gap-2.5 text-xs sm:text-sm cursor-pointer select-none">
            <input
              type="checkbox"
              checked={purgeConfirmChecked}
              onChange={(e) => setPurgeConfirmChecked(e.target.checked)}
              className="w-4 h-4 mt-0.5 accent-[var(--color-primary)] shrink-0"
            />
            <span className="font-semibold">
              {t('admin.trash45.purgeConfirmCheckbox')}
            </span>
          </label>
        </div>
      </Modal>
    </div>
  );
}

export default AdminTrashTab;
