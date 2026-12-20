import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Globe,
  HelpCircle,
  Lock,
  MessageSquarePlus,
  Search,
  Send,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  EXPERT_QA_CATEGORIES,
  sanitizeInternalRouteHash,
  type ExpertQaCategory,
  type ExpertQuestion,
} from '../../core/services/expertQaService';
import { CHANNEL_AGE_GROUP_KEYS } from '../../core/services/extensionSettingsService';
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

type AskExpertTab = 'public' | 'ask' | 'my';

function parseRouteParams(fullHash: string): {
  tab: AskExpertTab;
  contentId: string;
  contentTitle: string;
  contentRouteHash: string;
} {
  const queryIndex = fullHash.indexOf('?');
  if (queryIndex === -1) {
    return { tab: 'public', contentId: '', contentTitle: '', contentRouteHash: '' };
  }
  const params = new URLSearchParams(fullHash.slice(queryIndex + 1));
  const rawTab = (params.get('tab') ?? '').trim().toLowerCase();
  const contentId = (params.get('contentId') ?? '').trim();
  const contentTitle = (params.get('contentTitle') ?? '').trim();
  const contentRouteHash = sanitizeInternalRouteHash(params.get('contentRoute')) ?? '';

  const tab: AskExpertTab =
    rawTab === 'ask' || rawTab === 'my' || rawTab === 'public'
      ? rawTab
      : contentId
        ? 'ask'
        : 'public';

  return { tab, contentId, contentTitle, contentRouteHash };
}

export function getExpertCategoryLabelKey(category: ExpertQaCategory): ResourceKey {
  switch (category) {
    case 'content':
      return 'expertQa.category.content';
    case 'site':
      return 'expertQa.category.site';
    case 'religious':
      return 'expertQa.category.religious';
    case 'political':
      return 'expertQa.category.political';
    case 'family_edu':
      return 'expertQa.category.family_edu';
    case 'other':
    default:
      return 'expertQa.category.other';
  }
}

function getAgeChoiceLabelKey(key: 'child' | 'teen' | 'youth'): ResourceKey {
  if (key === 'child') return 'participation.ageChoice.child';
  if (key === 'teen') return 'participation.ageChoice.teen';
  return 'participation.ageChoice.youth';
}

