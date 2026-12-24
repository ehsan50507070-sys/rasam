import { Check, ChevronDown, SlidersHorizontal, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  normalizeAgeGroupIdsToCanonical,
  resolveCanonicalAgeGroup,
  type AgeGroup,
  type CanonicalAgeGroupKey,
} from '../../../core/domain/taxonomy';
import {
  loadTemporaryAgeFilter,
  saveTemporaryAgeFilter,
} from '../../content/catalogHashParams';
import { useAge } from '../../context/AgeContext';
import { formatAgeGroupDisplayName } from '../../resources/ageGroupFormatters';
import { formatNumber } from '../../resources/formatters';
import { t } from '../../resources/i18n';
import { useAgeVisualTheme } from '../themes/AgeThemeController';

export const AGE_FILTER_CHANGED_EVENT = 'rassam:age-filter-changed';

interface AgeSelectionState {
  ids: number[];
  cleared: boolean;
}

function readAgeSelection(): AgeSelectionState {
  const saved = loadTemporaryAgeFilter();
  if (saved) {
    return { ids: saved.filterAgeGroupIds, cleared: saved.ageFilterCleared };
  }
  return { ids: [], cleared: false };
}

function formatAgeRange(group: AgeGroup): string {
  return group.maxAge !== null
    ? t('catalog.filters.ageRangeBetween', {
        min: formatNumber(group.minAge),
        max: formatNumber(group.maxAge),
      })
    : t('catalog.filters.ageRangePlus', {
        min: formatNumber(group.minAge),
      });
}

