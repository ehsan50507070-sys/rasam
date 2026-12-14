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

/**
 * Accessible Top-Bar Display Settings Popover (Color Theme, Font Family, Text Scale).
 * Strictly contains NO age-group/role switcher (honoring Stage 43 invariant).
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

  const activePalette = COLOR_THEME_PALETTES[colorTheme];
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
        className="inline-flex items-center justify-center gap-1.5 min-w-[38px] min-h-[38px] px-2 sm:px-2.5 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:bg-[var(--color-surface-alt)] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-primary)]"
      >
        <Palette className="w-4 h-4 text-[var(--color-primary)] shrink-0" aria-hidden="true" />
        <span className="hidden xl:inline text-xs font-medium">
          {t('display48.trigger.label')}
        </span>
        <span
          aria-hidden="true"
          className="w-2.5 h-2.5 rounded-full border border-[var(--color-border-strong)] shrink-0"
          style={{ backgroundColor: activePalette.accent }}
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={t('display48.popover.title')}
          className="absolute top-full mt-2 end-0 z-50 w-72 sm:w-80 rounded-[var(--radius-card)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text)] shadow-[var(--shadow-modal)] p-4 space-y-4"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--color-border)]">
            <span className="text-sm font-bold text-[var(--color-text)]">
              {t('display48.popover.title')}
            </span>
            <button
              type="button"
              onClick={resetDisplayPreferences}
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-muted)] hover:text-[var(--color-primary)] transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t('display48.resetButton')}</span>
            </button>
          </div>

          {/* 1. Three Color Themes */}
          <div className="space-y-2">
            <span className="text-xs font-semibold text-[var(--color-muted)] block">
              {t('display48.section.colorTheme')}
            </span>
            <div className="grid grid-cols-3 gap-2">
              {COLOR_THEME_IDS.map((id) => {
                const palette = COLOR_THEME_PALETTES[id];
                const selected = colorTheme === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setColorTheme(id)}
                    className={`flex flex-col items-center gap-1.5 p-2 rounded-[var(--radius-control)] border text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-primary)] ${
                      selected
                        ? 'border-[var(--color-primary)] bg-[var(--color-surface-alt)] font-semibold'
                        : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-alt)]'
                    }`}
                  >
                    <span className="relative flex items-center justify-center w-9 h-6 rounded-md border overflow-hidden shrink-0"
                      style={{
                        backgroundColor: palette.bgPage,
                        borderColor: palette.borderSubtle,
                      }}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full"
                        style={{ backgroundColor: palette.accent }}
                      />
                      {selected && (
                        <Check
                          className="w-3 h-3 absolute end-0.5 top-0.5"
                          style={{ color: palette.textPrimary }}
                          aria-hidden="true"
                        />
                      )}
                    </span>
                    <span className="text-[11px] leading-tight text-[var(--color-text)]">
                      {t(getColorThemeLabelKey(id))}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Three Font Families */}
          <div className="space-y-2">
            <span className="text-xs font-semibold text-[var(--color-muted)] flex items-center gap-1.5">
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
                    className={`min-h-[34px] px-2 py-1 text-xs rounded-[var(--radius-control)] border transition-colors whitespace-nowrap ${
                      selected
                        ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent font-semibold'
                        : 'bg-[var(--color-surface)] text-[var(--color-text)] border-[var(--color-border)] hover:bg-[var(--color-surface-alt)]'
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
            <span className="text-xs font-semibold text-[var(--color-muted)] block">
              {t('display48.section.fontScale')}
            </span>
            <div className="flex items-center justify-between gap-2 p-1 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)]">
              <button
                type="button"
                onClick={() => stepFontScale(-1)}
                disabled={fontScale === 'sm'}
                aria-label={t('display48.scale.decreaseAria')}
                className="inline-flex items-center justify-center gap-1 min-w-[44px] min-h-[34px] px-2.5 rounded-[calc(var(--radius-control)-2px)] bg-[var(--color-surface)] text-[var(--color-text)] text-xs font-bold border border-[var(--color-border)] disabled:opacity-40 disabled:cursor-not-allowed hover:border-[var(--color-primary)] transition-colors"
              >
                <Minus className="w-3 h-3" aria-hidden="true" />
                <span>A</span>
              </button>
              <span className="text-xs font-semibold text-[var(--color-text)] tabular-nums-strict">
                {formatNumber(scalePercent)}%
              </span>
              <button
                type="button"
                onClick={() => stepFontScale(1)}
                disabled={fontScale === 'xl'}
                aria-label={t('display48.scale.increaseAria')}
                className="inline-flex items-center justify-center gap-1 min-w-[44px] min-h-[34px] px-2.5 rounded-[calc(var(--radius-control)-2px)] bg-[var(--color-surface)] text-[var(--color-text)] text-xs font-bold border border-[var(--color-border)] disabled:opacity-40 disabled:cursor-not-allowed hover:border-[var(--color-primary)] transition-colors"
              >
                <Plus className="w-3 h-3" aria-hidden="true" />
                <span>A</span>
              </button>
            </div>
          </div>

          {/* 4. Auto Age Visual Theme Opt-out */}
          <label className="pt-2 border-t border-[var(--color-border)] flex items-start gap-2 cursor-pointer text-xs">
            <input
              type="checkbox"
              checked={autoAgeThemeEnabled}
              onChange={(e) => setAutoAgeThemeEnabled(e.target.checked)}
              className="mt-0.5 rounded border-[var(--color-border-strong)] accent-[var(--color-primary)]"
            />
            <span className="text-[var(--color-muted)] leading-relaxed">
              <strong className="text-[var(--color-text)] font-medium block">
                {t('theme48.toggle.label')}
              </strong>
              {t('theme48.toggle.hint')}
            </span>
          </label>
        </div>
      )}
    </div>
  );
}
