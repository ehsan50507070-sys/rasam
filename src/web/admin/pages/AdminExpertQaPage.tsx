import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  Edit3,
  ExternalLink,
  FolderPlus,
  HelpCircle,
  MessageSquare,
  Plus,
  Save,
  Search,
  Settings,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type { ContentItem } from '../../../core/domain/content';
import {
  DEFAULT_EXPERT_ANSWERER_NAME,
  type ExpertQaStatus,
  type ExpertQuestion,
  type FaqItem,
  type QaCategory,
} from '../../../core/services/expertQaService';
import {
  CHANNEL_AGE_GROUP_KEYS,
  type ChannelAgeGroupKey,
} from '../../../core/services/extensionSettingsService';
import { resolveContentRouteHash } from '../../../core/services/recommendationService';
import { useAuth } from '../../auth/AuthContext';
import { ChannelAgeGroupCheckboxes } from '../../components/participation/ChannelAgeGroupCheckboxes';
import { Alert, Button, FormField, Tag } from '../../components/ui';
import { useLocale } from '../../context/LocaleContext';
import type { ResourceKey } from '../../resources/fa';
import { formatDate, formatNumber } from '../../resources/formatters';
import { t } from '../../resources/i18n';
import { navigateToHash } from '../../router/HashRouter';
import { appContainer } from '../../services/appContainer';
import { AdminLayout } from '../AdminLayout';

export interface AdminExpertQaPageProps {
  currentRoute: string;
}

type AdminExpertTab = 'questions' | 'faqs' | 'categories';

interface AnswerDraft {
  answerText: string;
  answeredByName: string;
}

interface PromoteFaqDraft {
  questionId: number;
  question: string;
  answer: string;
  categoryId: string;
  ageGroups: ChannelAgeGroupKey[];
  contentId: string;
  contentTitle: string;
  contentRouteHash: string;
}

interface FaqFormState {
  editingId: number | null;
  question: string;
  answer: string;
  categoryId: string;
  ageGroups: ChannelAgeGroupKey[];
  contentId: string;
  isActive: boolean;
}

const EMPTY_FAQ_FORM: FaqFormState = {
  editingId: null,
  question: '',
  answer: '',
  categoryId: '',
  ageGroups: [...CHANNEL_AGE_GROUP_KEYS],
  contentId: '',
  isActive: true,
};

function getAgeLabelKey(key: ChannelAgeGroupKey): ResourceKey {
  if (key === 'child') return 'participation.ageChoice.child';
  if (key === 'teen') return 'participation.ageChoice.teen';
  return 'participation.ageChoice.youth';
}

