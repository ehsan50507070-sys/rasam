import {
  Check,
  Copy,
  ExternalLink,
  HandHeart,
  HeartHandshake,
  Info,
  Send,
  Wallet,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CULTURAL_VOW_SKILL_KEYS,
  type CulturalVowSkillKey,
} from '../../core/services/audienceParticipationService';
import {
  DEFAULT_CULTURAL_VOW_FINANCE_CONFIG,
  type CulturalVowFinanceConfig,
} from '../../core/services/extensionSettingsService';
import { normalizeDigits } from '../../core/services/identifierService';
import { useAuth } from '../auth/AuthContext';
import { ParticipationLoginGate } from '../components/participation/ParticipationLoginGate';
import { Alert, Button, FormField, PageHeader } from '../components/ui';
import { MainLayout } from '../layouts/MainLayout';
import type { ResourceKey } from '../resources/fa';
import { t } from '../resources/i18n';
import { appContainer } from '../services/appContainer';
import { NotFoundPage } from './NotFoundPage';

export interface CulturalVowPageProps {
  currentRoute: string;
}

type VowTabKey = 'participation' | 'finance';

function parseVowTabFromRoute(route: string): VowTabKey {
  const queryIndex = route.indexOf('?');
  if (queryIndex < 0) {
    return 'participation';
  }
  const params = new URLSearchParams(route.slice(queryIndex + 1));
  return params.get('tab') === 'finance' ? 'finance' : 'participation';
}

function getSkillLabelKey(skill: CulturalVowSkillKey): ResourceKey {
  return `culturalVow.skill.${skill}` as ResourceKey;
}

