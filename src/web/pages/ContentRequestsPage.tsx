import {
  MessageSquarePlus,
  Radio,
  Send,
  ShieldCheck,
  UploadCloud,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  MAX_OPEN_CONTENT_REQUESTS,
  REQUEST_DESCRIPTION_MAX_LENGTH,
  REQUEST_TITLE_MAX_LENGTH,
  type UserContentRequestView,
} from '../../core/services/contentRequestService';
import type { TrustedChannelItem } from '../../core/services/extensionSettingsService';
import { useAuth } from '../auth/AuthContext';
import { ParticipationLoginGate } from '../components/participation/ParticipationLoginGate';
import { SubmitContentTab } from '../components/participation/SubmitContentTab';
import { SuggestChannelTab } from '../components/participation/SuggestChannelTab';
import { TrustedChannelsTab } from '../components/participation/TrustedChannelsTab';
import { UserRequestsList } from '../components/UserRequestsList';
import { Alert, Button, PageHeader, Tag } from '../components/ui';
import { MainLayout } from '../layouts/MainLayout';
import type { ResourceKey } from '../resources/fa';
import { toPersianDigits } from '../resources/formatters';
import { t } from '../resources/i18n';
import { appContainer } from '../services/appContainer';
import { NotFoundPage } from './NotFoundPage';

export interface ContentRequestsPageProps {
  currentRoute: string;
}

type ParticipationTabKey =
  | 'request'
  | 'submit_content'
  | 'suggest_channel'
  | 'trusted_channels';

function parseTabFromRoute(route: string): ParticipationTabKey {
  const queryIndex = route.indexOf('?');
  if (queryIndex < 0) {
    return 'request';
  }
  const params = new URLSearchParams(route.slice(queryIndex + 1));
  const raw = params.get('tab');
  if (
    raw === 'request' ||
    raw === 'submit_content' ||
    raw === 'suggest_channel' ||
    raw === 'trusted_channels'
  ) {
    return raw;
  }
  return 'request';
}

