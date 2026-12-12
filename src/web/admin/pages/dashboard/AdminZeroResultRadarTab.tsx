import {
  CheckCircle2,
  Circle,
  FileSpreadsheet,
  Radar,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  MAX_ZERO_RESULT_RECORDS,
  type ZeroResultAgeScope,
  type ZeroResultSearchRecord,
} from '../../../../core/domain/searchEnhancements';
import {
  dateToJalali,
  formatJalaliDate,
  getTodayJalali,
} from '../../../../core/services/jalaliCalendarService';
import { buildZeroResultRadarCsv } from '../../../../core/services/zeroResultRadarService';
import { useAuth } from '../../../auth/AuthContext';
import { Alert, Button, FormField, Modal, Tag } from '../../../components/ui';
import type { ResourceKey } from '../../../resources/fa';
import { toPersianDigits } from '../../../resources/formatters';
import { t } from '../../../resources/i18n';
import { appContainer } from '../../../services/appContainer';

type AgeScopeFilter = ZeroResultAgeScope | 'any';
type StatusFilter = 'all' | 'unaddressed' | 'addressed';

function formatJalaliDateTimePersian(isoTimestamp: string | null | undefined): string {
  if (!isoTimestamp) {
    return '—';
  }
  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) {
    return '—';
  }
  const j = dateToJalali(parsed, false);
  const datePart = formatJalaliDate(j.jy, j.jm, j.jd, true);
  const hh = String(parsed.getHours()).padStart(2, '0');
  const mm = String(parsed.getMinutes()).padStart(2, '0');
  return `${datePart} · ${toPersianDigits(`${hh}:${mm}`)}`;
}

