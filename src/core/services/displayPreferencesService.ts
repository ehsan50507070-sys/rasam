export type ColorThemeId = 'light_warm' | 'dark_navy' | 'dark_emerald';

export type FontFamilyId = 'vazirmatn' | 'editorial' | 'system';

export type FontScaleId = 'sm' | 'md' | 'lg' | 'xl';

export const COLOR_THEME_IDS: readonly ColorThemeId[] = [
  'light_warm',
  'dark_navy',
  'dark_emerald',
] as const;

export const FONT_FAMILY_IDS: readonly FontFamilyId[] = [
  'vazirmatn',
  'editorial',
  'system',
] as const;

export const FONT_SCALE_IDS: readonly FontScaleId[] = [
  'sm',
  'md',
  'lg',
  'xl',
] as const;

export const FONT_SCALE_FACTORS: Readonly<Record<FontScaleId, number>> = {
  sm: 0.92,
  md: 1.0,
  lg: 1.1,
  xl: 1.2,
};

export const FONT_SCALE_PERCENTS: Readonly<Record<FontScaleId, number>> = {
  sm: 92,
  md: 100,
  lg: 110,
  xl: 120,
};

export interface ColorThemeTokenPalette {
  readonly id: ColorThemeId;
  readonly isDark: boolean;
  readonly bgPage: string;
  readonly bgSurface: string;
  readonly bgControl: string;
  readonly borderSubtle: string;
  readonly textPrimary: string;
  readonly textSecondary: string;
  readonly accent: string;
  readonly accentHover: string;
  readonly accentContrast: string;
}

/**
 * Canonical 3-theme palette tokens mirrored 1-to-1 in `src/web/styles/ageThemes.css`.
 * - `light_warm`: Warm Bone-Sage & Bronze-Gold (replaces plain white default)
 * - `dark_navy`: Exact preserved legacy dark navy-black palette (#0F1226 / #1A1F3D)
 * - `dark_emerald`: Deep Emerald-Pine & Champagne-Gold
 */
export const COLOR_THEME_PALETTES: Readonly<Record<ColorThemeId, ColorThemeTokenPalette>> = {
  light_warm: {
    id: 'light_warm',
    isDark: false,
    bgPage: '#ECECE6',
    bgSurface: '#F7F7F3',
    bgControl: '#E2E2DA',
    borderSubtle: '#DCDCD3',
    textPrimary: '#21251F',
    textSecondary: '#5B6158',
    accent: '#947438',
    accentHover: '#7E612C',
    accentContrast: '#FFFFFF',
  },
  dark_navy: {
    id: 'dark_navy',
    isDark: true,
    bgPage: '#0F1226',
    bgSurface: '#1A1F3D',
    bgControl: '#23294F',
    borderSubtle: '#2E355E',
    textPrimary: '#F2F4FF',
    textSecondary: '#9AA3C7',
    accent: '#6640F2',
    accentHover: '#5832E5',
    accentContrast: '#FFFFFF',
  },
  dark_emerald: {
    id: 'dark_emerald',
    isDark: true,
    bgPage: '#09120E',
    bgSurface: '#13241D',
    bgControl: '#1B3228',
    borderSubtle: '#223B30',
    textPrimary: '#EFF3EE',
    textSecondary: '#9CB0A5',
    accent: '#E2C07D',
    accentHover: '#ECCE93',
    accentContrast: '#0D1813',
  },
} as const;

export interface DisplayPreferences {
  colorTheme: ColorThemeId;
  fontFamily: FontFamilyId;
  fontScale: FontScaleId;
  autoAgeThemeEnabled: boolean;
}

export const DISPLAY_PREFERENCES_STORAGE_KEY = 'rassam_display_preferences_v1';
export const LEGACY_COLOR_THEME_STORAGE_KEYS: readonly string[] = [
  'rassam_color_theme',
  'theme',
  'meraj_color_theme',
] as const;

export const DEFAULT_DISPLAY_PREFERENCES: Readonly<DisplayPreferences> = Object.freeze({
  colorTheme: 'light_warm',
  fontFamily: 'vazirmatn',
  fontScale: 'md',
  autoAgeThemeEnabled: true,
});

export function isDarkColorTheme(theme: ColorThemeId): boolean {
  return COLOR_THEME_PALETTES[theme].isDark;
}

/**
 * Normalizes a color theme identifier with strict backward compatibility:
 * 'light' -> 'light_warm', 'dark' -> 'dark_navy'.
 */
export function normalizeColorThemeId(
  raw: unknown,
  fallback: ColorThemeId = DEFAULT_DISPLAY_PREFERENCES.colorTheme,
): ColorThemeId {
  if (typeof raw !== 'string') {
    return fallback;
  }
  const clean = raw.trim().toLowerCase();
  if (clean === 'light' || clean === 'light_warm' || clean === 'warm') {
    return 'light_warm';
  }
  if (clean === 'dark' || clean === 'dark_navy' || clean === 'navy' || clean === 'modern') {
    return 'dark_navy';
  }
  if (clean === 'dark_emerald' || clean === 'emerald') {
    return 'dark_emerald';
  }
  return fallback;
}

export function normalizeFontFamilyId(
  raw: unknown,
  fallback: FontFamilyId = DEFAULT_DISPLAY_PREFERENCES.fontFamily,
): FontFamilyId {
  if (typeof raw !== 'string') {
    return fallback;
  }
  const clean = raw.trim().toLowerCase();
  if (clean === 'vazirmatn' || clean === 'editorial' || clean === 'system') {
    return clean;
  }
  return fallback;
}

