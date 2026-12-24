import {
  Archive,
  BarChart3,
  ClipboardCheck,
  ExternalLink,
  FileText,
  FolderTree,
  Globe,
  HardDriveUpload,
  HeartHandshake,
  HelpCircle,
  Home,
  Inbox,
  KeyRound,
  Layers,
  LayoutTemplate,
  Link2,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  UserCog,
  Users,
  Vote,
  X,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useAuth } from '../auth/AuthContext';
import { RassamLogo } from '../components/brand/RassamLogo';
import { ClubCoinIcon } from '../components/club/ClubRewardToast';
import { useAgeVisualTheme } from '../components/themes/AgeThemeController';
import { Button, Tag } from '../components/ui';
import { useLocale } from '../context/LocaleContext';
import type { ResourceKey } from '../resources/fa';
import { formatNumber } from '../resources/formatters';
import { loadLocaleNamespaceAsync, t } from '../resources/i18n';
import { navigateToHash } from '../router/HashRouter';
import { appContainer } from '../services/appContainer';
import {
  ADMIN_NAV_GROUPS,
  ADMIN_ROUTES,
  canAccessAdminRouteSpec,
} from './adminNavConfig';

interface AdminLayoutProps {
  currentRoute: string;
  children: ReactNode;
}

export function renderAdminNavIcon(id: string, iconClass = 'w-4 h-4 shrink-0') {
  switch (id) {
    case 'home':
      return <Home className={iconClass} aria-hidden="true" />;
    case 'dashboard':
      return <BarChart3 className={iconClass} aria-hidden="true" />;
    case 'content':
      return <FileText className={iconClass} aria-hidden="true" />;
    case 'moderation-desk':
      return <ClipboardCheck className={iconClass} aria-hidden="true" />;
    case 'polls':
      return <Vote className={iconClass} aria-hidden="true" />;
    case 'collections':
      return <Layers className={iconClass} aria-hidden="true" />;
    case 'link-health':
      return <Link2 className={iconClass} aria-hidden="true" />;
    case 'taxonomy':
      return <FolderTree className={iconClass} aria-hidden="true" />;
    case 'requests':
      return <Inbox className={iconClass} aria-hidden="true" />;
    case 'cultural-vow':
      return <HeartHandshake className={iconClass} aria-hidden="true" />;
    case 'expert-qa':
      return <HelpCircle className={iconClass} aria-hidden="true" />;
    case 'club':
      return <ClubCoinIcon className={iconClass} />;
    case 'comments':
      return <MessageSquare className={iconClass} aria-hidden="true" />;
    case 'users':
      return <Users className={iconClass} aria-hidden="true" />;
    case 'layout':
      return <LayoutTemplate className={iconClass} aria-hidden="true" />;
    case 'portals':
      return <Globe className={iconClass} aria-hidden="true" />;
    case 'settings':
      return <Settings className={iconClass} aria-hidden="true" />;
    case 'storage-test':
      return <HardDriveUpload className={iconClass} aria-hidden="true" />;
    case 'backup':
      return <Archive className={iconClass} aria-hidden="true" />;
    case 'staff':
      return <UserCog className={iconClass} aria-hidden="true" />;
    default:
      return <ShieldCheck className={iconClass} aria-hidden="true" />;
  }
}

