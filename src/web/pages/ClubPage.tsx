import {
  ArrowRight,
  BookOpen,
  CalendarCheck,
  CalendarClock,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Disc3,
  Download,
  ExternalLink,
  Gamepad2,
  Gift,
  HeartHandshake,
  History,
  MapPin,
  PackageCheck,
  Send,
  ShoppingBag,
  Sparkles,
  Ticket,
  Truck,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getEffectiveStoreItemStock,
  type ClubActivityType,
  type ClubOrder,
  type ClubOrderStatus,
  type ClubStoreDeliveryType,
  type ClubStoreItem,
  type ClubWheelSpinOutcome,
  type ShippingAddressInput,
} from '../../core/services/clubBackendAdapter';
import type { ClubUserDashboardData } from '../../core/services/clubService';
import { useAuth } from '../auth/AuthContext';
import {
  CLUB_STATE_CHANGED_EVENT,
  ClubCoinIcon,
  emitClubCoinEarnedToast,
} from '../components/club/ClubRewardToast';
import {
  ClubShippingAddressFormFields,
  createEmptyShippingDraft,
} from '../components/club/ClubShippingAddressFormFields';
import {
  CLUB_WHEEL_REDUCED_SPIN_DURATION_MS,
  CLUB_WHEEL_SPIN_DURATION_MS,
  ClubWheelSvg,
  computeWheelTargetRotation,
  prefersReducedMotion,
} from '../components/club/ClubWheelSvg';
import { ClubLotteriesTabPanel } from '../components/club/ClubLotteriesTabPanel';
import { ParticipationLoginGate } from '../components/participation/ParticipationLoginGate';
import { Alert, Button, Tag } from '../components/ui';
import { usePageMeta } from '../hooks/usePageMeta';
import { MainLayout } from '../layouts/MainLayout';
import type { ResourceKey } from '../resources/fa';
import {
  formatJalaliDateTimePersian,
  toPersianDigits,
} from '../resources/formatters';
import { t } from '../resources/i18n';
import { navigateToHash } from '../router/HashRouter';
import { appContainer } from '../services/appContainer';

export interface ClubPageProps {
  currentRoute: string;
}

type ClubTabId = 'streak' | 'store' | 'wheel' | 'lotteries' | 'ways' | 'history';

function parseInitialTab(route: string): ClubTabId {
  const qIdx = route.indexOf('?');
  if (qIdx < 0) return 'streak';
  const raw = new URLSearchParams(route.slice(qIdx + 1)).get('tab');
  if (
    raw === 'store' ||
    raw === 'wheel' ||
    raw === 'lotteries' ||
    raw === 'ways' ||
    raw === 'history' ||
    raw === 'streak'
  ) {
    return raw;
  }
  return 'streak';
}

function getActivityLabelKey(type: ClubActivityType): ResourceKey {
  return `club.activity.${type}` as ResourceKey;
}

function getOrderStatusVariant(
  status: ClubOrderStatus,
): 'warning' | 'success' | 'neutral' {
  if (status === 'delivered') return 'success';
  if (status === 'awaiting_address' || status === 'pending_delivery') return 'warning';
  return 'neutral';
}

function getOrderStatusLabelKey(status: ClubOrderStatus): ResourceKey {
  return `club.order.status.${status}` as ResourceKey;
}

function getDeliveryTypeBadgeKey(deliveryType: ClubStoreDeliveryType): ResourceKey {
  if (deliveryType === 'instant_code') return 'club.store.deliveryBadge.instantCode';
  if (deliveryType === 'instant_file') return 'club.store.deliveryBadge.instantFile';
  return 'club.store.deliveryBadge.manualDelivery';
}

function getDeliveryTypeBadgeVariant(
  deliveryType: ClubStoreDeliveryType,
): 'success' | 'accent' | 'neutral' {
  if (deliveryType === 'instant_code') return 'success';
  if (deliveryType === 'instant_file') return 'accent';
  return 'neutral';
}

