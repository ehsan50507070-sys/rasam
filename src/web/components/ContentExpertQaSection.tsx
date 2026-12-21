import {
  ChevronDown,
  ChevronUp,
  HelpCircle,
  MessageSquarePlus,
  Send,
  Sparkles,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { FaqItem, QaCategory } from '../../core/services/expertQaService';
import {
  DEFAULT_AI_DAILY_QUOTA_PER_USER,
  type ExtensionModuleFlags,
} from '../../core/services/extensionSettingsService';
import { useAuth } from '../auth/AuthContext';
import { useAge } from '../context/AgeContext';
import { useLocale } from '../context/LocaleContext';
import type { ResourceKey } from '../resources/fa';
import { formatNumber } from '../resources/formatters';
import { t } from '../resources/i18n';
import { navigateToHash } from '../router/HashRouter';
import { appContainer } from '../services/appContainer';
import { ParticipationLoginGate } from './participation/ParticipationLoginGate';
import { Alert, Button, FormField, Tag } from './ui';

export interface ContentExpertQaSectionProps {
  contentId: number | string;
  contentTitle: string;
  contentRouteHash: string;
  contentAgeGroupKeys?: readonly string[];
}

export function ContentExpertQaSection({
  contentId,
  contentTitle,
  contentRouteHash,
}: ContentExpertQaSectionProps) {
  const { currentUser } = useAuth();
  const { effectiveAgeGroup } = useAge();
  const { language } = useLocale();

  const [flags, setFlags] = useState<ExtensionModuleFlags>({
    trustedChannelsEnabled: true,
    culturalVowEnabled: true,
    expertQaEnabled: true,
    aiAssistantPlaceholderEnabled: false,
    aiDailyQuotaPerUser: DEFAULT_AI_DAILY_QUOTA_PER_USER,
    clubModuleEnabled: false,
  });
  const [flagsLoaded, setFlagsLoaded] = useState(false);
  const [activeMode, setActiveMode] = useState<'expert' | 'ai'>('expert');

  const [categories, setCategories] = useState<QaCategory[]>([]);
  const [contentFaqs, setContentFaqs] = useState<FaqItem[]>([]);
  const [isLoadingFaqs, setIsLoadingFaqs] = useState(false);
  const [expandedFaqIds, setExpandedFaqIds] = useState<Record<number, boolean>>({});
  const [isAskOpen, setIsAskOpen] = useState(false);

  const [categoryId, setCategoryId] = useState('');
  const [subject, setSubject] = useState('');
  const [questionText, setQuestionText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);

  const loadFlags = useCallback(async () => {
    await appContainer.ensureInitializedAtStartup();
    const loaded =
      await appContainer.extensionSettingsService.getPublicExtensionFlagsAsync();
    setFlags(loaded);
    setFlagsLoaded(true);
    if (!loaded.aiAssistantPlaceholderEnabled) {
      setActiveMode('expert');
    }
  }, []);

  useEffect(() => {
    void loadFlags();
    const handler = () => void loadFlags();
    window.addEventListener('meraj:extensions-changed', handler);
    return () => window.removeEventListener('meraj:extensions-changed', handler);
  }, [loadFlags]);

  const activeAgeKey = effectiveAgeGroup?.key ?? null;

  const loadFaqsAndCategories = useCallback(async () => {
    if (!flags.expertQaEnabled) {
      setContentFaqs([]);
      return;
    }
    setIsLoadingFaqs(true);
    try {
      await appContainer.ensureInitializedAtStartup();
      const [faqList, cats] = await Promise.all([
        appContainer.expertQaService.listPublicFaqsAsync({
          contentId,
          ageGroupFilter: activeAgeKey,
        }),
        appContainer.expertQaService.listCategoriesAsync(),
      ]);
      setContentFaqs(faqList);
      setCategories(cats);
      if (cats.length === 0) {
        setCategoryId('');
      }
    } finally {
      setIsLoadingFaqs(false);
    }
  }, [contentId, activeAgeKey, flags.expertQaEnabled]);

  useEffect(() => {
    if (!flagsLoaded || !flags.expertQaEnabled) return;
    void loadFaqsAndCategories();
    const handler = () => void loadFaqsAndCategories();
    window.addEventListener('meraj:expert-qa-changed', handler);
    return () => window.removeEventListener('meraj:expert-qa-changed', handler);
  }, [flagsLoaded, flags.expertQaEnabled, loadFaqsAndCategories]);

  if (!flagsLoaded || !flags.expertQaEnabled) {
    return null;
  }

  const aiStatus = appContainer.aiAssistantAdapter.getStatus(
    flags.aiDailyQuotaPerUser,
  );

  const handleQuickSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFeedback(null);
    setIsSubmitting(true);
    try {
      const res = await appContainer.expertQaService.submitQuestionAsync(currentUser, {
        categoryId: categories.length > 0 && categoryId ? categoryId : undefined,
        subject,
        questionText,
        contentId,
        contentTitle,
        contentRouteHash,
      });
      if (!res.ok) {
        setFeedback({
          variant: 'error',
          message: res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('expertQa.form.error.questionInvalid'),
        });
        return;
      }
      setCategoryId('');
      setSubject('');
      setQuestionText('');
      setFeedback({
        variant: 'success',
        message: t('expertQa.form.success'),
      });
      window.dispatchEvent(new CustomEvent('meraj:expert-qa-changed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section
      aria-labelledby="content-expert-qa-heading"
      className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-4 sm:p-6 space-y-4"
    >
      {/* Header + Optional AI Placeholder Tab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--color-border)]">
        <div className="space-y-0.5 min-w-0">
          <h2
            id="content-expert-qa-heading"
            className="text-base sm:text-lg font-bold text-[var(--color-text)] flex items-center gap-2"
          >
            <HelpCircle
              className="w-5 h-5 text-[var(--color-primary)] shrink-0"
              aria-hidden="true"
            />
            <span>{t('expertQa.contentBox.title')}</span>
          </h2>
          <p className="text-xs text-[var(--color-muted)]">
            {t('expertQa.contentBox.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {flags.aiAssistantPlaceholderEnabled && (
            <div
              role="tablist"
              aria-label={t('expertQa.contentBox.title')}
              className="inline-flex items-center rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface-alt)] p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeMode === 'expert'}
                onClick={() => setActiveMode('expert')}
                className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 text-xs font-semibold rounded-[calc(var(--radius-control)-2px)] transition-colors whitespace-nowrap ${
                  activeMode === 'expert'
                    ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)]'
                    : 'text-[var(--color-text)] hover:bg-[var(--color-surface)]'
                }`}
              >
                <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{t('expertQa.contentBox.tabExpert')}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeMode === 'ai'}
                onClick={() => setActiveMode('ai')}
                className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 text-xs font-semibold rounded-[calc(var(--radius-control)-2px)] transition-colors whitespace-nowrap ${
                  activeMode === 'ai'
                    ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)]'
                    : 'text-[var(--color-text)] hover:bg-[var(--color-surface)]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{t('expertQa.ai.tabTitle')}</span>
              </button>
            </div>
          )}

          <a
            href="#/ask-expert"
            className="text-xs font-semibold text-[var(--color-primary)] hover:underline underline-offset-4 whitespace-nowrap"
          >
            {t('expertQa.contentBox.allQuestionsLink')}
          </a>
        </div>
      </div>

      {/* Mode B: Preserved Offline AI Assistant Placeholder (strictly zero external calls) */}
      {activeMode === 'ai' && flags.aiAssistantPlaceholderEnabled ? (
        <div className="rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-sm text-[var(--color-text)]">
              <Sparkles
                className="w-4 h-4 text-[var(--color-primary)] shrink-0"
                aria-hidden="true"
              />
              <span>{t('expertQa.ai.title')}</span>
            </div>
            <Tag label={t('expertQa.ai.comingSoonBadge')} variant="accent" />
          </div>
          <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
            {t(aiStatus.messageKey as ResourceKey)}
          </p>
          <div className="inline-flex flex-wrap items-center gap-2 px-3 py-2 rounded-[var(--radius-control)] bg-[var(--color-surface)] border border-[var(--color-border)] text-xs text-[var(--color-text)]">
            <span className="font-semibold">
              {t('expertQa.ai.dailyQuotaNotice', {
                quota: formatNumber(aiStatus.dailyQuotaPerUser, language),
              })}
            </span>
          </div>
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setActiveMode('expert');
                setIsAskOpen(true);
              }}
              startIcon={<MessageSquarePlus className="w-4 h-4" />}
            >
              {t('expertQa.ai.askHumanInstead')}
            </Button>
          </div>
        </div>
      ) : (
        /* Mode A: Content FAQs (if any) + Personal Quick Ask Form */
        <div className="space-y-4">
          {/* Section 1: Content-Specific FAQs (compact accordion, child-safe) */}
          {!isLoadingFaqs && contentFaqs.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-xs sm:text-sm font-bold text-[var(--color-text)]">
                {t('expertQa.contentBox.faqHeading')}
              </h3>
              <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] divide-y divide-[var(--color-border)] overflow-hidden">
                {contentFaqs.map((faq) => {
                  const isOpen = Boolean(expandedFaqIds[faq.id]);
                  const panelId = `content-faq-panel-${faq.id}`;
                  return (
                    <div key={faq.id}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={panelId}
                        onClick={() =>
                          setExpandedFaqIds((prev) => ({
                            ...prev,
                            [faq.id]: !prev[faq.id],
                          }))
                        }
                        className="w-full text-start px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-[var(--color-surface-alt)]/60 transition-colors"
                      >
                        <span className="text-xs sm:text-sm font-semibold text-[var(--color-text)]">
                          {faq.question}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-[var(--color-muted)] shrink-0 transition-transform duration-200 ${
                            isOpen ? 'rotate-180 text-[var(--color-primary)]' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                      {isOpen && (
                        <div
                          id={panelId}
                          className="px-3.5 pb-3.5 pt-0.5 bg-[var(--color-surface-alt)]/40"
                        >
                          <p className="text-xs sm:text-sm text-[var(--color-text)] leading-relaxed whitespace-pre-line break-words">
                            {faq.answer}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Section 2: Quick Ask Trigger */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] px-3.5 py-3">
            <p className="text-xs sm:text-sm font-medium text-[var(--color-text)]">
              {t('expertQa.contentBox.promptText')}
            </p>
            <Button
              type="button"
              variant={isAskOpen ? 'outline' : 'primary'}
              size="sm"
              onClick={() => {
                setIsAskOpen((prev) => !prev);
                setFeedback(null);
              }}
              startIcon={
                isAskOpen ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )
              }
            >
              {isAskOpen
                ? t('expertQa.contentBox.closeFormButton')
                : t('expertQa.contentBox.openFormButton')}
            </Button>
          </div>

          {/* Collapsible Personal Ask Form or Compact Login Gate */}
          {isAskOpen && (
            <div className="rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-4 space-y-3">
              {!currentUser || !currentUser.isActive ? (
                <ParticipationLoginGate
                  returnHash={contentRouteHash}
                  titleKey="expertQa.guest.contentAsk.title"
                  subtitleKey="expertQa.guest.contentAsk.subtitle"
                  compact
                />
              ) : (
                <form
                  onSubmit={(e) => void handleQuickSubmit(e)}
                  className="space-y-3"
                >
                  {feedback && (
                    <div className="space-y-2">
                      <Alert
                        variant={feedback.variant}
                        message={feedback.message}
                        onDismiss={() => setFeedback(null)}
                      />
                      {feedback.variant === 'success' && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => navigateToHash('/ask-expert?tab=my')}
                        >
                          {t('expertQa.form.viewMyQuestions')}
                        </Button>
                      )}
                    </div>
                  )}

                  {categories.length > 0 && (
                    <div className="space-y-1">
                      <label
                        htmlFor={`content-qa-category-${contentId}`}
                        className="block text-sm font-medium text-[var(--color-text)]"
                      >
                        {t('expertQa.form.categoryLabel')}
                      </label>
                      <select
                        id={`content-qa-category-${contentId}`}
                        value={categoryId}
                        onChange={(e) => setCategoryId(e.target.value)}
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

                  <FormField
                    id={`content-qa-subject-${contentId}`}
                    label={t('expertQa.form.subjectLabel')}
                    placeholder={t('expertQa.form.subjectPlaceholder')}
                    value={subject}
                    onChange={setSubject}
                    required
                  />

                  <FormField
                    id={`content-qa-text-${contentId}`}
                    label={t('expertQa.form.questionLabel')}
                    placeholder={t('expertQa.form.questionPlaceholder')}
                    kind="textarea"
                    rows={3}
                    value={questionText}
                    onChange={setQuestionText}
                    required
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <p className="text-xs text-[var(--color-muted)]">
                      {t('expertQa.form.replyDeliveryHint')}
                    </p>
                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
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
            </div>
          )}
        </div>
      )}
    </section>
  );
}
