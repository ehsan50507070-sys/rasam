import {
  AlertTriangle,
  CalendarClock,
  Check,
  CheckCircle2,
  Edit3,
  Globe,
  History,
  MessageSquareText,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Vote,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CONTENT_FORMATS,
  ContentStatus,
  type AudienceLevel,
  type ContentFormat,
  type ContentImpactTier,
  type TargetGender,
} from '../../../core/domain/content';
import type { ContentRevisionSummary } from '../../../core/domain/revisions';
import {
  CANONICAL_AGE_GROUP_KEYS,
  type CanonicalAgeGroupKey,
} from '../../../core/domain/taxonomy';
import type {
  ModerationPresetTab,
  ModerationQueueItem,
  ModerationQueuePage,
  QuickEditPatchInput,
} from '../../../core/services/moderationDeskService';
import type { AdminPollResponseRow } from '../../../core/services/pollService';
import { useAuth } from '../../auth/AuthContext';
import { Alert, Button, Modal, Pagination } from '../../components/ui';
import type { ResourceKey } from '../../resources/fa';
import {
  formatDateTime,
  formatJalaliDatePersian,
  formatNumber,
} from '../../resources/formatters';
import { t } from '../../resources/i18n';
import { navigateToHash } from '../../router/HashRouter';
import { appContainer } from '../../services/appContainer';
import { AdminLayout } from '../AdminLayout';

export interface AdminModerationDeskPageProps {
  currentRoute: string;
}

interface UndoToastState {
  contentId: number;
  contentTitle: string;
  previousVersionId: number;
  changeNote: string;
}

const PAGE_SIZE = 25;

function parseRouteParams(fullHash: string): { search: string; preset: ModerationPresetTab } {
  const queryIndex = fullHash.indexOf('?');
  if (queryIndex < 0) {
    return { search: '', preset: 'all' };
  }
  const params = new URLSearchParams(fullHash.slice(queryIndex + 1));
  const search = params.get('search')?.trim() ?? '';
  const rawPreset = params.get('preset') ?? 'all';
  const validPresets: readonly ModerationPresetTab[] = [
    'all',
    'review_due',
    'duplicate_flagged',
    'poll_feedback',
    'unreviewed',
  ];
  const preset = validPresets.includes(rawPreset as ModerationPresetTab)
    ? (rawPreset as ModerationPresetTab)
    : 'all';
  return { search, preset };
}

function getFormatLabelKey(format: ContentFormat): ResourceKey {
  return `content.format.${format}` as ResourceKey;
}

function getStatusLabelKey(status: ContentStatus): ResourceKey {
  switch (status) {
    case ContentStatus.Published:
      return 'admin.moderation46.status.published';
    case ContentStatus.Archived:
      return 'admin.moderation46.status.archived';
    default:
      return 'admin.moderation46.status.draft';
  }
}

function getAgeLabelKey(key: CanonicalAgeGroupKey): ResourceKey {
  switch (key) {
    case 'child':
      return 'admin.moderation46.age.child';
    case 'teen':
      return 'admin.moderation46.age.teen';
    case 'youth':
      return 'admin.moderation46.age.youth';
  }
}

