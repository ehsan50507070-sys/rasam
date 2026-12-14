import { ArrowLeft, Download, ExternalLink, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { ContentRedirectRow } from '../../../core/services/redirectService';
import { useAuth } from '../../auth/AuthContext';
import { Alert, Button, Table, type TableColumn } from '../../components/ui';
import type { ResourceKey } from '../../resources/fa';
import { toPersianDigits } from '../../resources/formatters';
import { t } from '../../resources/i18n';
import { navigateToHash } from '../../router/HashRouter';
import { appContainer } from '../../services/appContainer';

function triggerFileDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function AdminRedirectsTab() {
  const { currentUser } = useAuth();
  const [rows, setRows] = useState<ContentRedirectRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error' | 'warning';
    message: string;
  } | null>(null);

  const loadRedirects = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await appContainer.redirectService.listRedirectsAsync(currentUser);
      if (res.ok && res.data) {
        setRows(res.data);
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
    void loadRedirects();
  }, [loadRedirects]);

  const handleDeleteRedirect = async (row: ContentRedirectRow) => {
    setDeletingId(row.id);
    setFeedback(null);
    try {
      const res = await appContainer.redirectService.deleteRedirectAsync(currentUser, row.id);
      if (res.ok) {
        setFeedback({
          variant: 'success',
          message: t('admin.redirects45.feedback.deleted'),
        });
        await loadRedirects();
      } else if (res.messageKey) {
        setFeedback({
          variant: 'error',
          message: t(res.messageKey as ResourceKey),
        });
      }
    } finally {
      setDeletingId(null);
    }
  };

  const handleExportJson = () => {
    const json = appContainer.redirectService.exportRedirectsAsJson(rows);
    const stamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(json, `rassam-redirects-301-${stamp}.json`, 'application/json;charset=utf-8');
  };

  const handleExportCsv = () => {
    const csv = appContainer.redirectService.exportRedirectsAsCsv(rows);
    const stamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(csv, `rassam-redirects-301-${stamp}.csv`, 'text/csv;charset=utf-8');
  };

  const columns: TableColumn<ContentRedirectRow>[] = [
    {
      key: 'source',
      header: t('admin.redirects45.col.source'),
      render: (row) => (
        <div className="space-y-0.5 min-w-[180px]">
          <p className="font-semibold text-[var(--color-text)] text-xs sm:text-sm line-clamp-1">
            {row.sourceTitle || `#${row.sourceContentId}`}
          </p>
          <p dir="ltr" className="text-[11px] font-mono text-[var(--color-muted)] truncate">
            {row.sourceSlug ? `/${row.sourceSlug}` : `#${row.sourceContentId}`}
          </p>
        </div>
      ),
    },
    {
      key: 'target',
      header: t('admin.redirects45.col.target'),
      render: (row) => (
        <div className="space-y-0.5 min-w-[200px]">
          <div className="flex items-center gap-1.5 text-xs sm:text-sm">
            <ArrowLeft className="w-3.5 h-3.5 text-[var(--color-primary)] shrink-0" aria-hidden="true" />
            <span className="font-semibold text-[var(--color-text)] line-clamp-1">
              {row.targetTitle || `#${row.targetContentId}`}
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px]">
            {row.targetSlug && (
              <span dir="ltr" className="font-mono text-[var(--color-muted)] truncate">
                /{row.targetSlug}
              </span>
            )}
            {!row.targetIsActive && (
              <span className="text-[var(--color-error-text)] font-semibold">
                {t('admin.redirects45.targetInactiveWarning')}
              </span>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'reason',
      header: t('admin.redirects45.col.reason'),
      render: (row) => (
        <span className="text-xs text-[var(--color-muted)] break-words">
          {row.reason || '—'}
        </span>
      ),
    },
    {
      key: 'hits',
      header: t('admin.redirects45.col.hits'),
      numeric: true,
      render: (row) => (
        <div className="space-y-0.5 text-xs tabular-nums">
          <p className="font-semibold text-[var(--color-text)]">
            {toPersianDigits(row.hitCount ?? 0)}
          </p>
          {row.lastHitAt && (
            <p dir="ltr" className="text-[11px] font-mono text-[var(--color-muted)]">
              {appContainer.clock.toJalali(new Date(row.lastHitAt))}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      header: t('admin.redirects45.col.actions'),
      render: (row) => (
        <div className="flex items-center gap-2">
          {row.targetIsActive && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => navigateToHash(`/admin/content/edit/${row.targetContentId}`)}
              startIcon={<ExternalLink className="w-3.5 h-3.5" />}
              className="whitespace-nowrap shrink-0"
            >
              {t('admin.redirects45.openTargetAction')}
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            disabled={deletingId === row.id}
            onClick={() => void handleDeleteRedirect(row)}
            startIcon={<Trash2 className="w-3.5 h-3.5" />}
            className="whitespace-nowrap shrink-0"
          >
            {t('admin.redirects45.deleteAction')}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <h2 className="text-base font-bold text-[var(--color-text)]">
            {t('admin.redirects45.sectionTitle')}
          </h2>
          <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
            {t('admin.redirects45.sectionDesc')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={rows.length === 0}
            onClick={handleExportJson}
            startIcon={<Download className="w-3.5 h-3.5" />}
            className="whitespace-nowrap shrink-0"
          >
            {t('admin.redirects45.exportJsonAction')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={rows.length === 0}
            onClick={handleExportCsv}
            startIcon={<Download className="w-3.5 h-3.5" />}
            className="whitespace-nowrap shrink-0"
          >
            {t('admin.redirects45.exportCsvAction')}
          </Button>
        </div>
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
          {t('admin.redirects45.loading')}
        </div>
      ) : (
        <Table
          columns={columns}
          rows={rows}
          getRowKey={(row) => row.id}
          emptyText={t('admin.redirects45.emptyText')}
        />
      )}
    </div>
  );
}

export default AdminRedirectsTab;
