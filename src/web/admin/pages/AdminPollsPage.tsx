import {
  Check,
  Download,
  Edit3,
  ExternalLink,
  Filter,
  Info,
  MessageSquareText,
  Plus,
  Power,
  RefreshCw,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CONTENT_FORMATS,
  isContentSoftDeleted,
  type ContentFormat,
  type ContentItem,
} from '../../../core/domain/content';
import {
  POLL_LABEL_MAX_LENGTH,
  POLL_PLACEHOLDER_MAX_LENGTH,
  POLL_QUESTION_MAX_LENGTH,
  POLL_TITLE_MAX_LENGTH,
  type AdvisoryPoll,
  type PollScope,
  type PollType,
} from '../../../core/domain/polls';
import type {
  AdminPollListItem,
  AdminPollResponsePage,
  UpsertPollInput,
} from '../../../core/services/pollService';
import { useAuth } from '../../auth/AuthContext';
import { Alert, Button, Modal, Pagination } from '../../components/ui';
import type { ResourceKey } from '../../resources/fa';
import { formatDateTime, formatNumber } from '../../resources/formatters';
import { t } from '../../resources/i18n';
import { navigateToHash } from '../../router/HashRouter';
import { appContainer } from '../../services/appContainer';
import { AdminLayout } from '../AdminLayout';

export interface AdminPollsPageProps {
  currentRoute: string;
}

interface PollFormState {
  id: string | null;
  title: string;
  question: string;
  type: PollType;
  scope: PollScope;
  targetFormat: ContentFormat;
  targetContentId: string;
  yesLabel: string;
  noLabel: string;
  placeholder: string;
  sortOrder: string;
  isActive: boolean;
}

const DEFAULT_FORM_STATE: PollFormState = {
  id: null,
  title: '',
  question: '',
  type: 'yes_no',
  scope: 'all',
  targetFormat: 'Article',
  targetContentId: '',
  yesLabel: '',
  noLabel: '',
  placeholder: '',
  sortOrder: '0',
  isActive: true,
};

const RESPONSES_PAGE_SIZE = 20;

function formatLabelKey(format: ContentFormat): ResourceKey {
  return `content.format.${format}` as ResourceKey;
}

