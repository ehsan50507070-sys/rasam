import {
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  HardDrive,
  Pin,
  PinOff,
  ShieldCheck,
  Table2,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type {
  SurvivalExportFormat,
  SurvivalExportRecord,
} from '../../../core/domain/survivalExport';
import type { SurvivalExportListItem } from '../../../core/services/survivalExportService';
import { envConfig } from '../../../infrastructure/config/envConfig';
import type { SurvivalSchedulerState } from '../../../infrastructure/jobs/SurvivalExportScheduler';
import { useAuth } from '../../auth/AuthContext';
import { Alert, Button } from '../../components/ui';
import type { ResourceKey } from '../../resources/fa';
import {
  formatFileSizeParts,
  formatJalaliDateTimePersian,
  toPersianDigits,
} from '../../resources/formatters';
import { t } from '../../resources/i18n';
import { appContainer } from '../../services/appContainer';

function formatByteSizePersian(sizeBytes: number | null | undefined): string {
  const parts = formatFileSizeParts(sizeBytes);
  if (!parts) {
    return '—';
  }
  const unitKey = `contentDetail.sizeUnit.${parts.unit}` as ResourceKey;
  return t(unitKey, { value: parts.value });
}

function triggerBytesDownload(fileName: string, mimeType: string, bytes: Uint8Array): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = 'noopener noreferrer';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function formatLabelKey(format: SurvivalExportFormat): ResourceKey {
  if (format === 'excel_xls') return 'admin.survival.format.excel_xls';
  if (format === 'csv_flat') return 'admin.survival.format.csv_flat';
  return 'admin.survival.format.smart_template_txt';
}

export function AdminSurvivalExportPanel() {
  const { currentUser: user } = useAuth();
  const [items, setItems] = useState<SurvivalExportListItem[]>([]);
  const [totalSizeBytes, setTotalSizeBytes] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [busyFormat, setBusyFormat] = useState<SurvivalExportFormat | null>(null);
  const [purging, setPurging] = useState<boolean>(false);
  const [activeRowId, setActiveRowId] = useState<number | null>(null);
  const [schedulerState, setSchedulerState] = useState<SurvivalSchedulerState>(() =>
    appContainer.survivalExportScheduler.getState(),
  );
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'info' | 'warning' | 'error';
    message: string;
  } | null>(null);

  const loadExports = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await appContainer.survivalExportService.listExportsAsync(user);
      if (res.ok) {
        setItems(res.items);
        setTotalSizeBytes(res.totalSizeBytes);
      } else {
        setFeedback({
          variant: 'error',
          message: t('admin.survival.error.loadFailed'),
        });
      }
    } catch {
      setFeedback({
        variant: 'error',
        message: t('admin.survival.error.loadFailed'),
      });
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadExports();
  }, [loadExports]);

  useEffect(() => {
    const unsubscribe = appContainer.survivalExportScheduler.subscribe(() => {
      setSchedulerState(appContainer.survivalExportScheduler.getState());
      void loadExports();
    });
    return unsubscribe;
  }, [loadExports]);

  const handleManualExport = async (format: SurvivalExportFormat) => {
    if (!user || busyFormat !== null) return;
    setBusyFormat(format);
    setFeedback(null);
    try {
      const res = await appContainer.survivalExportService.generateAndStoreExportAsync(
        user,
        format,
        'Manual',
      );
      if (!res.ok || !res.record || !res.bytes) {
        setFeedback({
          variant: 'error',
          message: t('admin.survival.error.createFailed'),
        });
        return;
      }

      triggerBytesDownload(res.record.fileName, res.record.mimeType, res.bytes);
      setFeedback({
        variant: 'success',
        message: t('admin.survival.feedback.created', {
          fileName: res.record.fileName,
        }),
      });
      await loadExports();
    } catch {
      setFeedback({
        variant: 'error',
        message: t('admin.survival.error.createFailed'),
      });
    } finally {
      setBusyFormat(null);
    }
  };

  const handlePurgeNow = async () => {
    if (!user || purging) return;
    setPurging(true);
    setFeedback(null);
    try {
      const res = await appContainer.survivalExportService.purgeExpiredAsAdminAsync(user);
      if (!res.ok || !res.report) {
        setFeedback({
          variant: 'error',
          message: t('admin.survival.error.actionFailed'),
        });
        return;
      }
      if (res.report.purgedCount > 0) {
        setFeedback({
          variant: 'success',
          message: t('admin.survival.feedback.purged', {
            count: toPersianDigits(res.report.purgedCount),
            size: formatByteSizePersian(res.report.freedBytes),
          }),
        });
      } else {
        setFeedback({
          variant: 'info',
          message: t('admin.survival.feedback.purgeNothing'),
        });
      }
      await loadExports();
    } catch {
      setFeedback({
        variant: 'error',
        message: t('admin.survival.error.actionFailed'),
      });
    } finally {
      setPurging(false);
    }
  };

  const handleDownloadRow = async (record: SurvivalExportRecord) => {
    if (!user || activeRowId !== null) return;
    setActiveRowId(record.id);
    setFeedback(null);
    try {
      const res = await appContainer.survivalExportService.downloadExportAsync(
        user,
        record.id,
      );
      if (!res.ok || !res.bytes || !res.record) {
        setFeedback({
          variant: 'error',
          message:
            res.errorCode === 'CHECKSUM_MISMATCH'
              ? t('admin.survival.error.checksumMismatch')
              : t('admin.survival.error.downloadFailed'),
        });
        return;
      }

      triggerBytesDownload(res.record.fileName, res.record.mimeType, res.bytes);
      setFeedback({
        variant: 'success',
        message: t('admin.survival.feedback.downloaded', {
          fileName: res.record.fileName,
        }),
      });
      await loadExports();
    } catch {
      setFeedback({
        variant: 'error',
        message: t('admin.survival.error.downloadFailed'),
      });
    } finally {
      setActiveRowId(null);
    }
  };

  const handleTogglePin = async (record: SurvivalExportRecord) => {
    if (!user || activeRowId !== null) return;
    setActiveRowId(record.id);
    setFeedback(null);
    try {
      const nextPinned = !record.isPinned;
      const res = await appContainer.survivalExportService.setPinStateAsync(
        user,
        record.id,
        nextPinned,
      );
      if (!res.ok || !res.record) {
        setFeedback({
          variant: 'error',
          message: t('admin.survival.error.actionFailed'),
        });
        return;
      }
      setFeedback({
        variant: 'info',
        message: nextPinned
          ? t('admin.survival.feedback.pinned', { fileName: record.fileName })
          : t('admin.survival.feedback.unpinned', { fileName: record.fileName }),
      });
      await loadExports();
    } catch {
      setFeedback({
        variant: 'error',
        message: t('admin.survival.error.actionFailed'),
      });
    } finally {
      setActiveRowId(null);
    }
  };

  const handleDeleteRow = async (record: SurvivalExportRecord) => {
    if (!user || activeRowId !== null) return;
    setActiveRowId(record.id);
    setFeedback(null);
    try {
      const res = await appContainer.survivalExportService.deleteExportAsync(
        user,
        record.id,
      );
      if (!res.ok) {
        setFeedback({
          variant: 'error',
          message: t('admin.survival.error.actionFailed'),
        });
        return;
      }
      setFeedback({
        variant: 'success',
        message: t('admin.survival.feedback.deleted', { fileName: record.fileName }),
      });
      await loadExports();
    } catch {
      setFeedback({
        variant: 'error',
        message: t('admin.survival.error.actionFailed'),
      });
    } finally {
      setActiveRowId(null);
    }
  };

  const handleToggleDevOneMinute = () => {
    appContainer.survivalExportScheduler.setDevOneMinuteMode(
      !schedulerState.isDevOneMinuteMode,
    );
    setSchedulerState(appContainer.survivalExportScheduler.getState());
  };

  return (
    <section
      aria-labelledby="survival-export-heading"
      className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-5 shadow-[var(--shadow-card)] space-y-5"
    >
      {/* Header + Policy Summary */}
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 border-b border-[var(--color-border)] pb-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2">
            <FileSpreadsheet
              className="w-5 h-5 text-[var(--color-primary)] shrink-0"
              aria-hidden="true"
            />
            <h2
              id="survival-export-heading"
              className="text-base font-bold text-[var(--color-text)]"
            >
              {t('admin.survival.title')}
            </h2>
          </div>
          <p className="text-sm text-[var(--color-muted)] leading-relaxed">
            {t('admin.survival.subtitle')}
          </p>
          <p className="text-xs font-medium text-[var(--color-primary)] flex items-center gap-1.5 pt-0.5">
            <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{t('admin.survival.policyBanner')}</span>
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 shrink-0 lg:min-w-[420px]">
          <div className="bg-[var(--color-surface-alt)] border border-[var(--color-border)] rounded-[var(--radius-input)] px-3 py-2.5 space-y-0.5">
            <div className="text-[11px] text-[var(--color-muted)]">
              {t('admin.survival.meta.lastAutoRun')}
            </div>
            <div className="text-xs font-semibold text-[var(--color-text)] tabular-nums-strict">
              {schedulerState.lastAutoExportAt
                ? formatJalaliDateTimePersian(schedulerState.lastAutoExportAt)
                : t('admin.survival.meta.neverAutoRun')}
            </div>
          </div>

          <div className="bg-[var(--color-surface-alt)] border border-[var(--color-border)] rounded-[var(--radius-input)] px-3 py-2.5 space-y-0.5">
            <div className="text-[11px] text-[var(--color-muted)]">
              {t('admin.survival.meta.nextRun')}
            </div>
            <div className="text-xs font-semibold text-[var(--color-text)] tabular-nums-strict">
              {schedulerState.nextAutoExportAt
                ? formatJalaliDateTimePersian(schedulerState.nextAutoExportAt)
                : '—'}
            </div>
          </div>

          <div className="bg-[var(--color-surface-alt)] border border-[var(--color-border)] rounded-[var(--radius-input)] px-3 py-2.5 space-y-0.5">
            <div className="text-[11px] text-[var(--color-muted)] flex items-center justify-between gap-1">
              <span>{t('admin.survival.meta.totalSize')}</span>
              <HardDrive className="w-3.5 h-3.5 text-[var(--color-primary)]" aria-hidden="true" />
            </div>
            <div className="text-xs font-semibold text-[var(--color-text)] tabular-nums-strict">
              {formatByteSizePersian(totalSizeBytes)} ·{' '}
              {t('admin.survival.meta.countValue', { count: toPersianDigits(items.length) })}
            </div>
          </div>
        </div>
      </div>

      {/* Security / Privacy Guarantee Note */}
      <div className="flex items-start gap-2.5 bg-[var(--color-surface-alt)] border border-[var(--color-border)] rounded-[var(--radius-input)] px-3.5 py-2.5 text-xs text-[var(--color-muted)]">
        <ShieldCheck
          className="w-4 h-4 text-[var(--color-success-text)] shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <span className="leading-relaxed">{t('admin.survival.securityNote')}</span>
      </div>

      {/* Dev-Only 1-Minute Auto-Archive Switch */}
      {envConfig.isDevelopment && (
        <div className="bg-[var(--color-surface-alt)] border border-[var(--color-border)] rounded-[var(--radius-input)] px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <p className="text-xs font-semibold text-[var(--color-text)]">
              {t('admin.survival.devMode.title')}
            </p>
            <p className="text-[11px] text-[var(--color-muted)] leading-relaxed">
              {t('admin.survival.devMode.desc')}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={schedulerState.isDevOneMinuteMode}
            aria-label={t('admin.survival.devMode.toggleAria')}
            onClick={handleToggleDevOneMinute}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)] ${
              schedulerState.isDevOneMinuteMode
                ? 'bg-[var(--color-primary-button)]'
                : 'bg-[var(--switch-off-track)]'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                schedulerState.isDevOneMinuteMode ? '-translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      )}

      {/* Action Buttons Row */}
      <div className="flex flex-wrap items-center gap-2.5">
        <Button
          variant="primary"
          size="md"
          disabled={busyFormat !== null}
          onClick={() => void handleManualExport('excel_xls')}
          startIcon={<FileSpreadsheet className="w-4 h-4" />}
        >
          {busyFormat === 'excel_xls'
            ? t('admin.survival.action.exporting')
            : t('admin.survival.action.exportExcel')}
        </Button>

        <Button
          variant="secondary"
          size="md"
          disabled={busyFormat !== null}
          onClick={() => void handleManualExport('csv_flat')}
          startIcon={<Table2 className="w-4 h-4" />}
        >
          {busyFormat === 'csv_flat'
            ? t('admin.survival.action.exporting')
            : t('admin.survival.action.exportCsv')}
        </Button>

        <Button
          variant="outline"
          size="md"
          disabled={busyFormat !== null}
          onClick={() => void handleManualExport('smart_template_txt')}
          startIcon={<FileText className="w-4 h-4" />}
        >
          {busyFormat === 'smart_template_txt'
            ? t('admin.survival.action.exporting')
            : t('admin.survival.action.exportTxt')}
        </Button>

        <Button
          variant="ghost"
          size="md"
          disabled={purging || busyFormat !== null}
          onClick={() => void handlePurgeNow()}
          startIcon={<Trash2 className="w-4 h-4" />}
        >
          {purging
            ? t('admin.survival.action.purging')
            : t('admin.survival.action.purgeNow')}
        </Button>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <Alert
          variant={feedback.variant}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      )}

      {/* Archive Vault Table (Desktop) / Cards (Mobile) */}
      {loading ? (
        <p className="text-sm text-[var(--color-muted)] py-6 text-center">
          {t('admin.survival.loading')}
        </p>
      ) : items.length === 0 ? (
        <div className="border border-dashed border-[var(--color-border)] rounded-[var(--radius-input)] p-6 text-center space-y-1.5">
          <p className="text-sm font-semibold text-[var(--color-text)]">
            {t('admin.survival.emptyTitle')}
          </p>
          <p className="text-xs text-[var(--color-muted)] leading-relaxed">
            {t('admin.survival.emptyBody')}
          </p>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden lg:block overflow-x-auto border border-[var(--color-border)] rounded-[var(--radius-input)]">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="bg-[var(--color-surface-alt)] border-b border-[var(--color-border)] text-xs font-semibold text-[var(--color-muted)]">
                  <th className="py-3 px-3.5">{t('admin.survival.table.colFile')}</th>
                  <th className="py-3 px-3">{t('admin.survival.table.colTrigger')}</th>
                  <th className="py-3 px-3">{t('admin.survival.table.colCreated')}</th>
                  <th className="py-3 px-3">{t('admin.survival.table.colSizeHash')}</th>
                  <th className="py-3 px-3">{t('admin.survival.table.colLifecycle')}</th>
                  <th className="py-3 px-3.5 text-left">
                    {t('admin.survival.table.colActions')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)] text-xs">
                {items.map(({ record, remainingDays }) => {
                  const rowBusy = activeRowId === record.id;
                  return (
                    <tr
                      key={record.id}
                      className="hover:bg-[var(--color-surface-alt)]/60 transition-colors"
                    >
                      <td className="py-3 px-3.5 align-top space-y-1 max-w-[260px]">
                        <div className="font-mono text-[11px] font-semibold text-[var(--color-text)] truncate" dir="ltr">
                          {record.fileName}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--color-muted)]">
                          <span>{t(formatLabelKey(record.format))}</span>
                          <span>·</span>
                          <span>
                            {record.storageTarget === 'host_storage'
                              ? t('admin.survival.storage.host_storage')
                              : t('admin.survival.storage.local_db')}
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-3 align-top whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-[var(--radius-badge)] text-[11px] font-medium ${
                            record.trigger === 'Scheduled'
                              ? 'bg-[var(--color-info-bg)] text-[var(--color-info-text)]'
                              : 'bg-[var(--color-surface-alt)] text-[var(--color-text)] border border-[var(--color-border)]'
                          }`}
                        >
                          {record.trigger === 'Scheduled'
                            ? t('admin.survival.trigger.Scheduled')
                            : t('admin.survival.trigger.Manual')}
                        </span>
                      </td>

                      <td className="py-3 px-3 align-top whitespace-nowrap tabular-nums-strict text-[var(--color-text)]">
                        {formatJalaliDateTimePersian(record.createdAt)}
                      </td>

                      <td className="py-3 px-3 align-top space-y-1 whitespace-nowrap">
                        <div className="font-medium text-[var(--color-text)] tabular-nums-strict">
                          {formatByteSizePersian(record.sizeBytes)}
                        </div>
                        <div
                          className="font-mono text-[10px] text-[var(--color-muted)]"
                          dir="ltr"
                          title={record.sha256}
                        >
                          SHA: {record.sha256.slice(0, 12)}…
                        </div>
                      </td>

                      <td className="py-3 px-3 align-top space-y-1">
                        <div className="text-[var(--color-text)] font-medium">
                          {record.isPinned
                            ? t('admin.survival.lifecycle.pinned')
                            : remainingDays <= 0
                              ? t('admin.survival.lifecycle.expiringToday')
                              : t('admin.survival.lifecycle.daysRemaining', {
                                  days: toPersianDigits(remainingDays),
                                })}
                        </div>
                        <div className="text-[11px] text-[var(--color-muted)] tabular-nums-strict">
                          {record.accessCount > 0
                            ? t('admin.survival.lifecycle.accessCount', {
                                count: toPersianDigits(record.accessCount),
                              })
                            : t('admin.survival.lifecycle.unused')}
                        </div>
                      </td>

                      <td className="py-3 px-3.5 align-top">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={rowBusy}
                            onClick={() => void handleDownloadRow(record)}
                            startIcon={<Download className="w-3.5 h-3.5" />}
                          >
                            {t('admin.survival.action.download')}
                          </Button>
                          <Button
                            variant={record.isPinned ? 'secondary' : 'ghost'}
                            size="sm"
                            disabled={rowBusy}
                            onClick={() => void handleTogglePin(record)}
                            startIcon={
                              record.isPinned ? (
                                <PinOff className="w-3.5 h-3.5" />
                              ) : (
                                <Pin className="w-3.5 h-3.5" />
                              )
                            }
                          >
                            {record.isPinned
                              ? t('admin.survival.action.unpin')
                              : t('admin.survival.action.pin')}
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            disabled={rowBusy}
                            onClick={() => void handleDeleteRow(record)}
                            startIcon={<Trash2 className="w-3.5 h-3.5" />}
                          >
                            {t('admin.survival.action.delete')}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="lg:hidden space-y-3">
            {items.map(({ record, remainingDays }) => {
              const rowBusy = activeRowId === record.id;
              return (
                <article
                  key={record.id}
                  className="border border-[var(--color-border)] rounded-[var(--radius-input)] p-3.5 space-y-2.5 bg-[var(--color-surface-alt)]/40"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-semibold text-[var(--color-text)] truncate" dir="ltr">
                        {record.fileName}
                      </p>
                      <p className="text-[11px] text-[var(--color-muted)]">
                        {t(formatLabelKey(record.format))} · {formatByteSizePersian(record.sizeBytes)}
                      </p>
                    </div>
                    <span className="text-[11px] px-2 py-0.5 rounded-[var(--radius-badge)] bg-[var(--color-surface)] border border-[var(--color-border)] shrink-0">
                      {record.trigger === 'Scheduled'
                        ? t('admin.survival.trigger.Scheduled')
                        : t('admin.survival.trigger.Manual')}
                    </span>
                  </div>

                  <div className="text-xs text-[var(--color-muted)] space-y-0.5 tabular-nums-strict">
                    <div>{formatJalaliDateTimePersian(record.createdAt)}</div>
                    <div className="text-[var(--color-text)] font-medium">
                      {record.isPinned
                        ? t('admin.survival.lifecycle.pinned')
                        : remainingDays <= 0
                          ? t('admin.survival.lifecycle.expiringToday')
                          : t('admin.survival.lifecycle.daysRemaining', {
                              days: toPersianDigits(remainingDays),
                            })}
                    </div>
                    <div>
                      {record.accessCount > 0
                        ? t('admin.survival.lifecycle.accessCount', {
                            count: toPersianDigits(record.accessCount),
                          })
                        : t('admin.survival.lifecycle.unused')}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={rowBusy}
                      onClick={() => void handleDownloadRow(record)}
                      startIcon={<Download className="w-3.5 h-3.5" />}
                    >
                      {t('admin.survival.action.download')}
                    </Button>
                    <Button
                      variant={record.isPinned ? 'secondary' : 'ghost'}
                      size="sm"
                      disabled={rowBusy}
                      onClick={() => void handleTogglePin(record)}
                      startIcon={
                        record.isPinned ? (
                          <PinOff className="w-3.5 h-3.5" />
                        ) : (
                          <Pin className="w-3.5 h-3.5" />
                        )
                      }
                    >
                      {record.isPinned
                        ? t('admin.survival.action.unpin')
                        : t('admin.survival.action.pin')}
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={rowBusy}
                      onClick={() => void handleDeleteRow(record)}
                      startIcon={<Trash2 className="w-3.5 h-3.5" />}
                    >
                      {t('admin.survival.action.delete')}
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}

export default AdminSurvivalExportPanel;
