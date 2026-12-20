import {
  CheckCircle2,
  ChevronDown,
  Clock,
  ExternalLink,
  HelpCircle,
  MessageSquarePlus,
  Search,
  Send,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  sanitizeInternalRouteHash,
  type ExpertQuestion,
  type FaqItem,
  type QaCategory,
} from '../../core/services/expertQaService';
import { useAuth } from '../auth/AuthContext';
import { ParticipationLoginGate } from '../components/participation/ParticipationLoginGate';
import { Alert, Button, FormField, Tag } from '../components/ui';
import { useAge } from '../context/AgeContext';
import { useLocale } from '../context/LocaleContext';
import { MainLayout } from '../layouts/MainLayout';
import type { ResourceKey } from '../resources/fa';
import { formatDate, formatNumber } from '../resources/formatters';
import { t } from '../resources/i18n';
import { navigateToHash } from '../router/HashRouter';
import { appContainer } from '../services/appContainer';

export interface AskExpertPageProps {
  currentRoute: string;
}

type AskExpertTab = 'faq' | 'ask' | 'my';

function parseRouteParams(fullHash: string): {
  tab: AskExpertTab;
  contentId: string;
  contentTitle: string;
  contentRouteHash: string;
} {
  const queryIndex = fullHash.indexOf('?');
  if (queryIndex === -1) {
    return { tab: 'faq', contentId: '', contentTitle: '', contentRouteHash: '' };
  }
  const params = new URLSearchParams(fullHash.slice(queryIndex + 1));
  const rawTab = (params.get('tab') ?? '').trim().toLowerCase();
  const contentId = (params.get('contentId') ?? '').trim();
  const contentTitle = (params.get('contentTitle') ?? '').trim();
  const contentRouteHash = sanitizeInternalRouteHash(params.get('contentRoute')) ?? '';

  const tab: AskExpertTab =
    rawTab === 'ask' || rawTab === 'my' || rawTab === 'faq'
      ? rawTab
      : rawTab === 'public'
        ? 'faq'
        : contentId
          ? 'ask'
          : 'faq';

  return { tab, contentId, contentTitle, contentRouteHash };
}

