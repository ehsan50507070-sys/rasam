import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { canAccessAdminRoute } from '../../core/services/navigationGuardService';
import { canAccessAdminRouteSpec, findAdminRouteSpec } from '../admin/adminNavConfig';
import { useAuth } from '../auth/AuthContext';
import { RouteLoadingFallback } from '../components/RouteLoadingFallback';
import { useLocale } from '../context/LocaleContext';
import { usePageMeta } from '../hooks/usePageMeta';
import { MainLayout } from '../layouts/MainLayout';
import { NotFoundPage } from '../pages/NotFoundPage';
import { ServerErrorPage } from '../pages/ServerErrorPage';
import {
  isLocaleNamespaceLoaded,
  loadLocaleNamespaceAsync,
  type LocaleNamespace,
} from '../resources/i18n';
import { appContainer } from '../services/appContainer';
import { ThemeManager } from '../theme/ThemeManager';

// Lazily loaded public detail & utility pages
const LazyContentDetailPage = lazy(() =>
  import('../pages/ContentDetailPage').then((m) => ({ default: m.ContentDetailPage })),
);
const LazyCollectionDetailPage = lazy(
  () => import('../pages/CollectionDetailPage'),
);
const LazyFilmDetailPage = lazy(() =>
  import('../pages/FilmDetailPage').then((m) => ({ default: m.FilmDetailPage })),
);
const LazyBookDetailPage = lazy(() =>
  import('../pages/BookDetailPage').then((m) => ({ default: m.BookDetailPage })),
);
const LazyGamePlayPage = lazy(() =>
  import('../pages/GamePlayPage').then((m) => ({ default: m.GamePlayPage })),
);
const LazyPublicMediaPage = lazy(() =>
  import('../pages/PublicMediaPage').then((m) => ({ default: m.PublicMediaPage })),
);
const LazySignedDownloadPage = lazy(() =>
  import('../pages/SignedDownloadPage').then((m) => ({ default: m.SignedDownloadPage })),
);
const LazyStaticPageView = lazy(() =>
  import('../pages/StaticPageView').then((m) => ({ default: m.StaticPageView })),
);
const LazyChangePasswordPage = lazy(() =>
  import('../pages/account/ChangePasswordPage').then((m) => ({
    default: m.ChangePasswordPage,
  })),
);