function useSharedAgeFilter() {
  const { activeAgeGroups, effectiveAgeGroup } = useAge();
  const {
    autoAgeThemeEnabled,
    setAutoAgeThemeEnabled,
    setSelectedFilterAgeKeys,
  } = useAgeVisualTheme();

  const [selection, setSelection] = useState<AgeSelectionState>(() => readAgeSelection());

  useEffect(() => {
    const sync = () => setSelection(readAgeSelection());
    window.addEventListener(AGE_FILTER_CHANGED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(AGE_FILTER_CHANGED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const canonicalActiveAge = useMemo(
    () => resolveCanonicalAgeGroup(effectiveAgeGroup, activeAgeGroups),
    [effectiveAgeGroup, activeAgeGroups],
  );

  const effectiveIds = useMemo<number[]>(() => {
    if (selection.cleared) {
      return [];
    }
    if (selection.ids.length > 0) {
      return normalizeAgeGroupIdsToCanonical(selection.ids, activeAgeGroups);
    }
    return canonicalActiveAge ? [canonicalActiveAge.id] : [];
  }, [selection, activeAgeGroups, canonicalActiveAge]);

  const effectiveKeys = useMemo<CanonicalAgeGroupKey[]>(() => {
    const keyById = new Map(activeAgeGroups.map((g) => [g.id, g.key]));
    return effectiveIds
      .map((id) => keyById.get(id))
      .filter((k): k is CanonicalAgeGroupKey => k === 'child' || k === 'teen' || k === 'youth');
  }, [activeAgeGroups, effectiveIds]);

  const activeSingleGroup = useMemo<AgeGroup | null>(() => {
    if (effectiveIds.length === 1) {
      return activeAgeGroups.find((g) => g.id === effectiveIds[0]) ?? null;
    }
    return null;
  }, [activeAgeGroups, effectiveIds]);

  const selectAll = useCallback(() => {
    setSelection({ ids: [], cleared: true });
    saveTemporaryAgeFilter({ filterAgeGroupIds: [], ageFilterCleared: true });
    setSelectedFilterAgeKeys([]);
    window.dispatchEvent(new CustomEvent(AGE_FILTER_CHANGED_EVENT));
  }, [setSelectedFilterAgeKeys]);

  const selectGroup = useCallback(
    (group: AgeGroup) => {
      setSelection({ ids: [group.id], cleared: false });
      saveTemporaryAgeFilter({ filterAgeGroupIds: [group.id], ageFilterCleared: false });
      const key =
        group.key === 'child' || group.key === 'teen' || group.key === 'youth'
          ? [group.key]
          : [];
      setSelectedFilterAgeKeys(key);
      window.dispatchEvent(new CustomEvent(AGE_FILTER_CHANGED_EVENT));
    },
    [setSelectedFilterAgeKeys],
  );

  return {
    activeAgeGroups,
    effectiveIds,
    effectiveKeys,
    activeSingleGroup,
    autoAgeThemeEnabled,
    setAutoAgeThemeEnabled,
    selectAll,
    selectGroup,
  };
}

/**
 * Compact Stage 2 Age Filter Dropdown Pill for the secondary navbar.
 * Normal state (all ages): neutral muted pill.
 * Active state (specific age group selected): Iranian turquoise tinted pill.
 */
export function AgeFilterDropdown() {
  const {
    activeAgeGroups,
    effectiveIds,
    activeSingleGroup,
    autoAgeThemeEnabled,
    setAutoAgeThemeEnabled,
    selectAll,
    selectGroup,
  } = useSharedAgeFilter();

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

  if (activeAgeGroups.length === 0) {
    return null;
  }

  const isAllSelected = effectiveIds.length === 0;
  const triggerValueLabel = activeSingleGroup
    ? formatAgeGroupDisplayName(activeSingleGroup)
    : isAllSelected
      ? t('layout.ageDropdown.allShort')
      : formatNumber(effectiveIds.length);

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={t('layout.ageDropdown.ariaLabel')}
        className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 text-xs rounded-full border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary,var(--color-primary))] ${
          isAllSelected
            ? 'bg-[var(--bg-surface-muted,var(--color-surface-alt))] border-[var(--border-subtle,var(--color-border))] text-[var(--text-primary,var(--color-text))] hover:bg-[var(--bg-surface,var(--color-surface))]'
            : 'bg-[var(--brand-primary-soft,var(--color-surface-alt))] border-[var(--brand-primary,var(--color-primary))] text-[var(--brand-primary,var(--color-primary))] font-semibold'
        }`}
      >
        <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span className="font-normal opacity-90">{t('layout.ageDropdown.label')}</span>
        <span className="font-semibold">{triggerValueLabel}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label={t('layout.ageDropdown.ariaLabel')}
          className="rassam-popover-enter absolute top-full mt-2 end-0 z-50 w-72 rounded-[14px] border border-[var(--border-subtle,var(--color-border))] bg-[var(--bg-surface,var(--color-surface))] text-[var(--text-primary,var(--color-text))] shadow-[var(--shadow-modal)] p-2 space-y-1.5"
        >
          <div className="space-y-0.5">
            <button
              type="button"
              role="menuitemradio"
              aria-checked={isAllSelected}
              onClick={() => {
                selectAll();
                setOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] text-xs text-start transition-colors cursor-pointer ${
                isAllSelected
                  ? 'bg-[var(--brand-primary-soft,var(--color-surface-alt))] text-[var(--brand-primary,var(--color-primary))] font-semibold'
                  : 'text-[var(--text-primary,var(--color-text))] hover:bg-[var(--bg-surface-muted,var(--color-surface-alt))]'
              }`}
            >
              <span>{t('layout.ageDropdown.allOption')}</span>
              {isAllSelected && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
            </button>

            {activeAgeGroups.map((group) => {
              const selected = !isAllSelected && effectiveIds.includes(group.id);
              return (
                <button
                  key={group.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={selected}
                  onClick={() => {
                    selectGroup(group);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] text-xs text-start transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[var(--brand-primary-soft,var(--color-surface-alt))] text-[var(--brand-primary,var(--color-primary))] font-semibold'
                      : 'text-[var(--text-primary,var(--color-text))] hover:bg-[var(--bg-surface-muted,var(--color-surface-alt))]'
                  }`}
                >
                  <span className="flex flex-wrap items-baseline gap-1 min-w-0">
                    <span>{formatAgeGroupDisplayName(group)}</span>
                    <span className="text-[11px] font-normal text-[var(--text-muted,var(--color-muted))]">
                      ({formatAgeRange(group)})
                    </span>
                  </span>
                  {selected && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                </button>
              );
            })}
          </div>

          <div className="pt-2 mt-1 border-t border-[var(--border-subtle,var(--color-border))] px-2">
            <div className="flex items-center justify-between gap-3 py-1.5">
              <span className="text-xs font-medium text-[var(--text-secondary,var(--color-muted))]">
                {t('theme48.toggle.label')}
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={autoAgeThemeEnabled}
                aria-label={t('theme48.toggle.label')}
                onClick={() => setAutoAgeThemeEnabled(!autoAgeThemeEnabled)}
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary,var(--color-primary))] ${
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

          <div className="pt-1 border-t border-[var(--border-subtle,var(--color-border))] px-2 pb-1">
            <a
              href="#/content"
              onClick={() => setOpen(false)}
              className="flex items-center gap-1.5 px-1.5 py-1.5 text-[11px] font-semibold text-[var(--brand-primary,var(--color-primary))] hover:underline underline-offset-4 rounded-[8px]"
            >
              <SlidersHorizontal className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>{t('layout.ageDropdown.advancedLink')}</span>
            </a>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Clean mobile drawer section exposing the same compact age selector & auto-theme switch.
 */
export function MobileAgeFilterSection({ onSelect }: { onSelect?: () => void }) {
  const {
    activeAgeGroups,
    effectiveIds,
    autoAgeThemeEnabled,
    setAutoAgeThemeEnabled,
    selectAll,
    selectGroup,
  } = useSharedAgeFilter();

  if (activeAgeGroups.length === 0) {
    return null;
  }

  const isAllSelected = effectiveIds.length === 0;

  return (
    <div className="pt-3 border-t border-[var(--border-subtle,var(--color-border))] space-y-2.5">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary,var(--color-text))] px-1">
        <Sparkles className="w-3.5 h-3.5 text-[var(--brand-primary,var(--color-primary))] shrink-0" aria-hidden="true" />
        <span>{t('catalog.filters.ageGroup')}</span>
      </div>

      <div className="flex flex-col gap-1">
        <button
          type="button"
          aria-pressed={isAllSelected}
          onClick={() => {
            selectAll();
            onSelect?.();
          }}
          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[10px] text-xs text-start transition-colors ${
            isAllSelected
              ? 'bg-[var(--brand-primary-soft,var(--color-surface-alt))] text-[var(--brand-primary,var(--color-primary))] font-semibold'
              : 'text-[var(--text-primary,var(--color-text))] hover:bg-[var(--bg-surface-muted,var(--color-surface-alt))]'
          }`}
        >
          <span>{t('layout.ageDropdown.allOption')}</span>
          {isAllSelected && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
        </button>

        {activeAgeGroups.map((group) => {
          const selected = !isAllSelected && effectiveIds.includes(group.id);
          return (
            <button
              key={group.id}
              type="button"
              aria-pressed={selected}
              onClick={() => {
                selectGroup(group);
                onSelect?.();
              }}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[10px] text-xs text-start transition-colors ${
                selected
                  ? 'bg-[var(--brand-primary-soft,var(--color-surface-alt))] text-[var(--brand-primary,var(--color-primary))] font-semibold'
                  : 'text-[var(--text-primary,var(--color-text))] hover:bg-[var(--bg-surface-muted,var(--color-surface-alt))]'
              }`}
            >
              <span className="min-w-0">
                {formatAgeGroupDisplayName(group)}{' '}
                <span className="text-[11px] font-normal text-[var(--text-muted,var(--color-muted))]">
                  ({formatAgeRange(group)})
                </span>
              </span>
              {selected && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-2 px-1 py-1">
        <span className="text-xs text-[var(--text-secondary,var(--color-muted))]">
          {t('theme48.toggle.label')}
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={autoAgeThemeEnabled}
          aria-label={t('theme48.toggle.label')}
          onClick={() => setAutoAgeThemeEnabled(!autoAgeThemeEnabled)}
          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border-0 transition-colors cursor-pointer ${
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

      <a
        href="#/content"
        onClick={() => onSelect?.()}
        className="inline-flex items-center gap-1.5 px-1 text-[11px] font-semibold text-[var(--brand-primary,var(--color-primary))] hover:underline underline-offset-4"
      >
        <SlidersHorizontal className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>{t('layout.ageDropdown.advancedLink')}</span>
      </a>
    </div>
  );
}
