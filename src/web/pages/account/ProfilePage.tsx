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
import { Tag } from '../../components/ui';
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

  return (
    <MainLayout currentRoute={currentRoute}>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Profile Header */}
        <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] flex items-center justify-center shrink-0">
              <UserIcon className="w-6 h-6 text-[var(--color-primary)]" aria-hidden="true" />
            </div>
            <div className="min-w-0 space-y-1">
              <h1 className="text-lg sm:text-2xl font-bold text-[var(--color-text)] truncate">
                {t('profile.pageTitle')}
              </h1>
              <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
                {t('profile.pageSubtitle')}
              </p>
            </div>
          </div>

          <Tag label={roleLabel} variant="neutral" />
        </section>

        {/* Responsive Tab Navigation */}
        <nav
          aria-label={t('profile.tabs.ariaLabel')}
          className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-2 flex flex-wrap gap-1.5"
        >
          {tabItems.map((tab) => {
            const Icon = tab.icon;
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectTab(tab.id)}
                aria-current={isSelected ? 'page' : undefined}
                className={`inline-flex items-center gap-2 min-h-[40px] px-3 py-2 text-xs sm:text-sm font-medium rounded-[var(--radius-control)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-primary)] ${
                  isSelected
                    ? tab.danger
                      ? 'bg-[var(--color-error-bg)] text-[var(--color-error-text)] border border-[var(--color-error-border)] font-semibold'
                      : 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] font-semibold'
                    : tab.danger
                      ? 'text-[var(--color-error-text)] hover:bg-[var(--color-error-bg)]'
                      : 'text-[var(--color-text)] hover:bg-[var(--color-surface-alt)]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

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
    </MainLayout>
  );
}