// Lazily loaded admin pages (0 bytes in public entry bundle)
const LazyAdminForbiddenPage = lazy(() =>
  import('../admin/AdminForbiddenPage').then((m) => ({ default: m.AdminForbiddenPage })),
);
const LazyAdminHomePage = lazy(() =>
  import('../admin/AdminHomePage').then((m) => ({ default: m.AdminHomePage })),
);
const LazyAdminModulePlaceholderPage = lazy(() =>
  import('../admin/AdminModulePlaceholderPage').then((m) => ({
    default: m.AdminModulePlaceholderPage,
  })),
);
const LazyAdminSettingsPage = lazy(() =>
  import('../admin/AdminSettingsPage').then((m) => ({ default: m.AdminSettingsPage })),
);
const LazyAdminStaffPage = lazy(() =>
  import('../admin/AdminStaffPage').then((m) => ({ default: m.AdminStaffPage })),
);
const LazyAdminStorageTestPage = lazy(() =>
  import('../admin/AdminStorageTestPage').then((m) => ({ default: m.AdminStorageTestPage })),
);
const LazyAdminUsersPage = lazy(() =>
  import('../admin/AdminUsersPage').then((m) => ({ default: m.AdminUsersPage })),
);
const LazyAdminContentFormPage = lazy(() =>
  import('../admin/pages/AdminContentFormPage').then((m) => ({
    default: m.AdminContentFormPage,
  })),
);
const LazyAdminContentListPage = lazy(() =>
  import('../admin/pages/AdminContentListPage').then((m) => ({
    default: m.AdminContentListPage,
  })),
);
const LazyAdminBackupPage = lazy(() =>
  import('../admin/pages/AdminBackupPage').then((m) => ({ default: m.AdminBackupPage })),
);
const LazyAdminCommentsPage = lazy(() =>
  import('../admin/pages/AdminCommentsPage').then((m) => ({ default: m.AdminCommentsPage })),
);
const LazyAdminDashboardPage = lazy(() =>
  import('../admin/pages/AdminDashboardPage').then((m) => ({
    default: m.AdminDashboardPage,
  })),
);
const LazyAdminLayoutPage = lazy(() =>
  import('../admin/pages/AdminLayoutPage').then((m) => ({ default: m.AdminLayoutPage })),
);
const LazyAdminPortalsPage = lazy(() =>
  import('../admin/pages/AdminPortalsPage').then((m) => ({ default: m.AdminPortalsPage })),
);
const LazyAdminRequestsPage = lazy(() =>
  import('../admin/pages/AdminRequestsPage').then((m) => ({ default: m.AdminRequestsPage })),
);
const LazyAdminCulturalVowPage = lazy(() =>
  import('../admin/pages/AdminCulturalVowPage').then((m) => ({
    default: m.AdminCulturalVowPage,
  })),
);
const LazyAdminExpertQaPage = lazy(() =>
  import('../admin/pages/AdminExpertQaPage').then((m) => ({
    default: m.AdminExpertQaPage,
  })),
);
const LazyAdminClubPage = lazy(() =>
  import('../admin/pages/AdminClubPage').then((m) => ({
    default: m.AdminClubPage,
  })),
);
const LazyAdminSmartImportPage = lazy(() =>
  import('../admin/pages/AdminSmartImportPage').then((m) => ({
    default: m.AdminSmartImportPage,
  })),
);
const LazyAdminTaxonomyPage = lazy(() =>
  import('../admin/pages/AdminTaxonomyPage').then((m) => ({ default: m.AdminTaxonomyPage })),
);
const LazyAdminCollectionsPage = lazy(
  () => import('../admin/pages/AdminCollectionsPage'),
);
const LazyAdminLinkHealthPage = lazy(
  () => import('../admin/pages/AdminLinkHealthPage'),
);
const LazyAdminModerationDeskPage = lazy(() =>
  import('../admin/pages/AdminModerationDeskPage').then((m) => ({
    default: m.AdminModerationDeskPage,
  })),
);
const LazyAdminPollsPage = lazy(() =>
  import('../admin/pages/AdminPollsPage').then((m) => ({
    default: m.AdminPollsPage,
  })),
);

export interface HashRouteConfig {
  path: string;
  render: (currentRoute: string) => ReactNode;
}

interface HashRouterProps {
  routes: HashRouteConfig[];
  defaultRoute: string;
}

function splitHashParts(rawHash: string): { path: string; query: string } {
  const trimmed = rawHash.trim();
  if (!trimmed || trimmed === '#' || trimmed === '#/') {
    return { path: '/', query: '' };
  }

  const withoutHash = trimmed.startsWith('#') ? trimmed.slice(1) : trimmed;
  const queryIndex = withoutHash.indexOf('?');
  const rawPath = queryIndex === -1 ? withoutHash : withoutHash.slice(0, queryIndex);
  const query = queryIndex === -1 ? '' : withoutHash.slice(queryIndex + 1);

  const withLeadingSlash = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
  const normalizedPath =
    withLeadingSlash.length > 1 && withLeadingSlash.endsWith('/')
      ? withLeadingSlash.slice(0, -1)
      : withLeadingSlash;

  return { path: normalizedPath || '/', query };
}

function getRequiredNamespacesForPath(normalizedLowerPath: string): LocaleNamespace[] {
  if (normalizedLowerPath === '/admin' || normalizedLowerPath.startsWith('/admin/')) {
    return ['admin'];
  }
  if (normalizedLowerPath === '/setup' || normalizedLowerPath.startsWith('/setup/')) {
    return ['admin', 'health'];
  }
  if (normalizedLowerPath === '/health' || normalizedLowerPath.startsWith('/health/')) {
    return ['health', 'admin'];
  }
  if (normalizedLowerPath === '/dev' || normalizedLowerPath.startsWith('/dev/')) {
    return ['health'];
  }
  if (normalizedLowerPath.startsWith('/media/')) {
    return ['admin'];
  }
  return [];
}

function withLazyFallback(node: ReactNode): ReactNode {
  return <Suspense fallback={<RouteLoadingFallback />}>{node}</Suspense>;
}

