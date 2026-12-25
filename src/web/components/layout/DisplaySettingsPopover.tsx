import { Check, Minus, Palette, Plus, RotateCcw, Type } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  COLOR_THEME_IDS,
  COLOR_THEME_PALETTES,
  FONT_FAMILY_IDS,
  FONT_SCALE_PERCENTS,
  type ColorThemeId,
  type FontFamilyId,
} from '../../../core/services/displayPreferencesService';
import { formatNumber } from '../../resources/formatters';
import type { ResourceKey } from '../../resources/fa';
import { t } from '../../resources/i18n';
import { useThemeSync } from '../themes/ThemeSyncController';

function getColorThemeLabelKey(id: ColorThemeId): ResourceKey {
  switch (id) {
    case 'light_warm':
      return 'display48.theme.lightWarm';
    case 'dark_navy':
      return 'display48.theme.darkNavy';
    case 'dark_emerald':
      return 'display48.theme.darkEmerald';
  }
}

function getFontFamilyLabelKey(id: FontFamilyId): ResourceKey {
  switch (id) {
    case 'vazirmatn':
      return 'display48.font.vazirmatn';
    case 'editorial':
      return 'display48.font.editorial';
    case 'system':
      return 'display48.font.system';
  }
}

const PUBLIC_OFFICIAL_THEME_IDS: readonly ColorThemeId[] = ['light_warm', 'dark_navy'];

const PUBLIC_THEME_PREVIEW_SWATCHES: Record<
  ColorThemeId,
  { bgPage: string; borderSubtle: string; accent: string; textPrimary: string }
> = {
  light_warm: {
    bgPage: '#FAF8F4',
    borderSubtle: '#E7E2D8',
    accent: '#0E7490',
    textPrimary: '#182B49',
  },
  dark_navy: {
    bgPage: '#0F172A',
    borderSubtle: '#2A3954',
    accent: '#22B8CF',
    textPrimary: '#F1F5F9',
  },
  dark_emerald: {
    bgPage: '#0F172A',
    borderSubtle: '#2A3954',
    accent: '#22B8CF',
    textPrimary: '#F1F5F9',
  },
};

/**
 * Accessible Top-Bar Display Settings Popover (Color Theme, Font Family, Text Scale).
 * Public routes expose strictly the 2 official Rassam themes ("Tile & Paper" & "Lapis Night").
 * Legacy saved `dark_emerald` safely highlights as "Lapis Night".
 */