export function ClubPage({ currentRoute }: ClubPageProps) {
  const { currentUser, siteTitle, isAuthReady } = useAuth();
  const [activeTab, setActiveTab] = useState<ClubTabId>(() =>
    parseInitialTab(currentRoute),
  );
  const [clubEnabled, setClubEnabled] = useState<boolean | null>(null);
  const [dashboard, setDashboard] = useState<ClubUserDashboardData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isClaimingStreak, setIsClaimingStreak] = useState<boolean>(false);
  const [claimFeedback, setClaimFeedback] = useState<{
    variant: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  // Store purchase modal state
  const [selectedStoreItem, setSelectedStoreItem] = useState<ClubStoreItem | null>(null);
  const [completedInstantOrder, setCompletedInstantOrder] = useState<ClubOrder | null>(null);
  const [purchaseShippingDraft, setPurchaseShippingDraft] = useState<ShippingAddressInput>(
    () => createEmptyShippingDraft(),
  );
  const [purchaseModalError, setPurchaseModalError] = useState<string | null>(null);
  const [isPurchasing, setIsPurchasing] = useState<boolean>(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [downloadingOrderId, setDownloadingOrderId] = useState<number | null>(null);
  const [downloadErrorMessage, setDownloadErrorMessage] = useState<string | null>(null);
  const [storeFeedback, setStoreFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
    showHistoryShortcut?: boolean;
  } | null>(null);

  // Order shipping modal state (for wheel/lottery awaiting_address & editing pending_delivery)
  const [shippingModalOrder, setShippingModalOrder] = useState<ClubOrder | null>(null);
  const [orderShippingDraft, setOrderShippingDraft] = useState<ShippingAddressInput>(() =>
    createEmptyShippingDraft(),
  );
  const [isSavingOrderShipping, setIsSavingOrderShipping] = useState<boolean>(false);
  const [orderShippingError, setOrderShippingError] = useState<string | null>(null);
  const [orderShippingSuccess, setOrderShippingSuccess] = useState<string | null>(null);

  // Wheel of fortune state
  const [wheelRotationDeg, setWheelRotationDeg] = useState<number>(0);
  const [isWheelSpinning, setIsWheelSpinning] = useState<boolean>(false);
  const [confirmPaidSpin, setConfirmPaidSpin] = useState<boolean>(false);
  const [wheelError, setWheelError] = useState<string | null>(null);
  const [wheelResult, setWheelResult] = useState<ClubWheelSpinOutcome | null>(null);
  const wheelRotationRef = useRef<number>(0);
  const isWheelSpinningRef = useRef<boolean>(false);
  const spinStartedAtRef = useRef<number>(0);
  const spinRaf1Ref = useRef<number | null>(null);
  const spinRaf2Ref = useRef<number | null>(null);
  const pendingSpinOutcomeRef = useRef<ClubWheelSpinOutcome | null>(null);
  const spinSafetyTimerRef = useRef<number | null>(null);

  usePageMeta({
    currentRoute,
    siteTitle,
    pageTitle: t('club.page.title'),
    description: t('club.page.subtitle'),
  });

  useEffect(() => {
    setActiveTab(parseInitialTab(currentRoute));
  }, [currentRoute]);

  const loadClubState = useCallback(
    async (silent = false) => {
      if (!isAuthReady) {
        return;
      }
      if (!silent) {
        setIsLoading(true);
      }
      try {
        await appContainer.ensureInitializedAtStartup();
        const enabled = await appContainer.clubService.isClubModuleEnabledAsync();
        setClubEnabled(enabled);
        if (!enabled || !currentUser || !currentUser.isActive) {
          setDashboard(null);
          return;
        }
        const res = await appContainer.clubService.getUserDashboardAsync(currentUser);
        if (res.ok && res.data) {
          setDashboard(res.data);
        } else if (!silent) {
          setDashboard(null);
        }
      } finally {
        if (!silent) {
          setIsLoading(false);
        }
      }
    },
    [currentUser, isAuthReady],
  );

  useEffect(() => {
    void loadClubState(false);
  }, [loadClubState]);

  useEffect(() => {
    const handleRefresh = () => {
      if (!isWheelSpinningRef.current) {
        void loadClubState(true);
      }
    };
    window.addEventListener('meraj:extensions-changed', handleRefresh);
    window.addEventListener(CLUB_STATE_CHANGED_EVENT, handleRefresh);
    return () => {
      window.removeEventListener('meraj:extensions-changed', handleRefresh);
      window.removeEventListener(CLUB_STATE_CHANGED_EVENT, handleRefresh);
    };
  }, [loadClubState]);

  // Cleanup animation frames & timers on unmount
  useEffect(() => {
    return () => {
      if (spinSafetyTimerRef.current !== null) {
        window.clearTimeout(spinSafetyTimerRef.current);
      }
      if (spinRaf1Ref.current !== null) {
        window.cancelAnimationFrame(spinRaf1Ref.current);
      }
      if (spinRaf2Ref.current !== null) {
        window.cancelAnimationFrame(spinRaf2Ref.current);
      }
    };
  }, []);

  // Escape key closes open modals
  useEffect(() => {
    if (!selectedStoreItem && !completedInstantOrder && !shippingModalOrder) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isPurchasing && !isSavingOrderShipping) {
        setSelectedStoreItem(null);
        setCompletedInstantOrder(null);
        setShippingModalOrder(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    selectedStoreItem,
    completedInstantOrder,
    shippingModalOrder,
    isPurchasing,
    isSavingOrderShipping,
  ]);

  const handleSelectTab = (tab: ClubTabId) => {
    setActiveTab(tab);
    setConfirmPaidSpin(false);
    navigateToHash(tab === 'streak' ? '/club' : `/club?tab=${tab}`, {
      replace: true,
    });
  };

  // Keep active tab valid when admin toggles store/wheel/lotteries off
  const effectiveTab: ClubTabId = (() => {
    if (!dashboard) return activeTab;
    if (activeTab === 'store' && !dashboard.storeEnabled) return 'streak';
    if (activeTab === 'wheel' && !dashboard.wheelConfig.enabled) return 'streak';
    if (activeTab === 'lotteries' && !dashboard.lotteriesEnabled) return 'streak';
    return activeTab;
  })();

  const handleClaimDailyStreak = async () => {
    if (!currentUser || !currentUser.isActive || isClaimingStreak) {
      return;
    }
    setIsClaimingStreak(true);
    setClaimFeedback(null);
    try {
      const res = await appContainer.clubService.claimDailyLoginRewardAsync(
        currentUser,
      );
      if (!res.ok || !res.data) {
        setClaimFeedback({
          variant: 'error',
          message: res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('club.streak.alreadyClaimedToday'),
        });
        return;
      }

      setClaimFeedback({
        variant: 'success',
        message: t('club.streak.claimSuccess', {
          coins: toPersianDigits(res.data.coinsGranted),
          day: toPersianDigits(res.data.dayIndex),
        }),
      });
      emitClubCoinEarnedToast({
        coins: res.data.coinsGranted,
        balance: res.data.balance,
        activityType: 'daily_login',
      });
      await loadClubState(true);
    } finally {
      setIsClaimingStreak(false);
    }
  };

  const handleCopyCode = async (code: string, keyId: string) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
      } else {
        const el = document.createElement('textarea');
        el.value = code;
        el.setAttribute('readonly', '');
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      setCopiedKey(keyId);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === keyId ? null : prev));
      }, 2200);
    } catch {
      // Ignore clipboard failure silently
    }
  };

  const handleDownloadOrderDigitalFile = async (order: ClubOrder) => {
    if (!currentUser || downloadingOrderId !== null) {
      return;
    }
    setDownloadingOrderId(order.id);
    setDownloadErrorMessage(null);
    try {
      const res = await appContainer.clubService.downloadOrderDigitalFileAsync(
        currentUser,
        order.id,
      );
      if (!res.ok || !res.data) {
        setDownloadErrorMessage(
          res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('club.store.error.digitalFileMissing'),
        );
        return;
      }
      const copyBytes = new Uint8Array(res.data.bytes.byteLength);
      copyBytes.set(res.data.bytes);
      const blob = new Blob([copyBytes], { type: res.data.mimeType });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = res.data.fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    } finally {
      setDownloadingOrderId(null);
    }
  };

  const buildDefaultShippingDraft = (existing?: ClubOrder['shippingInfo']): ShippingAddressInput =>
    createEmptyShippingDraft({
      recipientName: existing?.recipientName || currentUser?.displayName || '',
      mobilePhone:
        existing?.mobilePhone ||
        currentUser?.mobile ||
        currentUser?.normalizedPhoneNumber ||
        currentUser?.phoneNumber ||
        '',
      provinceCity: existing?.provinceCity || '',
      fullAddress: existing?.fullAddress || '',
      postalCode: existing?.postalCode || '',
      userNote: existing?.userNote || '',
    });

  const handleOpenPurchaseModal = (item: ClubStoreItem) => {
    setSelectedStoreItem(item);
    setCompletedInstantOrder(null);
    setPurchaseShippingDraft(buildDefaultShippingDraft());
    setPurchaseModalError(null);
    setDownloadErrorMessage(null);
    setStoreFeedback(null);
  };

  const handleClosePurchaseModal = () => {
    if (isPurchasing) return;
    setSelectedStoreItem(null);
    setCompletedInstantOrder(null);
    setPurchaseModalError(null);
    setDownloadErrorMessage(null);
  };

  const handleOpenOrderShippingModal = (order: ClubOrder) => {
    setShippingModalOrder(order);
    setOrderShippingDraft(buildDefaultShippingDraft(order.shippingInfo));
    setOrderShippingError(null);
    setOrderShippingSuccess(null);
  };

  const handleCloseOrderShippingModal = () => {
    if (isSavingOrderShipping) return;
    setShippingModalOrder(null);
    setOrderShippingError(null);
  };

  const handleSubmitOrderShipping = async () => {
    if (!currentUser || !shippingModalOrder || isSavingOrderShipping) {
      return;
    }
    setIsSavingOrderShipping(true);
    setOrderShippingError(null);
    try {
      const res = await appContainer.clubService.submitOrderShippingInfoAsync(
        currentUser,
        {
          orderId: shippingModalOrder.id,
          shippingInfo: orderShippingDraft,
        },
      );
      if (!res.ok || !res.data) {
        setOrderShippingError(
          res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('club.shipping.error.invalidShipping'),
        );
        return;
      }
      const savedOrder = res.data;
      setShippingModalOrder(null);
      setOrderShippingSuccess(
        t('club.shipping.savedSuccess', { title: savedOrder.itemTitle }),
      );
      setWheelResult((prev) =>
        prev && prev.order?.id === savedOrder.id
          ? { ...prev, order: savedOrder }
          : prev,
      );
      window.dispatchEvent(new CustomEvent(CLUB_STATE_CHANGED_EVENT));
      await loadClubState(true);
    } finally {
      setIsSavingOrderShipping(false);
    }
  };

  const handleConfirmPurchase = async () => {
    if (!currentUser || !selectedStoreItem || isPurchasing) {
      return;
    }
    setIsPurchasing(true);
    setStoreFeedback(null);
    setPurchaseModalError(null);
    setDownloadErrorMessage(null);
    try {
      const isManual = selectedStoreItem.deliveryType === 'manual_delivery';
      const res = await appContainer.clubService.purchaseStoreItemAsync(currentUser, {
        itemId: selectedStoreItem.id,
        userNote: isManual ? purchaseShippingDraft.userNote?.trim() || undefined : undefined,
        ...(isManual ? { shippingInfo: purchaseShippingDraft } : {}),
      });
      if (!res.ok || !res.data || !res.data.purchased) {
        const errMsg = res.messageKey
          ? t(res.messageKey as ResourceKey)
          : t('club.store.error.unavailable');
        if (res.data?.reasonCode === 'INVALID_SHIPPING_INFO') {
          setPurchaseModalError(errMsg);
          return;
        }
        setStoreFeedback({
          variant: 'error',
          message: errMsg,
        });
        setSelectedStoreItem(null);
        setCompletedInstantOrder(null);
        await loadClubState(true);
        return;
      }

      const createdOrder = res.data.order;
      setPurchaseShippingDraft(buildDefaultShippingDraft());
      if (
        createdOrder &&
        (createdOrder.deliveryType === 'instant_code' ||
          createdOrder.deliveryType === 'instant_file')
      ) {
        // Keep modal open and immediately reveal the delivered code or digital file
        setCompletedInstantOrder(createdOrder);
        setStoreFeedback({
          variant: 'success',
          message: t('club.store.instantPurchaseSuccess', {
            title: selectedStoreItem.title,
          }),
          showHistoryShortcut: true,
        });
      } else {
        setSelectedStoreItem(null);
        setCompletedInstantOrder(null);
        setStoreFeedback({
          variant: 'success',
          message: t('club.store.purchaseSuccess', {
            title: selectedStoreItem.title,
            coins: toPersianDigits(selectedStoreItem.coinPrice),
          }),
          showHistoryShortcut: true,
        });
      }
      window.dispatchEvent(new CustomEvent(CLUB_STATE_CHANGED_EVENT));
      await loadClubState(true);
    } finally {
      setIsPurchasing(false);
    }
  };

  const finalizeWheelSpinReveal = useCallback(async () => {
    if (spinSafetyTimerRef.current !== null) {
      window.clearTimeout(spinSafetyTimerRef.current);
      spinSafetyTimerRef.current = null;
    }
    const outcome = pendingSpinOutcomeRef.current;
    if (!outcome) {
      isWheelSpinningRef.current = false;
      setIsWheelSpinning(false);
      return;
    }
    pendingSpinOutcomeRef.current = null;
    isWheelSpinningRef.current = false;
    setIsWheelSpinning(false);
    setWheelResult(outcome);

    if (outcome.segment?.rewardType === 'coins' && outcome.coinsWon > 0) {
      emitClubCoinEarnedToast({
        coins: outcome.coinsWon,
        balance: outcome.newBalance,
        activityType: 'wheel_coin_reward',
      });
    } else {
      window.dispatchEvent(new CustomEvent(CLUB_STATE_CHANGED_EVENT));
    }
    await loadClubState(true);
  }, [loadClubState]);

  const executeWheelSpin = async () => {
    if (!currentUser || !dashboard || isWheelSpinningRef.current) {
      return;
    }
    const activeSegments = dashboard.wheelConfig.segments.filter(
      (s) => s.isActive && s.weight > 0,
    );
    if (activeSegments.length < 2) {
      setWheelError(t('club.wheel.error.insufficientSegments'));
      return;
    }

    setWheelError(null);
    setWheelResult(null);
    setConfirmPaidSpin(false);

    const res = await appContainer.clubService.spinWheelAsync(currentUser);
    if (!res.ok || !res.data || !res.data.spun) {
      setWheelError(
        res.messageKey
          ? t(res.messageKey as ResourceKey)
          : t('club.wheel.error.dailyLimitReached'),
      );
      await loadClubState(true);
      return;
    }

    const outcome = res.data;
    const reduced = prefersReducedMotion();
    const jitter = reduced ? 0 : (Math.random() - 0.5) * 2;
    const nextRot = computeWheelTargetRotation(
      wheelRotationRef.current,
      outcome.segmentIndex,
      activeSegments.length,
      reduced ? 1 : 5,
      jitter,
    );

    pendingSpinOutcomeRef.current = outcome;
    isWheelSpinningRef.current = true;
    spinStartedAtRef.current = Date.now();
    // Step 1: apply CSS transition on the rotator first
    setIsWheelSpinning(true);

    // Step 2: update transform angle in double-rAF so browser always paints transition before transform
    if (spinRaf1Ref.current !== null) {
      window.cancelAnimationFrame(spinRaf1Ref.current);
    }
    if (spinRaf2Ref.current !== null) {
      window.cancelAnimationFrame(spinRaf2Ref.current);
    }
    spinRaf1Ref.current = window.requestAnimationFrame(() => {
      spinRaf2Ref.current = window.requestAnimationFrame(() => {
        wheelRotationRef.current = nextRot;
        setWheelRotationDeg(nextRot);
      });
    });

    // Step 3: reveal outcome strictly after full spin duration
    const revealDelayMs = reduced
      ? CLUB_WHEEL_REDUCED_SPIN_DURATION_MS + 60
      : CLUB_WHEEL_SPIN_DURATION_MS + 120;
    spinSafetyTimerRef.current = window.setTimeout(() => {
      void finalizeWheelSpinReveal();
    }, revealDelayMs);
  };

  const handleWheelSpinButtonClick = () => {
    if (!dashboard || isWheelSpinning) return;
    if (!dashboard.wheelStatus.canSpin) return;
    if (dashboard.wheelStatus.nextSpinMode === 'paid') {
      setConfirmPaidSpin(true);
      setWheelError(null);
      return;
    }
    void executeWheelSpin();
  };

  if (!isAuthReady || isLoading || clubEnabled === null) {
    return (
      <MainLayout currentRoute={currentRoute}>
        <div className="max-w-5xl mx-auto px-3 sm:px-6 lg:px-8 py-8 space-y-4">
          <div className="h-32 rounded-[var(--radius-card)] bg-[var(--color-surface)] border border-[var(--color-border)] animate-pulse" />
          <div className="h-56 rounded-[var(--radius-card)] bg-[var(--color-surface)] border border-[var(--color-border)] animate-pulse" />
        </div>
      </MainLayout>
    );
  }

  if (!clubEnabled) {
    return (
      <MainLayout currentRoute={currentRoute}>
        <div className="max-w-3xl mx-auto px-3 sm:px-6 lg:px-8 py-12">
          <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-6 sm:p-8 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] text-[var(--color-primary)] flex items-center justify-center">
              <ClubCoinIcon className="w-6 h-6" />
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-[var(--color-text)]">
              {t('club.disabled.title')}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed max-w-md mx-auto">
              {t('club.disabled.body')}
            </p>
            <div className="pt-1">
              <Button
                type="button"
                variant="outline"
                startIcon={<ArrowRight className="w-4 h-4" />}
                onClick={() => navigateToHash('/')}
              >
                {t('notFound.backHome')}
              </Button>
            </div>
          </section>
        </div>
      </MainLayout>
    );
  }

  if (!currentUser || !currentUser.isActive) {
    return (
      <MainLayout currentRoute={currentRoute}>
        <div className="max-w-4xl mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
          <header className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-7 space-y-2.5">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] text-[var(--color-primary)] flex items-center justify-center shrink-0">
                <ClubCoinIcon className="w-5 h-5" />
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-[var(--color-text)]">
                {t('club.page.title')}
              </h1>
            </div>
            <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed max-w-2xl">
              {t('club.page.subtitle')}
            </p>
          </header>

          <ParticipationLoginGate
            returnHash="#/club"
            titleKey="club.guest.title"
            subtitleKey="club.guest.subtitle"
          />
        </div>
      </MainLayout>
    );
  }

  if (!dashboard) {
    return (
      <MainLayout currentRoute={currentRoute}>
        <div className="max-w-4xl mx-auto px-3 sm:px-6 lg:px-8 py-10">
          <Alert variant="error" message={t('club.disabled.body')} />
        </div>
      </MainLayout>
    );
  }

  const {
    balance,
    streakState,
    quotaToday,
    rules,
    ledger,
    adapterMode,
    storeEnabled,
    storeItems,
    wheelConfig,
    wheelStatus,
    orders,
    lotteriesEnabled,
    lotteries,
    lotteryTotalTicketsById,
    lotteryParticipantCountsById,
    userTicketsByLotteryId,
  } = dashboard;

  const activeWheelSegments = wheelConfig.segments.filter(
    (s) => s.isActive && s.weight > 0,
  );

  const displayedDayNumber = streakState.claimedToday
    ? streakState.currentDayIndex
    : streakState.nextClaimDayIndex;

  const autoCapPercent =
    rules.dailyTotalCoinCap > 0
      ? Math.min(100, Math.round((quotaToday.autoTotalCoinsToday / rules.dailyTotalCoinCap) * 100))
      : 0;
  const contentCapPercent =
    rules.dailyContentCoinCap > 0
      ? Math.min(100, Math.round((quotaToday.contentCoinsToday / rules.dailyContentCoinCap) * 100))
      : 0;
  const gameCapPercent =
    rules.dailyGameCoinCap > 0
      ? Math.min(100, Math.round((quotaToday.gameCoinsToday / rules.dailyGameCoinCap) * 100))
      : 0;

  const minStreakReward = Math.min(...rules.dailyStreakRewards);
  const maxStreakReward = Math.max(...rules.dailyStreakRewards);

  return (
    <MainLayout currentRoute={currentRoute}>
      <div className="max-w-5xl mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Club Header & Summary KPIs */}
        <header className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="w-10 h-10 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] text-[var(--color-primary)] flex items-center justify-center shrink-0">
                  <ClubCoinIcon className="w-5 h-5" />
                </div>
                <h1 className="text-xl sm:text-2xl font-bold text-[var(--color-text)]">
                  {t('club.page.title')}
                </h1>
              </div>
              <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed max-w-2xl">
                {t('club.page.subtitle')}
              </p>
            </div>

            <span className="inline-flex items-center px-2.5 py-1 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] text-[11px] font-medium text-[var(--color-muted)]">
              {adapterMode === 'local_preview'
                ? t('club.mode.localPreview')
                : t('club.mode.backendHttp')}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 pt-1">
            {/* Balance Card */}
            <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] p-4 space-y-1.5">
              <p className="text-xs font-medium text-[var(--color-muted)]">
                {t('club.kpi.balance')}
              </p>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl sm:text-3xl font-extrabold text-[var(--color-primary)] tabular-nums-strict">
                  {toPersianDigits(balance)}
                </span>
                <span className="text-xs font-semibold text-[var(--color-muted)]">
                  {t('club.unit.coin')}
                </span>
              </div>
            </div>

            {/* Streak Card */}
            <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] p-4 space-y-1.5">
              <p className="text-xs font-medium text-[var(--color-muted)]">
                {t('club.kpi.streak')}
              </p>
              <p className="text-xl sm:text-2xl font-bold text-[var(--color-text)] tabular-nums-strict">
                {t('club.kpi.streakDayOfSeven', {
                  day: toPersianDigits(displayedDayNumber),
                })}
              </p>
              <p className="text-[11px] text-[var(--color-muted)]">
                {streakState.claimedToday
                  ? t('club.streak.statusClaimedToday')
                  : t('club.streak.statusReadyToday', {
                      coins: toPersianDigits(streakState.todayRewardCoins),
                    })}
              </p>
            </div>

            {/* Today Auto Cap Card */}
            <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-[var(--color-muted)]">
                  {t('club.kpi.todayAutoCap')}
                </p>
                <span className="text-xs font-bold text-[var(--color-text)] tabular-nums-strict">
                  {toPersianDigits(quotaToday.autoTotalCoinsToday)} /{' '}
                  {toPersianDigits(rules.dailyTotalCoinCap)}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-[var(--color-surface)] border border-[var(--color-border)] overflow-hidden">
                <div
                  className="h-full bg-[var(--color-primary)] transition-all"
                  style={{ width: `${autoCapPercent}%` }}
                />
              </div>
              <p className="text-[11px] text-[var(--color-muted)]">
                {t('club.kpi.adminRewardsExemptNote')}
              </p>
            </div>
          </div>
        </header>

        {/* Primary Tabs */}
        <div
          role="tablist"
          aria-label={t('club.page.title')}
          className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-2 flex flex-wrap items-center gap-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={effectiveTab === 'streak'}
            onClick={() => handleSelectTab('streak')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-[var(--radius-control)] text-xs sm:text-sm font-semibold transition-colors ${
              effectiveTab === 'streak'
                ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)]'
                : 'text-[var(--color-text)] hover:bg-[var(--color-surface-alt)]'
            }`}
          >
            <CalendarCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('club.tab.streak')}</span>
          </button>

          {storeEnabled && (
            <button
              type="button"
              role="tab"
              aria-selected={effectiveTab === 'store'}
              onClick={() => handleSelectTab('store')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-[var(--radius-control)] text-xs sm:text-sm font-semibold transition-colors ${
                effectiveTab === 'store'
                  ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)]'
                  : 'text-[var(--color-text)] hover:bg-[var(--color-surface-alt)]'
              }`}
            >
              <ShoppingBag className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t('club.tab.store')}</span>
            </button>
          )}

          {wheelConfig.enabled && (
            <button
              type="button"
              role="tab"
              aria-selected={effectiveTab === 'wheel'}
              onClick={() => handleSelectTab('wheel')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-[var(--radius-control)] text-xs sm:text-sm font-semibold transition-colors ${
                effectiveTab === 'wheel'
                  ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)]'
                  : 'text-[var(--color-text)] hover:bg-[var(--color-surface-alt)]'
              }`}
            >
              <Disc3 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t('club.tab.wheel')}</span>
            </button>
          )}

          {lotteriesEnabled && (
            <button
              type="button"
              role="tab"
              aria-selected={effectiveTab === 'lotteries'}
              onClick={() => handleSelectTab('lotteries')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-[var(--radius-control)] text-xs sm:text-sm font-semibold transition-colors ${
                effectiveTab === 'lotteries'
                  ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)]'
                  : 'text-[var(--color-text)] hover:bg-[var(--color-surface-alt)]'
              }`}
            >
              <Ticket className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t('club.tab.lotteries')}</span>
            </button>
          )}

          <button
            type="button"
            role="tab"
            aria-selected={effectiveTab === 'ways'}
            onClick={() => handleSelectTab('ways')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-[var(--radius-control)] text-xs sm:text-sm font-semibold transition-colors ${
              effectiveTab === 'ways'
                ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)]'
                : 'text-[var(--color-text)] hover:bg-[var(--color-surface-alt)]'
            }`}
          >
            <Compass className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('club.tab.ways')}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={effectiveTab === 'history'}
            onClick={() => handleSelectTab('history')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-[var(--radius-control)] text-xs sm:text-sm font-semibold transition-colors ${
              effectiveTab === 'history'
                ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)]'
                : 'text-[var(--color-text)] hover:bg-[var(--color-surface-alt)]'
            }`}
          >
            <History className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('club.tab.history')}</span>
            {(orders.length > 0 || ledger.length > 0) && (
              <span className="text-[11px] opacity-85 tabular-nums-strict">
                ({toPersianDigits(orders.length + ledger.length)})
              </span>
            )}
          </button>
        </div>

        {/* TAB 1: 7-Day Daily Login Streak */}
        {effectiveTab === 'streak' && (
          <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)]">
                  {t('club.streak.heading')}
                </h2>
                <p className="text-xs sm:text-sm text-[var(--color-muted)]">
                  {t('club.streak.subheading')}
                </p>
              </div>

              <Button
                type="button"
                variant="primary"
                disabled={streakState.claimedToday || isClaimingStreak}
                onClick={() => void handleClaimDailyStreak()}
                startIcon={
                  streakState.claimedToday ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : (
                    <Gift className="w-4 h-4" />
                  )
                }
              >
                {streakState.claimedToday
                  ? t('club.streak.claimedButton')
                  : t('club.streak.claimTodayButton', {
                      coins: toPersianDigits(streakState.todayRewardCoins),
                    })}
              </Button>
            </div>

            {claimFeedback && (
              <Alert
                variant={claimFeedback.variant}
                message={claimFeedback.message}
                onDismiss={() => setClaimFeedback(null)}
              />
            )}

            {/* 7-Day Visual Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              {streakState.streakRewards.map((rewardCoins, idx) => {
                const dayNumber = idx + 1;
                const isClaimed = dayNumber <= streakState.currentDayIndex;
                const isTodayTarget =
                  !streakState.claimedToday &&
                  dayNumber === streakState.nextClaimDayIndex;

                return (
                  <article
                    key={`streak-day-${dayNumber}`}
                    className={`rounded-[var(--radius-control)] border p-3.5 flex flex-col justify-between gap-3 transition-colors ${
                      isTodayTarget
                        ? 'border-[var(--color-primary)] bg-[var(--color-surface-alt)] ring-1 ring-[var(--color-primary)]/30'
                        : isClaimed
                          ? 'border-[var(--color-success-border)] bg-[var(--color-success-bg)]/40'
                          : 'border-[var(--color-border)] bg-[var(--color-surface-alt)]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold text-[var(--color-text)] tabular-nums-strict">
                        {t('club.streak.dayLabel', {
                          day: toPersianDigits(dayNumber),
                        })}
                      </span>
                      {dayNumber === 7 && (
                        <Sparkles
                          className="w-3.5 h-3.5 text-[var(--color-primary)] shrink-0"
                          aria-hidden="true"
                        />
                      )}
                    </div>

                    <div className="space-y-0.5">
                      <p className="text-lg font-extrabold text-[var(--color-primary)] tabular-nums-strict">
                        +{toPersianDigits(rewardCoins)}
                      </p>
                      <p className="text-[11px] text-[var(--color-muted)]">
                        {t('club.unit.coin')}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-[var(--color-border)] flex items-center gap-1.5 text-[11px] font-semibold">
                      {isClaimed ? (
                        <>
                          <CheckCircle2
                            className="w-3.5 h-3.5 text-[var(--color-success-text)] shrink-0"
                            aria-hidden="true"
                          />
                          <span className="text-[var(--color-success-text)]">
                            {t('club.streak.cardState.claimed')}
                          </span>
                        </>
                      ) : isTodayTarget ? (
                        <>
                          <Gift
                            className="w-3.5 h-3.5 text-[var(--color-primary)] shrink-0"
                            aria-hidden="true"
                          />
                          <span className="text-[var(--color-primary)]">
                            {t('club.streak.cardState.today')}
                          </span>
                        </>
                      ) : (
                        <>
                          <CalendarClock
                            className="w-3.5 h-3.5 text-[var(--color-muted)] shrink-0"
                            aria-hidden="true"
                          />
                          <span className="text-[var(--color-muted)]">
                            {t('club.streak.cardState.upcoming')}
                          </span>
                        </>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            <p className="text-xs text-[var(--color-muted)] leading-relaxed pt-1 border-t border-[var(--color-border)]">
              {t('club.streak.resetRuleNote')}
            </p>
          </section>
        )}

        {/* TAB 2: Club Store */}
        {effectiveTab === 'store' && storeEnabled && (
          <section className="space-y-5">
            <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--color-border)]">
                <div className="space-y-1">
                  <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)]">
                    {t('club.store.heading')}
                  </h2>
                  <p className="text-xs sm:text-sm text-[var(--color-muted)]">
                    {t('club.store.subheading')}
                  </p>
                </div>
                <span className="text-xs sm:text-sm font-bold text-[var(--color-primary)] tabular-nums-strict">
                  {t('club.store.yourBalanceLabel', {
                    coins: toPersianDigits(balance),
                  })}
                </span>
              </div>

              {storeFeedback && (
                <div className="space-y-2">
                  <Alert
                    variant={storeFeedback.variant}
                    message={storeFeedback.message}
                    onDismiss={() => setStoreFeedback(null)}
                  />
                  {storeFeedback.showHistoryShortcut && (
                    <div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        startIcon={<PackageCheck className="w-4 h-4" />}
                        onClick={() => handleSelectTab('history')}
                      >
                        {t('club.store.viewMyOrdersCta')}
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {storeItems.length === 0 ? (
                <div className="py-12 text-center space-y-2.5">
                  <div className="w-12 h-12 mx-auto rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] text-[var(--color-muted)] flex items-center justify-center">
                    <ShoppingBag className="w-6 h-6" aria-hidden="true" />
                  </div>
                  <p className="text-sm font-semibold text-[var(--color-text)]">
                    {t('club.store.emptyTitle')}
                  </p>
                  <p className="text-xs text-[var(--color-muted)] max-w-md mx-auto">
                    {t('club.store.emptyBody')}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {storeItems.map((item) => {
                    const effectiveStock = getEffectiveStoreItemStock(item);
                    const isOutOfStock = effectiveStock !== null && effectiveStock <= 0;
                    const canAfford = balance >= item.coinPrice;
                    const canBuy = !isOutOfStock && canAfford;

                    return (
                      <article
                        key={item.id}
                        className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] overflow-hidden flex flex-col justify-between transition-colors hover:border-[var(--color-border-strong)]"
                      >
                        <div>
                          <div className="aspect-[4/3] w-full bg-[var(--color-surface-alt)] border-b border-[var(--color-border)] flex items-center justify-center overflow-hidden">
                            {item.imageDataUrl ? (
                              <img
                                src={item.imageDataUrl}
                                alt={item.title}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Gift
                                className="w-11 h-11 text-[var(--color-muted)]/60"
                                aria-hidden="true"
                              />
                            )}
                          </div>

                          <div className="p-4 sm:p-5 space-y-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Tag
                                label={t(getDeliveryTypeBadgeKey(item.deliveryType))}
                                variant={getDeliveryTypeBadgeVariant(item.deliveryType)}
                              />
                            </div>
                            <h3 className="text-sm sm:text-base font-bold text-[var(--color-text)] leading-snug">
                              {item.title}
                            </h3>
                            {item.description && (
                              <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed line-clamp-3">
                                {item.description}
                              </p>
                            )}
                            {item.deliveryType === 'manual_delivery' && item.deliveryHint && (
                              <p className="text-[11px] text-[var(--color-muted)] pt-1">
                                {item.deliveryHint}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="px-4 sm:px-5 pb-4 sm:pb-5 pt-3 border-t border-[var(--color-border)] space-y-3">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="text-sm font-extrabold text-[var(--color-primary)] tabular-nums-strict">
                              {toPersianDigits(item.coinPrice)} {t('club.unit.coin')}
                            </span>
                            <span
                              className={`font-medium tabular-nums-strict ${
                                isOutOfStock
                                  ? 'text-[var(--color-error-text)]'
                                  : 'text-[var(--color-muted)]'
                              }`}
                            >
                              {effectiveStock === null
                                ? t('club.store.stockUnlimited')
                                : isOutOfStock
                                  ? t('club.store.stockOut')
                                  : t('club.store.stockRemaining', {
                                      count: toPersianDigits(effectiveStock),
                                    })}
                            </span>
                          </div>

                          <Button
                            type="button"
                            variant={canBuy ? 'primary' : 'outline'}
                            size="sm"
                            disabled={!canBuy}
                            className="w-full justify-center"
                            onClick={() => handleOpenPurchaseModal(item)}
                          >
                            {isOutOfStock
                              ? t('club.store.stockOut')
                              : !canAfford
                                ? t('club.store.needMoreCoins', {
                                    missing: toPersianDigits(item.coinPrice - balance),
                                  })
                                : t('club.store.redeemButton', {
                                    coins: toPersianDigits(item.coinPrice),
                                  })}
                          </Button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        )}

        {/* TAB 3: Wheel of Fortune */}
        {effectiveTab === 'wheel' && wheelConfig.enabled && (
          <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-7 space-y-6">
            <div className="space-y-1 pb-3 border-b border-[var(--color-border)]">
              <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)]">
                {t('club.wheel.heading')}
              </h2>
              <p className="text-xs sm:text-sm text-[var(--color-muted)]">
                {t('club.wheel.subheading')}
              </p>
            </div>

            {activeWheelSegments.length < 2 ? (
              <div className="py-10 text-center space-y-2.5">
                <div className="w-12 h-12 mx-auto rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] text-[var(--color-muted)] flex items-center justify-center">
                  <Disc3 className="w-6 h-6" aria-hidden="true" />
                </div>
                <p className="text-sm font-semibold text-[var(--color-text)]">
                  {t('club.wheel.emptyTitle')}
                </p>
                <p className="text-xs text-[var(--color-muted)] max-w-md mx-auto">
                  {t('club.wheel.emptyBody')}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
                {/* SVG Wheel Column */}
                <div className="lg:col-span-7 flex flex-col items-center justify-center py-2">
                  <ClubWheelSvg
                    segments={activeWheelSegments}
                    rotationDeg={wheelRotationDeg}
                    isSpinning={isWheelSpinning}
                    size={340}
                    emptyLabel={t('club.wheel.emptyTitle')}
                    onSpinTransitionEnd={() => {
                      const elapsed = Date.now() - spinStartedAtRef.current;
                      const minElapsed = prefersReducedMotion() ? 120 : 1200;
                      if (isWheelSpinningRef.current && elapsed >= minElapsed) {
                        void finalizeWheelSpinReveal();
                      }
                    }}
                  />
                </div>

                {/* Controls & Result Column */}
                <div className="lg:col-span-5 space-y-4">
                  <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] p-4 space-y-2.5">
                    <h3 className="text-xs sm:text-sm font-bold text-[var(--color-text)]">
                      {t('club.wheel.quotaHeading')}
                    </h3>
                    <div className="space-y-1.5 text-xs text-[var(--color-muted)]">
                      <div className="flex items-center justify-between gap-2">
                        <span>{t('club.wheel.freeSpinsLabel')}</span>
                        <span className="font-bold text-[var(--color-text)] tabular-nums-strict">
                          {toPersianDigits(wheelStatus.freeSpinsRemainingToday)} /{' '}
                          {toPersianDigits(
                            wheelConfig.freeSpinsPerDay +
                              wheelStatus.bonusFreeSpinsEarnedToday,
                          )}
                        </span>
                      </div>
                      {wheelStatus.bonusFreeSpinsEarnedToday > 0 && (
                        <div className="flex items-center justify-between gap-2 text-[var(--color-primary)]">
                          <span>{t('club.wheel.bonusSpinsEarnedLabel')}</span>
                          <span className="font-bold tabular-nums-strict">
                            +{toPersianDigits(wheelStatus.bonusFreeSpinsEarnedToday)}
                          </span>
                        </div>
                      )}
                      {wheelConfig.paidSpinEnabled && (
                        <div className="flex items-center justify-between gap-2">
                          <span>
                            {t('club.wheel.paidSpinsLabel', {
                              cost: toPersianDigits(wheelConfig.paidSpinCoinCost),
                            })}
                          </span>
                          <span className="font-bold text-[var(--color-text)] tabular-nums-strict">
                            {toPersianDigits(wheelStatus.paidSpinsRemainingToday)} /{' '}
                            {toPersianDigits(wheelConfig.maxPaidSpinsPerDay)}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {wheelError && (
                    <Alert
                      variant="error"
                      message={wheelError}
                      onDismiss={() => setWheelError(null)}
                    />
                  )}

                  {/* Inline confirmation before spending coins for a paid spin */}
                  {confirmPaidSpin && !isWheelSpinning && (
                    <div className="rounded-[var(--radius-control)] border border-[var(--color-primary)] bg-[var(--color-surface-alt)] p-4 space-y-3">
                      <p className="text-xs sm:text-sm font-medium text-[var(--color-text)] leading-relaxed">
                        {t('club.wheel.confirmPaidSpinBody', {
                          coins: toPersianDigits(wheelStatus.nextSpinCoinCost),
                        })}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={() => void executeWheelSpin()}
                        >
                          {t('club.wheel.confirmPaidSpinAction', {
                            coins: toPersianDigits(wheelStatus.nextSpinCoinCost),
                          })}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setConfirmPaidSpin(false)}
                        >
                          {t('common.cancel')}
                        </Button>
                      </div>
                    </div>
                  )}

                  {!confirmPaidSpin && (
                    <div className="space-y-2">
                      <Button
                        type="button"
                        variant="primary"
                        className="w-full justify-center"
                        disabled={isWheelSpinning || !wheelStatus.canSpin}
                        startIcon={<Disc3 className="w-4 h-4" />}
                        onClick={handleWheelSpinButtonClick}
                      >
                        {isWheelSpinning
                          ? t('club.wheel.spinningButton')
                          : wheelStatus.canSpin && wheelStatus.nextSpinMode === 'free'
                            ? t('club.wheel.spinFreeButton', {
                                remaining: toPersianDigits(
                                  wheelStatus.freeSpinsRemainingToday,
                                ),
                              })
                            : wheelStatus.canSpin && wheelStatus.nextSpinMode === 'paid'
                              ? t('club.wheel.spinPaidButton', {
                                  cost: toPersianDigits(wheelStatus.nextSpinCoinCost),
                                  remaining: toPersianDigits(
                                    wheelStatus.paidSpinsRemainingToday,
                                  ),
                                })
                              : wheelStatus.reasonCode === 'INSUFFICIENT_BALANCE'
                                ? t('club.wheel.insufficientBalanceButton', {
                                    cost: toPersianDigits(wheelStatus.nextSpinCoinCost),
                                  })
                                : t('club.wheel.dailyLimitButton')}
                      </Button>

                      {!isWheelSpinning && !wheelStatus.canSpin && (
                        <p className="text-xs text-[var(--color-muted)] text-center">
                          {wheelStatus.reasonCode === 'INSUFFICIENT_BALANCE'
                            ? t('club.wheel.error.insufficientBalance')
                            : t('club.wheel.quotaExhaustedNote')}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Spin Outcome Card */}
                  {wheelResult && wheelResult.segment && !isWheelSpinning && (
                    <div
                      className={`rounded-[var(--radius-control)] border p-4 space-y-2.5 ${
                        wheelResult.segment.rewardType === 'empty'
                          ? 'border-[var(--color-border)] bg-[var(--color-surface-alt)]'
                          : 'border-[var(--color-success-border)] bg-[var(--color-success-bg)]/40'
                      }`}
                    >
                      <p className="text-xs font-semibold text-[var(--color-muted)]">
                        {t('club.wheel.resultHeading')}
                      </p>
                      <p className="text-base font-extrabold text-[var(--color-text)]">
                        {wheelResult.segment.rewardType === 'coins'
                          ? t('club.wheel.resultCoins', {
                              coins: toPersianDigits(wheelResult.coinsWon),
                            })
                          : wheelResult.segment.rewardType === 'custom_prize'
                            ? t('club.wheel.resultCustomPrize', {
                                prize:
                                  wheelResult.segment.prizeTitle ||
                                  wheelResult.segment.label,
                              })
                            : wheelResult.segment.rewardType === 'extra_spin'
                              ? wheelResult.grantedExtraSpin
                                ? t('club.wheel.resultExtraSpin')
                                : t('club.wheel.resultExtraSpinCapReached', {
                                    max: toPersianDigits(
                                      wheelResult.status.maxBonusSpinsPerDay,
                                    ),
                                  })
                              : t('club.wheel.resultEmpty', {
                                  label: wheelResult.segment.label,
                                })}
                      </p>
                      {wheelResult.segment.rewardType === 'custom_prize' && (
                        <div className="space-y-3 pt-1">
                          {wheelResult.order?.deliveryType === 'instant_code' &&
                          wheelResult.order.deliveredCode ? (
                            <div className="rounded-[var(--radius-control)] border border-[var(--color-success-border)] bg-[var(--color-surface)] p-3 space-y-2">
                              <p className="text-[11px] font-bold text-[var(--color-success-text)]">
                                {t('club.order.deliveredCodeLabel')}
                              </p>
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <code
                                  dir="ltr"
                                  className="px-2.5 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] text-xs sm:text-sm font-mono font-bold text-[var(--color-text)] select-all break-all"
                                >
                                  {wheelResult.order.deliveredCode}
                                </code>
                                <Button
                                  type="button"
                                  variant="primary"
                                  size="sm"
                                  startIcon={
                                    copiedKey === `wheel-${wheelResult.order.id}` ? (
                                      <Check className="w-3.5 h-3.5" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )
                                  }
                                  onClick={() =>
                                    void handleCopyCode(
                                      wheelResult.order!.deliveredCode!,
                                      `wheel-${wheelResult.order!.id}`,
                                    )
                                  }
                                >
                                  {copiedKey === `wheel-${wheelResult.order.id}`
                                    ? t('club.store.copiedButton')
                                    : t('club.store.copyCodeButton')}
                                </Button>
                              </div>
                            </div>
                          ) : wheelResult.order?.deliveryType === 'instant_file' &&
                            (wheelResult.order.deliveredFileId ||
                              wheelResult.order.deliveredExternalUrl) ? (
                            <div className="rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-3 space-y-2">
                              <p className="text-[11px] font-bold text-[var(--color-primary)]">
                                {t('club.order.deliveredFileLabel')}
                              </p>
                              <div className="flex flex-wrap items-center gap-2">
                                {wheelResult.order.deliveredFileId && (
                                  <Button
                                    type="button"
                                    variant="primary"
                                    size="sm"
                                    disabled={downloadingOrderId === wheelResult.order.id}
                                    startIcon={<Download className="w-3.5 h-3.5" />}
                                    onClick={() =>
                                      void handleDownloadOrderDigitalFile(wheelResult.order!)
                                    }
                                  >
                                    {wheelResult.order.deliveredFileName
                                      ? t('club.store.downloadNamedFileButton', {
                                          fileName: wheelResult.order.deliveredFileName,
                                        })
                                      : t('club.store.downloadFileButton')}
                                  </Button>
                                )}
                                {wheelResult.order.deliveredExternalUrl && (
                                  <a
                                    href={wheelResult.order.deliveredExternalUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface-alt)] text-xs font-semibold text-[var(--color-primary)] hover:bg-[var(--color-surface)] transition-colors"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>{t('club.store.openExternalLinkButton')}</span>
                                  </a>
                                )}
                              </div>
                            </div>
                          ) : wheelResult.order?.status === 'awaiting_address' ? (
                            <div className="space-y-2">
                              <p className="text-xs text-[var(--color-text)] leading-relaxed">
                                {t('club.wheel.resultAwaitingAddressHint')}
                              </p>
                              <div className="flex flex-wrap items-center gap-2">
                                <Button
                                  type="button"
                                  variant="primary"
                                  size="sm"
                                  startIcon={<MapPin className="w-4 h-4" />}
                                  onClick={() =>
                                    handleOpenOrderShippingModal(wheelResult.order!)
                                  }
                                >
                                  {t('club.shipping.submitForPrizeCta')}
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  startIcon={<PackageCheck className="w-4 h-4" />}
                                  onClick={() => handleSelectTab('history')}
                                >
                                  {t('club.store.viewMyOrdersCta')}
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-2">
                              <p className="text-xs text-[var(--color-muted)]">
                                {t('club.wheel.resultCustomPrizeHint')}
                              </p>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                startIcon={<PackageCheck className="w-4 h-4" />}
                                onClick={() => handleSelectTab('history')}
                              >
                                {t('club.store.viewMyOrdersCta')}
                              </Button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>
        )}

        {/* TAB 3B: Multi-Winner Lotteries (All Age Groups) */}
        {effectiveTab === 'lotteries' && lotteriesEnabled && (
          <ClubLotteriesTabPanel
            currentUser={currentUser}
            balance={balance}
            lotteries={lotteries}
            lotteryTotalTicketsById={lotteryTotalTicketsById}
            lotteryParticipantCountsById={lotteryParticipantCountsById}
            userTicketsByLotteryId={userTicketsByLotteryId}
            onRefreshClubState={() => loadClubState(true)}
            onGoToHistoryTab={() => handleSelectTab('history')}
          />
        )}

        {/* TAB 4: Ways to Earn Coins */}
        {effectiveTab === 'ways' && (
          <section className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Path 1: Content View / Read */}
              <article className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <BookOpen
                        className="w-5 h-5 text-[var(--color-primary)] shrink-0"
                        aria-hidden="true"
                      />
                      <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
                        {t('club.ways.content.title')}
                      </h2>
                    </div>
                    <span className="text-sm font-extrabold text-[var(--color-primary)] tabular-nums-strict whitespace-nowrap">
                      +{toPersianDigits(rules.contentViewCoins)} {t('club.unit.coin')}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
                    {t('club.ways.content.desc', {
                      percent: toPersianDigits(rules.minMediaWatchPercent),
                      seconds: toPersianDigits(rules.minNonMediaViewSeconds),
                    })}
                  </p>
                  <div className="space-y-1 pt-1">
                    <div className="flex items-center justify-between text-[11px] text-[var(--color-muted)] tabular-nums-strict">
                      <span>{t('club.ways.todayQuotaLabel')}</span>
                      <span>
                        {toPersianDigits(quotaToday.contentCoinsToday)} /{' '}
                        {toPersianDigits(rules.dailyContentCoinCap)}
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[var(--color-surface-alt)] overflow-hidden">
                      <div
                        className="h-full bg-[var(--color-primary)]"
                        style={{ width: `${contentCapPercent}%` }}
                      />
                    </div>
                  </div>
                </div>
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => navigateToHash('/content')}
                  >
                    {t('club.ways.content.cta')}
                  </Button>
                </div>
              </article>

              {/* Path 2: Educational Games */}
              <article className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Gamepad2
                        className="w-5 h-5 text-[var(--color-primary)] shrink-0"
                        aria-hidden="true"
                      />
                      <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
                        {t('club.ways.game.title')}
                      </h2>
                    </div>
                    <span className="text-sm font-extrabold text-[var(--color-primary)] tabular-nums-strict whitespace-nowrap">
                      +{toPersianDigits(rules.gameCompleteCoins)} {t('club.unit.coin')}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
                    {t('club.ways.game.desc', {
                      seconds: toPersianDigits(rules.minGameDurationSeconds),
                    })}
                  </p>
                  <div className="space-y-1 pt-1">
                    <div className="flex items-center justify-between text-[11px] text-[var(--color-muted)] tabular-nums-strict">
                      <span>{t('club.ways.todayQuotaLabel')}</span>
                      <span>
                        {toPersianDigits(quotaToday.gameCoinsToday)} /{' '}
                        {toPersianDigits(rules.dailyGameCoinCap)}
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[var(--color-surface-alt)] overflow-hidden">
                      <div
                        className="h-full bg-[var(--color-primary)]"
                        style={{ width: `${gameCapPercent}%` }}
                      />
                    </div>
                  </div>
                </div>
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => navigateToHash('/games')}
                  >
                    {t('club.ways.game.cta')}
                  </Button>
                </div>
              </article>

              {/* Path 3: Approved Content Submission */}
              <article className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Send
                        className="w-5 h-5 text-[var(--color-primary)] shrink-0"
                        aria-hidden="true"
                      />
                      <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
                        {t('club.ways.submission.title')}
                      </h2>
                    </div>
                    <span className="text-sm font-extrabold text-[var(--color-primary)] tabular-nums-strict whitespace-nowrap">
                      +{toPersianDigits(rules.approvedContentSubmissionCoins)}{' '}
                      {t('club.unit.coin')}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
                    {t('club.ways.submission.desc')}
                  </p>
                </div>
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => navigateToHash('/requests?tab=submit')}
                  >
                    {t('club.ways.submission.cta')}
                  </Button>
                </div>
              </article>

              {/* Path 4: Approved Non-Financial Cultural Vow */}
              <article className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <HeartHandshake
                        className="w-5 h-5 text-[var(--color-primary)] shrink-0"
                        aria-hidden="true"
                      />
                      <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
                        {t('club.ways.vow.title')}
                      </h2>
                    </div>
                    <span className="text-sm font-extrabold text-[var(--color-primary)] tabular-nums-strict whitespace-nowrap">
                      +{toPersianDigits(rules.approvedNonFinancialVowCoins)}{' '}
                      {t('club.unit.coin')}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
                    {t('club.ways.vow.desc')}
                  </p>
                </div>
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => navigateToHash('/cultural-vow')}
                  >
                    {t('club.ways.vow.cta')}
                  </Button>
                </div>
              </article>
            </div>

            {/* Path 5: Daily Streak Summary Bar */}
            <article className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1 max-w-2xl">
                <div className="flex items-center gap-2">
                  <CalendarCheck
                    className="w-5 h-5 text-[var(--color-primary)] shrink-0"
                    aria-hidden="true"
                  />
                  <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
                    {t('club.ways.streak.title')}
                  </h2>
                  <span className="text-xs sm:text-sm font-bold text-[var(--color-primary)] tabular-nums-strict">
                    ({toPersianDigits(minStreakReward)}–{toPersianDigits(maxStreakReward)}{' '}
                    {t('club.unit.coin')})
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-[var(--color-muted)]">
                  {t('club.ways.streak.desc')}
                </p>
              </div>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => handleSelectTab('streak')}
              >
                {t('club.ways.streak.cta')}
              </Button>
            </article>

            {/* Conditional Wheel Shortcut Card */}
            {wheelConfig.enabled && activeWheelSegments.length >= 2 && (
              <article className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1 max-w-2xl">
                  <div className="flex items-center gap-2">
                    <Disc3
                      className="w-5 h-5 text-[var(--color-primary)] shrink-0"
                      aria-hidden="true"
                    />
                    <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
                      {t('club.ways.wheel.title')}
                    </h2>
                  </div>
                  <p className="text-xs sm:text-sm text-[var(--color-muted)]">
                    {t('club.ways.wheel.desc')}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleSelectTab('wheel')}
                >
                  {t('club.ways.wheel.cta')}
                </Button>
              </article>
            )}
          </section>
        )}

        {/* TAB 5: Coin History & My Orders/Rewards */}
        {effectiveTab === 'history' && (
          <div className="space-y-5">
            {/* Section 1: My Orders & Rewards */}
            <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--color-border)]">
                <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)]">
                  {t('club.rewardsSection.title')}
                </h2>
                <span className="text-xs text-[var(--color-muted)] tabular-nums-strict">
                  {t('club.orders.totalCount', {
                    count: toPersianDigits(orders.length),
                  })}
                </span>
              </div>

              {orderShippingSuccess && (
                <Alert
                  variant="success"
                  message={orderShippingSuccess}
                  onDismiss={() => setOrderShippingSuccess(null)}
                />
              )}

              {orders.length === 0 ? (
                <div className="py-6 text-center space-y-3">
                  <p className="text-xs sm:text-sm text-[var(--color-muted)] max-w-md mx-auto leading-relaxed">
                    {t('club.rewardsSection.empty')}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {storeEnabled && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleSelectTab('store')}
                      >
                        {t('club.tab.store')}
                      </Button>
                    )}
                    {wheelConfig.enabled && activeWheelSegments.length >= 2 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleSelectTab('wheel')}
                      >
                        {t('club.tab.wheel')}
                      </Button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {orders.map((order: ClubOrder) => (
                    <article
                      key={order.id}
                      className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)]/60 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-bold text-[var(--color-text)]">
                              {order.itemTitle}
                            </h3>
                            <Tag
                              label={t(getOrderStatusLabelKey(order.status))}
                              variant={getOrderStatusVariant(order.status)}
                            />
                            <Tag
                              label={t(getDeliveryTypeBadgeKey(order.deliveryType))}
                              variant={getDeliveryTypeBadgeVariant(order.deliveryType)}
                            />
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--color-muted)] tabular-nums-strict">
                            <span>
                              {order.source === 'store'
                                ? t('club.order.source.store')
                                : order.source === 'lottery'
                                  ? t('club.order.source.lottery')
                                  : t('club.order.source.wheel')}
                            </span>
                            <span>•</span>
                            <span>{formatJalaliDateTimePersian(order.createdAt)}</span>
                            <span>•</span>
                            <span>
                              {order.coinCost > 0
                                ? `${toPersianDigits(order.coinCost)} ${t('club.unit.coin')}`
                                : order.source === 'lottery'
                                  ? t('club.order.freeLotteryPrize')
                                  : t('club.order.freeWheelPrize')}
                            </span>
                          </div>
                        </div>

                        <span className="text-[11px] font-mono text-[var(--color-muted)] tabular-nums-strict">
                          #{toPersianDigits(order.id)}
                        </span>
                      </div>

                      {downloadErrorMessage && (
                        <Alert
                          variant="error"
                          message={downloadErrorMessage}
                          onDismiss={() => setDownloadErrorMessage(null)}
                        />
                      )}

                      {/* Awaiting Shipping Address Action Box */}
                      {order.status === 'awaiting_address' && (
                        <div className="rounded-[var(--radius-control)] border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)]/30 p-3.5 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-start gap-2 text-xs text-[var(--color-text)] max-w-xl">
                            <MapPin
                              className="w-4 h-4 text-[var(--color-warning-text)] shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                            <p className="leading-relaxed">
                              {t('club.order.awaitingAddressBanner')}
                            </p>
                          </div>
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            startIcon={<MapPin className="w-3.5 h-3.5" />}
                            onClick={() => handleOpenOrderShippingModal(order)}
                          >
                            {t('club.shipping.submitCta')}
                          </Button>
                        </div>
                      )}

                      {/* Permanent Instant Delivery Box (Code or Digital File) */}
                      {order.status !== 'cancelled' &&
                        order.deliveryType === 'instant_code' &&
                        order.deliveredCode && (
                          <div className="rounded-[var(--radius-control)] border border-[var(--color-success-border)] bg-[var(--color-surface)] p-3 space-y-2">
                            <p className="text-[11px] font-bold text-[var(--color-success-text)]">
                              {t('club.order.deliveredCodeLabel')}
                            </p>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <code
                                dir="ltr"
                                className="px-2.5 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] text-xs sm:text-sm font-mono font-bold text-[var(--color-text)] select-all break-all"
                              >
                                {order.deliveredCode}
                              </code>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                startIcon={
                                  copiedKey === `order-${order.id}` ? (
                                    <Check className="w-3.5 h-3.5" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )
                                }
                                onClick={() =>
                                  void handleCopyCode(
                                    order.deliveredCode!,
                                    `order-${order.id}`,
                                  )
                                }
                              >
                                {copiedKey === `order-${order.id}`
                                  ? t('club.store.copiedButton')
                                  : t('club.store.copyCodeButton')}
                              </Button>
                            </div>
                          </div>
                        )}

                      {order.status !== 'cancelled' &&
                        order.deliveryType === 'instant_file' &&
                        (order.deliveredFileId || order.deliveredExternalUrl) && (
                          <div className="rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-3 space-y-2">
                            <p className="text-[11px] font-bold text-[var(--color-primary)]">
                              {t('club.order.deliveredFileLabel')}
                            </p>
                            <div className="flex flex-wrap items-center gap-2">
                              {order.deliveredFileId && (
                                <Button
                                  type="button"
                                  variant="primary"
                                  size="sm"
                                  disabled={downloadingOrderId === order.id}
                                  startIcon={<Download className="w-3.5 h-3.5" />}
                                  onClick={() => void handleDownloadOrderDigitalFile(order)}
                                >
                                  {order.deliveredFileName
                                    ? t('club.store.downloadNamedFileButton', {
                                        fileName: order.deliveredFileName,
                                      })
                                    : t('club.store.downloadFileButton')}
                                </Button>
                              )}
                              {order.deliveredExternalUrl && (
                                <a
                                  href={order.deliveredExternalUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface-alt)] text-xs font-semibold text-[var(--color-primary)] hover:bg-[var(--color-surface)] transition-colors"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>{t('club.store.openExternalLinkButton')}</span>
                                </a>
                              )}
                            </div>
                          </div>
                        )}

                      {/* Submitted Shipping Address Summary */}
                      {order.shippingInfo && (
                        <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3 space-y-2 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-bold text-[var(--color-text)]">
                              <MapPin className="w-3.5 h-3.5 text-[var(--color-primary)]" aria-hidden="true" />
                              {t('club.order.shippingSummaryTitle')}
                            </span>
                            {order.status === 'pending_delivery' && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => handleOpenOrderShippingModal(order)}
                              >
                                {t('club.shipping.editCta')}
                              </Button>
                            )}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[var(--color-muted)]">
                            <p>
                              <span className="font-semibold text-[var(--color-text)]">
                                {t('club.shipping.recipientNameLabel')}:{' '}
                              </span>
                              {order.shippingInfo.recipientName}
                            </p>
                            <p>
                              <span className="font-semibold text-[var(--color-text)]">
                                {t('club.shipping.mobileLabel')}:{' '}
                              </span>
                              <span dir="ltr" className="font-mono">
                                {order.shippingInfo.mobilePhone}
                              </span>
                            </p>
                            {order.shippingInfo.provinceCity && (
                              <p>
                                <span className="font-semibold text-[var(--color-text)]">
                                  {t('club.shipping.provinceCityLabel')}:{' '}
                                </span>
                                {order.shippingInfo.provinceCity}
                              </p>
                            )}
                            <p>
                              <span className="font-semibold text-[var(--color-text)]">
                                {t('club.shipping.postalCodeLabel')}:{' '}
                              </span>
                              <span dir="ltr" className="font-mono">
                                {order.shippingInfo.postalCode}
                              </span>
                            </p>
                          </div>
                          <p className="text-[var(--color-muted)] leading-relaxed">
                            <span className="font-semibold text-[var(--color-text)]">
                              {t('club.shipping.fullAddressLabel')}:{' '}
                            </span>
                            {order.shippingInfo.fullAddress}
                          </p>
                        </div>
                      )}

                      {/* Postal Tracking / Delivery Code */}
                      {order.status !== 'cancelled' && order.trackingOrDeliveryCode && (
                        <div className="rounded-[var(--radius-control)] border border-[var(--color-success-border)] bg-[var(--color-surface)] p-3 space-y-2">
                          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--color-success-text)]">
                            <Truck className="w-3.5 h-3.5" aria-hidden="true" />
                            {t('club.order.trackingCodeLabel')}
                          </p>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <code
                              dir="ltr"
                              className="px-2.5 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] text-xs sm:text-sm font-mono font-bold text-[var(--color-text)] select-all break-all"
                            >
                              {order.trackingOrDeliveryCode}
                            </code>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              startIcon={
                                copiedKey === `track-${order.id}` ? (
                                  <Check className="w-3.5 h-3.5" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )
                              }
                              onClick={() =>
                                void handleCopyCode(
                                  order.trackingOrDeliveryCode!,
                                  `track-${order.id}`,
                                )
                              }
                            >
                              {copiedKey === `track-${order.id}`
                                ? t('club.store.copiedButton')
                                : t('club.store.copyCodeButton')}
                            </Button>
                          </div>
                        </div>
                      )}

                      {order.userNote && (
                        <p className="text-xs text-[var(--color-muted)]">
                          <span className="font-semibold text-[var(--color-text)]">
                            {t('club.order.userNoteLabel')}:{' '}
                          </span>
                          {order.userNote}
                        </p>
                      )}

                      {order.refunded && (
                        <p className="text-xs font-medium text-[var(--color-success-text)]">
                          {t('club.order.refundedBadge')}
                        </p>
                      )}

                      {order.adminNote && (
                        <div className="rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-3 space-y-1">
                          <p className="text-[11px] font-bold text-[var(--color-primary)]">
                            {t('club.order.adminNoteLabel')}
                          </p>
                          <p className="text-xs sm:text-sm text-[var(--color-text)] whitespace-pre-wrap leading-relaxed">
                            {order.adminNote}
                          </p>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>

            {/* Section 2: Coin Ledger Table */}
            <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--color-border)]">
                <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)]">
                  {t('club.history.ledgerTitle')}
                </h2>
                <span className="text-xs text-[var(--color-muted)] tabular-nums-strict">
                  {t('club.history.totalEntries', {
                    count: toPersianDigits(ledger.length),
                  })}
                </span>
              </div>

              {ledger.length === 0 ? (
                <div className="py-8 text-center space-y-2">
                  <p className="text-sm font-semibold text-[var(--color-text)]">
                    {t('club.history.emptyTitle')}
                  </p>
                  <p className="text-xs text-[var(--color-muted)] max-w-md mx-auto">
                    {t('club.history.emptyBody')}
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-start border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-[var(--color-border)] text-[var(--color-muted)]">
                        <th className="py-2.5 px-3 font-semibold text-start">
                          {t('club.history.col.date')}
                        </th>
                        <th className="py-2.5 px-3 font-semibold text-start">
                          {t('club.history.col.type')}
                        </th>
                        <th className="py-2.5 px-3 font-semibold text-start">
                          {t('club.history.col.title')}
                        </th>
                        <th className="py-2.5 px-3 font-semibold text-end">
                          {t('club.history.col.coins')}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border)]">
                      {ledger.map((entry) => (
                        <tr key={entry.id}>
                          <td className="py-3 px-3 text-[var(--color-muted)] whitespace-nowrap tabular-nums-strict">
                            {formatJalaliDateTimePersian(entry.createdAt)}
                          </td>
                          <td className="py-3 px-3 text-[var(--color-text)] font-medium whitespace-nowrap">
                            {t(getActivityLabelKey(entry.activityType))}
                          </td>
                          <td className="py-3 px-3 text-[var(--color-text)]">
                            {entry.title}
                          </td>
                          <td
                            className={`py-3 px-3 text-end font-bold whitespace-nowrap tabular-nums-strict ${
                              entry.delta >= 0
                                ? 'text-[var(--color-success-text)]'
                                : 'text-[var(--color-error-text)]'
                            }`}
                          >
                            {entry.delta >= 0 ? '+' : ''}
                            {toPersianDigits(entry.delta)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}
      </div>

      {/* Purchase Confirmation & Instant Delivery Result Modal */}
      {(selectedStoreItem || completedInstantOrder) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
          onClick={handleClosePurchaseModal}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="club-purchase-modal-title"
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-[var(--radius-card)] bg-[var(--color-surface)] border border-[var(--color-border)] shadow-xl p-5 sm:p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            {completedInstantOrder ? (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <CheckCircle2
                      className="w-5 h-5 text-[var(--color-success-text)] shrink-0"
                      aria-hidden="true"
                    />
                    <h2
                      id="club-purchase-modal-title"
                      className="text-base sm:text-lg font-bold text-[var(--color-text)]"
                    >
                      {t('club.store.modal.instantSuccessTitle')}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={handleClosePurchaseModal}
                    className="p-1 rounded-[var(--radius-control)] text-[var(--color-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-alt)]"
                    aria-label={t('common.close')}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
                  {t('club.store.modal.instantSuccessSubtitle', {
                    title: completedInstantOrder.itemTitle,
                  })}
                </p>

                {downloadErrorMessage && (
                  <Alert
                    variant="error"
                    message={downloadErrorMessage}
                    onDismiss={() => setDownloadErrorMessage(null)}
                  />
                )}

                {completedInstantOrder.deliveryType === 'instant_code' &&
                  completedInstantOrder.deliveredCode && (
                    <div className="rounded-[var(--radius-control)] border border-[var(--color-success-border)] bg-[var(--color-success-bg)]/30 p-4 space-y-3">
                      <p className="text-xs font-bold text-[var(--color-success-text)]">
                        {t('club.order.deliveredCodeLabel')}
                      </p>
                      <code
                        dir="ltr"
                        className="block w-full text-center px-3 py-2.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] border border-[var(--color-border-strong)] text-base font-mono font-extrabold text-[var(--color-text)] select-all break-all"
                      >
                        {completedInstantOrder.deliveredCode}
                      </code>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        className="w-full justify-center"
                        startIcon={
                          copiedKey === `modal-${completedInstantOrder.id}` ? (
                            <Check className="w-4 h-4" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )
                        }
                        onClick={() =>
                          void handleCopyCode(
                            completedInstantOrder.deliveredCode!,
                            `modal-${completedInstantOrder.id}`,
                          )
                        }
                      >
                        {copiedKey === `modal-${completedInstantOrder.id}`
                          ? t('club.store.copiedButton')
                          : t('club.store.copyCodeButton')}
                      </Button>
                    </div>
                  )}

                {completedInstantOrder.deliveryType === 'instant_file' && (
                  <div className="rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface-alt)] p-4 space-y-3">
                    <p className="text-xs font-bold text-[var(--color-primary)]">
                      {t('club.order.deliveredFileLabel')}
                    </p>
                    <div className="flex flex-col gap-2">
                      {completedInstantOrder.deliveredFileId && (
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          className="w-full justify-center"
                          disabled={downloadingOrderId === completedInstantOrder.id}
                          startIcon={<Download className="w-4 h-4" />}
                          onClick={() =>
                            void handleDownloadOrderDigitalFile(completedInstantOrder)
                          }
                        >
                          {completedInstantOrder.deliveredFileName
                            ? t('club.store.downloadNamedFileButton', {
                                fileName: completedInstantOrder.deliveredFileName,
                              })
                            : t('club.store.downloadFileButton')}
                        </Button>
                      )}
                      {completedInstantOrder.deliveredExternalUrl && (
                        <a
                          href={completedInstantOrder.deliveredExternalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-2 px-3 py-2 rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-xs sm:text-sm font-semibold text-[var(--color-primary)] hover:bg-[var(--color-surface-alt)] transition-colors"
                        >
                          <ExternalLink className="w-4 h-4" aria-hidden="true" />
                          <span>{t('club.store.openExternalLinkButton')}</span>
                        </a>
                      )}
                    </div>
                  </div>
                )}

                <p className="text-[11px] text-[var(--color-muted)] leading-relaxed">
                  {t('club.store.modal.instantSavedInHistoryNote')}
                </p>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[var(--color-border)]">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      handleClosePurchaseModal();
                      handleSelectTab('history');
                    }}
                  >
                    {t('club.store.viewMyOrdersCta')}
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={handleClosePurchaseModal}
                  >
                    {t('common.close')}
                  </Button>
                </div>
              </>
            ) : (
              selectedStoreItem && (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <h2
                      id="club-purchase-modal-title"
                      className="text-base sm:text-lg font-bold text-[var(--color-text)]"
                    >
                      {t('club.store.modal.title')}
                    </h2>
                    <button
                      type="button"
                      disabled={isPurchasing}
                      onClick={handleClosePurchaseModal}
                      className="p-1 rounded-[var(--radius-control)] text-[var(--color-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-alt)]"
                      aria-label={t('common.cancel')}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] p-3.5 space-y-2 text-xs sm:text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-bold text-[var(--color-text)]">
                        {selectedStoreItem.title}
                      </p>
                      <Tag
                        label={t(
                          getDeliveryTypeBadgeKey(selectedStoreItem.deliveryType),
                        )}
                        variant={getDeliveryTypeBadgeVariant(
                          selectedStoreItem.deliveryType,
                        )}
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs text-[var(--color-muted)] tabular-nums-strict">
                      <span>{t('club.store.modal.itemPrice')}</span>
                      <span className="font-bold text-[var(--color-primary)]">
                        {toPersianDigits(selectedStoreItem.coinPrice)}{' '}
                        {t('club.unit.coin')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-[var(--color-muted)] tabular-nums-strict">
                      <span>{t('club.store.modal.balanceBefore')}</span>
                      <span className="font-semibold text-[var(--color-text)]">
                        {toPersianDigits(balance)} {t('club.unit.coin')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-[var(--color-muted)] pt-1.5 border-t border-[var(--color-border)] tabular-nums-strict">
                      <span>{t('club.store.modal.balanceAfter')}</span>
                      <span className="font-bold text-[var(--color-text)]">
                        {toPersianDigits(
                          Math.max(0, balance - selectedStoreItem.coinPrice),
                        )}{' '}
                        {t('club.unit.coin')}
                      </span>
                    </div>
                    {selectedStoreItem.deliveryType === 'manual_delivery' &&
                      selectedStoreItem.deliveryHint && (
                        <p className="text-[11px] text-[var(--color-muted)] pt-1">
                          {selectedStoreItem.deliveryHint}
                        </p>
                      )}
                  </div>

                  {selectedStoreItem.deliveryType === 'manual_delivery' ? (
                    <div className="space-y-3">
                      <p className="text-xs font-semibold text-[var(--color-text)]">
                        {t('club.shipping.formHeading')}
                      </p>
                      {purchaseModalError && (
                        <Alert
                          variant="error"
                          message={purchaseModalError}
                          onDismiss={() => setPurchaseModalError(null)}
                        />
                      )}
                      <ClubShippingAddressFormFields
                        idPrefix="club-store-shipping"
                        value={purchaseShippingDraft}
                        onChange={setPurchaseShippingDraft}
                        disabled={isPurchasing}
                      />
                    </div>
                  ) : (
                    <p className="text-xs text-[var(--color-muted)] leading-relaxed">
                      {t('club.store.modal.instantDeliveryHint')}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[var(--color-border)]">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isPurchasing}
                      onClick={handleClosePurchaseModal}
                    >
                      {t('common.cancel')}
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={isPurchasing}
                      onClick={() => void handleConfirmPurchase()}
                    >
                      {t('club.store.modal.confirmButton')}
                    </Button>
                  </div>
                </>
              )
            )}
          </div>
        </div>
      )}

      {/* Order Shipping Address Modal (for Wheel/Lottery prizes & editing pending orders) */}
      {shippingModalOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
          onClick={handleCloseOrderShippingModal}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="club-order-shipping-modal-title"
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-[var(--radius-card)] bg-[var(--color-surface)] border border-[var(--color-border)] shadow-xl p-5 sm:p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-0.5">
                <h2
                  id="club-order-shipping-modal-title"
                  className="text-base sm:text-lg font-bold text-[var(--color-text)]"
                >
                  {shippingModalOrder.shippingInfo
                    ? t('club.shipping.editModalTitle')
                    : t('club.shipping.modalTitle')}
                </h2>
                <p className="text-xs text-[var(--color-muted)]">
                  {shippingModalOrder.itemTitle}
                </p>
              </div>
              <button
                type="button"
                disabled={isSavingOrderShipping}
                onClick={handleCloseOrderShippingModal}
                className="p-1 rounded-[var(--radius-control)] text-[var(--color-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-alt)]"
                aria-label={t('common.close')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {orderShippingError && (
              <Alert
                variant="error"
                message={orderShippingError}
                onDismiss={() => setOrderShippingError(null)}
              />
            )}

            <ClubShippingAddressFormFields
              idPrefix="club-order-shipping"
              value={orderShippingDraft}
              onChange={setOrderShippingDraft}
              disabled={isSavingOrderShipping}
            />

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[var(--color-border)]">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isSavingOrderShipping}
                onClick={handleCloseOrderShippingModal}
              >
                {t('common.cancel')}
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={isSavingOrderShipping}
                onClick={() => void handleSubmitOrderShipping()}
              >
                {t('club.shipping.saveButton')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </MainLayout>
  );
}
