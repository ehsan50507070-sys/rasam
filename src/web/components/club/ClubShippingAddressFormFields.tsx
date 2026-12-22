import type { ShippingAddressInput } from '../../../core/services/clubBackendAdapter';
import { t } from '../../resources/i18n';

export interface ClubShippingAddressFormFieldsProps {
  value: ShippingAddressInput;
  onChange: (next: ShippingAddressInput) => void;
  disabled?: boolean;
  idPrefix?: string;
}

export function createEmptyShippingDraft(
  defaults?: Partial<ShippingAddressInput>,
): ShippingAddressInput {
  return {
    recipientName: defaults?.recipientName ?? '',
    mobilePhone: defaults?.mobilePhone ?? '',
    provinceCity: defaults?.provinceCity ?? '',
    fullAddress: defaults?.fullAddress ?? '',
    postalCode: defaults?.postalCode ?? '',
    userNote: defaults?.userNote ?? '',
  };
}

export function ClubShippingAddressFormFields({
  value,
  onChange,
  disabled = false,
  idPrefix = 'club-shipping',
}: ClubShippingAddressFormFieldsProps) {
  const inputClass =
    'w-full px-3 py-2 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] placeholder:text-[var(--color-muted)] border border-[var(--color-border-strong)] text-xs sm:text-sm disabled:opacity-60';

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <label
            htmlFor={`${idPrefix}-recipient`}
            className="block text-xs font-semibold text-[var(--color-text)]"
          >
            {t('club.shipping.recipientNameLabel')} *
          </label>
          <input
            id={`${idPrefix}-recipient`}
            type="text"
            required
            maxLength={100}
            disabled={disabled}
            value={value.recipientName}
            onChange={(e) =>
              onChange({ ...value, recipientName: e.target.value })
            }
            placeholder={t('club.shipping.recipientNamePlaceholder')}
            className={inputClass}
          />
        </div>

        <div className="space-y-1">
          <label
            htmlFor={`${idPrefix}-mobile`}
            className="block text-xs font-semibold text-[var(--color-text)]"
          >
            {t('club.shipping.mobileLabel')} *
          </label>
          <input
            id={`${idPrefix}-mobile`}
            type="tel"
            dir="ltr"
            required
            maxLength={20}
            disabled={disabled}
            value={value.mobilePhone}
            onChange={(e) =>
              onChange({ ...value, mobilePhone: e.target.value })
            }
            placeholder="09123456789"
            className={`${inputClass} text-left font-mono`}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <label
            htmlFor={`${idPrefix}-city`}
            className="block text-xs font-semibold text-[var(--color-text)]"
          >
            {t('club.shipping.provinceCityLabel')}
          </label>
          <input
            id={`${idPrefix}-city`}
            type="text"
            maxLength={100}
            disabled={disabled}
            value={value.provinceCity ?? ''}
            onChange={(e) =>
              onChange({ ...value, provinceCity: e.target.value })
            }
            placeholder={t('club.shipping.provinceCityPlaceholder')}
            className={inputClass}
          />
        </div>

        <div className="space-y-1">
          <label
            htmlFor={`${idPrefix}-postal`}
            className="block text-xs font-semibold text-[var(--color-text)]"
          >
            {t('club.shipping.postalCodeLabel')} *
          </label>
          <input
            id={`${idPrefix}-postal`}
            type="text"
            dir="ltr"
            inputMode="numeric"
            required
            maxLength={14}
            disabled={disabled}
            value={value.postalCode}
            onChange={(e) =>
              onChange({ ...value, postalCode: e.target.value })
            }
            placeholder="1234567890"
            className={`${inputClass} text-left font-mono`}
          />
        </div>
      </div>

      <div className="space-y-1">
        <label
          htmlFor={`${idPrefix}-address`}
          className="block text-xs font-semibold text-[var(--color-text)]"
        >
          {t('club.shipping.fullAddressLabel')} *
        </label>
        <textarea
          id={`${idPrefix}-address`}
          rows={3}
          required
          maxLength={500}
          disabled={disabled}
          value={value.fullAddress}
          onChange={(e) =>
            onChange({ ...value, fullAddress: e.target.value })
          }
          placeholder={t('club.shipping.fullAddressPlaceholder')}
          className={inputClass}
        />
      </div>

      <div className="space-y-1">
        <label
          htmlFor={`${idPrefix}-note`}
          className="block text-xs font-medium text-[var(--color-text)]"
        >
          {t('club.shipping.userNoteLabel')}
        </label>
        <input
          id={`${idPrefix}-note`}
          type="text"
          maxLength={400}
          disabled={disabled}
          value={value.userNote ?? ''}
          onChange={(e) =>
            onChange({ ...value, userNote: e.target.value })
          }
          placeholder={t('club.shipping.userNotePlaceholder')}
          className={inputClass}
        />
      </div>
    </div>
  );
}
