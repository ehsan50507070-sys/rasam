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
        <header className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-[var(--color-border)]">
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-bold text-[var(--color-text)]">
              {t('admin.moderation46.title')}
            </h1>
            <p className="text-sm text-[var(--color-muted)]">
              {t('admin.moderation46.subtitle')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {queueData && queueData.trashedCount > 0 && (
              <button
                type="button"
                onClick={() => navigateToHash('/admin/content')}
                className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] px-3 py-1.5 text-xs font-medium text-[var(--color-muted)] hover:text-[var(--color-text)] hover:border-[var(--color-border-strong)] transition-colors tabular-nums-strict"
              >
                <Trash2 className="w-3.5 h-3.5 text-[var(--color-muted)]" aria-hidden="true" />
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
          className="flex flex-wrap items-center gap-1.5 border-b border-[var(--color-border)] pb-3"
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
                className={`inline-flex items-center gap-2 rounded-[var(--radius-control)] px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors border whitespace-nowrap ${
                  active
                    ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent shadow-xs'
                    : 'bg-[var(--color-surface)] text-[var(--color-text)] border-[var(--color-border)] hover:bg-[var(--color-surface-alt)] hover:border-[var(--color-border-strong)]'
                }`}
              >
                <span>{t(tab.labelKey)}</span>
                <span
                  className={`text-xs tabular-nums-strict ${
                    active ? 'opacity-85' : 'text-[var(--color-muted)]'
                  }`}
                >
                  ({formatNumber(tab.count)})
                </span>
              </button>
            );
          })}
        </div>

        {/* Combined Filter Bar */}
        <section className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-card)] p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative sm:col-span-2 lg:col-span-1">
              <Search
                className="w-4 h-4 text-[var(--color-muted)] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={t('admin.moderation46.filter.searchPlaceholder')}
                className="w-full min-h-[40px] rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] ps-9 pe-3 py-2 text-sm text-[var(--color-text)] placeholder:text-[var(--color-muted)]"
              />
            </div>

            <select
              aria-label={t('admin.moderation46.filter.format')}
              value={formatFilter}
              onChange={(e) => {
                setFormatFilter(e.target.value as 'all' | ContentFormat);
                setPage(1);
              }}
              className="min-h-[40px] rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2 text-xs sm:text-sm text-[var(--color-text)]"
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
              className="min-h-[40px] rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2 text-xs sm:text-sm text-[var(--color-text)]"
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
              className="min-h-[40px] rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2 text-xs sm:text-sm text-[var(--color-text)]"
            >
              <option value="all">{t('admin.moderation46.filter.allAges')}</option>
              {CANONICAL_AGE_GROUP_KEYS.map((key) => (
                <option key={key} value={key}>
                  {t(getAgeLabelKey(key))}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <select
              aria-label={t('admin.moderation46.filter.international')}
              value={internationalFilter}
              onChange={(e) => {
                setInternationalFilter(e.target.value as 'all' | 'yes' | 'no');
                setPage(1);
              }}
              className="min-h-[36px] rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-1.5 text-xs text-[var(--color-text)]"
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
              className="min-h-[36px] rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-1.5 text-xs text-[var(--color-text)]"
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
              className="min-h-[36px] rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-1.5 text-xs text-[var(--color-text)]"
            >
              <option value="all">{t('admin.moderation46.filter.allImpact')}</option>
              <option value="nab">{t('admin.moderation46.impact.nab')}</option>
              <option value="normal">{t('admin.moderation46.impact.normal')}</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-muted)] hover:text-[var(--color-error-text)] transition-colors px-2 py-1"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t('admin.moderation46.filter.reset')}</span>
              </button>
            )}

            <span className="ms-auto text-xs text-[var(--color-muted)] tabular-nums-strict">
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
            className="rounded-[var(--radius-card)] border border-[var(--color-success-border)] bg-[var(--color-success-bg)] px-4 py-3 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2 text-xs sm:text-sm text-[var(--color-success-text)]">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[var(--color-success-text)]" aria-hidden="true" />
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
                className="p-1 text-[var(--color-success-text)] opacity-80 hover:opacity-100 transition-opacity"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* High-Density Moderation Queue Rows */}
        <section className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-card)] overflow-hidden">
          {loading ? (
            <div className="p-10 text-center text-sm text-[var(--color-muted)]">
              {t('admin.polls46.loading')}
            </div>
          ) : !queueData || queueData.items.length === 0 ? (
            <div className="p-10 text-center text-sm text-[var(--color-muted)]">
              {t('admin.moderation46.emptyQueue')}
            </div>
          ) : (
            <div className="divide-y divide-[var(--color-border)]">
              {queueData.items.map((row) => {
                const { item, pollSummary } = row;
                const isSaving = Boolean(savingMap[item.id]);

                return (
                  <article
                    key={item.id}
                    className={`p-4 space-y-3 hover:bg-[var(--color-surface-alt)]/50 transition-colors ${
                      isSaving ? 'opacity-70' : ''
                    }`}
                  >
                    {/* Top Line: Identity + Review Status + Poll Summary + Actions */}
                    <div className="flex flex-col xl:flex-row xl:items-start xl:justify-between gap-3">
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="text-xs font-mono text-[var(--color-muted)] tabular-nums-strict">
                            #{item.id}
                          </span>
                          <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
                            {item.title}
                          </h2>
                          <span className="text-xs text-[var(--color-muted)]">
                            · {t(getFormatLabelKey(item.format))}
                          </span>
                          <span className="text-xs text-[var(--color-muted)]">
                            · {t(getStatusLabelKey(item.status))}
                          </span>
                          {row.hasDuplicateFlag && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-warning-text)]">
                              · <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                              {t('admin.moderation46.duplicateBadge')}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--color-muted)] tabular-nums-strict">
                          {item.reviewDueDate && (
                            <span
                              className={`inline-flex items-center gap-1 ${
                                row.isReviewOverdue
                                  ? 'text-[var(--color-error-text)] font-semibold'
                                  : row.isReviewDue
                                    ? 'text-[var(--color-warning-text)] font-medium'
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
                            className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] px-2.5 py-1.5 text-xs text-[var(--color-text)] hover:border-[var(--color-primary)] transition-colors tabular-nums-strict"
                          >
                            <MessageSquareText className="w-3.5 h-3.5 text-[var(--color-primary)]" aria-hidden="true" />
                            <span>
                              {t('admin.moderation46.pollCompact', {
                                yes: formatNumber(pollSummary.yesCount),
                                no: formatNumber(pollSummary.noCount),
                                desc: formatNumber(pollSummary.descriptiveCount),
                              })}
                            </span>
                            {pollSummary.unreviewedCount > 0 && (
                              <span className="font-bold text-[var(--color-warning-text)]">
                                ({formatNumber(pollSummary.unreviewedCount)})
                              </span>
                            )}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => void openRevisionsModal(row)}
                          title={t('admin.moderation46.historyButton')}
                          className="inline-flex items-center gap-1 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-text)] hover:border-[var(--color-primary)] hover:bg-[var(--color-surface-alt)] transition-colors"
                        >
                          <History className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{t('admin.moderation46.historyButton')}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => navigateToHash(`/admin/content/edit/${item.id}`)}
                          title={t('admin.moderation46.fullEditButton')}
                          className="inline-flex items-center gap-1 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-text)] hover:border-[var(--color-primary)] hover:bg-[var(--color-surface-alt)] transition-colors"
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
                          className="inline-flex items-center gap-1 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1.5 text-xs font-medium text-[var(--color-error-text)] hover:border-[var(--color-error-border)] hover:bg-[var(--color-error-bg)] transition-colors"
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
                        className={`inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border px-2.5 py-1 text-xs font-medium transition-colors ${
                          row.isInternational
                            ? 'border-[var(--color-info-border)] bg-[var(--color-info-bg)] text-[var(--color-info-text)]'
                            : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-muted)] hover:border-[var(--color-border-strong)] hover:text-[var(--color-text)]'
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
                        className={`inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border px-2.5 py-1 text-xs font-semibold transition-colors ${
                          row.impactTier === 'nab'
                            ? 'border-transparent bg-[var(--color-primary-button)] text-[var(--color-on-primary)]'
                            : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:border-[var(--color-primary)]'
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
                        className={`inline-flex items-center gap-1 rounded-[var(--radius-control)] border px-2.5 py-1 text-xs font-medium transition-colors ${
                          row.audienceLevel === 'elite'
                            ? 'border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] text-[var(--color-warning-text)]'
                            : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-muted)] hover:border-[var(--color-border-strong)] hover:text-[var(--color-text)]'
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
                        className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1 text-xs text-[var(--color-text)]"
                      >
                        <option value="all">{t('admin.moderation46.gender.all')}</option>
                        <option value="male">{t('admin.moderation46.gender.male')}</option>
                        <option value="female">{t('admin.moderation46.gender.female')}</option>
                      </select>

                      {/* Canonical 3 Age Groups Multi-Select */}
                      <div
                        className="inline-flex items-center rounded-[var(--radius-control)] border border-[var(--color-border)] overflow-hidden divide-x divide-x-reverse divide-[var(--color-border)]"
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
                                  ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)]'
                                  : 'bg-[var(--color-surface)] text-[var(--color-muted)] hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)]'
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
            <div className="p-4 border-t border-[var(--color-border)]">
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
          <p className="py-6 text-center text-sm text-[var(--color-muted)]">
            {t('admin.polls46.loading')}
          </p>
        ) : pollModalResponses.length === 0 ? (
          <p className="py-6 text-center text-sm text-[var(--color-muted)]">
            {t('admin.polls46.emptyResponses')}
          </p>
        ) : (
          <div className="divide-y divide-[var(--color-border)] max-h-[60vh] overflow-y-auto">
            {pollModalResponses.map((row) => (
              <div
                key={row.response.id}
                className="py-3 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5"
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <p className="text-xs text-[var(--color-muted)]">
                    {row.pollTitle} ·{' '}
                    <span className="tabular-nums-strict">
                      {formatDateTime(row.response.createdAt)}
                    </span>
                  </p>
                  {row.pollType === 'yes_no' && row.response.choice ? (
                    <p className="text-sm font-semibold text-[var(--color-text)]">
                      {row.response.choice === 'yes'
                        ? t('polls46.defaultYesLabel')
                        : t('polls46.defaultNoLabel')}
                    </p>
                  ) : (
                    <p className="text-sm text-[var(--color-text)] whitespace-pre-wrap break-words">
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
          <p className="py-6 text-center text-sm text-[var(--color-muted)]">
            {t('admin.polls46.loading')}
          </p>
        ) : revisions.length === 0 ? (
          <p className="py-6 text-center text-sm text-[var(--color-muted)]">
            {t('admin.moderation46.historyModal.empty')}
          </p>
        ) : (
          <div className="divide-y divide-[var(--color-border)] max-h-[60vh] overflow-y-auto">
            {revisions.map((rev, index) => (
              <div
                key={rev.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
              >
                <div className="space-y-0.5 min-w-0">
                  <p className="text-sm font-semibold text-[var(--color-text)] tabular-nums-strict">
                    v{formatNumber(rev.versionNumber)} · {rev.actorDisplayName}
                  </p>
                  <p className="text-xs text-[var(--color-muted)]">
                    {rev.changeNote || rev.eventType} ·{' '}
                    <span className="tabular-nums-strict">{formatDateTime(rev.createdAt)}</span>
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
                  <span className="text-xs font-medium text-[var(--color-success-text)]">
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
          <p className="text-sm text-[var(--color-text)] leading-relaxed">
            {trashModalRow
              ? t('admin.moderation46.trashModal.description', {
                  title: trashModalRow.item.title,
                })
              : ''}
          </p>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-[var(--color-text)]">
              {t('admin.moderation46.trashModal.reasonLabel')}
            </label>
            <input
              type="text"
              value={trashReason}
              onChange={(e) => setTrashReason(e.target.value)}
              placeholder={t('admin.moderation46.trashModal.reasonPlaceholder')}
              className="w-full rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-text)] placeholder:text-[var(--color-muted)]"
            />
          </div>
        </div>
      </Modal>
    </AdminLayout>
  );
}