export function CulturalVowPage({ currentRoute }: CulturalVowPageProps) {
  const { currentUser, isAuthReady } = useAuth();
  const isActiveMember = Boolean(
    currentUser && currentUser.isActive && !currentUser.isDeleted,
  );
  const [isReady, setIsReady] = useState(false);
  const [isEnabled, setIsEnabled] = useState(true);
  const [activeTab, setActiveTab] = useState<VowTabKey>(() =>
    parseVowTabFromRoute(currentRoute),
  );
  const [financeConfig, setFinanceConfig] = useState<CulturalVowFinanceConfig>({
    ...DEFAULT_CULTURAL_VOW_FINANCE_CONFIG,
  });

  useEffect(() => {
    if (currentRoute.includes('?')) {
      setActiveTab(parseVowTabFromRoute(currentRoute));
    }
  }, [currentRoute]);

  // Tab 1: Non-financial participation form
  const [fullName, setFullName] = useState(() => currentUser?.displayName ?? '');
  const [contactInfo, setContactInfo] = useState('');
  const [selectedSkills, setSelectedSkills] = useState<CulturalVowSkillKey[]>([]);
  const [availability, setAvailability] = useState('');
  const [notes, setNotes] = useState('');
  const [isSubmittingPart, setIsSubmittingPart] = useState(false);
  const [partError, setPartError] = useState<string | null>(null);
  const [partSuccess, setPartSuccess] = useState<string | null>(null);

  // Tab 2: Financial copy feedback & optional donation report form
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [amountRaw, setAmountRaw] = useState('');
  const [trackingCode, setTrackingCode] = useState('');
  const [donorName, setDonorName] = useState(() => currentUser?.displayName ?? '');
  const [intentionNote, setIntentionNote] = useState('');
  const [isSubmittingDonation, setIsSubmittingDonation] = useState(false);
  const [donationError, setDonationError] = useState<string | null>(null);
  const [donationSuccess, setDonationSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (currentUser?.displayName) {
      setFullName((prev) => prev || currentUser.displayName);
      setDonorName((prev) => prev || currentUser.displayName);
    }
  }, [currentUser]);

  const loadConfig = useCallback(async () => {
    await appContainer.ensureInitializedAtStartup();
    const [flags, finance] = await Promise.all([
      appContainer.extensionSettingsService.getPublicExtensionFlagsAsync(),
      appContainer.extensionSettingsService.getPublicCulturalVowFinanceConfigAsync(),
    ]);
    setIsEnabled(flags.culturalVowEnabled);
    setFinanceConfig(finance);
    setIsReady(true);
  }, []);

  useEffect(() => {
    void loadConfig();
    const onChanged = () => {
      void loadConfig();
    };
    window.addEventListener('meraj:extensions-changed', onChanged);
    return () => {
      window.removeEventListener('meraj:extensions-changed', onChanged);
    };
  }, [loadConfig]);

  if (!isReady || !isAuthReady) {
    return (
      <MainLayout currentRoute={currentRoute}>
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-8 text-center text-sm text-[var(--color-muted)]">
            {t('requests.list.loading')}
          </div>
        </div>
      </MainLayout>
    );
  }

  if (!isEnabled) {
    return <NotFoundPage currentRoute={currentRoute} />;
  }

  const toggleSkill = (skill: CulturalVowSkillKey) => {
    setPartError(null);
    setSelectedSkills((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill],
    );
  };

  const handleSubmitParticipation = async (event: FormEvent) => {
    event.preventDefault();
    if (isSubmittingPart) {
      return;
    }
    setPartError(null);
    setPartSuccess(null);
    setIsSubmittingPart(true);
    try {
      const res =
        await appContainer.audienceParticipationService.submitCulturalVowParticipationAsync(
          currentUser,
          {
            fullName,
            contactInfo,
            skills: selectedSkills,
            availability,
            notes,
          },
        );
      if (!res.ok) {
        setPartError(
          t(
            (res.messageKey ??
              'culturalVow.participation.error.nameInvalid') as ResourceKey,
          ),
        );
        return;
      }
      setContactInfo('');
      setSelectedSkills([]);
      setAvailability('');
      setNotes('');
      setPartSuccess(t('culturalVow.participation.success'));
    } finally {
      setIsSubmittingPart(false);
    }
  };

  const handleCopy = async (fieldKey: string, value: string) => {
    if (!value) {
      return;
    }
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      }
      setCopiedField(fieldKey);
      window.setTimeout(() => {
        setCopiedField((prev) => (prev === fieldKey ? null : prev));
      }, 2200);
    } catch {
      setCopiedField(null);
    }
  };

  const handleSubmitDonationReport = async (event: FormEvent) => {
    event.preventDefault();
    if (isSubmittingDonation) {
      return;
    }
    setDonationError(null);
    setDonationSuccess(null);

    const cleanedDigits = normalizeDigits(amountRaw).replace(/[,،\s]/g, '');
    const parsedAmount = Number.parseInt(cleanedDigits, 10);

    setIsSubmittingDonation(true);
    try {
      const res =
        await appContainer.audienceParticipationService.submitCulturalVowDonationReportAsync(
          currentUser,
          {
            amountToman: parsedAmount,
            trackingCode,
            donorName,
            intentionNote,
          },
        );
      if (!res.ok) {
        setDonationError(
          t(
            (res.messageKey ??
              'culturalVow.finance.error.invalidAmount') as ResourceKey,
          ),
        );
        return;
      }
      setAmountRaw('');
      setTrackingCode('');
      setIntentionNote('');
      setDonationSuccess(t('culturalVow.finance.reportSuccess'));
    } finally {
      setIsSubmittingDonation(false);
    }
  };

  const hasAnyFinanceAccountInfo = Boolean(
    financeConfig.cardNumber ||
      financeConfig.shebaNumber ||
      financeConfig.accountHolder ||
      financeConfig.officialGatewayUrl,
  );

  return (
    <MainLayout currentRoute={currentRoute}>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Stage 4 Editorial Page Header (Warm Terracotta-Saffron Eyebrow) */}
        <PageHeader
          eyebrow={t('culturalVow.page.title')}
          eyebrowIcon={<HeartHandshake aria-hidden="true" />}
          tone="accent"
          title={t('culturalVow.page.title')}
          subtitle={t('culturalVow.page.subtitle')}
        />

        {/* Card-wrapped Pill Tabs */}
        <div
          role="tablist"
          aria-label={t('culturalVow.tabs.ariaLabel')}
          className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[16px] shadow-[var(--shadow-card)] p-2.5 flex flex-nowrap items-center gap-2 overflow-x-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'participation'}
            onClick={() => setActiveTab('participation')}
            className={`inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-accent)] ${
              activeTab === 'participation'
                ? 'bg-[var(--vow-btn-bg)] text-[var(--vow-btn-text)] shadow-sm'
                : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <HandHeart className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('culturalVow.tabs.participation')}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'finance'}
            onClick={() => setActiveTab('finance')}
            className={`inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-accent)] ${
              activeTab === 'finance'
                ? 'bg-[var(--vow-btn-bg)] text-[var(--vow-btn-text)] shadow-sm'
                : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Wallet className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('culturalVow.tabs.finance')}</span>
          </button>
        </div>

        {/* Tab 1: Non-Financial Participation */}
        {activeTab === 'participation' && (
          <section className="rassam-tab-panel bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[16px] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-5">
            <div className="space-y-1.5">
              <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
                {t('culturalVow.participation.introTitle')}
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                {t('culturalVow.participation.introBody')}
              </p>
            </div>

            {!isActiveMember ? (
              <ParticipationLoginGate
                returnHash="#/cultural-vow?tab=participation"
                titleKey="culturalVow.guest.participation.title"
                subtitleKey="culturalVow.guest.participation.subtitle"
                compact
              />
            ) : (
              <>
            {partError && (
              <Alert
                variant="error"
                message={partError}
                onDismiss={() => setPartError(null)}
              />
            )}
            {partSuccess && (
              <Alert
                variant="success"
                message={partSuccess}
                onDismiss={() => setPartSuccess(null)}
              />
            )}

            <form
              onSubmit={(e) => void handleSubmitParticipation(e)}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  id="vow-part-name"
                  label={t('culturalVow.participation.field.fullName')}
                  value={fullName}
                  onChange={(v) => {
                    setFullName(v);
                    setPartError(null);
                  }}
                  required
                  disabled={isSubmittingPart}
                />
                <FormField
                  id="vow-part-contact"
                  label={t('culturalVow.participation.field.contact')}
                  value={contactInfo}
                  onChange={(v) => {
                    setContactInfo(v);
                    setPartError(null);
                  }}
                  placeholder={t(
                    'culturalVow.participation.field.contactPlaceholder',
                  )}
                  required
                  disabled={isSubmittingPart}
                />
              </div>

              <fieldset className="space-y-2.5">
                <legend className="text-sm font-medium text-[var(--text-primary)]">
                  {t('culturalVow.participation.field.skills')}
                  <span className="text-[var(--color-error-text)] ms-1">*</span>
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {CULTURAL_VOW_SKILL_KEYS.map((skill) => {
                    const checked = selectedSkills.includes(skill);
                    return (
                      <label
                        key={skill}
                        className={`relative flex items-center gap-3 min-h-[48px] px-3.5 py-3 rounded-[12px] border cursor-pointer transition-all select-none text-xs sm:text-sm focus-within:ring-2 focus-within:ring-[var(--brand-accent)]/30 ${
                          checked
                            ? 'border-[var(--brand-accent)] bg-[var(--brand-accent-soft)] font-semibold text-[var(--text-primary)] shadow-[0_1px_3px_rgba(200,109,45,0.12)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)]/60'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSkill(skill)}
                          disabled={isSubmittingPart}
                          className="sr-only"
                        />
                        <span
                          aria-hidden="true"
                          className={`w-5 h-5 rounded-[6px] border flex items-center justify-center shrink-0 transition-colors ${
                            checked
                              ? 'bg-[var(--vow-btn-bg)] border-[var(--vow-btn-bg)] text-[var(--vow-btn-text)]'
                              : 'bg-[var(--bg-surface)] border-[var(--border-strong)]'
                          }`}
                        >
                          {checked && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}
                        </span>
                        <span className="leading-snug">{t(getSkillLabelKey(skill))}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <FormField
                id="vow-part-availability"
                label={t('culturalVow.participation.field.availability')}
                value={availability}
                onChange={setAvailability}
                placeholder={t(
                  'culturalVow.participation.field.availabilityPlaceholder',
                )}
                disabled={isSubmittingPart}
              />

              <FormField
                id="vow-part-notes"
                label={t('culturalVow.participation.field.notes')}
                kind="textarea"
                rows={3}
                value={notes}
                onChange={setNotes}
                disabled={isSubmittingPart}
              />

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={isSubmittingPart}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] w-full sm:w-auto px-6 py-2.5 rounded-[10px] bg-[var(--vow-btn-bg)] hover:bg-[var(--vow-btn-hover)] text-[var(--vow-btn-text)] text-sm font-semibold shadow-sm transition-colors disabled:opacity-55 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-accent)]"
                >
                  <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {isSubmittingPart
                      ? t('culturalVow.participation.submittingButton')
                      : t('culturalVow.participation.submitButton')}
                  </span>
                </button>
              </div>
            </form>
              </>
            )}
          </section>
        )}

        {/* Tab 2: Financial Support */}
        {activeTab === 'finance' && (
          <div className="rassam-tab-panel space-y-6">
            <section className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[16px] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-5">
              <div className="space-y-1.5">
                <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
                  {t('culturalVow.finance.title')}
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap">
                  {financeConfig.description}
                </p>
              </div>

              {hasAnyFinanceAccountInfo ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {financeConfig.cardNumber && (
                    <div className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <span className="text-xs text-[var(--color-muted)] block">
                          {t('culturalVow.finance.cardLabel')}
                        </span>
                        <p
                          dir="ltr"
                          className="text-sm sm:text-base font-mono font-bold text-[var(--color-text)] break-all text-left"
                        >
                          {financeConfig.cardNumber}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        startIcon={
                          copiedField === 'card' ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )
                        }
                        onClick={() =>
                          void handleCopy('card', financeConfig.cardNumber)
                        }
                      >
                        {copiedField === 'card'
                          ? t('culturalVow.finance.copiedButton')
                          : t('culturalVow.finance.copyButton')}
                      </Button>
                    </div>
                  )}

                  {financeConfig.shebaNumber && (
                    <div className="p-4 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] flex items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <span className="text-xs text-[var(--color-muted)] block">
                          {t('culturalVow.finance.shebaLabel')}
                        </span>
                        <p
                          dir="ltr"
                          className="text-xs sm:text-sm font-mono font-bold text-[var(--color-text)] break-all text-left"
                        >
                          {financeConfig.shebaNumber}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        startIcon={
                          copiedField === 'sheba' ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )
                        }
                        onClick={() =>
                          void handleCopy('sheba', financeConfig.shebaNumber)
                        }
                      >
                        {copiedField === 'sheba'
                          ? t('culturalVow.finance.copiedButton')
                          : t('culturalVow.finance.copyButton')}
                      </Button>
                    </div>
                  )}

                  {financeConfig.accountHolder && (
                    <div className="md:col-span-2 p-4 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] flex items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <span className="text-xs text-[var(--color-muted)] block">
                          {t('culturalVow.finance.holderLabel')}
                        </span>
                        <p className="text-sm font-bold text-[var(--color-text)]">
                          {financeConfig.accountHolder}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        startIcon={
                          copiedField === 'holder' ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )
                        }
                        onClick={() =>
                          void handleCopy('holder', financeConfig.accountHolder)
                        }
                      >
                        {copiedField === 'holder'
                          ? t('culturalVow.finance.copiedButton')
                          : t('culturalVow.finance.copyButton')}
                      </Button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-4 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] text-xs sm:text-sm text-[var(--color-muted)]">
                  {t('culturalVow.finance.noAccountInfo')}
                </div>
              )}

              {financeConfig.officialGatewayUrl && (
                <div className="pt-1">
                  <a
                    href={financeConfig.officialGatewayUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] w-full sm:w-auto px-5 py-2.5 rounded-[10px] bg-[var(--vow-btn-bg)] hover:bg-[var(--vow-btn-hover)] text-[var(--vow-btn-text)] text-sm font-semibold shadow-sm transition-colors"
                  >
                    <span>{t('culturalVow.finance.officialGatewayButton')}</span>
                    <ExternalLink
                      className="w-4 h-4 shrink-0"
                      aria-hidden="true"
                    />
                  </a>
                </div>
              )}

              {/* Backend-ready Payment Gateway Adapter Notice */}
              {!appContainer.paymentGatewayAdapter.isOnlineEnabled && (
                <div className="p-3.5 rounded-[12px] border border-[var(--color-info-border)] bg-[var(--color-info-bg)] text-[var(--color-info-text)] flex items-start gap-2.5 text-xs sm:text-sm">
                  <Info
                    className="w-4 h-4 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-semibold">
                      {t('culturalVow.finance.onlineSectionTitle')}
                    </p>
                    <p className="mt-0.5 leading-relaxed">
                      {t('culturalVow.finance.onlineUnavailableNotice')}
                    </p>
                  </div>
                </div>
              )}
            </section>

            {/* Optional Transfer Report Form */}
            <section className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[16px] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-4">
              <div className="space-y-1">
                <h3 className="text-base font-bold text-[var(--color-text)]">
                  {t('culturalVow.finance.reportTitle')}
                </h3>
                <p className="text-xs sm:text-sm text-[var(--color-muted)]">
                  {t('culturalVow.finance.reportSubtitle')}
                </p>
              </div>

              {!isActiveMember ? (
                <ParticipationLoginGate
                  returnHash="#/cultural-vow?tab=finance"
                  titleKey="culturalVow.guest.financeReport.title"
                  subtitleKey="culturalVow.guest.financeReport.subtitle"
                  compact
                />
              ) : (
                <>
              {donationError && (
                <Alert
                  variant="error"
                  message={donationError}
                  onDismiss={() => setDonationError(null)}
                />
              )}
              {donationSuccess && (
                <Alert
                  variant="success"
                  message={donationSuccess}
                  onDismiss={() => setDonationSuccess(null)}
                />
              )}

              <form
                onSubmit={(e) => void handleSubmitDonationReport(e)}
                className="space-y-4"
              >
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <FormField
                    id="vow-donation-amount"
                    label={t('culturalVow.finance.field.amount')}
                    value={amountRaw}
                    onChange={(v) => {
                      setAmountRaw(v);
                      setDonationError(null);
                    }}
                    placeholder={t('culturalVow.finance.field.amountPlaceholder')}
                    required
                    disabled={isSubmittingDonation}
                  />

                  <FormField
                    id="vow-donation-tracking"
                    label={t('culturalVow.finance.field.trackingCode')}
                    value={trackingCode}
                    onChange={(v) => {
                      setTrackingCode(v);
                      setDonationError(null);
                    }}
                    required
                    disabled={isSubmittingDonation}
                  />

                  <FormField
                    id="vow-donation-donor"
                    label={t('culturalVow.finance.field.donorName')}
                    value={donorName}
                    onChange={setDonorName}
                    disabled={isSubmittingDonation}
                  />
                </div>

                <FormField
                  id="vow-donation-intention"
                  label={t('culturalVow.finance.field.intention')}
                  kind="textarea"
                  rows={2}
                  value={intentionNote}
                  onChange={setIntentionNote}
                  disabled={isSubmittingDonation}
                />

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={isSubmittingDonation}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] w-full sm:w-auto px-6 py-2.5 rounded-[10px] bg-[var(--vow-btn-bg)] hover:bg-[var(--vow-btn-hover)] text-[var(--vow-btn-text)] text-sm font-semibold shadow-sm transition-colors disabled:opacity-55 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-accent)]"
                  >
                    <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{t('culturalVow.finance.submitReportButton')}</span>
                  </button>
                </div>
              </form>
                </>
              )}
            </section>
          </div>
        )}
      </div>
    </MainLayout>
  );
}