export function AskExpertPage({ currentRoute }: AskExpertPageProps) {
  const { currentUser } = useAuth();
  const { effectiveAgeGroup } = useAge();
  const { language } = useLocale();

  const initialParams = useMemo(() => parseRouteParams(currentRoute), [currentRoute]);
  const [activeTab, setActiveTab] = useState<AskExpertTab>(initialParams.tab);
  const [isModuleEnabled, setIsModuleEnabled] = useState(true);
  const [isCheckingFlags, setIsCheckingFlags] = useState(true);

  // Tab 1: Public Q&A state
  const [publicQuestions, setPublicQuestions] = useState<ExpertQuestion[]>([]);
  const [isLoadingPublic, setIsLoadingPublic] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<ExpertQaCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Tab 2: Submit form state
  const [formCategory, setFormCategory] = useState<ExpertQaCategory>(
    initialParams.contentId ? 'content' : 'religious',
  );
  const [formSubject, setFormSubject] = useState('');
  const [formQuestionText, setFormQuestionText] = useState('');
  const [formPreferPrivate, setFormPreferPrivate] = useState(false);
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

  // Tab 3: My questions state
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
      setFormCategory('content');
    }
  }, [initialParams]);

  const loadFlags = useCallback(async () => {
    setIsCheckingFlags(true);
    try {
      await appContainer.ensureInitializedAtStartup();
      const flags =
        await appContainer.extensionSettingsService.getPublicExtensionFlagsAsync();
      setIsModuleEnabled(flags.expertQaEnabled);
    } finally {
      setIsCheckingFlags(false);
    }
  }, []);

  useEffect(() => {
    void loadFlags();
    const handler = () => void loadFlags();
    window.addEventListener('meraj:extensions-changed', handler);
    return () => window.removeEventListener('meraj:extensions-changed', handler);
  }, [loadFlags]);

  const activeAgeKey = effectiveAgeGroup?.key ?? null;
  const isChildFilterActive = activeAgeKey === 'child';

  const loadPublicQuestions = useCallback(async () => {
    setIsLoadingPublic(true);
    try {
      await appContainer.ensureInitializedAtStartup();
      const list = await appContainer.expertQaService.listPublicQuestionsAsync({
        category: categoryFilter,
        search: searchQuery,
        activeAgeKey,
      });
      setPublicQuestions(list);
    } finally {
      setIsLoadingPublic(false);
    }
  }, [categoryFilter, searchQuery, activeAgeKey]);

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
    void loadPublicQuestions();
  }, [isModuleEnabled, loadPublicQuestions]);

  useEffect(() => {
    if (!isModuleEnabled) return;
    void loadMyQuestions();
  }, [isModuleEnabled, loadMyQuestions]);

  const handleSelectTab = (nextTab: AskExpertTab) => {
    setActiveTab(nextTab);
    setSubmitFeedback(null);
    const nextUrl = nextTab === 'public' ? '/ask-expert' : `/ask-expert?tab=${nextTab}`;
    navigateToHash(nextUrl, { replace: true });
  };

  const handleSubmitQuestion = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitFeedback(null);
    setIsSubmitting(true);
    try {
      const res = await appContainer.expertQaService.submitQuestionAsync(currentUser, {
        category: formCategory,
        subject: formSubject,
        questionText: formQuestionText,
        preferredPrivacy: formPreferPrivate ? 'private' : 'public_ok',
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
      setFormSubject('');
      setFormQuestionText('');
      setFormPreferPrivate(false);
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

  const renderStatusBadge = (status: ExpertQuestion['status']) => {
    if (status === 'answered') {
      return <Tag label={t('expertQa.status.answered')} variant="success" />;
    }
    if (status === 'closed') {
      return <Tag label={t('expertQa.status.closed')} variant="neutral" />;
    }
    return <Tag label={t('expertQa.status.pending')} variant="warning" />;
  };

  const renderAgeTags = (ageGroups: ExpertQuestion['ageGroups']) => {
    if (ageGroups.length === CHANNEL_AGE_GROUP_KEYS.length) {
      return (
        <Tag
          label={t('participation.trustedChannels.allAgesBadge')}
          variant="neutral"
        />
      );
    }
    return ageGroups.map((key) => (
      <Tag key={key} label={t(getAgeChoiceLabelKey(key))} variant="neutral" />
    ));
  };

  return (
    <MainLayout currentRoute={currentRoute}>
      <div className="max-w-5xl mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Hero Header */}
        <header className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--color-primary)]">
                <HelpCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t('expertQa.badge')}</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-[var(--color-text)]">
                {t('expertQa.page.title')}
              </h1>
              <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed max-w-3xl">
                {t('expertQa.page.subtitle')}
              </p>
            </div>
            {isModuleEnabled && (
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
            {/* 3-Tab Switcher */}
            <div
              role="tablist"
              aria-label={t('expertQa.page.title')}
              className="flex flex-wrap items-center gap-2 border-b border-[var(--color-border)] pb-3"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'public'}
                onClick={() => handleSelectTab('public')}
                className={`inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-[var(--radius-control)] border transition-colors ${
                  activeTab === 'public'
                    ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                    : 'bg-[var(--color-surface)] text-[var(--color-text)] border-[var(--color-border)] hover:bg-[var(--color-surface-alt)]'
                }`}
              >
                <Globe className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t('expertQa.tabs.public')}</span>
                <span className="text-[11px] opacity-85 tabular-nums-strict">
                  ({formatNumber(publicQuestions.length, language)})
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'ask'}
                onClick={() => handleSelectTab('ask')}
                className={`inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-[var(--radius-control)] border transition-colors ${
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
                className={`inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-[var(--radius-control)] border transition-colors ${
                  activeTab === 'my'
                    ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                    : 'bg-[var(--color-surface)] text-[var(--color-text)] border-[var(--color-border)] hover:bg-[var(--color-surface-alt)]'
                }`}
              >
                <UserCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t('expertQa.tabs.my')}</span>
                {currentUser && (
                  <span className="text-[11px] opacity-85 tabular-nums-strict">
                    ({formatNumber(myQuestions.length, language)})
                  </span>
                )}
              </button>
            </div>

            {/* TAB 1: Public Answered Q&A */}
            {activeTab === 'public' && (
              <section className="space-y-4">
                {isChildFilterActive && (
                  <Alert
                    variant="info"
                    message={t('expertQa.public.childFilterNotice')}
                  />
                )}

                {/* Filters */}
                <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-4 flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1 min-w-0">
                    <Search
                      className="w-4 h-4 text-[var(--color-muted)] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={t('expertQa.public.searchPlaceholder')}
                      className="w-full min-h-[40px] ps-9 pe-3 py-2 text-sm rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] placeholder:text-[var(--color-muted)] border border-[var(--color-border-strong)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-primary)]"
                    />
                  </div>
                  <select
                    aria-label={t('expertQa.form.categoryLabel')}
                    value={categoryFilter}
                    onChange={(e) =>
                      setCategoryFilter(e.target.value as ExpertQaCategory | 'all')
                    }
                    className="min-h-[40px] px-3 py-2 text-sm rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)]"
                  >
                    <option value="all">{t('expertQa.category.all')}</option>
                    {EXPERT_QA_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {t(getExpertCategoryLabelKey(cat))}
                      </option>
                    ))}
                  </select>
                </div>

                {isLoadingPublic ? (
                  <p className="text-sm text-[var(--color-muted)] py-6 text-center">
                    {t('common.loading')}
                  </p>
                ) : publicQuestions.length === 0 ? (
                  <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-6 sm:p-8 text-center space-y-3">
                    <p className="text-sm text-[var(--color-muted)]">
                      {t('expertQa.public.empty')}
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
                    {publicQuestions.map((item) => (
                      <article
                        key={item.id}
                        className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-4 sm:p-5 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <Tag
                              label={t(getExpertCategoryLabelKey(item.category))}
                              variant="primary"
                            />
                            {renderAgeTags(item.ageGroups)}
                          </div>
                          <span className="text-[11px] text-[var(--color-muted)] tabular-nums-strict">
                            {formatDate(item.answeredAt ?? item.createdAt, language)}
                          </span>
                        </div>

                        <h2 className="text-base font-bold text-[var(--color-text)]">
                          {item.subject}
                        </h2>

                        <p className="text-sm text-[var(--color-text)] leading-relaxed whitespace-pre-line break-words">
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

                        {item.answerText && (
                          <div className="rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] border-s-4 border-s-[var(--color-primary)] p-3.5 sm:p-4 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[var(--color-primary)]">
                              <span className="inline-flex items-center gap-1.5">
                                <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                                <span>
                                  {t('expertQa.answerHeader', {
                                    name: item.answeredByName || t('expertQa.defaultExpertName'),
                                  })}
                                </span>
                              </span>
                            </div>
                            <p className="text-sm text-[var(--color-text)] leading-relaxed whitespace-pre-line break-words">
                              {item.answerText}
                            </p>
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* TAB 2: Ask a New Question (Login Gate) */}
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

                    <div className="space-y-1.5">
                      <label
                        htmlFor="expert-qa-category"
                        className="block text-sm font-medium text-[var(--color-text)]"
                      >
                        {t('expertQa.form.categoryLabel')}
                      </label>
                      <select
                        id="expert-qa-category"
                        value={formCategory}
                        onChange={(e) =>
                          setFormCategory(e.target.value as ExpertQaCategory)
                        }
                        className="w-full min-h-[42px] rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] px-3.5 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-primary)]"
                      >
                        {EXPERT_QA_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {t(getExpertCategoryLabelKey(cat))}
                          </option>
                        ))}
                      </select>
                    </div>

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

                    <label className="flex items-start gap-2.5 p-3 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] cursor-pointer text-xs sm:text-sm text-[var(--color-text)]">
                      <input
                        type="checkbox"
                        checked={formPreferPrivate}
                        onChange={(e) => setFormPreferPrivate(e.target.checked)}
                        className="mt-0.5 w-4 h-4 accent-[var(--color-primary)] shrink-0"
                      />
                      <span className="space-y-0.5">
                        <span className="font-semibold block">
                          {t('expertQa.form.preferPrivateLabel')}
                        </span>
                        <span className="text-xs text-[var(--color-muted)] block">
                          {t('expertQa.form.preferPrivateHint')}
                        </span>
                      </span>
                    </label>

                    <div className="pt-1 flex justify-end">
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

            {/* TAB 3: My Questions (Login Gate) */}
            {activeTab === 'my' && (
              <section className="space-y-4">
                {!currentUser || !currentUser.isActive ? (
                  <ParticipationLoginGate
                    returnHash="#/ask-expert?tab=my"
                    titleKey="expertQa.guest.my.title"
                    subtitleKey="expertQa.guest.my.subtitle"
                  />
                ) : isLoadingMy ? (
                  <p className="text-sm text-[var(--color-muted)] py-6 text-center">
                    {t('common.loading')}
                  </p>
                ) : myQuestions.length === 0 ? (
                  <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-6 sm:p-8 text-center space-y-3">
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
                    {myQuestions.map((item) => (
                      <article
                        key={item.id}
                        className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-4 sm:p-5 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            {renderStatusBadge(item.status)}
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
                          </div>
                          <span className="text-[11px] text-[var(--color-muted)] tabular-nums-strict">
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

                        {item.answerText ? (
                          <div className="rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] border-s-4 border-s-[var(--color-primary)] p-3.5 sm:p-4 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[var(--color-primary)]">
                              <span className="inline-flex items-center gap-1.5">
                                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                                <span>
                                  {t('expertQa.answerHeader', {
                                    name: item.answeredByName || t('expertQa.defaultExpertName'),
                                  })}
                                </span>
                              </span>
                              {item.answeredAt && (
                                <span className="text-[11px] text-[var(--color-muted)] tabular-nums-strict">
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
                            {item.preferredPrivacy === 'private' ? (
                              <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            ) : (
                              <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            )}
                            <span>{t('expertQa.my.awaitingAnswer')}</span>
                          </div>
                        )}
                      </article>
                    ))}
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
