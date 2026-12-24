import {
  Disc3,
  History,
  MessageSquare,
  PackageCheck,
  RotateCcw,
  Save,
  Search,
  Settings,
  ShoppingBag,
  SlidersHorizontal,
  Ticket,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ALL_CLUB_ACTIVITY_TYPES,
  DEFAULT_CLUB_RULES_CONFIG,
  DEFAULT_CLUB_WHEEL_CONFIG,
  type ClubActivityType,
  type ClubLedgerEntry,
  type ClubLottery,
  type ClubLotteryTicket,
  type ClubOrder,
  type ClubRulesConfig,
  type ClubSmsCampaign,
  type ClubSmsCampaignType,
  type ClubStoreItem,
  type ClubWheelConfig,
} from '../../../core/services/clubBackendAdapter';
import type { ClubSmsAdapterStatus } from '../../../core/services/clubService';
import { useAuth } from '../../auth/AuthContext';
import {
  CLUB_STATE_CHANGED_EVENT,
  ClubCoinIcon,
} from '../../components/club/ClubRewardToast';
import { Alert, Button, Tag } from '../../components/ui';
import { AdminClubLotteriesTab } from '../components/club/AdminClubLotteriesTab';
import { AdminClubOrdersTab } from '../components/club/AdminClubOrdersTab';
import { AdminClubSmsTab } from '../components/club/AdminClubSmsTab';
import { AdminClubStoreTab } from '../components/club/AdminClubStoreTab';
import { AdminClubWheelTab } from '../components/club/AdminClubWheelTab';
import type { ResourceKey } from '../../resources/fa';
import {
  formatJalaliDateTimePersian,
  toPersianDigits,
} from '../../resources/formatters';
import { t } from '../../resources/i18n';
import { navigateToHash } from '../../router/HashRouter';
import { appContainer } from '../../services/appContainer';
import { AdminLayout } from '../AdminLayout';

export interface AdminClubPageProps {
  currentRoute: string;
}

type AdminClubTabId =
  | 'rules'
  | 'store'
  | 'wheel'
  | 'lotteries'
  | 'sms'
  | 'orders'
  | 'ledger';

function cloneRules(src: Readonly<ClubRulesConfig>): ClubRulesConfig {
  return {
    ...src,
    dailyStreakRewards: [...src.dailyStreakRewards] as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ],
  };
}

function getActivityLabelKey(type: ClubActivityType): ResourceKey {
  return `club.activity.${type}` as ResourceKey;
}

