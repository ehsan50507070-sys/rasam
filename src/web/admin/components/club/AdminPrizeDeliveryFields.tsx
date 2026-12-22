import { FileCheck2, Trash2, Upload } from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import type { AppUser } from '../../../../core/domain/auth';
import {
  normalizeStoreDeliveryType,
  parseClubUniqueCodesList,
  type ClubStoreCodeMode,
  type ClubStoreDeliveryType,
  type PrizeDeliveryConfig,
} from '../../../../core/services/clubBackendAdapter';
import { Alert, Button } from '../../../components/ui';
import type { ResourceKey } from '../../../resources/fa';
import { toPersianDigits } from '../../../resources/formatters';
import { t } from '../../../resources/i18n';
import { appContainer } from '../../../services/appContainer';

export interface AdminPrizeDeliveryDraft {
  deliveryType: ClubStoreDeliveryType;
  codeMode: ClubStoreCodeMode;
  sharedCode: string;
  uniqueCodesText: string;
  digitalFileId: string;
  digitalFileName: string;
  digitalExternalUrl: string;
}

export function createEmptyAdminPrizeDeliveryDraft(): AdminPrizeDeliveryDraft {
  return {
    deliveryType: 'manual_delivery',
    codeMode: 'single_shared',
    sharedCode: '',
    uniqueCodesText: '',
    digitalFileId: '',
    digitalFileName: '',
    digitalExternalUrl: '',
  };
}

export function prizeDeliveryConfigToDraft(
  src?: Partial<PrizeDeliveryConfig>,
): AdminPrizeDeliveryDraft {
  const deliveryType = normalizeStoreDeliveryType(src?.deliveryType);
  return {
    deliveryType,
    codeMode: src?.codeMode === 'unique_pool' ? 'unique_pool' : 'single_shared',
    sharedCode: src?.sharedCode ?? '',
    uniqueCodesText: Array.isArray(src?.uniqueCodes)
      ? src.uniqueCodes.join('\n')
      : '',
    digitalFileId: src?.digitalFileId ?? '',
    digitalFileName: src?.digitalFileName ?? '',
    digitalExternalUrl: src?.digitalExternalUrl ?? '',
  };
}

export function draftToPrizeDeliveryPayload(
  draft: AdminPrizeDeliveryDraft,
): PrizeDeliveryConfig {
  if (draft.deliveryType === 'instant_code') {
    if (draft.codeMode === 'unique_pool') {
      return {
        deliveryType: 'instant_code',
        codeMode: 'unique_pool',
        uniqueCodes: parseClubUniqueCodesList(draft.uniqueCodesText),
      };
    }
    return {
      deliveryType: 'instant_code',
      codeMode: 'single_shared',
      sharedCode: draft.sharedCode.trim(),
    };
  }
  if (draft.deliveryType === 'instant_file') {
    return {
      deliveryType: 'instant_file',
      ...(draft.digitalFileId.trim()
        ? {
            digitalFileId: draft.digitalFileId.trim(),
            digitalFileName: draft.digitalFileName.trim() || 'digital-reward',
          }
        : {}),
      ...(draft.digitalExternalUrl.trim()
        ? { digitalExternalUrl: draft.digitalExternalUrl.trim() }
        : {}),
    };
  }
  return { deliveryType: 'manual_delivery' };
}

export interface AdminPrizeDeliveryFieldsProps {
  currentUser: AppUser | null;
  value: AdminPrizeDeliveryDraft;
  onChange: (next: AdminPrizeDeliveryDraft) => void;
  idPrefix: string;
  /** Optional minimum unique codes count (e.g., lottery winnerCount) for live warning */
  minUniqueCodes?: number;
  disabled?: boolean;
}

