import { CheckCircle2, Save, Search, XCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { AppUser } from '../../../../core/domain/auth';
import type {
  ClubOrder,
  ClubOrderSource,
  ClubOrderStatus,
  ClubStoreDeliveryType,
} from '../../../../core/services/clubBackendAdapter';
import { CLUB_STATE_CHANGED_EVENT } from '../../../components/club/ClubRewardToast';
import { Alert, Button, Tag } from '../../../components/ui';
import type { ResourceKey } from '../../../resources/fa';
import {
  formatJalaliDateTimePersian,
  toPersianDigits,
} from '../../../resources/formatters';
import { t } from '../../../resources/i18n';
import { appContainer } from '../../../services/appContainer';

export interface AdminClubOrdersTabProps {
  currentUser: AppUser | null;
  orders: ClubOrder[];
  onReload: () => Promise<void>;
}

function getOrderStatusVariant(
  status: ClubOrderStatus,
): 'warning' | 'success' | 'neutral' {
  if (status === 'delivered') return 'success';
  if (status === 'pending_delivery') return 'warning';
  return 'neutral';
}

function getOrderDeliveryBadgeKey(deliveryType: ClubStoreDeliveryType): ResourceKey {
  if (deliveryType === 'instant_code') return 'club.store.deliveryBadge.instantCode';
  if (deliveryType === 'instant_file') return 'club.store.deliveryBadge.instantFile';
  return 'club.store.deliveryBadge.manualDelivery';
}

function getOrderDeliveryBadgeVariant(
  deliveryType: ClubStoreDeliveryType,
): 'success' | 'accent' | 'neutral' {
  if (deliveryType === 'instant_code') return 'success';
  if (deliveryType === 'instant_file') return 'accent';
  return 'neutral';
}

export function AdminClubOrdersTab({
  currentUser,
  orders,
  onReload,
}: AdminClubOrdersTabProps) {
  const [sourceFilter, setSourceFilter] = useState<ClubOrderSource | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<ClubOrderStatus | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [noteDrafts, setNoteDrafts] = useState<Record<number, string>>({});
  const [cancellingOrderId, setCancellingOrderId] = useState<number | null>(null);
  const [refundCoinsCheck, setRefundCoinsCheck] = useState<boolean>(true);
  const [restoreStockCheck, setRestoreStockCheck] = useState<boolean>(true);
  const [busyOrderId, setBusyOrderId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((ord) => {
      if (sourceFilter !== 'all' && ord.source !== sourceFilter) return false;
      if (statusFilter !== 'all' && ord.status !== statusFilter) return false;
      if (q) {
        const hay = [
          ord.userDisplayName,
          String(ord.userId),
          ord.itemTitle,
          ord.deliveredCode ?? '',
          ord.deliveredFileName ?? '',
          ord.userNote ?? '',
          ord.adminNote ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, sourceFilter, statusFilter, searchQuery]);

  const getNoteValue = (order: ClubOrder) =>
    noteDrafts[order.id] !== undefined ? noteDrafts[order.id] : (order.adminNote ?? '');

  const handleUpdateOrder = async (
    order: ClubOrder,
    nextStatus: ClubOrderStatus,
    options?: { refundCoinsOnCancel?: boolean; restoreStockOnCancel?: boolean },
  ) => {
    setBusyOrderId(order.id);
    setFeedback(null);
    try {
      const res = await appContainer.clubService.updateOrderStatusAsync(currentUser, {
        orderId: order.id,
        status: nextStatus,
        adminNote: getNoteValue(order),
        refundCoinsOnCancel: options?.refundCoinsOnCancel,
        restoreStockOnCancel: options?.restoreStockOnCancel,
      });
      if (!res.ok || !res.data) {
        setFeedback({
          variant: 'error',
          message: t('admin.club.orders.updateError'),
        });
        return;
      }

      setCancellingOrderId(null);
      window.dispatchEvent(new CustomEvent(CLUB_STATE_CHANGED_EVENT));
      setFeedback({
        variant: 'success',
        message:
          res.data.refundedCoins > 0
            ? t('admin.club.orders.cancelledWithRefund', {
                coins: toPersianDigits(res.data.refundedCoins),
              })
            : t('admin.club.orders.updatedSuccess'),
      });
      await onReload();
    } finally {
      setBusyOrderId(null);
    }
  };

  return (
    <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-5">
      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--color-border)]">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search
            className="w-4 h-4 text-[var(--color-muted)] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('admin.club.orders.searchPlaceholder')}
            className="w-full min-h-[40px] ps-9 pe-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] placeholder:text-[var(--color-muted)] border border-[var(--color-border-strong)] text-xs sm:text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={t('admin.club.orders.filterSourceLabel')}
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as ClubOrderSource | 'all')}
            className="min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-xs sm:text-sm"
          >
            <option value="all">{t('admin.club.orders.sourceAll')}</option>
            <option value="store">{t('club.order.source.store')}</option>
            <option value="wheel">{t('club.order.source.wheel')}</option>
            <option value="lottery">{t('club.order.source.lottery')}</option>
          </select>

          <select
            aria-label={t('admin.club.orders.filterStatusLabel')}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as ClubOrderStatus | 'all')}
            className="min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-xs sm:text-sm"
          >
            <option value="all">{t('admin.club.orders.statusAll')}</option>
            <option value="pending_delivery">
              {t('club.order.status.pending_delivery')}
            </option>
            <option value="delivered">{t('club.order.status.delivered')}</option>
            <option value="cancelled">{t('club.order.status.cancelled')}</option>
          </select>
        </div>
      </div>

      {feedback && (
        <Alert
          variant={feedback.variant}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      )}

      {filteredOrders.length === 0 ? (
        <p className="py-8 text-center text-sm text-[var(--color-muted)]">
          {t('admin.club.orders.empty')}
        </p>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((order) => {
            const isBusy = busyOrderId === order.id;
            const isCancelling = cancellingOrderId === order.id;

            return (
              <article
                key={order.id}
                className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)]/50 p-4 sm:p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
                        {order.itemTitle}
                      </h3>
                      <Tag
                        label={t(`club.order.status.${order.status}` as ResourceKey)}
                        variant={getOrderStatusVariant(order.status)}
                      />
                      <Tag
                        label={t(getOrderDeliveryBadgeKey(order.deliveryType))}
                        variant={getOrderDeliveryBadgeVariant(order.deliveryType)}
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--color-muted)] tabular-nums-strict">
                      <span className="font-semibold text-[var(--color-text)]">
                        {order.userDisplayName} (#{toPersianDigits(order.userId)})
                      </span>
                      <span>•</span>
                      <span>
                        {order.source === 'store'
                          ? t('club.order.source.store')
                          : order.source === 'lottery'
                            ? t('club.order.source.lottery')
                            : t('club.order.source.wheel')}
                      </span>
                      <span>•</span>
                      <span>
                        {order.coinCost > 0
                          ? `${toPersianDigits(order.coinCost)} ${t('club.unit.coin')}`
                          : order.source === 'lottery'
                            ? t('club.order.freeLotteryPrize')
                            : t('club.order.freeWheelPrize')}
                      </span>
                      <span>•</span>
                      <span>{formatJalaliDateTimePersian(order.createdAt)}</span>
                    </div>
                  </div>
                  <span className="text-xs font-mono text-[var(--color-muted)] tabular-nums-strict">
                    #{toPersianDigits(order.id)}
                  </span>
                </div>

                {order.deliveryType === 'instant_code' && order.deliveredCode && (
                  <p className="text-xs text-[var(--color-text)] bg-[var(--color-surface)] border border-[var(--color-success-border)] rounded-[var(--radius-control)] px-3 py-2 flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[var(--color-success-text)]">
                      {t('club.order.deliveredCodeLabel')}:
                    </span>
                    <code dir="ltr" className="font-mono font-bold select-all">
                      {order.deliveredCode}
                    </code>
                  </p>
                )}

                {order.deliveryType === 'instant_file' &&
                  (order.deliveredFileName || order.deliveredExternalUrl) && (
                    <p className="text-xs text-[var(--color-text)] bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-control)] px-3 py-2 flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[var(--color-primary)]">
                        {t('club.order.deliveredFileLabel')}:
                      </span>
                      <span dir="ltr" className="font-mono break-all">
                        {order.deliveredFileName || order.deliveredExternalUrl}
                      </span>
                    </p>
                  )}

                {order.userNote && (
                  <p className="text-xs text-[var(--color-text)] bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-control)] px-3 py-2">
                    <span className="font-semibold text-[var(--color-muted)]">
                      {t('club.order.userNoteLabel')}:{' '}
                    </span>
                    {order.userNote}
                  </p>
                )}

                {(order.refunded || order.stockRestored) && (
                  <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-[var(--color-success-text)]">
                    {order.refunded && <span>{t('club.order.refundedBadge')}</span>}
                    {order.stockRestored && (
                      <span>{t('admin.club.orders.stockRestoredBadge')}</span>
                    )}
                  </div>
                )}

                {/* Admin Delivery Note Input */}
                <div className="space-y-1.5">
                  <label
                    htmlFor={`admin-order-note-${order.id}`}
                    className="block text-xs font-medium text-[var(--color-text)]"
                  >
                    {t('admin.club.orders.adminNoteLabel')}
                  </label>
                  <input
                    id={`admin-order-note-${order.id}`}
                    type="text"
                    maxLength={500}
                    value={getNoteValue(order)}
                    onChange={(e) =>
                      setNoteDrafts((prev) => ({
                        ...prev,
                        [order.id]: e.target.value,
                      }))
                    }
                    placeholder={t('admin.club.orders.adminNotePlaceholder')}
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] placeholder:text-[var(--color-muted)] border border-[var(--color-border-strong)] text-xs sm:text-sm"
                  />
                </div>

                {/* Inline Cancel Options */}
                {isCancelling ? (
                  <div className="rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-3.5 space-y-3">
                    <p className="text-xs font-semibold text-[var(--color-text)]">
                      {t('admin.club.orders.cancelConfirmTitle')}
                    </p>
                    {order.source === 'store' && (
                      <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--color-text)]">
                        {!order.refunded && order.coinCost > 0 && (
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={refundCoinsCheck}
                              onChange={(e) => setRefundCoinsCheck(e.target.checked)}
                            />
                            <span>
                              {t('admin.club.orders.refundCoinsCheckbox', {
                                coins: toPersianDigits(order.coinCost),
                              })}
                            </span>
                          </label>
                        )}
                        {!order.stockRestored && order.itemId && (
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={restoreStockCheck}
                              onChange={(e) => setRestoreStockCheck(e.target.checked)}
                            />
                            <span>{t('admin.club.orders.restoreStockCheckbox')}</span>
                          </label>
                        )}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        disabled={isBusy}
                        onClick={() =>
                          void handleUpdateOrder(order, 'cancelled', {
                            refundCoinsOnCancel:
                              order.source === 'store' && refundCoinsCheck,
                            restoreStockOnCancel:
                              order.source === 'store' && restoreStockCheck,
                          })
                        }
                      >
                        {t('admin.club.orders.confirmCancelButton')}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => setCancellingOrderId(null)}
                      >
                        {t('common.cancel')}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {order.status !== 'delivered' && (
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={isBusy}
                        startIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
                        onClick={() => void handleUpdateOrder(order, 'delivered')}
                      >
                        {t('admin.club.orders.markDeliveredButton')}
                      </Button>
                    )}

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isBusy}
                      startIcon={<Save className="w-3.5 h-3.5" />}
                      onClick={() => void handleUpdateOrder(order, order.status)}
                    >
                      {t('admin.club.orders.saveNoteButton')}
                    </Button>

                    {order.status !== 'cancelled' && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isBusy}
                        startIcon={<XCircle className="w-3.5 h-3.5" />}
                        onClick={() => {
                          setRefundCoinsCheck(true);
                          setRestoreStockCheck(true);
                          setCancellingOrderId(order.id);
                        }}
                      >
                        {t('admin.club.orders.cancelOrderButton')}
                      </Button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
