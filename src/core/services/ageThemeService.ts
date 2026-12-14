import {
  normalizeToCanonicalAgeKey,
  type CanonicalAgeGroupKey,
} from '../domain/taxonomy';

/**
 * Stage 48 Age Visual Theme Identifier.
 * Strictly 4 states: neutral 'default' + 3 canonical age environments ('child' | 'teen' | 'youth').
 */
export type AgeVisualTheme = 'default' | 'child' | 'teen' | 'youth';

export const AGE_VISUAL_THEMES: readonly AgeVisualTheme[] = [
  'default',
  'child',
  'teen',
  'youth',
] as const;

export type AgeThemeRouteScope = 'public' | 'admin' | 'health' | 'auth' | 'setup';

export const AUTO_AGE_THEME_STORAGE_KEY = 'rassam_auto_age_theme_v1';

export interface ResolveAgeVisualThemeInput {
  /** Route classification; any non-public scope strictly forces 'default' */
  routeScope: AgeThemeRouteScope;
  /** Educator/user preference from localStorage (defaults to true) */
  autoAgeThemeEnabled?: boolean;
  /** Active age checkbox filter keys (supports legacy 'adult' -> 'youth' normalization) */
  selectedFilterAgeKeys?: readonly (string | null | undefined)[];
  /** Optional single-content detail page age keys used only when no checkbox filter is active */
  detailContentAgeKeys?: readonly (string | null | undefined)[];
}

export interface AgeThemeTokenSet {
  readonly bgPage: string;
  readonly bgSurface: string;
  readonly bgElevated: string;
  readonly bgAccentSoft: string;
  readonly textPrimary: string;
  readonly textSecondary: string;
  readonly borderSubtle: string;
  readonly accent: string;
  readonly accentHover: string;
  readonly accentContrast: string;
  readonly radiusCard: string;
  readonly radiusButton: string;
  readonly radiusPill: string;
  readonly fontScale: string;
  readonly lineHeight: string;
  readonly touchMin: string;
  readonly shadowCard: string;
  readonly cardGap: string;
}

export const REQUIRED_AGE_THEME_TOKEN_KEYS: readonly (keyof AgeThemeTokenSet)[] = [
  'bgPage',
  'bgSurface',
  'bgElevated',
  'bgAccentSoft',
  'textPrimary',
  'textSecondary',
  'borderSubtle',
  'accent',
  'accentHover',
  'accentContrast',
  'radiusCard',
  'radiusButton',
  'radiusPill',
  'fontScale',
  'lineHeight',
  'touchMin',
  'shadowCard',
  'cardGap',
] as const;

/**
 * Canonical Stage 48 visual token definitions mirrored 1-to-1 in `src/web/styles/ageThemes.css`.
 * Every foreground/background pair is engineered to exceed WCAG 2.1 AA (>= 4.5:1).
 */
