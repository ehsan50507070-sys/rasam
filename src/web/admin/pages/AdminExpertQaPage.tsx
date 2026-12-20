import {
  AlertTriangle,
  ExternalLink,
  Globe,
  HelpCircle,
  Lock,
  Save,
  Search,
  Settings,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_EXPERT_ANSWERER_NAME,
  EXPERT_QA_CATEGORIES,
  type ExpertQaCategory,
  type ExpertQaStatus,
  type ExpertQaVisibility,
  type ExpertQuestion,
} from '../../../core/services/expertQaService';
import type { ChannelAgeGroupKey } from '../../../core/services/extensionSettingsService';
import { useAuth } from '../../auth/AuthContext';
import { ChannelAgeGroupCheckboxes } from '../../components/participation/ChannelAgeGroupCheckboxes';
import { Alert, Button, FormField, Tag } from '../../components/ui';
import { useLocale } from '../../context/LocaleContext';
import { getExpertCategoryLabelKey } from '../../pages/AskExpertPage';
import type { ResourceKey } from '../../resources/fa';
import { formatDate, formatNumber } from '../../resources/formatters';
import { t } from '../../resources/i18n';
import { navigateToHash } from '../../router/HashRouter';
import { appContainer } from '../../services/appContainer';
import { AdminLayout } from '../AdminLayout';

export interface AdminExpertQaPageProps {
  currentRoute: string;
}

interface AnswerDraft {
  answerText: string;
  answeredByName: string;
  visibility: ExpertQaVisibility;
  ageGroups: ChannelAgeGroupKey[];
}