export function normalizeFontScaleId(
  raw: unknown,
  fallback: FontScaleId = DEFAULT_DISPLAY_PREFERENCES.fontScale,
): FontScaleId {
  if (typeof raw !== 'string') {
    return fallback;
  }
  const clean = raw.trim().toLowerCase();
  if (clean === 'sm' || clean === 'md' || clean === 'lg' || clean === 'xl') {
    return clean;
  }
  return fallback;
}

export function normalizeDisplayPreferences(raw: unknown): DisplayPreferences {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_DISPLAY_PREFERENCES };
  }
  const obj = raw as Record<string, unknown>;
  return {
    colorTheme: normalizeColorThemeId(obj.colorTheme, DEFAULT_DISPLAY_PREFERENCES.colorTheme),
    fontFamily: normalizeFontFamilyId(obj.fontFamily, DEFAULT_DISPLAY_PREFERENCES.fontFamily),
    fontScale: normalizeFontScaleId(obj.fontScale, DEFAULT_DISPLAY_PREFERENCES.fontScale),
    autoAgeThemeEnabled:
      typeof obj.autoAgeThemeEnabled === 'boolean'
        ? obj.autoAgeThemeEnabled
        : DEFAULT_DISPLAY_PREFERENCES.autoAgeThemeEnabled,
  };
}

export interface KeyValueStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function resolveStorage(override?: KeyValueStorageLike | null): KeyValueStorageLike | null {
  if (override !== undefined) {
    return override;
  }
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readDisplayPreferences(
  storageOverride?: KeyValueStorageLike | null,
): DisplayPreferences {
  const storage = resolveStorage(storageOverride);
  if (!storage) {
    return { ...DEFAULT_DISPLAY_PREFERENCES };
  }

  try {
    const rawJson = storage.getItem(DISPLAY_PREFERENCES_STORAGE_KEY);
    if (rawJson) {
      const parsed = JSON.parse(rawJson) as unknown;
      return normalizeDisplayPreferences(parsed);
    }

    // Backward-compatible migration for legacy stored 'light' / 'dark' keys
    let migratedTheme: ColorThemeId = DEFAULT_DISPLAY_PREFERENCES.colorTheme;
    for (const legacyKey of LEGACY_COLOR_THEME_STORAGE_KEYS) {
      const legacyVal = storage.getItem(legacyKey);
      if (legacyVal) {
        migratedTheme = normalizeColorThemeId(legacyVal, DEFAULT_DISPLAY_PREFERENCES.colorTheme);
        break;
      }
    }

    // Also migrate standalone Stage 48 auto-age-theme key if previously saved
    let autoAge = DEFAULT_DISPLAY_PREFERENCES.autoAgeThemeEnabled;
    const legacyAuto = storage.getItem('rassam_auto_age_theme_v1');
    if (legacyAuto === 'false' || legacyAuto === '0') {
      autoAge = false;
    }

    return {
      ...DEFAULT_DISPLAY_PREFERENCES,
      colorTheme: migratedTheme,
      autoAgeThemeEnabled: autoAge,
    };
  } catch {
    // Corrupted JSON or blocked storage (Private Mode) -> safe default
    return { ...DEFAULT_DISPLAY_PREFERENCES };
  }
}

export function writeDisplayPreferences(
  prefs: DisplayPreferences,
  storageOverride?: KeyValueStorageLike | null,
): DisplayPreferences {
  const normalized = normalizeDisplayPreferences(prefs);
  const storage = resolveStorage(storageOverride);
  if (storage) {
    try {
      storage.setItem(DISPLAY_PREFERENCES_STORAGE_KEY, JSON.stringify(normalized));
      storage.setItem(
        'rassam_auto_age_theme_v1',
        normalized.autoAgeThemeEnabled ? 'true' : 'false',
      );
    } catch {
      // Ignore quota / private-mode write restrictions
    }
  }
  return normalized;
}

export function updateDisplayPreferences(
  patch: Partial<DisplayPreferences>,
  storageOverride?: KeyValueStorageLike | null,
): DisplayPreferences {
  const current = readDisplayPreferences(storageOverride);
  return writeDisplayPreferences(
    {
      ...current,
      ...patch,
    },
    storageOverride,
  );
}

export function resetDisplayPreferences(
  storageOverride?: KeyValueStorageLike | null,
): DisplayPreferences {
  const defaults: DisplayPreferences = { ...DEFAULT_DISPLAY_PREFERENCES };
  const storage = resolveStorage(storageOverride);
  if (storage) {
    try {
      storage.setItem(DISPLAY_PREFERENCES_STORAGE_KEY, JSON.stringify(defaults));
      storage.setItem('rassam_auto_age_theme_v1', 'true');
    } catch {
      // Ignore private-mode errors
    }
  }
  return defaults;
}

export function stepFontScale(current: FontScaleId, delta: -1 | 1): FontScaleId {
  const idx = FONT_SCALE_IDS.indexOf(current);
  const safeIdx = idx === -1 ? 1 : idx;
  const nextIdx = Math.max(0, Math.min(FONT_SCALE_IDS.length - 1, safeIdx + delta));
  return FONT_SCALE_IDS[nextIdx];
}
