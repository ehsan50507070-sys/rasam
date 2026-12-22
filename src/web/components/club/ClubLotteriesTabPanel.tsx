import {
  CalendarClock,
  CheckCircle2,
  Minus,
  PackageCheck,
  Plus,
  Ticket,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AppUser } from '../../../core/domain/auth';
import {
  normalizeStoreDeliveryType,
  type ClubLottery,
  type ClubStoreDeliveryType,
} from '../../../core/services/clubBackendAdapter';
import type { ResourceKey } from '../../resources/fa';
import {
  formatJalaliDateTimePersian,
  toPersianDigits,
} from '../../resources/formatters';
import { t } from '../../resources/i18n';
import { appContainer } from '../../services/appContainer';
import { Alert, Button, Tag } from '../ui';
import { CLUB_STATE_CHANGED_EVENT } from './ClubRewardToast';

export interface ClubLotteriesTabPanelProps {
  currentUser: AppUser;
  balance: number;
  lotteries: ClubLottery[];
  lotteryTotalTicketsById: Record<string, number>;
  lotteryParticipantCountsById: Record<string, number>;
  userTicketsByLotteryId: Record<string, number>;
  onRefreshClubState: () => Promise<void>;
  onGoToHistoryTab: () => void;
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

export function ClubLotteriesTabPanel({
  currentUser,
  balance,
  lotteries,
  lotteryTotalTicketsById,
  lotteryParticipantCountsById,
  userTicketsByLotteryId,
  onRefreshClubState,
  onGoToHistoryTab,
}: ClubLotteriesTabPanelProps) {
  const [selectedLottery, setSelectedLottery] = useState<ClubLottery | null>(null);
  const [ticketCount, setTicketCount] = useState<number>(1);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);

  const activeLotteries = lotteries.filter(
    (l) => l.status === 'open' || l.status === 'closed',
  );
  const drawnLotteries = lotteries.filter((l) => l.status === 'drawn');

  useEffect(() => {
    if (!selectedLottery) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        setSelectedLottery(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedLottery, isSubmitting]);

  const computeMaxBuyable = (lot: ClubLottery): number => {
    const userOwned = userTicketsByLotteryId[lot.id] ?? 0;
    const byBalance = Math.floor(balance / Math.max(1, lot.ticketCoinCost));
    if (lot.maxTicketsPerUser === null) {
      return Math.max(0, Math.min(100, byBalance));
    }
    const remainingCap = Math.max(0, lot.maxTicketsPerUser - userOwned);
    return Math.max(0, Math.min(remainingCap, byBalance));
  };

  const handleOpenModal = (lot: ClubLottery) => {
    setSelectedLottery(lot);
    setTicketCount(1);
    setFeedback(null);
  };

  const handleConfirmEntry = async () => {
    if (!selectedLottery || isSubmitting) return;
    const maxBuyable = computeMaxBuyable(selectedLottery);
    const safeCount = Math.max(1, Math.min(ticketCount, maxBuyable));
    setIsSubmitting(true);
    setFeedback(null);
    try {
      const res = await appContainer.clubService.enterLotteryAsync(currentUser, {
        lotteryId: selectedLottery.id,
        ticketCount: safeCount,
      });
      if (!res.ok || !res.data?.entered) {
        setFeedback({
          variant: 'error',
          message: res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('club.lottery.error.entryFailed'),
        });
        setSelectedLottery(null);
        await onRefreshClubState();
        return;
      }

      const totalSpent = safeCount * selectedLottery.ticketCoinCost;
      setFeedback({
        variant: 'success',
        message: t('club.lottery.entrySuccess', {
          count: toPersianDigits(safeCount),
          title: selectedLottery.title,
          coins: toPersianDigits(totalSpent),
        }),
      });
      setSelectedLottery(null);
      window.dispatchEvent(new CustomEvent(CLUB_STATE_CHANGED_EVENT));
      await onRefreshClubState();
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectedMaxBuyable = selectedLottery
    ? computeMaxBuyable(selectedLottery)
    : 1;
  const clampedCount = Math.max(1, Math.min(ticketCount, Math.max(1, selectedMaxBuyable)));
  const modalTotalCost = selectedLottery
    ? clampedCount * selectedLottery.ticketCoinCost
    : 0;

  return (
    <section className="space-y-6">
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--color-border)]">
          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)]">
              {t('club.lottery.heading')}
            </h2>
            <p className="text-xs sm:text-sm text-[var(--color-muted)]">
              {t('club.lottery.subheading')}
            </p>
          </div>
          <span className="text-xs sm:text-sm font-bold text-[var(--color-primary)] tabular-nums-strict">
            {t('club.store.yourBalanceLabel', {
              coins: toPersianDigits(balance),
            })}
          </span>
        </div>