export function DisplaySettingsPopover() {
  const {
    colorTheme,
    setColorTheme,
    fontFamily,
    setFontFamily,
    fontScale,
    stepFontScale,
    autoAgeThemeEnabled,
    setAutoAgeThemeEnabled,
    resetDisplayPreferences,
    routeScope,
  } = useThemeSync();

  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (containerRef.current && target && !containerRef.current.contains(target)) {
        setOpen(false);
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
  }, [open]);

  const isAdminScope = routeScope === 'admin';
  const visibleThemeIds = isAdminScope ? COLOR_THEME_IDS : PUBLIC_OFFICIAL_THEME_IDS;
  const effectiveSelectedTheme: ColorThemeId =
    !isAdminScope && colorTheme === 'dark_emerald' ? 'dark_navy' : colorTheme;

  const getSwatch = (id: ColorThemeId) =>
    isAdminScope ? COLOR_THEME_PALETTES[id] : PUBLIC_THEME_PREVIEW_SWATCHES[id];

  const scalePercent = FONT_SCALE_PERCENTS[fontScale];

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={t('display48.trigger.ariaLabel')}
        title={t('display48.trigger.label')}
        className="inline-flex items-center justify-center gap-1.5 w-9 h-9 p-0 sm:w-auto sm:h-auto sm:min-w-[40px] sm:min-h-[40px] sm:px-3 rounded-[var(--radius-control)] border border-[var(--border-subtle,var(--color-border))] bg-[var(--bg-surface,var(--color-surface))] text-[var(--text-primary,var(--color-text))] hover:bg-[var(--bg-surface-muted,var(--color-surface-alt))] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--brand-primary,var(--color-primary))]"
      >
        <Palette
          className="w-4 h-4 text-[var(--brand-primary,var(--color-primary))] shrink-0"
          aria-hidden="true"
        />
        <span className="hidden xl:inline text-xs font-medium">
          {t('display48.trigger.label')}
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={t('display48.popover.title')}
          className="rassam-popover-enter fixed top-[62px] inset-x-3 sm:inset-x-auto sm:absolute sm:top-full sm:mt-2 sm:end-0 z-50 sm:w-[352px] sm:max-w-[calc(100vw-1rem)] rounded-[14px] border border-[var(--border-subtle,var(--color-border))] bg-[var(--bg-surface,var(--color-surface))] text-[var(--text-primary,var(--color-text))] shadow-[var(--shadow-modal)] p-4 space-y-4"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border-subtle,var(--color-border))]">
            <span className="text-sm font-bold text-[var(--text-primary,var(--color-text))]">
              {t('display48.popover.title')}
            </span>
            <button
              type="button"
              onClick={resetDisplayPreferences}
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-secondary,var(--color-muted))] hover:text-[var(--brand-primary,var(--color-primary))] transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t('display48.resetButton')}</span>
            </button>
          </div>

          {/* 1. Official Color Themes (2 in public, 3 in admin) */}
          <div className="space-y-2">
            <span className="text-xs font-semibold text-[var(--text-secondary,var(--color-muted))] block">
              {t('display48.section.colorTheme')}
            </span>
            <div
              className={`grid gap-2 ${
                isAdminScope ? 'grid-cols-3' : 'grid-cols-2'
              }`}
            >
              {visibleThemeIds.map((id) => {
                const palette = getSwatch(id);
                const selected = effectiveSelectedTheme === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setColorTheme(id)}
                    className={`relative flex flex-col items-center gap-2 p-2.5 rounded-[12px] border text-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--brand-primary,var(--color-primary))] ${
                      selected
                        ? 'border-[var(--brand-primary,var(--color-primary))] bg-[var(--brand-primary-soft,var(--color-surface-alt))] font-semibold'
                        : 'border-[var(--border-subtle,var(--color-border))] bg-[var(--bg-surface,var(--color-surface))] hover:bg-[var(--bg-surface-muted,var(--color-surface-alt))]'
                    }`}
                  >
                    {selected && (
                      <span
                        aria-hidden="true"
                        className="absolute top-1.5 end-1.5 inline-flex items-center justify-center w-4 h-4 rounded-full bg-[var(--brand-primary,var(--color-primary))] text-[var(--brand-on-primary,#FFFFFF)] shadow-xs"
                      >
                        <Check className="w-2.5 h-2.5" strokeWidth={3} />
                      </span>
                    )}
                    <span
                      className="flex items-center justify-center w-11 h-7 rounded-[8px] border shrink-0"
                      style={{
                        backgroundColor: palette.bgPage,
                        borderColor: palette.borderSubtle,
                      }}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full"
                        style={{ backgroundColor: palette.accent }}
                      />
                    </span>
                    <span className="text-[11px] leading-tight text-[var(--text-primary,var(--color-text))]">
                      {t(getColorThemeLabelKey(id))}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Three Font Families */}
          <div className="space-y-2">
            <span className="text-xs font-semibold text-[var(--text-secondary,var(--color-muted))] flex items-center gap-1.5">
              <Type className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t('display48.section.fontFamily')}</span>
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {FONT_FAMILY_IDS.map((id) => {
                const selected = fontFamily === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setFontFamily(id)}
                    className={`min-h-[42px] min-w-0 px-1.5 py-1.5 text-[11px] leading-tight text-center rounded-[var(--radius-control)] border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[var(--brand-primary,var(--color-primary-button))] text-[var(--brand-on-primary,var(--color-on-primary))] border-transparent font-semibold'
                        : 'bg-[var(--bg-surface,var(--color-surface))] text-[var(--text-primary,var(--color-text))] border-[var(--border-subtle,var(--color-border))] hover:bg-[var(--bg-surface-muted,var(--color-surface-alt))]'
                    }`}
                  >
                    {t(getFontFamilyLabelKey(id))}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Four Text Size Steps (A- / % / A+) */}
          <div className="space-y-2">
            <span className="text-xs font-semibold text-[var(--text-secondary,var(--color-muted))] block">
              {t('display48.section.fontScale')}
            </span>
            <div className="flex items-center justify-between gap-2 p-1 rounded-[var(--radius-control)] border border-[var(--border-subtle,var(--color-border))] bg-[var(--bg-surface-muted,var(--color-surface-alt))]">
              <button
                type="button"
                onClick={() => stepFontScale(-1)}
                disabled={fontScale === 'sm'}
                aria-label={t('display48.scale.decreaseAria')}
                className="inline-flex items-center justify-center gap-1 min-w-[44px] min-h-[34px] px-2.5 rounded-[calc(var(--radius-control)-2px)] bg-[var(--bg-surface,var(--color-surface))] text-[var(--text-primary,var(--color-text))] text-xs font-bold border border-[var(--border-subtle,var(--color-border))] disabled:opacity-40 disabled:cursor-not-allowed hover:border-[var(--brand-primary,var(--color-primary))] transition-colors cursor-pointer"
              >
                <Minus className="w-3 h-3" aria-hidden="true" />
                <span>A</span>
              </button>
              <span className="text-xs font-semibold text-[var(--text-primary,var(--color-text))] tabular-nums-strict">
                {formatNumber(scalePercent)}%
              </span>
              <button
                type="button"
                onClick={() => stepFontScale(1)}
                disabled={fontScale === 'xl'}
                aria-label={t('display48.scale.increaseAria')}
                className="inline-flex items-center justify-center gap-1 min-w-[44px] min-h-[34px] px-2.5 rounded-[calc(var(--radius-control)-2px)] bg-[var(--bg-surface,var(--color-surface))] text-[var(--text-primary,var(--color-text))] text-xs font-bold border border-[var(--border-subtle,var(--color-border))] disabled:opacity-40 disabled:cursor-not-allowed hover:border-[var(--brand-primary,var(--color-primary))] transition-colors cursor-pointer"
              >
                <Plus className="w-3 h-3" aria-hidden="true" />
                <span>A</span>
              </button>
            </div>
          </div>

          {/* 4. Auto Age Visual Theme Toggle Switch */}
          <div className="pt-3 border-t border-[var(--border-subtle,var(--color-border))] flex items-start justify-between gap-3 text-xs">
            <span className="text-[var(--text-secondary,var(--color-muted))] leading-relaxed min-w-0">
              <strong className="text-[var(--text-primary,var(--color-text))] font-medium block">
                {t('theme48.toggle.label')}
              </strong>
              {t('theme48.toggle.hint')}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={autoAgeThemeEnabled}
              aria-label={t('theme48.toggle.label')}
              onClick={() => setAutoAgeThemeEnabled(!autoAgeThemeEnabled)}
              className={`relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full border-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary,var(--color-primary))] ${
                autoAgeThemeEnabled
                  ? 'bg-[var(--brand-primary,var(--color-primary))]'
                  : 'bg-[var(--switch-off-track,#D6CEBF)]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`rassam-switch-thumb inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm ${
                  autoAgeThemeEnabled
                    ? 'ltr:translate-x-[18px] rtl:-translate-x-[18px]'
                    : 'ltr:translate-x-[3px] rtl:-translate-x-[3px]'
                }`}
              />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