function triggerCsvDownload(csvContent: string, fileName: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function AdminPollsPage({ currentRoute }: AdminPollsPageProps) {
  const { currentUser } = useAuth();

  const [polls, setPolls] = useState<AdminPollListItem[]>([]);
  const [pollsLoading, setPollsLoading] = useState(true);
  const [responsesPage, setResponsesPage] = useState<AdminPollResponsePage | null>(null);
  const [responsesLoading, setResponsesLoading] = useState(true);

  const [selectedPollFilter, setSelectedPollFilter] = useState<string>('');
  const [onlyUnreviewed, setOnlyUnreviewed] = useState<boolean>(false);
  const [responsePageNum, setResponsePageNum] = useState<number>(1);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [formState, setFormState] = useState<PollFormState>(DEFAULT_FORM_STATE);
  const [formSaving, setFormSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [activeContents, setActiveContents] = useState<ContentItem[]>([]);
  const [contentPickerSearch, setContentPickerSearch] = useState('');
  const [togglingPollId, setTogglingPollId] = useState<string | null>(null);
  const [reviewingRespId, setReviewingRespId] = useState<string | null>(null);

  const loadPolls = useCallback(async () => {
    setPollsLoading(true);
    try {
      const result = await appContainer.pollService.listPollsForAdminAsync(currentUser);
      if (!result.ok || !result.data) {
        setErrorMsg(t((result.messageKey || 'polls46.error.invalidInput') as ResourceKey));
        return;
      }
      setPolls(result.data);
    } finally {
      setPollsLoading(false);
    }
  }, [currentUser]);

  const loadResponses = useCallback(async () => {
    setResponsesLoading(true);
    try {
      const result = await appContainer.pollService.listPollResponsesAsync(currentUser, {
        pollId: selectedPollFilter || undefined,
        onlyUnreviewed,
        page: responsePageNum,
        pageSize: RESPONSES_PAGE_SIZE,
      });
      if (!result.ok || !result.data) {
        setErrorMsg(t((result.messageKey || 'polls46.error.invalidInput') as ResourceKey));
        return;
      }
      setResponsesPage(result.data);
    } finally {
      setResponsesLoading(false);
    }
  }, [currentUser, selectedPollFilter, onlyUnreviewed, responsePageNum]);

  useEffect(() => {
    void loadPolls();
  }, [loadPolls]);

  useEffect(() => {
    void loadResponses();
  }, [loadResponses]);

  const loadSelectableContents = useCallback(async () => {
    const all = await appContainer.contentRepository.getAllContentItems();
    const active = all
      .filter((item) => !isContentSoftDeleted(item))
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    setActiveContents(active);
  }, []);

  const filteredContents = useMemo(() => {
    const q = contentPickerSearch.trim().toLowerCase();
    if (!q) {
      return activeContents.slice(0, 60);
    }
    return activeContents
      .filter(
        (c) =>
          c.title.toLowerCase().includes(q) ||
          c.slug.toLowerCase().includes(q) ||
          String(c.id).includes(q),
      )
      .slice(0, 60);
  }, [activeContents, contentPickerSearch]);

  const openCreateModal = () => {
    setFormState(DEFAULT_FORM_STATE);
    setFormError(null);
    setContentPickerSearch('');
    setFormOpen(true);
    void loadSelectableContents();
  };

  const openEditModal = (poll: AdvisoryPoll) => {
    setFormState({
      id: poll.id,
      title: poll.title,
      question: poll.question,
      type: poll.type,
      scope: poll.scope,
      targetFormat: poll.targetFormat ?? 'Article',
      targetContentId: poll.targetContentId ?? '',
      yesLabel: poll.yesLabel ?? '',
      noLabel: poll.noLabel ?? '',
      placeholder: poll.placeholder ?? '',
      sortOrder: String(poll.sortOrder ?? 0),
      isActive: poll.isActive,
    });
    setFormError(null);
    setContentPickerSearch('');
    setFormOpen(true);
    void loadSelectableContents();
  };

  const handleSaveForm = async () => {
    setFormError(null);
    const parsedOrder = Number.parseInt(formState.sortOrder, 10);
    const input: UpsertPollInput = {
      title: formState.title.trim(),
      question: formState.question.trim(),
      type: formState.type,
      scope: formState.scope,
      targetFormat: formState.scope === 'format' ? formState.targetFormat : undefined,
      targetContentId: formState.scope === 'content' ? formState.targetContentId.trim() : null,
      yesLabel: formState.type === 'yes_no' ? formState.yesLabel.trim() || null : null,
      noLabel: formState.type === 'yes_no' ? formState.noLabel.trim() || null : null,
      placeholder:
        formState.type === 'descriptive' ? formState.placeholder.trim() || null : null,
      sortOrder: Number.isFinite(parsedOrder) ? parsedOrder : 0,
      isActive: formState.isActive,
    };

    setFormSaving(true);
    try {
      const result = formState.id
        ? await appContainer.pollService.updatePollAsync(currentUser, formState.id, input)
        : await appContainer.pollService.createPollAsync(currentUser, input);

      if (!result.ok) {
        setFormError(t((result.messageKey || 'polls46.error.invalidInput') as ResourceKey));
        return;
      }

      setFormOpen(false);
      setNoticeMsg(
        formState.id
          ? t('admin.polls46.updatedNotice')
          : t('admin.polls46.createdNotice'),
      );
      await Promise.all([loadPolls(), loadResponses()]);
    } finally {
      setFormSaving(false);
    }
  };

  const handleToggleActive = async (poll: AdvisoryPoll) => {
    if (togglingPollId) return;
    setTogglingPollId(poll.id);
    setErrorMsg(null);
    try {
      const result = await appContainer.pollService.togglePollActiveAsync(
        currentUser,
        poll.id,
        !poll.isActive,
      );
      if (!result.ok) {
        setErrorMsg(t((result.messageKey || 'polls46.error.invalidInput') as ResourceKey));
        return;
      }
      setNoticeMsg(
        !poll.isActive
          ? t('admin.polls46.activatedNotice')
          : t('admin.polls46.deactivatedNotice'),
      );
      await loadPolls();
    } finally {
      setTogglingPollId(null);
    }
  };

  const handleToggleResponseReviewed = async (responseId: string, nextReviewed: boolean) => {
    if (reviewingRespId) return;
    setReviewingRespId(responseId);
    setErrorMsg(null);
    try {
      const result = await appContainer.pollService.markResponseReviewedAsync(
        currentUser,
        responseId,
        nextReviewed,
      );
      if (!result.ok) {
        setErrorMsg(t((result.messageKey || 'polls46.error.invalidInput') as ResourceKey));
        return;
      }
      await Promise.all([loadPolls(), loadResponses()]);
    } finally {
      setReviewingRespId(null);
    }
  };

  const handleExportCsv = async (pollId?: string) => {
    setErrorMsg(null);
    const result = await appContainer.pollService.exportPollResponsesCsvAsync(
      currentUser,
      pollId,
    );
    if (!result.ok || typeof result.data !== 'string') {
      setErrorMsg(t((result.messageKey || 'polls46.error.invalidInput') as ResourceKey));
      return;
    }
    const stamp = new Date().toISOString().slice(0, 10);
    const fileName = pollId
      ? `rassam-poll-${pollId}-${stamp}.csv`
      : `rassam-all-polls-${stamp}.csv`;
    triggerCsvDownload(result.data, fileName);
    setNoticeMsg(t('admin.polls46.csvExportedNotice'));
  };

  const totalUnreviewedCount = useMemo(
    () => polls.reduce((sum, item) => sum + item.stats.unreviewedCount, 0),
    [polls],
  );
  const totalResponsesCount = useMemo(
    () => polls.reduce((sum, item) => sum + item.stats.totalResponses, 0),
    [polls],
  );
  const activePollsCount = useMemo(
    () => polls.filter((item) => item.poll.isActive).length,
    [polls],
  );

  return (
    <AdminLayout currentRoute={currentRoute}>
      <div className="space-y-6">
        {/* Header */}
        <header className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-[var(--color-border)]">
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-bold text-[var(--color-text)]">
              {t('admin.polls46.title')}
            </h1>
            <p className="text-sm text-[var(--color-muted)]">
              {t('admin.polls46.subtitle')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigateToHash('/admin/moderation-desk')}
              startIcon={<SlidersHorizontal className="w-4 h-4" />}
            >
              {t('admin.nav.moderationDesk')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void handleExportCsv()}
              startIcon={<Download className="w-4 h-4" />}
            >
              {t('admin.polls46.exportAllCsv')}
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={openCreateModal}
              startIcon={<Plus className="w-4 h-4" />}
            >
              {t('admin.polls46.createButton')}
            </Button>
          </div>
        </header>

        {/* Advisory-Only Guardrail Notice */}
        <div className="rounded-xl border border-[var(--color-info-border)] bg-[var(--color-info-bg)] px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-[var(--color-info-text)]">
          <Info className="w-4 h-4 text-[var(--color-primary)] shrink-0 mt-0.5" aria-hidden="true" />
          <span>{t('admin.polls46.advisoryBanner')}</span>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-card)] px-4 py-3.5">
            <p className="text-xs font-medium text-[var(--color-muted)]">
              {t('admin.polls46.kpi.activePolls')}
            </p>
            <p className="mt-1 text-2xl font-bold text-[var(--color-text)] tabular-nums">
              {formatNumber(activePollsCount)}{' '}
              <span className="text-xs font-normal text-[var(--color-muted)]">
                / {formatNumber(polls.length)}
              </span>
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-card)] px-4 py-3.5">
            <p className="text-xs font-medium text-[var(--color-muted)]">
              {t('admin.polls46.kpi.totalResponses')}
            </p>
            <p className="mt-1 text-2xl font-bold text-[var(--color-text)] tabular-nums">
              {formatNumber(totalResponsesCount)}
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-card)] px-4 py-3.5">
            <p className="text-xs font-medium text-[var(--color-muted)]">
              {t('admin.polls46.kpi.unreviewed')}
            </p>
            <p className="mt-1 text-2xl font-bold text-[var(--color-warning-text)] tabular-nums">
              {formatNumber(totalUnreviewedCount)}
            </p>
          </div>
        </div>

        {errorMsg && (
          <Alert variant="error" message={errorMsg} onDismiss={() => setErrorMsg(null)} />
        )}
        {noticeMsg && (
          <Alert variant="success" message={noticeMsg} onDismiss={() => setNoticeMsg(null)} />
        )}

        {/* Polls Definitions Table */}
        <section className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-card)] overflow-hidden">
          <div className="px-4 py-3.5 border-b border-[var(--color-border)] flex items-center justify-between gap-2">
            <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
              {t('admin.polls46.pollsListTitle')}
            </h2>
            <button
              type="button"
              onClick={() => void Promise.all([loadPolls(), loadResponses()])}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-muted)] hover:text-[var(--color-primary)] transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t('admin.polls46.refresh')}</span>
            </button>
          </div>

          {pollsLoading ? (
            <div className="p-8 text-center text-sm text-[var(--color-muted)]">
              {t('admin.polls46.loading')}
            </div>
          ) : polls.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <MessageSquareText
                className="w-8 h-8 mx-auto text-[var(--color-muted)] opacity-60"
                aria-hidden="true"
              />
              <p className="text-sm text-[var(--color-muted)]">
                {t('admin.polls46.emptyPolls')}
              </p>
              <Button variant="primary" size="sm" onClick={openCreateModal}>
                {t('admin.polls46.createButton')}
              </Button>
            </div>
          ) : (
            <div className="divide-y divide-[var(--color-border)]">
              {polls.map(({ poll, stats, targetContentTitle }) => {
                const scopeSummary =
                  poll.scope === 'all'
                    ? t('admin.polls46.scope.all')
                    : poll.scope === 'format' && poll.targetFormat
                      ? `${t('admin.polls46.scope.format')}: ${t(formatLabelKey(poll.targetFormat))}`
                      : `${t('admin.polls46.scope.content')}: ${
                          targetContentTitle || `#${poll.targetContentId ?? ''}`
                        }`;

                return (
                  <div
                    key={poll.id}
                    className="p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 hover:bg-[var(--color-surface-alt)]/60 transition-colors"
                  >
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span
                          className={`inline-block w-2 h-2 rounded-full shrink-0 ${
                            poll.isActive ? 'bg-[var(--color-primary)]' : 'bg-[var(--color-border-strong)]'
                          }`}
                          aria-hidden="true"
                        />
                        <h3 className="text-sm font-bold text-[var(--color-text)]">
                          {poll.title}
                        </h3>
                        <span className="text-xs text-[var(--color-muted)]">
                          · {poll.isActive ? t('admin.polls46.statusActive') : t('admin.polls46.statusInactive')}
                        </span>
                        <span className="text-xs text-[var(--color-muted)]">
                          · {poll.type === 'yes_no' ? t('admin.polls46.type.yesNo') : t('admin.polls46.type.descriptive')}
                        </span>
                        <span className="text-xs text-[var(--color-muted)]">
                          · {scopeSummary}
                        </span>
                        <span className="text-xs text-[var(--color-muted)] tabular-nums">
                          · {t('admin.polls46.sortOrderShort')}: {formatNumber(poll.sortOrder)}
                        </span>
                      </div>

                      <p className="text-sm text-[var(--color-text)]/90 leading-relaxed">
                        {poll.question}
                      </p>

                      {/* Aggregated Statistics */}
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--color-muted)] tabular-nums pt-0.5">
                        {poll.type === 'yes_no' ? (
                          <>
                            <span className="text-[var(--color-success-text)] font-medium">
                              {poll.yesLabel?.trim() || t('polls46.defaultYesLabel')}:{' '}
                              {formatNumber(stats.yesCount)} ({formatNumber(stats.yesPercent)}%)
                            </span>
                            <span>·</span>
                            <span className="text-[var(--color-warning-text)] font-medium">
                              {poll.noLabel?.trim() || t('polls46.defaultNoLabel')}:{' '}
                              {formatNumber(stats.noCount)} ({formatNumber(stats.noPercent)}%)
                            </span>
                          </>
                        ) : (
                          <span>
                            {t('admin.polls46.stats.descriptiveCount')}:{' '}
                            <strong className="text-[var(--color-text)]">
                              {formatNumber(stats.descriptiveCount)}
                            </strong>
                          </span>
                        )}
                        <span>·</span>
                        <span>
                          {t('admin.polls46.stats.total')}: {formatNumber(stats.totalResponses)}
                        </span>
                        {stats.unreviewedCount > 0 && (
                          <>
                            <span>·</span>
                            <span className="font-semibold text-[var(--color-warning-text)]">
                              {t('admin.polls46.stats.unreviewed')}:{' '}
                              {formatNumber(stats.unreviewedCount)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setSelectedPollFilter(poll.id);
                          setResponsePageNum(1);
                        }}
                        startIcon={<Filter className="w-3.5 h-3.5" />}
                      >
                        {t('admin.polls46.viewResponses')}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openEditModal(poll)}
                        startIcon={<Edit3 className="w-3.5 h-3.5" />}
                      >
                        {t('admin.taxonomy.common.edit')}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={togglingPollId === poll.id}
                        onClick={() => void handleToggleActive(poll)}
                        startIcon={<Power className="w-3.5 h-3.5" />}
                      >
                        {poll.isActive
                          ? t('admin.polls46.deactivate')
                          : t('admin.polls46.activate')}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void handleExportCsv(poll.id)}
                        startIcon={<Download className="w-3.5 h-3.5" />}
                      >
                        CSV
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Paginated Responses Feed */}
        <section className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-card)] overflow-hidden">
          <div className="px-4 py-3.5 border-b border-[var(--color-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
              {t('admin.polls46.responsesTitle')}
              {responsesPage ? (
                <span className="ms-2 text-xs font-normal text-[var(--color-muted)] tabular-nums">
                  ({formatNumber(responsesPage.totalCount)})
                </span>
              ) : null}
            </h2>

            <div className="flex flex-wrap items-center gap-3">
              <select
                aria-label={t('admin.polls46.filterByPoll')}
                value={selectedPollFilter}
                onChange={(e) => {
                  setSelectedPollFilter(e.target.value);
                  setResponsePageNum(1);
                }}
                className="rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-1.5 text-xs sm:text-sm text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20"
              >
                <option value="">{t('admin.polls46.allPollsFilter')}</option>
                {polls.map(({ poll }) => (
                  <option key={poll.id} value={poll.id}>
                    {poll.title}
                  </option>
                ))}
              </select>

              <label className="inline-flex items-center gap-2 text-xs sm:text-sm text-[var(--color-text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyUnreviewed}
                  onChange={(e) => {
                    setOnlyUnreviewed(e.target.checked);
                    setResponsePageNum(1);
                  }}
                  className="rounded border-[var(--color-border-strong)] accent-[var(--color-primary)]"
                />
                <span>{t('admin.polls46.onlyUnreviewed')}</span>
              </label>
            </div>
          </div>

          {responsesLoading ? (
            <div className="p-8 text-center text-sm text-[var(--color-muted)]">
              {t('admin.polls46.loading')}
            </div>
          ) : !responsesPage || responsesPage.items.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--color-muted)]">
              {t('admin.polls46.emptyResponses')}
            </div>
          ) : (
            <div className="divide-y divide-[var(--color-border)]">
              {responsesPage.items.map((row) => {
                const { response } = row;
                const isUpdating = reviewingRespId === response.id;
                return (
                  <div
                    key={response.id}
                    className="p-4 flex flex-col md:flex-row md:items-start md:justify-between gap-3 hover:bg-[var(--color-surface-alt)]/50 transition-colors"
                  >
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--color-muted)]">
                        <span className="font-semibold text-[var(--color-text)]">
                          {row.pollTitle}
                        </span>
                        <span>·</span>
                        <span>
                          {row.contentTitle || `#${response.contentId}`}
                        </span>
                        <span>·</span>
                        <span className="tabular-nums">
                          {formatDateTime(response.createdAt)}
                        </span>
                      </div>

                      {row.pollType === 'yes_no' && response.choice ? (
                        <p className="text-sm font-medium text-[var(--color-text)]">
                          {t('admin.polls46.recordedChoice')}:{' '}
                          <span
                            className={
                              response.choice === 'yes'
                                ? 'text-[var(--color-success-text)] font-bold'
                                : 'text-[var(--color-warning-text)] font-bold'
                            }
                          >
                            {response.choice === 'yes'
                              ? t('polls46.defaultYesLabel')
                              : t('polls46.defaultNoLabel')}
                          </span>
                        </p>
                      ) : (
                        <p className="text-sm text-[var(--color-text)]/90 whitespace-pre-wrap break-words leading-relaxed">
                          {response.text ?? ''}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          navigateToHash(
                            `/admin/moderation-desk?search=${encodeURIComponent(
                              row.contentTitle || response.contentId,
                            )}`,
                          )
                        }
                        startIcon={<ExternalLink className="w-3.5 h-3.5" />}
                      >
                        {t('admin.polls46.openInDesk')}
                      </Button>
                      <Button
                        variant={response.isReviewedByAdmin ? 'outline' : 'primary'}
                        size="sm"
                        disabled={isUpdating}
                        onClick={() =>
                          void handleToggleResponseReviewed(
                            response.id,
                            !response.isReviewedByAdmin,
                          )
                        }
                        startIcon={<Check className="w-3.5 h-3.5" />}
                      >
                        {response.isReviewedByAdmin
                          ? t('admin.polls46.reviewedLabel')
                          : t('admin.polls46.markReviewed')}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {responsesPage && responsesPage.totalPages > 1 && (
            <div className="p-4 border-t border-[var(--color-border)]">
              <Pagination
                currentPage={responsesPage.page}
                totalPages={responsesPage.totalPages}
                onPageChange={(nextPage) => setResponsePageNum(nextPage)}
              />
            </div>
          )}
        </section>
      </div>

      {/* Create / Edit Poll Modal */}
      <Modal
        open={formOpen}
        onClose={() => !formSaving && setFormOpen(false)}
        title={
          formState.id
            ? t('admin.polls46.modal.editTitle')
            : t('admin.polls46.modal.createTitle')
        }
        maxWidthClass="max-w-2xl"
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={formSaving}
              onClick={() => setFormOpen(false)}
            >
              {t('common.cancel')}
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={formSaving}
              onClick={() => void handleSaveForm()}
            >
              {formSaving ? t('admin.taxonomy.common.saving') : t('admin.taxonomy.common.save')}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {formError && <Alert variant="error" message={formError} />}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[var(--color-text)]">
                {t('admin.polls46.form.title')}
              </label>
              <input
                type="text"
                maxLength={POLL_TITLE_MAX_LENGTH}
                value={formState.title}
                onChange={(e) => setFormState((prev) => ({ ...prev, title: e.target.value }))}
                placeholder={t('admin.polls46.form.titlePlaceholder')}
                className="w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-[var(--color-text)]">
                {t('admin.polls46.form.type')}
              </label>
              <select
                value={formState.type}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, type: e.target.value as PollType }))
                }
                className="w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20"
              >
                <option value="yes_no">{t('admin.polls46.type.yesNo')}</option>
                <option value="descriptive">{t('admin.polls46.type.descriptive')}</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-[var(--color-text)]">
                {t('admin.polls46.form.question')}
              </label>
              <span className="text-xs text-[var(--color-muted)] tabular-nums">
                {formatNumber(formState.question.length)} / {formatNumber(POLL_QUESTION_MAX_LENGTH)}
              </span>
            </div>
            <textarea
              rows={2}
              maxLength={POLL_QUESTION_MAX_LENGTH}
              value={formState.question}
              onChange={(e) =>
                setFormState((prev) => ({ ...prev, question: e.target.value }))
              }
              placeholder={t('admin.polls46.form.questionPlaceholder')}
              className="w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[var(--color-text)]">
                {t('admin.polls46.form.scope')}
              </label>
              <select
                value={formState.scope}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, scope: e.target.value as PollScope }))
                }
                className="w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20"
              >
                <option value="all">{t('admin.polls46.scope.all')}</option>
                <option value="format">{t('admin.polls46.scope.format')}</option>
                <option value="content">{t('admin.polls46.scope.content')}</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-[var(--color-text)]">
                {t('admin.polls46.form.sortOrder')}
              </label>
              <input
                type="number"
                value={formState.sortOrder}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, sortOrder: e.target.value }))
                }
                className="w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-text)] tabular-nums focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20"
              />
            </div>
          </div>

          {formState.scope === 'format' && (
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[var(--color-text)]">
                {t('admin.polls46.form.targetFormat')}
              </label>
              <select
                value={formState.targetFormat}
                onChange={(e) =>
                  setFormState((prev) => ({
                    ...prev,
                    targetFormat: e.target.value as ContentFormat,
                  }))
                }
                className="w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20"
              >
                {CONTENT_FORMATS.map((fmt) => (
                  <option key={fmt} value={fmt}>
                    {t(formatLabelKey(fmt))}
                  </option>
                ))}
              </select>
            </div>
          )}

          {formState.scope === 'content' && (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-[var(--color-text)]">
                {t('admin.polls46.form.targetContent')}
              </label>
              <div className="relative">
                <Search
                  className="w-4 h-4 text-[var(--color-muted)] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={contentPickerSearch}
                  onChange={(e) => setContentPickerSearch(e.target.value)}
                  placeholder={t('admin.polls46.form.searchContentPlaceholder')}
                  className="w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] ps-9 pe-3 py-2 text-sm text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20"
                />
              </div>
              <select
                value={formState.targetContentId}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, targetContentId: e.target.value }))
                }
                className="w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20"
              >
                <option value="">{t('admin.polls46.form.selectContentOption')}</option>
                {filteredContents.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    #{c.id} — {c.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          {formState.type === 'yes_no' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[var(--color-text)]">
                  {t('admin.polls46.form.yesLabel')}
                </label>
                <input
                  type="text"
                  maxLength={POLL_LABEL_MAX_LENGTH}
                  value={formState.yesLabel}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, yesLabel: e.target.value }))
                  }
                  placeholder={t('polls46.defaultYesLabel')}
                  className="w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[var(--color-text)]">
                  {t('admin.polls46.form.noLabel')}
                </label>
                <input
                  type="text"
                  maxLength={POLL_LABEL_MAX_LENGTH}
                  value={formState.noLabel}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, noLabel: e.target.value }))
                  }
                  placeholder={t('polls46.defaultNoLabel')}
                  className="w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[var(--color-text)]">
                {t('admin.polls46.form.placeholder')}
              </label>
              <input
                type="text"
                maxLength={POLL_PLACEHOLDER_MAX_LENGTH}
                value={formState.placeholder}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, placeholder: e.target.value }))
                }
                placeholder={t('polls46.defaultPlaceholder')}
                className="w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20"
              />
            </div>
          )}

          <label className="inline-flex items-center gap-2 text-sm text-[var(--color-text)] cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={formState.isActive}
              onChange={(e) =>
                setFormState((prev) => ({ ...prev, isActive: e.target.checked }))
              }
              className="rounded border-[var(--color-border-strong)] accent-[var(--color-primary)]"
            />
            <span>{t('admin.polls46.form.isActive')}</span>
          </label>
        </div>
      </Modal>
    </AdminLayout>
  );
}
