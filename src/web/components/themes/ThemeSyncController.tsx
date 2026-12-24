import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { CanonicalAgeGroupKey } from '../../../core/domain/taxonomy';
import type { VisualElementRecord } from '../../../core/domain/visualElements';
import {
  normalizeAgeFilterKeys,
  resolveAgeThemeRouteScope,
  resolveAgeVisualTheme,
  type AgeThemeRouteScope,
  type AgeVisualTheme,
} from '../../../core/services/ageThemeService';
import {
  isDarkColorTheme,
  readDisplayPreferences,
  resetDisplayPreferences as resetStoredDisplayPreferences,
  stepFontScale as computeSteppedFontScale,
  writeDisplayPreferences,
  type ColorThemeId,
  type DisplayPreferences,
  type FontFamilyId,
  type FontScaleId,
} from '../../../core/services/displayPreferencesService';
import { appContainer } from '../../services/appContainer';
import { ThemeManager } from '../../theme/ThemeManager';

export interface ThemeSyncContextValue {
  /** User color theme (`light_warm` | `dark_navy` | `dark_emerald`) */
  colorTheme: ColorThemeId;
  setColorTheme: (theme: ColorThemeId) => void;
  isDarkTheme: boolean;
  /** User font family (`vazirmatn` | `editorial` | `system`) */
  fontFamily: FontFamilyId;
  setFontFamily: (family: FontFamilyId) => void;
  /** User text scale (`sm` | `md` | `lg` | `xl`) */
  fontScale: FontScaleId;
  setFontScale: (scale: FontScaleId) => void;
  stepFontScale: (delta: -1 | 1) => void;
  /** Reset all display preferences (theme, font, scale, auto-age-theme) */
  resetDisplayPreferences: () => void;
  /** Currently active age visual theme applied to `<html data-age-theme="...">` */
  activeAgeTheme: AgeVisualTheme;
  /** Current route scope classification (`public` | `admin` | `health` | `auth` | `setup`) */
  routeScope: AgeThemeRouteScope;
  /** Current raw hash route */
  currentHashRoute: string;
  /** User/educator opt-out preference (persisted safely in localStorage, defaults to true) */
  autoAgeThemeEnabled: boolean;
  setAutoAgeThemeEnabled: (enabled: boolean) => void;
  /** Active age checkbox filter keys (Single Source of Truth) */
  selectedFilterAgeKeys: CanonicalAgeGroupKey[];
  setSelectedFilterAgeKeys: (keys: readonly (string | null | undefined)[]) => void;
  /** Normalized age keys of the currently viewed single-content detail page */
  detailContentAgeKeys: CanonicalAgeGroupKey[];
  setDetailContentAgeKeys: (keys: readonly (string | null | undefined)[]) => void;
  /** Shared cached list of admin-managed visual elements from IndexedDB v35 */
  visualElements: readonly VisualElementRecord[];
  refreshVisualElements: () => Promise<void>;
  /** Reactive viewport width for mobile/desktop slot targeting (< 768px = mobile) */
  viewportWidth: number;
}

const ThemeSyncContext = createContext<ThemeSyncContextValue | null>(null);

function readWindowHashSafe(): string {
  if (typeof window === 'undefined') {
    return '#/';
  }
  return window.location.hash || '#/';
}

function readViewportWidthSafe(): number {
  if (typeof window === 'undefined') {
    return 1280;
  }
  return window.innerWidth || 1280;
}

function areKeyArraysEqual(
  a: readonly CanonicalAgeGroupKey[],
  b: readonly CanonicalAgeGroupKey[],
): boolean {
  if (a.length !== b.length) {
    return false;
  }
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) {
      return false;
    }
  }
  return true;
}

/**
 * Synchronously writes `data-age-theme` on the target root element (`document.documentElement`).
 */
export function syncAgeVisualThemeDom(
  theme: AgeVisualTheme,
  rootElement?: HTMLElement | null,
  options?: { devThemeOverride?: boolean },
): void {
  const target =
    rootElement ?? (typeof document !== 'undefined' ? document.documentElement : null);
  if (!target) {
    return;
  }
  if (target.getAttribute('data-age-theme') !== theme) {
    target.setAttribute('data-age-theme', theme);
  }
  if (options?.devThemeOverride) {
    target.setAttribute('data-dev-theme-override', 'true');
  } else if (target.hasAttribute('data-dev-theme-override')) {
    target.removeAttribute('data-dev-theme-override');
  }
}

/**
 * Synchronously applies Stage 48 + Stage 1 visual identity attributes onto `<html>` (anti-FOUC):
 * `data-theme` (`light` | `dark`), `data-culture` (`ir`), `data-route-scope`,
 * `data-color-theme`, `data-font-family`, `data-font-scale`, and `data-age-theme`.
 */