export function AdminExpertQaPage({ currentRoute }: AdminExpertQaPageProps) {
  const { currentUser } = useAuth();
  const { language } = useLocale();

  const [allQuestions, setAllQuestions] = useState<ExpertQuestion[]>([]);
  const [isPublicEnabled, setIsPublicEnabled] = useState(true);
  const [isLoading, setIsLoading] = useState(true);

  const [statusFilter, setStatusFilter] = useState<ExpertQaStatus | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<ExpertQaCategory | 'all'>('all');
  const [visibilityFilter, setVisibilityFilter] = useState<ExpertQaVisibility | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [drafts, setDrafts] = useState<Record<number, AnswerDraft>>({});
  const [savingId, setSavingId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      await appContainer.ensureInitializedAtStartup();
      const [flags, listRes] = await Promise.all([
        appContainer.extensionSettingsService.getPublicExtensionFlagsAsync(),
        appContainer.expertQaService.listAdminQuestionsAsync(currentUser),
      ]);
      setIsPublicEnabled(flags.expertQaEnabled);
      if (listRes.ok && listRes.data) {
        setAllQuestions(listRes.data);
        setDrafts((prev) => {
          const next: Record<number, AnswerDraft> = {};
          for (const q of listRes.data!) {
            next[q.id] = prev[q.id] ?? {
              answerText: q.answerText ?? '',
              answeredByName:
                q.answeredByName ||
                t('expertQa.defaultExpertName') ||
                DEFAULT_EXPERT_ANSWERER_NAME,
              visibility: q.visibility,
              ageGroups: q.ageGroups.length > 0 ? [...q.ageGroups] : ['youth'],
            };
          }
          return next;
        });
      }
    } finally {
      setIsLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    void loadData();
    const handler = () => void loadData();
    window.addEventListener('meraj:extensions-changed', handler);
    return () => window.removeEventListener('meraj:extensions-changed', handler);
  }, [loadData]);

  const kpis = useMemo(() => {
    const total = allQuestions.length;
    const pending = allQuestions.filter((q) => q.status === 'pending').length;
    const answered = allQuestions.filter((q) => q.status === 'answered').length;
    const publicCount = allQuestions.filter(
      (q) => q.status === 'answered' && q.visibility === 'public',
    ).length;
    return { total, pending, answered, publicCount };
  }, [allQuestions]);

  const filteredQuestions = useMemo(() => {
    const searchNorm = searchQuery.trim().toLowerCase();
    return allQuestions.filter((q) => {
      if (statusFilter !== 'all' && q.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && q.category !== categoryFilter) return false;
      if (visibilityFilter !== 'all' && q.visibility !== visibilityFilter) return false;
      if (searchNorm) {
        const hay = [
          q.subject,
          q.questionText,
          q.answerText ?? '',
          q.userDisplayName,
          q.contentTitle ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(searchNorm)) return false;
      }
      return true;
    });
  }, [allQuestions, statusFilter, categoryFilter, visibilityFilter, searchQuery]);

  const updateDraft = (id: number, patch: Partial<AnswerDraft>) => {
    setDrafts((prev) => {
      const existing = prev[id] ?? {
        answerText: '',
        answeredByName: t('expertQa.defaultExpertName'),
        visibility: 'private' as ExpertQaVisibility,
        ageGroups: ['youth'] as ChannelAgeGroupKey[],
      };
      return {
        ...prev,
        [id]: { ...existing, ...patch },
      };
    });
  };

  const handleSaveAnswer = async (question: ExpertQuestion) => {
    const draft = drafts[question.id];
    if (!draft) return;

    setFeedback(null);
    setSavingId(question.id);
    try {
      const res = await appContainer.expertQaService.answerOrUpdateQuestionAsync(
        currentUser,
        question.id,
        {
          answerText: draft.answerText,
          answeredByName: draft.answeredByName,
          visibility: draft.visibility,
          status: 'answered',
          ageGroups: draft.ageGroups,
        },
      );
      if (!res.ok || !res.data) {
        setFeedback({
          variant: 'error',
          message: res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('admin.expertQa.error.answerRequired'),
        });
        return;
      }
      const saved = res.data;
      setAllQuestions((prev) => prev.map((q) => (q.id === saved.id ? saved : q)));
      setDrafts((prev) => ({
        ...prev,
        [saved.id]: {
          answerText: saved.answerText ?? '',
          answeredByName: saved.answeredByName || t('expertQa.defaultExpertName'),
          visibility: saved.visibility,
          ageGroups: saved.ageGroups,
        },
      }));
      setFeedback({
        variant: 'success',
        message: t('admin.expertQa.saved'),
      });
      window.dispatchEvent(new CustomEvent('meraj:expert-qa-changed'));
    } finally {
      setSavingId(null);
    }
  };

  const handleCloseQuestion = async (questionId: number) => {
    setFeedback(null);
    setSavingId(questionId);
    try {
      const res = await appContainer.expertQaService.closeQuestionAsync(
        currentUser,
        questionId,
      );
      if (!res.ok || !res.data) {
        setFeedback({
          variant: 'error',
          message: res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('admin.forbidden.title'),
        });
        return;
      }
      const closed = res.data;
      setAllQuestions((prev) => prev.map((q) => (q.id === closed.id ? closed : q)));
      setDrafts((prev) => ({
        ...prev,
        [closed.id]: {
          ...(prev[closed.id] ?? {
            answerText: closed.answerText ?? '',
            answeredByName: closed.answeredByName || t('expertQa.defaultExpertName'),
            ageGroups: closed.ageGroups,
          }),
          visibility: 'private',
        },
      }));
      setFeedback({
        variant: 'success',
        message: t('admin.expertQa.closedSuccess'),
      });
      window.dispatchEvent(new CustomEvent('meraj:expert-qa-changed'));
    } finally {
      setSavingId(null);
    }
  };

  const handleDeleteQuestion = async (questionId: number) => {
    setFeedback(null);
    setSavingId(questionId);
    try {
      const res = await appContainer.expertQaService.deleteQuestionAsync(
        currentUser,
        questionId,
      );
      if (!res.ok) {
        setFeedback({
          variant: 'error',
          message: res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('admin.forbidden.title'),
        });
        return;
      }
      setAllQuestions((prev) => prev.filter((q) => q.id !== questionId));
      setConfirmDeleteId(null);
      setFeedback({
        variant: 'success',
        message: t('admin.expertQa.deletedSuccess'),
      });
      window.dispatchEvent(new CustomEvent('meraj:expert-qa-changed'));
    } finally {
      setSavingId(null);
    }
  };

  return (
    <AdminLayout currentRoute={currentRoute}>
      <div className="space-y-6">
        {/* Page Header */}
        <header className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <h1 className="text-lg sm:text-xl font-bold text-[var(--color-text)] flex items-center gap-2">
              <HelpCircle
                className="w-5 h-5 text-[var(--color-primary)] shrink-0"
                aria-hidden="true"
              />
              <span>{t('admin.expertQa.title')}</span>
            </h1>
            <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
              {t('admin.expertQa.subtitle')}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => navigateToHash('/admin/settings')}
            startIcon={<Settings className="w-4 h-4" />}
          >
            {t('admin.expertQa.settingsShortcut')}
          </Button>
        </header>

        {/* Non-blocking warning if public Expert Q&A is disabled */}
        {!isPublicEnabled && (
          <Alert
            variant="warning"
            title={t('admin.expertQa.disabledBannerTitle')}
            message={t('admin.expertQa.disabledBannerBody')}
          />
        )}

        {/* KPI Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-4 space-y-1">
            <span className="text-xs text-[var(--color-muted)] block">
              {t('admin.expertQa.kpi.total')}
            </span>
            <span className="text-2xl font-bold text-[var(--color-text)] tabular-nums-strict">
              {formatNumber(kpis.total, language)}
            </span>
          </div>
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-4 space-y-1">
            <span className="text-xs text-[var(--color-muted)] block">
              {t('admin.expertQa.kpi.pending')}
            </span>
            <span className="text-2xl font-bold text-amber-600 tabular-nums-strict">
              {formatNumber(kpis.pending, language)}
            </span>
          </div>
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-4 space-y-1">
            <span className="text-xs text-[var(--color-muted)] block">
              {t('admin.expertQa.kpi.answered')}
            </span>
            <span className="text-2xl font-bold text-emerald-600 tabular-nums-strict">
              {formatNumber(kpis.answered, language)}
            </span>
          </div>
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-4 space-y-1">
            <span className="text-xs text-[var(--color-muted)] block">
              {t('admin.expertQa.kpi.public')}
            </span>
            <span className="text-2xl font-bold text-[var(--color-primary)] tabular-nums-strict">
              {formatNumber(kpis.publicCount, language)}
            </span>
          </div>
        </section>

        {feedback && (
          <Alert
            variant={feedback.variant}
            message={feedback.message}
            onDismiss={() => setFeedback(null)}
          />
        )}

        {/* Filters */}
        <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search
              className="w-4 h-4 text-[var(--color-muted)] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('admin.expertQa.filter.searchPlaceholder')}
              className="w-full min-h-[40px] ps-9 pe-3 py-2 text-xs sm:text-sm rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] placeholder:text-[var(--color-muted)] border border-[var(--color-border-strong)]"
            />
          </div>

          <select
            aria-label={t('admin.expertQa.filter.statusLabel')}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as ExpertQaStatus | 'all')}
            className="min-h-[40px] px-3 py-2 text-xs sm:text-sm rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)]"
          >
            <option value="all">{t('admin.expertQa.filter.statusAll')}</option>
            <option value="pending">{t('expertQa.status.pending')}</option>
            <option value="answered">{t('expertQa.status.answered')}</option>
            <option value="closed">{t('expertQa.status.closed')}</option>
          </select>

          <select
            aria-label={t('expertQa.form.categoryLabel')}
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as ExpertQaCategory | 'all')
            }
            className="min-h-[40px] px-3 py-2 text-xs sm:text-sm rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)]"
          >
            <option value="all">{t('expertQa.category.all')}</option>
            {EXPERT_QA_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {t(getExpertCategoryLabelKey(cat))}
              </option>
            ))}
          </select>

          <select
            aria-label={t('admin.expertQa.filter.visibilityLabel')}
            value={visibilityFilter}
            onChange={(e) =>
              setVisibilityFilter(e.target.value as ExpertQaVisibility | 'all')
            }
            className="min-h-[40px] px-3 py-2 text-xs sm:text-sm rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)]"
          >
            <option value="all">{t('admin.expertQa.filter.visibilityAll')}</option>
            <option value="private">{t('expertQa.visibility.private')}</option>
            <option value="public">{t('expertQa.visibility.public')}</option>
          </select>
        </section>

        {/* Questions List */}
        {isLoading ? (
          <p className="text-sm text-[var(--color-muted)] text-center py-8">
            {t('common.loading')}
          </p>
        ) : filteredQuestions.length === 0 ? (
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-8 text-center">
            <p className="text-sm text-[var(--color-muted)]">
              {t('admin.expertQa.empty')}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredQuestions.map((item) => {
              const draft = drafts[item.id] ?? {
                answerText: item.answerText ?? '',
                answeredByName: item.answeredByName || t('expertQa.defaultExpertName'),
                visibility: item.visibility,
                ageGroups: item.ageGroups,
              };
              const isBusy = savingId === item.id;
              const showPrivacyWarning =
                item.preferredPrivacy === 'private' && draft.visibility === 'public';

              return (
                <article
                  key={item.id}
                  className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-4 sm:p-5 space-y-4"
                >
                  {/* Top Metadata Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--color-border)]">
                    <div className="flex flex-wrap items-center gap-2">
                      <Tag
                        label={
                          item.status === 'answered'
                            ? t('expertQa.status.answered')
                            : item.status === 'closed'
                              ? t('expertQa.status.closed')
                              : t('expertQa.status.pending')
                        }
                        variant={
                          item.status === 'answered'
                            ? 'success'
                            : item.status === 'closed'
                              ? 'neutral'
                              : 'warning'
                        }
                      />
                      <Tag
                        label={
                          item.visibility === 'public'
                            ? t('expertQa.visibility.public')
                            : t('expertQa.visibility.private')
                        }
                        variant={item.visibility === 'public' ? 'primary' : 'neutral'}
                      />
                      <Tag
                        label={t(getExpertCategoryLabelKey(item.category))}
                        variant="neutral"
                      />
                      {item.preferredPrivacy === 'private' && (
                        <Tag
                          label={t('admin.expertQa.userRequestedPrivateBadge')}
                          variant="warning"
                        />
                      )}
                    </div>
                    <div className="text-xs text-[var(--color-muted)] flex flex-wrap items-center gap-3 tabular-nums-strict">
                      <span>
                        {t('admin.expertQa.askerLabel')}:{' '}
                        <strong className="text-[var(--color-text)]">
                          {item.userDisplayName || `#${item.userId}`}
                        </strong>
                      </span>
                      <span>{formatDate(item.createdAt, language)}</span>
                    </div>
                  </div>

                  {/* Question Body */}
                  <div className="space-y-2">
                    <h2 className="text-base font-bold text-[var(--color-text)]">
                      {item.subject}
                    </h2>
                    <p className="text-sm text-[var(--color-text)] leading-relaxed whitespace-pre-line break-words bg-[var(--color-surface-alt)]/60 rounded-[var(--radius-control)] p-3 border border-[var(--color-border)]">
                      {item.questionText}
                    </p>
                    {item.contentTitle && (
                      <div className="inline-flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] text-xs">
                        <span className="text-[var(--color-muted)]">
                          {t('expertQa.linkedContentLabel')}:
                        </span>
                        {item.contentRouteHash ? (
                          <a
                            href={item.contentRouteHash}
                            className="inline-flex items-center gap-1 font-semibold text-[var(--color-primary)] hover:underline underline-offset-4"
                          >
                            <span>{item.contentTitle}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                          </a>
                        ) : (
                          <span className="font-semibold text-[var(--color-text)]">
                            {item.contentTitle}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Expert Reply Form */}
                  <div className="space-y-3 pt-2 border-t border-[var(--color-border)]">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <FormField
                        id={`expert-answerer-${item.id}`}
                        label={t('admin.expertQa.answererNameLabel')}
                        value={draft.answeredByName}
                        onChange={(v) =>
                          updateDraft(item.id, { answeredByName: v })
                        }
                      />

                      <div className="space-y-1.5">
                        <span className="block text-sm font-medium text-[var(--color-text)]">
                          {t('admin.expertQa.visibilityChoiceLabel')}
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              updateDraft(item.id, { visibility: 'private' })
                            }
                            aria-pressed={draft.visibility === 'private'}
                            className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-control)] border transition-colors ${
                              draft.visibility === 'private'
                                ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                                : 'bg-[var(--color-surface)] text-[var(--color-text)] border-[var(--color-border-strong)] hover:bg-[var(--color-surface-alt)]'
                            }`}
                          >
                            <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{t('admin.expertQa.visibilityPrivateOption')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateDraft(item.id, { visibility: 'public' })
                            }
                            aria-pressed={draft.visibility === 'public'}
                            className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-control)] border transition-colors ${
                              draft.visibility === 'public'
                                ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                                : 'bg-[var(--color-surface)] text-[var(--color-text)] border-[var(--color-border-strong)] hover:bg-[var(--color-surface-alt)]'
                            }`}
                          >
                            <Globe className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{t('admin.expertQa.visibilityPublicOption')}</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Explicit Privacy Override Warning when user requested private */}
                    {showPrivacyWarning && (
                      <div
                        role="alert"
                        className="flex items-start gap-2.5 p-3 rounded-[var(--radius-control)] border border-amber-500/50 bg-amber-500/10 text-xs sm:text-sm text-[var(--color-text)]"
                      >
                        <AlertTriangle
                          className="w-4 h-4 text-amber-600 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>{t('admin.expertQa.privacyOverrideWarning')}</span>
                      </div>
                    )}

                    {/* Multi-select age groups when publishing publicly */}
                    {draft.visibility === 'public' && (
                      <div className="p-3 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)]">
                        <ChannelAgeGroupCheckboxes
                          idPrefix={`expert-qa-age-${item.id}`}
                          label={t('admin.expertQa.publicAgeGroupsLabel')}
                          value={draft.ageGroups}
                          onChange={(next) =>
                            updateDraft(item.id, { ageGroups: next })
                          }
                        />
                      </div>
                    )}

                    <FormField
                      id={`expert-answer-text-${item.id}`}
                      label={t('admin.expertQa.answerTextLabel')}
                      placeholder={t('admin.expertQa.answerTextPlaceholder')}
                      kind="textarea"
                      rows={4}
                      value={draft.answerText}
                      onChange={(v) => updateDraft(item.id, { answerText: v })}
                    />

                    {/* Action Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {item.status !== 'closed' && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isBusy}
                            onClick={() => void handleCloseQuestion(item.id)}
                            startIcon={<XCircle className="w-4 h-4" />}
                          >
                            {t('admin.expertQa.closeButton')}
                          </Button>
                        )}
                        {confirmDeleteId === item.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              type="button"
                              variant="danger"
                              size="sm"
                              disabled={isBusy}
                              onClick={() => void handleDeleteQuestion(item.id)}
                            >
                              {t('admin.expertQa.confirmDeleteButton')}
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => setConfirmDeleteId(null)}
                            >
                              {t('common.cancel')}
                            </Button>
                          </div>
                        ) : (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteId(item.id)}
                            startIcon={<Trash2 className="w-4 h-4" />}
                          >
                            {t('admin.expertQa.deleteButton')}
                          </Button>
                        )}
                      </div>

                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => void handleSaveAnswer(item)}
                        startIcon={<Save className="w-4 h-4" />}
                      >
                        {t('admin.expertQa.saveAnswerButton')}
                      </Button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
