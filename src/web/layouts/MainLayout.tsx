import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Clapperboard,
  Download,
  Gamepad2,
  Globe,
  Heart,
  Home,
  Info,
  KeyRound,
  LogOut,
  Menu,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  User,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { StaticPage } from '../../core/domain/layout';
import type { OfficialChannelItem } from '../../core/services/officialChannelsService';
import { canAccessAdminRoute } from '../../core/services/navigationGuardService';
import { resolveThemeKey, type ThemeKey } from '../../core/services/themeService';
import { useAuth } from '../auth/AuthContext';
import { RassamLogo } from '../components/brand/RassamLogo';
import { HeaderSearchBox } from '../components/HeaderSearchBox';
import { NewsTickerBar } from '../components/NewsTickerBar';
import { PlatformIcon } from '../components/PlatformIcon';
import { TopicMegaMenu, TopicMobileAccordion } from '../components/TopicMegaMenu';
import {
  AGE_FILTER_CHANGED_EVENT,
  AgeFilterDropdown,
  MobileAgeFilterSection,
} from '../components/layout/AgeFilterDropdown';
import { DisplaySettingsPopover } from '../components/layout/DisplaySettingsPopover';
import { useAgeVisualTheme } from '../components/themes/AgeThemeController';
import { VisualElementSlot } from '../components/themes/VisualElementSlot';
import { saveTemporaryAgeFilter } from '../content/catalogHashParams';
import { useAge } from '../context/AgeContext';
import { useLocale } from '../context/LocaleContext';
import { formatAgeGroupDisplayName } from '../resources/ageGroupFormatters';
import { formatNumber } from '../resources/formatters';
import type { ResourceKey } from '../resources/fa';
import { t } from '../resources/i18n';
import { navigateToHash } from '../router/HashRouter';
import { appContainer } from '../services/appContainer';
import {
  getPwaInstallState,
  isBrowserOnline,
  subscribeNetworkStatus,
  subscribePwaInstallState,
  triggerPwaInstallAsync,
} from '../services/pwaOfflineService';
import { Button } from '../components/ui';

export interface MainLayoutProps {
  currentRoute: string;
  children: ReactNode;
  syncThemeToHash?: boolean;
}

function getThemeNameKey(theme: ThemeKey): ResourceKey {
  switch (theme) {
    case 'playful':
      return 'theme.playful.name';
    case 'modern':
      return 'theme.modern.name';
    case 'editorial':
    default:
      return 'theme.editorial.name';
  }
}

