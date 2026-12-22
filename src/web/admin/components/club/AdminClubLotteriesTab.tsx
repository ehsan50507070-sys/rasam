import {
  CalendarClock,
  CheckCircle2,
  Edit3,
  MessageSquare,
  Plus,
  Sparkles,
  Ticket,
  Trash2,
  Trophy,
  Upload,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import type { AppUser } from '../../../../core/domain/auth';
import {
  aggregateLotteryParticipants,
  normalizeStoreDeliveryType,
  parseClubUniqueCodesList,
  type ClubLottery,
  type ClubLotteryStatus,
  type ClubLotteryTicket,
  type ClubSmsCampaignType,
  type ClubStoreDeliveryType,
} from '../../../../core/services/clubBackendAdapter';
import { processClubStoreImageFileAsync } from '../../../../core/services/clubStoreImageService';
import { CLUB_STATE_CHANGED_EVENT } from '../../../components/club/ClubRewardToast';
import { Alert, Button, Tag } from '../../../components/ui';
import type { ResourceKey } from '../../../resources/fa';
import {
  formatJalaliDateTimePersian,
  toPersianDigits,
} from '../../../resources/formatters';
import { t } from '../../../resources/i18n';
import { appContainer } from '../../../services/appContainer';
import {
  AdminPrizeDeliveryFields,
  createEmptyAdminPrizeDeliveryDraft,
  draftToPrizeDeliveryPayload,
  prizeDeliveryConfigToDraft,
  type AdminPrizeDeliveryDraft,
} from './AdminPrizeDeliveryFields';

export interface AdminClubLotteriesTabProps {
  currentUser: AppUser | null;
  lotteriesEnabled: boolean;
  lotteries: ClubLottery[];
  allTickets: ClubLotteryTicket[];
  onReload: () => Promise<void>;
  onOpenSmsForLottery: (lotteryId: string, defaultType: ClubSmsCampaignType) => void;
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

function defaultDrawAtLocalValue(): string {
  const d = new Date(Date.now() + 7 * 86_400_000);
  d.setHours(20, 0, 0, 0);
  return toLocalDateTimeInputValue(d.toISOString());
}

function getLotteryStatusVariant(
  status: ClubLotteryStatus,
): 'success' | 'warning' | 'primary' | 'neutral' {
  if (status === 'open') return 'success';
  if (status === 'closed') return 'warning';
  if (status === 'drawn') return 'primary';
  return 'neutral';
}

function getLotteryDeliveryBadgeKey(deliveryType?: ClubStoreDeliveryType): ResourceKey {
  const normalized = normalizeStoreDeliveryType(deliveryType);
  if (normalized === 'instant_code') return 'club.store.deliveryBadge.instantCode';
  if (normalized === 'instant_file') return 'club.store.deliveryBadge.instantFile';
  return 'club.store.deliveryBadge.manualDelivery';
}

function getLotteryDeliveryBadgeVariant(
  deliveryType?: ClubStoreDeliveryType,
): 'success' | 'accent' | 'neutral' {
  const normalized = normalizeStoreDeliveryType(deliveryType);
  if (normalized === 'instant_code') return 'success';
  if (normalized === 'instant_file') return 'accent';
  return 'neutral';
}

export function AdminClubLotteriesTab({
  currentUser,
  lotteriesEnabled,
  lotteries,
  allTickets,
  onReload,
  onOpenSmsForLottery,
}: AdminClubLotteriesTabProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [prizeTitle, setPrizeTitle] = useState<string>('');
  const [imageDataUrl, setImageDataUrl] = useState<string>('');
  const [ticketCoinCost, setTicketCoinCost] = useState<number>(20);
  const [unlimitedCap, setUnlimitedCap] = useState<boolean>(false);
  const [maxTicketsPerUser, setMaxTicketsPerUser] = useState<number>(5);
  const [winnerCount, setWinnerCount] = useState<number>(1);
  const [drawAtLocal, setDrawAtLocal] = useState<string>(() =>
    defaultDrawAtLocalValue(),
  );
  const [status, setStatus] = useState<'draft' | 'open' | 'closed'>('open');
  const [deliveryDraft, setDeliveryDraft] = useState<AdminPrizeDeliveryDraft>(() =>
    createEmptyAdminPrizeDeliveryDraft(),
  );

  const [expandedParticipantsId, setExpandedParticipantsId] = useState<string | null>(
    null,
  );
  const [confirmDrawId, setConfirmDrawId] = useState<string | null>(null);
  const [cancellingLotteryId, setCancellingLotteryId] = useState<string | null>(null);
  const [refundOnCancel, setRefundOnCancel] = useState<boolean>(true);
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const statsByLotteryId = useMemo(() => {
    const map = new Map<
      string,
      {
        totalTickets: number;
        participants: ReturnType<typeof aggregateLotteryParticipants>;
      }
    >();
    const grouped = new Map<string, ClubLotteryTicket[]>();
    for (const tk of allTickets) {
      const list = grouped.get(tk.lotteryId) ?? [];
      list.push(tk);
      grouped.set(tk.lotteryId, list);
    }
    for (const [lotId, list] of grouped.entries()) {
      const participants = aggregateLotteryParticipants(list);
      const totalTickets = participants.reduce((acc, p) => acc + p.totalTickets, 0);
      map.set(lotId, { totalTickets, participants });
    }
    return map;
  }, [allTickets]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setPrizeTitle('');
    setImageDataUrl('');
    setTicketCoinCost(20);
    setUnlimitedCap(false);
    setMaxTicketsPerUser(5);
    setWinnerCount(1);
    setDrawAtLocal(defaultDrawAtLocalValue());
    setStatus('open');
    setDeliveryDraft(createEmptyAdminPrizeDeliveryDraft());
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleEditLottery = (lot: ClubLottery) => {
    if (lot.status === 'drawn' || lot.status === 'cancelled') return;
    setEditingId(lot.id);
    setTitle(lot.title);
    setDescription(lot.description);
    setPrizeTitle(lot.prizeTitle);
    setImageDataUrl(lot.imageDataUrl ?? '');
    setTicketCoinCost(lot.ticketCoinCost);
    setUnlimitedCap(lot.maxTicketsPerUser === null);
    setMaxTicketsPerUser(lot.maxTicketsPerUser ?? 5);
    setWinnerCount(lot.winnerCount);
    setDrawAtLocal(toLocalDateTimeInputValue(lot.drawAt));
    setStatus(lot.status);
    setDeliveryDraft(prizeDeliveryConfigToDraft(lot));
    setFeedback(null);
  };

  const handleToggleEnabled = async (next: boolean) => {
    setIsBusy(true);
    setFeedback(null);
    try {
      const res = await appContainer.clubService.setLotteriesEnabledAsync(
        currentUser,
        next,
      );
      if (!res.ok) {
        setFeedback({
          variant: 'error',
          message: t('admin.club.lottery.error.invalidLottery'),
        });
        return;
      }
      window.dispatchEvent(new CustomEvent(CLUB_STATE_CHANGED_EVENT));
      setFeedback({
        variant: 'success',
        message: next
          ? t('admin.club.lottery.enabledSuccess')
          : t('admin.club.lottery.disabledSuccess'),
      });
      await onReload();
    } finally {
      setIsBusy(false);
    }
  };

  const handleImageFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    const processed = await processClubStoreImageFileAsync(file);
    if (!processed.ok || !processed.dataUrl) {
      setFeedback({
        variant: 'error',
        message: processed.messageKey
          ? t(processed.messageKey as ResourceKey)
          : t('admin.club.store.imageError.invalidImage'),
      });
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      return;
    }
    setImageDataUrl(processed.dataUrl);
  };

  const handleSubmitForm = async (event: FormEvent) => {
    event.preventDefault();
    setFeedback(null);
    const parsedDraw = new Date(drawAtLocal);
    if (!drawAtLocal || Number.isNaN(parsedDraw.getTime())) {
      setFeedback({
        variant: 'error',
        message: t('admin.club.lottery.error.invalidLottery'),
      });
      return;
    }
    setIsBusy(true);
    try {
      const deliveryPayload = draftToPrizeDeliveryPayload(deliveryDraft);
      const res = await appContainer.clubService.saveLotteryAsync(currentUser, {
        id: editingId ?? undefined,
        title,
        description,
        prizeTitle,
        ...deliveryPayload,
        imageDataUrl: imageDataUrl || null,
        ticketCoinCost: Number(ticketCoinCost),
        maxTicketsPerUser: unlimitedCap ? null : Number(maxTicketsPerUser),
        winnerCount: Number(winnerCount),
        drawAt: parsedDraw.toISOString(),
        status,
      });
      if (!res.ok || !res.data) {
        setFeedback({
          variant: 'error',
          message: res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('admin.club.lottery.error.invalidLottery'),
        });
        return;
      }
      resetForm();
      window.dispatchEvent(new CustomEvent(CLUB_STATE_CHANGED_EVENT));
      setFeedback({
        variant: 'success',
        message: t('admin.club.lottery.savedSuccess'),
      });
      await onReload();
    } finally {
      setIsBusy(false);
    }
  };

  const handleExecuteDraw = async (lotteryId: string) => {
    setIsBusy(true);
    setFeedback(null);
    try {
      const res = await appContainer.clubService.executeLotteryDrawAsync(
        currentUser,
        lotteryId,
      );
      setConfirmDrawId(null);
      if (!res.ok || !res.data) {
        setFeedback({
          variant: 'error',
          message: res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('admin.club.lottery.error.drawFailed'),
        });
        return;
      }
      window.dispatchEvent(new CustomEvent(CLUB_STATE_CHANGED_EVENT));
      setFeedback({
        variant: 'success',
        message: t('admin.club.lottery.drawSuccess', {
          count: toPersianDigits(res.data.winners.length),
        }),
      });
      await onReload();
    } finally {
      setIsBusy(false);
    }
  };

  const handleConfirmCancel = async (lotteryId: string) => {
    setIsBusy(true);
    setFeedback(null);
    try {
      const res = await appContainer.clubService.cancelLotteryAsync(
        currentUser,
        lotteryId,
        refundOnCancel,
      );
      setCancellingLotteryId(null);
      if (!res.ok || !res.data) {
        setFeedback({
          variant: 'error',
          message: res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('admin.club.lottery.error.cancelFailed'),
        });
        return;
      }
      window.dispatchEvent(new CustomEvent(CLUB_STATE_CHANGED_EVENT));
      setFeedback({
        variant: 'success',
        message:
          res.data.refundedCoinsTotal > 0
            ? t('admin.club.lottery.cancelledWithRefundSuccess', {
                coins: toPersianDigits(res.data.refundedCoinsTotal),
              })
            : t('admin.club.lottery.cancelledSuccess'),
      });
      await onReload();
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Enable/Disable Toggle Card */}
      <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
              {t('admin.club.lottery.toggleTitle')}
            </h2>
            <Tag
              label={
                lotteriesEnabled
                  ? t('admin.settings.flagEnabled')
                  : t('admin.settings.flagDisabled')
              }
              variant={lotteriesEnabled ? 'success' : 'neutral'}
            />
          </div>
          <p className="text-xs text-[var(--color-muted)]">
            {t('admin.club.lottery.allAgesNote')}
          </p>
        </div>

        <Button
          type="button"
          variant={lotteriesEnabled ? 'outline' : 'primary'}
          size="sm"
          disabled={isBusy}
          onClick={() => void handleToggleEnabled(!lotteriesEnabled)}
        >
          {lotteriesEnabled
            ? t('admin.club.lottery.disableButton')
            : t('admin.club.lottery.enableButton')}
        </Button>
      </section>

      {feedback && (
        <Alert
          variant={feedback.variant}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      )}

      {/* Create / Edit Lottery Form */}
      <form
        onSubmit={(e) => void handleSubmitForm(e)}
        className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--color-border)]">
          <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
            {editingId
              ? t('admin.club.lottery.editHeading')
              : t('admin.club.lottery.createHeading')}
          </h2>
          {editingId && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              startIcon={<X className="w-3.5 h-3.5" />}
              onClick={resetForm}
            >
              {t('common.cancel')}
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="admin-lottery-title"
              className="block text-xs font-medium text-[var(--color-text)]"
            >
              {t('admin.club.lottery.field.title')}
            </label>
            <input
              id="admin-lottery-title"
              type="text"
              required
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('admin.club.lottery.placeholder.title')}
              className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-xs sm:text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="admin-lottery-prize"
              className="block text-xs font-medium text-[var(--color-text)]"
            >
              {t('admin.club.lottery.field.prizeTitle')}
            </label>
            <input
              id="admin-lottery-prize"
              type="text"
              required
              maxLength={140}
              value={prizeTitle}
              onChange={(e) => setPrizeTitle(e.target.value)}
              placeholder={t('admin.club.lottery.placeholder.prizeTitle')}
              className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-xs sm:text-sm"
            />
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <label
              htmlFor="admin-lottery-desc"
              className="block text-xs font-medium text-[var(--color-text)]"
            >
              {t('admin.club.lottery.field.description')}
            </label>
            <textarea
              id="admin-lottery-desc"
              rows={2}
              maxLength={600}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t('admin.club.lottery.placeholder.description')}
              className="w-full px-3 py-2 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-xs sm:text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="admin-lottery-cost"
              className="block text-xs font-medium text-[var(--color-text)]"
            >
              {t('admin.club.lottery.field.ticketCoinCost')}
            </label>
            <input
              id="admin-lottery-cost"
              type="number"
              dir="ltr"
              min={1}
              max={100000}
              required
              value={ticketCoinCost}
              onChange={(e) => setTicketCoinCost(Number(e.target.value))}
              className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-sm font-mono tabular-nums-strict"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="admin-lottery-winners"
              className="block text-xs font-medium text-[var(--color-text)]"
            >
              {t('admin.club.lottery.field.winnerCount')}
            </label>
            <input
              id="admin-lottery-winners"
              type="number"
              dir="ltr"
              min={1}
              max={500}
              required
              value={winnerCount}
              onChange={(e) => setWinnerCount(Number(e.target.value))}
              className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-sm font-mono tabular-nums-strict"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="admin-lottery-max-tickets"
                className="text-xs font-medium text-[var(--color-text)]"
              >
                {t('admin.club.lottery.field.maxTicketsPerUser')}
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs text-[var(--color-muted)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={unlimitedCap}
                  onChange={(e) => setUnlimitedCap(e.target.checked)}
                />
                <span>{t('club.lottery.unlimitedCap')}</span>
              </label>
            </div>
            <input
              id="admin-lottery-max-tickets"
              type="number"
              dir="ltr"
              min={1}
              max={10000}
              disabled={unlimitedCap}
              value={maxTicketsPerUser}
              onChange={(e) => setMaxTicketsPerUser(Number(e.target.value))}
              className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-sm font-mono tabular-nums-strict disabled:opacity-50"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="admin-lottery-draw-at"
              className="block text-xs font-medium text-[var(--color-text)]"
            >
              {t('admin.club.lottery.field.drawAt')}
            </label>
            <input
              id="admin-lottery-draw-at"
              type="datetime-local"
              dir="ltr"
              required
              value={drawAtLocal}
              onChange={(e) => setDrawAtLocal(e.target.value)}
              className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-xs sm:text-sm font-mono"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="admin-lottery-status"
              className="block text-xs font-medium text-[var(--color-text)]"
            >
              {t('admin.club.lottery.field.status')}
            </label>
            <select
              id="admin-lottery-status"
              value={status}
              onChange={(e) =>
                setStatus(e.target.value as 'draft' | 'open' | 'closed')
              }
              className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-xs sm:text-sm"
            >
              <option value="draft">{t('club.lottery.status.draft')}</option>
              <option value="open">{t('club.lottery.status.open')}</option>
              <option value="closed">{t('club.lottery.status.closed')}</option>
            </select>
          </div>

          {/* Optional Image Upload (PNG/WebP/JPG only — strict SVG block) */}
          <div className="space-y-1.5">
            <label
              htmlFor="admin-lottery-image"
              className="block text-xs font-medium text-[var(--color-text)]"
            >
              {t('admin.club.lottery.field.image')}
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                id="admin-lottery-image"
                type="file"
                accept="image/png,image/webp,image/jpeg"
                onChange={(e) => void handleImageFileChange(e)}
                className="sr-only"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                startIcon={<Upload className="w-3.5 h-3.5" />}
                onClick={() => fileInputRef.current?.click()}
              >
                {t('admin.club.store.uploadImageButton')}
              </Button>
              {imageDataUrl && (
                <>
                  <img
                    src={imageDataUrl}
                    alt=""
                    className="w-10 h-10 rounded-[var(--radius-control)] object-cover border border-[var(--color-border)]"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    startIcon={<Trash2 className="w-3.5 h-3.5" />}
                    onClick={() => {
                      setImageDataUrl('');
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                  >
                    {t('admin.club.store.removeImageButton')}
                  </Button>
                </>
              )}
            </div>
            <p className="text-[11px] text-[var(--color-muted)]">
              {t('admin.club.store.imageHint')}
            </p>
          </div>

          {/* Unified Prize Delivery Configuration */}
          <div className="md:col-span-2">
            <AdminPrizeDeliveryFields
              currentUser={currentUser}
              idPrefix="admin-lottery-delivery"
              value={deliveryDraft}
              onChange={setDeliveryDraft}
              minUniqueCodes={Number(winnerCount) || 1}
              disabled={isBusy}
            />
          </div>
        </div>

        <div className="pt-3 border-t border-[var(--color-border)] flex justify-end">
          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={isBusy}
            startIcon={<Plus className="w-4 h-4" />}
          >
            {editingId
              ? t('admin.club.lottery.updateButton')
              : t('admin.club.lottery.createButton')}
          </Button>
        </div>
      </form>

      {/* Existing Lotteries List */}
      <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--color-border)]">
          <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
            {t('admin.club.lottery.listHeading')}
          </h2>
          <span className="text-xs text-[var(--color-muted)] tabular-nums-strict">
            {toPersianDigits(lotteries.length)}
          </span>
        </div>

        {lotteries.length === 0 ? (
          <p className="py-8 text-center text-sm text-[var(--color-muted)]">
            {t('admin.club.lottery.emptyList')}
          </p>
        ) : (
          <div className="space-y-4">
            {lotteries.map((lot) => {
              const stats = statsByLotteryId.get(lot.id);
              const totalTickets = stats?.totalTickets ?? 0;
              const participants = stats?.participants ?? [];
              const isExpanded = expandedParticipantsId === lot.id;
              const isConfirmingDraw = confirmDrawId === lot.id;
              const isConfirmingCancel = cancellingLotteryId === lot.id;
              const canEdit = lot.status !== 'drawn' && lot.status !== 'cancelled';
              const canDraw =
                (lot.status === 'open' || lot.status === 'closed') &&
                participants.length > 0;

              return (
                <article
                  key={lot.id}
                  className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)]/50 p-4 sm:p-5 space-y-3.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      {lot.imageDataUrl ? (
                        <img
                          src={lot.imageDataUrl}
                          alt={lot.title}
                          className="w-14 h-14 rounded-[var(--radius-control)] object-cover border border-[var(--color-border)] shrink-0"
                        />
                      ) : (
                        <div className="w-14 h-14 rounded-[var(--radius-control)] bg-[var(--color-surface)] border border-[var(--color-border)] flex items-center justify-center shrink-0 text-[var(--color-primary)]">
                          <Trophy className="w-6 h-6" aria-hidden="true" />
                        </div>
                      )}

                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
                            {lot.title}
                          </h3>
                          <Tag
                            label={t(
                              `club.lottery.status.${lot.status}` as ResourceKey,
                            )}
                            variant={getLotteryStatusVariant(lot.status)}
                          />
                          <Tag
                            label={t(getLotteryDeliveryBadgeKey(lot.deliveryType))}
                            variant={getLotteryDeliveryBadgeVariant(lot.deliveryType)}
                          />
                        </div>
                        <p className="text-xs text-[var(--color-muted)]">
                          {t('club.lottery.prizeLabel')}:{' '}
                          <span className="font-semibold text-[var(--color-text)]">
                            {lot.prizeTitle}
                          </span>
                          {lot.deliveryType === 'instant_code' &&
                            lot.codeMode === 'unique_pool' && (
                              <span className="ms-2 text-[11px] text-[var(--color-primary)] font-semibold tabular-nums-strict">
                                ({t('admin.club.store.uniqueCodesCount', {
                                  count: toPersianDigits(
                                    parseClubUniqueCodesList(lot.uniqueCodes).length,
                                  ),
                                })})
                              </span>
                            )}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--color-muted)] tabular-nums-strict">
                          <span className="inline-flex items-center gap-1">
                            <Ticket className="w-3.5 h-3.5" aria-hidden="true" />
                            {toPersianDigits(lot.ticketCoinCost)} {t('club.unit.coin')}
                          </span>
                          <span>•</span>
                          <span>
                            {t('club.lottery.winnerCountBadge', {
                              count: toPersianDigits(lot.winnerCount),
                            })}
                          </span>
                          <span>•</span>
                          <span className="inline-flex items-center gap-1">
                            <Users className="w-3.5 h-3.5" aria-hidden="true" />
                            {toPersianDigits(participants.length)}{' '}
                            {t('club.lottery.unit.person')} /{' '}
                            {toPersianDigits(totalTickets)}{' '}
                            {t('club.lottery.unit.ticket')}
                          </span>
                          <span>•</span>
                          <span className="inline-flex items-center gap-1">
                            <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" />
                            {formatJalaliDateTimePersian(lot.drawAt)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {canEdit && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isBusy}
                          startIcon={<Edit3 className="w-3.5 h-3.5" />}
                          onClick={() => handleEditLottery(lot)}
                        >
                          {t('common.edit')}
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        startIcon={<Users className="w-3.5 h-3.5" />}
                        onClick={() =>
                          setExpandedParticipantsId((prev) =>
                            prev === lot.id ? null : lot.id,
                          )
                        }
                      >
                        {t('admin.club.lottery.participantsButton', {
                          count: toPersianDigits(participants.length),
                        })}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        startIcon={<MessageSquare className="w-3.5 h-3.5" />}
                        onClick={() =>
                          onOpenSmsForLottery(
                            lot.id,
                            lot.status === 'drawn'
                              ? 'lottery_result'
                              : 'lottery_announcement',
                          )
                        }
                      >
                        {t('admin.club.lottery.sendSmsShortcut')}
                      </Button>
                      {canDraw && !isConfirmingDraw && (
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          disabled={isBusy}
                          startIcon={<Sparkles className="w-3.5 h-3.5" />}
                          onClick={() => {
                            setCancellingLotteryId(null);
                            setConfirmDrawId(lot.id);
                          }}
                        >
                          {t('admin.club.lottery.executeDrawButton')}
                        </Button>
                      )}
                      {canEdit && !isConfirmingCancel && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isBusy}
                          startIcon={<XCircle className="w-3.5 h-3.5" />}
                          onClick={() => {
                            setConfirmDrawId(null);
                            setRefundOnCancel(true);
                            setCancellingLotteryId(lot.id);
                          }}
                        >
                          {t('admin.club.lottery.cancelLotteryButton')}
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Step 2 Draw Confirmation Box */}
                  {isConfirmingDraw && (
                    <div className="rounded-[var(--radius-control)] border border-[var(--color-primary)] bg-[var(--color-surface)] p-4 space-y-3">
                      <p className="text-xs sm:text-sm font-semibold text-[var(--color-text)] leading-relaxed">
                        {t('admin.club.lottery.confirmDrawPrompt', {
                          winners: toPersianDigits(
                            Math.min(lot.winnerCount, participants.length),
                          ),
                          participants: toPersianDigits(participants.length),
                          tickets: toPersianDigits(totalTickets),
                        })}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          disabled={isBusy}
                          startIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
                          onClick={() => void handleExecuteDraw(lot.id)}
                        >
                          {t('admin.club.lottery.confirmDrawAction')}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => setConfirmDrawId(null)}
                        >
                          {t('common.cancel')}
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Cancel Lottery Confirmation Box */}
                  {isConfirmingCancel && (
                    <div className="rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-4 space-y-3">
                      <p className="text-xs sm:text-sm font-semibold text-[var(--color-text)]">
                        {t('admin.club.lottery.confirmCancelPrompt')}
                      </p>
                      <label className="inline-flex items-center gap-2 text-xs text-[var(--color-text)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={refundOnCancel}
                          onChange={(e) => setRefundOnCancel(e.target.checked)}
                        />
                        <span>{t('admin.club.lottery.refundTicketsCheckbox')}</span>
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => void handleConfirmCancel(lot.id)}
                        >
                          {t('admin.club.lottery.confirmCancelAction')}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => setCancellingLotteryId(null)}
                        >
                          {t('common.cancel')}
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Drawn Winners Summary */}
                  {lot.status === 'drawn' && lot.winners.length > 0 && (
                    <div className="rounded-[var(--radius-control)] border border-[var(--color-success-border)] bg-[var(--color-surface)] p-3.5 space-y-2">
                      <p className="text-xs font-bold text-[var(--color-success-text)]">
                        {t('club.lottery.winnersListHeading', {
                          count: toPersianDigits(lot.winners.length),
                        })}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {lot.winners.map((w) => (
                          <span
                            key={`${lot.id}-adm-w-${w.userId}`}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] text-xs tabular-nums-strict"
                          >
                            <span className="font-bold text-[var(--color-primary)]">
                              #{toPersianDigits(w.rank)}
                            </span>
                            <span className="font-semibold text-[var(--color-text)]">
                              {w.userDisplayName}
                            </span>
                            <span className="text-[11px] text-[var(--color-muted)]">
                              ({toPersianDigits(w.ticketsHeld)}{' '}
                              {t('club.lottery.unit.ticket')})
                            </span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Expandable Participants List */}
                  {isExpanded && (
                    <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5 space-y-2">
                      <p className="text-xs font-bold text-[var(--color-text)]">
                        {t('admin.club.lottery.participantsHeading')}
                      </p>
                      {participants.length === 0 ? (
                        <p className="text-xs text-[var(--color-muted)]">
                          {t('admin.club.lottery.noParticipantsYet')}
                        </p>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-start border-collapse text-xs">
                            <thead>
                              <tr className="border-b border-[var(--color-border)] text-[var(--color-muted)]">
                                <th className="py-1.5 px-2 text-start">
                                  {t('admin.club.ledger.col.user')}
                                </th>
                                <th className="py-1.5 px-2 text-end">
                                  {t('admin.club.lottery.col.tickets')}
                                </th>
                                <th className="py-1.5 px-2 text-end">
                                  {t('admin.club.lottery.col.coinsSpent')}
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--color-border)]">
                              {participants.map((p) => (
                                <tr key={`${lot.id}-p-${p.userId}`}>
                                  <td className="py-1.5 px-2 font-medium text-[var(--color-text)]">
                                    {p.userDisplayName} (#{toPersianDigits(p.userId)})
                                  </td>
                                  <td className="py-1.5 px-2 text-end font-bold text-[var(--color-primary)] tabular-nums-strict">
                                    {toPersianDigits(p.totalTickets)}
                                  </td>
                                  <td className="py-1.5 px-2 text-end text-[var(--color-muted)] tabular-nums-strict">
                                    {toPersianDigits(p.totalCoinCost)}{' '}
                                    {t('club.unit.coin')}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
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
    </div>
  );
}