export function syncDisplayAndAgeDom(
  params: {
    colorTheme: ColorThemeId;
    fontFamily: FontFamilyId;
    fontScale: FontScaleId;
    ageTheme: AgeVisualTheme;
    routeScope?: AgeThemeRouteScope;
    culture?: string;
    devThemeOverride?: boolean;
  },
  rootElement?: HTMLElement | null,
): void {
  const target =
    rootElement ?? (typeof document !== 'undefined' ? document.documentElement : null);
  if (!target) {
    return;
  }
  const semanticTheme: 'light' | 'dark' = isDarkColorTheme(params.colorTheme) ? 'dark' : 'light';
  const culture = params.culture ?? 'ir';
  const routeScope = params.routeScope ?? 'public';

  if (target.getAttribute('data-theme') !== semanticTheme) {
    target.setAttribute('data-theme', semanticTheme);
  }
  if (target.getAttribute('data-culture') !== culture) {
    target.setAttribute('data-culture', culture);
  }
  if (target.getAttribute('data-route-scope') !== routeScope) {
    target.setAttribute('data-route-scope', routeScope);
  }
  if (target.getAttribute('data-color-theme') !== params.colorTheme) {
    target.setAttribute('data-color-theme', params.colorTheme);
  }
  if (target.getAttribute('data-font-family') !== params.fontFamily) {
    target.setAttribute('data-font-family', params.fontFamily);
  }
  if (target.getAttribute('data-font-scale') !== params.fontScale) {
    target.setAttribute('data-font-scale', params.fontScale);
  }
  syncAgeVisualThemeDom(params.ageTheme, target, {
    devThemeOverride: params.devThemeOverride,
  });
}

