import {
  ArrowRight,
  BookOpen,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  Compass,
  Gamepad2,
  Gift,
  HeartHandshake,
  History,
  Send,
  Sparkles,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { ClubActivityType } from '../../core/services/clubBackendAdapter';
import type { ClubUserDashboardData } from '../../core/services/clubService';
import { useAuth } from '../auth/AuthContext';
import {
  CLUB_STATE_CHANGED_EVENT,
  ClubCoinIcon,
  emitClubCoinEarnedToast,
} from '../components/club/ClubRewardToast';
import { ParticipationLoginGate } from '../components/participation/ParticipationLoginGate';
import { Alert, Button } from '../components/ui';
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

type ClubTabId = 'streak' | 'ways' | 'history';

function parseInitialTab(route: string): ClubTabId {
  const qIdx = route.indexOf('?');
  if (qIdx < 0) return 'streak';
  const raw = new URLSearchParams(route.slice(qIdx + 1)).get('tab');
  if (raw === 'ways' || raw === 'history' || raw === 'streak') {
    return raw;
  }
  return 'streak';
}

function getActivityLabelKey(type: ClubActivityType): ResourceKey {
  return `club.activity.${type}` as ResourceKey;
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

  usePageMeta({
    currentRoute,
    siteTitle,
    pageTitle: t('club.page.title'),
    description: t('club.page.subtitle'),
  });

  useEffect(() => {
    setActiveTab(parseInitialTab(currentRoute));
  }, [currentRoute]);

  const loadClubState = useCallback(async () => {
    if (!isAuthReady) {
      return;
    }
    setIsLoading(true);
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
      } else {
        setDashboard(null);
      }
    } finally {
      setIsLoading(false);
    }
  }, [currentUser, isAuthReady]);

  useEffect(() => {
    void loadClubState();
    const handleRefresh = () => {
      void loadClubState();
    };
    window.addEventListener('meraj:extensions-changed', handleRefresh);
    window.addEventListener(CLUB_STATE_CHANGED_EVENT, handleRefresh);
    return () => {
      window.removeEventListener('meraj:extensions-changed', handleRefresh);
      window.removeEventListener(CLUB_STATE_CHANGED_EVENT, handleRefresh);
    };
  }, [loadClubState]);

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
      await loadClubState();
    } finally {
      setIsClaimingStreak(false);
    }
  };

  const handleSelectTab = (tab: ClubTabId) => {
    setActiveTab(tab);
    navigateToHash(tab === 'streak' ? '/club' : `/club?tab=${tab}`, {
      replace: true,
    });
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

  const { balance, streakState, quotaToday, rules, ledger, adapterMode } = dashboard;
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

        {/* Primary Tabs (Structured cleanly for 4-B Store/Wheel & 4-C Raffles) */}
        <div
          role="tablist"
          aria-label={t('club.page.title')}
          className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-2 flex flex-wrap items-center gap-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'streak'}
            onClick={() => handleSelectTab('streak')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-[var(--radius-control)] text-xs sm:text-sm font-semibold transition-colors ${
              activeTab === 'streak'
                ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)]'
                : 'text-[var(--color-text)] hover:bg-[var(--color-surface-alt)]'
            }`}
          >
            <CalendarCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('club.tab.streak')}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'ways'}
            onClick={() => handleSelectTab('ways')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-[var(--radius-control)] text-xs sm:text-sm font-semibold transition-colors ${
              activeTab === 'ways'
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
            aria-selected={activeTab === 'history'}
            onClick={() => handleSelectTab('history')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-[var(--radius-control)] text-xs sm:text-sm font-semibold transition-colors ${
              activeTab === 'history'
                ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)]'
                : 'text-[var(--color-text)] hover:bg-[var(--color-surface-alt)]'
            }`}
          >
            <History className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('club.tab.history')}</span>
            {ledger.length > 0 && (
              <span className="text-[11px] opacity-85 tabular-nums-strict">
                ({toPersianDigits(ledger.length)})
              </span>
            )}
          </button>
        </div>

        {/* TAB 1: 7-Day Daily Login Streak */}
        {activeTab === 'streak' && (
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

        {/* TAB 2: Ways to Earn Coins (All 5 Real Paths) */}
        {activeTab === 'ways' && (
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
          </section>
        )}

        {/* TAB 3: Coin History & My Rewards */}
        {activeTab === 'history' && (
          <div className="space-y-5">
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

            {/* Ready-structure section for upcoming Store Orders & Raffle Rewards (4-B / 4-C) */}
            <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-5 sm:p-6 space-y-2">
              <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
                {t('club.rewardsSection.title')}
              </h2>
              <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
                {t('club.rewardsSection.empty')}
              </p>
            </section>
          </div>
        )}
      </div>
    </MainLayout>
  );
}
