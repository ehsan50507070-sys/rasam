import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { envConfig } from './infrastructure/config/envConfig';
import { AuthProvider } from './web/auth/AuthContext';
import { AgeGateModal } from './web/components/AgeGateModal';
import { ClubRewardToast } from './web/components/club/ClubRewardToast';
import { ErrorBoundary } from './web/components/ErrorBoundary';
import { RouteLoadingFallback } from './web/components/RouteLoadingFallback';
import { AgeProvider } from './web/context/AgeContext';
import { LocaleProvider, useLocale } from './web/context/LocaleContext';
import { HomePage } from './web/pages/HomePage';
import { HashRouter, type HashRouteConfig } from './web/router/HashRouter';
import { appContainer } from './web/services/appContainer';
import { resolveAgeThemeRouteScope } from './core/services/ageThemeService';
import { readDisplayPreferences } from './core/services/displayPreferencesService';
import {
  ThemeSyncController,
  syncDisplayAndAgeDom,
} from './web/components/themes/ThemeSyncController';
import { ThemeManager } from './web/theme/ThemeManager';

// Initialize display preferences (3 color themes, font family, scale) + age-adaptive tokens on <html> synchronously (zero FOUC)
ThemeManager.initialize();
const initialDisplayPrefs = readDisplayPreferences();
syncDisplayAndAgeDom({
  colorTheme: initialDisplayPrefs.colorTheme,
  fontFamily: initialDisplayPrefs.fontFamily,
  fontScale: initialDisplayPrefs.fontScale,
  ageTheme: 'default',
  routeScope: resolveAgeThemeRouteScope(
    typeof window !== 'undefined' ? window.location.hash : '',
  ),
  culture: 'ir',
});
appContainer.recordStartupLogOnce();
void appContainer.ensureInitializedAtStartup();