export function ThemeSyncController({ children }: { children: ReactNode }) {
  const [currentHashRaw, setCurrentHashRaw] = useState<string>(() => readWindowHashSafe());
  const [viewportWidth, setViewportWidth] = useState<number>(() => readViewportWidthSafe());
  const [prefs, setPrefs] = useState<DisplayPreferences>(() => readDisplayPreferences());
  const [selectedFilterAgeKeys, setSelectedFilterAgeKeysState] = useState<
    CanonicalAgeGroupKey[]
  >([]);
  const [detailContentAgeKeys, setDetailContentAgeKeysState] = useState<
    CanonicalAgeGroupKey[]
  >([]);
  const [visualElements, setVisualElements] = useState<VisualElementRecord[]>([]);

  const refreshVisualElements = useCallback(async () => {
    try {
      await appContainer.ensureInitializedAtStartup();
      const rows = await appContainer.visualElementsService.listAllPublicAsync();
      setVisualElements(rows);
    } catch {
      // Non-fatal: decorative layer degrades silently
    }
  }, []);

  useEffect(() => {
    void refreshVisualElements();
    if (typeof window === 'undefined') {
      return;
    }
    const handleLocationChange = () => {
      setCurrentHashRaw(readWindowHashSafe());
    };
    const handleResize = () => {
      setViewportWidth(readViewportWidthSafe());
    };
    const handleVisualsChanged = () => {
      void refreshVisualElements();
    };
    window.addEventListener('hashchange', handleLocationChange);
    window.addEventListener('popstate', handleLocationChange);
    window.addEventListener('resize', handleResize, { passive: true });
    window.addEventListener('meraj:visual-elements-changed', handleVisualsChanged);
    return () => {
      window.removeEventListener('hashchange', handleLocationChange);
      window.removeEventListener('popstate', handleLocationChange);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('meraj:visual-elements-changed', handleVisualsChanged);
    };
  }, [refreshVisualElements]);

  const routeScope = useMemo(
    () => resolveAgeThemeRouteScope(currentHashRaw),
    [currentHashRaw],
  );

  const activeAgeTheme = useMemo<AgeVisualTheme>(
    () =>
      resolveAgeVisualTheme({
        routeScope,
        autoAgeThemeEnabled: prefs.autoAgeThemeEnabled,
        selectedFilterAgeKeys,
        detailContentAgeKeys,
      }),
    [routeScope, prefs.autoAgeThemeEnabled, selectedFilterAgeKeys, detailContentAgeKeys],
  );

  const isDevThemeOverride = useMemo(() => {
    const clean = currentHashRaw.replace(/^#/, '').split('?')[0].toLowerCase();
    return clean === '/dev/components' && ThemeManager.readThemeFromHashQuery() !== null;
  }, [currentHashRaw]);

  // Synchronous pre-paint DOM sync (zero FOUC)
  useLayoutEffect(() => {
    syncDisplayAndAgeDom({
      colorTheme: prefs.colorTheme,
      fontFamily: prefs.fontFamily,
      fontScale: prefs.fontScale,
      ageTheme: activeAgeTheme,
      devThemeOverride: isDevThemeOverride,
      routeScope,
      culture: 'ir',
    });
  }, [
    prefs.colorTheme,
    prefs.fontFamily,
    prefs.fontScale,
    activeAgeTheme,
    isDevThemeOverride,
    routeScope,
  ]);

  const updatePrefs = useCallback((patch: Partial<DisplayPreferences>) => {
    setPrefs((prev) => {
      const next = writeDisplayPreferences({ ...prev, ...patch });
      return next;
    });
  }, []);

  const setColorTheme = useCallback(
    (colorTheme: ColorThemeId) => updatePrefs({ colorTheme }),
    [updatePrefs],
  );
  const setFontFamily = useCallback(
    (fontFamily: FontFamilyId) => updatePrefs({ fontFamily }),
    [updatePrefs],
  );
  const setFontScale = useCallback(
    (fontScale: FontScaleId) => updatePrefs({ fontScale }),
    [updatePrefs],
  );
  const stepFontScale = useCallback((delta: -1 | 1) => {
    setPrefs((prev) => {
      const nextScale = computeSteppedFontScale(prev.fontScale, delta);
      return writeDisplayPreferences({ ...prev, fontScale: nextScale });
    });
  }, []);
  const setAutoAgeThemeEnabled = useCallback(
    (autoAgeThemeEnabled: boolean) => updatePrefs({ autoAgeThemeEnabled }),
    [updatePrefs],
  );
  const resetDisplayPreferences = useCallback(() => {
    const defaults = resetStoredDisplayPreferences();
    setPrefs(defaults);
  }, []);

  const setSelectedFilterAgeKeys = useCallback(
    (keys: readonly (string | null | undefined)[]) => {
      const normalized = normalizeAgeFilterKeys(keys);
      setSelectedFilterAgeKeysState((prev) =>
        areKeyArraysEqual(prev, normalized) ? prev : normalized,
      );
    },
    [],
  );

  const setDetailContentAgeKeys = useCallback(
    (keys: readonly (string | null | undefined)[]) => {
      const normalized = normalizeAgeFilterKeys(keys);
      setDetailContentAgeKeysState((prev) =>
        areKeyArraysEqual(prev, normalized) ? prev : normalized,
      );
    },
    [],
  );

  const isDarkTheme = isDarkColorTheme(prefs.colorTheme);

  const contextValue = useMemo<ThemeSyncContextValue>(
    () => ({
      colorTheme: prefs.colorTheme,
      setColorTheme,
      isDarkTheme,
      fontFamily: prefs.fontFamily,
      setFontFamily,
      fontScale: prefs.fontScale,
      setFontScale,
      stepFontScale,
      resetDisplayPreferences,
      activeAgeTheme,
      routeScope,
      currentHashRoute: currentHashRaw,
      autoAgeThemeEnabled: prefs.autoAgeThemeEnabled,
      setAutoAgeThemeEnabled,
      selectedFilterAgeKeys,
      setSelectedFilterAgeKeys,
      detailContentAgeKeys,
      setDetailContentAgeKeys,
      visualElements,
      refreshVisualElements,
      viewportWidth,
    }),
    [
      prefs.colorTheme,
      setColorTheme,
      isDarkTheme,
      prefs.fontFamily,
      setFontFamily,
      prefs.fontScale,
      setFontScale,
      stepFontScale,
      resetDisplayPreferences,
      activeAgeTheme,
      routeScope,
      currentHashRaw,
      prefs.autoAgeThemeEnabled,
      setAutoAgeThemeEnabled,
      selectedFilterAgeKeys,
      setSelectedFilterAgeKeys,
      detailContentAgeKeys,
      setDetailContentAgeKeys,
      visualElements,
      refreshVisualElements,
      viewportWidth,
    ],
  );

  return (
    <ThemeSyncContext.Provider value={contextValue}>
      {children}
    </ThemeSyncContext.Provider>
  );
}

const FALLBACK_CONTEXT: ThemeSyncContextValue = {
  colorTheme: 'light_warm',
  setColorTheme: () => undefined,
  isDarkTheme: false,
  fontFamily: 'vazirmatn',
  setFontFamily: () => undefined,
  fontScale: 'md',
  setFontScale: () => undefined,
  stepFontScale: () => undefined,
  resetDisplayPreferences: () => undefined,
  activeAgeTheme: 'default',
  routeScope: 'public',
  currentHashRoute: '#/',
  autoAgeThemeEnabled: true,
  setAutoAgeThemeEnabled: () => undefined,
  selectedFilterAgeKeys: [],
  setSelectedFilterAgeKeys: () => undefined,
  detailContentAgeKeys: [],
  setDetailContentAgeKeys: () => undefined,
  visualElements: [],
  refreshVisualElements: async () => undefined,
  viewportWidth: 1280,
};

export function useThemeSync(): ThemeSyncContextValue {
  return useContext(ThemeSyncContext) ?? FALLBACK_CONTEXT;
}

export const useAgeVisualTheme = useThemeSync;