export function ContentRequestsPage({ currentRoute }: ContentRequestsPageProps) {
  const { currentUser, isAuthReady, isContentRequestsEnabled } = useAuth();

  const [activeTab, setActiveTab] = useState<ParticipationTabKey>(() =>
    parseTabFromRoute(currentRoute),
  );

  useEffect(() => {
    const parsed = parseTabFromRoute(currentRoute);
    if (currentRoute.includes('?')) {
      setActiveTab(parsed);
    }
  }, [currentRoute]);
  const [trustedChannelsEnabled, setTrustedChannelsEnabled] = useState(true);
  const [trustedChannels, setTrustedChannels] = useState<TrustedChannelItem[]>([]);
  const [isLoadingTrustedChannels, setIsLoadingTrustedChannels] = useState(true);
  const [adminEitaaUrl, setAdminEitaaUrl] = useState('');

  const [requests, setRequests] = useState<UserContentRequestView[]>([]);
  const [openCount, setOpenCount] = useState<number>(0);
  const [maxOpen, setMaxOpen] = useState<number>(MAX_OPEN_CONTENT_REQUESTS);
  const [isLoadingList, setIsLoadingList] = useState<boolean>(false);

  const [title, setTitle] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [link, setLink] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitSuccessMsg, setSubmitSuccessMsg] = useState<string | null>(null);
  const [submitErrorMsg, setSubmitErrorMsg] = useState<string | null>(null);

  const loadExtensionData = useCallback(async () => {
    setIsLoadingTrustedChannels(true);
    try {
      await appContainer.ensureInitializedAtStartup();
      const [flags, eitaaUrl, trusted] = await Promise.all([
        appContainer.extensionSettingsService.getPublicExtensionFlagsAsync(),
        appContainer.extensionSettingsService.getPublicAdminEitaaUrlAsync(),
        appContainer.extensionSettingsService.listPublicTrustedChannelsAsync(),
      ]);
      setTrustedChannelsEnabled(flags.trustedChannelsEnabled);
      setAdminEitaaUrl(eitaaUrl);
      setTrustedChannels(trusted);
      if (!flags.trustedChannelsEnabled) {
        setActiveTab((prev) => (prev === 'trusted_channels' ? 'request' : prev));
      }
    } finally {
      setIsLoadingTrustedChannels(false);
    }
  }, []);

  useEffect(() => {
    void loadExtensionData();
    const onRefresh = () => {
      void loadExtensionData();
    };
    window.addEventListener('meraj:extensions-changed', onRefresh);
    window.addEventListener('meraj:trusted-channels-changed', onRefresh);
    return () => {
      window.removeEventListener('meraj:extensions-changed', onRefresh);
      window.removeEventListener('meraj:trusted-channels-changed', onRefresh);
    };
  }, [loadExtensionData]);

  const isActiveMember = Boolean(
    currentUser && currentUser.isActive && !currentUser.isDeleted,
  );

  const loadUserRequests = useCallback(async () => {
    if (!isAuthReady || !isContentRequestsEnabled || !currentUser || !isActiveMember) {
      setRequests([]);
      setOpenCount(0);
      return;
    }

    setIsLoadingList(true);
    try {
      await appContainer.ensureInitializedAtStartup();
      const res =
        await appContainer.contentRequestService.listUserContentRequestsAsync(
          currentUser,
          currentUser.id,
        );
      if (res.ok && res.items) {
        setRequests(res.items);
        setOpenCount(res.openCount ?? 0);
        setMaxOpen(res.maxOpen ?? MAX_OPEN_CONTENT_REQUESTS);
      } else {
        setRequests([]);
      }
    } finally {
      setIsLoadingList(false);
    }
  }, [currentUser, isActiveMember, isAuthReady, isContentRequestsEnabled]);

  useEffect(() => {
    void loadUserRequests();
  }, [loadUserRequests]);

  if (!isAuthReady) {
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

  if (!isContentRequestsEnabled) {
    return <NotFoundPage currentRoute={currentRoute} />;
  }

  const isQuotaFull = openCount >= maxOpen;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!currentUser || isSubmitting || isQuotaFull) {
      return;
    }

    setSubmitSuccessMsg(null);
    setSubmitErrorMsg(null);
    setIsSubmitting(true);

    try {
      const res =
        await appContainer.contentRequestService.submitContentRequestAsync(
          currentUser,
          {
            title,
            description,
            link: link.trim() || null,
          },
        );

      if (!res.ok) {
        if (res.openCount !== undefined) {
          setOpenCount(res.openCount);
        }
        setSubmitErrorMsg(
          t(
            (res.messageKey ?? 'requests.error.titleInvalid') as ResourceKey,
          ),
        );
        return;
      }

      setTitle('');
      setDescription('');
      setLink('');
      setSubmitSuccessMsg(t('requests.form.submitSuccess'));
      await loadUserRequests();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <MainLayout currentRoute={currentRoute}>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Page Heading */}
        <PageHeader
          eyebrow={t('layout.nav.requests')}
          eyebrowIcon={<MessageSquarePlus aria-hidden="true" />}
          tone="accent"
          title={t('participation.hub.title')}
          subtitle={t('participation.hub.subtitle')}
          trailing={
            activeTab === 'request' && isActiveMember ? (
              <Tag
                label={t('requests.page.quotaBadge', {
                  open: toPersianDigits(openCount),
                  max: toPersianDigits(maxOpen),
                })}
                variant={isQuotaFull ? 'warning' : 'primary'}
              />
            ) : undefined
          }
        />

        {/* Participation Hub Tabs */}
        <div
          role="tablist"
          aria-label={t('participation.tabs.ariaLabel')}
          className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[16px] shadow-[var(--shadow-card)] p-3 sm:p-4 flex flex-wrap gap-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'request'}
            onClick={() => setActiveTab('request')}
            className={`inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)] ${
              activeTab === 'request'
                ? 'bg-[var(--brand-primary)] text-[var(--brand-on-primary)]'
                : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <MessageSquarePlus className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('participation.tabs.request')}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'submit_content'}
            onClick={() => setActiveTab('submit_content')}
            className={`inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)] ${
              activeTab === 'submit_content'
                ? 'bg-[var(--brand-primary)] text-[var(--brand-on-primary)]'
                : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <UploadCloud className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('participation.tabs.submitContent')}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'suggest_channel'}
            onClick={() => setActiveTab('suggest_channel')}
            className={`inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)] ${
              activeTab === 'suggest_channel'
                ? 'bg-[var(--brand-primary)] text-[var(--brand-on-primary)]'
                : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Radio className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('participation.tabs.suggestChannel')}</span>
          </button>

          {trustedChannelsEnabled && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'trusted_channels'}
              onClick={() => setActiveTab('trusted_channels')}
              className={`inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)] ${
                activeTab === 'trusted_channels'
                  ? 'bg-[var(--brand-primary)] text-[var(--brand-on-primary)]'
                  : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t('participation.tabs.trustedChannels')}</span>
            </button>
          )}
        </div>

        <div key={activeTab} className="rassam-tab-panel space-y-6">
        {activeTab === 'trusted_channels' && trustedChannelsEnabled ? (
          <TrustedChannelsTab
            channels={trustedChannels}
            isLoading={isLoadingTrustedChannels}
          />
        ) : !isActiveMember ? (
          <ParticipationLoginGate
            returnHash={`#/requests?tab=${activeTab}`}
            titleKey={
              activeTab === 'submit_content'
                ? 'participation.guest.submitContent.title'
                : activeTab === 'suggest_channel'
                  ? 'participation.guest.suggestChannel.title'
                  : 'requests.guest.title'
            }
            subtitleKey={
              activeTab === 'submit_content'
                ? 'participation.guest.submitContent.subtitle'
                : activeTab === 'suggest_channel'
                  ? 'participation.guest.suggestChannel.subtitle'
                  : 'requests.guest.subtitle'
            }
          />
        ) : activeTab === 'submit_content' ? (
          <SubmitContentTab adminEitaaUrl={adminEitaaUrl} />
        ) : activeTab === 'suggest_channel' ? (
          <SuggestChannelTab />
        ) : (
          <>
            {/* Request Submission Form */}
            <section className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[16px] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-4">
              <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)]">
                {t('requests.form.sectionTitle')}
              </h2>

              {isQuotaFull && (
                <Alert
                  variant="warning"
                  title={t('requests.page.quotaReachedAlertTitle')}
                  message={t('requests.page.quotaReachedAlertBody')}
                />
              )}

              {submitErrorMsg && (
                <Alert
                  variant="error"
                  message={submitErrorMsg}
                  onDismiss={() => setSubmitErrorMsg(null)}
                />
              )}

              {submitSuccessMsg && (
                <Alert
                  variant="success"
                  message={submitSuccessMsg}
                  onDismiss={() => setSubmitSuccessMsg(null)}
                />
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="content-request-title"
                    className="block text-sm font-medium text-[var(--color-text)]"
                  >
                    <span>{t('requests.form.titleLabel')}</span>
                    <span className="text-[var(--color-error-text)] mr-1" aria-hidden="true">
                      *
                    </span>
                  </label>
                  <input
                    id="content-request-title"
                    type="text"
                    value={title}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      setSubmitErrorMsg(null);
                    }}
                    placeholder={t('requests.form.titlePlaceholder')}
                    maxLength={REQUEST_TITLE_MAX_LENGTH}
                    disabled={isSubmitting || isQuotaFull}
                    required
                    className="w-full min-h-[42px] rounded-[var(--radius-control)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] transition-colors duration-150 px-3.5 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--brand-primary)] disabled:opacity-55 disabled:cursor-not-allowed"
                  />
                  <p className="text-[11px] text-[var(--color-muted)] text-left tabular-nums-strict">
                    {t('requests.form.titleCounter', {
                      current: toPersianDigits(title.trim().length),
                    })}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="content-request-description"
                    className="block text-xs sm:text-sm font-medium text-[var(--color-text)]"
                  >
                    {t('requests.form.descriptionLabel')}{' '}
                    <span className="text-[var(--color-error-text)]">*</span>
                  </label>
                  <textarea
                    id="content-request-description"
                    rows={4}
                    maxLength={REQUEST_DESCRIPTION_MAX_LENGTH}
                    value={description}
                    onChange={(e) => {
                      setDescription(e.target.value);
                      setSubmitErrorMsg(null);
                    }}
                    disabled={isSubmitting || isQuotaFull}
                    required
                    placeholder={t('requests.form.descriptionPlaceholder')}
                    className="w-full px-3.5 py-2.5 text-sm bg-[var(--color-surface)] text-[var(--color-text)] placeholder:text-[var(--color-muted)] border border-[var(--color-border)] rounded-[var(--radius-control)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] disabled:opacity-60"
                  />
                  <p className="text-[11px] text-[var(--color-muted)] text-left tabular-nums-strict">
                    {t('requests.form.descriptionCounter', {
                      current: toPersianDigits(description.trim().length),
                    })}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="content-request-link"
                    className="block text-sm font-medium text-[var(--color-text)]"
                  >
                    {t('requests.form.linkLabel')}
                  </label>
                  <input
                    id="content-request-link"
                    type="text"
                    dir="ltr"
                    value={link}
                    onChange={(e) => {
                      setLink(e.target.value);
                      setSubmitErrorMsg(null);
                    }}
                    placeholder={t('requests.form.linkPlaceholder')}
                    disabled={isSubmitting || isQuotaFull}
                    className="w-full min-h-[42px] rounded-[var(--radius-control)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] transition-colors duration-150 px-3.5 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--brand-primary)] disabled:opacity-55 disabled:cursor-not-allowed"
                  />
                  <p className="text-xs text-[var(--color-muted)]">
                    {t('requests.form.linkHint')}
                  </p>
                </div>

                <div className="pt-1 flex justify-end">
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={isSubmitting || isQuotaFull}
                    startIcon={<Send className="w-4 h-4" />}
                  >
                    {isSubmitting
                      ? t('requests.form.submittingButton')
                      : t('requests.form.submitButton')}
                  </Button>
                </div>
              </form>
            </section>

            {/* User Requests List */}
            <section className="space-y-3">
              <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)] tabular-nums-strict">
                {t('requests.list.sectionTitle', {
                  count: toPersianDigits(requests.length),
                })}
              </h2>

              <UserRequestsList items={requests} isLoading={isLoadingList} />
            </section>
          </>
        )}
        </div>
      </div>
    </MainLayout>
  );
}
