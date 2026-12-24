import {
  Bookmark,
  Download,
  MessageSquarePlus,
  SlidersHorizontal,
  StickyNote,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { RouteLoadingFallback } from '../../components/RouteLoadingFallback';
import { PageHeader } from '../../components/ui';
import { MainLayout } from '../../layouts/MainLayout';
import type { ResourceKey } from '../../resources/fa';
import { toPersianDigits } from '../../resources/formatters';
import { t } from '../../resources/i18n';
import { navigateToHash } from '../../router/HashRouter';
import {
  extractProfileTabFromRoute,
  type ProfileTabId,
} from './profile/types';

export interface ProfilePageProps {
  currentRoute: string;
}

const ProfileInfoTab = lazy(() => import('./profile/ProfileInfoTab'));
const ProfileBookmarksTab = lazy(() => import('./profile/ProfileBookmarksTab'));
const ProfileDownloadsTab = lazy(() => import('./profile/ProfileDownloadsTab'));
const ProfileRequestsTab = lazy(() => import('./profile/ProfileRequestsTab'));
const ProfilePersonalizationTab = lazy(
  () => import('./profile/ProfilePersonalizationTab'),
);
const ProfileStudyOfflineTab = lazy(
  () => import('./profile/ProfileStudyOfflineTab'),
);
const ProfileDangerZoneTab = lazy(() => import('./profile/ProfileDangerZoneTab'));

export function ProfilePage({ currentRoute }: ProfilePageProps) {
  const { currentUser, isAuthReady, isContentRequestsEnabled } = useAuth();
  const [bookmarksCount, setBookmarksCount] = useState<number>(0);

  const rawActiveTab = useMemo(
    () => extractProfileTabFromRoute(currentRoute),
    [currentRoute],
  );
  const activeTab: ProfileTabId =
    rawActiveTab === 'requests' && !isContentRequestsEnabled ? 'info' : rawActiveTab;

  // Route guard: redirect guests cleanly with exact returnUrl
  useEffect(() => {
    if (!isAuthReady) {
      return;
    }
    if (!currentUser || !currentUser.isActive || currentUser.isDeleted) {
      const targetReturnHash = currentRoute.startsWith('#')
        ? currentRoute
        : `#${currentRoute.startsWith('/') ? currentRoute : `/${currentRoute}`}`;
      navigateToHash(`/account/login?returnUrl=${encodeURIComponent(targetReturnHash)}`);
    }
  }, [isAuthReady, currentUser, currentRoute]);

  const handleSelectTab = (tabId: ProfileTabId) => {
    navigateToHash(
      tabId === 'info' ? '/account/profile' : `/account/profile?tab=${tabId}`,
    );
  };

  if (!isAuthReady || !currentUser || !currentUser.isActive || currentUser.isDeleted) {
    return (
      <MainLayout currentRoute={currentRoute}>
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-8 text-center text-sm text-[var(--color-muted)]">
            {t('profile.loading')}
          </div>
        </div>
      </MainLayout>
    );
  }

  const roleLabel = t(`profile.role.${currentUser.role}` as ResourceKey);

  const tabItems: Array<{
    id: ProfileTabId;
    label: string;
    icon: typeof UserIcon;
    danger?: boolean;
  }> = [
    { id: 'info', label: t('profile.tab.info'), icon: UserIcon },
    {
      id: 'bookmarks',
      label:
        bookmarksCount > 0
          ? t('profile.tab.bookmarksCount', { count: toPersianDigits(bookmarksCount) })
          : t('profile.tab.bookmarks'),
      icon: Bookmark,
    },
    { id: 'study', label: t('profile.tab.study'), icon: StickyNote },
    { id: 'downloads', label: t('profile.tab.downloads'), icon: Download },
    ...(isContentRequestsEnabled
      ? [
          {
            id: 'requests' as ProfileTabId,
            label: t('profile.tab.requests'),
            icon: MessageSquarePlus,
          },
        ]
      : []),
    { id: 'personalization', label: t('profile.tab.personalization'), icon: SlidersHorizontal },
    { id: 'danger', label: t('profile.tab.danger'), icon: Trash2, danger: true },
  ];

  const standardTabs = tabItems.filter((tab) => !tab.danger);
  const dangerTab = tabItems.find((tab) => tab.danger);

  return (
    <MainLayout currentRoute={currentRoute}>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Profile Header */}
        <PageHeader
          eyebrow={roleLabel}
          eyebrowIcon={<UserIcon aria-hidden="true" />}
          tone="brand"
          title={t('profile.pageTitle')}
          subtitle={t('profile.pageSubtitle')}
        />

        {/* Single-row Desktop Tab Navigation with smooth horizontal scroll on narrower screens */}
        <nav
          aria-label={t('profile.tabs.ariaLabel')}
          className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[16px] shadow-[var(--shadow-card)] p-2 flex flex-nowrap items-center gap-1.5 overflow-x-auto"
        >
          {standardTabs.map((tab) => {
            const Icon = tab.icon;
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectTab(tab.id)}
                aria-current={isSelected ? 'page' : undefined}
                className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 text-xs sm:text-[13px] font-semibold rounded-full transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)] ${
                  isSelected
                    ? 'bg-[var(--brand-primary)] text-[var(--brand-on-primary)]'
                    : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}

          {dangerTab && (() => {
            const DangerIcon = dangerTab.icon;
            const isSelected = activeTab === dangerTab.id;
            return (
              <div className="flex items-center ms-auto ps-2 border-s border-[var(--border-subtle)] shrink-0">
                <button
                  key={dangerTab.id}
                  type="button"
                  onClick={() => handleSelectTab(dangerTab.id)}
                  aria-current={isSelected ? 'page' : undefined}
                  className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 text-xs sm:text-[13px] font-semibold rounded-full transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)] ${
                    isSelected
                      ? 'bg-[var(--color-error-bg)] text-[var(--color-error-text)]'
                      : 'bg-transparent text-[var(--color-error-text)] hover:bg-[var(--color-error-bg)]'
                  }`}
                >
                  <DangerIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{dangerTab.label}</span>
                </button>
              </div>
            );
          })()}
        </nav>

        <div key={activeTab} className="rassam-tab-panel">
          <Suspense fallback={<RouteLoadingFallback compact />}>
            {activeTab === 'info' && <ProfileInfoTab currentUser={currentUser} />}
            {activeTab === 'bookmarks' && (
              <ProfileBookmarksTab
                currentUser={currentUser}
                onBookmarksCountChange={setBookmarksCount}
              />
            )}
            {activeTab === 'downloads' && <ProfileDownloadsTab currentUser={currentUser} />}
            {activeTab === 'requests' && isContentRequestsEnabled && (
              <ProfileRequestsTab currentUser={currentUser} />
            )}
            {activeTab === 'personalization' && (
              <ProfilePersonalizationTab currentUser={currentUser} />
            )}
            {activeTab === 'study' && <ProfileStudyOfflineTab currentUser={currentUser} />}
            {activeTab === 'danger' && <ProfileDangerZoneTab currentUser={currentUser} />}
          </Suspense>
        </div>
      </div>
    </MainLayout>
  );
}