export function MainLayout({
  currentRoute,
  children,
}: MainLayoutProps) {
  const {
    currentUser,
    siteTitle,
    siteSubtitle,
    isContentRequestsEnabled,
    isFilmsEnabled,
    isBooksEnabled,
    isGamesEnabled,
    logout,
    refreshAuthState,
  } = useAuth();
  const {
    effectiveAgeGroup,
    lastSwitchNotice,
    clearLastSwitchNotice,
  } = useAge();
  const { activeAgeTheme, setSelectedFilterAgeKeys } = useAgeVisualTheme();
  const isChildMode = activeAgeTheme === 'child';
  const { language, setLanguage } = useLocale();
  const [personalizationState, setPersonalizationState] = useState<{
    globalEnabled: boolean;
    userEnabled: boolean;
    effectiveEnabled: boolean;
  }>({
    globalEnabled: true,
    userEnabled: true,
    effectiveEnabled: true,
  });
  const [isTogglingPersonalization, setIsTogglingPersonalization] = useState(false);
  const [favoritesCount, setFavoritesCount] = useState(0);
  const [footerPages, setFooterPages] = useState<StaticPage[]>([]);
  const [officialChannels, setOfficialChannels] = useState<OfficialChannelItem[]>([]);
  const [isCulturalVowEnabled, setIsCulturalVowEnabled] = useState(true);
  const [isExpertQaEnabled, setIsExpertQaEnabled] = useState(true);
  const [isClubModuleEnabled, setIsClubModuleEnabled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const profileTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [toastNotice, setToastNotice] = useState<{
    id: number;
    title: string;
    message: string;
    variant: 'info' | 'success';
  } | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() => isBrowserOnline());
  const [pwaInstallState, setPwaInstallState] = useState(() => getPwaInstallState());

  useEffect(() => {
    const unsubNet = subscribeNetworkStatus(setIsOnline);
    const unsubPwa = subscribePwaInstallState(() =>
      setPwaInstallState(getPwaInstallState()),
    );
    return () => {
      unsubNet();
      unsubPwa();
    };
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen]);

  useEffect(() => {
    if (!profileMenuOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setProfileMenuOpen(false);
        profileTriggerRef.current?.focus();
      }
    };
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (profileMenuRef.current && target && !profileMenuRef.current.contains(target)) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [profileMenuOpen]);

  useEffect(() => {
    setProfileMenuOpen(false);
  }, [currentRoute, currentUser]);

  useEffect(() => {
    if (!toastNotice) {
      return;
    }
    const timer = window.setTimeout(() => {
      setToastNotice((current) =>
        current && current.id === toastNotice.id ? null : current,
      );
    }, 3500);
    return () => {
      window.clearTimeout(timer);
    };
  }, [toastNotice]);

  useEffect(() => {
    if (lastSwitchNotice && effectiveAgeGroup) {
      const themeName = t(getThemeNameKey(resolveThemeKey(effectiveAgeGroup.themeKey)));
      setToastNotice({
        id: Date.now(),
        title: t('layout.header.ageSwitchToastTitle'),
        message: t('ageGate.switchedNotice', {
          name: formatAgeGroupDisplayName(effectiveAgeGroup),
          theme: themeName,
        }),
        variant: 'info',
      });
      clearLastSwitchNotice();
    }
  }, [lastSwitchNotice, effectiveAgeGroup, clearLastSwitchNotice]);

  const normalizedPath = currentRoute.split('?')[0].replace(/^#/, '') || '/';
  const isCollectionsActive =
    normalizedPath === '/collections' || normalizedPath.startsWith('/collections/');
  const isFilmsActive =
    normalizedPath === '/films' || normalizedPath.startsWith('/films/');
  const isBooksActive =
    normalizedPath === '/books' || normalizedPath.startsWith('/books/');
  const isGamesActive =
    normalizedPath === '/games' || normalizedPath.startsWith('/games/');
  const isContentActive =
    normalizedPath === '/content' || normalizedPath.startsWith('/content/');
  const isRequestsActive = normalizedPath === '/requests';
  const isCulturalVowActive = normalizedPath === '/cultural-vow';
  const isAskExpertActive = normalizedPath === '/ask-expert';
  const isClubActive = normalizedPath === '/club';

  const handleExitChildToAllAges = () => {
    saveTemporaryAgeFilter({ filterAgeGroupIds: [], ageFilterCleared: true });
    setSelectedFilterAgeKeys([]);
    window.dispatchEvent(new CustomEvent(AGE_FILTER_CHANGED_EVENT));
  };

  useEffect(() => {
    let active = true;

    const refreshFavoritesCount = async () => {
      if (!currentUser || !currentUser.isActive) {
        if (active) {
          setFavoritesCount(0);
        }
        return;
      }
      await appContainer.ensureInitializedAtStartup();
      const count = await appContainer.interactionService.countUserBookmarksAsync(
        currentUser,
        effectiveAgeGroup,
      );
      if (active) {
        setFavoritesCount(count);
      }
    };

    void refreshFavoritesCount();

    const handleBookmarksChanged = () => {
      void refreshFavoritesCount();
    };
    window.addEventListener('meraj:bookmarks-changed', handleBookmarksChanged);
    return () => {
      active = false;
      window.removeEventListener('meraj:bookmarks-changed', handleBookmarksChanged);
    };
  }, [currentUser, effectiveAgeGroup, currentRoute]);

  useEffect(() => {
    let active = true;

    const loadFooterPages = async () => {
      await appContainer.ensureInitializedAtStartup();
      const pages = await appContainer.layoutManagementService.listFooterStaticPages();
      if (active) {
        setFooterPages(pages);
      }
    };

    void loadFooterPages();

    const handleFooterChanged = () => {
      void loadFooterPages();
    };
    window.addEventListener('meraj:footer-pages-changed', handleFooterChanged);
    return () => {
      active = false;
      window.removeEventListener('meraj:footer-pages-changed', handleFooterChanged);
    };
  }, [currentRoute]);

  useEffect(() => {
    let active = true;

    const loadOfficialChannels = async () => {
      await appContainer.ensureInitializedAtStartup();
      const activeList =
        await appContainer.officialChannelsService.listPublicActiveChannelsAsync();
      if (active) {
        setOfficialChannels(activeList);
      }
    };

    void loadOfficialChannels();

    const handleChannelsChanged = () => {
      void loadOfficialChannels();
    };
    window.addEventListener('meraj:official-channels-changed', handleChannelsChanged);
    return () => {
      active = false;
      window.removeEventListener('meraj:official-channels-changed', handleChannelsChanged);
    };
  }, [currentRoute]);

  useEffect(() => {
    let active = true;

    const loadExtensionFlags = async () => {
      await appContainer.ensureInitializedAtStartup();
      const flags =
        await appContainer.extensionSettingsService.getPublicExtensionFlagsAsync();
      if (active) {
        setIsCulturalVowEnabled(flags.culturalVowEnabled);
        setIsExpertQaEnabled(flags.expertQaEnabled);
        setIsClubModuleEnabled(flags.clubModuleEnabled);
      }
    };

    void loadExtensionFlags();

    const handleExtensionsChanged = () => {
      void loadExtensionFlags();
    };
    window.addEventListener('meraj:extensions-changed', handleExtensionsChanged);
    return () => {
      active = false;
      window.removeEventListener('meraj:extensions-changed', handleExtensionsChanged);
    };
  }, [currentRoute]);

  useEffect(() => {
    let active = true;

    const refreshPersonalization = async () => {
      await appContainer.ensureInitializedAtStartup();
      const status =
        await appContainer.personalizationService.getPersonalizationStatusAsync(
          currentUser,
        );
      if (active) {
        setPersonalizationState({
          globalEnabled: status.globalEnabled,
          userEnabled: status.userEnabled,
          effectiveEnabled: status.effectiveEnabled,
        });
      }
    };

    void refreshPersonalization();

    const handlePersonalizationChanged = () => {
      void refreshPersonalization();
    };
    window.addEventListener(
      'meraj:personalization-changed',
      handlePersonalizationChanged,
    );
    return () => {
      active = false;
      window.removeEventListener(
        'meraj:personalization-changed',
        handlePersonalizationChanged,
      );
    };
  }, [currentUser, currentRoute]);

  const handleTogglePersonalization = async () => {
    if (isTogglingPersonalization) {
      return;
    }
    if (!personalizationState.globalEnabled) {
      setToastNotice({
        id: Date.now(),
        title: t('layout.header.personalizeToastAdminOffTitle'),
        message: t('layout.header.personalizeDisabledByAdmin'),
        variant: 'info',
      });
      return;
    }

    setIsTogglingPersonalization(true);
    try {
      const nextDesired = !personalizationState.userEnabled;
      const res =
        await appContainer.personalizationService.setUserPersonalizationEnabledAsync(
          currentUser,
          nextDesired,
        );
      if (res.ok) {
        setPersonalizationState((prev) => ({
          ...prev,
          userEnabled: nextDesired,
          effectiveEnabled: res.effectiveEnabled,
        }));
        if (currentUser) {
          await refreshAuthState();
        }
        setToastNotice({
          id: Date.now(),
          title: res.effectiveEnabled
            ? t('layout.header.personalizeToastOnTitle')
            : t('layout.header.personalizeToastOffTitle'),
          message: res.effectiveEnabled
            ? t('layout.header.personalizeToastOnDesc')
            : t('layout.header.personalizeToastOffDesc'),
          variant: res.effectiveEnabled ? 'success' : 'info',
        });
        window.dispatchEvent(new CustomEvent('meraj:personalization-changed'));
      }
    } finally {
      setIsTogglingPersonalization(false);
    }
  };

  const handleOpenFavorites = () => {
    if (currentUser && currentUser.isActive) {
      navigateToHash('/account/profile?tab=bookmarks');
    } else {
      navigateToHash(
        `/account/login?returnUrl=${encodeURIComponent('#/account/profile?tab=bookmarks')}`,
      );
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--color-bg)] text-[var(--color-text)] overflow-x-clip">
      {/* Stage 26: Full-width Urgent News Ticker directly above sticky Header */}
      <NewsTickerBar currentRoute={currentRoute} />

      {/* Unified Header + Nav Shell: in Child mode on md+, both rows stick together so row 1 never overlaps/clips row 2; non-child uses display:contents (Stages 1–4 untouched) */}
      <div className={isChildMode ? 'md:sticky md:top-0 md:z-40 overflow-visible' : 'contents'}>
        {/* Sticky Top Header (compact for mobile <= 15% viewport height, zero horizontal overflow) */}
        <header
          className={`${
            isChildMode ? 'sticky top-0 z-40 md:static' : 'sticky top-0 z-40'
          } bg-[var(--color-surface)] border-b border-[var(--color-border)]`}
        >
        <div className="max-w-7xl mx-auto px-2.5 sm:px-6 lg:px-8 min-h-14 sm:min-h-16 py-1 flex items-center justify-between gap-1.5 sm:gap-4">
          {/* Start: Hamburger + non-truncating brand lockup */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-label={t('layout.header.menuToggleAria')}
              className="md:hidden inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-[var(--radius-control)] text-[var(--color-text)] hover:bg-[var(--color-surface-alt)] transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-primary)]"
            >
              {mobileMenuOpen ? (
                <X className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Menu className="w-5 h-5" aria-hidden="true" />
              )}
            </button>

            <a
              href="#/"
              className="inline-flex items-center gap-1.5 sm:gap-2 text-base sm:text-xl font-extrabold tracking-tight text-[var(--text-primary,var(--color-text))] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--brand-primary,var(--color-primary))] rounded-sm"
            >
              <RassamLogo size={32} decorative className="w-7 h-7 sm:w-8 sm:h-8 shrink-0" />
              <span className="whitespace-nowrap shrink-0">{siteTitle || t('app.name')}</span>
            </a>
          </div>

          {/* Center: Live Autocomplete Search Input (Desktop) */}
          <HeaderSearchBox
            currentRoute={currentRoute}
            inputId="header-search-input"
            className="hidden md:block flex-1 max-w-md"
          />

          {/* Left (RTL End): Display settings, Language switcher (sm+), personalization, favorites, account (NO age switcher — Stage 43 invariant) */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <DisplaySettingsPopover />
            <div
              role="group"
              aria-label={t('layout.header.languageSwitchAria')}
              className="hidden sm:inline-flex items-center rounded-[var(--radius-control)] border border-[var(--border-subtle,var(--color-border))] bg-[var(--bg-surface-muted,var(--color-surface-alt))] p-0.5 shrink-0"
            >
              <Globe
                className="hidden sm:inline-block w-3.5 h-3.5 mx-1 text-[var(--color-muted)] shrink-0"
                aria-hidden="true"
              />
              <button
                type="button"
                aria-pressed={language === 'fa'}
                onClick={() => setLanguage('fa')}
                className={`min-h-[34px] px-2 py-0.5 text-[11px] font-semibold rounded-[calc(var(--radius-control)-2px)] transition-colors whitespace-nowrap ${
                  language === 'fa'
                    ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)]'
                    : 'text-[var(--color-text)] hover:bg-[var(--color-surface)]'
                }`}
              >
                {t('layout.header.languageFaLabel')}
              </button>
              <button
                type="button"
                aria-pressed={language === 'en'}
                onClick={() => setLanguage('en')}
                className={`min-h-[34px] px-2 py-0.5 text-[11px] font-semibold rounded-[calc(var(--radius-control)-2px)] transition-colors whitespace-nowrap ${
                  language === 'en'
                    ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)]'
                    : 'text-[var(--color-text)] hover:bg-[var(--color-surface)]'
                }`}
              >
                {t('layout.header.languageEnLabel')}
              </button>
            </div>

            {!isChildMode && (
              <button
                type="button"
                role="switch"
                aria-checked={personalizationState.effectiveEnabled}
                aria-label={t('layout.header.personalizeToggleAria')}
                disabled={!personalizationState.globalEnabled || isTogglingPersonalization}
                title={
                  !personalizationState.globalEnabled
                    ? t('layout.header.personalizeDisabledByAdmin')
                    : t('layout.header.personalizeToggleAria')
                }
                onClick={() => void handleTogglePersonalization()}
                className={`hidden lg:inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-full border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--brand-primary,var(--color-primary))] ${
                  !personalizationState.globalEnabled
                    ? 'bg-[var(--bg-surface-muted,var(--color-surface-alt))] text-[var(--text-muted,var(--color-muted))] border-[var(--border-subtle,var(--color-border))] opacity-60 cursor-not-allowed'
                    : personalizationState.effectiveEnabled
                      ? 'bg-[var(--brand-primary-soft,var(--color-surface-alt))] text-[var(--text-primary,var(--color-text))] border-[var(--border-subtle,var(--color-border))] hover:border-[var(--brand-primary,var(--color-primary))]'
                      : 'bg-[var(--bg-surface,var(--color-surface))] text-[var(--text-secondary,var(--color-muted))] border-[var(--border-subtle,var(--color-border))] hover:bg-[var(--bg-surface-muted,var(--color-surface-alt))]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`w-2 h-2 rounded-full shrink-0 transition-colors ${
                    personalizationState.globalEnabled && personalizationState.effectiveEnabled
                      ? 'bg-[var(--brand-primary,var(--color-primary))]'
                      : 'bg-[var(--text-muted,var(--color-muted))]/45'
                  }`}
                />
                <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--text-secondary,var(--color-muted))] shrink-0" aria-hidden="true" />
                <span>
                  {!personalizationState.globalEnabled
                    ? t('layout.header.personalizeInactive')
                    : personalizationState.effectiveEnabled
                      ? t('layout.header.personalizeActive')
                      : t('layout.header.personalizeInactive')}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={handleOpenFavorites}
              aria-label={
                favoritesCount > 0
                  ? t('layout.header.favoritesCountAria', {
                      count: formatNumber(favoritesCount),
                    })
                  : t('layout.header.favoritesAriaLabel')
              }
              title={t('layout.header.favoritesAriaLabel')}
              className="hidden md:inline-flex items-center justify-center gap-1 min-w-[38px] min-h-[38px] px-2 rounded-[var(--radius-control)] border border-[var(--border-subtle,var(--color-border))] bg-[var(--bg-surface,var(--color-surface))] text-[var(--text-primary,var(--color-text))] hover:bg-[var(--bg-surface-muted,var(--color-surface-alt))] transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--brand-primary,var(--color-primary))]"
            >
              <Heart
                className={`w-4 h-4 shrink-0 ${favoritesCount > 0 ? 'fill-current text-[var(--brand-primary,var(--color-primary))]' : ''}`}
                aria-hidden="true"
              />
              {favoritesCount > 0 && (
                <span className="text-xs font-semibold tabular-nums-strict">
                  {formatNumber(favoritesCount)}
                </span>
              )}
            </button>

            {currentUser ? (
              <div ref={profileMenuRef} className="hidden md:block relative shrink-0">
                <button
                  ref={profileTriggerRef}
                  type="button"
                  onClick={() => setProfileMenuOpen((prev) => !prev)}
                  aria-haspopup="menu"
                  aria-expanded={profileMenuOpen}
                  aria-label={t('layout.header.profileAction')}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-control)] bg-[var(--brand-primary,var(--color-primary-button))] text-[var(--brand-on-primary,var(--color-on-primary))] hover:bg-[var(--brand-primary-hover,var(--color-primary-hover))] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary,var(--color-primary))]"
                >
                  <User className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="max-w-[120px] lg:max-w-[150px] truncate">
                    {currentUser.displayName}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                      profileMenuOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {profileMenuOpen && (
                  <div
                    role="menu"
                    aria-label={t('layout.header.profileAction')}
                    className="rassam-popover-enter absolute top-full mt-2 end-0 z-50 w-56 rounded-[var(--radius-card)] border border-[var(--border-subtle,var(--color-border))] bg-[var(--bg-surface,var(--color-surface))] text-[var(--text-primary,var(--color-text))] shadow-[var(--shadow-modal)] py-1.5 overflow-hidden"
                  >
                    <div className="px-3.5 py-2 border-b border-[var(--border-subtle,var(--color-border))]">
                      <p className="text-xs font-bold text-[var(--text-primary,var(--color-text))] truncate">
                        {currentUser.displayName}
                      </p>
                    </div>

                    <div className="py-1">
                      {canAccessAdminRoute(currentUser) && (
                        <>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setProfileMenuOpen(false);
                              navigateToHash('/admin');
                            }}
                            className="w-full text-start px-3.5 py-2 text-xs font-semibold text-[var(--brand-primary,var(--color-primary))] bg-[var(--brand-primary-soft,#E6F4F7)] hover:opacity-90 flex items-center gap-2 transition-opacity"
                          >
                            <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{t('layout.header.adminPanelAction')}</span>
                          </button>
                          <div className="my-1 border-t border-[var(--border-subtle,var(--color-border))]" />
                        </>
                      )}

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          navigateToHash('/account/profile');
                        }}
                        className="w-full text-start px-3.5 py-2 text-xs font-medium text-[var(--text-primary,var(--color-text))] hover:bg-[var(--bg-surface-muted,var(--color-surface-alt))] flex items-center gap-2 transition-colors"
                      >
                        <User className="w-3.5 h-3.5 text-[var(--brand-primary,var(--color-primary))] shrink-0" aria-hidden="true" />
                        <span>{t('layout.header.profileAction')}</span>
                      </button>

                      {currentUser.passwordHash !== null && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setProfileMenuOpen(false);
                            navigateToHash('/account/change-password');
                          }}
                          className="w-full text-start px-3.5 py-2 text-xs font-medium text-[var(--text-primary,var(--color-text))] hover:bg-[var(--bg-surface-muted,var(--color-surface-alt))] flex items-center gap-2 transition-colors"
                        >
                          <KeyRound className="w-3.5 h-3.5 text-[var(--text-secondary,var(--color-muted))] shrink-0" aria-hidden="true" />
                          <span>{t('layout.header.changePasswordAction')}</span>
                        </button>
                      )}
                    </div>

                    <div className="pt-1 border-t border-[var(--border-subtle,var(--color-border))]">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          void logout().then(() => navigateToHash('/'));
                        }}
                        className="w-full text-start px-3.5 py-2 text-xs font-medium text-[var(--color-danger)] hover:bg-[var(--color-error-bg)]/60 flex items-center gap-2 transition-colors"
                      >
                        <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{t('layout.header.logoutAction')}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="hidden md:block shrink-0">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => navigateToHash('/account/login')}
                  startIcon={<User className="w-3.5 h-3.5" />}
                  className="px-3.5"
                >
                  <span>{t('layout.header.accountAction')}</span>
                </Button>
              </div>
            )}
            {currentUser ? (
              <button
                type="button"
                onClick={() => navigateToHash('/account/profile')}
                aria-label={t('layout.header.profileAction')}
                className="md:hidden inline-flex items-center gap-1 h-9 px-2 text-xs font-semibold rounded-[var(--radius-control)] bg-[var(--brand-primary,var(--color-primary-button))] text-[var(--brand-on-primary,var(--color-on-primary))] hover:bg-[var(--brand-primary-hover,var(--color-primary-hover))] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--brand-primary,var(--color-primary))]"
              >
                <User className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="max-w-[68px] truncate">{currentUser.displayName}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigateToHash('/account/login')}
                aria-label={t('layout.header.accountAction')}
                className="md:hidden inline-flex items-center gap-1 h-9 px-2.5 text-xs font-semibold rounded-[var(--radius-control)] bg-[var(--brand-primary,var(--color-primary-button))] text-[var(--brand-on-primary,var(--color-on-primary))] hover:bg-[var(--brand-primary-hover,var(--color-primary-hover))] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--brand-primary,var(--color-primary))]"
              >
                <User className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{t('layout.header.mobileLoginAction')}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Secondary Navbar (height:auto, overflow:visible so Child tactile buttons & rings never clip) */}
      <nav
        aria-label={isChildMode ? t('child5a.nav.ariaLabel') : t('layout.nav.categoriesButton')}
        className={`bg-[var(--color-surface)] border-b border-[var(--color-border)] ${
          isChildMode ? 'h-auto overflow-visible' : ''
        }`}
      >
        <div className={`max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 ${isChildMode ? 'overflow-visible' : ''}`}>
          {isChildMode ? (
            <>
              {/* Stage 5-A & 5-B: 5 Large, colorful, icon-driven Child Mode Navigation buttons (Home first) */}
              <div
                data-testid="child-nav-bar"
                className="h-auto overflow-visible py-3.5 flex flex-col md:flex-row md:items-center md:justify-between gap-3"
              >
                <div className="grid grid-cols-2 sm:grid-cols-5 md:flex md:flex-wrap items-center gap-2.5 sm:gap-3 flex-1 min-w-0 overflow-visible">
                  <a
                    href="#/"
                    aria-current={normalizedPath === '/' ? 'page' : undefined}
                    className={`rassam-child-nav-btn rassam-child-nav-home inline-flex items-center justify-center md:justify-start gap-2 sm:gap-2.5 min-h-[50px] px-3 sm:px-4.5 py-2.5 rounded-[18px] text-[13px] sm:text-sm font-extrabold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)] ${
                      normalizedPath === '/' ? 'rassam-child-nav-active' : ''
                    }`}
                  >
                    <span className="rassam-child-icon-alive inline-flex items-center justify-center shrink-0 p-0 leading-none w-8 h-8 rounded-full bg-white/20">
                      <Home className="block m-0 w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                    </span>
                    <span className="truncate">{t('child5a.nav.home')}</span>
                  </a>

                  {isFilmsEnabled && (
                    <a
                      href="#/films"
                      aria-current={isFilmsActive ? 'page' : undefined}
                      className={`rassam-child-nav-btn rassam-child-nav-films inline-flex items-center justify-center md:justify-start gap-2 sm:gap-2.5 min-h-[50px] px-3 sm:px-4.5 py-2.5 rounded-[18px] text-[13px] sm:text-sm font-extrabold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)] ${
                        isFilmsActive ? 'rassam-child-nav-active' : ''
                      }`}
                    >
                      <span className="rassam-child-icon-alive inline-flex items-center justify-center shrink-0 p-0 leading-none w-8 h-8 rounded-full bg-white/20">
                        <Clapperboard className="block m-0 w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                      </span>
                      <span className="truncate">{t('child5a.nav.films')}</span>
                    </a>
                  )}

                  {isBooksEnabled && (
                    <a
                      href="#/books"
                      aria-current={isBooksActive ? 'page' : undefined}
                      className={`rassam-child-nav-btn rassam-child-nav-books inline-flex items-center justify-center md:justify-start gap-2 sm:gap-2.5 min-h-[50px] px-3 sm:px-4.5 py-2.5 rounded-[18px] text-[13px] sm:text-sm font-extrabold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)] ${
                        isBooksActive ? 'rassam-child-nav-active' : ''
                      }`}
                    >
                      <span className="rassam-child-icon-alive inline-flex items-center justify-center shrink-0 p-0 leading-none w-8 h-8 rounded-full bg-white/20">
                        <BookOpen className="block m-0 w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                      </span>
                      <span className="truncate">{t('child5a.nav.books')}</span>
                    </a>
                  )}

                  {isGamesEnabled && (
                    <a
                      href="#/games"
                      aria-current={isGamesActive ? 'page' : undefined}
                      className={`rassam-child-nav-btn rassam-child-nav-games inline-flex items-center justify-center md:justify-start gap-2 sm:gap-2.5 min-h-[50px] px-3 sm:px-4.5 py-2.5 rounded-[18px] text-[13px] sm:text-sm font-extrabold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)] ${
                        isGamesActive ? 'rassam-child-nav-active' : ''
                      }`}
                    >
                      <span className="rassam-child-icon-alive inline-flex items-center justify-center shrink-0 p-0 leading-none w-8 h-8 rounded-full bg-white/20">
                        <Gamepad2 className="block m-0 w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                      </span>
                      <span className="truncate">{t('child5a.nav.games')}</span>
                    </a>
                  )}

                  <a
                    href="#/content"
                    aria-current={isContentActive ? 'page' : undefined}
                    className={`col-span-2 sm:col-span-1 rassam-child-nav-btn rassam-child-nav-all inline-flex items-center justify-center md:justify-start gap-2 sm:gap-2.5 min-h-[50px] px-3 sm:px-4.5 py-2.5 rounded-[18px] text-[13px] sm:text-sm font-extrabold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)] ${
                      isContentActive ? 'rassam-child-nav-active' : ''
                    }`}
                  >
                    <span className="rassam-child-icon-alive inline-flex items-center justify-center shrink-0 p-0 leading-none w-8 h-8 rounded-full bg-[#F59E0B]/25">
                      <Sparkles className="block m-0 w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                    </span>
                    <span className="truncate">{t('child5a.nav.allKids')}</span>
                  </a>
                </div>

                {/* Keep Age Filter Dropdown always accessible on desktop */}
                <div className="hidden md:flex items-center shrink-0">
                  <AgeFilterDropdown />
                </div>
              </div>

              {/* Mobile Live Search (compact below child icon tiles) */}
              <div className="md:hidden pb-2.5">
                <HeaderSearchBox
                  currentRoute={currentRoute}
                  inputId="mobile-search-input"
                  onNavigate={() => setMobileMenuOpen(false)}
                />
              </div>
            </>
          ) : (
            <>
              {/* Desktop / Tablet Nav Row (Stages 1–4 untouched) */}
              <div className="hidden md:flex items-center justify-between gap-4 py-2.5">
                <div className="flex items-center gap-5 min-w-0">
                  {/* Live Topics Mega Menu */}
                  <TopicMegaMenu />

                  <div className="flex items-center gap-5 text-sm">
                    <a
                      href="#/"
                      className={`relative whitespace-nowrap shrink-0 py-1.5 transition-colors ${
                        normalizedPath === '/'
                          ? 'font-bold text-[var(--text-primary,var(--color-text))] after:content-[""] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:rounded-full after:bg-[var(--brand-primary,var(--color-primary))]'
                          : 'text-[var(--text-secondary,var(--color-muted))] hover:text-[var(--text-primary,var(--color-text))]'
                      }`}
                    >
                      {t('layout.nav.home')}
                    </a>

                    <a
                      href="#/collections"
                      className={`relative whitespace-nowrap shrink-0 py-1.5 transition-colors ${
                        isCollectionsActive
                          ? 'font-bold text-[var(--text-primary,var(--color-text))] after:content-[""] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:rounded-full after:bg-[var(--brand-primary,var(--color-primary))]'
                          : 'text-[var(--text-secondary,var(--color-muted))] hover:text-[var(--text-primary,var(--color-text))]'
                      }`}
                    >
                      {t('layout.nav.collections')}
                    </a>

                    {isFilmsEnabled && (
                      <a
                        href="#/films"
                        className={`relative whitespace-nowrap shrink-0 py-1.5 transition-colors ${
                          isFilmsActive
                            ? 'font-bold text-[var(--text-primary,var(--color-text))] after:content-[""] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:rounded-full after:bg-[var(--brand-primary,var(--color-primary))]'
                            : 'text-[var(--text-secondary,var(--color-muted))] hover:text-[var(--text-primary,var(--color-text))]'
                        }`}
                      >
                        {t('layout.nav.films')}
                      </a>
                    )}

                    {isBooksEnabled && (
                      <a
                        href="#/books"
                        className={`relative whitespace-nowrap shrink-0 py-1.5 transition-colors ${
                          isBooksActive
                            ? 'font-bold text-[var(--text-primary,var(--color-text))] after:content-[""] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:rounded-full after:bg-[var(--brand-primary,var(--color-primary))]'
                            : 'text-[var(--text-secondary,var(--color-muted))] hover:text-[var(--text-primary,var(--color-text))]'
                        }`}
                      >
                        {t('layout.nav.books')}
                      </a>
                    )}

                    {isGamesEnabled && (
                      <a
                        href="#/games"
                        className={`relative whitespace-nowrap shrink-0 py-1.5 transition-colors ${
                          isGamesActive
                            ? 'font-bold text-[var(--text-primary,var(--color-text))] after:content-[""] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:rounded-full after:bg-[var(--brand-primary,var(--color-primary))]'
                            : 'text-[var(--text-secondary,var(--color-muted))] hover:text-[var(--text-primary,var(--color-text))]'
                        }`}
                      >
                        {t('layout.nav.games')}
                      </a>
                    )}

                    {isContentRequestsEnabled && (
                      <a
                        href="#/requests"
                        className={`relative whitespace-nowrap shrink-0 py-1.5 transition-colors ${
                          isRequestsActive
                            ? 'font-bold text-[var(--text-primary,var(--color-text))] after:content-[""] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:rounded-full after:bg-[var(--brand-primary,var(--color-primary))]'
                            : 'text-[var(--text-secondary,var(--color-muted))] hover:text-[var(--text-primary,var(--color-text))]'
                        }`}
                      >
                        {t('layout.nav.requests')}
                      </a>
                    )}

                    {isClubModuleEnabled && (
                      <a
                        href="#/club"
                        className={`relative whitespace-nowrap shrink-0 py-1.5 transition-colors ${
                          isClubActive
                            ? 'font-bold text-[var(--brand-primary,var(--color-primary))] after:content-[""] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:rounded-full after:bg-[var(--brand-primary,var(--color-primary))]'
                            : 'text-[var(--text-secondary,var(--color-muted))] hover:text-[var(--text-primary,var(--color-text))]'
                        }`}
                      >
                        {t('layout.nav.club')}
                      </a>
                    )}
                  </div>
                </div>

                {/* Stage 2: Compact Age Filter Dropdown Pill at trailing end of secondary navbar */}
                <AgeFilterDropdown />
              </div>

              {/* Mobile Live Search */}
              <div className="md:hidden py-2.5">
                <HeaderSearchBox
                  currentRoute={currentRoute}
                  inputId="mobile-search-input"
                  onNavigate={() => setMobileMenuOpen(false)}
                />
              </div>
            </>
          )}
        </div>
      </nav>
      </div>

      {/* Stage 48: Real Slide-Over Mobile Drawer with dedicated Top & Bottom Visual Slots */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label={t('layout.header.menuToggleAria')}
        >
          {/* Backdrop */}
          <div
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
            aria-hidden="true"
          />

          {/* Drawer Panel (RTL-start / LTR-start aligned via logical border & shadow) */}
          <aside className="relative z-10 w-[84vw] max-w-[320px] h-full bg-[var(--color-surface)] border-e border-[var(--color-border-strong)] shadow-2xl flex flex-col overflow-y-auto overflow-x-clip">
            {/* Drawer Header + Stage 48 mobile_drawer_top Visual Slot */}
            <div className="p-4 border-b border-[var(--color-border)] space-y-2.5 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <a
                  href="#/"
                  onClick={() => setMobileMenuOpen(false)}
                  className="inline-flex items-center gap-2 text-base font-extrabold text-[var(--text-primary,var(--color-text))] truncate"
                >
                  <RassamLogo size={28} decorative />
                  <span className="truncate">{siteTitle || t('app.name')}</span>
                </a>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label={t('layout.header.menuToggleAria')}
                  className="inline-flex items-center justify-center w-10 h-10 rounded-[var(--radius-control)] border border-[var(--color-border)] text-[var(--color-text)] hover:bg-[var(--color-surface-alt)] shrink-0"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              <VisualElementSlot slot="mobile_drawer_top" />
            </div>

            {/* Drawer Navigation Body */}
            <div className="p-4 space-y-4 flex-1">
              {isChildMode ? (
                <div className="flex flex-col gap-2.5">
                  <a
                    href="#/"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-current={normalizedPath === '/' ? 'page' : undefined}
                    className={`rassam-child-nav-btn rassam-child-nav-home min-h-[48px] flex items-center gap-3 px-4 py-2.5 rounded-[16px] text-sm font-extrabold ${
                      normalizedPath === '/' ? 'rassam-child-nav-active' : ''
                    }`}
                  >
                    <Home className="w-5 h-5 shrink-0" aria-hidden="true" />
                    <span>{t('child5a.nav.home')}</span>
                  </a>
                  {isFilmsEnabled && (
                    <a
                      href="#/films"
                      onClick={() => setMobileMenuOpen(false)}
                      aria-current={isFilmsActive ? 'page' : undefined}
                      className={`rassam-child-nav-btn rassam-child-nav-films min-h-[48px] flex items-center gap-3 px-4 py-2.5 rounded-[16px] text-sm font-extrabold ${
                        isFilmsActive ? 'rassam-child-nav-active' : ''
                      }`}
                    >
                      <Clapperboard className="w-5 h-5 shrink-0" aria-hidden="true" />
                      <span>{t('child5a.nav.films')}</span>
                    </a>
                  )}
                  {isBooksEnabled && (
                    <a
                      href="#/books"
                      onClick={() => setMobileMenuOpen(false)}
                      aria-current={isBooksActive ? 'page' : undefined}
                      className={`rassam-child-nav-btn rassam-child-nav-books min-h-[48px] flex items-center gap-3 px-4 py-2.5 rounded-[16px] text-sm font-extrabold ${
                        isBooksActive ? 'rassam-child-nav-active' : ''
                      }`}
                    >
                      <BookOpen className="w-5 h-5 shrink-0" aria-hidden="true" />
                      <span>{t('child5a.nav.books')}</span>
                    </a>
                  )}
                  {isGamesEnabled && (
                    <a
                      href="#/games"
                      onClick={() => setMobileMenuOpen(false)}
                      aria-current={isGamesActive ? 'page' : undefined}
                      className={`rassam-child-nav-btn rassam-child-nav-games min-h-[48px] flex items-center gap-3 px-4 py-2.5 rounded-[16px] text-sm font-extrabold ${
                        isGamesActive ? 'rassam-child-nav-active' : ''
                      }`}
                    >
                      <Gamepad2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                      <span>{t('child5a.nav.games')}</span>
                    </a>
                  )}
                  <a
                    href="#/content"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-current={isContentActive ? 'page' : undefined}
                    className={`rassam-child-nav-btn rassam-child-nav-all min-h-[48px] flex items-center gap-3 px-4 py-2.5 rounded-[16px] text-sm font-extrabold ${
                      isContentActive ? 'rassam-child-nav-active' : ''
                    }`}
                  >
                    <Sparkles className="w-5 h-5 shrink-0" aria-hidden="true" />
                    <span>{t('child5a.nav.allKids')}</span>
                  </a>
                </div>
              ) : (
                <div className="flex flex-col gap-1 text-sm">
                  <a
                    href="#/"
                    onClick={() => setMobileMenuOpen(false)}
                    className={`min-h-[40px] flex items-center px-3 py-2 rounded-[var(--radius-control)] transition-colors ${
                      normalizedPath === '/'
                        ? 'font-bold bg-[var(--color-surface-alt)] text-[var(--color-primary)]'
                        : 'text-[var(--color-text)] hover:bg-[var(--color-surface-alt)]'
                    }`}
                  >
                    {t('layout.nav.home')}
                  </a>
                  <a
                    href="#/collections"
                    onClick={() => setMobileMenuOpen(false)}
                    className={`min-h-[40px] flex items-center px-3 py-2 rounded-[var(--radius-control)] transition-colors ${
                      isCollectionsActive
                        ? 'font-bold bg-[var(--color-surface-alt)] text-[var(--color-primary)]'
                        : 'text-[var(--color-text)] hover:bg-[var(--color-surface-alt)]'
                    }`}
                  >
                    {t('layout.nav.collections')}
                  </a>
                  {isFilmsEnabled && (
                    <a
                      href="#/films"
                      onClick={() => setMobileMenuOpen(false)}
                      className={`min-h-[40px] flex items-center px-3 py-2 rounded-[var(--radius-control)] transition-colors ${
                        isFilmsActive
                          ? 'font-bold bg-[var(--color-surface-alt)] text-[var(--color-primary)]'
                          : 'text-[var(--color-text)] hover:bg-[var(--color-surface-alt)]'
                      }`}
                    >
                      {t('layout.nav.films')}
                    </a>
                  )}
                  {isBooksEnabled && (
                    <a
                      href="#/books"
                      onClick={() => setMobileMenuOpen(false)}
                      className={`min-h-[40px] flex items-center px-3 py-2 rounded-[var(--radius-control)] transition-colors ${
                        isBooksActive
                          ? 'font-bold bg-[var(--color-surface-alt)] text-[var(--color-primary)]'
                          : 'text-[var(--color-text)] hover:bg-[var(--color-surface-alt)]'
                      }`}
                    >
                      {t('layout.nav.books')}
                    </a>
                  )}
                  {isGamesEnabled && (
                    <a
                      href="#/games"
                      onClick={() => setMobileMenuOpen(false)}
                      className={`min-h-[40px] flex items-center px-3 py-2 rounded-[var(--radius-control)] transition-colors ${
                        isGamesActive
                          ? 'font-bold bg-[var(--color-surface-alt)] text-[var(--color-primary)]'
                          : 'text-[var(--color-text)] hover:bg-[var(--color-surface-alt)]'
                      }`}
                    >
                      {t('layout.nav.games')}
                    </a>
                  )}
                  {isContentRequestsEnabled && (
                    <a
                      href="#/requests"
                      onClick={() => setMobileMenuOpen(false)}
                      className={`min-h-[40px] flex items-center px-3 py-2 rounded-[var(--radius-control)] transition-colors ${
                        isRequestsActive
                          ? 'font-bold bg-[var(--color-surface-alt)] text-[var(--color-primary)]'
                          : 'text-[var(--color-text)] hover:bg-[var(--color-surface-alt)]'
                      }`}
                    >
                      {t('layout.nav.requests')}
                    </a>
                  )}
                  {isClubModuleEnabled && (
                    <a
                      href="#/club"
                      onClick={() => setMobileMenuOpen(false)}
                      className={`min-h-[40px] flex items-center px-3 py-2 rounded-[var(--radius-control)] transition-colors ${
                        isClubActive
                          ? 'font-bold bg-[var(--color-surface-alt)] text-[var(--color-primary)]'
                          : 'text-[var(--color-text)] hover:bg-[var(--color-surface-alt)]'
                      }`}
                    >
                      {t('layout.nav.club')}
                    </a>
                  )}
                  {isExpertQaEnabled && (
                    <a
                      href="#/ask-expert"
                      onClick={() => setMobileMenuOpen(false)}
                      className={`min-h-[40px] flex items-center px-3 py-2 rounded-[var(--radius-control)] transition-colors ${
                        isAskExpertActive
                          ? 'font-bold bg-[var(--color-surface-alt)] text-[var(--color-primary)]'
                          : 'text-[var(--color-text)] hover:bg-[var(--color-surface-alt)]'
                      }`}
                    >
                      {t('layout.nav.askExpert')}
                    </a>
                  )}
                  {isCulturalVowEnabled && (
                    <a
                      href="#/cultural-vow"
                      onClick={() => setMobileMenuOpen(false)}
                      className={`min-h-[40px] flex items-center px-3 py-2 rounded-[var(--radius-control)] transition-colors ${
                        isCulturalVowActive
                          ? 'font-bold bg-[var(--color-surface-alt)] text-[var(--color-primary)]'
                          : 'text-[var(--color-text)] hover:bg-[var(--color-surface-alt)]'
                      }`}
                    >
                      {t('layout.nav.culturalVow')}
                    </a>
                  )}
                </div>
              )}

              <MobileAgeFilterSection onSelect={() => setMobileMenuOpen(false)} />

              {!isChildMode && (
                <TopicMobileAccordion onNavigate={() => setMobileMenuOpen(false)} />
              )}

              <div className="pt-3 border-t border-[var(--color-border)] space-y-3">
                <div className="sm:hidden flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary,var(--color-muted))]">
                    <Globe className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{t('layout.drawer.languageLabel')}</span>
                  </span>
                  <div
                    role="group"
                    aria-label={t('layout.header.languageSwitchAria')}
                    className="inline-flex items-center rounded-[var(--radius-control)] border border-[var(--border-subtle,var(--color-border))] bg-[var(--bg-surface-muted,var(--color-surface-alt))] p-0.5 shrink-0"
                  >
                    <button
                      type="button"
                      aria-pressed={language === 'fa'}
                      onClick={() => setLanguage('fa')}
                      className={`min-h-[32px] px-2.5 py-0.5 text-[11px] font-semibold rounded-[calc(var(--radius-control)-2px)] transition-colors whitespace-nowrap ${
                        language === 'fa'
                          ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)]'
                          : 'text-[var(--color-text)] hover:bg-[var(--color-surface)]'
                      }`}
                    >
                      {t('layout.header.languageFaLabel')}
                    </button>
                    <button
                      type="button"
                      aria-pressed={language === 'en'}
                      onClick={() => setLanguage('en')}
                      className={`min-h-[32px] px-2.5 py-0.5 text-[11px] font-semibold rounded-[calc(var(--radius-control)-2px)] transition-colors whitespace-nowrap ${
                        language === 'en'
                          ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)]'
                          : 'text-[var(--color-text)] hover:bg-[var(--color-surface)]'
                      }`}
                    >
                      {t('layout.header.languageEnLabel')}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleOpenFavorites();
                  }}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-medium rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:bg-[var(--color-surface-alt)] transition-colors whitespace-nowrap"
                >
                  <Heart
                    className={`w-3.5 h-3.5 shrink-0 ${favoritesCount > 0 ? 'fill-current text-[var(--color-primary)]' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{t('layout.header.favoritesAriaLabel')}</span>
                  {favoritesCount > 0 && (
                    <span className="text-[11px] font-bold tabular-nums-strict">
                      ({formatNumber(favoritesCount)})
                    </span>
                  )}
                </button>

                {!isChildMode && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={personalizationState.effectiveEnabled}
                    aria-label={t('layout.header.personalizeToggleAria')}
                    disabled={!personalizationState.globalEnabled || isTogglingPersonalization}
                    onClick={() => void handleTogglePersonalization()}
                    className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-medium rounded-full border transition-colors whitespace-nowrap ${
                      !personalizationState.globalEnabled
                        ? 'bg-[var(--bg-surface-muted,var(--color-surface-alt))] text-[var(--text-muted,var(--color-muted))] border-[var(--border-subtle,var(--color-border))] opacity-60 cursor-not-allowed'
                        : personalizationState.effectiveEnabled
                          ? 'bg-[var(--brand-primary-soft,var(--color-surface-alt))] text-[var(--text-primary,var(--color-text))] border-[var(--border-subtle,var(--color-border))]'
                          : 'bg-[var(--bg-surface,var(--color-surface))] text-[var(--text-secondary,var(--color-muted))] border-[var(--border-subtle,var(--color-border))]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        personalizationState.globalEnabled && personalizationState.effectiveEnabled
                          ? 'bg-[var(--brand-primary,var(--color-primary))]'
                          : 'bg-[var(--text-muted,var(--color-muted))]/45'
                      }`}
                    />
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--text-secondary,var(--color-muted))] shrink-0" aria-hidden="true" />
                    <span>
                      {!personalizationState.globalEnabled
                        ? t('layout.header.personalizeDisabledByAdmin')
                        : personalizationState.effectiveEnabled
                          ? t('layout.header.personalizeActive')
                          : t('layout.header.personalizeInactive')}
                    </span>
                  </button>
                )}
                </div>
              </div>

              {currentUser ? (
                <div className="pt-3 border-t border-[var(--color-border)] space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--color-text)] px-1">
                    <User className="w-3.5 h-3.5 text-[var(--color-primary)] shrink-0" aria-hidden="true" />
                    <span className="truncate">{currentUser.displayName}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {canAccessAdminRoute(currentUser) && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          navigateToHash('/admin');
                        }}
                        startIcon={<ShieldCheck className="w-3.5 h-3.5 text-[var(--brand-primary,var(--color-primary))]" />}
                        className="bg-[var(--brand-primary-soft,#E6F4F7)] border-[var(--brand-primary,var(--color-primary))]/30 text-[var(--brand-primary,var(--color-primary))]"
                      >
                        {t('layout.header.adminPanelAction')}
                      </Button>
                    )}
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        navigateToHash('/account/profile');
                      }}
                      startIcon={<User className="w-3.5 h-3.5" />}
                    >
                      {t('layout.header.profileAction')}
                    </Button>
                    {currentUser.passwordHash !== null && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          navigateToHash('/account/change-password');
                        }}
                        startIcon={<KeyRound className="w-3.5 h-3.5" />}
                      >
                        {t('layout.header.changePasswordAction')}
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        void logout().then(() => navigateToHash('/'));
                      }}
                      startIcon={<LogOut className="w-3.5 h-3.5" />}
                    >
                      {t('layout.header.logoutAction')}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="pt-3 border-t border-[var(--color-border)]">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      navigateToHash('/account/login');
                    }}
                    startIcon={<User className="w-3.5 h-3.5" />}
                    className="w-full justify-center"
                  >
                    {t('layout.header.accountAction')}
                  </Button>
                </div>
              )}
            </div>

            {/* Drawer Floor: Stage 48 mobile_drawer_bottom Visual Slot */}
            <div className="mt-auto px-4 pb-4 pt-2 shrink-0">
              <VisualElementSlot slot="mobile_drawer_bottom" />
            </div>
          </aside>
        </div>
      )}

      {/* Floating Toast Notification (zero layout shift, auto-dismisses in 3.5s) */}
      {toastNotice && (
        <div
          key={toastNotice.id}
          role="status"
          aria-live="polite"
          data-testid="rassam-floating-toast"
          className="rassam-toast-enter fixed bottom-4 inset-x-3 sm:inset-x-auto sm:end-5 z-50 sm:w-[360px] max-w-[calc(100vw-1.5rem)] rounded-[var(--radius-card)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text)] shadow-[var(--shadow-modal)] p-3.5"
        >
          <div className="flex items-start gap-2.5">
            <span
              aria-hidden="true"
              className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                toastNotice.variant === 'success'
                  ? 'bg-[var(--color-success-bg)] text-[var(--color-success-text)] border border-[var(--color-success-border)]'
                  : 'bg-[var(--brand-primary-soft,var(--color-info-bg))] text-[var(--brand-primary,var(--color-info-text))] border border-[var(--color-border)]'
              }`}
            >
              {toastNotice.variant === 'success' ? (
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Info className="h-4 w-4" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="text-xs font-bold leading-5 text-[var(--color-text)]">
                {toastNotice.title}
              </p>
              <p className="text-xs leading-5 text-[var(--color-muted)]">
                {toastNotice.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setToastNotice(null)}
              aria-label={t('layout.nav.closeNotice')}
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-[var(--color-muted)] hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)] transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Experimental English Notice Strip */}
      {language === 'en' && (
        <div className="bg-[var(--color-info-bg)] border-b border-[var(--color-info-border)] text-[var(--color-info-text)] text-xs py-1.5 px-3 sm:px-6">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t('layout.header.languageExperimentalNotice')}</span>
            </span>
          </div>
        </div>
      )}

      {/* Stage 35: Slim Offline Status Strip */}
      {!isOnline && (
        <div
          role="status"
          className="bg-[var(--color-surface-alt)] border-b border-[var(--color-border-strong)] text-[var(--color-text)] text-xs py-2 px-3 sm:px-6"
        >
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 font-medium">
              <WifiOff className="w-3.5 h-3.5 text-[var(--color-primary)] shrink-0" aria-hidden="true" />
              <span>{t('offline.banner.message')}</span>
            </span>
            <div className="flex items-center gap-3">
              {currentUser && (
                <a
                  href="#/account/profile?tab=study"
                  className="font-semibold text-[var(--color-primary)] hover:underline underline-offset-4 whitespace-nowrap"
                >
                  {t('offline.banner.openLibrary')}
                </a>
              )}
              {pwaInstallState.canInstall && (
                <button
                  type="button"
                  onClick={() => void triggerPwaInstallAsync()}
                  className="inline-flex items-center gap-1 font-semibold text-[var(--color-primary)] hover:underline underline-offset-4 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t('pwa.install.button')}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 w-full">{children}</main>

      {/* Stage 5-A Compact Child Footer vs Stage 2 Balanced 4-Column Footer */}
      {isChildMode ? (
        <footer
          data-testid="child-compact-footer"
          className="mt-12 bg-[var(--bg-footer,var(--color-surface-alt))] border-t border-[var(--border-subtle,var(--color-border))]"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-7">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <RassamLogo size={28} decorative />
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-extrabold text-[var(--text-primary,var(--color-text))]">
                    {siteTitle || t('app.name')}
                  </span>
                  <span className="text-[var(--border-strong,var(--color-border))]" aria-hidden="true">
                    •
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--brand-primary,var(--color-primary))]">
                    <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{t('child5a.footer.safeSpaceLabel')}</span>
                  </span>
                </div>
              </div>

              <button
                type="button"
                data-testid="child-parents-exit-button"
                onClick={handleExitChildToAllAges}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-full border border-[var(--border-strong,var(--color-border))] bg-[var(--bg-surface,var(--color-surface))] text-xs sm:text-sm font-bold text-[var(--text-primary,var(--color-text))] hover:border-[var(--brand-primary,var(--color-primary))] hover:text-[var(--brand-primary,var(--color-primary))] transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary,var(--color-primary))]"
              >
                <Users className="w-4 h-4 text-[var(--brand-primary,var(--color-primary))] shrink-0" aria-hidden="true" />
                <span>{t('child5a.footer.parentsExitButton')}</span>
              </button>
            </div>
            <VisualElementSlot slot="site_footer" className="mt-4" />
          </div>
        </footer>
      ) : (
        <footer className="mt-14 bg-[var(--bg-footer,var(--color-surface-alt))] border-t border-[var(--border-subtle,var(--color-border))]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-10">
              {/* Column 1: Brand Identity */}
              <div className="space-y-3">
                <h2 className="inline-flex items-center gap-2 text-base font-extrabold text-[var(--text-primary,var(--color-text))]">
                  <RassamLogo size={28} decorative />
                  <span>{siteTitle || t('app.name')}</span>
                </h2>
                <p className="text-xs font-semibold text-[var(--brand-primary,var(--color-primary))]">
                  {siteSubtitle || t('app.subtitle')}
                </p>
                <p className="text-xs sm:text-sm text-[var(--text-secondary,var(--color-muted))] leading-relaxed">
                  {t('layout.footer.studioDesc')}
                </p>
              </div>

              {/* Column 2: Content Sections */}
              <div className="space-y-3">
                <h2 className="text-sm font-bold text-[var(--text-primary,var(--color-text))]">
                  {t('layout.footer.contentTitle')}
                </h2>
                <ul className="space-y-2.5 text-xs sm:text-sm text-[var(--text-secondary,var(--color-muted))]">
                  <li>
                    <a href="#/" className="hover:text-[var(--brand-primary,var(--color-primary))] transition-colors">
                      {t('layout.footer.linkHome')}
                    </a>
                  </li>
                  <li>
                    <a href="#/content" className="hover:text-[var(--brand-primary,var(--color-primary))] transition-colors">
                      {t('layout.footer.linkContentBank')}
                    </a>
                  </li>
                  <li>
                    <a href="#/collections" className="hover:text-[var(--brand-primary,var(--color-primary))] transition-colors">
                      {t('layout.footer.linkCollections')}
                    </a>
                  </li>
                  {isFilmsEnabled && (
                    <li>
                      <a href="#/films" className="hover:text-[var(--brand-primary,var(--color-primary))] transition-colors">
                        {t('layout.footer.linkFilms')}
                      </a>
                    </li>
                  )}
                  {isBooksEnabled && (
                    <li>
                      <a href="#/books" className="hover:text-[var(--brand-primary,var(--color-primary))] transition-colors">
                        {t('layout.footer.linkBooks')}
                      </a>
                    </li>
                  )}
                  {isGamesEnabled && (
                    <li>
                      <a href="#/games" className="hover:text-[var(--brand-primary,var(--color-primary))] transition-colors">
                        {t('layout.footer.linkGames')}
                      </a>
                    </li>
                  )}
                </ul>
              </div>

              {/* Column 3: Community & Account */}
              <div className="space-y-3">
                <h2 className="text-sm font-bold text-[var(--text-primary,var(--color-text))]">
                  {t('layout.footer.communityTitle')}
                </h2>
                <ul className="space-y-2.5 text-xs sm:text-sm text-[var(--text-secondary,var(--color-muted))]">
                  {isContentRequestsEnabled && (
                    <li>
                      <a href="#/requests" className="hover:text-[var(--brand-primary,var(--color-primary))] transition-colors">
                        {t('layout.footer.linkRequests')}
                      </a>
                    </li>
                  )}
                  {isExpertQaEnabled && (
                    <li>
                      <a href="#/ask-expert" className="hover:text-[var(--brand-primary,var(--color-primary))] transition-colors">
                        {t('layout.footer.linkAskExpert')}
                      </a>
                    </li>
                  )}
                  {isCulturalVowEnabled && (
                    <li>
                      <a href="#/cultural-vow" className="hover:text-[var(--brand-primary,var(--color-primary))] transition-colors">
                        {t('layout.footer.linkCulturalVow')}
                      </a>
                    </li>
                  )}
                  <li>
                    <a
                      href={currentUser ? '#/account/profile' : '#/account/login'}
                      className="hover:text-[var(--brand-primary,var(--color-primary))] transition-colors"
                    >
                      {currentUser ? t('layout.footer.linkProfile') : t('layout.footer.linkAccount')}
                    </a>
                  </li>
                  {isClubModuleEnabled && (
                    <li>
                      <a href="#/club" className="hover:text-[var(--brand-primary,var(--color-primary))] transition-colors">
                        {t('layout.footer.linkClub')}
                      </a>
                    </li>
                  )}
                </ul>
              </div>

              {/* Column 4: Help & Policies */}
              <div className="space-y-3">
                <h2 className="text-sm font-bold text-[var(--text-primary,var(--color-text))]">
                  {t('layout.footer.helpTitle')}
                </h2>
                {footerPages.length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary,var(--color-muted))]">
                    {t('layout.footer.noStaticPages')}
                  </p>
                ) : (
                  <ul className="space-y-2.5 text-xs sm:text-sm text-[var(--text-secondary,var(--color-muted))]">
                    {footerPages.map((page) => (
                      <li key={page.id}>
                        <a
                          href={`#/p/${encodeURIComponent(page.slug)}`}
                          className="hover:text-[var(--brand-primary,var(--color-primary))] transition-colors"
                        >
                          {page.title}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {officialChannels.length > 0 && (
              <section
                aria-label={t('layout.footer.officialChannelsAria')}
                className="mt-7 pt-6 border-t border-[var(--color-border)] space-y-3"
              >
                <h2 className="text-sm font-semibold text-[var(--color-text)]">
                  {t('layout.footer.officialChannelsTitle')}
                </h2>
                <ul className="flex flex-wrap items-center gap-2.5">
                  {officialChannels.map((channel) => (
                    <li key={channel.id}>
                      <a
                        href={channel.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 min-h-[38px] px-3.5 py-1.5 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] text-xs sm:text-sm font-medium text-[var(--color-text)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
                      >
                        <PlatformIcon
                          platform={channel.platform}
                          customIconDataUrl={channel.customIconDataUrl}
                          className="w-4 h-4 text-[var(--color-primary)] shrink-0"
                        />
                        <span>{channel.title}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <VisualElementSlot slot="site_footer" className="mt-6" />

            <div className="mt-8 pt-5 border-t border-[var(--color-border)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-muted)]">
              <span>{t('app.footerNote')}</span>
            </div>
          </div>
        </footer>
      )}

      {/* Stage 48: Non-blocking Floating Viewport Corner Character Slot (z-index: 25) */}
      <VisualElementSlot slot="viewport_floating_corner" />
    </div>
  );
}