export const AGE_THEME_TOKENS: Readonly<Record<AgeVisualTheme, AgeThemeTokenSet>> = {
  default: {
    bgPage: '#ECECE6',
    bgSurface: '#F7F7F3',
    bgElevated: '#E2E2DA',
    bgAccentSoft: '#EFE9DC',
    textPrimary: '#21251F',
    textSecondary: '#5B6158',
    borderSubtle: '#DCDCD3',
    accent: '#947438',
    accentHover: '#7E612C',
    accentContrast: '#FFFFFF',
    radiusCard: '12px',
    radiusButton: '10px',
    radiusPill: '9999px',
    fontScale: '1',
    lineHeight: '1.68',
    touchMin: '40px',
    shadowCard: '0 2px 8px rgba(33, 37, 31, 0.06)',
    cardGap: '1.25rem',
  },
  child: {
    bgPage: '#FFF9EE',
    bgSurface: '#FFFFFF',
    bgElevated: '#F2F9FF',
    bgAccentSoft: '#E3F3FE',
    textPrimary: '#1F2937',
    textSecondary: '#4B5563',
    borderSubtle: '#E7D8BE',
    accent: '#0369A1',
    accentHover: '#075985',
    accentContrast: '#FFFFFF',
    radiusCard: '22px',
    radiusButton: '18px',
    radiusPill: '9999px',
    fontScale: '1.06',
    lineHeight: '1.8',
    touchMin: '48px',
    shadowCard: '0 6px 18px rgba(14, 116, 144, 0.08)',
    cardGap: '1.5rem',
  },
  teen: {
    bgPage: '#F1F5FB',
    bgSurface: '#FFFFFF',
    bgElevated: '#E8EFFB',
    bgAccentSoft: '#E0E7FF',
    textPrimary: '#0F172A',
    textSecondary: '#475569',
    borderSubtle: '#CBD5E1',
    accent: '#4338CA',
    accentHover: '#3730A3',
    accentContrast: '#FFFFFF',
    radiusCard: '16px',
    radiusButton: '12px',
    radiusPill: '9999px',
    fontScale: '1',
    lineHeight: '1.68',
    touchMin: '44px',
    shadowCard: '0 6px 16px rgba(67, 56, 202, 0.09)',
    cardGap: '1.25rem',
  },
  youth: {
    bgPage: '#FAF8F3',
    bgSurface: '#FFFFFF',
    bgElevated: '#F3EFE4',
    bgAccentSoft: '#EAE4D3',
    textPrimary: '#1B2432',
    textSecondary: '#4A5568',
    borderSubtle: '#DDD5C5',
    accent: '#1E3A5F',
    accentHover: '#162C4A',
    accentContrast: '#FFFFFF',
    radiusCard: '10px',
    radiusButton: '8px',
    radiusPill: '9999px',
    fontScale: '1',
    lineHeight: '1.75',
    touchMin: '40px',
    shadowCard: '0 1px 4px rgba(27, 36, 50, 0.06)',
    cardGap: '1.125rem',
  },
} as const;

/**
 * Classifies any HashRouter path into its security/theming route scope.
 * Admin, Health, Account/Auth, and Initial Setup routes are strictly isolated from age theming.
 */
export function resolveAgeThemeRouteScope(rawHashPath: string): AgeThemeRouteScope {
  const trimmed = String(rawHashPath ?? '').trim();
  const withoutHash = trimmed.startsWith('#') ? trimmed.slice(1) : trimmed;
  const queryIdx = withoutHash.indexOf('?');
  const pathOnly = queryIdx === -1 ? withoutHash : withoutHash.slice(0, queryIdx);
  const withSlash = pathOnly.startsWith('/') ? pathOnly : `/${pathOnly}`;
  const clean =
    withSlash.length > 1 && withSlash.endsWith('/') ? withSlash.slice(0, -1) : withSlash;
  const normalized = (clean || '/').toLowerCase();

  if (normalized === '/admin' || normalized.startsWith('/admin/')) {
    return 'admin';
  }
  if (normalized === '/health' || normalized.startsWith('/health/')) {
    return 'health';
  }
  if (normalized === '/setup' || normalized.startsWith('/setup/')) {
    return 'setup';
  }
  if (
    normalized === '/account/login' ||
    normalized === '/account/register' ||
    normalized === '/account/forgot-password' ||
    normalized === '/account/reset-password' ||
    normalized === '/account/confirm-email' ||
    normalized === '/account/change-password'
  ) {
    return 'auth';
  }

  return 'public';
}

/**
 * Normalizes any list of age group keys (mapping legacy 'adult' -> 'youth')
 * and deduplicates while preserving canonical order.
 */
export function normalizeAgeFilterKeys(
  rawKeys?: readonly (string | null | undefined)[] | null,
): CanonicalAgeGroupKey[] {
  if (!rawKeys || rawKeys.length === 0) {
    return [];
  }
  const seen = new Set<CanonicalAgeGroupKey>();
  const out: CanonicalAgeGroupKey[] = [];
  for (const raw of rawKeys) {
    const canonical = normalizeToCanonicalAgeKey(raw);
    if (canonical && !seen.has(canonical)) {
      seen.add(canonical);
      out.push(canonical);
    }
  }
  return out;
}