// Eagerly loaded: HomePage (instant first paint)
// Lazily loaded: all secondary public, account, health, setup, and dev pages
const LazyContentBankPage = lazy(() =>
  import('./web/pages/ContentBankPage').then((m) => ({ default: m.ContentBankPage })),
);
const LazyCollectionsPortalPage = lazy(
  () => import('./web/pages/CollectionsPortalPage'),
);
const LazyFilmsPortalPage = lazy(() =>
  import('./web/pages/FilmsPortalPage').then((m) => ({ default: m.FilmsPortalPage })),
);
const LazyBooksPortalPage = lazy(() =>
  import('./web/pages/BooksPortalPage').then((m) => ({ default: m.BooksPortalPage })),
);
const LazyGamesPortalPage = lazy(() =>
  import('./web/pages/GamesPortalPage').then((m) => ({ default: m.GamesPortalPage })),
);
const LazySearchResultsPage = lazy(() =>
  import('./web/pages/SearchResultsPage').then((m) => ({ default: m.SearchResultsPage })),
);
const LazyContentRequestsPage = lazy(() =>
  import('./web/pages/ContentRequestsPage').then((m) => ({ default: m.ContentRequestsPage })),
);
const LazyCulturalVowPage = lazy(() =>
  import('./web/pages/CulturalVowPage').then((m) => ({ default: m.CulturalVowPage })),
);
const LazyAskExpertPage = lazy(() =>
  import('./web/pages/AskExpertPage').then((m) => ({ default: m.AskExpertPage })),
);
const LazyClubPage = lazy(() =>
  import('./web/pages/ClubPage').then((m) => ({ default: m.ClubPage })),
);
const LazyHealthPage = lazy(() =>
  import('./web/pages/HealthPage').then((m) => ({ default: m.HealthPage })),
);
const LazyComponentsLabPage = lazy(() =>
  import('./web/pages/ComponentsLabPage').then((m) => ({ default: m.ComponentsLabPage })),
);
const LazyInitialAdminSetupPage = lazy(() =>
  import('./web/pages/InitialAdminSetupPage').then((m) => ({ default: m.InitialAdminSetupPage })),
);
const LazyRegisterPage = lazy(() =>
  import('./web/pages/account/RegisterPage').then((m) => ({ default: m.RegisterPage })),
);
const LazyConfirmEmailPage = lazy(() =>
  import('./web/pages/account/ConfirmEmailPage').then((m) => ({ default: m.ConfirmEmailPage })),
);
const LazyLoginPage = lazy(() =>
  import('./web/pages/account/LoginPage').then((m) => ({ default: m.LoginPage })),
);
const LazyProfilePage = lazy(() =>
  import('./web/pages/account/ProfilePage').then((m) => ({ default: m.ProfilePage })),
);
const LazyForgotPasswordPage = lazy(() =>
  import('./web/pages/account/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage })),
);
const LazyResetPasswordPage = lazy(() =>
  import('./web/pages/account/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage })),
);
const LazyChangePasswordPage = lazy(() =>
  import('./web/pages/account/ChangePasswordPage').then((m) => ({
    default: m.ChangePasswordPage,
  })),
);

function withRouteSuspense(node: ReactNode): ReactNode {
  return <Suspense fallback={<RouteLoadingFallback />}>{node}</Suspense>;
}

const routes: HashRouteConfig[] = [
  {
    path: '/',
    render: (currentRoute) => <HomePage currentRoute={currentRoute} />,
  },
  {
    path: '/content',
    render: (currentRoute) =>
      withRouteSuspense(<LazyContentBankPage currentRoute={currentRoute} />),
  },
  {
    path: '/collections',
    render: (currentRoute) =>
      withRouteSuspense(<LazyCollectionsPortalPage currentRoute={currentRoute} />),
  },
  {
    path: '/films',
    render: (currentRoute) =>
      withRouteSuspense(<LazyFilmsPortalPage currentRoute={currentRoute} />),
  },
  {
    path: '/books',
    render: (currentRoute) =>
      withRouteSuspense(<LazyBooksPortalPage currentRoute={currentRoute} />),
  },
  {
    path: '/games',
    render: (currentRoute) =>
      withRouteSuspense(<LazyGamesPortalPage currentRoute={currentRoute} />),
  },
  {
    path: '/search',
    render: (currentRoute) =>
      withRouteSuspense(<LazySearchResultsPage currentRoute={currentRoute} />),
  },
  {
    path: '/requests',
    render: (currentRoute) =>
      withRouteSuspense(<LazyContentRequestsPage currentRoute={currentRoute} />),
  },
  {
    path: '/cultural-vow',
    render: (currentRoute) =>
      withRouteSuspense(<LazyCulturalVowPage currentRoute={currentRoute} />),
  },
  {
    path: '/ask-expert',
    render: (currentRoute) =>
      withRouteSuspense(<LazyAskExpertPage currentRoute={currentRoute} />),
  },
  {
    path: '/club',
    render: (currentRoute) =>
      withRouteSuspense(<LazyClubPage currentRoute={currentRoute} />),
  },
  {
    path: '/health',
    render: (currentRoute) =>
      withRouteSuspense(<LazyHealthPage currentRoute={currentRoute} />),
  },
  {
    path: '/account/register',
    render: (currentRoute) =>
      withRouteSuspense(<LazyRegisterPage currentRoute={currentRoute} />),
  },
  {
    path: '/account/confirm-email',
    render: (currentRoute) =>
      withRouteSuspense(<LazyConfirmEmailPage currentRoute={currentRoute} />),
  },
  {
    path: '/account/login',
    render: (currentRoute) =>
      withRouteSuspense(<LazyLoginPage currentRoute={currentRoute} />),
  },
  {
    path: '/account/profile',
    render: (currentRoute) =>
      withRouteSuspense(<LazyProfilePage currentRoute={currentRoute} />),
  },
  {
    path: '/account/forgot-password',
    render: (currentRoute) =>
      withRouteSuspense(<LazyForgotPasswordPage currentRoute={currentRoute} />),
  },
  {
    path: '/account/reset-password',
    render: (currentRoute) =>
      withRouteSuspense(<LazyResetPasswordPage currentRoute={currentRoute} />),
  },
  {
    path: '/account/change-password',
    render: (currentRoute) =>
      withRouteSuspense(<LazyChangePasswordPage currentRoute={currentRoute} />),
  },
  {
    path: '/setup/initial-admin',
    render: (currentRoute) =>
      withRouteSuspense(<LazyInitialAdminSetupPage currentRoute={currentRoute} />),
  },
  ...(envConfig.isDevPreview
    ? [
        {
          path: '/dev/components',
          render: (currentRoute: string) =>
            withRouteSuspense(<LazyComponentsLabPage currentRoute={currentRoute} />),
        },
      ]
    : []),
];

function LocalizedAppShell() {
  const { language } = useLocale();
  return (
    <ErrorBoundary key={language}>
      <HashRouter routes={routes} defaultRoute={envConfig.defaultHashRoute} />
      <AgeGateModal />
      <ClubRewardToast />
    </ErrorBoundary>
  );
}

export default function App() {
  useEffect(() => {
    let active = true;
    void appContainer.ensureInitializedAtStartup().then(() => {
      if (active) {
        appContainer.backupScheduler.start();
        appContainer.dailyStatsAggregationJob.start();
        appContainer.survivalExportScheduler.start();
      }
    });
    return () => {
      active = false;
      appContainer.backupScheduler.stop();
      appContainer.dailyStatsAggregationJob.stop();
      appContainer.survivalExportScheduler.stop();
    };
  }, []);

  return (
    <LocaleProvider>
      <AuthProvider>
        <AgeProvider>
          <ThemeSyncController>
            <LocalizedAppShell />
          </ThemeSyncController>
        </AgeProvider>
      </AuthProvider>
    </LocaleProvider>
  );
}
