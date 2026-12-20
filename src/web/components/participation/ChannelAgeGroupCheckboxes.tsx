import { Check } from 'lucide-react';
import {
  CHANNEL_AGE_GROUP_KEYS,
  type ChannelAgeGroupKey,
} from '../../../core/services/extensionSettingsService';
import type { ResourceKey } from '../../resources/fa';
import { t } from '../../resources/i18n';

export interface ChannelAgeGroupCheckboxesProps {
  idPrefix: string;
  label: string;
  value: readonly ChannelAgeGroupKey[];
  onChange: (next: ChannelAgeGroupKey[]) => void;
  disabled?: boolean;
  required?: boolean;
  errorText?: string | null;
}

const AGE_OPTION_LABEL_KEY: Record<ChannelAgeGroupKey, ResourceKey> = {
  child: 'participation.ageChoice.child',
  teen: 'participation.ageChoice.teen',
  youth: 'participation.ageChoice.youth',
};

/**
 * Reusable 3-option multi-select age-group checkbox picker
 * (Child 4–9, Teen 10–15, Youth & Adult 16+) with a quick "All Age Groups" button.
 */
export function ChannelAgeGroupCheckboxes({
  idPrefix,
  label,
  value,
  onChange,
  disabled = false,
  required = true,
  errorText = null,
}: ChannelAgeGroupCheckboxesProps) {
  const isAllSelected = CHANNEL_AGE_GROUP_KEYS.every((k) => value.includes(k));

  const toggleKey = (key: ChannelAgeGroupKey) => {
    if (disabled) {
      return;
    }
    const exists = value.includes(key);
    const next = exists
      ? value.filter((item) => item !== key)
      : CHANNEL_AGE_GROUP_KEYS.filter(
          (k) => value.includes(k) || k === key,
        );
    onChange(next);
  };

  const handleSelectAll = () => {
    if (disabled) {
      return;
    }
    onChange([...CHANNEL_AGE_GROUP_KEYS]);
  };

  return (
    <fieldset className="space-y-2 w-full" disabled={disabled}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <legend className="text-sm font-medium text-[var(--color-text)]">
          <span>{label}</span>
          {required && (
            <span
              className="text-[var(--color-error-text)] ms-1"
              aria-hidden="true"
            >
              *
            </span>
          )}
        </legend>

        <button
          type="button"
          onClick={handleSelectAll}
          disabled={disabled || isAllSelected}
          className="text-xs font-semibold px-2.5 py-1 rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface-alt)] text-[var(--color-primary)] hover:border-[var(--color-primary)] disabled:opacity-50 disabled:cursor-default transition-colors"
        >
          {t('participation.ageChoice.selectAll')}
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {CHANNEL_AGE_GROUP_KEYS.map((key) => {
          const checked = value.includes(key);
          const inputId = `${idPrefix}-${key}`;
          return (
            <label
              key={key}
              htmlFor={inputId}
              className={`inline-flex items-center gap-2 min-h-[38px] px-3 py-1.5 rounded-[var(--radius-control)] border text-xs sm:text-sm font-medium cursor-pointer select-none transition-colors ${
                checked
                  ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10 text-[var(--color-text)]'
                  : 'border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-muted)] hover:border-[var(--color-primary)]/60 hover:text-[var(--color-text)]'
              } ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
            >
              <input
                id={inputId}
                type="checkbox"
                checked={checked}
                onChange={() => toggleKey(key)}
                disabled={disabled}
                className="sr-only"
              />
              <span
                aria-hidden="true"
                className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors ${
                  checked
                    ? 'bg-[var(--color-primary-button)] border-[var(--color-primary-button)] text-[var(--color-on-primary)]'
                    : 'bg-[var(--color-surface)] border-[var(--color-border-strong)]'
                }`}
              >
                {checked && <Check className="w-3 h-3" strokeWidth={3} />}
              </span>
              <span>{t(AGE_OPTION_LABEL_KEY[key])}</span>
            </label>
          );
        })}
      </div>

      {errorText ? (
        <p role="alert" className="text-xs font-medium text-[var(--color-error-text)]">
          {errorText}
        </p>
      ) : (
        <p className="text-[11px] text-[var(--color-muted)]">
          {t('participation.ageChoice.hint')}
        </p>
      )}
    </fieldset>
  );
}