export function AdminPrizeDeliveryFields({
  currentUser,
  value,
  onChange,
  idPrefix,
  minUniqueCodes,
  disabled = false,
}: AdminPrizeDeliveryFieldsProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isUploadingFile, setIsUploadingFile] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const parsedUniqueCodes = parseClubUniqueCodesList(value.uniqueCodesText);
  const showMinCodesWarning =
    value.deliveryType === 'instant_code' &&
    value.codeMode === 'unique_pool' &&
    typeof minUniqueCodes === 'number' &&
    minUniqueCodes > 0 &&
    parsedUniqueCodes.length < minUniqueCodes;

  const handleDigitalFileUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setIsUploadingFile(true);
    try {
      const arrayBuf = await file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuf);
      const res = await appContainer.clubService.uploadStoreDigitalFileAsync(
        currentUser,
        {
          originalFileName: file.name,
          bytes,
        },
      );
      if (!res.ok || !res.data) {
        setUploadError(
          res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('admin.club.store.digitalFileError.invalid'),
        );
        return;
      }
      onChange({
        ...value,
        digitalFileId: res.data.fileId,
        digitalFileName: res.data.fileName,
      });
    } finally {
      setIsUploadingFile(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  return (
    <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)]/50 p-3.5 sm:p-4 space-y-3.5">
      <div className="space-y-1.5">
        <label
          htmlFor={`${idPrefix}-delivery-type`}
          className="block text-xs font-semibold text-[var(--color-text)]"
        >
          {t('admin.club.store.field.deliveryType')}
        </label>
        <select
          id={`${idPrefix}-delivery-type`}
          disabled={disabled}
          value={value.deliveryType}
          onChange={(e) => {
            setUploadError(null);
            onChange({
              ...value,
              deliveryType: e.target.value as ClubStoreDeliveryType,
            });
          }}
          className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-xs sm:text-sm"
        >
          <option value="manual_delivery">
            {t('admin.club.store.deliveryType.manual_delivery')}
          </option>
          <option value="instant_code">
            {t('admin.club.store.deliveryType.instant_code')}
          </option>
          <option value="instant_file">
            {t('admin.club.store.deliveryType.instant_file')}
          </option>
        </select>
      </div>

      {value.deliveryType === 'manual_delivery' && (
        <p className="text-[11px] text-[var(--color-muted)] leading-relaxed">
          {t('admin.club.delivery.manualWinnerAddressNote')}
        </p>
      )}

      {value.deliveryType === 'instant_code' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--color-text)]">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="radio"
                name={`${idPrefix}-code-mode`}
                disabled={disabled}
                checked={value.codeMode === 'single_shared'}
                onChange={() =>
                  onChange({ ...value, codeMode: 'single_shared' })
                }
              />
              <span>{t('admin.club.store.codeMode.single_shared')}</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="radio"
                name={`${idPrefix}-code-mode`}
                disabled={disabled}
                checked={value.codeMode === 'unique_pool'}
                onChange={() =>
                  onChange({ ...value, codeMode: 'unique_pool' })
                }
              />
              <span>{t('admin.club.store.codeMode.unique_pool')}</span>
            </label>
          </div>

          {value.codeMode === 'single_shared' ? (
            <div className="space-y-1.5">
              <label
                htmlFor={`${idPrefix}-shared-code`}
                className="block text-xs font-medium text-[var(--color-text)]"
              >
                {t('admin.club.store.field.sharedCode')}
              </label>
              <input
                id={`${idPrefix}-shared-code`}
                type="text"
                dir="ltr"
                maxLength={160}
                disabled={disabled}
                value={value.sharedCode}
                onChange={(e) =>
                  onChange({ ...value, sharedCode: e.target.value })
                }
                placeholder={t('admin.club.store.placeholder.sharedCode')}
                className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-xs sm:text-sm font-mono text-left"
              />
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor={`${idPrefix}-unique-codes`}
                  className="text-xs font-medium text-[var(--color-text)]"
                >
                  {t('admin.club.store.field.uniqueCodes')}
                </label>
                <span className="text-[11px] font-semibold text-[var(--color-primary)] tabular-nums-strict">
                  {t('admin.club.store.uniqueCodesCount', {
                    count: toPersianDigits(parsedUniqueCodes.length),
                  })}
                </span>
              </div>
              <textarea
                id={`${idPrefix}-unique-codes`}
                rows={4}
                dir="ltr"
                disabled={disabled}
                value={value.uniqueCodesText}
                onChange={(e) =>
                  onChange({ ...value, uniqueCodesText: e.target.value })
                }
                placeholder={t('admin.club.store.placeholder.uniqueCodes')}
                className="w-full px-3 py-2 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-xs font-mono text-left"
              />
              {showMinCodesWarning && (
                <Alert
                  variant="warning"
                  message={t('admin.club.lottery.uniqueCodesMinWarning', {
                    winners: toPersianDigits(minUniqueCodes ?? 0),
                    codes: toPersianDigits(parsedUniqueCodes.length),
                  })}
                />
              )}
            </div>
          )}
        </div>
      )}

      {value.deliveryType === 'instant_file' && (
        <div className="space-y-3">
          {uploadError && (
            <Alert
              variant="error"
              message={uploadError}
              onDismiss={() => setUploadError(null)}
            />
          )}

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[var(--color-text)]">
              {t('admin.club.store.field.digitalFile')}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.mp3,.mp4,.zip,.png,.jpg,.jpeg"
                onChange={(e) => void handleDigitalFileUpload(e)}
                className="sr-only"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled || isUploadingFile}
                startIcon={<Upload className="w-3.5 h-3.5" />}
                onClick={() => fileInputRef.current?.click()}
              >
                {t('admin.club.store.uploadDigitalFileButton')}
              </Button>
              {value.digitalFileId && (
                <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-[var(--radius-control)] border border-[var(--color-success-border)] bg-[var(--color-surface)] text-xs text-[var(--color-text)]">
                  <FileCheck2
                    className="w-3.5 h-3.5 text-[var(--color-success-text)] shrink-0"
                    aria-hidden="true"
                  />
                  <span dir="ltr" className="font-mono truncate max-w-[200px]">
                    {value.digitalFileName || value.digitalFileId}
                  </span>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      onChange({
                        ...value,
                        digitalFileId: '',
                        digitalFileName: '',
                      })
                    }
                    className="text-[var(--color-muted)] hover:text-[var(--color-error-text)]"
                    aria-label={t('common.delete')}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
            <p className="text-[11px] text-[var(--color-muted)]">
              {t('admin.club.store.digitalFileHint')}
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={`${idPrefix}-digital-url`}
              className="block text-xs font-medium text-[var(--color-text)]"
            >
              {t('admin.club.store.field.digitalExternalUrl')}
            </label>
            <input
              id={`${idPrefix}-digital-url`}
              type="url"
              dir="ltr"
              maxLength={500}
              disabled={disabled}
              value={value.digitalExternalUrl}
              onChange={(e) =>
                onChange({ ...value, digitalExternalUrl: e.target.value })
              }
              placeholder={t('admin.club.store.placeholder.digitalExternalUrl')}
              className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-xs sm:text-sm font-mono text-left"
            />
          </div>
        </div>
      )}
    </div>
  );
}