export function AskExpertPage({ currentRoute }: AskExpertPageProps) {
  const { currentUser } = useAuth();
  const { effectiveAgeGroup } = useAge();
  const { language } = useLocale();

  const initialParams = useMemo(() => parseRouteParams(currentRoute), [currentRoute]);
  const [activeTab, setActiveTab] = useState<AskExpertTab>(initialParams.tab);
  const [isModuleEnabled, setIsModuleEnabled] = useState(true);
  const [isCheckingFlags, setIsCheckingFlags] = useState(true);

  // Admin-defined categories (empty [] by default)
  const [categories, setCategories] = useState<QaCategory[]>([]);

  // Tab 1: FAQ state
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [isLoadingFaqs, setIsLoadingFaqs] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedFaqIds, setExpandedFaqIds] = useState<Record<number, boolean>>({});

  // Tab 2: Personal Ask Expert form state
  const [formCategoryId, setFormCategoryId] = useState<string>('');
  const [formSubject, setFormSubject] = useState('');
  const [formQuestionText, setFormQuestionText] = useState('');
  const [attachedContent, setAttachedContent] = useState<{
    id: string;
    title: string;
    routeHash?: string;
  } | null>(() =>
    initialParams.contentId
      ? {
          id: initialParams.contentId,
          title: initialParams.contentTitle || `#${initialParams.contentId}`,
          routeHash: initialParams.contentRouteHash || undefined,
        }
      : null,
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitFeedback, setSubmitFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);

  // Tab 3: My personal questions state
  const [myQuestions, setMyQuestions] = useState<ExpertQuestion[]>([]);
  const [isLoadingMy, setIsLoadingMy] = useState(false);

  useEffect(() => {
    setActiveTab(initialParams.tab);
    if (initialParams.contentId) {
      setAttachedContent({
        id: initialParams.contentId,
        title: initialParams.contentTitle || `#${initialParams.contentId}`,
        routeHash: initialParams.contentRouteHash || undefined,
      });
    }
  }, [initialParams]);

  const categoryTitleById = useMemo(() => {
    const map = new Map<string, string>();
    for (const cat of categories) {
      map.set(cat.id, cat.title);
    }
    return map;
  }, [categories]);

  const loadFlagsAndCategories = useCallback(async () => {
    setIsCheckingFlags(true);
    try {
      await appContainer.ensureInitializedAtStartup();
      const [flags, cats] = await Promise.all([
        appContainer.extensionSettingsService.getPublicExtensionFlagsAsync(),
        appContainer.expertQaService.listCategoriesAsync(),
      ]);
      setIsModuleEnabled(flags.expertQaEnabled);
      setCategories(cats);
      if (cats.length === 0) {
        setCategoryFilter('all');
        setFormCategoryId('');
      }
    } finally {
      setIsCheckingFlags(false);
    }
  }, []);

  useEffect(() => {
    void loadFlagsAndCategories();
    const onExtChange = () => void loadFlagsAndCategories();
    const onQaChange = () => void loadFlagsAndCategories();
    window.addEventListener('meraj:extensions-changed', onExtChange);
    window.addEventListener('meraj:expert-qa-changed', onQaChange);
    return () => {
      window.removeEventListener('meraj:extensions-changed', onExtChange);
      window.removeEventListener('meraj:expert-qa-changed', onQaChange);
    };
  }, [loadFlagsAndCategories]);

  const activeAgeKey = effectiveAgeGroup?.key ?? null;
  const isChildFilterActive = activeAgeKey === 'child';

  const loadFaqs = useCallback(async () => {
    setIsLoadingFaqs(true);
    try {
      await appContainer.ensureInitializedAtStartup();
      const list = await appContainer.expertQaService.listPublicFaqsAsync({
        ageGroupFilter: activeAgeKey,
        categoryId: categoryFilter,
        query: searchQuery,
      });
      setFaqs(list);
    } finally {
      setIsLoadingFaqs(false);
    }
  }, [activeAgeKey, categoryFilter, searchQuery]);

  const loadMyQuestions = useCallback(async () => {
    if (!currentUser || !currentUser.isActive) {
      setMyQuestions([]);
      return;
    }
    setIsLoadingMy(true);
    try {
      await appContainer.ensureInitializedAtStartup();
      const res = await appContainer.expertQaService.listMyQuestionsAsync(currentUser);
      if (res.ok && res.data) {
        setMyQuestions(res.data);
      } else {
        setMyQuestions([]);
      }
    } finally {
      setIsLoadingMy(false);
    }
  }, [currentUser]);

  useEffect(() => {
    if (!isModuleEnabled) return;
    void loadFaqs();
  }, [isModuleEnabled, loadFaqs]);

  useEffect(() => {
    if (!isModuleEnabled) return;
    void loadMyQuestions();
  }, [isModuleEnabled, loadMyQuestions]);

  const handleSelectTab = (nextTab: AskExpertTab) => {
    setActiveTab(nextTab);
    setSubmitFeedback(null);
    const nextUrl = nextTab === 'faq' ? '/ask-expert' : `/ask-expert?tab=${nextTab}`;
    navigateToHash(nextUrl, { replace: true });
  };

  const toggleFaqAccordion = (id: number) => {
    setExpandedFaqIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSubmitQuestion = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitFeedback(null);
    setIsSubmitting(true);
    try {
      const res = await appContainer.expertQaService.submitQuestionAsync(currentUser, {
        categoryId: categories.length > 0 && formCategoryId ? formCategoryId : undefined,
        subject: formSubject,
        questionText: formQuestionText,
        contentId: attachedContent?.id ?? null,
        contentTitle: attachedContent?.title ?? null,
        contentRouteHash: attachedContent?.routeHash ?? null,
      });
      if (!res.ok) {
        setSubmitFeedback({
          variant: 'error',
          message: res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('expertQa.form.error.questionInvalid'),
        });
        return;
      }
      setFormCategoryId('');
      setFormSubject('');
      setFormQuestionText('');
      setAttachedContent(null);
      setSubmitFeedback({
        variant: 'success',
        message: t('expertQa.form.success'),
      });
      window.dispatchEvent(new CustomEvent('meraj:expert-qa-changed'));
      await loadMyQuestions();
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderStatusTag = (status: ExpertQuestion['status']) => {
    if (status === 'answered') {
      return <Tag label={t('expertQa.status.answered')} variant="success" />;
    }
    if (status === 'closed') {
      return <Tag label={t('expertQa.status.closed')} variant="neutral" />;
    }
    return <Tag label={t('expertQa.status.pending')} variant="warning" />;
  };

  return (
    <MainLayout currentRoute={currentRoute}>
      <div className="max-w-5xl mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Clean Editorial Header */}
        <header className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5 min-w-0 max-w-2xl">
              <h1 className="text-xl sm:text-2xl font-bold text-[var(--color-text)] text-balance">
                {t('expertQa.page.title')}
              </h1>
              <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
                {t('expertQa.page.subtitle')}
              </p>
            </div>
            {isModuleEnabled && activeTab !== 'ask' && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => handleSelectTab('ask')}
                startIcon={<MessageSquarePlus className="w-4 h-4" />}
              >
                {t('expertQa.tabs.ask')}
              </Button>
            )}
          </div>
        </header>

        {!isCheckingFlags && !isModuleEnabled ? (
          <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-6 sm:p-8 text-center space-y-4">
            <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)]">
              {t('expertQa.disabled.title')}
            </h2>
            <p className="text-xs sm:text-sm text-[var(--color-muted)] max-w-md mx-auto leading-relaxed">
              {t('expertQa.disabled.body')}
            </p>
            <div className="pt-1">
              <Button
                type="button"
                variant="outline"
                onClick={() => navigateToHash('/')}
              >
                {t('layout.nav.home')}
              </Button>
            </div>
          </section>
        ) : (
          <>
            {/* 3 Clean Functional Tabs */}
            <div
              role="tablist"
              aria-label={t('expertQa.page.title')}
              className="flex flex-wrap items-center gap-2 border-b border-[var(--color-border)] pb-3"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'faq'}
                onClick={() => handleSelectTab('faq')}
                className={`inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-[var(--radius-control)] border transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'faq'
                    ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                    : 'bg-[var(--color-surface)] text-[var(--color-text)] border-[var(--color-border)] hover:bg-[var(--color-surface-alt)]'
                }`}
              >
                <HelpCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t('expertQa.tabs.faq')}</span>
                {faqs.length > 0 && (
                  <span className="text-xs opacity-85 tabular-nums-strict">
                    ({formatNumber(faqs.length, language)})
                  </span>
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'ask'}
                onClick={() => handleSelectTab('ask')}
                className={`inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-[var(--radius-control)] border transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'ask'
                    ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                    : 'bg-[var(--color-surface)] text-[var(--color-text)] border-[var(--color-border)] hover:bg-[var(--color-surface-alt)]'
                }`}
              >
                <MessageSquarePlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t('expertQa.tabs.ask')}</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'my'}
                onClick={() => handleSelectTab('my')}
                className={`inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-[var(--radius-control)] border transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'my'
                    ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                    : 'bg-[var(--color-surface)] text-[var(--color-text)] border-[var(--color-border)] hover:bg-[var(--color-surface-alt)]'
                }`}
              >
                <UserCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t('expertQa.tabs.my')}</span>
                {currentUser && myQuestions.length > 0 && (
                  <span className="text-xs opacity-85 tabular-nums-strict">
                    ({formatNumber(myQuestions.length, language)})
                  </span>
                )}
              </button>
            </div>

            {/* TAB 1: Frequently Asked Questions (Accordion — Open to Guests & Members) */}
            {activeTab === 'faq' && (
              <section className="space-y-4">
                {isChildFilterActive && (
                  <Alert
                    variant="info"
                    message={t('expertQa.faq.childFilterNotice')}
                  />
                )}

                {/* Search + Optional Category Filter Chips (rendered ONLY if admin defined >= 1 category) */}
                <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-4 space-y-3">
                  <div className="relative">
                    <Search
                      className="w-4 h-4 text-[var(--color-muted)] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={t('expertQa.faq.searchPlaceholder')}
                      className="w-full min-h-[42px] ps-9 pe-3 py-2 text-sm rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] placeholder:text-[var(--color-muted)] border border-[var(--color-border-strong)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-primary)]"
                    />
                  </div>

                  {categories.length > 0 && (
                    <div
                      role="group"
                      aria-label={t('expertQa.form.categoryLabel')}
                      className="flex flex-wrap items-center gap-2 pt-1"
                    >
                      <button
                        type="button"
                        aria-pressed={categoryFilter === 'all'}
                        onClick={() => setCategoryFilter('all')}
                        className={`min-h-[34px] px-3 py-1 text-xs font-semibold rounded-[var(--radius-control)] border transition-colors whitespace-nowrap ${
                          categoryFilter === 'all'
                            ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                            : 'bg-[var(--color-surface-alt)] text-[var(--color-text)] border-[var(--color-border)] hover:border-[var(--color-primary)]'
                        }`}
                      >
                        {t('expertQa.category.all')}
                      </button>
                      {categories.map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          aria-pressed={categoryFilter === cat.id}
                          onClick={() => setCategoryFilter(cat.id)}
                          className={`min-h-[34px] px-3 py-1 text-xs font-semibold rounded-[var(--radius-control)] border transition-colors whitespace-nowrap ${
                            categoryFilter === cat.id
                              ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                              : 'bg-[var(--color-surface-alt)] text-[var(--color-text)] border-[var(--color-border)] hover:border-[var(--color-primary)]'
                          }`}
                        >
                          {cat.title}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {isLoadingFaqs ? (
                  <p className="text-sm text-[var(--color-muted)] py-8 text-center">
                    {t('common.loading')}
                  </p>
                ) : faqs.length === 0 ? (
                  <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-8 text-center space-y-3">
                    <h2 className="text-base font-bold text-[var(--color-text)]">
                      {t('expertQa.faq.emptyTitle')}
                    </h2>
                    <p className="text-xs sm:text-sm text-[var(--color-muted)] max-w-md mx-auto leading-relaxed">
                      {t('expertQa.faq.emptyBody')}
                    </p>
                    <div className="pt-1">
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => handleSelectTab('ask')}
                        startIcon={<MessageSquarePlus className="w-4 h-4" />}
                      >
                        {t('expertQa.faq.emptyCta')}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] divide-y divide-[var(--color-border)] overflow-hidden">
                    {faqs.map((item) => {
                      const isOpen = Boolean(expandedFaqIds[item.id]);
                      const categoryName = item.categoryId
                        ? categoryTitleById.get(item.categoryId)
                        : undefined;
                      const panelId = `faq-panel-${item.id}`;

                      return (
                        <article key={item.id}>
                          <button
                            type="button"
                            aria-expanded={isOpen}
                            aria-controls={panelId}
                            onClick={() => toggleFaqAccordion(item.id)}
                            className="w-full text-start px-5 py-4 flex items-start justify-between gap-4 hover:bg-[var(--color-surface-alt)]/60 transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--color-primary)]"
                          >
                            <div className="space-y-1 min-w-0">
                              <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)] leading-snug">
                                {item.question}
                              </h2>
                              {(categoryName || item.contentTitle) && (
                                <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-muted)]">
                                  {categoryName && <span>{categoryName}</span>}
                                  {categoryName && item.contentTitle && (
                                    <span aria-hidden="true">·</span>
                                  )}
                                  {item.contentTitle && (
                                    <span>
                                      {t('expertQa.linkedContentLabel')}:{' '}
                                      {item.contentTitle}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                            <ChevronDown
                              className={`w-5 h-5 text-[var(--color-muted)] shrink-0 mt-0.5 transition-transform duration-200 ${
                                isOpen ? 'rotate-180 text-[var(--color-primary)]' : ''
                              }`}
                              aria-hidden="true"
                            />
                          </button>

                          {isOpen && (
                            <div
                              id={panelId}
                              className="px-5 pb-5 pt-1 bg-[var(--color-surface-alt)]/40 space-y-3"
                            >
                              <p className="text-sm text-[var(--color-text)] leading-relaxed whitespace-pre-line break-words">
                                {item.answer}
                              </p>
                              {item.contentTitle && item.contentRouteHash && (
                                <div className="pt-1">
                                  <a
                                    href={item.contentRouteHash}
                                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-primary)] hover:underline underline-offset-4"
                                  >
                                    <span>
                                      {t('expertQa.linkedContentLabel')}:{' '}
                                      {item.contentTitle}
                                    </span>
                                    <ExternalLink
                                      className="w-3.5 h-3.5 shrink-0"
                                      aria-hidden="true"
                                    />
                                  </a>
                                </div>
                              )}
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* TAB 2: Personal Ask an Expert Form (Behind Login Gate) */}
            {activeTab === 'ask' && (
              <section>
                {!currentUser || !currentUser.isActive ? (
                  <ParticipationLoginGate
                    returnHash={
                      currentRoute.includes('?')
                        ? currentRoute
                        : '#/ask-expert?tab=ask'
                    }
                    titleKey="expertQa.guest.ask.title"
                    subtitleKey="expertQa.guest.ask.subtitle"
                  />
                ) : (
                  <form
                    onSubmit={(e) => void handleSubmitQuestion(e)}
                    className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-4"
                  >
                    <div className="space-y-1">
                      <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)]">
                        {t('expertQa.form.title')}
                      </h2>
                      <p className="text-xs sm:text-sm text-[var(--color-muted)]">
                        {t('expertQa.form.subtitle')}
                      </p>
                    </div>

                    {submitFeedback && (
                      <div className="space-y-2">
                        <Alert
                          variant={submitFeedback.variant}
                          message={submitFeedback.message}
                          onDismiss={() => setSubmitFeedback(null)}
                        />
                        {submitFeedback.variant === 'success' && (
                          <div>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => handleSelectTab('my')}
                              startIcon={<UserCheck className="w-4 h-4" />}
                            >
                              {t('expertQa.form.viewMyQuestions')}
                            </Button>
                          </div>
                        )}
                      </div>
                    )}

                    {attachedContent && (
                      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border-strong)] text-xs sm:text-sm">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[var(--color-muted)] shrink-0">
                            {t('expertQa.linkedContentLabel')}:
                          </span>
                          <span className="font-semibold text-[var(--color-text)] truncate">
                            {attachedContent.title}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setAttachedContent(null)}
                          className="inline-flex items-center gap-1 text-xs text-[var(--color-muted)] hover:text-[var(--color-text)] px-2 py-1 rounded border border-[var(--color-border)]"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{t('expertQa.form.removeLinkedContent')}</span>
                        </button>
                      </div>
                    )}

                    {/* Category select rendered ONLY when admin created >= 1 category */}
                    {categories.length > 0 && (
                      <div className="space-y-1.5">
                        <label
                          htmlFor="expert-qa-category"
                          className="block text-sm font-medium text-[var(--color-text)]"
                        >
                          {t('expertQa.form.categoryLabel')}
                        </label>
                        <select
                          id="expert-qa-category"
                          value={formCategoryId}
                          onChange={(e) => setFormCategoryId(e.target.value)}
                          className="w-full min-h-[42px] rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] px-3.5 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-primary)]"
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

                    <FormField
                      id="expert-qa-subject"
                      label={t('expertQa.form.subjectLabel')}
                      placeholder={t('expertQa.form.subjectPlaceholder')}
                      value={formSubject}
                      onChange={setFormSubject}
                      required
                    />

                    <FormField
                      id="expert-qa-question"
                      label={t('expertQa.form.questionLabel')}
                      placeholder={t('expertQa.form.questionPlaceholder')}
                      kind="textarea"
                      rows={5}
                      value={formQuestionText}
                      onChange={setFormQuestionText}
                      required
                    />

                    <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs text-[var(--color-muted)]">
                        {t('expertQa.form.replyDeliveryHint')}
                      </p>
                      <Button
                        type="submit"
                        variant="primary"
                        disabled={isSubmitting}
                        startIcon={<Send className="w-4 h-4" />}
                      >
                        {isSubmitting
                          ? t('expertQa.form.submittingButton')
                          : t('expertQa.form.submitButton')}
                      </Button>
                    </div>
                  </form>
                )}
              </section>
            )}

            {/* TAB 3: My Personal Questions (Behind Login Gate) */}
            {activeTab === 'my' && (
              <section className="space-y-4">
                {!currentUser || !currentUser.isActive ? (
                  <ParticipationLoginGate
                    returnHash="#/ask-expert?tab=my"
                    titleKey="expertQa.guest.my.title"
                    subtitleKey="expertQa.guest.my.subtitle"
                  />
                ) : isLoadingMy ? (
                  <p className="text-sm text-[var(--color-muted)] py-8 text-center">
                    {t('common.loading')}
                  </p>
                ) : myQuestions.length === 0 ? (
                  <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-8 text-center space-y-3">
                    <p className="text-sm text-[var(--color-muted)]">
                      {t('expertQa.my.empty')}
                    </p>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() => handleSelectTab('ask')}
                      startIcon={<MessageSquarePlus className="w-4 h-4" />}
                    >
                      {t('expertQa.tabs.ask')}
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {myQuestions.map((item) => {
                      const categoryName = item.categoryId
                        ? categoryTitleById.get(item.categoryId)
                        : undefined;
                      return (
                        <article
                          key={item.id}
                          className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2.5 text-xs text-[var(--color-muted)]">
                              {renderStatusTag(item.status)}
                              {categoryName && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-medium text-[var(--color-text)]">
                                    {categoryName}
                                  </span>
                                </>
                              )}
                            </div>
                            <span className="text-xs text-[var(--color-muted)] tabular-nums-strict">
                              {formatDate(item.createdAt, language)}
                            </span>
                          </div>

                          <h2 className="text-base font-bold text-[var(--color-text)]">
                            {item.subject}
                          </h2>

                          <p className="text-sm text-[var(--color-text)] leading-relaxed whitespace-pre-line break-words">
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

                          {item.answerText ? (
                            <div className="rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] p-4 space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[var(--color-primary)]">
                                <span className="inline-flex items-center gap-1.5">
                                  <ShieldCheck
                                    className="w-4 h-4 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>
                                    {t('expertQa.answerHeader', {
                                      name:
                                        item.answeredByName ||
                                        t('expertQa.defaultExpertName'),
                                    })}
                                  </span>
                                </span>
                                {item.answeredAt && (
                                  <span className="text-xs text-[var(--color-muted)] font-normal tabular-nums-strict">
                                    {formatDate(item.answeredAt, language)}
                                  </span>
                                )}
                              </div>
                              <p className="text-sm text-[var(--color-text)] leading-relaxed whitespace-pre-line break-words">
                                {item.answerText}
                              </p>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 text-xs text-[var(--color-muted)] pt-1">
                              {item.status === 'closed' ? (
                                <CheckCircle2
                                  className="w-3.5 h-3.5 shrink-0"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Clock
                                  className="w-3.5 h-3.5 shrink-0"
                                  aria-hidden="true"
                                />
                              )}
                              <span>
                                {item.status === 'closed'
                                  ? t('expertQa.status.closed')
                                  : t('expertQa.my.awaitingAnswer')}
                              </span>
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </MainLayout>
  );
}