export function AdminExpertQaPage({ currentRoute }: AdminExpertQaPageProps) {
  const { currentUser } = useAuth();
  const { language } = useLocale();

  const [activeTab, setActiveTab] = useState<AdminExpertTab>('questions');
  const [isPublicEnabled, setIsPublicEnabled] = useState(true);
  const [isLoading, setIsLoading] = useState(true);

  const [allQuestions, setAllQuestions] = useState<ExpertQuestion[]>([]);
  const [allFaqs, setAllFaqs] = useState<FaqItem[]>([]);
  const [categories, setCategories] = useState<QaCategory[]>([]);
  const [contentOptions, setContentOptions] = useState<ContentItem[]>([]);

  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);

  // Tab 1: User Questions state
  const [statusFilter, setStatusFilter] = useState<ExpertQaStatus | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [answerDrafts, setAnswerDrafts] = useState<Record<number, AnswerDraft>>({});
  const [busyQuestionId, setBusyQuestionId] = useState<number | null>(null);
  const [confirmDeleteQuestionId, setConfirmDeleteQuestionId] = useState<number | null>(null);
  const [promoteDraft, setPromoteDraft] = useState<PromoteFaqDraft | null>(null);
  const [isPromoting, setIsPromoting] = useState(false);

  // Tab 2: FAQs state
  const [faqForm, setFaqForm] = useState<FaqFormState>(EMPTY_FAQ_FORM);
  const [contentPickerSearch, setContentPickerSearch] = useState('');
  const [isSavingFaq, setIsSavingFaq] = useState(false);
  const [busyFaqId, setBusyFaqId] = useState<number | null>(null);
  const [confirmDeleteFaqId, setConfirmDeleteFaqId] = useState<number | null>(null);

  // Tab 3: Categories state
  const [newCategoryTitle, setNewCategoryTitle] = useState('');
  const [isCreatingCategory, setIsCreatingCategory] = useState(false);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [editingCategoryTitle, setEditingCategoryTitle] = useState('');
  const [busyCategoryId, setBusyCategoryId] = useState<string | null>(null);
  const [confirmDeleteCategoryId, setConfirmDeleteCategoryId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setIsLoading(true);
    try {
      await appContainer.ensureInitializedAtStartup();
      const [flags, qRes, faqRes, cats, contents] = await Promise.all([
        appContainer.extensionSettingsService.getPublicExtensionFlagsAsync(),
        appContainer.expertQaService.listAdminQuestionsAsync(currentUser),
        appContainer.expertQaService.listAllFaqsAsync(currentUser),
        appContainer.expertQaService.listCategoriesAsync(),
        appContainer.contentRepository.getAllContentItems(),
      ]);

      setIsPublicEnabled(flags.expertQaEnabled);
      setCategories(cats);
      if (cats.length === 0) {
        setCategoryFilter('all');
      }

      const activeContents = contents
        .filter((item) => !item.deletedAt)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      setContentOptions(activeContents);

      if (qRes.ok && qRes.data) {
        setAllQuestions(qRes.data);
        setAnswerDrafts((prev) => {
          const next: Record<number, AnswerDraft> = {};
          for (const q of qRes.data!) {
            next[q.id] = prev[q.id] ?? {
              answerText: q.answerText ?? '',
              answeredByName:
                q.answeredByName ||
                t('expertQa.defaultExpertName') ||
                DEFAULT_EXPERT_ANSWERER_NAME,
            };
          }
          return next;
        });
      }

      if (faqRes.ok && faqRes.data) {
        setAllFaqs(faqRes.data);
      }
    } finally {
      setIsLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    void loadAll();
    const onExtChange = () => void loadAll();
    window.addEventListener('meraj:extensions-changed', onExtChange);
    return () => window.removeEventListener('meraj:extensions-changed', onExtChange);
  }, [loadAll]);

  const categoryTitleById = useMemo(() => {
    const map = new Map<string, string>();
    for (const cat of categories) {
      map.set(cat.id, cat.title);
    }
    return map;
  }, [categories]);

  const kpis = useMemo(() => {
    const total = allQuestions.length;
    const pending = allQuestions.filter((q) => q.status === 'pending').length;
    const answered = allQuestions.filter((q) => q.status === 'answered').length;
    return { total, pending, answered };
  }, [allQuestions]);

  const filteredQuestions = useMemo(() => {
    const searchNorm = searchQuery.trim().toLowerCase();
    return allQuestions.filter((q) => {
      if (statusFilter !== 'all' && q.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && q.categoryId !== categoryFilter) return false;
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
  }, [allQuestions, statusFilter, categoryFilter, searchQuery]);

  const filteredContentOptions = useMemo(() => {
    const q = contentPickerSearch.trim().toLowerCase();
    if (!q) {
      return contentOptions.slice(0, 60);
    }
    return contentOptions
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          String(item.id).includes(q),
      )
      .slice(0, 60);
  }, [contentOptions, contentPickerSearch]);

  const contentById = useMemo(() => {
    const map = new Map<string, ContentItem>();
    for (const item of contentOptions) {
      map.set(String(item.id), item);
    }
    return map;
  }, [contentOptions]);

  const notifyQaChanged = () => {
    window.dispatchEvent(new CustomEvent('meraj:expert-qa-changed'));
  };

  // =========================================================================
  // Tab 1 Handlers: Personal User Questions
  // =========================================================================

  const updateAnswerDraft = (id: number, patch: Partial<AnswerDraft>) => {
    setAnswerDrafts((prev) => {
      const existing = prev[id] ?? {
        answerText: '',
        answeredByName: t('expertQa.defaultExpertName') || DEFAULT_EXPERT_ANSWERER_NAME,
      };
      return { ...prev, [id]: { ...existing, ...patch } };
    });
  };

  const handleSaveAnswer = async (question: ExpertQuestion) => {
    const draft = answerDrafts[question.id];
    if (!draft) return;

    setFeedback(null);
    setBusyQuestionId(question.id);
    try {
      const res = await appContainer.expertQaService.answerQuestionAsync(
        currentUser,
        question.id,
        {
          answerText: draft.answerText,
          answeredByName: draft.answeredByName,
          status: 'answered',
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
      setAnswerDrafts((prev) => ({
        ...prev,
        [saved.id]: {
          answerText: saved.answerText ?? '',
          answeredByName: saved.answeredByName || t('expertQa.defaultExpertName'),
        },
      }));
      setFeedback({ variant: 'success', message: t('admin.expertQa.saved') });
      notifyQaChanged();
    } finally {
      setBusyQuestionId(null);
    }
  };

  const handleCloseQuestion = async (questionId: number) => {
    setFeedback(null);
    setBusyQuestionId(questionId);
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
      setAllQuestions((prev) => prev.map((q) => (q.id === res.data!.id ? res.data! : q)));
      setFeedback({ variant: 'success', message: t('admin.expertQa.closedSuccess') });
      notifyQaChanged();
    } finally {
      setBusyQuestionId(null);
    }
  };

  const handleDeleteQuestion = async (questionId: number) => {
    setFeedback(null);
    setBusyQuestionId(questionId);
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
      setConfirmDeleteQuestionId(null);
      if (promoteDraft?.questionId === questionId) {
        setPromoteDraft(null);
      }
      setFeedback({ variant: 'success', message: t('admin.expertQa.deletedSuccess') });
      notifyQaChanged();
    } finally {
      setBusyQuestionId(null);
    }
  };

  const openPromoteModal = (item: ExpertQuestion) => {
    const draftAnswer = answerDrafts[item.id]?.answerText?.trim() || item.answerText || '';
    const prefilledQuestion =
      item.questionText && item.questionText !== item.subject
        ? `${item.subject} — ${item.questionText}`.slice(0, 300)
        : item.subject;
    setPromoteDraft({
      questionId: item.id,
      question: prefilledQuestion,
      answer: draftAnswer,
      categoryId: item.categoryId ?? '',
      ageGroups: [...CHANNEL_AGE_GROUP_KEYS],
      contentId: item.contentId ?? '',
      contentTitle: item.contentTitle ?? '',
      contentRouteHash: item.contentRouteHash ?? '',
    });
    setFeedback(null);
  };

  const handleConfirmPromoteToFaq = async (event: FormEvent) => {
    event.preventDefault();
    if (!promoteDraft) return;
    setFeedback(null);
    setIsPromoting(true);
    try {
      const res = await appContainer.expertQaService.promoteQuestionToFaqAsync(
        currentUser,
        promoteDraft.questionId,
        {
          question: promoteDraft.question,
          answer: promoteDraft.answer,
          categoryId: promoteDraft.categoryId || undefined,
          ageGroups: promoteDraft.ageGroups,
          contentId: promoteDraft.contentId || undefined,
          contentTitle: promoteDraft.contentTitle || undefined,
          contentRouteHash: promoteDraft.contentRouteHash || undefined,
          isActive: true,
        },
      );
      if (!res.ok || !res.data) {
        setFeedback({
          variant: 'error',
          message: res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('admin.expertQa.faq.error.questionInvalid'),
        });
        return;
      }
      setAllQuestions((prev) =>
        prev.map((q) => (q.id === res.data!.question.id ? res.data!.question : q)),
      );
      setAllFaqs((prev) => [...prev, res.data!.faq]);
      setPromoteDraft(null);
      setFeedback({
        variant: 'success',
        message: t('admin.expertQa.promote.success'),
      });
      notifyQaChanged();
    } finally {
      setIsPromoting(false);
    }
  };

  // =========================================================================
  // Tab 2 Handlers: Manage FAQs
  // =========================================================================

  const handleSaveFaq = async (event: FormEvent) => {
    event.preventDefault();
    setFeedback(null);
    setIsSavingFaq(true);
    try {
      const linkedContent = faqForm.contentId
        ? contentById.get(faqForm.contentId)
        : undefined;
      const contentPayload = linkedContent
        ? {
            contentId: String(linkedContent.id),
            contentTitle: linkedContent.title,
            contentRouteHash: resolveContentRouteHash(linkedContent),
          }
        : {
            contentId: null,
            contentTitle: null,
            contentRouteHash: null,
          };

      if (faqForm.editingId !== null) {
        const res = await appContainer.expertQaService.updateFaqAsync(
          currentUser,
          faqForm.editingId,
          {
            question: faqForm.question,
            answer: faqForm.answer,
            categoryId: faqForm.categoryId || null,
            ageGroups: faqForm.ageGroups,
            isActive: faqForm.isActive,
            ...contentPayload,
          },
        );
        if (!res.ok || !res.data) {
          setFeedback({
            variant: 'error',
            message: res.messageKey
              ? t(res.messageKey as ResourceKey)
              : t('admin.expertQa.faq.error.questionInvalid'),
          });
          return;
        }
        setAllFaqs((prev) =>
          prev.map((f) => (f.id === res.data!.id ? res.data! : f)),
        );
        setFaqForm(EMPTY_FAQ_FORM);
        setFeedback({ variant: 'success', message: t('admin.expertQa.faq.updated') });
      } else {
        const res = await appContainer.expertQaService.createFaqAsync(currentUser, {
          question: faqForm.question,
          answer: faqForm.answer,
          categoryId: faqForm.categoryId || undefined,
          ageGroups: faqForm.ageGroups,
          isActive: faqForm.isActive,
          ...contentPayload,
        });
        if (!res.ok || !res.data) {
          setFeedback({
            variant: 'error',
            message: res.messageKey
              ? t(res.messageKey as ResourceKey)
              : t('admin.expertQa.faq.error.questionInvalid'),
          });
          return;
        }
        setAllFaqs((prev) => [...prev, res.data!]);
        setFaqForm(EMPTY_FAQ_FORM);
        setFeedback({ variant: 'success', message: t('admin.expertQa.faq.created') });
      }
      notifyQaChanged();
    } finally {
      setIsSavingFaq(false);
    }
  };

  const handleEditFaq = (faq: FaqItem) => {
    setFaqForm({
      editingId: faq.id,
      question: faq.question,
      answer: faq.answer,
      categoryId: faq.categoryId ?? '',
      ageGroups: faq.ageGroups.length > 0 ? [...faq.ageGroups] : [...CHANNEL_AGE_GROUP_KEYS],
      contentId: faq.contentId ?? '',
      isActive: faq.isActive,
    });
    setFeedback(null);
  };

  const handleToggleFaqActive = async (faq: FaqItem) => {
    setFeedback(null);
    setBusyFaqId(faq.id);
    try {
      const res = await appContainer.expertQaService.updateFaqAsync(
        currentUser,
        faq.id,
        { isActive: !faq.isActive },
      );
      if (res.ok && res.data) {
        setAllFaqs((prev) => prev.map((f) => (f.id === res.data!.id ? res.data! : f)));
        notifyQaChanged();
      }
    } finally {
      setBusyFaqId(null);
    }
  };

  const handleDeleteFaq = async (faqId: number) => {
    setFeedback(null);
    setBusyFaqId(faqId);
    try {
      const res = await appContainer.expertQaService.deleteFaqAsync(currentUser, faqId);
      if (!res.ok) {
        setFeedback({
          variant: 'error',
          message: res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('admin.forbidden.title'),
        });
        return;
      }
      setAllFaqs((prev) => prev.filter((f) => f.id !== faqId));
      setAllQuestions((prev) =>
        prev.map((q) => (q.promotedFaqId === faqId ? { ...q, promotedFaqId: undefined } : q)),
      );
      if (faqForm.editingId === faqId) {
        setFaqForm(EMPTY_FAQ_FORM);
      }
      setConfirmDeleteFaqId(null);
      setFeedback({ variant: 'success', message: t('admin.expertQa.faq.deleted') });
      notifyQaChanged();
    } finally {
      setBusyFaqId(null);
    }
  };

  // =========================================================================
  // Tab 3 Handlers: Manage Admin Categories (100% Empty by Default)
  // =========================================================================

  const handleCreateCategory = async (event: FormEvent) => {
    event.preventDefault();
    setFeedback(null);
    setIsCreatingCategory(true);
    try {
      const res = await appContainer.expertQaService.createCategoryAsync(
        currentUser,
        newCategoryTitle,
      );
      if (!res.ok || !res.data) {
        setFeedback({
          variant: 'error',
          message: res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('admin.expertQa.categories.error.invalidTitle'),
        });
        return;
      }
      setCategories((prev) => [...prev, res.data!]);
      setNewCategoryTitle('');
      setFeedback({
        variant: 'success',
        message: t('admin.expertQa.categories.created'),
      });
      notifyQaChanged();
    } finally {
      setIsCreatingCategory(false);
    }
  };

  const handleSaveCategoryEdit = async (categoryId: string) => {
    setFeedback(null);
    setBusyCategoryId(categoryId);
    try {
      const res = await appContainer.expertQaService.updateCategoryAsync(
        currentUser,
        categoryId,
        editingCategoryTitle,
      );
      if (!res.ok || !res.data) {
        setFeedback({
          variant: 'error',
          message: res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('admin.expertQa.categories.error.invalidTitle'),
        });
        return;
      }
      setCategories((prev) =>
        prev.map((c) => (c.id === categoryId ? res.data! : c)),
      );
      setEditingCategoryId(null);
      setEditingCategoryTitle('');
      setFeedback({
        variant: 'success',
        message: t('admin.expertQa.categories.updated'),
      });
      notifyQaChanged();
    } finally {
      setBusyCategoryId(null);
    }
  };

  const handleReorderCategory = async (categoryId: string, direction: 'up' | 'down') => {
    setBusyCategoryId(categoryId);
    try {
      const res = await appContainer.expertQaService.reorderCategoryAsync(
        currentUser,
        categoryId,
        direction,
      );
      if (res.ok && res.data) {
        setCategories(res.data);
        notifyQaChanged();
      }
    } finally {
      setBusyCategoryId(null);
    }
  };

  const handleDeleteCategory = async (categoryId: string) => {
    setFeedback(null);
    setBusyCategoryId(categoryId);
    try {
      const res = await appContainer.expertQaService.deleteCategoryAsync(
        currentUser,
        categoryId,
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
      setCategories((prev) => prev.filter((c) => c.id !== categoryId));
      setAllQuestions((prev) =>
        prev.map((q) => (q.categoryId === categoryId ? { ...q, categoryId: undefined } : q)),
      );
      setAllFaqs((prev) =>
        prev.map((f) => (f.categoryId === categoryId ? { ...f, categoryId: undefined } : f)),
      );
      if (categoryFilter === categoryId) {
        setCategoryFilter('all');
      }
      if (faqForm.categoryId === categoryId) {
        setFaqForm((prev) => ({ ...prev, categoryId: '' }));
      }
      setConfirmDeleteCategoryId(null);
      setFeedback({
        variant: 'success',
        message: t('admin.expertQa.categories.deleted'),
      });
      notifyQaChanged();
    } finally {
      setBusyCategoryId(null);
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

        {/* 3 Clear Admin Tabs */}
        <div
          role="tablist"
          aria-label={t('admin.expertQa.title')}
          className="flex flex-wrap items-center gap-2 border-b border-[var(--color-border)] pb-3"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'questions'}
            onClick={() => {
              setActiveTab('questions');
              setFeedback(null);
            }}
            className={`inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-[var(--radius-control)] border transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'questions'
                ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                : 'bg-[var(--color-surface)] text-[var(--color-text)] border-[var(--color-border)] hover:bg-[var(--color-surface-alt)]'
            }`}
          >
            <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('admin.expertQa.tabs.questions')}</span>
            <span className="text-xs opacity-85 tabular-nums-strict">
              ({formatNumber(allQuestions.length, language)})
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'faqs'}
            onClick={() => {
              setActiveTab('faqs');
              setFeedback(null);
            }}
            className={`inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-[var(--radius-control)] border transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'faqs'
                ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                : 'bg-[var(--color-surface)] text-[var(--color-text)] border-[var(--color-border)] hover:bg-[var(--color-surface-alt)]'
            }`}
          >
            <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('admin.expertQa.tabs.faqs')}</span>
            <span className="text-xs opacity-85 tabular-nums-strict">
              ({formatNumber(allFaqs.length, language)})
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'categories'}
            onClick={() => {
              setActiveTab('categories');
              setFeedback(null);
            }}
            className={`inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-[var(--radius-control)] border transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'categories'
                ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                : 'bg-[var(--color-surface)] text-[var(--color-text)] border-[var(--color-border)] hover:bg-[var(--color-surface-alt)]'
            }`}
          >
            <FolderPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('admin.expertQa.tabs.categories')}</span>
            <span className="text-xs opacity-85 tabular-nums-strict">
              ({formatNumber(categories.length, language)})
            </span>
          </button>
        </div>

        {feedback && (
          <Alert
            variant={feedback.variant}
            message={feedback.message}
            onDismiss={() => setFeedback(null)}
          />
        )}

        {/* ================================================================= */}
        {/* TAB 1: User Questions                                             */}
        {/* ================================================================= */}
        {activeTab === 'questions' && (
          <div className="space-y-5">
            {/* 3 KPI Summary Cards */}
            <section className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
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
                <span className="text-2xl font-bold text-[var(--color-warning-text)] tabular-nums-strict">
                  {formatNumber(kpis.pending, language)}
                </span>
              </div>
              <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-4 space-y-1">
                <span className="text-xs text-[var(--color-muted)] block">
                  {t('admin.expertQa.kpi.answered')}
                </span>
                <span className="text-2xl font-bold text-[var(--color-success-text)] tabular-nums-strict">
                  {formatNumber(kpis.answered, language)}
                </span>
              </div>
            </section>

            {/* Filters (category select rendered ONLY if categories.length > 0) */}
            <section
              className={`bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-4 grid grid-cols-1 gap-3 ${
                categories.length > 0 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
              }`}
            >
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
                onChange={(e) =>
                  setStatusFilter(e.target.value as ExpertQaStatus | 'all')
                }
                className="min-h-[40px] px-3 py-2 text-xs sm:text-sm rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)]"
              >
                <option value="all">{t('admin.expertQa.filter.statusAll')}</option>
                <option value="pending">{t('expertQa.status.pending')}</option>
                <option value="answered">{t('expertQa.status.answered')}</option>
                <option value="closed">{t('expertQa.status.closed')}</option>
              </select>

              {categories.length > 0 && (
                <select
                  aria-label={t('expertQa.form.categoryLabel')}
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="min-h-[40px] px-3 py-2 text-xs sm:text-sm rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)]"
                >
                  <option value="all">{t('expertQa.category.all')}</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.title}
                    </option>
                  ))}
                </select>
              )}
            </section>

            {/* Promote to FAQ Modal / Drawer */}
            {promoteDraft && (
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="promote-faq-dialog-title"
                className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
              >
                <form
                  onSubmit={(e) => void handleConfirmPromoteToFaq(e)}
                  className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-[var(--color-surface)] border border-[var(--color-border-strong)] rounded-[var(--radius-card)] shadow-2xl p-5 sm:p-6 space-y-4"
                >
                  <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--color-border)]">
                    <div className="space-y-0.5">
                      <h2
                        id="promote-faq-dialog-title"
                        className="text-base sm:text-lg font-bold text-[var(--color-text)]"
                      >
                        {t('admin.expertQa.promote.modalTitle')}
                      </h2>
                      <p className="text-xs text-[var(--color-muted)]">
                        {t('admin.expertQa.promote.modalSubtitle')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPromoteDraft(null)}
                      aria-label={t('common.cancel')}
                      className="inline-flex items-center justify-center w-9 h-9 rounded-[var(--radius-control)] border border-[var(--color-border)] text-[var(--color-text)] hover:bg-[var(--color-surface-alt)] shrink-0"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  <FormField
                    id="promote-faq-question"
                    label={t('admin.expertQa.faq.questionLabel')}
                    value={promoteDraft.question}
                    onChange={(v) =>
                      setPromoteDraft((prev) => (prev ? { ...prev, question: v } : null))
                    }
                    required
                  />

                  <FormField
                    id="promote-faq-answer"
                    label={t('admin.expertQa.faq.answerLabel')}
                    kind="textarea"
                    rows={5}
                    value={promoteDraft.answer}
                    onChange={(v) =>
                      setPromoteDraft((prev) => (prev ? { ...prev, answer: v } : null))
                    }
                    required
                  />

                  {categories.length > 0 && (
                    <div className="space-y-1.5">
                      <label
                        htmlFor="promote-faq-category"
                        className="block text-sm font-medium text-[var(--color-text)]"
                      >
                        {t('expertQa.form.categoryLabel')}
                      </label>
                      <select
                        id="promote-faq-category"
                        value={promoteDraft.categoryId}
                        onChange={(e) =>
                          setPromoteDraft((prev) =>
                            prev ? { ...prev, categoryId: e.target.value } : null,
                          )
                        }
                        className="w-full min-h-[40px] rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] px-3 py-2 text-sm"
                      >
                        <option value="">
                          {t('expertQa.form.categoryOptionalPlaceholder')}
                        </option>
                        {categories.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="p-3 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)]">
                    <ChannelAgeGroupCheckboxes
                      idPrefix="promote-faq-age"
                      label={t('admin.expertQa.faq.ageGroupsLabel')}
                      value={promoteDraft.ageGroups}
                      onChange={(next) =>
                        setPromoteDraft((prev) =>
                          prev ? { ...prev, ageGroups: next } : null,
                        )
                      }
                    />
                  </div>

                  {promoteDraft.contentTitle && (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] text-xs">
                      <span>
                        {t('expertQa.linkedContentLabel')}:{' '}
                        <strong className="text-[var(--color-text)]">
                          {promoteDraft.contentTitle}
                        </strong>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setPromoteDraft((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  contentId: '',
                                  contentTitle: '',
                                  contentRouteHash: '',
                                }
                              : null,
                          )
                        }
                        className="text-[var(--color-muted)] hover:text-[var(--color-text)] underline"
                      >
                        {t('expertQa.form.removeLinkedContent')}
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[var(--color-border)]">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setPromoteDraft(null)}
                    >
                      {t('common.cancel')}
                    </Button>
                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
                      disabled={isPromoting}
                      startIcon={<Sparkles className="w-4 h-4" />}
                    >
                      {t('admin.expertQa.promote.publishButton')}
                    </Button>
                  </div>
                </form>
              </div>
            )}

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
                  const draft = answerDrafts[item.id] ?? {
                    answerText: item.answerText ?? '',
                    answeredByName:
                      item.answeredByName || t('expertQa.defaultExpertName'),
                  };
                  const isBusy = busyQuestionId === item.id;
                  const categoryName = item.categoryId
                    ? categoryTitleById.get(item.categoryId)
                    : undefined;
                  const canPromote =
                    item.status === 'answered' &&
                    Boolean(item.answerText && item.answerText.trim().length > 0);

                  return (
                    <article
                      key={item.id}
                      className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 space-y-4"
                    >
                      {/* Top Metadata Row */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--color-border)]">
                        <div className="flex flex-wrap items-center gap-2.5 text-xs text-[var(--color-muted)]">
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
                          {categoryName && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-[var(--color-text)]">
                                {categoryName}
                              </span>
                            </>
                          )}
                          {item.promotedFaqId && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 font-semibold text-[var(--color-success-text)]">
                                <CheckCircle2
                                  className="w-3.5 h-3.5 shrink-0"
                                  aria-hidden="true"
                                />
                                <span>{t('admin.expertQa.promote.alreadyPromoted')}</span>
                              </span>
                            </>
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

                      {/* Question Content */}
                      <div className="space-y-2">
                        <h2 className="text-base font-bold text-[var(--color-text)]">
                          {item.subject}
                        </h2>
                        <p className="text-sm text-[var(--color-text)] leading-relaxed whitespace-pre-line break-words bg-[var(--color-surface-alt)]/60 rounded-[var(--radius-control)] p-3.5 border border-[var(--color-border)]">
                          {item.questionText}
                        </p>
                        {item.contentTitle && (
                          <div className="text-xs text-[var(--color-muted)] flex flex-wrap items-center gap-1.5">
                            <span>{t('expertQa.linkedContentLabel')}:</span>
                            {item.contentRouteHash ? (
                              <a
                                href={item.contentRouteHash}
                                className="inline-flex items-center gap-1 font-semibold text-[var(--color-primary)] hover:underline underline-offset-4"
                              >
                                <span>{item.contentTitle}</span>
                                <ExternalLink
                                  className="w-3 h-3 shrink-0"
                                  aria-hidden="true"
                                />
                              </a>
                            ) : (
                              <span className="font-semibold text-[var(--color-text)]">
                                {item.contentTitle}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Direct Personal Expert Reply Form (zero public/private controls) */}
                      <div className="space-y-3 pt-2 border-t border-[var(--color-border)]">
                        <FormField
                          id={`expert-answerer-${item.id}`}
                          label={t('admin.expertQa.answererNameLabel')}
                          value={draft.answeredByName}
                          onChange={(v) =>
                            updateAnswerDraft(item.id, { answeredByName: v })
                          }
                        />

                        <FormField
                          id={`expert-answer-text-${item.id}`}
                          label={t('admin.expertQa.answerTextLabel')}
                          placeholder={t('admin.expertQa.answerTextPlaceholder')}
                          kind="textarea"
                          rows={4}
                          value={draft.answerText}
                          onChange={(v) =>
                            updateAnswerDraft(item.id, { answerText: v })
                          }
                        />

                        {/* Action Bar */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex flex-wrap items-center gap-2">
                            {canPromote && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isBusy}
                                onClick={() => openPromoteModal(item)}
                                startIcon={<Sparkles className="w-4 h-4" />}
                              >
                                {t('admin.expertQa.promote.button')}
                              </Button>
                            )}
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
                            {confirmDeleteQuestionId === item.id ? (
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
                                  onClick={() => setConfirmDeleteQuestionId(null)}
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
                                onClick={() => setConfirmDeleteQuestionId(item.id)}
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
        )}

        {/* ================================================================= */}
        {/* TAB 2: Manage Frequently Asked Questions (FAQ)                    */}
        {/* ================================================================= */}
        {activeTab === 'faqs' && (
          <div className="space-y-6">
            {/* Create / Edit FAQ Form */}
            <form
              onSubmit={(e) => void handleSaveFaq(e)}
              className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--color-border)]">
                <h2 className="text-base font-bold text-[var(--color-text)]">
                  {faqForm.editingId !== null
                    ? t('admin.expertQa.faq.editFormTitle')
                    : t('admin.expertQa.faq.createFormTitle')}
                </h2>
                {faqForm.editingId !== null && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setFaqForm(EMPTY_FAQ_FORM)}
                  >
                    {t('common.cancel')}
                  </Button>
                )}
              </div>

              <FormField
                id="admin-faq-question"
                label={t('admin.expertQa.faq.questionLabel')}
                placeholder={t('admin.expertQa.faq.questionPlaceholder')}
                value={faqForm.question}
                onChange={(v) => setFaqForm((prev) => ({ ...prev, question: v }))}
                required
              />

              <FormField
                id="admin-faq-answer"
                label={t('admin.expertQa.faq.answerLabel')}
                placeholder={t('admin.expertQa.faq.answerPlaceholder')}
                kind="textarea"
                rows={4}
                value={faqForm.answer}
                onChange={(v) => setFaqForm((prev) => ({ ...prev, answer: v }))}
                required
              />

              {/* Optional Admin Category Picker (or quick link to Tab 3 if empty) */}
              <div className="space-y-1.5">
                <label
                  htmlFor="admin-faq-category"
                  className="block text-sm font-medium text-[var(--color-text)]"
                >
                  {t('expertQa.form.categoryLabel')}
                </label>
                {categories.length === 0 ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] text-xs text-[var(--color-muted)]">
                    <span>{t('admin.expertQa.faq.noCategoriesHint')}</span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('categories')}
                      className="font-semibold text-[var(--color-primary)] hover:underline underline-offset-4 whitespace-nowrap"
                    >
                      {t('admin.expertQa.faq.goToCategoriesLink')}
                    </button>
                  </div>
                ) : (
                  <select
                    id="admin-faq-category"
                    value={faqForm.categoryId}
                    onChange={(e) =>
                      setFaqForm((prev) => ({ ...prev, categoryId: e.target.value }))
                    }
                    className="w-full min-h-[40px] rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] px-3 py-2 text-sm"
                  >
                    <option value="">
                      {t('expertQa.form.categoryOptionalPlaceholder')}
                    </option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Multi-Select Age Groups */}
              <div className="p-3.5 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)]">
                <ChannelAgeGroupCheckboxes
                  idPrefix="admin-faq-age"
                  label={t('admin.expertQa.faq.ageGroupsLabel')}
                  value={faqForm.ageGroups}
                  onChange={(next) =>
                    setFaqForm((prev) => ({ ...prev, ageGroups: next }))
                  }
                />
              </div>

              {/* Optional Linked Content Picker */}
              <div className="space-y-2">
                <label
                  htmlFor="admin-faq-content-select"
                  className="block text-sm font-medium text-[var(--color-text)]"
                >
                  {t('admin.expertQa.faq.linkedContentLabel')}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="search"
                    value={contentPickerSearch}
                    onChange={(e) => setContentPickerSearch(e.target.value)}
                    placeholder={t('admin.expertQa.faq.contentSearchPlaceholder')}
                    className="min-h-[40px] px-3 py-2 text-xs sm:text-sm rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] placeholder:text-[var(--color-muted)] border border-[var(--color-border-strong)]"
                  />
                  <select
                    id="admin-faq-content-select"
                    value={faqForm.contentId}
                    onChange={(e) =>
                      setFaqForm((prev) => ({ ...prev, contentId: e.target.value }))
                    }
                    className="min-h-[40px] px-3 py-2 text-xs sm:text-sm rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)]"
                  >
                    <option value="">
                      {t('admin.expertQa.faq.noLinkedContentOption')}
                    </option>
                    {filteredContentOptions.map((item) => (
                      <option key={item.id} value={String(item.id)}>
                        #{item.id} — {item.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Active Toggle & Save Button */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--color-border)]">
                <label className="inline-flex items-center gap-2 text-sm text-[var(--color-text)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={faqForm.isActive}
                    onChange={(e) =>
                      setFaqForm((prev) => ({ ...prev, isActive: e.target.checked }))
                    }
                    className="w-4 h-4 accent-[var(--color-primary)]"
                  />
                  <span>{t('admin.expertQa.faq.isActiveLabel')}</span>
                </label>

                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={isSavingFaq}
                  startIcon={
                    faqForm.editingId !== null ? (
                      <Save className="w-4 h-4" />
                    ) : (
                      <Plus className="w-4 h-4" />
                    )
                  }
                >
                  {faqForm.editingId !== null
                    ? t('admin.expertQa.faq.saveEditButton')
                    : t('admin.expertQa.faq.addButton')}
                </Button>
              </div>
            </form>

            {/* Existing FAQs List */}
            {allFaqs.length === 0 ? (
              <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-8 text-center">
                <p className="text-sm text-[var(--color-muted)]">
                  {t('admin.expertQa.faq.emptyList')}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {allFaqs.map((faq) => {
                  const categoryName = faq.categoryId
                    ? categoryTitleById.get(faq.categoryId)
                    : undefined;
                  const ageSummary =
                    faq.ageGroups.length === CHANNEL_AGE_GROUP_KEYS.length
                      ? t('participation.trustedChannels.allAgesBadge')
                      : faq.ageGroups.map((k) => t(getAgeLabelKey(k))).join('، ');
                  const isBusy = busyFaqId === faq.id;

                  return (
                    <article
                      key={faq.id}
                      className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-4 sm:p-5 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <h3 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
                            {faq.question}
                          </h3>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-muted)]">
                            <Tag
                              label={
                                faq.isActive
                                  ? t('admin.expertQa.faq.statusActive')
                                  : t('admin.expertQa.faq.statusInactive')
                              }
                              variant={faq.isActive ? 'success' : 'neutral'}
                            />
                            {categoryName && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{categoryName}</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span>{ageSummary}</span>
                            {faq.contentTitle && (
                              <>
                                <span aria-hidden="true">·</span>
                                {faq.contentRouteHash ? (
                                  <a
                                    href={faq.contentRouteHash}
                                    className="inline-flex items-center gap-1 font-semibold text-[var(--color-primary)] hover:underline underline-offset-4"
                                  >
                                    <span>{faq.contentTitle}</span>
                                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                                  </a>
                                ) : (
                                  <span>{faq.contentTitle}</span>
                                )}
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isBusy}
                            onClick={() => handleEditFaq(faq)}
                            startIcon={<Edit3 className="w-3.5 h-3.5" />}
                          >
                            {t('admin.expertQa.editButton')}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isBusy}
                            onClick={() => void handleToggleFaqActive(faq)}
                          >
                            {faq.isActive
                              ? t('admin.expertQa.faq.deactivateButton')
                              : t('admin.expertQa.faq.activateButton')}
                          </Button>
                          {confirmDeleteFaqId === faq.id ? (
                            <div className="inline-flex items-center gap-1">
                              <Button
                                type="button"
                                variant="danger"
                                size="sm"
                                disabled={isBusy}
                                onClick={() => void handleDeleteFaq(faq.id)}
                              >
                                {t('admin.expertQa.confirmDeleteButton')}
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setConfirmDeleteFaqId(null)}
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
                              onClick={() => setConfirmDeleteFaqId(faq.id)}
                              startIcon={<Trash2 className="w-3.5 h-3.5" />}
                            >
                              {t('admin.expertQa.deleteItemButton')}
                            </Button>
                          )}
                        </div>
                      </div>

                      <p className="text-xs sm:text-sm text-[var(--color-text)] leading-relaxed whitespace-pre-line break-words bg-[var(--color-surface-alt)]/50 rounded-[var(--radius-control)] p-3 border border-[var(--color-border)]">
                        {faq.answer}
                      </p>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 3: Manage Categories (100% Admin-Controlled, Empty Default)   */}
        {/* ================================================================= */}
        {activeTab === 'categories' && (
          <div className="space-y-5">
            <form
              onSubmit={(e) => void handleCreateCategory(e)}
              className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 space-y-3"
            >
              <div className="space-y-1">
                <h2 className="text-base font-bold text-[var(--color-text)]">
                  {t('admin.expertQa.categories.addTitle')}
                </h2>
                <p className="text-xs text-[var(--color-muted)]">
                  {t('admin.expertQa.categories.addHint')}
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={newCategoryTitle}
                  onChange={(e) => setNewCategoryTitle(e.target.value)}
                  placeholder={t('admin.expertQa.categories.placeholder')}
                  maxLength={80}
                  required
                  className="flex-1 min-h-[42px] px-3.5 py-2 text-sm rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] placeholder:text-[var(--color-muted)] border border-[var(--color-border-strong)]"
                />
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={isCreatingCategory}
                  startIcon={<Plus className="w-4 h-4" />}
                >
                  {t('admin.expertQa.categories.addButton')}
                </Button>
              </div>
            </form>

            {categories.length === 0 ? (
              <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-8 text-center space-y-1.5">
                <p className="text-sm font-semibold text-[var(--color-text)]">
                  {t('admin.expertQa.categories.emptyTitle')}
                </p>
                <p className="text-xs text-[var(--color-muted)] max-w-lg mx-auto leading-relaxed">
                  {t('admin.expertQa.categories.emptyBody')}
                </p>
              </div>
            ) : (
              <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] divide-y divide-[var(--color-border)] overflow-hidden">
                {categories.map((cat, index) => {
                  const isEditing = editingCategoryId === cat.id;
                  const isBusy = busyCategoryId === cat.id;

                  return (
                    <div
                      key={cat.id}
                      className="p-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      {isEditing ? (
                        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
                          <input
                            type="text"
                            value={editingCategoryTitle}
                            onChange={(e) => setEditingCategoryTitle(e.target.value)}
                            maxLength={80}
                            className="flex-1 min-h-[38px] px-3 py-1.5 text-sm rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)]"
                          />
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            disabled={isBusy}
                            onClick={() => void handleSaveCategoryEdit(cat.id)}
                            startIcon={<Save className="w-3.5 h-3.5" />}
                          >
                            {t('admin.expertQa.saveButton')}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setEditingCategoryId(null);
                              setEditingCategoryTitle('');
                            }}
                          >
                            {t('common.cancel')}
                          </Button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="text-xs font-mono text-[var(--color-muted)] tabular-nums-strict">
                            {formatNumber(index + 1, language)}.
                          </span>
                          <span className="text-sm font-semibold text-[var(--color-text)] truncate">
                            {cat.title}
                          </span>
                        </div>
                      )}

                      {!isEditing && (
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={isBusy || index === 0}
                            onClick={() => void handleReorderCategory(cat.id, 'up')}
                            aria-label={t('admin.expertQa.categories.moveUpAria')}
                            className="inline-flex items-center justify-center w-8 h-8 rounded-[var(--radius-control)] border border-[var(--color-border)] text-[var(--color-text)] hover:bg-[var(--color-surface-alt)] disabled:opacity-40"
                          >
                            <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={isBusy || index === categories.length - 1}
                            onClick={() => void handleReorderCategory(cat.id, 'down')}
                            aria-label={t('admin.expertQa.categories.moveDownAria')}
                            className="inline-flex items-center justify-center w-8 h-8 rounded-[var(--radius-control)] border border-[var(--color-border)] text-[var(--color-text)] hover:bg-[var(--color-surface-alt)] disabled:opacity-40"
                          >
                            <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isBusy}
                            onClick={() => {
                              setEditingCategoryId(cat.id);
                              setEditingCategoryTitle(cat.title);
                            }}
                            startIcon={<Edit3 className="w-3.5 h-3.5" />}
                          >
                            {t('admin.expertQa.editButton')}
                          </Button>
                          {confirmDeleteCategoryId === cat.id ? (
                            <div className="inline-flex items-center gap-1">
                              <Button
                                type="button"
                                variant="danger"
                                size="sm"
                                disabled={isBusy}
                                onClick={() => void handleDeleteCategory(cat.id)}
                              >
                                {t('admin.expertQa.confirmDeleteButton')}
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setConfirmDeleteCategoryId(null)}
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
                              onClick={() => setConfirmDeleteCategoryId(cat.id)}
                              startIcon={<Trash2 className="w-3.5 h-3.5" />}
                            >
                              {t('admin.expertQa.deleteItemButton')}
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