export function navigateToHash(path: string, options?: { replace?: boolean }): void {
  const cleanTarget = path.startsWith('#') ? path.slice(1) : path;
  const normalized = cleanTarget.startsWith('/') ? cleanTarget : `/${cleanTarget}`;
  const targetHash = `#${normalized}`;
  if (typeof window !== 'undefined' && window.location.hash !== targetHash) {
    if (options?.replace) {
      window.history.replaceState(null, '', targetHash);
      window.dispatchEvent(new Event('hashchange'));
    } else {
      window.location.hash = targetHash;
    }
  }
}

export function HashRouter({ routes, defaultRoute }: HashRouterProps) {
  const {
    currentUser,
    siteTitle,
    userPermissions,
    isCommentsEnabled,
    isContentRequestsEnabled,
    isAuthReady,
  } = useAuth();
  // Subscribe to locale dictionary version so lazy namespace loads trigger immediate re-render
  const { dictionaryVersion } = useLocale();
  void dictionaryVersion;

  const normalizedDefault = splitHashParts(defaultRoute).path;
  const mustForcePasswordChange = Boolean(isAuthReady && currentUser?.mustChangePassword);
  const lastDeniedLogKeyRef = useRef<string | null>(null);

  const [routeState, setRouteState] = useState<{ path: string; fullHash: string }>(() => {
    if (typeof window === 'undefined') {
      return { path: normalizedDefault, fullHash: `#${normalizedDefault}` };
    }
    const { path } = splitHashParts(window.location.hash);
    const hasRootRoute = routes.some((route) => splitHashParts(route.path).path === '/');
    const resolvedPath = path === '/' && !hasRootRoute ? normalizedDefault : path;
    return {
      path: resolvedPath,
      fullHash: window.location.hash || `#${resolvedPath}`,
    };
  });

  useEffect(() => {
    const syncRoute = () => {
      ThemeManager.syncFromCurrentHash();
      const { path } = splitHashParts(window.location.hash);
      const hasRootRoute = routes.some((route) => splitHashParts(route.path).path === '/');

      if (path === '/' && !hasRootRoute) {
        const targetHash = `#${normalizedDefault}`;
        if (window.location.hash !== targetHash) {
          window.history.replaceState(null, '', targetHash);
        }
        setRouteState({ path: normalizedDefault, fullHash: targetHash });
        return;
      }

      setRouteState({
        path,
        fullHash: window.location.hash || `#${path}`,
      });
    };

    syncRoute();
    window.addEventListener('hashchange', syncRoute);
    return () => window.removeEventListener('hashchange', syncRoute);
  }, [normalizedDefault, routes]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [routeState.path]);

  useEffect(() => {
    if (mustForcePasswordChange && routeState.path !== '/account/change-password') {
      const targetHash = '#/account/change-password';
      if (typeof window !== 'undefined' && window.location.hash !== targetHash) {
        window.history.replaceState(null, '', targetHash);
      }
      setRouteState({ path: '/account/change-password', fullHash: targetHash });
    }
  }, [mustForcePasswordChange, routeState.path]);

  const normalizedRouteLower = routeState.path.toLowerCase();
  const requiredNamespaces = getRequiredNamespacesForPath(normalizedRouteLower);
  const areRequiredNamespacesReady = requiredNamespaces.every((ns) =>
    isLocaleNamespaceLoaded(ns),
  );

  useEffect(() => {
    if (requiredNamespaces.length === 0 || areRequiredNamespacesReady) {
      return;
    }
    for (const ns of requiredNamespaces) {
      void loadLocaleNamespaceAsync(ns);
    }
  }, [areRequiredNamespacesReady, normalizedRouteLower]);

  usePageMeta({
    currentRoute: routeState.fullHash,
    siteTitle,
  });

  const isAdminRoute =
    normalizedRouteLower === '/admin' || normalizedRouteLower.startsWith('/admin/');
  const matchedAdminSpec = isAdminRoute ? findAdminRouteSpec(routeState.path) : null;
  const hasAdminShellAccess = isAuthReady && canAccessAdminRoute(currentUser);
  const isModuleDisabledAdminRoute =
    (matchedAdminSpec?.id === 'comments' && !isCommentsEnabled) ||
    (matchedAdminSpec?.id === 'requests' && !isContentRequestsEnabled);
  const isAdminAllowed =
    hasAdminShellAccess &&
    matchedAdminSpec !== null &&
    !isModuleDisabledAdminRoute &&
    canAccessAdminRouteSpec(currentUser, userPermissions, matchedAdminSpec);

  useEffect(() => {
    if (
      !isAdminRoute ||
      !isAuthReady ||
      !hasAdminShellAccess ||
      !matchedAdminSpec ||
      isModuleDisabledAdminRoute ||
      isAdminAllowed
    ) {
      lastDeniedLogKeyRef.current = null;
      return;
    }

    const reqId =
      matchedAdminSpec.sectionPermissionKey ??
      (Array.isArray(matchedAdminSpec.requirement)
        ? matchedAdminSpec.requirement.join('|')
        : matchedAdminSpec.requirement);
    const logKey = `${currentUser?.id ?? 'none'}:${matchedAdminSpec.path}:${reqId}`;
    if (lastDeniedLogKeyRef.current === logKey) {
      return;
    }
    lastDeniedLogKeyRef.current = logKey;

    if (matchedAdminSpec.requirement === 'superadmin') {
      appContainer.permissionPolicyService.authorizeSuperAdminOnly(
        currentUser,
        routeState.fullHash,
      );
    } else if (matchedAdminSpec.sectionPermissionKey) {
      void appContainer.permissionPolicyService.authorizePermission(
        currentUser,
        matchedAdminSpec.sectionPermissionKey,
        routeState.fullHash,
      );
    } else if (Array.isArray(matchedAdminSpec.requirement)) {
      void appContainer.permissionPolicyService.authorizeAnyPermission(
        currentUser,
        matchedAdminSpec.requirement,
        routeState.fullHash,
      );
    } else if (
      typeof matchedAdminSpec.requirement === 'string' &&
      matchedAdminSpec.requirement !== 'shell'
    ) {
      void appContainer.permissionPolicyService.authorizePermission(
        currentUser,
        matchedAdminSpec.requirement,
        routeState.fullHash,
      );
    }
  }, [
    currentUser,
    hasAdminShellAccess,
    isAdminAllowed,
    isAdminRoute,
    isAuthReady,
    isModuleDisabledAdminRoute,
    matchedAdminSpec,
    routeState.fullHash,
  ]);

  if (mustForcePasswordChange) {
    return withLazyFallback(
      <LazyChangePasswordPage currentRoute="#/account/change-password" />,
    );
  }

  // Wait briefly for route-specific lazy Persian namespace so raw keys never flash
  if (!areRequiredNamespacesReady) {
    return <RouteLoadingFallback />;
  }

  // 500 Server Error Preview Route (#/error/500)
  if (normalizedRouteLower === '/error/500') {
    return <ServerErrorPage currentRoute={routeState.fullHash} />;
  }

  // Public Media Route (#/media/:storageKey)
  if (normalizedRouteLower.startsWith('/media/')) {
    const rawKey = routeState.path.slice('/media/'.length);
    let decodedKey = rawKey;
    try {
      decodedKey = decodeURIComponent(rawKey);
    } catch {
      decodedKey = rawKey;
    }
    return withLazyFallback(
      <LazyPublicMediaPage currentRoute={routeState.fullHash} storageKey={decodedKey} />,
    );
  }

  // Signed Download Route (#/download/:token)
  if (normalizedRouteLower.startsWith('/download/')) {
    const rawToken = routeState.path.slice('/download/'.length);
    let decodedToken = rawToken;
    try {
      decodedToken = decodeURIComponent(rawToken);
    } catch {
      decodedToken = rawToken;
    }
    if (!decodedToken.trim()) {
      return <NotFoundPage currentRoute={routeState.fullHash} />;
    }
    return withLazyFallback(
      <LazySignedDownloadPage
        currentRoute={routeState.fullHash}
        token={decodedToken.trim()}
      />,
    );
  }

  // Public Content Detail Route (#/content/:slug)
  if (normalizedRouteLower.startsWith('/content/')) {
    const rawSlug = routeState.path.slice('/content/'.length);
    let decodedSlug = rawSlug;
    try {
      decodedSlug = decodeURIComponent(rawSlug);
    } catch {
      decodedSlug = rawSlug;
    }
    if (!decodedSlug.trim()) {
      return <NotFoundPage currentRoute={routeState.fullHash} />;
    }
    return withLazyFallback(
      <LazyContentDetailPage
        currentRoute={routeState.fullHash}
        slug={decodedSlug}
      />,
    );
  }

  // Public Collection Detail Route (#/collections/:slug)
  if (normalizedRouteLower.startsWith('/collections/')) {
    const rawSlug = routeState.path.slice('/collections/'.length);
    let decodedSlug = rawSlug;
    try {
      decodedSlug = decodeURIComponent(rawSlug);
    } catch {
      decodedSlug = rawSlug;
    }
    if (!decodedSlug.trim()) {
      return <NotFoundPage currentRoute={routeState.fullHash} />;
    }
    return withLazyFallback(
      <LazyCollectionDetailPage
        currentRoute={routeState.fullHash}
        slug={decodedSlug}
      />,
    );
  }

  // Public Film Detail Route (#/films/:slug)
  if (normalizedRouteLower.startsWith('/films/')) {
    const rawSlug = routeState.path.slice('/films/'.length);
    let decodedSlug = rawSlug;
    try {
      decodedSlug = decodeURIComponent(rawSlug);
    } catch {
      decodedSlug = rawSlug;
    }
    if (!decodedSlug.trim()) {
      return <NotFoundPage currentRoute={routeState.fullHash} />;
    }
    return withLazyFallback(
      <LazyFilmDetailPage
        currentRoute={routeState.fullHash}
        slug={decodedSlug}
      />,
    );
  }

  // Public Book Detail Route (#/books/:slug)
  if (normalizedRouteLower.startsWith('/books/')) {
    const rawSlug = routeState.path.slice('/books/'.length);
    let decodedSlug = rawSlug;
    try {
      decodedSlug = decodeURIComponent(rawSlug);
    } catch {
      decodedSlug = rawSlug;
    }
    if (!decodedSlug.trim()) {
      return <NotFoundPage currentRoute={routeState.fullHash} />;
    }
    return withLazyFallback(
      <LazyBookDetailPage
        currentRoute={routeState.fullHash}
        slug={decodedSlug}
      />,
    );
  }

  // Public Game Play Route (#/games/:slug)
  if (normalizedRouteLower.startsWith('/games/')) {
    const rawSlug = routeState.path.slice('/games/'.length);
    let decodedSlug = rawSlug;
    try {
      decodedSlug = decodeURIComponent(rawSlug);
    } catch {
      decodedSlug = rawSlug;
    }
    if (!decodedSlug.trim()) {
      return <NotFoundPage currentRoute={routeState.fullHash} />;
    }
    return withLazyFallback(
      <LazyGamePlayPage
        currentRoute={routeState.fullHash}
        slug={decodedSlug}
      />,
    );
  }

  // Public Static Page Route (#/p/:slug)
  if (normalizedRouteLower.startsWith('/p/')) {
    const rawSlug = routeState.path.slice('/p/'.length);
    let decodedSlug = rawSlug;
    try {
      decodedSlug = decodeURIComponent(rawSlug);
    } catch {
      decodedSlug = rawSlug;
    }
    if (!decodedSlug.trim()) {
      return <NotFoundPage currentRoute={routeState.fullHash} />;
    }
    return withLazyFallback(
      <LazyStaticPageView
        currentRoute={routeState.fullHash}
        slug={decodedSlug}
      />,
    );
  }

  if (isAdminRoute) {
    if (!isAuthReady) {
      return (
        <MainLayout currentRoute={routeState.fullHash}>
          <RouteLoadingFallback compact />
        </MainLayout>
      );
    }

    if (!hasAdminShellAccess) {
      return <NotFoundPage currentRoute={routeState.fullHash} />;
    }

    if (!matchedAdminSpec || isModuleDisabledAdminRoute) {
      return <NotFoundPage currentRoute={routeState.fullHash} />;
    }

    if (!isAdminAllowed) {
      return withLazyFallback(
        <LazyAdminForbiddenPage
          currentRoute={routeState.fullHash}
          requiredPermission={
            matchedAdminSpec.requirement === 'superadmin'
              ? 'SuperAdminOnly'
              : matchedAdminSpec.requirement === 'shell'
                ? 'dashboard.view'
                : matchedAdminSpec.requirement
          }
        />,
      );
    }

    switch (matchedAdminSpec.id) {
      case 'home':
        return withLazyFallback(<LazyAdminHomePage currentRoute={routeState.fullHash} />);
      case 'dashboard':
        return withLazyFallback(<LazyAdminDashboardPage currentRoute={routeState.fullHash} />);
      case 'staff':
        return withLazyFallback(<LazyAdminStaffPage currentRoute={routeState.fullHash} />);
      case 'users':
        return withLazyFallback(<LazyAdminUsersPage currentRoute={routeState.fullHash} />);
      case 'settings':
        return withLazyFallback(<LazyAdminSettingsPage currentRoute={routeState.fullHash} />);
      case 'taxonomy':
        return withLazyFallback(<LazyAdminTaxonomyPage currentRoute={routeState.fullHash} />);
      case 'comments':
        return withLazyFallback(<LazyAdminCommentsPage currentRoute={routeState.fullHash} />);
      case 'requests':
        return withLazyFallback(<LazyAdminRequestsPage currentRoute={routeState.fullHash} />);
      case 'cultural-vow':
        return withLazyFallback(
          <LazyAdminCulturalVowPage currentRoute={routeState.fullHash} />,
        );
      case 'expert-qa':
        return withLazyFallback(
          <LazyAdminExpertQaPage currentRoute={routeState.fullHash} />,
        );
      case 'club':
        return withLazyFallback(
          <LazyAdminClubPage currentRoute={routeState.fullHash} />,
        );
      case 'layout':
        return withLazyFallback(<LazyAdminLayoutPage currentRoute={routeState.fullHash} />);
      case 'portals':
        return withLazyFallback(<LazyAdminPortalsPage currentRoute={routeState.fullHash} />);
      case 'backup':
        return withLazyFallback(<LazyAdminBackupPage currentRoute={routeState.fullHash} />);
      case 'content': {
        const lowerPath = routeState.path.toLowerCase();
        if (lowerPath === '/admin/content/smart-import') {
          return withLazyFallback(
            <LazyAdminSmartImportPage currentRoute={routeState.fullHash} />,
          );
        }
        if (lowerPath === '/admin/content/new') {
          return withLazyFallback(
            <LazyAdminContentFormPage currentRoute={routeState.fullHash} />,
          );
        }
        const editMatch = lowerPath.match(/^\/admin\/content\/edit\/(\d+)$/);
        if (editMatch) {
          const contentId = Number.parseInt(editMatch[1], 10);
          return withLazyFallback(
            <LazyAdminContentFormPage
              currentRoute={routeState.fullHash}
              contentId={contentId}
            />,
          );
        }
        return withLazyFallback(
          <LazyAdminContentListPage currentRoute={routeState.fullHash} />,
        );
      }
      case 'moderation-desk':
        return withLazyFallback(
          <LazyAdminModerationDeskPage currentRoute={routeState.fullHash} />,
        );
      case 'polls':
        return withLazyFallback(
          <LazyAdminPollsPage currentRoute={routeState.fullHash} />,
        );
      case 'collections':
        return withLazyFallback(
          <LazyAdminCollectionsPage currentRoute={routeState.fullHash} />,
        );
      case 'link-health':
        return withLazyFallback(
          <LazyAdminLinkHealthPage currentRoute={routeState.fullHash} />,
        );
      case 'storage-test':
        return withLazyFallback(
          <LazyAdminStorageTestPage currentRoute={routeState.fullHash} />,
        );
      default:
        return withLazyFallback(
          <LazyAdminModulePlaceholderPage
            currentRoute={routeState.fullHash}
            sectionTitleKey={matchedAdminSpec.labelKey}
            permissionKey={
              typeof matchedAdminSpec.requirement === 'string' &&
              matchedAdminSpec.requirement !== 'shell' &&
              matchedAdminSpec.requirement !== 'superadmin'
                ? matchedAdminSpec.requirement
                : 'dashboard.view'
            }
          />,
        );
    }
  }

  const matched = routes.find((route) => splitHashParts(route.path).path === routeState.path);

  if (matched) {
    return <>{matched.render(routeState.fullHash)}</>;
  }

  return <NotFoundPage currentRoute={routeState.fullHash} />;
}
