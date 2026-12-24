import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  ExternalLink,
  FileJson,
  Info,
  Link2,
  Play,
  RefreshCw,
  Search,
  ShieldAlert,
  Square,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  LinkCheckEntry,
  LinkHealthStatus,
  LinkOrigin,
  LinkScanSummary,
} from '../../../core/domain/linkHealth';
import type {
  LinkHealthCsvLabels,
  LinkScanProgress,
} from '../../../core/services/linkHealthService';
import { useAuth } from '../../auth/AuthContext';
import { Alert, Button, Tag } from '../../components/ui';
import { useLocale } from '../../context/LocaleContext';
import type { ResourceKey } from '../../resources/fa';
import { formatDate, formatDateTime, formatNumber } from '../../resources/formatters';
import { t } from '../../resources/i18n';
import { navigateToHash } from '../../router/HashRouter';
import { appContainer } from '../../services/appContainer';
import { AdminLayout } from '../AdminLayout';

export interface AdminLinkHealthPageProps {
  currentRoute: string;
}

const EMPTY_SUMMARY: LinkScanSummary = {
  totalChecked: 0,
  okCount: 0,
  brokenCount: 0,
  timeoutCount: 0,
  corsOpaqueCount: 0,
  invalidCount: 0,
  lastScannedAt: null,
  isStale: true,
};

function getStatusLabelKey(status: LinkHealthStatus): ResourceKey {
  switch (status) {
    case 'ok':
      return 'admin.linkHealth.status.ok';
    case 'broken':
      return 'admin.linkHealth.status.broken';
    case 'timeout':
      return 'admin.linkHealth.status.timeout';
    case 'cors_opaque':
      return 'admin.linkHealth.status.corsOpaque';
    case 'invalid':
    default:
      return 'admin.linkHealth.status.invalid';
  }
}

function getOriginLabelKey(origin: LinkOrigin): ResourceKey {
  switch (origin) {
    case 'source':
      return 'admin.linkHealth.origin.source';
    case 'external_file':
      return 'admin.linkHealth.origin.externalFile';
    case 'body_anchor':
    default:
      return 'admin.linkHealth.origin.bodyAnchor';
  }
}

function getStatusBadgeClasses(status: LinkHealthStatus): string {
  switch (status) {
    case 'ok':
      return 'bg-[var(--color-success-bg)] text-[var(--color-success-text)] border-[var(--color-success-border)]';
    case 'broken':
      return 'bg-[var(--color-error-bg)] text-[var(--color-error-text)] border-[var(--color-error-border)]';
    case 'timeout':
      return 'bg-[var(--color-warning-bg)] text-[var(--color-warning-text)] border-[var(--color-warning-border)]';
    case 'invalid':
      return 'bg-[var(--color-warning-bg)] text-[var(--color-warning-text)] border-[var(--color-warning-border)]';
    case 'cors_opaque':
    default:
      return 'bg-[var(--color-surface-alt)] text-[var(--color-muted)] border-[var(--color-border-strong)]';
  }
}

function isSafeHttpUrl(url: string): boolean {
  const lower = url.trim().toLowerCase();
  return lower.startsWith('https://') || lower.startsWith('http://');
}