export function AdminLayout({ currentRoute, children }: AdminLayoutProps) {
  const {
    currentUser,
    userPermissions,
    siteTitle,
    isCommentsEnabled,
    isContentRequestsEnabled,
    logout,
  } = useAuth();
  const { language } = useLocale();
  const { isDarkTheme, setColorTheme } = useAgeVisualTheme();
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [linkHealthBadge, setLinkHealthBadge] = useState<{
    brokenCount: number;
    isStale: boolean;
  } | null>(null);
  const [pendingExpertQaCount, setPendingExpertQaCount] = useState(0);

  useEffect(() => {
    void loadLocaleNamespaceAsync('admin');
  }, []);

  useEffect(() => {
    if (!mobileDrawerOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileDrawerOpen]);

  const handleToggleTheme = () => {
    setColorTheme(isDarkTheme ? 'light_warm' : 'dark_navy');
  };

  const normalizedPath = currentRoute.split('?')[0].replace(/^#/, '').toLowerCase() || '/admin';
  const visibleItems = ADMIN_ROUTES.filter(
    (item) =>
      !(item.id === 'comments' && !isCommentsEnabled) &&
      !(item.id === 'requests' && !isContentRequestsEnabled) &&
      canAccessAdminRouteSpec(currentUser, userPermissions, item),
  );
  const canSeeLinkHealth = visibleItems.some((item) => item.id === 'link-health');
  const canSeeExpertQa = visibleItems.some((item) => item.id === 'expert-qa');

  useEffect(() => {
    if (!canSeeLinkHealth || !currentUser) {
      setLinkHealthBadge(null);
      return;
    }
    let active = true;
    void (async () => {
      try {
        const res = await appContainer.linkHealthService.getLatestReportAsync(currentUser);
        if (active && res.ok && res.data) {
          setLinkHealthBadge({
            brokenCount: res.data.summary.brokenCount,
            isStale: res.data.summary.isStale,
          });
        }
      } catch {
        // Local readout failure should never block admin navigation
      }
    })();
    return () => {
      active = false;
    };
  }, [canSeeLinkHealth, currentUser, normalizedPath]);

  useEffect(() => {
    if (!canSeeExpertQa || !currentUser) {
      setPendingExpertQaCount(0);
      return;
    }
    let active = true;
    const refreshPending = async () => {
      try {
        await appContainer.ensureInitializedAtStartup();
        const count =
          await appContainer.expertQaService.countPendingQuestionsAsync(currentUser);
        if (active) {
          setPendingExpertQaCount(count);
        }
      } catch {
        // Never block admin navigation on counter readout
      }
    };
    void refreshPending();
    const handler = () => void refreshPending();
    window.addEventListener('meraj:expert-qa-changed', handler);
    return () => {
      active = false;
      window.removeEventListener('meraj:expert-qa-changed', handler);
    };
  }, [canSeeExpertQa, currentUser, normalizedPath]);

  const roleLabelKey: ResourceKey =
    currentUser?.role === 'SuperAdmin'
      ? 'admin.role.SuperAdmin'
      : currentUser?.role === 'Staff'
        ? 'admin.role.Staff'
        : 'admin.role.Member';

  const visibleItemsById = new Map(visibleItems.map((item) => [item.id, item]));

  const renderSidebarLinks = (closeOnClick: boolean) => (
    <nav aria-label={t('admin.sidebar.ariaLabel')} className="space-y-4">
      {ADMIN_NAV_GROUPS.map((group) => {
        const groupItems = group.itemIds
          .map((id) => visibleItemsById.get(id))
          .filter((item): item is (typeof visibleItems)[number] => Boolean(item));
        if (groupItems.length === 0) {
          return null;
        }
        return (
          <div key={group.id} className="space-y-1">
            <h2 className="px-3 pb-1 text-[11px] font-semibold tracking-wide text-[var(--color-muted)] opacity-85">
              {t(group.labelKey)}
            </h2>
            <div className="space-y-0.5">
              {groupItems.map((item) => {
                const itemPath = item.path.toLowerCase();
                const isActive =
                  normalizedPath === itemPath ||
                  (item.id === 'content' && normalizedPath.startsWith('/admin/content/'));
                return (
                  <a
                    key={item.id}
                    href={item.hash}
                    onClick={() => {
                      if (closeOnClick) {
                        setMobileDrawerOpen(false);
                      }
                    }}
                    aria-current={isActive ? 'page' : undefined}
                    className={`relative flex items-center gap-2.5 px-3 py-2 text-[13px] leading-snug rounded-[var(--radius-control)] transition-all duration-150 ${
                      isActive
                        ? 'bg-[var(--brand-primary-soft)] text-[var(--color-primary)] font-bold'
                        : 'text-[var(--color-text)] hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-primary)]'
                    }`}
                  >
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-1.5 start-0 w-[3px] rounded-full bg-[var(--color-primary)]"
                      />
                    )}
                    <span
                      className={`inline-flex items-center justify-center shrink-0 ${
                        isActive ? 'text-[var(--color-primary)]' : 'text-[var(--color-muted)]'
                      }`}
                    >
                      {renderAdminNavIcon(item.id)}
                    </span>
                    <span className="flex-1 min-w-0">{t(item.labelKey)}</span>
                    {item.id === 'expert-qa' && pendingExpertQaCount > 0 && (
                      <span
                        aria-label={t('admin.expertQa.pendingBadgeAria', {
                          count: formatNumber(pendingExpertQaCount, language),
                        })}
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums-strict shrink-0 ${
                          isActive
                            ? 'bg-[var(--color-primary)] text-[var(--color-on-primary)]'
                            : 'bg-[var(--color-warning-bg)] text-[var(--color-warning-text)]'
                        }`}
                      >
                        {formatNumber(pendingExpertQaCount, language)}
                      </span>
                    )}
                    {item.id === 'link-health' &&
                      linkHealthBadge &&
                      linkHealthBadge.brokenCount > 0 && (
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums-strict shrink-0 ${
                            isActive
                              ? 'bg-[var(--color-primary)] text-[var(--color-on-primary)]'
                              : 'bg-[var(--color-error-bg)] text-[var(--color-error-text)]'
                          }`}
                        >
                          {formatNumber(linkHealthBadge.brokenCount, language)}
                        </span>
                      )}
                    {item.id === 'link-health' &&
                      linkHealthBadge &&
                      linkHealthBadge.brokenCount === 0 &&
                      linkHealthBadge.isStale && (
                        <span
                          aria-label={t('admin.linkHealth.staleBadgeAria')}
                          className="w-2 h-2 rounded-full bg-[var(--color-accent)] shrink-0"
                        />
                      )}
                  </a>
                );
              })}
            </div>
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen flex flex-col bg-[var(--color-bg)] text-[var(--color-text)]">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 bg-[var(--color-surface)] border-b border-[var(--color-border)] shadow-[0_1px_2px_rgba(24,43,73,0.04)]">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen((prev) => !prev)}
              aria-expanded={mobileDrawerOpen}
              aria-label={t('admin.topbar.menuToggleAria')}
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-[var(--radius-control)] border border-[var(--color-border)] text-[var(--color-text)] hover:bg-[var(--color-surface-alt)] transition-colors"
            >
              {mobileDrawerOpen ? (
                <X className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Menu className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            <a
              href="#/admin"
              className="flex items-center gap-2 min-w-0 font-bold text-sm sm:text-base text-[var(--color-text)]"
            >
              <RassamLogo size={28} decorative className="w-7 h-7" />
              <span className="truncate">{siteTitle || t('app.name')}</span>
            </a>

            <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 text-[11px] font-semibold rounded-full bg-[var(--brand-primary-soft)] text-[var(--color-primary)] border border-[var(--color-primary)]/20 whitespace-nowrap">
              {t('admin.brandBadge')}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {currentUser && (
              <div className="hidden xl:flex items-center gap-2 px-2.5 py-1 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] text-xs">
                <span className="font-semibold text-[var(--color-text)] max-w-[140px] truncate">
                  {currentUser.displayName}
                </span>
                <Tag
                  label={t(roleLabelKey)}
                  variant={currentUser.role === 'SuperAdmin' ? 'accent' : 'neutral'}
                />
              </div>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={handleToggleTheme}
              aria-label={t('admin.topbar.themeToggleAria')}
              startIcon={
                isDarkTheme ? (
                  <Sun className="w-3.5 h-3.5" />
                ) : (
                  <Moon className="w-3.5 h-3.5" />
                )
              }
            >
              <span className="hidden md:inline">
                {isDarkTheme
                  ? t('admin.topbar.switchToLight')
                  : t('admin.topbar.switchToDark')}
              </span>
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => navigateToHash('/')}
              startIcon={<ExternalLink className="w-3.5 h-3.5" />}
            >
              <span className="hidden md:inline">{t('admin.topbar.backToPublic')}</span>
            </Button>

            {currentUser?.passwordHash !== null && (
              <span className="hidden sm:inline-flex">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => navigateToHash('/account/change-password')}
                  startIcon={<KeyRound className="w-3.5 h-3.5" />}
                >
                  <span>{t('admin.topbar.changePassword')}</span>
                </Button>
              </span>
            )}

            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                void logout().then(() => navigateToHash('/'));
              }}
              startIcon={<LogOut className="w-3.5 h-3.5" />}
            >
              <span className="hidden sm:inline">{t('admin.topbar.logout')}</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Mobile / Tablet Slide-In Drawer */}
      {mobileDrawerOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label={t('admin.sidebar.ariaLabel')}
        >
          <button
            type="button"
            aria-label={t('admin.topbar.menuToggleAria')}
            onClick={() => setMobileDrawerOpen(false)}
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
          />
          <aside className="relative z-10 w-80 max-w-[85vw] h-full bg-[var(--color-surface)] border-e border-[var(--color-border)] shadow-[var(--shadow-card)] flex flex-col">
            <div className="h-14 px-4 border-b border-[var(--color-border)] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <RassamLogo size={24} decorative className="w-6 h-6" />
                <span className="text-sm font-bold text-[var(--color-text)] truncate">
                  {t('admin.brandBadge')}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label={t('admin.topbar.menuToggleAria')}
                className="inline-flex items-center justify-center w-8 h-8 rounded-[var(--radius-control)] border border-[var(--color-border)] text-[var(--color-text)] hover:bg-[var(--color-surface-alt)]"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3">{renderSidebarLinks(true)}</div>
          </aside>
        </div>
      )}

      {/* Main Shell Body */}
      <div className="flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-6 py-5 sm:py-6 flex flex-col lg:flex-row gap-6">
        <aside className="hidden lg:block w-72 shrink-0">
          <div className="sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-3.5">
            {renderSidebarLinks(false)}
          </div>
        </aside>

        <main className="flex-1 min-w-0">{children}</main>
      </div>
    </div>
  );
}