export function AdminModerationDeskPage({ currentRoute }: AdminModerationDeskPageProps) {
  const { currentUser } = useAuth();
  const initialParams = useMemo(() => parseRouteParams(currentRoute), [currentRoute]);

  const [preset, setPreset] = useState<ModerationPresetTab>(initialParams.preset);
  const [searchInput, setSearchInput] = useState<string>(initialParams.search);
  const [searchQuery, setSearchQuery] = useState<string>(initialParams.search);
  const [formatFilter, setFormatFilter] = useState<'all' | ContentFormat>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ContentStatus>('all');
  const [ageFilter, setAgeFilter] = useState<'all' | CanonicalAgeGroupKey>('all');
  const [internationalFilter, setInternationalFilter] = useState<'all' | 'yes' | 'no'>('all');
  const [genderFilter, setGenderFilter] = useState<'all' | TargetGender>('all');
  const [impactFilter, setImpactFilter] = useState<'all' | ContentImpactTier>('all');
  const [page, setPage] = useState<number>(1);

  const [queueData, setQueueData] = useState<ModerationQueuePage | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savingMap, setSavingMap] = useState<Record<number, boolean>>({});
  const [undoToast, setUndoToast] = useState<UndoToastState | null>(null);
  const [undoing, setUndoing] = useState<boolean>(false);

  // Poll responses drawer/modal for a single content item
  const [pollModalRow, setPollModalRow] = useState<ModerationQueueItem | null>(null);
  const [pollModalResponses, setPollModalResponses] = useState<AdminPollResponseRow[]>([]);
  const [pollModalLoading, setPollModalLoading] = useState<boolean>(false);

  // Revision history & rollback modal
  const [revModalRow, setRevModalRow] = useState<ModerationQueueItem | null>(null);
  const [revisions, setRevisions] = useState<ContentRevisionSummary[]>([]);
  const [revisionsLoading, setRevisionsLoading] = useState<boolean>(false);
  const [rollingBackId, setRollingBackId] = useState<number | null>(null);

  // Explicit 30-day Trash confirmation modal
  const [trashModalRow, setTrashModalRow] = useState<ModerationQueueItem | null>(null);
  const [trashReason, setTrashReason] = useState<string>('');
  const [trashing, setTrashing] = useState<boolean>(false);

  useEffect(() => {
    setSearchInput(initialParams.search);
    setSearchQuery(initialParams.search);
    if (initialParams.preset !== 'all') {
      setPreset(initialParams.preset);
    }
  }, [initialParams.search, initialParams.preset]);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const result = await appContainer.moderationDeskService.queryModerationQueue(
        currentUser,
        {
          preset,
          search: searchQuery,
          format: formatFilter,
          status: statusFilter,
          ageGroupKey: ageFilter,
          isInternational: internationalFilter,
          targetGender: genderFilter,
          impactTier: impactFilter,
          page,
          pageSize: PAGE_SIZE,
        },
      );

      if (!result.ok || !result.data) {
        setErrorMsg(t((result.messageKey || 'admin.moderation46.error.invalidInput') as ResourceKey));
        return;
      }
      setQueueData(result.data);
    } finally {
      setLoading(false);
    }
  }, [
    currentUser,
    preset,
    searchQuery,
    formatFilter,
    statusFilter,
    ageFilter,
    internationalFilter,
    genderFilter,
    impactFilter,
    page,
  ]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  // Debounce search input
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (searchInput !== searchQuery) {
        setSearchQuery(searchInput);
        setPage(1);
      }
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchInput, searchQuery]);

  const setRowSaving = (contentId: number, active: boolean) => {
    setSavingMap((prev) => {
      if (active) {
        return { ...prev, [contentId]: true };
      }
      const next = { ...prev };
      delete next[contentId];
      return next;
    });
  };

  const applyQuickEdit = async (
    row: ModerationQueueItem,
    patch: QuickEditPatchInput,
  ) => {
    setErrorMsg(null);
    setRowSaving(row.item.id, true);
    try {
      const result = await appContainer.moderationDeskService.quickEditContent(
        row.item.id,
        currentUser,
        patch,
      );
      if (!result.ok || !result.data) {
        setErrorMsg(t((result.messageKey || 'admin.moderation46.error.invalidInput') as ResourceKey));
        return;
      }
      if (result.data.previousVersionId) {
        setUndoToast({
          contentId: row.item.id,
          contentTitle: row.item.title,
          previousVersionId: result.data.previousVersionId,
          changeNote: result.data.changeNote,
        });
      }
      await loadQueue();
    } finally {
      setRowSaving(row.item.id, false);
    }
  };

  const handleToggleAgeGroup = (
    row: ModerationQueueItem,
    targetKey: CanonicalAgeGroupKey,
  ) => {
    const exists = row.ageGroupKeys.includes(targetKey);
    if (exists && row.ageGroupKeys.length <= 1) {
      setErrorMsg(t('admin.moderation46.error.ageGroupRequired'));
      return;
    }
    const nextKeys = exists
      ? row.ageGroupKeys.filter((k) => k !== targetKey)
      : [...row.ageGroupKeys, targetKey];
    void applyQuickEdit(row, { ageGroupKeys: nextKeys });
  };

  const handleMarkReviewed = async (
    row: ModerationQueueItem,
    extendReviewDueMonths?: number,
  ) => {
    setErrorMsg(null);
    setRowSaving(row.item.id, true);
    try {
      const result = await appContainer.moderationDeskService.markContentReviewed(
        row.item.id,
        currentUser,
        extendReviewDueMonths ? { extendReviewDueMonths } : undefined,
      );
      if (!result.ok || !result.data) {
        setErrorMsg(t((result.messageKey || 'admin.moderation46.error.invalidInput') as ResourceKey));
        return;
      }
      if (result.data.previousVersionId) {
        setUndoToast({
          contentId: row.item.id,
          contentTitle: row.item.title,
          previousVersionId: result.data.previousVersionId,
          changeNote: result.data.changeNote,
        });
      }
      await loadQueue();
    } finally {
      setRowSaving(row.item.id, false);
    }
  };

  const handleUndoToast = async () => {
    if (!undoToast || undoing) return;
    setUndoing(true);
    setErrorMsg(null);
    try {
      const result = await appContainer.moderationDeskService.rollbackQuickEdit(
        undoToast.contentId,
        undoToast.previousVersionId,
        currentUser,
      );
      if (!result.ok) {
        setErrorMsg(t((result.messageKey || 'admin.moderation46.error.invalidInput') as ResourceKey));
        return;
      }
      setUndoToast(null);
      await loadQueue();
    } finally {
      setUndoing(false);
    }
  };

  const openPollModal = async (row: ModerationQueueItem) => {
    setPollModalRow(row);
    setPollModalLoading(true);
    try {
      const res = await appContainer.pollService.listPollResponsesAsync(currentUser, {
        contentId: String(row.item.id),
        page: 1,
        pageSize: 50,
      });
      setPollModalResponses(res.ok && res.data ? res.data.items : []);
    } finally {
      setPollModalLoading(false);
    }
  };

  const handleMarkPollResponseInModal = async (responseId: string, nextReviewed: boolean) => {
    await appContainer.pollService.markResponseReviewedAsync(
      currentUser,
      responseId,
      nextReviewed,
    );
    if (pollModalRow) {
      const res = await appContainer.pollService.listPollResponsesAsync(currentUser, {
        contentId: String(pollModalRow.item.id),
        page: 1,
        pageSize: 50,
      });
      setPollModalResponses(res.ok && res.data ? res.data.items : []);
    }
    await loadQueue();
  };

  const openRevisionsModal = async (row: ModerationQueueItem) => {
    setRevModalRow(row);
    setRevisionsLoading(true);
    try {
      const res = await appContainer.contentRevisionService.listRevisionsForContentAsync(
        currentUser,
        row.item.id,
      );
      setRevisions(res.ok && res.data ? res.data : []);
    } finally {
      setRevisionsLoading(false);
    }
  };

  const handleRollbackFromModal = async (versionId: number) => {
    if (!revModalRow || rollingBackId) return;
    setRollingBackId(versionId);
    setErrorMsg(null);
    try {
      const res = await appContainer.moderationDeskService.rollbackQuickEdit(
        revModalRow.item.id,
        versionId,
        currentUser,
      );
      if (!res.ok) {
        setErrorMsg(t((res.messageKey || 'admin.moderation46.error.invalidInput') as ResourceKey));
        return;
      }
      setRevModalRow(null);
      await loadQueue();
    } finally {
      setRollingBackId(null);
    }
  };

  const handleConfirmTrash = async () => {
    if (!trashModalRow || trashing) return;
    setTrashing(true);
    setErrorMsg(null);
    try {
      const res = await appContainer.trashService.softDeleteContent(
        trashModalRow.item.id,
        currentUser,
        { reason: trashReason.trim() || undefined },
      );
      if (!res.ok) {
        setErrorMsg(t((res.messageKey || 'admin.moderation46.error.invalidInput') as ResourceKey));
        return;
      }
      setTrashModalRow(null);
      setTrashReason('');
      await loadQueue();
    } finally {
      setTrashing(false);
    }
  };

  const resetFilters = () => {
    setSearchInput('');
    setSearchQuery('');
    setFormatFilter('all');
    setStatusFilter('all');
    setAgeFilter('all');
    setInternationalFilter('all');
    setGenderFilter('all');
    setImpactFilter('all');
    setPage(1);
  };

  const presetTabs: Array<{ id: ModerationPresetTab; labelKey: ResourceKey; count: number }> = [
    {
      id: 'all',
      labelKey: 'admin.moderation46.preset.all',
      count: queueData?.presetCounts.all ?? 0,
    },
    {
      id: 'review_due',
      labelKey: 'admin.moderation46.preset.reviewDue',
      count: queueData?.presetCounts.review_due ?? 0,
    },
    {
      id: 'duplicate_flagged',
      labelKey: 'admin.moderation46.preset.duplicateFlagged',
      count: queueData?.presetCounts.duplicate_flagged ?? 0,
    },
    {
      id: 'poll_feedback',
      labelKey: 'admin.moderation46.preset.pollFeedback',
      count: queueData?.presetCounts.poll_feedback ?? 0,
    },
    {
      id: 'unreviewed',
      labelKey: 'admin.moderation46.preset.unreviewed',
      count: queueData?.presetCounts.unreviewed ?? 0,
    },
  ];

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    formatFilter !== 'all' ||
    statusFilter !== 'all' ||
    ageFilter !== 'all' ||
    internationalFilter !== 'all' ||
    genderFilter !== 'all' ||
    impactFilter !== 'all';

  return (
    <AdminLayout currentRoute={currentRoute}>
      <div className="space-y-5">
        {/* Header */}
        <header className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
              {t('admin.moderation46.title')}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {t('admin.moderation46.subtitle')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {queueData && queueData.trashedCount > 0 && (
              <button
                type="button"
                onClick={() => navigateToHash('/admin/content')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white tabular-nums"
              >
                <Trash2 className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                <span>
                  {t('admin.moderation46.trashedLink', {
                    count: formatNumber(queueData.trashedCount),
                  })}
                </span>
              </button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigateToHash('/admin/polls')}
              startIcon={<Vote className="w-4 h-4" />}
            >
              {t('admin.nav.polls')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void loadQueue()}
              startIcon={<RefreshCw className="w-4 h-4" />}
            >
              {t('admin.polls46.refresh')}
            </Button>
          </div>
        </header>

        {/* Segmented Preset Tabs */}
        <div
          role="tablist"
          aria-label={t('admin.moderation46.presetsAriaLabel')}
          className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-3"
        >
          {presetTabs.map((tab) => {
            const active = preset === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setPreset(tab.id);
                  setPage(1);
                }}
                className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs sm:text-sm font-medium transition-colors border ${
                  active
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <span>{t(tab.labelKey)}</span>
                <span
                  className={`text-xs tabular-nums ${
                    active ? 'text-emerald-100' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  ({formatNumber(tab.count)})
                </span>
              </button>
            );
          })}
        </div>

        {/* Combined Filter Bar */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="relative sm:col-span-2 lg:col-span-1">
              <Search
                className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={t('admin.moderation46.filter.searchPlaceholder')}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-950 ps-9 pe-3 py-1.5 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <select
              aria-label={t('admin.moderation46.filter.format')}
              value={formatFilter}
              onChange={(e) => {
                setFormatFilter(e.target.value as 'all' | ContentFormat);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs sm:text-sm text-slate-800 dark:text-slate-100"
            >
              <option value="all">{t('admin.moderation46.filter.allFormats')}</option>
              {CONTENT_FORMATS.map((fmt) => (
                <option key={fmt} value={fmt}>
                  {t(getFormatLabelKey(fmt))}
                </option>
              ))}
            </select>

            <select
              aria-label={t('admin.moderation46.filter.status')}
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'all' | ContentStatus);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs sm:text-sm text-slate-800 dark:text-slate-100"
            >
              <option value="all">{t('admin.moderation46.filter.allStatuses')}</option>
              <option value={ContentStatus.Published}>
                {t('admin.moderation46.status.published')}
              </option>
              <option value={ContentStatus.Draft}>
                {t('admin.moderation46.status.draft')}
              </option>
              <option value={ContentStatus.Archived}>
                {t('admin.moderation46.status.archived')}
              </option>
            </select>

            <select
              aria-label={t('admin.moderation46.filter.ageGroup')}
              value={ageFilter}
              onChange={(e) => {
                setAgeFilter(e.target.value as 'all' | CanonicalAgeGroupKey);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs sm:text-sm text-slate-800 dark:text-slate-100"
            >
              <option value="all">{t('admin.moderation46.filter.allAges')}</option>
              {CANONICAL_AGE_GROUP_KEYS.map((key) => (
                <option key={key} value={key}>
                  {t(getAgeLabelKey(key))}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label={t('admin.moderation46.filter.international')}
              value={internationalFilter}
              onChange={(e) => {
                setInternationalFilter(e.target.value as 'all' | 'yes' | 'no');
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-100"
            >
              <option value="all">{t('admin.moderation46.filter.allInternational')}</option>
              <option value="yes">{t('admin.moderation46.filter.onlyInternational')}</option>
              <option value="no">{t('admin.moderation46.filter.onlyDomestic')}</option>
            </select>

            <select
              aria-label={t('admin.moderation46.filter.gender')}
              value={genderFilter}
              onChange={(e) => {
                setGenderFilter(e.target.value as 'all' | TargetGender);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-100"
            >
              <option value="all">{t('admin.moderation46.filter.allGenders')}</option>
              <option value="male">{t('admin.moderation46.gender.male')}</option>
              <option value="female">{t('admin.moderation46.gender.female')}</option>
            </select>

            <select
              aria-label={t('admin.moderation46.filter.impact')}
              value={impactFilter}
              onChange={(e) => {
                setImpactFilter(e.target.value as 'all' | ContentImpactTier);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-100"
            >
              <option value="all">{t('admin.moderation46.filter.allImpact')}</option>
              <option value="nab">{t('admin.moderation46.impact.nab')}</option>
              <option value="normal">{t('admin.moderation46.impact.normal')}</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 px-2 py-1"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t('admin.moderation46.filter.reset')}</span>
              </button>
            )}

            <span className="ms-auto text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {t('admin.moderation46.resultCount', {
                count: formatNumber(queueData?.totalCount ?? 0),
              })}
            </span>
          </div>
        </section>

        {errorMsg && (
          <Alert variant="error" message={errorMsg} onDismiss={() => setErrorMsg(null)} />
        )}

        {/* Instant Undo Toast */}
        {undoToast && (
          <div
            role="status"
            className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/90 dark:bg-emerald-950/60 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2 text-xs sm:text-sm text-emerald-900 dark:text-emerald-200">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span>
                <strong>{undoToast.contentTitle}</strong> — {undoToast.changeNote}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={undoing}
                onClick={() => void handleUndoToast()}
                startIcon={<RotateCcw className="w-3.5 h-3.5" />}
              >
                {undoing ? t('admin.taxonomy.common.saving') : t('admin.moderation46.undoButton')}
              </Button>
              <button
                type="button"
                aria-label={t('admin.revisions.common.close')}
                onClick={() => setUndoToast(null)}
                className="p-1 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* High-Density Moderation Queue Rows */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {loading ? (
            <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              {t('admin.polls46.loading')}
            </div>
          ) : !queueData || queueData.items.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              {t('admin.moderation46.emptyQueue')}
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {queueData.items.map((row) => {
                const { item, pollSummary } = row;
                const isSaving = Boolean(savingMap[item.id]);

                return (
                  <article
                    key={item.id}
                    className={`p-4 space-y-3 transition-opacity ${
                      isSaving ? 'opacity-70' : ''
                    }`}
                  >
                    {/* Top Line: Identity + Review Status + Poll Summary + Actions */}
                    <div className="flex flex-col xl:flex-row xl:items-start xl:justify-between gap-3">
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="text-xs font-mono text-slate-400 tabular-nums">
                            #{item.id}
                          </span>
                          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                            {item.title}
                          </h2>
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            · {t(getFormatLabelKey(item.format))}
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            · {t(getStatusLabelKey(item.status))}
                          </span>
                          {row.hasDuplicateFlag && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400">
                              · <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                              {t('admin.moderation46.duplicateBadge')}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {item.reviewDueDate && (
                            <span
                              className={`inline-flex items-center gap-1 ${
                                row.isReviewOverdue
                                  ? 'text-rose-700 dark:text-rose-400 font-semibold'
                                  : row.isReviewDue
                                    ? 'text-amber-700 dark:text-amber-400 font-medium'
                                    : ''
                              }`}
                            >
                              <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" />
                              {t('admin.moderation46.reviewDueLabel')}:{' '}
                              {formatJalaliDatePersian(item.reviewDueDate)}
                            </span>
                          )}
                          <span>
                            {item.lastReviewedAt
                              ? `${t('admin.moderation46.lastReviewed')}: ${formatDateTime(
                                  item.lastReviewedAt,
                                )}${item.lastReviewedBy ? ` (${item.lastReviewedBy})` : ''}`
                              : t('admin.moderation46.neverReviewed')}
                          </span>
                        </div>
                      </div>

                      {/* Row Utilities: Poll Summary + Revisions + Edit + Trash */}
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {pollSummary.totalResponses > 0 && (
                          <button
                            type="button"
                            onClick={() => void openPollModal(row)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200 hover:border-emerald-500 tabular-nums"
                          >
                            <MessageSquareText className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                            <span>
                              {t('admin.moderation46.pollCompact', {
                                yes: formatNumber(pollSummary.yesCount),
                                no: formatNumber(pollSummary.noCount),
                                desc: formatNumber(pollSummary.descriptiveCount),
                              })}
                            </span>
                            {pollSummary.unreviewedCount > 0 && (
                              <span className="font-bold text-amber-700 dark:text-amber-400">
                                ({formatNumber(pollSummary.unreviewedCount)})
                              </span>
                            )}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => void openRevisionsModal(row)}
                          title={t('admin.moderation46.historyButton')}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:border-slate-400"
                        >
                          <History className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{t('admin.moderation46.historyButton')}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => navigateToHash(`/admin/content/edit/${item.id}`)}
                          title={t('admin.moderation46.fullEditButton')}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:border-slate-400"
                        >
                          <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{t('admin.moderation46.fullEditButton')}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setTrashModalRow(row);
                            setTrashReason('');
                          }}
                          title={t('admin.moderation46.trashButton')}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:border-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span className="sr-only">{t('admin.moderation46.trashButton')}</span>
                        </button>
                      </div>
                    </div>

                    {/* Quick-Edit Controls Strip */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {/* International Toggle */}
                      <button
                        type="button"
                        disabled={isSaving}
                        aria-pressed={row.isInternational}
                        onClick={() =>
                          void applyQuickEdit(row, {
                            isInternational: !row.isInternational,
                          })
                        }
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                          row.isInternational
                            ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:border-slate-400'
                        }`}
                      >
                        <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{t('admin.moderation46.control.international')}</span>
                      </button>

                      {/* Impact Tier Toggle (ناب / معمولی) */}
                      <button
                        type="button"
                        disabled={isSaving}
                        aria-pressed={row.impactTier === 'nab'}
                        onClick={() =>
                          void applyQuickEdit(row, {
                            impactTier: row.impactTier === 'nab' ? 'normal' : 'nab',
                          })
                        }
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                          row.impactTier === 'nab'
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-emerald-500'
                        }`}
                      >
                        <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {row.impactTier === 'nab'
                            ? t('admin.moderation46.impact.nab')
                            : t('admin.moderation46.impact.normal')}
                        </span>
                      </button>

                      {/* Audience Level Toggle (نخبگانی / عمومی) */}
                      <button
                        type="button"
                        disabled={isSaving}
                        aria-pressed={row.audienceLevel === 'elite'}
                        onClick={() =>
                          void applyQuickEdit(row, {
                            audienceLevel: row.audienceLevel === 'elite' ? 'public' : 'elite',
                          })
                        }
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                          row.audienceLevel === 'elite'
                            ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-800 dark:text-indigo-300'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:border-slate-400'
                        }`}
                      >
                        <span>
                          {row.audienceLevel === 'elite'
                            ? t('admin.moderation46.audience.elite')
                            : t('admin.moderation46.audience.public')}
                        </span>
                      </button>

                      {/* Target Gender Selector */}
                      <select
                        aria-label={t('admin.moderation46.control.gender')}
                        disabled={isSaving}
                        value={row.targetGender}
                        onChange={(e) =>
                          void applyQuickEdit(row, {
                            targetGender: e.target.value as TargetGender,
                          })
                        }
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs text-slate-800 dark:text-slate-200"
                      >
                        <option value="all">{t('admin.moderation46.gender.all')}</option>
                        <option value="male">{t('admin.moderation46.gender.male')}</option>
                        <option value="female">{t('admin.moderation46.gender.female')}</option>
                      </select>

                      {/* Canonical 3 Age Groups Multi-Select */}
                      <div
                        className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden divide-x divide-x-reverse divide-slate-200 dark:divide-slate-700"
                        role="group"
                        aria-label={t('admin.moderation46.control.ageGroups')}
                      >
                        {CANONICAL_AGE_GROUP_KEYS.map((ageKey) => {
                          const selected = row.ageGroupKeys.includes(ageKey);
                          return (
                            <button
                              key={ageKey}
                              type="button"
                              disabled={isSaving}
                              aria-pressed={selected}
                              onClick={() => handleToggleAgeGroup(row, ageKey)}
                              className={`px-2.5 py-1 text-xs font-medium transition-colors ${
                                selected
                                  ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                                  : 'bg-white dark:bg-slate-950 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-900'
                              }`}
                            >
                              {t(getAgeLabelKey(ageKey))}
                            </button>
                          );
                        })}
                      </div>

                      {/* Mark Reviewed Button (+ optional explicit 6-month extend for due items) */}
                      <div className="ms-auto flex flex-wrap items-center gap-1.5">
                        <Button
                          variant={row.isUnreviewed ? 'primary' : 'outline'}
                          size="sm"
                          disabled={isSaving}
                          onClick={() => void handleMarkReviewed(row)}
                          startIcon={<Check className="w-3.5 h-3.5" />}
                        >
                          {t('admin.moderation46.markReviewedButton')}
                        </Button>
                        {row.isReviewDue && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={isSaving}
                            onClick={() => void handleMarkReviewed(row, 6)}
                            startIcon={<CalendarClock className="w-3.5 h-3.5" />}
                          >
                            {t('admin.moderation46.extendSixMonthsButton')}
                          </Button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {queueData && queueData.totalPages > 1 && (
            <div className="p-4 border-t border-slate-200 dark:border-slate-800">
              <Pagination
                currentPage={queueData.page}
                totalPages={queueData.totalPages}
                onPageChange={(nextPage) => setPage(nextPage)}
              />
            </div>
          )}
        </section>
      </div>

      {/* Content Advisory Poll Responses Modal */}
      <Modal
        open={Boolean(pollModalRow)}
        onClose={() => setPollModalRow(null)}
        title={
          pollModalRow
            ? t('admin.moderation46.pollModal.title', { title: pollModalRow.item.title })
            : ''
        }
        maxWidthClass="max-w-2xl"
      >
        {pollModalLoading ? (
          <p className="py-6 text-center text-sm text-slate-500">
            {t('admin.polls46.loading')}
          </p>
        ) : pollModalResponses.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">
            {t('admin.polls46.emptyResponses')}
          </p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[60vh] overflow-y-auto">
            {pollModalResponses.map((row) => (
              <div
                key={row.response.id}
                className="py-3 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5"
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {row.pollTitle} ·{' '}
                    <span className="tabular-nums">
                      {formatDateTime(row.response.createdAt)}
                    </span>
                  </p>
                  {row.pollType === 'yes_no' && row.response.choice ? (
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {row.response.choice === 'yes'
                        ? t('polls46.defaultYesLabel')
                        : t('polls46.defaultNoLabel')}
                    </p>
                  ) : (
                    <p className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words">
                      {row.response.text ?? ''}
                    </p>
                  )}
                </div>
                <Button
                  variant={row.response.isReviewedByAdmin ? 'outline' : 'primary'}
                  size="sm"
                  onClick={() =>
                    void handleMarkPollResponseInModal(
                      row.response.id,
                      !row.response.isReviewedByAdmin,
                    )
                  }
                  startIcon={<Check className="w-3.5 h-3.5" />}
                >
                  {row.response.isReviewedByAdmin
                    ? t('admin.polls46.reviewedLabel')
                    : t('admin.polls46.markReviewed')}
                </Button>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* Stage 36 Revision History & 1-Click Rollback Modal */}
      <Modal
        open={Boolean(revModalRow)}
        onClose={() => !rollingBackId && setRevModalRow(null)}
        title={
          revModalRow
            ? t('admin.moderation46.historyModal.title', { title: revModalRow.item.title })
            : ''
        }
        maxWidthClass="max-w-2xl"
      >
        {revisionsLoading ? (
          <p className="py-6 text-center text-sm text-slate-500">
            {t('admin.polls46.loading')}
          </p>
        ) : revisions.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">
            {t('admin.moderation46.historyModal.empty')}
          </p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[60vh] overflow-y-auto">
            {revisions.map((rev, index) => (
              <div
                key={rev.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
              >
                <div className="space-y-0.5 min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    v{formatNumber(rev.versionNumber)} · {rev.actorDisplayName}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {rev.changeNote || rev.eventType} ·{' '}
                    <span className="tabular-nums">{formatDateTime(rev.createdAt)}</span>
                  </p>
                </div>
                {index > 0 ? (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={rollingBackId !== null}
                    onClick={() => void handleRollbackFromModal(rev.id)}
                    startIcon={<RotateCcw className="w-3.5 h-3.5" />}
                  >
                    {rollingBackId === rev.id
                      ? t('admin.taxonomy.common.saving')
                      : t('admin.moderation46.historyModal.restoreButton')}
                  </Button>
                ) : (
                  <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    {t('admin.moderation46.historyModal.latestLabel')}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* Manual Move to 30-Day Trash Confirmation Modal */}
      <Modal
        open={Boolean(trashModalRow)}
        onClose={() => !trashing && setTrashModalRow(null)}
        title={t('admin.moderation46.trashModal.title')}
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={trashing}
              onClick={() => setTrashModalRow(null)}
            >
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              size="sm"
              disabled={trashing}
              onClick={() => void handleConfirmTrash()}
              startIcon={<Trash2 className="w-3.5 h-3.5" />}
            >
              {trashing
                ? t('admin.taxonomy.common.saving')
                : t('admin.moderation46.trashModal.confirm')}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            {trashModalRow
              ? t('admin.moderation46.trashModal.description', {
                  title: trashModalRow.item.title,
                })
              : ''}
          </p>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('admin.moderation46.trashModal.reasonLabel')}
            </label>
            <input
              type="text"
              value={trashReason}
              onChange={(e) => setTrashReason(e.target.value)}
              placeholder={t('admin.moderation46.trashModal.reasonPlaceholder')}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>
      </Modal>
    </AdminLayout>
  );
}