        {feedback && (
          <Alert
            variant={feedback.variant}
            message={feedback.message}
            onDismiss={() => setFeedback(null)}
          />
        )}

        {activeLotteries.length === 0 && drawnLotteries.length === 0 ? (
          <div className="py-12 text-center space-y-2.5">
            <div className="w-12 h-12 mx-auto rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] text-[var(--color-muted)] flex items-center justify-center">
              <Ticket className="w-6 h-6" aria-hidden="true" />
            </div>
            <p className="text-sm font-semibold text-[var(--color-text)]">
              {t('club.lottery.emptyTitle')}
            </p>
            <p className="text-xs text-[var(--color-muted)] max-w-md mx-auto">
              {t('club.lottery.emptyBody')}
            </p>
          </div>
        ) : (
          <>
            {/* Active & Upcoming Lotteries */}
            {activeLotteries.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
                  {t('club.lottery.activeSectionTitle')}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {activeLotteries.map((lot) => {
                    const userOwned = userTicketsByLotteryId[lot.id] ?? 0;
                    const totalTickets = lotteryTotalTicketsById[lot.id] ?? 0;
                    const participantCount = lotteryParticipantCountsById[lot.id] ?? 0;
                    const isClosed = lot.status === 'closed';
                    const capReached =
                      lot.maxTicketsPerUser !== null &&
                      userOwned >= lot.maxTicketsPerUser;
                    const canAffordOne = balance >= lot.ticketCoinCost;
                    const canEnter = !isClosed && !capReached && canAffordOne;

                    return (
                      <article
                        key={lot.id}
                        className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] overflow-hidden flex flex-col justify-between"
                      >
                        <div>
                          <div className="aspect-[16/9] w-full bg-[var(--color-surface-alt)] border-b border-[var(--color-border)] flex items-center justify-center overflow-hidden">
                            {lot.imageDataUrl ? (
                              <img
                                src={lot.imageDataUrl}
                                alt={lot.title}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Trophy
                                className="w-12 h-12 text-[var(--color-primary)]/45"
                                aria-hidden="true"
                              />
                            )}
                          </div>

                          <div className="p-4 sm:p-5 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Tag
                                  label={
                                    isClosed
                                      ? t('club.lottery.status.closed')
                                      : t('club.lottery.status.open')
                                  }
                                  variant={isClosed ? 'warning' : 'success'}
                                />
                                <Tag
                                  label={t(getLotteryDeliveryBadgeKey(lot.deliveryType))}
                                  variant={getLotteryDeliveryBadgeVariant(lot.deliveryType)}
                                />
                              </div>
                              <span className="text-[11px] font-semibold text-[var(--color-primary)] tabular-nums-strict">
                                {t('club.lottery.winnerCountBadge', {
                                  count: toPersianDigits(lot.winnerCount),
                                })}
                              </span>
                            </div>

                            <div className="space-y-1">
                              <h4 className="text-sm sm:text-base font-bold text-[var(--color-text)] leading-snug">
                                {lot.title}
                              </h4>
                              {lot.description && (
                                <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed line-clamp-3">
                                  {lot.description}
                                </p>
                              )}
                            </div>

                            <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] p-3 space-y-1.5 text-xs">
                              <div className="flex items-start justify-between gap-2">
                                <span className="text-[var(--color-muted)]">
                                  {t('club.lottery.prizeLabel')}
                                </span>
                                <span className="font-bold text-[var(--color-text)] text-end">
                                  {lot.prizeTitle}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2 tabular-nums-strict">
                                <span className="text-[var(--color-muted)] inline-flex items-center gap-1">
                                  <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" />
                                  {t('club.lottery.drawDateLabel')}
                                </span>
                                <span className="font-semibold text-[var(--color-text)]">
                                  {formatJalaliDateTimePersian(lot.drawAt)}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2 tabular-nums-strict">
                                <span className="text-[var(--color-muted)] inline-flex items-center gap-1">
                                  <Users className="w-3.5 h-3.5" aria-hidden="true" />
                                  {t('club.lottery.totalTicketsLabel')}
                                </span>
                                <span className="font-semibold text-[var(--color-text)]">
                                  {toPersianDigits(totalTickets)}{' '}
                                  {t('club.lottery.unit.ticket')} (
                                  {toPersianDigits(participantCount)}{' '}
                                  {t('club.lottery.unit.person')})
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[var(--color-border)] tabular-nums-strict">
                                <span className="text-[var(--color-muted)]">
                                  {t('club.lottery.yourTicketsLabel')}
                                </span>
                                <span className="font-bold text-[var(--color-primary)]">
                                  {toPersianDigits(userOwned)}
                                  {lot.maxTicketsPerUser !== null
                                    ? ` / ${toPersianDigits(lot.maxTicketsPerUser)}`
                                    : ` (${t('club.lottery.unlimitedCap')})`}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="px-4 sm:px-5 pb-4 sm:pb-5 pt-3 border-t border-[var(--color-border)] space-y-2.5">
                          <div className="flex items-center justify-between text-xs tabular-nums-strict">
                            <span className="text-[var(--color-muted)]">
                              {t('club.lottery.ticketCostLabel')}
                            </span>
                            <span className="text-sm font-extrabold text-[var(--color-primary)]">
                              {toPersianDigits(lot.ticketCoinCost)} {t('club.unit.coin')}
                            </span>
                          </div>

                          <Button
                            type="button"
                            variant={canEnter ? 'primary' : 'outline'}
                            size="sm"
                            disabled={!canEnter}
                            className="w-full justify-center"
                            startIcon={<Ticket className="w-4 h-4" />}
                            onClick={() => handleOpenModal(lot)}
                          >
                            {isClosed
                              ? t('club.lottery.closedButton')
                              : capReached
                                ? t('club.lottery.maxReachedButton')
                                : !canAffordOne
                                  ? t('club.store.needMoreCoins', {
                                      missing: toPersianDigits(
                                        lot.ticketCoinCost - balance,
                                      ),
                                    })
                                  : t('club.lottery.buyTicketButton', {
                                      coins: toPersianDigits(lot.ticketCoinCost),
                                    })}
                          </Button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Drawn / Past Lotteries & Winners */}
            {drawnLotteries.length > 0 && (
              <div className="space-y-3 pt-2 border-t border-[var(--color-border)]">
                <h3 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
                  {t('club.lottery.drawnSectionTitle')}
                </h3>
                <div className="space-y-4">
                  {drawnLotteries.map((lot) => {
                    const currentUserWin = lot.winners.find(
                      (w) => w.userId === currentUser.id,
                    );
                    const totalParticipants =
                      lot.totalParticipantsAtDraw ??
                      lotteryParticipantCountsById[lot.id] ??
                      0;
                    const totalTickets =
                      lot.totalTicketsAtDraw ?? lotteryTotalTicketsById[lot.id] ?? 0;

                    return (
                      <article
                        key={lot.id}
                        className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface-alt)]/60 p-4 sm:p-5 space-y-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Trophy
                                className="w-4 h-4 text-[var(--color-primary)] shrink-0"
                                aria-hidden="true"
                              />
                              <h4 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
                                {lot.title}
                              </h4>
                              <Tag
                                label={t('club.lottery.status.drawn')}
                                variant="neutral"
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
                            </p>
                          </div>

                          <div className="text-[11px] text-[var(--color-muted)] space-y-0.5 text-end tabular-nums-strict">
                            <p>
                              {t('club.lottery.drawnAtLabel')}:{' '}
                              {formatJalaliDateTimePersian(lot.drawnAt || lot.drawAt)}
                            </p>
                            <p>
                              {toPersianDigits(totalParticipants)}{' '}
                              {t('club.lottery.unit.person')} •{' '}
                              {toPersianDigits(totalTickets)}{' '}
                              {t('club.lottery.unit.ticket')}
                            </p>
                          </div>
                        </div>

                        {currentUserWin && (
                          <div className="rounded-[var(--radius-control)] border border-[var(--color-success-border)] bg-[var(--color-success-bg)]/40 p-3.5 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[var(--color-success-text)]">
                              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                              <span>
                                {t('club.lottery.youWonBanner', {
                                  rank: toPersianDigits(currentUserWin.rank),
                                  prize: lot.prizeTitle,
                                })}
                              </span>
                            </div>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              startIcon={<PackageCheck className="w-4 h-4" />}
                              onClick={onGoToHistoryTab}
                            >
                              {t('club.store.viewMyOrdersCta')}
                            </Button>
                          </div>
                        )}

                        <div className="space-y-2">
                          <p className="text-xs font-bold text-[var(--color-text)]">
                            {t('club.lottery.winnersListHeading', {
                              count: toPersianDigits(lot.winners.length),
                            })}
                          </p>
                          {lot.winners.length === 0 ? (
                            <p className="text-xs text-[var(--color-muted)]">
                              {t('club.lottery.noWinnersNote')}
                            </p>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                              {lot.winners.map((winner) => {
                                const isMe = winner.userId === currentUser.id;
                                return (
                                  <div
                                    key={`${lot.id}-w-${winner.userId}`}
                                    className={`rounded-[var(--radius-control)] border px-3 py-2.5 flex items-center justify-between gap-2 text-xs ${
                                      isMe
                                        ? 'border-[var(--color-success-border)] bg-[var(--color-success-bg)]/35'
                                        : 'border-[var(--color-border)] bg-[var(--color-surface)]'
                                    }`}
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span className="w-6 h-6 rounded-full bg-[var(--color-surface-alt)] border border-[var(--color-border)] text-[var(--color-primary)] font-extrabold flex items-center justify-center shrink-0 tabular-nums-strict">
                                        {toPersianDigits(winner.rank)}
                                      </span>
                                      <span className="font-bold text-[var(--color-text)] truncate">
                                        {winner.userDisplayName}
                                      </span>
                                    </div>
                                    <span className="text-[11px] text-[var(--color-muted)] shrink-0 tabular-nums-strict">
                                      {toPersianDigits(winner.ticketsHeld)}{' '}
                                      {t('club.lottery.unit.ticket')}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Lottery Ticket Purchase Confirmation Modal */}
      {selectedLottery && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => !isSubmitting && setSelectedLottery(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="club-lottery-modal-title"
            className="w-full max-w-md rounded-[var(--radius-card)] bg-[var(--color-surface)] border border-[var(--color-border)] shadow-xl p-5 sm:p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <h2
                id="club-lottery-modal-title"
                className="text-base sm:text-lg font-bold text-[var(--color-text)]"
              >
                {t('club.lottery.modal.title')}
              </h2>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setSelectedLottery(null)}
                className="p-1 rounded-[var(--radius-control)] text-[var(--color-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-alt)]"
                aria-label={t('common.cancel')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] p-3.5 space-y-2 text-xs sm:text-sm">
              <p className="font-bold text-[var(--color-text)]">
                {selectedLottery.title}
              </p>
              <p className="text-xs text-[var(--color-muted)]">
                {t('club.lottery.prizeLabel')}: {selectedLottery.prizeTitle}
              </p>
            </div>

            {/* Ticket Count Stepper */}
            <div className="space-y-1.5">
              <label
                htmlFor="club-lottery-ticket-count"
                className="block text-xs font-semibold text-[var(--color-text)]"
              >
                {t('club.lottery.modal.ticketCountLabel')}
              </label>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isSubmitting || clampedCount <= 1}
                  onClick={() => setTicketCount((prev) => Math.max(1, prev - 1))}
                  aria-label="-"
                >
                  <Minus className="w-4 h-4" />
                </Button>
                <input
                  id="club-lottery-ticket-count"
                  type="number"
                  min={1}
                  max={Math.max(1, selectedMaxBuyable)}
                  value={clampedCount}
                  onChange={(e) => {
                    const v = Math.floor(Number(e.target.value));
                    if (Number.isFinite(v)) {
                      setTicketCount(
                        Math.max(1, Math.min(v, Math.max(1, selectedMaxBuyable))),
                      );
                    }
                  }}
                  className="w-24 text-center px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-sm font-bold tabular-nums-strict"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isSubmitting || clampedCount >= selectedMaxBuyable}
                  onClick={() =>
                    setTicketCount((prev) =>
                      Math.min(selectedMaxBuyable, prev + 1),
                    )
                  }
                  aria-label="+"
                >
                  <Plus className="w-4 h-4" />
                </Button>
                <span className="text-[11px] text-[var(--color-muted)] tabular-nums-strict">
                  {t('club.lottery.modal.maxAllowedHint', {
                    max: toPersianDigits(selectedMaxBuyable),
                  })}
                </span>
              </div>
            </div>

            <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] p-3.5 space-y-1.5 text-xs tabular-nums-strict">
              <div className="flex items-center justify-between text-[var(--color-muted)]">
                <span>{t('club.lottery.modal.totalCost')}</span>
                <span className="font-extrabold text-[var(--color-primary)]">
                  {toPersianDigits(modalTotalCost)} {t('club.unit.coin')}
                </span>
              </div>
              <div className="flex items-center justify-between text-[var(--color-muted)]">
                <span>{t('club.store.modal.balanceBefore')}</span>
                <span className="font-semibold text-[var(--color-text)]">
                  {toPersianDigits(balance)} {t('club.unit.coin')}
                </span>
              </div>
              <div className="flex items-center justify-between text-[var(--color-muted)] pt-1.5 border-t border-[var(--color-border)]">
                <span>{t('club.store.modal.balanceAfter')}</span>
                <span className="font-bold text-[var(--color-text)]">
                  {toPersianDigits(Math.max(0, balance - modalTotalCost))}{' '}
                  {t('club.unit.coin')}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[var(--color-border)]">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isSubmitting}
                onClick={() => setSelectedLottery(null)}
              >
                {t('common.cancel')}
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={isSubmitting || selectedMaxBuyable < 1}
                onClick={() => void handleConfirmEntry()}
              >
                {t('club.lottery.modal.confirmButton')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