function triggerFileDownload(content: string, mimeType: string, fileName: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function AdminLinkHealthPage({ currentRoute }: AdminLinkHealthPageProps) {
  const { currentUser } = useAuth();
  const { language } = useLocale();

  const [publishedOnly, setPublishedOnly] = useState<boolean>(true);
  const [entries, setEntries] = useState<LinkCheckEntry[]>([]);
  const [summary, setSummary] = useState<LinkScanSummary>(EMPTY_SUMMARY);
  const [isLoadingInitial, setIsLoadingInitial] = useState<boolean>(true);

  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [progress, setProgress] = useState<LinkScanProgress | null>(null);
  const [recheckingId, setRecheckingId] = useState<number | null>(null);

  const [statusFilter, setStatusFilter] = useState<'all' | LinkHealthStatus>('all');
  const [originFilter, setOriginFilter] = useState<'all' | LinkOrigin>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [feedback, setFeedback] = useState<{
    variant: 'info' | 'success' | 'warning' | 'error';
    message: string;
  } | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);

  const loadLatestReport = useCallback(async () => {
    setIsLoadingInitial(true);
    try {
      const res = await appContainer.linkHealthService.getLatestReportAsync(currentUser);
      if (res.ok && res.data) {
        setEntries(res.data.entries);
        setSummary(res.data.summary);
      } else if (res.messageKey) {
        setFeedback({
          variant: 'error',
          message: t(res.messageKey as ResourceKey),
        });
      }
    } finally {
      setIsLoadingInitial(false);
    }
  }, [currentUser]);

  useEffect(() => {
    void loadLatestReport();
  }, [loadLatestReport]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const handleStartScan = async () => {
    if (isScanning) return;
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsScanning(true);
    setFeedback(null);
    setProgress({ scanned: 0, total: 0, brokenCount: 0, currentUrl: '' });

    try {
      const res = await appContainer.linkHealthService.runFullLinkScanAsync(currentUser, {
        publishedOnly,
        signal: controller.signal,
        onProgress: (nextProgress) => {
          setProgress({ ...nextProgress });
        },
      });

      if (!res.ok || !res.data) {
        setFeedback({
          variant: 'error',
          message: t((res.messageKey as ResourceKey) ?? 'admin.linkHealth.error.scanFailed'),
        });
        return;
      }

      if (res.data.cancelled) {
        setFeedback({
          variant: 'warning',
          message: t('admin.linkHealth.feedback.scanCancelled', {
            scanned: formatNumber(res.data.entries.length, language),
          }),
        });
        await loadLatestReport();
        return;
      }

      setEntries(res.data.entries);
      setSummary(res.data.summary);
      setFeedback({
        variant: res.data.summary.brokenCount > 0 ? 'warning' : 'success',
        message: t('admin.linkHealth.feedback.scanCompleted', {
          total: formatNumber(res.data.summary.totalChecked, language),
          broken: formatNumber(res.data.summary.brokenCount, language),
        }),
      });
    } finally {
      abortControllerRef.current = null;
      setIsScanning(false);
      setProgress(null);
    }
  };

  const handleStopScan = () => {
    abortControllerRef.current?.abort();
  };

  const handleRecheckSingle = async (reportId: number) => {
    if (isScanning || recheckingId !== null || reportId <= 0) return;
    setRecheckingId(reportId);
    setFeedback(null);
    try {
      const res = await appContainer.linkHealthService.recheckSingleLinkAsync(
        currentUser,
        reportId,
      );
      if (!res.ok || !res.data) {
        setFeedback({
          variant: 'error',
          message: t((res.messageKey as ResourceKey) ?? 'admin.linkHealth.error.recheckFailed'),
        });
        return;
      }

      const updatedEntry = res.data.entry;
      setEntries((prev) =>
        prev.map((row) => (row.id === updatedEntry.id ? updatedEntry : row)),
      );
      setSummary(res.data.summary);
      setFeedback({
        variant: updatedEntry.status === 'ok' ? 'success' : 'info',
        message: t('admin.linkHealth.feedback.rechecked', {
          status: t(getStatusLabelKey(updatedEntry.status)),
        }),
      });
    } finally {
      setRecheckingId(null);
    }
  };

  const filteredEntries = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return entries.filter((entry) => {
      if (statusFilter !== 'all' && entry.status !== statusFilter) {
        return false;
      }
      if (originFilter !== 'all' && entry.origin !== originFilter) {
        return false;
      }
      if (query) {
        const haystack =
          `${entry.contentTitle} ${entry.label} ${entry.url} ${entry.errorMessage ?? ''}`.toLowerCase();
        if (!haystack.includes(query)) {
          return false;
        }
      }
      return true;
    });
  }, [entries, statusFilter, originFilter, searchQuery]);

  const handleExportCsv = () => {
    const labels: LinkHealthCsvLabels = {
      colStatus: t('admin.linkHealth.table.colStatus'),
      colHttpStatus: t('admin.linkHealth.csv.colHttpStatus'),
      colLatencyMs: t('admin.linkHealth.csv.colLatencyMs'),
      colContentTitle: t('admin.linkHealth.table.colContent'),
      colOrigin: t('admin.linkHealth.table.colOrigin'),
      colLabel: t('admin.linkHealth.csv.colLabel'),
      colUrl: t('admin.linkHealth.table.colUrl'),
      colError: t('admin.linkHealth.csv.colError'),
      colCheckedAt: t('admin.linkHealth.csv.colCheckedAt'),
      statusLabels: {
        ok: t('admin.linkHealth.status.ok'),
        broken: t('admin.linkHealth.status.broken'),
        timeout: t('admin.linkHealth.status.timeout'),
        cors_opaque: t('admin.linkHealth.status.corsOpaque'),
        invalid: t('admin.linkHealth.status.invalid'),
      },
      originLabels: {
        source: t('admin.linkHealth.origin.source'),
        external_file: t('admin.linkHealth.origin.externalFile'),
        body_anchor: t('admin.linkHealth.origin.bodyAnchor'),
      },
    };

    const csv = appContainer.linkHealthService.buildReportCsv(filteredEntries, labels);
    const stamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(csv, 'text/csv;charset=utf-8', `link-health-report-${stamp}.csv`);
  };

  const handleExportJson = () => {
    const json = appContainer.linkHealthService.buildReportJson(filteredEntries, summary);
    const stamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(
      json,
      'application/json;charset=utf-8',
      `link-health-report-${stamp}.json`,
    );
  };

  const progressPercent =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.scanned / progress.total) * 100))
      : 0;

  const statusFilterTabs: ReadonlyArray<{
    key: 'all' | LinkHealthStatus;
    labelKey: ResourceKey;
    count: number;
  }> = [
    { key: 'all', labelKey: 'admin.linkHealth.filter.all', count: summary.totalChecked },
    { key: 'broken', labelKey: 'admin.linkHealth.status.broken', count: summary.brokenCount },
    { key: 'timeout', labelKey: 'admin.linkHealth.status.timeout', count: summary.timeoutCount },
    { key: 'invalid', labelKey: 'admin.linkHealth.status.invalid', count: summary.invalidCount },
    {
      key: 'cors_opaque',
      labelKey: 'admin.linkHealth.status.corsOpaque',
      count: summary.corsOpaqueCount,
    },
    { key: 'ok', labelKey: 'admin.linkHealth.status.ok', count: summary.okCount },
  ];

  return (
    <AdminLayout currentRoute={currentRoute}>
      <div className="space-y-6">
        {/* Header & Primary Controls */}
        <header className="pb-5 border-b border-[var(--color-border)] flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <h1 className="text-xl sm:text-2xl font-bold text-[var(--color-text)] flex items-center gap-2">
              <Link2 className="w-6 h-6 text-[var(--color-primary)] shrink-0" aria-hidden="true" />
              <span>{t('admin.linkHealth.title')}</span>
            </h1>
            <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
              {t('admin.linkHealth.subtitle')}
            </p>
            <p className="text-xs text-[var(--color-muted)] flex items-center gap-1.5 tabular-nums-strict">
              <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {summary.lastScannedAt
                  ? t('admin.linkHealth.lastScanLabel', {
                      date: formatDateTime(summary.lastScannedAt, language),
                    })
                  : t('admin.linkHealth.neverScanned')}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Scope Toggle */}
            <div
              role="group"
              aria-label={t('admin.linkHealth.scope.ariaLabel')}
              className="inline-flex items-center rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] p-1 text-xs"
            >
              <button
                type="button"
                disabled={isScanning}
                onClick={() => setPublishedOnly(true)}
                className={`px-2.5 py-1.5 rounded-[var(--radius-control)] font-semibold transition-colors disabled:opacity-50 ${
                  publishedOnly
                    ? 'bg-[var(--color-surface)] text-[var(--color-primary)] shadow-xs'
                    : 'text-[var(--color-muted)] hover:text-[var(--color-text)]'
                }`}
              >
                {t('admin.linkHealth.scope.publishedOnly')}
              </button>
              <button
                type="button"
                disabled={isScanning}
                onClick={() => setPublishedOnly(false)}
                className={`px-2.5 py-1.5 rounded-[var(--radius-control)] font-semibold transition-colors disabled:opacity-50 ${
                  !publishedOnly
                    ? 'bg-[var(--color-surface)] text-[var(--color-primary)] shadow-xs'
                    : 'text-[var(--color-muted)] hover:text-[var(--color-text)]'
                }`}
              >
                {t('admin.linkHealth.scope.allContents')}
              </button>
            </div>

            {!isScanning ? (
              <Button
                variant="primary"
                onClick={() => void handleStartScan()}
                startIcon={<Play className="w-4 h-4" />}
              >
                {t('admin.linkHealth.action.startScan')}
              </Button>
            ) : (
              <Button
                variant="danger"
                onClick={handleStopScan}
                startIcon={<Square className="w-4 h-4" />}
              >
                {t('admin.linkHealth.action.stopScan')}
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              disabled={isScanning || filteredEntries.length === 0}
              onClick={handleExportCsv}
              startIcon={<Download className="w-3.5 h-3.5" />}
            >
              {t('admin.linkHealth.action.exportCsv')}
            </Button>

            <Button
              variant="outline"
              size="sm"
              disabled={isScanning || filteredEntries.length === 0}
              onClick={handleExportJson}
              startIcon={<FileJson className="w-3.5 h-3.5" />}
            >
              {t('admin.linkHealth.action.exportJson')}
            </Button>
          </div>
        </header>

        {/* Live Scan Progress Bar */}
        {isScanning && progress && (
          <section
            aria-live="polite"
            className="rounded-[var(--radius-card)] border border-[var(--color-primary)]/40 bg-[var(--color-surface)] p-4 sm:p-5 space-y-3 shadow-[var(--shadow-card)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
              <div className="flex items-center gap-2 font-semibold text-[var(--color-text)] tabular-nums-strict">
                <RefreshCw className="w-4 h-4 text-[var(--color-primary)] animate-spin" aria-hidden="true" />
                <span>
                  {progress.total > 0
                    ? t('admin.linkHealth.progress.counter', {
                        scanned: formatNumber(progress.scanned, language),
                        total: formatNumber(progress.total, language),
                      })
                    : t('admin.linkHealth.progress.preparing')}
                </span>
              </div>
              <span className="text-xs font-bold text-[var(--color-error-text)] tabular-nums-strict">
                {t('admin.linkHealth.progress.brokenSoFar', {
                  count: formatNumber(progress.brokenCount, language),
                })}
              </span>
            </div>

            <div className="w-full h-2.5 rounded-full bg-[var(--color-surface-alt)] overflow-hidden border border-[var(--color-border)]">
              <div
                className="h-full bg-[var(--color-primary)] transition-all duration-200"
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            {progress.currentUrl && (
              <p
                dir="ltr"
                className="text-[11px] font-mono text-[var(--color-muted)] truncate"
              >
                {progress.currentUrl}
              </p>
            )}
          </section>
        )}

        {/* Feedback Alert */}
        {feedback && (
          <Alert
            variant={feedback.variant}
            message={feedback.message}
            onDismiss={() => setFeedback(null)}
          />
        )}

        {/* Stale Scan Local Reminder Banner */}
        {!isLoadingInitial && !isScanning && summary.isStale && (
          <Alert
            variant="warning"
            message={
              summary.lastScannedAt
                ? t('admin.linkHealth.staleNoticeDated', {
                    date: formatDate(summary.lastScannedAt, language),
                  })
                : t('admin.linkHealth.staleNoticeNever')
            }
          />
        )}

        {/* Summary KPI Cards */}
        <section className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
          <div className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-1">
            <p className="text-xs text-[var(--color-muted)]">{t('admin.linkHealth.kpi.total')}</p>
            <p className="text-2xl font-extrabold text-[var(--color-text)] tabular-nums-strict">
              {formatNumber(summary.totalChecked, language)}
            </p>
          </div>

          <div className="rounded-[var(--radius-card)] border border-[var(--color-success-border)] bg-[var(--color-success-bg)] p-4 space-y-1">
            <p className="text-xs text-[var(--color-success-text)] flex items-center gap-1 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t('admin.linkHealth.kpi.ok')}</span>
            </p>
            <p className="text-2xl font-extrabold text-[var(--color-success-text)] tabular-nums-strict">
              {formatNumber(summary.okCount, language)}
            </p>
          </div>

          <div
            className={`rounded-[var(--radius-card)] border p-4 space-y-1 ${
              summary.brokenCount > 0
                ? 'border-[var(--color-error-border)] bg-[var(--color-error-bg)]'
                : 'border-[var(--color-border)] bg-[var(--color-surface)]'
            }`}
          >
            <p className="text-xs text-[var(--color-error-text)] flex items-center gap-1 font-semibold">
              <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t('admin.linkHealth.kpi.broken')}</span>
            </p>
            <p className="text-2xl font-extrabold text-[var(--color-error-text)] tabular-nums-strict">
              {formatNumber(summary.brokenCount, language)}
            </p>
          </div>

          <div className="rounded-[var(--radius-card)] border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] p-4 space-y-1">
            <p className="text-xs text-[var(--color-warning-text)] flex items-center gap-1 font-medium">
              <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t('admin.linkHealth.kpi.timeout')}</span>
            </p>
            <p className="text-2xl font-extrabold text-[var(--color-warning-text)] tabular-nums-strict">
              {formatNumber(summary.timeoutCount, language)}
            </p>
          </div>

          <div className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] p-4 space-y-1">
            <p className="text-xs text-[var(--color-muted)] flex items-center gap-1">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t('admin.linkHealth.kpi.corsOpaque')}</span>
            </p>
            <p className="text-2xl font-extrabold text-[var(--color-text)] tabular-nums-strict">
              {formatNumber(summary.corsOpaqueCount, language)}
            </p>
          </div>

          <div className="rounded-[var(--radius-card)] border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] p-4 space-y-1">
            <p className="text-xs text-[var(--color-warning-text)] flex items-center gap-1 font-medium">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t('admin.linkHealth.kpi.invalid')}</span>
            </p>
            <p className="text-2xl font-extrabold text-[var(--color-warning-text)] tabular-nums-strict">
              {formatNumber(summary.invalidCount, language)}
            </p>
          </div>
        </section>

        {/* CORS Opaque Informational Notice */}
        <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] px-4 py-3 flex items-start gap-2.5 text-xs text-[var(--color-muted)] leading-relaxed">
          <Info className="w-4 h-4 text-[var(--color-primary)] shrink-0 mt-0.5" aria-hidden="true" />
          <p>{t('admin.linkHealth.corsNotice')}</p>
        </div>

        {/* Filter Bar */}
        <section className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-4 shadow-[var(--shadow-card)]">
          <div className="flex flex-wrap items-center gap-1.5">
            {statusFilterTabs.map((tab) => {
              const active = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-semibold border transition-colors tabular-nums-strict ${
                    active
                      ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                      : 'bg-[var(--color-surface-alt)] text-[var(--color-text)] border-[var(--color-border)] hover:border-[var(--color-border-strong)]'
                  }`}
                >
                  <span>{t(tab.labelKey)}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] ${
                      active
                        ? 'bg-[var(--color-on-primary)]/15 text-[var(--color-on-primary)]'
                        : 'bg-[var(--color-surface)] text-[var(--color-muted)]'
                    }`}
                  >
                    {formatNumber(tab.count, language)}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2 relative">
              <Search
                className="w-4 h-4 text-[var(--color-muted)] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('admin.linkHealth.filter.searchPlaceholder')}
                aria-label={t('admin.linkHealth.filter.searchPlaceholder')}
                className="w-full rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] ps-9 pe-3 py-2 text-xs sm:text-sm text-[var(--color-text)]"
              />
            </div>

            <select
              value={originFilter}
              onChange={(e) => setOriginFilter(e.target.value as 'all' | LinkOrigin)}
              aria-label={t('admin.linkHealth.filter.originLabel')}
              className="w-full rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2 text-xs sm:text-sm text-[var(--color-text)]"
            >
              <option value="all">{t('admin.linkHealth.filter.originAll')}</option>
              <option value="source">{t('admin.linkHealth.origin.source')}</option>
              <option value="external_file">{t('admin.linkHealth.origin.externalFile')}</option>
              <option value="body_anchor">{t('admin.linkHealth.origin.bodyAnchor')}</option>
            </select>
          </div>
        </section>

        {/* Results Area */}
        {isLoadingInitial ? (
          <div className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)] p-10 text-center text-sm text-[var(--color-muted)]">
            {t('admin.linkHealth.loading')}
          </div>
        ) : entries.length === 0 ? (
          <div className="rounded-[var(--radius-card)] border border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface)] p-10 text-center space-y-2">
            <Link2 className="w-8 h-8 mx-auto text-[var(--color-muted)] opacity-70" aria-hidden="true" />
            <p className="text-sm font-bold text-[var(--color-text)]">
              {t('admin.linkHealth.emptyTitle')}
            </p>
            <p className="text-xs text-[var(--color-muted)] max-w-md mx-auto leading-relaxed">
              {t('admin.linkHealth.emptyBody')}
            </p>
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)] p-8 text-center text-xs sm:text-sm text-[var(--color-muted)]">
            {t('admin.linkHealth.noFilterMatches')}
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)] overflow-x-auto shadow-[var(--shadow-card)]">
              <table className="w-full text-start border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-alt)] text-[var(--color-muted)] text-xs">
                    <th className="py-3 px-4 font-semibold text-start">
                      {t('admin.linkHealth.table.colStatus')}
                    </th>
                    <th className="py-3 px-4 font-semibold text-start">
                      {t('admin.linkHealth.table.colContent')}
                    </th>
                    <th className="py-3 px-4 font-semibold text-start">
                      {t('admin.linkHealth.table.colOrigin')}
                    </th>
                    <th className="py-3 px-4 font-semibold text-start">
                      {t('admin.linkHealth.table.colUrl')}
                    </th>
                    <th className="py-3 px-4 font-semibold text-start">
                      {t('admin.linkHealth.table.colActions')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {filteredEntries.map((entry) => {
                    const isRowBusy = recheckingId === entry.id;
                    return (
                      <tr
                        key={entry.id}
                        className="hover:bg-[var(--color-surface-alt)]/60 transition-colors"
                      >
                        <td className="py-3 px-4 align-top whitespace-nowrap">
                          <div className="space-y-1">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${getStatusBadgeClasses(
                                entry.status,
                              )}`}
                            >
                              {t(getStatusLabelKey(entry.status))}
                            </span>
                            <div className="text-[11px] text-[var(--color-muted)] tabular-nums-strict flex items-center gap-2">
                              {entry.httpStatus !== null && (
                                <span dir="ltr" className="font-mono font-semibold">
                                  HTTP {entry.httpStatus}
                                </span>
                              )}
                              {entry.latencyMs !== null && (
                                <span>
                                  {formatNumber(entry.latencyMs, language)}{' '}
                                  {t('admin.linkHealth.unit.ms')}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-4 align-top max-w-[240px]">
                          <div className="font-semibold text-[var(--color-text)] line-clamp-2">
                            {entry.contentTitle}
                          </div>
                          {entry.label && entry.label !== entry.url && (
                            <div className="text-[11px] text-[var(--color-muted)] truncate mt-0.5">
                              {entry.label}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-4 align-top whitespace-nowrap">
                          <Tag label={t(getOriginLabelKey(entry.origin))} variant="neutral" />
                        </td>

                        <td className="py-3 px-4 align-top max-w-[300px]">
                          {isSafeHttpUrl(entry.url) ? (
                            <a
                              href={entry.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              dir="ltr"
                              className="inline-flex items-center gap-1 font-mono text-xs text-[var(--color-primary)] hover:underline max-w-full"
                            >
                              <span className="truncate">{entry.url}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                            </a>
                          ) : (
                            <span
                              dir="ltr"
                              className="block font-mono text-xs text-orange-800 truncate max-w-full"
                            >
                              {entry.url}
                            </span>
                          )}
                          {entry.errorMessage && entry.status !== 'ok' && (
                            <div
                              dir="ltr"
                              className="text-[11px] font-mono text-[var(--color-muted)] mt-0.5 truncate"
                            >
                              {entry.errorMessage}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-4 align-top whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                navigateToHash(`/admin/content/edit/${entry.contentId}`)
                              }
                              startIcon={<Edit3 className="w-3.5 h-3.5" />}
                            >
                              {t('admin.linkHealth.action.editContent')}
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={isScanning || isRowBusy || entry.id <= 0}
                              onClick={() => void handleRecheckSingle(entry.id)}
                              startIcon={
                                <RefreshCw
                                  className={`w-3.5 h-3.5 ${isRowBusy ? 'animate-spin' : ''}`}
                                />
                              }
                            >
                              {t('admin.linkHealth.action.recheck')}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Cards */}
            <div className="md:hidden space-y-3">
              {filteredEntries.map((entry) => {
                const isRowBusy = recheckingId === entry.id;
                return (
                  <article
                    key={entry.id}
                    className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-3 shadow-[var(--shadow-card)]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${getStatusBadgeClasses(
                          entry.status,
                        )}`}
                      >
                        {t(getStatusLabelKey(entry.status))}
                      </span>
                      <Tag label={t(getOriginLabelKey(entry.origin))} variant="neutral" />
                    </div>

                    <div className="space-y-1">
                      <h3 className="text-sm font-bold text-[var(--color-text)]">
                        {entry.contentTitle}
                      </h3>
                      {entry.label && entry.label !== entry.url && (
                        <p className="text-xs text-[var(--color-muted)]">{entry.label}</p>
                      )}
                      {isSafeHttpUrl(entry.url) ? (
                        <a
                          href={entry.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          dir="ltr"
                          className="inline-flex items-center gap-1 font-mono text-xs text-[var(--color-primary)] hover:underline break-all"
                        >
                          <span>{entry.url}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                        </a>
                      ) : (
                        <p dir="ltr" className="font-mono text-xs text-orange-800 break-all">
                          {entry.url}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--color-border)]">
                      <div className="text-[11px] text-[var(--color-muted)] tabular-nums-strict flex items-center gap-2">
                        {entry.httpStatus !== null && (
                          <span dir="ltr" className="font-mono font-semibold">
                            HTTP {entry.httpStatus}
                          </span>
                        )}
                        {entry.latencyMs !== null && (
                          <span>
                            {formatNumber(entry.latencyMs, language)}{' '}
                            {t('admin.linkHealth.unit.ms')}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            navigateToHash(`/admin/content/edit/${entry.contentId}`)
                          }
                          startIcon={<Edit3 className="w-3.5 h-3.5" />}
                        >
                          {t('admin.linkHealth.action.editContent')}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={isScanning || isRowBusy || entry.id <= 0}
                          onClick={() => void handleRecheckSingle(entry.id)}
                          startIcon={
                            <RefreshCw
                              className={`w-3.5 h-3.5 ${isRowBusy ? 'animate-spin' : ''}`}
                            />
                          }
                        >
                          {t('admin.linkHealth.action.recheck')}
                        </Button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}
      </div>
    </AdminLayout>
  );
}

export default AdminLinkHealthPage;
