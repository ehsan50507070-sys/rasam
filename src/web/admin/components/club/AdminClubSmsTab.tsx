import {
  CalendarClock,
  Edit3,
  MessageSquare,
  Save,
  Send,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type { AppUser } from '../../../../core/domain/auth';
import type {
  ClubLottery,
  ClubSmsAudiencePreview,
  ClubSmsCampaign,
  ClubSmsCampaignStatus,
  ClubSmsCampaignType,
  ClubSmsDispatchMode,
} from '../../../../core/services/clubBackendAdapter';
import type { ClubSmsAdapterStatus } from '../../../../core/services/clubService';
import { Alert, Button, Tag } from '../../../components/ui';
import type { ResourceKey } from '../../../resources/fa';
import {
  formatJalaliDateTimePersian,
  toPersianDigits,
} from '../../../resources/formatters';
import { t } from '../../../resources/i18n';
import { appContainer } from '../../../services/appContainer';

export interface AdminClubSmsTabProps {
  currentUser: AppUser | null;
  lotteries: ClubLottery[];
  campaigns: ClubSmsCampaign[];
  adapterStatus: ClubSmsAdapterStatus | null;
  initialLotteryId?: string | null;
  initialCampaignType?: ClubSmsCampaignType;
  onReload: () => Promise<void>;
}

function toLocalDateTimeInputValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${mi}`;
}

function defaultScheduledAtLocalValue(): string {
  const d = new Date(Date.now() + 2 * 3_600_000);
  d.setSeconds(0, 0);
  return toLocalDateTimeInputValue(d.toISOString());
}

function calculatePersianSmsPages(text: string): number {
  const len = text.length;
  if (len === 0) return 0;
  if (len <= 70) return 1;
  return Math.ceil(len / 67);
}

function getCampaignStatusVariant(
  status: ClubSmsCampaignStatus,
): 'success' | 'warning' | 'neutral' {
  if (status === 'sent_preview') return 'success';
  if (status === 'scheduled_for_server') return 'warning';
  return 'neutral';
}

export function AdminClubSmsTab({
  currentUser,
  lotteries,
  campaigns,
  adapterStatus,
  initialLotteryId,
  initialCampaignType,
  onReload,
}: AdminClubSmsTabProps) {
  const [campaignType, setCampaignType] = useState<ClubSmsCampaignType>(
    initialCampaignType ?? 'lottery_announcement',
  );
  const [selectedLotteryId, setSelectedLotteryId] = useState<string>(
    initialLotteryId ?? '',
  );
  const [messageText, setMessageText] = useState<string>('');
  const [dispatchMode, setDispatchMode] = useState<ClubSmsDispatchMode>('immediate');
  const [scheduledAtLocal, setScheduledAtLocal] = useState<string>(() =>
    defaultScheduledAtLocalValue(),
  );

  const [audiencePreview, setAudiencePreview] =
    useState<ClubSmsAudiencePreview | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState<boolean>(false);
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);

  // Inline edit state for scheduled campaigns
  const [editingCampaignId, setEditingCampaignId] = useState<number | null>(null);
  const [editMessageText, setEditMessageText] = useState<string>('');
  const [editScheduledAtLocal, setEditScheduledAtLocal] = useState<string>('');

  // Sync external pre-selection shortcut from Lotteries tab
  useEffect(() => {
    if (initialCampaignType) {
      setCampaignType(initialCampaignType);
    }
    if (initialLotteryId) {
      setSelectedLotteryId(initialLotteryId);
    }
  }, [initialLotteryId, initialCampaignType]);

  const selectableLotteries = useMemo(() => {
    if (campaignType === 'lottery_result') {
      return lotteries.filter((l) => l.status === 'drawn');
    }
    return lotteries.filter((l) => l.status !== 'cancelled');
  }, [lotteries, campaignType]);

  // Ensure selectedLotteryId stays valid when campaignType or lotteries change
  useEffect(() => {
    if (selectableLotteries.length === 0) {
      if (selectedLotteryId !== '') setSelectedLotteryId('');
      return;
    }
    const exists = selectableLotteries.some((l) => l.id === selectedLotteryId);
    if (!exists) {
      setSelectedLotteryId(selectableLotteries[0].id);
    }
  }, [selectableLotteries, selectedLotteryId]);

  const loadPreview = useCallback(async () => {
    if (!currentUser || !selectedLotteryId) {
      setAudiencePreview(null);
      return;
    }
    setIsLoadingPreview(true);
    try {
      const res = await appContainer.clubService.previewSmsAudienceAsync(
        currentUser,
        selectedLotteryId,
        campaignType,
      );
      if (res.ok && res.data) {
        setAudiencePreview(res.data);
      } else {
        setAudiencePreview(null);
      }
    } finally {
      setIsLoadingPreview(false);
    }
  }, [currentUser, selectedLotteryId, campaignType]);

  useEffect(() => {
    void loadPreview();
  }, [loadPreview]);

  const insertToken = (token: '{title}' | '{prize}' | '{drawDate}') => {
    setMessageText((prev) => (prev ? `${prev} ${token}` : token));
  };

  const handleSubmitCampaign = async (event: FormEvent) => {
    event.preventDefault();
    setFeedback(null);
    if (!selectedLotteryId) {
      setFeedback({
        variant: 'error',
        message: t('admin.club.sms.error.lotteryNotFound'),
      });
      return;
    }

    let scheduledAtIso: string | undefined;
    if (dispatchMode === 'scheduled') {
      const d = new Date(scheduledAtLocal);
      if (!scheduledAtLocal || Number.isNaN(d.getTime())) {
        setFeedback({
          variant: 'error',
          message: t('admin.club.sms.error.invalidScheduledTime'),
        });
        return;
      }
      scheduledAtIso = d.toISOString();
    }

    setIsBusy(true);
    try {
      const res = await appContainer.clubService.createLotterySmsCampaignAsync(
        currentUser,
        {
          lotteryId: selectedLotteryId,
          campaignType,
          messageText,
          dispatchMode,
          scheduledAt: scheduledAtIso,
        },
      );
      if (!res.ok || !res.data) {
        setFeedback({
          variant: 'error',
          message: res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('admin.club.sms.error.invalidMessage'),
        });
        return;
      }

      setMessageText('');
      setFeedback({
        variant: 'success',
        message:
          dispatchMode === 'immediate'
            ? t('admin.club.sms.sentPreviewSuccess', {
                count: toPersianDigits(res.data.validPhoneCount),
              })
            : t('admin.club.sms.scheduledSuccess'),
      });
      await onReload();
    } finally {
      setIsBusy(false);
    }
  };

  const handleStartEditScheduled = (campaign: ClubSmsCampaign) => {
    setEditingCampaignId(campaign.id);
    setEditMessageText(campaign.messageText);
    setEditScheduledAtLocal(
      campaign.scheduledAt
        ? toLocalDateTimeInputValue(campaign.scheduledAt)
        : defaultScheduledAtLocalValue(),
    );
    setFeedback(null);
  };

  const handleSaveScheduledEdit = async (campaignId: number) => {
    const parsed = new Date(editScheduledAtLocal);
    if (!editScheduledAtLocal || Number.isNaN(parsed.getTime())) {
      setFeedback({
        variant: 'error',
        message: t('admin.club.sms.error.invalidScheduledTime'),
      });
      return;
    }
    setIsBusy(true);
    setFeedback(null);
    try {
      const res = await appContainer.clubService.updateScheduledSmsCampaignAsync(
        currentUser,
        campaignId,
        {
          messageText: editMessageText,
          scheduledAt: parsed.toISOString(),
        },
      );
      if (!res.ok) {
        setFeedback({
          variant: 'error',
          message: res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('admin.club.sms.error.notEditable'),
        });
        return;
      }
      setEditingCampaignId(null);
      setFeedback({
        variant: 'success',
        message: t('admin.club.sms.updatedSuccess'),
      });
      await onReload();
    } finally {
      setIsBusy(false);
    }
  };

  const handleCancelScheduled = async (campaignId: number) => {
    setIsBusy(true);
    setFeedback(null);
    try {
      const res = await appContainer.clubService.cancelScheduledSmsCampaignAsync(
        currentUser,
        campaignId,
      );
      if (!res.ok) {
        setFeedback({
          variant: 'error',
          message: res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('admin.club.sms.error.notEditable'),
        });
        return;
      }
      setEditingCampaignId((prev) => (prev === campaignId ? null : prev));
      setFeedback({
        variant: 'success',
        message: t('admin.club.sms.cancelledSuccess'),
      });
      await onReload();
    } finally {
      setIsBusy(false);
    }
  };

  const charCount = messageText.length;
  const pageCount = calculatePersianSmsPages(messageText);

  return (
    <div className="space-y-6">
      {/* Transparent SMS Adapter Status Banner (Stage 47 Reuse) */}
      <Alert
        variant="info"
        title={t('admin.club.sms.adapterBannerTitle', {
          mode:
            adapterStatus?.mode === 'backend_http'
              ? t('admin.club.sms.mode.backendHttp')
              : t('admin.club.sms.mode.mockLocal'),
        })}
        message={t('admin.club.sms.adapterBannerBody')}
      />

      {feedback && (
        <Alert
          variant={feedback.variant}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      )}

      {/* Campaign Builder Form */}
      <form
        onSubmit={(e) => void handleSubmitCampaign(e)}
        className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-5"
      >
        <div className="space-y-1 pb-3 border-b border-[var(--color-border)]">
          <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
            {t('admin.club.sms.builderHeading')}
          </h2>
          <p className="text-xs text-[var(--color-muted)]">
            {t('admin.club.sms.builderSubheading')}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Campaign Type */}
          <div className="space-y-1.5">
            <label
              htmlFor="admin-sms-campaign-type"
              className="block text-xs font-medium text-[var(--color-text)]"
            >
              {t('admin.club.sms.field.campaignType')}
            </label>
            <select
              id="admin-sms-campaign-type"
              value={campaignType}
              onChange={(e) =>
                setCampaignType(e.target.value as ClubSmsCampaignType)
              }
              className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-xs sm:text-sm"
            >
              <option value="lottery_announcement">
                {t('admin.club.sms.type.lottery_announcement')}
              </option>
              <option value="lottery_result">
                {t('admin.club.sms.type.lottery_result')}
              </option>
            </select>
          </div>

          {/* Target Lottery Selector */}
          <div className="space-y-1.5">
            <label
              htmlFor="admin-sms-target-lottery"
              className="block text-xs font-medium text-[var(--color-text)]"
            >
              {t('admin.club.sms.field.targetLottery')}
            </label>
            <select
              id="admin-sms-target-lottery"
              value={selectedLotteryId}
              onChange={(e) => setSelectedLotteryId(e.target.value)}
              disabled={selectableLotteries.length === 0}
              className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-xs sm:text-sm disabled:opacity-50"
            >
              {selectableLotteries.length === 0 ? (
                <option value="">
                  {campaignType === 'lottery_result'
                    ? t('admin.club.sms.noDrawnLotteries')
                    : t('admin.club.sms.noLotteriesAvailable')}
                </option>
              ) : (
                selectableLotteries.map((lot) => (
                  <option key={lot.id} value={lot.id}>
                    {lot.title} ({t(`club.lottery.status.${lot.status}` as ResourceKey)})
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        {/* Live Audience Preview Card */}
        {selectedLotteryId && (
          <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[var(--color-text)]">
                <Users className="w-4 h-4 text-[var(--color-primary)]" aria-hidden="true" />
                <span>{t('admin.club.sms.audiencePreviewHeading')}</span>
              </div>
              {isLoadingPreview && (
                <span className="text-[11px] text-[var(--color-muted)]">...</span>
              )}
            </div>

            {audiencePreview && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs tabular-nums-strict">
                  <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2">
                    <span className="text-[var(--color-muted)] block">
                      {t('admin.club.sms.audience.total')}
                    </span>
                    <span className="text-base font-bold text-[var(--color-text)]">
                      {toPersianDigits(audiencePreview.totalAudienceCount)}
                    </span>
                  </div>
                  <div className="rounded-[var(--radius-control)] border border-[var(--color-success-border)] bg-[var(--color-surface)] px-3 py-2">
                    <span className="text-[var(--color-muted)] block">
                      {t('admin.club.sms.audience.validPhone')}
                    </span>
                    <span className="text-base font-bold text-[var(--color-success-text)]">
                      {toPersianDigits(audiencePreview.validPhoneCount)}
                    </span>
                  </div>
                  <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2">
                    <span className="text-[var(--color-muted)] block">
                      {t('admin.club.sms.audience.missingPhone')}
                    </span>
                    <span className="text-base font-bold text-[var(--color-muted)]">
                      {toPersianDigits(audiencePreview.missingPhoneCount)}
                    </span>
                  </div>
                </div>

                {audiencePreview.sampleMaskedRecipients.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[11px] text-[var(--color-muted)]">
                      {t('admin.club.sms.audience.maskedSampleLabel')}:
                    </span>
                    {audiencePreview.sampleMaskedRecipients.map((masked, idx) => (
                      <code
                        key={`sample-${idx}-${masked}`}
                        dir="ltr"
                        className="px-2 py-0.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] border border-[var(--color-border)] text-[11px] font-mono text-[var(--color-text)]"
                      >
                        {masked}
                      </code>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Free-Text Admin Message Editor + Variable Insertion + Live Counter */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="admin-sms-message-text"
              className="text-xs font-medium text-[var(--color-text)]"
            >
              {t('admin.club.sms.field.messageText')}
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-[var(--color-muted)]">
                {t('admin.club.sms.insertVariableLabel')}:
              </span>
              <button
                type="button"
                onClick={() => insertToken('{title}')}
                className="px-2 py-0.5 rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface-alt)] text-[11px] font-mono text-[var(--color-text)] hover:border-[var(--color-primary)]"
              >
                {'{title}'}
              </button>
              <button
                type="button"
                onClick={() => insertToken('{prize}')}
                className="px-2 py-0.5 rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface-alt)] text-[11px] font-mono text-[var(--color-text)] hover:border-[var(--color-primary)]"
              >
                {'{prize}'}
              </button>
              <button
                type="button"
                onClick={() => insertToken('{drawDate}')}
                className="px-2 py-0.5 rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface-alt)] text-[11px] font-mono text-[var(--color-text)] hover:border-[var(--color-primary)]"
              >
                {'{drawDate}'}
              </button>
            </div>
          </div>

          <textarea
            id="admin-sms-message-text"
            rows={4}
            required
            maxLength={1000}
            value={messageText}
            onChange={(e) => setMessageText(e.target.value)}
            placeholder={t('admin.club.sms.placeholder.messageText')}
            className="w-full px-3 py-2 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] placeholder:text-[var(--color-muted)] border border-[var(--color-border-strong)] text-xs sm:text-sm leading-relaxed"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--color-muted)] tabular-nums-strict">
            <span>{t('admin.club.sms.editorHint')}</span>
            <span className="font-semibold text-[var(--color-text)]">
              {t('admin.club.sms.charAndPageCount', {
                chars: toPersianDigits(charCount),
                pages: toPersianDigits(pageCount),
              })}
            </span>
          </div>
        </div>

        {/* Dispatch Mode: Immediate vs Scheduled */}
        <div className="space-y-3 pt-1">
          <p className="text-xs font-medium text-[var(--color-text)]">
            {t('admin.club.sms.field.dispatchMode')}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label
              className={`rounded-[var(--radius-control)] border p-3.5 cursor-pointer flex items-start gap-2.5 transition-colors ${
                dispatchMode === 'immediate'
                  ? 'border-[var(--color-primary)] bg-[var(--color-surface-alt)]'
                  : 'border-[var(--color-border)] bg-[var(--color-surface)]'
              }`}
            >
              <input
                type="radio"
                name="sms-dispatch-mode"
                checked={dispatchMode === 'immediate'}
                onChange={() => setDispatchMode('immediate')}
                className="mt-0.5"
              />
              <div className="space-y-0.5">
                <span className="text-xs sm:text-sm font-bold text-[var(--color-text)] block">
                  {t('admin.club.sms.dispatchMode.immediate')}
                </span>
                <span className="text-[11px] text-[var(--color-muted)] block">
                  {t('admin.club.sms.dispatchMode.immediateHint')}
                </span>
              </div>
            </label>

            <label
              className={`rounded-[var(--radius-control)] border p-3.5 cursor-pointer flex items-start gap-2.5 transition-colors ${
                dispatchMode === 'scheduled'
                  ? 'border-[var(--color-primary)] bg-[var(--color-surface-alt)]'
                  : 'border-[var(--color-border)] bg-[var(--color-surface)]'
              }`}
            >
              <input
                type="radio"
                name="sms-dispatch-mode"
                checked={dispatchMode === 'scheduled'}
                onChange={() => setDispatchMode('scheduled')}
                className="mt-0.5"
              />
              <div className="space-y-0.5">
                <span className="text-xs sm:text-sm font-bold text-[var(--color-text)] block">
                  {t('admin.club.sms.dispatchMode.scheduled')}
                </span>
                <span className="text-[11px] text-[var(--color-muted)] block">
                  {t('admin.club.sms.dispatchMode.scheduledHint')}
                </span>
              </div>
            </label>
          </div>

          {dispatchMode === 'scheduled' && (
            <div className="max-w-sm space-y-1.5">
              <label
                htmlFor="admin-sms-scheduled-at"
                className="block text-xs font-medium text-[var(--color-text)]"
              >
                {t('admin.club.sms.field.scheduledAt')}
              </label>
              <input
                id="admin-sms-scheduled-at"
                type="datetime-local"
                dir="ltr"
                required
                value={scheduledAtLocal}
                onChange={(e) => setScheduledAtLocal(e.target.value)}
                className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-xs sm:text-sm font-mono"
              />
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-[var(--color-border)] flex justify-end">
          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={isBusy || !selectedLotteryId}
            startIcon={
              dispatchMode === 'immediate' ? (
                <Send className="w-4 h-4" />
              ) : (
                <CalendarClock className="w-4 h-4" />
              )
            }
          >
            {dispatchMode === 'immediate'
              ? t('admin.club.sms.submitImmediateButton')
              : t('admin.club.sms.submitScheduledButton')}
          </Button>
        </div>
      </form>

      {/* Campaign History & Scheduled Queue */}
      <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--color-border)]">
          <div className="flex items-center gap-2">
            <MessageSquare
              className="w-4 h-4 text-[var(--color-primary)]"
              aria-hidden="true"
            />
            <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
              {t('admin.club.sms.historyHeading')}
            </h2>
          </div>
          <span className="text-xs text-[var(--color-muted)] tabular-nums-strict">
            {toPersianDigits(campaigns.length)}
          </span>
        </div>

        {campaigns.length === 0 ? (
          <p className="py-8 text-center text-sm text-[var(--color-muted)]">
            {t('admin.club.sms.emptyHistory')}
          </p>
        ) : (
          <div className="space-y-3.5">
            {campaigns.map((camp) => {
              const isEditing = editingCampaignId === camp.id;
              const isScheduledActive = camp.status === 'scheduled_for_server';

              return (
                <article
                  key={camp.id}
                  className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)]/50 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-[var(--color-text)]">
                          {camp.lotteryTitle}
                        </h3>
                        <Tag
                          label={t(
                            `admin.club.sms.type.${camp.campaignType}` as ResourceKey,
                          )}
                          variant="accent"
                        />
                        <Tag
                          label={t(
                            `admin.club.sms.status.${camp.status}` as ResourceKey,
                          )}
                          variant={getCampaignStatusVariant(camp.status)}
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--color-muted)] tabular-nums-strict">
                        <span>{camp.audienceLabel}</span>
                        <span>•</span>
                        <span>
                          {t('admin.club.sms.recipientSummary', {
                            valid: toPersianDigits(camp.validPhoneCount),
                            total: toPersianDigits(camp.totalAudienceCount),
                          })}
                        </span>
                        {camp.scheduledAt && (
                          <>
                            <span>•</span>
                            <span>
                              {t('admin.club.sms.scheduledForLabel')}:{' '}
                              {formatJalaliDateTimePersian(camp.scheduledAt)}
                            </span>
                          </>
                        )}
                        {camp.executedAt && (
                          <>
                            <span>•</span>
                            <span>
                              {t('admin.club.sms.executedAtLabel')}:{' '}
                              {formatJalaliDateTimePersian(camp.executedAt)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <span className="text-[11px] font-mono text-[var(--color-muted)] tabular-nums-strict">
                      #{toPersianDigits(camp.id)}
                    </span>
                  </div>

                  {isEditing ? (
                    <div className="rounded-[var(--radius-control)] border border-[var(--color-primary)] bg-[var(--color-surface)] p-3.5 space-y-3">
                      <textarea
                        rows={3}
                        maxLength={1000}
                        value={editMessageText}
                        onChange={(e) => setEditMessageText(e.target.value)}
                        className="w-full px-3 py-2 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-xs sm:text-sm"
                      />
                      <input
                        type="datetime-local"
                        dir="ltr"
                        value={editScheduledAtLocal}
                        onChange={(e) => setEditScheduledAtLocal(e.target.value)}
                        className="min-h-[38px] px-3 py-1 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-xs font-mono"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          disabled={isBusy}
                          startIcon={<Save className="w-3.5 h-3.5" />}
                          onClick={() => void handleSaveScheduledEdit(camp.id)}
                        >
                          {t('common.confirm')}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isBusy}
                          startIcon={<X className="w-3.5 h-3.5" />}
                          onClick={() => setEditingCampaignId(null)}
                        >
                          {t('common.cancel')}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs sm:text-sm text-[var(--color-text)] bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-control)] p-3 whitespace-pre-wrap leading-relaxed">
                      {camp.messageText}
                    </p>
                  )}

                  {camp.sampleMaskedRecipients.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-[var(--color-muted)]">
                        {t('admin.club.sms.audience.maskedSampleLabel')}:
                      </span>
                      {camp.sampleMaskedRecipients.map((masked, idx) => (
                        <code
                          key={`camp-${camp.id}-${idx}`}
                          dir="ltr"
                          className="px-2 py-0.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] border border-[var(--color-border)] text-[11px] font-mono text-[var(--color-text)]"
                        >
                          {masked}
                        </code>
                      ))}
                    </div>
                  )}

                  {isScheduledActive && !isEditing && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isBusy}
                        startIcon={<Edit3 className="w-3.5 h-3.5" />}
                        onClick={() => handleStartEditScheduled(camp)}
                      >
                        {t('admin.club.sms.editScheduledButton')}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isBusy}
                        startIcon={<XCircle className="w-3.5 h-3.5" />}
                        onClick={() => void handleCancelScheduled(camp.id)}
                      >
                        {t('admin.club.sms.cancelScheduledButton')}
                      </Button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