function getTodayJalaliSlug(): string {
  const today = getTodayJalali(false);
  return formatJalaliDate(today.jy, today.jm, today.jd, false).replace(/\//g, '-');
}

function getAgeScopeLabelKey(scope: ZeroResultAgeScope): ResourceKey {
  switch (scope) {
    case 'child':
      return 'admin.radar.scope.child';
    case 'teen':
      return 'admin.radar.scope.teen';
    case 'youth':
      return 'admin.radar.scope.youth';
    case 'all':
    default:
      return 'admin.radar.scope.all';
  }
}

export default function AdminZeroResultRadarTab() {
  const { currentUser } = useAuth();
  const [records, setRecords] = useState<ZeroResultSearchRecord[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isMutating, setIsMutating] = useState<boolean>(false);
  const [ageScopeFilter, setAgeScopeFilter] = useState<AgeScopeFilter>('any');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchText, setSearchText] = useState<string>('');
  const [clearModalScope, setClearModalScope] = useState<'addressed' | 'all' | null>(null);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  const loadRecords = useCallback(async () => {
    if (!currentUser) return;
    setIsLoading(true);
    try {
      await appContainer.ensureInitializedAtStartup();
      const res = await appContainer.zeroResultRadarService.listRadarRecordsAsync(currentUser, {
        ageScope: ageScopeFilter,
        status: statusFilter,
        search: searchText,
      });
      if (res.ok && res.data) {
        setRecords(res.data);
      } else {
        setFeedback({
          variant: 'error',
          message: t((res.messageKey ?? 'admin.dashboard.error.generic') as ResourceKey),
        });
      }
    } finally {
      setIsLoading(false);
    }
  }, [currentUser, ageScopeFilter, statusFilter, searchText]);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  const summary = useMemo(() => {
    let totalHits = 0;
    let unaddressedCount = 0;
    let addressedCount = 0;
    for (const row of records) {
      totalHits += row.count;
      if (row.addressed) {
        addressedCount += 1;
      } else {
        unaddressedCount += 1;
      }
    }
    return {
      totalRecords: records.length,
      totalHits,
      unaddressedCount,
      addressedCount,
    };
  }, [records]);

  const handleToggleAddressed = async (record: ZeroResultSearchRecord) => {
    setIsMutating(true);
    setFeedback(null);
    try {
      const res = await appContainer.zeroResultRadarService.setAddressedAsync(
        currentUser,
        record.key,
        !record.addressed,
      );
      if (!res.ok) {
        setFeedback({
          variant: 'error',
          message: t((res.messageKey ?? 'admin.radar.error.notFound') as ResourceKey),
        });
        return;
      }
      setFeedback({
        variant: 'success',
        message: !record.addressed
          ? t('admin.radar.feedback.markedAddressed', { query: record.query })
          : t('admin.radar.feedback.markedUnaddressed', { query: record.query }),
      });
      await loadRecords();
    } finally {
      setIsMutating(false);
    }
  };

  const handleConfirmClear = async () => {
    if (!clearModalScope) return;
    setIsMutating(true);
    setFeedback(null);
    try {
      const res = await appContainer.zeroResultRadarService.clearRadarAsync(
        currentUser,
        clearModalScope,
      );
      setClearModalScope(null);
      if (!res.ok || !res.data) {
        setFeedback({
          variant: 'error',
          message: t((res.messageKey ?? 'admin.dashboard.error.generic') as ResourceKey),
        });
        return;
      }
      setFeedback({
        variant: 'success',
        message: t('admin.radar.feedback.cleared', {
          count: toPersianDigits(res.data.removedCount),
        }),
      });
      await loadRecords();
    } finally {
      setIsMutating(false);
    }
  };

  const handleExportCsv = () => {
    if (records.length === 0) return;
    const csvContent = buildZeroResultRadarCsv(records);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = `rassam-zero-result-radar-${getTodayJalaliSlug()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(objectUrl);

    setFeedback({
      variant: 'info',
      message: t('admin.radar.feedback.csvExported'),
    });
  };

  return (
    <section className="space-y-5">
      {feedback && (
        <Alert
          variant={feedback.variant}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      )}

      {/* Header & Controls Card */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-4 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)] flex items-center gap-2">
              <Radar className="w-5 h-5 text-[var(--color-primary)] shrink-0" aria-hidden="true" />
              <span>{t('admin.radar.title')}</span>
            </h2>
            <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
              {t('admin.radar.subtitle', {
                cap: toPersianDigits(MAX_ZERO_RESULT_RECORDS),
              })}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isLoading || records.length === 0}
              startIcon={<FileSpreadsheet className="w-3.5 h-3.5" />}
              onClick={handleExportCsv}
              className="whitespace-nowrap shrink-0"
            >
              {t('admin.radar.exportCsvButton')}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isLoading || isMutating || summary.addressedCount === 0}
              startIcon={<Trash2 className="w-3.5 h-3.5" />}
              onClick={() => setClearModalScope('addressed')}
              className="whitespace-nowrap shrink-0"
            >
              {t('admin.radar.clearAddressedButton')}
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              disabled={isLoading || isMutating || records.length === 0}
              startIcon={<Trash2 className="w-3.5 h-3.5" />}
              onClick={() => setClearModalScope('all')}
              className="whitespace-nowrap shrink-0"
            >
              {t('admin.radar.clearAllButton')}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isLoading}
              startIcon={<RefreshCw className="w-3.5 h-3.5" />}
              onClick={() => void loadRecords()}
              className="whitespace-nowrap shrink-0"
            >
              {t('admin.dashboard.refreshButton')}
            </Button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[var(--color-border)]">
          <div className="rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] p-3 space-y-0.5">
            <span className="text-[11px] text-[var(--color-muted)] block">
              {t('admin.radar.kpi.uniqueQueries')}
            </span>
            <strong className="text-lg font-bold text-[var(--color-text)] tabular-nums-strict">
              {toPersianDigits(summary.totalRecords)}
            </strong>
          </div>
          <div className="rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] p-3 space-y-0.5">
            <span className="text-[11px] text-[var(--color-muted)] block">
              {t('admin.radar.kpi.totalMisses')}
            </span>
            <strong className="text-lg font-bold text-[var(--color-text)] tabular-nums-strict">
              {toPersianDigits(summary.totalHits)}
            </strong>
          </div>
          <div className="rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] p-3 space-y-0.5">
            <span className="text-[11px] text-[var(--color-muted)] block">
              {t('admin.radar.kpi.unaddressed')}
            </span>
            <strong className="text-lg font-bold text-[var(--color-warning-text)] tabular-nums-strict">
              {toPersianDigits(summary.unaddressedCount)}
            </strong>
          </div>
          <div className="rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] p-3 space-y-0.5">
            <span className="text-[11px] text-[var(--color-muted)] block">
              {t('admin.radar.kpi.addressed')}
            </span>
            <strong className="text-lg font-bold text-[var(--color-success-text)] tabular-nums-strict">
              {toPersianDigits(summary.addressedCount)}
            </strong>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-[var(--color-border)]">
          <FormField
            id="radar-search-filter"
            type="search"
            label={t('admin.radar.filter.searchLabel')}
            value={searchText}
            onChange={setSearchText}
            placeholder={t('admin.radar.filter.searchPlaceholder')}
          />

          <div className="space-y-1.5">
            <label
              htmlFor="radar-age-filter"
              className="block text-xs font-semibold text-[var(--color-text)]"
            >
              {t('admin.radar.filter.ageScopeLabel')}
            </label>
            <select
              id="radar-age-filter"
              value={ageScopeFilter}
              onChange={(e) => setAgeScopeFilter(e.target.value as AgeScopeFilter)}
              className="w-full min-h-[42px] px-3 py-2 text-sm bg-[var(--color-surface-alt)] text-[var(--color-text)] border border-[var(--color-border)] rounded-[var(--radius-control)] focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]"
            >
              <option value="any">{t('admin.radar.scope.any')}</option>
              <option value="child">{t('admin.radar.scope.child')}</option>
              <option value="teen">{t('admin.radar.scope.teen')}</option>
              <option value="youth">{t('admin.radar.scope.youth')}</option>
              <option value="all">{t('admin.radar.scope.all')}</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="radar-status-filter"
              className="block text-xs font-semibold text-[var(--color-text)]"
            >
              {t('admin.radar.filter.statusLabel')}
            </label>
            <select
              id="radar-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className="w-full min-h-[42px] px-3 py-2 text-sm bg-[var(--color-surface-alt)] text-[var(--color-text)] border border-[var(--color-border)] rounded-[var(--radius-control)] focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]"
            >
              <option value="all">{t('admin.radar.status.all')}</option>
              <option value="unaddressed">{t('admin.radar.status.unaddressed')}</option>
              <option value="addressed">{t('admin.radar.status.addressed')}</option>
            </select>
          </div>
        </div>
      </div>

      {/* Radar Table */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-4 sm:p-5">
        {isLoading ? (
          <div className="py-10 text-center text-sm text-[var(--color-muted)]">
            {t('admin.radar.loading')}
          </div>
        ) : records.length === 0 ? (
          <div className="py-10 text-center space-y-1.5">
            <p className="text-sm font-semibold text-[var(--color-text)]">
              {t('admin.radar.emptyTitle')}
            </p>
            <p className="text-xs text-[var(--color-muted)]">{t('admin.radar.emptyBody')}</p>
          </div>
        ) : (
          <div className="overflow-x-auto -mx-2 px-2">
            <table className="w-full min-w-[640px] text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="border-b border-[var(--color-border)] text-[var(--color-muted)] text-[11px] sm:text-xs">
                  <th scope="col" className="py-2.5 ps-1 pe-3 text-start font-medium">
                    {t('admin.radar.table.colQuery')}
                  </th>
                  <th scope="col" className="py-2.5 px-3 text-start font-medium whitespace-nowrap">
                    {t('admin.radar.table.colAgeScope')}
                  </th>
                  <th scope="col" className="py-2.5 px-3 text-end font-medium whitespace-nowrap">
                    {t('admin.radar.table.colCount')}
                  </th>
                  <th scope="col" className="py-2.5 px-3 text-start font-medium whitespace-nowrap">
                    {t('admin.radar.table.colLastSearched')}
                  </th>
                  <th scope="col" className="py-2.5 px-3 text-start font-medium whitespace-nowrap">
                    {t('admin.radar.table.colStatus')}
                  </th>
                  <th scope="col" className="py-2.5 ps-3 pe-1 text-end font-medium whitespace-nowrap">
                    {t('admin.radar.table.colAction')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {records.map((row) => (
                  <tr
                    key={row.key}
                    className={`hover:bg-[var(--color-surface-alt)] transition-colors ${
                      row.addressed ? 'opacity-75' : ''
                    }`}
                  >
                    <td className="py-3 ps-1 pe-3 font-semibold text-[var(--color-text)] break-words">
                      {row.query}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <Tag label={t(getAgeScopeLabelKey(row.ageScope))} variant="accent" />
                    </td>
                    <td className="py-3 px-3 text-end font-bold text-[var(--color-text)] tabular-nums-strict whitespace-nowrap">
                      {toPersianDigits(row.count)}
                    </td>
                    <td className="py-3 px-3 text-[var(--color-muted)] tabular-nums-strict whitespace-nowrap">
                      {formatJalaliDateTimePersian(row.lastSearchedAt)}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <Tag
                        label={
                          row.addressed
                            ? t('admin.radar.status.addressed')
                            : t('admin.radar.status.unaddressed')
                        }
                        variant={row.addressed ? 'success' : 'warning'}
                      />
                    </td>
                    <td className="py-3 ps-3 pe-1 text-end whitespace-nowrap">
                      <Button
                        type="button"
                        variant={row.addressed ? 'ghost' : 'outline'}
                        size="sm"
                        disabled={isMutating}
                        startIcon={
                          row.addressed ? (
                            <Circle className="w-3.5 h-3.5" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )
                        }
                        onClick={() => void handleToggleAddressed(row)}
                      >
                        {row.addressed
                          ? t('admin.radar.action.markUnaddressed')
                          : t('admin.radar.action.markAddressed')}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Clear Confirmation Modal */}
      <Modal
        open={clearModalScope !== null}
        onClose={() => setClearModalScope(null)}
        title={t('admin.radar.clearConfirmTitle')}
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setClearModalScope(null)}>
              {t('admin.taxonomy.common.cancel')}
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={isMutating}
              onClick={() => void handleConfirmClear()}
            >
              {t('admin.radar.clearConfirmButton')}
            </Button>
          </div>
        }
      >
        <p className="text-sm text-[var(--color-text)] leading-relaxed">
          {clearModalScope === 'addressed'
            ? t('admin.radar.clearAddressedConfirmBody')
            : t('admin.radar.clearAllConfirmBody')}
        </p>
      </Modal>
    </section>
  );
}