export function AdminClubPage({ currentRoute }: AdminClubPageProps) {
  const { currentUser } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminClubTabId>('rules');
  const [isClubEnabled, setIsClubEnabled] = useState<boolean>(false);
  const [rules, setRules] = useState<ClubRulesConfig>(() =>
    cloneRules(DEFAULT_CLUB_RULES_CONFIG),
  );
  const [ledger, setLedger] = useState<ClubLedgerEntry[]>([]);
  const [storeEnabled, setStoreEnabled] = useState<boolean>(true);
  const [storeItems, setStoreItems] = useState<ClubStoreItem[]>([]);
  const [wheelConfig, setWheelConfig] = useState<ClubWheelConfig>(() => ({
    ...DEFAULT_CLUB_WHEEL_CONFIG,
    segments: [],
  }));
  const [orders, setOrders] = useState<ClubOrder[]>([]);
  const [lotteriesEnabled, setLotteriesEnabled] = useState<boolean>(true);
  const [lotteries, setLotteries] = useState<ClubLottery[]>([]);
  const [lotteryTickets, setLotteryTickets] = useState<ClubLotteryTicket[]>([]);
  const [smsCampaigns, setSmsCampaigns] = useState<ClubSmsCampaign[]>([]);
  const [smsAdapterStatus, setSmsAdapterStatus] =
    useState<ClubSmsAdapterStatus | null>(null);
  const [smsPrefillLotteryId, setSmsPrefillLotteryId] = useState<string | null>(
    null,
  );
  const [smsPrefillType, setSmsPrefillType] =
    useState<ClubSmsCampaignType>('lottery_announcement');
  const [activityFilter, setActivityFilter] = useState<ClubActivityType | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);

  const loadAll = useCallback(async () => {
    setIsLoading(true);
    try {
      await appContainer.ensureInitializedAtStartup();
      const [
        flags,
        loadedRules,
        ledgerRes,
        loadedStoreEnabled,
        loadedStoreItems,
        loadedWheelConfig,
        ordersRes,
        loadedLotteriesConfig,
        ticketsRes,
        smsRes,
        smsStatusRes,
      ] = await Promise.all([
        appContainer.extensionSettingsService.getPublicExtensionFlagsAsync(),
        appContainer.clubService.getRulesConfigAsync(),
        appContainer.clubService.listAdminLedgerAsync(currentUser),
        appContainer.clubService.getStoreEnabledAsync(),
        appContainer.clubService.listStoreItemsAsync(),
        appContainer.clubService.getWheelConfigAsync(),
        appContainer.clubService.listAdminOrdersAsync(currentUser),
        appContainer.clubService.getLotteriesConfigAsync(),
        appContainer.clubService.listAllLotteryTicketsAdminAsync(currentUser),
        appContainer.clubService.listSmsCampaignsAsync(currentUser),
        appContainer.clubService.getSmsAdapterStatusAsync(currentUser),
      ]);
      setIsClubEnabled(flags.clubModuleEnabled);
      setRules(cloneRules(loadedRules));
      setStoreEnabled(loadedStoreEnabled);
      setStoreItems(loadedStoreItems);
      setWheelConfig(loadedWheelConfig);
      setLotteriesEnabled(loadedLotteriesConfig.lotteriesEnabled);
      setLotteries(loadedLotteriesConfig.lotteries);
      if (ledgerRes.ok && ledgerRes.data) {
        setLedger(ledgerRes.data);
      } else {
        setLedger([]);
      }
      if (ordersRes.ok && ordersRes.data) {
        setOrders(ordersRes.data);
      } else {
        setOrders([]);
      }
      if (ticketsRes.ok && ticketsRes.data) {
        setLotteryTickets(ticketsRes.data);
      } else {
        setLotteryTickets([]);
      }
      if (smsRes.ok && smsRes.data) {
        setSmsCampaigns(smsRes.data);
      } else {
        setSmsCampaigns([]);
      }
      if (smsStatusRes.ok && smsStatusRes.data) {
        setSmsAdapterStatus(smsStatusRes.data);
      } else {
        setSmsAdapterStatus(null);
      }
    } finally {
      setIsLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    void loadAll();
    const handleRefresh = () => {
      void loadAll();
    };
    window.addEventListener('meraj:extensions-changed', handleRefresh);
    window.addEventListener(CLUB_STATE_CHANGED_EVENT, handleRefresh);
    return () => {
      window.removeEventListener('meraj:extensions-changed', handleRefresh);
      window.removeEventListener(CLUB_STATE_CHANGED_EVENT, handleRefresh);
    };
  }, [loadAll]);

  const updateNumericField = (
    field: Exclude<keyof ClubRulesConfig, 'dailyStreakRewards'>,
    raw: string,
  ) => {
    const parsed = raw.trim() === '' ? 0 : Number.parseInt(raw, 10);
    setRules((prev) => ({
      ...prev,
      [field]: Number.isFinite(parsed) ? parsed : 0,
    }));
  };

  const updateStreakDay = (dayIndexZeroBased: number, raw: string) => {
    const parsed = raw.trim() === '' ? 0 : Number.parseInt(raw, 10);
    setRules((prev) => {
      const nextStreak = [...prev.dailyStreakRewards] as [
        number,
        number,
        number,
        number,
        number,
        number,
        number,
      ];
      nextStreak[dayIndexZeroBased] = Number.isFinite(parsed) ? parsed : 0;
      return { ...prev, dailyStreakRewards: nextStreak };
    });
  };

  const handleSaveRules = async (event: FormEvent) => {
    event.preventDefault();
    setFeedback(null);
    setIsSaving(true);
    try {
      const res = await appContainer.clubService.saveRulesConfigAsync(
        currentUser,
        rules,
      );
      if (!res.ok || !res.data) {
        setFeedback({
          variant: 'error',
          message: res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('admin.club.error.invalidRules'),
        });
        return;
      }
      setRules(cloneRules(res.data));
      window.dispatchEvent(new CustomEvent(CLUB_STATE_CHANGED_EVENT));
      setFeedback({
        variant: 'success',
        message: t('admin.club.rules.saved'),
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetDefaults = () => {
    setRules(cloneRules(DEFAULT_CLUB_RULES_CONFIG));
    setFeedback(null);
  };

  const filteredLedger = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ledger.filter((entry) => {
      if (activityFilter !== 'all' && entry.activityType !== activityFilter) {
        return false;
      }
      if (q) {
        const hay = `${entry.userDisplayName} ${entry.userId} ${entry.title}`.toLowerCase();
        if (!hay.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [ledger, activityFilter, searchQuery]);

  const ledgerSummary = useMemo(() => {
    let totalGranted = 0;
    const uniqueUsers = new Set<number>();
    for (const entry of ledger) {
      if (entry.delta > 0) {
        totalGranted += entry.delta;
      }
      uniqueUsers.add(entry.userId);
    }
    return {
      totalEntries: ledger.length,
      totalGranted,
      uniqueUsers: uniqueUsers.size,
    };
  }, [ledger]);

  const pendingOrdersCount = useMemo(
    () =>
      orders.filter(
        (o) => o.status === 'pending_delivery' || o.status === 'awaiting_address',
      ).length,
    [orders],
  );

  return (
    <AdminLayout currentRoute={currentRoute}>
      <div className="space-y-6">
        {/* Header Card */}
        <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
              <ClubCoinIcon className="w-5 h-5 text-[var(--color-primary)] shrink-0" />
              <h1 className="text-lg sm:text-xl font-bold text-[var(--color-text)] truncate">
                {t('admin.club.title')}
              </h1>
              <Tag
                label={
                  isClubEnabled
                    ? t('admin.settings.flagEnabled')
                    : t('admin.settings.flagDisabled')
                }
                variant={isClubEnabled ? 'success' : 'neutral'}
              />
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              startIcon={<Settings className="w-4 h-4" />}
              onClick={() => navigateToHash('/admin/settings')}
            >
              {t('admin.club.openSettingsShortcut')}
            </Button>
          </div>
          <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
            {t('admin.club.subtitle')}
          </p>
        </section>

        {/* Non-blocking warning when Club module is OFF publicly */}
        {!isLoading && !isClubEnabled && (
          <Alert
            variant="warning"
            title={t('admin.club.disabledBannerTitle')}
            message={t('admin.club.disabledBannerBody')}
          />
        )}

        {/* KPI Strip */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-4">
            <p className="text-xs font-medium text-[var(--color-muted)]">
              {t('admin.club.kpi.totalTransactions')}
            </p>
            <p className="mt-2 text-2xl font-bold text-[var(--color-text)] tabular-nums-strict">
              {toPersianDigits(ledgerSummary.totalEntries)}
            </p>
          </div>
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-4">
            <p className="text-xs font-medium text-[var(--color-muted)]">
              {t('admin.club.kpi.totalCoinsGranted')}
            </p>
            <p className="mt-2 text-2xl font-bold text-[var(--color-primary)] tabular-nums-strict">
              {toPersianDigits(ledgerSummary.totalGranted)}
            </p>
          </div>
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-4">
            <p className="text-xs font-medium text-[var(--color-muted)]">
              {t('admin.club.kpi.activeMembers')}
            </p>
            <p className="mt-2 text-2xl font-bold text-[var(--color-text)] tabular-nums-strict">
              {toPersianDigits(ledgerSummary.uniqueUsers)}
            </p>
          </div>
        </section>

        {/* Admin Club Tabs */}
        <div
          role="tablist"
          aria-label={t('admin.club.title')}
          className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-2 flex flex-wrap items-center gap-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'rules'}
            onClick={() => setActiveTab('rules')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-[var(--radius-control)] text-xs sm:text-sm font-semibold transition-colors ${
              activeTab === 'rules'
                ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)]'
                : 'text-[var(--color-text)] hover:bg-[var(--color-surface-alt)]'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('admin.club.tab.rules')}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'store'}
            onClick={() => setActiveTab('store')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-[var(--radius-control)] text-xs sm:text-sm font-semibold transition-colors ${
              activeTab === 'store'
                ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)]'
                : 'text-[var(--color-text)] hover:bg-[var(--color-surface-alt)]'
            }`}
          >
            <ShoppingBag className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('admin.club.tab.store')}</span>
            <span className="text-[11px] opacity-85 tabular-nums-strict">
              ({toPersianDigits(storeItems.length)})
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'wheel'}
            onClick={() => setActiveTab('wheel')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-[var(--radius-control)] text-xs sm:text-sm font-semibold transition-colors ${
              activeTab === 'wheel'
                ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)]'
                : 'text-[var(--color-text)] hover:bg-[var(--color-surface-alt)]'
            }`}
          >
            <Disc3 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('admin.club.tab.wheel')}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'lotteries'}
            onClick={() => setActiveTab('lotteries')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-[var(--radius-control)] text-xs sm:text-sm font-semibold transition-colors ${
              activeTab === 'lotteries'
                ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)]'
                : 'text-[var(--color-text)] hover:bg-[var(--color-surface-alt)]'
            }`}
          >
            <Ticket className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('admin.club.tab.lotteries')}</span>
            <span className="text-[11px] opacity-85 tabular-nums-strict">
              ({toPersianDigits(lotteries.length)})
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'sms'}
            onClick={() => setActiveTab('sms')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-[var(--radius-control)] text-xs sm:text-sm font-semibold transition-colors ${
              activeTab === 'sms'
                ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)]'
                : 'text-[var(--color-text)] hover:bg-[var(--color-surface-alt)]'
            }`}
          >
            <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('admin.club.tab.sms')}</span>
            <span className="text-[11px] opacity-85 tabular-nums-strict">
              ({toPersianDigits(smsCampaigns.length)})
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'orders'}
            onClick={() => setActiveTab('orders')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-[var(--radius-control)] text-xs sm:text-sm font-semibold transition-colors ${
              activeTab === 'orders'
                ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)]'
                : 'text-[var(--color-text)] hover:bg-[var(--color-surface-alt)]'
            }`}
          >
            <PackageCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('admin.club.tab.orders')}</span>
            {pendingOrdersCount > 0 && (
              <span className="text-[11px] font-bold tabular-nums-strict px-1.5 py-0.5 rounded-[var(--radius-control)] bg-[var(--color-warning-bg)] text-[var(--color-warning-text)]">
                {toPersianDigits(pendingOrdersCount)}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'ledger'}
            onClick={() => setActiveTab('ledger')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-[var(--radius-control)] text-xs sm:text-sm font-semibold transition-colors ${
              activeTab === 'ledger'
                ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)]'
                : 'text-[var(--color-text)] hover:bg-[var(--color-surface-alt)]'
            }`}
          >
            <History className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('admin.club.tab.ledger')}</span>
            <span className="text-[11px] opacity-85 tabular-nums-strict">
              ({toPersianDigits(ledger.length)})
            </span>
          </button>
        </div>

        {feedback && (
          <Alert
            variant={feedback.variant}
            message={feedback.message}
            onDismiss={() => setFeedback(null)}
          />
        )}

        {/* TAB 1: Coin Rules & 7-Day Streak Configuration */}
        {activeTab === 'rules' && (
          <form
            onSubmit={(e) => void handleSaveRules(e)}
            className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-6"
          >
            {/* Group 1: Content View / Read */}
            <div className="space-y-3">
              <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)] pb-2 border-b border-[var(--color-border)]">
                {t('admin.club.section.content')}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
                <div className="space-y-1.5">
                  <label
                    htmlFor="club-rule-content-coins"
                    className="block text-xs font-medium text-[var(--color-text)]"
                  >
                    {t('admin.club.field.contentViewCoins')}
                  </label>
                  <input
                    id="club-rule-content-coins"
                    type="number"
                    dir="ltr"
                    min={0}
                    max={1000}
                    value={rules.contentViewCoins}
                    onChange={(e) => updateNumericField('contentViewCoins', e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-sm font-mono tabular-nums-strict"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="club-rule-media-pct"
                    className="block text-xs font-medium text-[var(--color-text)]"
                  >
                    {t('admin.club.field.minMediaWatchPercent')}
                  </label>
                  <input
                    id="club-rule-media-pct"
                    type="number"
                    dir="ltr"
                    min={10}
                    max={100}
                    value={rules.minMediaWatchPercent}
                    onChange={(e) =>
                      updateNumericField('minMediaWatchPercent', e.target.value)
                    }
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-sm font-mono tabular-nums-strict"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="club-rule-nonmedia-sec"
                    className="block text-xs font-medium text-[var(--color-text)]"
                  >
                    {t('admin.club.field.minNonMediaViewSeconds')}
                  </label>
                  <input
                    id="club-rule-nonmedia-sec"
                    type="number"
                    dir="ltr"
                    min={5}
                    max={600}
                    value={rules.minNonMediaViewSeconds}
                    onChange={(e) =>
                      updateNumericField('minNonMediaViewSeconds', e.target.value)
                    }
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-sm font-mono tabular-nums-strict"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="club-rule-content-cap"
                    className="block text-xs font-medium text-[var(--color-text)]"
                  >
                    {t('admin.club.field.dailyContentCoinCap')}
                  </label>
                  <input
                    id="club-rule-content-cap"
                    type="number"
                    dir="ltr"
                    min={0}
                    max={10000}
                    value={rules.dailyContentCoinCap}
                    onChange={(e) =>
                      updateNumericField('dailyContentCoinCap', e.target.value)
                    }
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-sm font-mono tabular-nums-strict"
                  />
                </div>
              </div>
            </div>

            {/* Group 2: Games */}
            <div className="space-y-3">
              <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)] pb-2 border-b border-[var(--color-border)]">
                {t('admin.club.section.games')}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                <div className="space-y-1.5">
                  <label
                    htmlFor="club-rule-game-coins"
                    className="block text-xs font-medium text-[var(--color-text)]"
                  >
                    {t('admin.club.field.gameCompleteCoins')}
                  </label>
                  <input
                    id="club-rule-game-coins"
                    type="number"
                    dir="ltr"
                    min={0}
                    max={1000}
                    value={rules.gameCompleteCoins}
                    onChange={(e) => updateNumericField('gameCompleteCoins', e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-sm font-mono tabular-nums-strict"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="club-rule-game-sec"
                    className="block text-xs font-medium text-[var(--color-text)]"
                  >
                    {t('admin.club.field.minGameDurationSeconds')}
                  </label>
                  <input
                    id="club-rule-game-sec"
                    type="number"
                    dir="ltr"
                    min={5}
                    max={600}
                    value={rules.minGameDurationSeconds}
                    onChange={(e) =>
                      updateNumericField('minGameDurationSeconds', e.target.value)
                    }
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-sm font-mono tabular-nums-strict"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="club-rule-game-cap"
                    className="block text-xs font-medium text-[var(--color-text)]"
                  >
                    {t('admin.club.field.dailyGameCoinCap')}
                  </label>
                  <input
                    id="club-rule-game-cap"
                    type="number"
                    dir="ltr"
                    min={0}
                    max={10000}
                    value={rules.dailyGameCoinCap}
                    onChange={(e) => updateNumericField('dailyGameCoinCap', e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-sm font-mono tabular-nums-strict"
                  />
                </div>
              </div>
            </div>

            {/* Group 3: Admin-Approved Contributions & Overall Cap */}
            <div className="space-y-3">
              <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)] pb-2 border-b border-[var(--color-border)]">
                {t('admin.club.section.contributionsAndCap')}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
                <div className="space-y-1.5">
                  <label
                    htmlFor="club-rule-submission-coins"
                    className="flex items-end sm:min-h-[2.25rem] text-xs font-medium text-[var(--color-text)] leading-snug"
                  >
                    {t('admin.club.field.approvedContentSubmissionCoins')}
                  </label>
                  <input
                    id="club-rule-submission-coins"
                    type="number"
                    dir="ltr"
                    min={0}
                    max={2000}
                    value={rules.approvedContentSubmissionCoins}
                    onChange={(e) =>
                      updateNumericField('approvedContentSubmissionCoins', e.target.value)
                    }
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-sm font-mono tabular-nums-strict"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="club-rule-vow-coins"
                    className="flex items-end sm:min-h-[2.25rem] text-xs font-medium text-[var(--color-text)] leading-snug"
                  >
                    {t('admin.club.field.approvedNonFinancialVowCoins')}
                  </label>
                  <input
                    id="club-rule-vow-coins"
                    type="number"
                    dir="ltr"
                    min={0}
                    max={2000}
                    value={rules.approvedNonFinancialVowCoins}
                    onChange={(e) =>
                      updateNumericField('approvedNonFinancialVowCoins', e.target.value)
                    }
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-sm font-mono tabular-nums-strict"
                  />
                  <p className="text-[11px] text-[var(--color-muted)]">
                    {t('admin.club.field.vowNonFinancialOnlyHint')}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="club-rule-total-cap"
                    className="flex items-end sm:min-h-[2.25rem] text-xs font-medium text-[var(--color-text)] leading-snug"
                  >
                    {t('admin.club.field.dailyTotalCoinCap')}
                  </label>
                  <input
                    id="club-rule-total-cap"
                    type="number"
                    dir="ltr"
                    min={0}
                    max={20000}
                    value={rules.dailyTotalCoinCap}
                    onChange={(e) => updateNumericField('dailyTotalCoinCap', e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-sm font-mono tabular-nums-strict"
                  />
                  <p className="text-[11px] text-[var(--color-muted)]">
                    {t('admin.club.field.dailyTotalCapHint')}
                  </p>
                </div>
              </div>
            </div>

            {/* Group 4: 7-Day Daily Streak Array */}
            <div className="space-y-3">
              <div className="pb-2 border-b border-[var(--color-border)] space-y-1">
                <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
                  {t('admin.club.section.dailyStreak')}
                </h2>
                <p className="text-xs text-[var(--color-muted)]">
                  {t('admin.club.section.dailyStreakHint')}
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 items-end">
                {rules.dailyStreakRewards.map((coins, idx) => (
                  <div key={`admin-streak-${idx + 1}`} className="space-y-1.5">
                    <label
                      htmlFor={`club-rule-streak-day-${idx + 1}`}
                      className="block text-xs font-semibold text-[var(--color-text)] tabular-nums-strict"
                    >
                      {t('club.streak.dayLabel', {
                        day: toPersianDigits(idx + 1),
                      })}
                    </label>
                    <input
                      id={`club-rule-streak-day-${idx + 1}`}
                      type="number"
                      dir="ltr"
                      min={0}
                      max={2000}
                      value={coins}
                      onChange={(e) => updateStreakDay(idx, e.target.value)}
                      className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-sm text-center font-mono tabular-nums-strict"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Actions */}
            <div className="pt-3 border-t border-[var(--color-border)] flex flex-wrap items-center justify-end gap-2.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isSaving}
                startIcon={<RotateCcw className="w-4 h-4" />}
                onClick={handleResetDefaults}
              >
                {t('admin.club.rules.resetDefaultsButton')}
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={isSaving}
                startIcon={<Save className="w-4 h-4" />}
              >
                {t('admin.club.rules.saveButton')}
              </Button>
            </div>
          </form>
        )}

        {/* TAB 2: Store Management */}
        {activeTab === 'store' && (
          <AdminClubStoreTab
            currentUser={currentUser}
            storeEnabled={storeEnabled}
            items={storeItems}
            onReload={loadAll}
          />
        )}

        {/* TAB 3: Wheel of Fortune Management */}
        {activeTab === 'wheel' && (
          <AdminClubWheelTab
            currentUser={currentUser}
            config={wheelConfig}
            onReload={loadAll}
          />
        )}

        {/* TAB 3B: Multi-Winner Lotteries Management */}
        {activeTab === 'lotteries' && (
          <AdminClubLotteriesTab
            currentUser={currentUser}
            lotteriesEnabled={lotteriesEnabled}
            lotteries={lotteries}
            allTickets={lotteryTickets}
            onReload={loadAll}
            onOpenSmsForLottery={(lotteryId, defaultType) => {
              setSmsPrefillLotteryId(lotteryId);
              setSmsPrefillType(defaultType);
              setActiveTab('sms');
            }}
          />
        )}

        {/* TAB 3C: Dual SMS Notification Campaigns */}
        {activeTab === 'sms' && (
          <AdminClubSmsTab
            currentUser={currentUser}
            lotteries={lotteries}
            campaigns={smsCampaigns}
            adapterStatus={smsAdapterStatus}
            initialLotteryId={smsPrefillLotteryId}
            initialCampaignType={smsPrefillType}
            onReload={loadAll}
          />
        )}

        {/* TAB 4: Orders & Rewards Delivery */}
        {activeTab === 'orders' && (
          <AdminClubOrdersTab
            currentUser={currentUser}
            orders={orders}
            onReload={loadAll}
          />
        )}

        {/* TAB 5: User Coin Transactions Report */}
        {activeTab === 'ledger' && (
          <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-4">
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
                  placeholder={t('admin.club.ledger.searchPlaceholder')}
                  className="w-full min-h-[40px] ps-9 pe-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] placeholder:text-[var(--color-muted)] border border-[var(--color-border-strong)] text-xs sm:text-sm"
                />
              </div>

              <div className="flex items-center gap-2">
                <label
                  htmlFor="admin-club-activity-filter"
                  className="text-xs font-medium text-[var(--color-muted)] whitespace-nowrap"
                >
                  {t('admin.club.ledger.activityFilterLabel')}
                </label>
                <select
                  id="admin-club-activity-filter"
                  value={activityFilter}
                  onChange={(e) =>
                    setActivityFilter(e.target.value as ClubActivityType | 'all')
                  }
                  className="min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-xs sm:text-sm"
                >
                  <option value="all">{t('admin.club.ledger.filterAll')}</option>
                  {ALL_CLUB_ACTIVITY_TYPES.map((act) => (
                    <option key={act} value={act}>
                      {t(getActivityLabelKey(act))}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {isLoading ? (
              <div className="h-28 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] animate-pulse" />
            ) : filteredLedger.length === 0 ? (
              <p className="py-8 text-center text-sm text-[var(--color-muted)]">
                {t('admin.club.ledger.empty')}
              </p>
            ) : (
              <div className="overflow-x-auto rounded-[var(--radius-control)] border border-[var(--color-border)]">
                <table className="w-full text-start border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-[var(--color-surface-alt)] border-b border-[var(--color-border)] text-[var(--color-muted)]">
                      <th className="py-2.5 px-3 font-semibold text-start">
                        {t('club.history.col.date')}
                      </th>
                      <th className="py-2.5 px-3 font-semibold text-start">
                        {t('admin.club.ledger.col.user')}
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
                    {filteredLedger.map((entry) => (
                      <tr key={entry.id}>
                        <td className="py-3 px-3 text-[var(--color-muted)] whitespace-nowrap tabular-nums-strict">
                          {formatJalaliDateTimePersian(entry.createdAt)}
                        </td>
                        <td className="py-3 px-3 text-[var(--color-text)] font-medium whitespace-nowrap">
                          <span>{entry.userDisplayName}</span>{' '}
                          <span className="text-[11px] text-[var(--color-muted)] tabular-nums-strict">
                            (#{toPersianDigits(entry.userId)})
                          </span>
                        </td>
                        <td className="py-3 px-3 text-[var(--color-text)] whitespace-nowrap">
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
        )}
      </div>
    </AdminLayout>
  );
}