/**
 * Pure & deterministic Stage 48 Age Visual Theme resolver.
 * Priority matrix:
 * 1. Non-public routeScope (admin / health / auth / setup) -> ALWAYS 'default'
 * 2. autoAgeThemeEnabled === false -> ALWAYS 'default'
 * 3. Active age checkbox filters (adult -> youth, deduped):
 *    - exactly 1 key -> that exact theme ('child' | 'teen' | 'youth')
 *    - 2+ keys -> 'default' (avoid misleading mixed-age visual styling)
 * 4. Direct content detail page (when no checkbox filters are active):
 *    - if normalized content age keys contain exactly 1 exclusive canonical age -> that theme
 *    - otherwise -> 'default'
 * 5. Public default -> 'default'
 */
export function resolveAgeVisualTheme(
  input: ResolveAgeVisualThemeInput,
): AgeVisualTheme {
  // Priority 1: Strict isolation for admin, health, setup, and auth routes
  if (input.routeScope !== 'public') {
    return 'default';
  }

  // Priority 2: Respect user/educator "Uniform View" preference
  if (input.autoAgeThemeEnabled === false) {
    return 'default';
  }

  // Priority 3: Age checkbox filters (Single Source of Truth)
  const normalizedFilters = normalizeAgeFilterKeys(input.selectedFilterAgeKeys);
  if (normalizedFilters.length === 1) {
    return normalizedFilters[0];
  }
  if (normalizedFilters.length > 1) {
    return 'default';
  }

  // Priority 4: Direct detail page fallback when no filter checkboxes are checked
  const normalizedDetailKeys = normalizeAgeFilterKeys(input.detailContentAgeKeys);
  if (normalizedDetailKeys.length === 1) {
    return normalizedDetailKeys[0];
  }

  // Priority 5: Default institutional Rassam environment
  return 'default';
}

function parseHexColor(hex: string): [number, number, number] {
  const clean = hex.trim().replace(/^#/, '');
  let normalized = clean;
  if (clean.length === 3) {
    normalized = `${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`;
  }
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) {
    throw new Error(`Invalid hex color: ${hex}`);
  }
  const r = parseInt(normalized.slice(0, 2), 16);
  const g = parseInt(normalized.slice(2, 4), 16);
  const b = parseInt(normalized.slice(4, 6), 16);
  return [r, g, b];
}

function channelRelativeLuminance(channel8Bit: number): number {
  const srgb = channel8Bit / 255;
  return srgb <= 0.03928 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
}

/**
 * Computes WCAG 2.1 relative luminance for a 3- or 6-digit hex color.
 */
export function calculateRelativeLuminance(hex: string): number {
  const [r, g, b] = parseHexColor(hex);
  return (
    0.2126 * channelRelativeLuminance(r) +
    0.7152 * channelRelativeLuminance(g) +
    0.0722 * channelRelativeLuminance(b)
  );
}

/**
 * Computes the WCAG 2.1 contrast ratio (1.0 to 21.0) between two hex colors.
 * Standard AA normal text requires >= 4.5:1.
 */
export function calculateContrastRatio(hex1: string, hex2: string): number {
  const l1 = calculateRelativeLuminance(hex1);
  const l2 = calculateRelativeLuminance(hex2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

/**
 * Safe localStorage reader for `autoAgeThemeEnabled` (defaults to `true`, resilient in Private Mode).
 */
export function readAutoAgeThemePreference(): boolean {
  if (typeof window === 'undefined') {
    return true;
  }
  try {
    const raw = window.localStorage.getItem(AUTO_AGE_THEME_STORAGE_KEY);
    if (raw === 'false' || raw === '0') {
      return false;
    }
    return true;
  } catch {
    return true;
  }
}

/**
 * Safe localStorage writer for `autoAgeThemeEnabled` (resilient in Private Mode).
 */
export function writeAutoAgeThemePreference(enabled: boolean): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(AUTO_AGE_THEME_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage quota or private-mode security errors
  }
}
