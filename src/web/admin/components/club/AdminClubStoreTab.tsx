import {
  Edit3,
  FileUp,
  Gift,
  ImagePlus,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import type { AppUser } from '../../../../core/domain/auth';
import {
  getEffectiveStoreItemStock,
  parseClubUniqueCodesList,
  type ClubStoreCodeMode,
  type ClubStoreDeliveryType,
  type ClubStoreItem,
} from '../../../../core/services/clubBackendAdapter';
import { processClubStoreImageFileAsync } from '../../../../core/services/clubStoreImageService';
import { CLUB_STATE_CHANGED_EVENT } from '../../../components/club/ClubRewardToast';
import { Alert, Button, Tag } from '../../../components/ui';
import type { ResourceKey } from '../../../resources/fa';
import { toPersianDigits } from '../../../resources/formatters';
import { t } from '../../../resources/i18n';
import { appContainer } from '../../../services/appContainer';

export interface AdminClubStoreTabProps {
  currentUser: AppUser | null;
  storeEnabled: boolean;
  items: ClubStoreItem[];
  onReload: () => Promise<void>;
}

interface StoreItemFormState {
  id?: string;
  title: string;
  description: string;
  coinPrice: string;
  unlimitedStock: boolean;
  stock: string;
  deliveryType: ClubStoreDeliveryType;
  codeMode: ClubStoreCodeMode;
  sharedCode: string;
  uniqueCodesText: string;
  digitalFileId?: string;
  digitalFileName?: string;
  digitalExternalUrl: string;
  deliveryHint: string;
  imageDataUrl?: string;
  isActive: boolean;
}

const EMPTY_FORM: StoreItemFormState = {
  title: '',
  description: '',
  coinPrice: '50',
  unlimitedStock: true,
  stock: '10',
  deliveryType: 'manual_delivery',
  codeMode: 'single_shared',
  sharedCode: '',
  uniqueCodesText: '',
  digitalFileId: undefined,
  digitalFileName: undefined,
  digitalExternalUrl: '',
  deliveryHint: '',
  imageDataUrl: undefined,
  isActive: true,
};

function getAdminDeliveryBadgeKey(deliveryType: ClubStoreDeliveryType): ResourceKey {
  if (deliveryType === 'instant_code') return 'club.store.deliveryBadge.instantCode';
  if (deliveryType === 'instant_file') return 'club.store.deliveryBadge.instantFile';
  return 'club.store.deliveryBadge.manualDelivery';
}

function getAdminDeliveryBadgeVariant(
  deliveryType: ClubStoreDeliveryType,
): 'success' | 'accent' | 'neutral' {
  if (deliveryType === 'instant_code') return 'success';
  if (deliveryType === 'instant_file') return 'accent';
  return 'neutral';
}

export function AdminClubStoreTab({
  currentUser,
  storeEnabled,
  items,
  onReload,
}: AdminClubStoreTabProps) {
  const [form, setForm] = useState<StoreItemFormState>(EMPTY_FORM);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isUploadingDigitalFile, setIsUploadingDigitalFile] = useState<boolean>(false);
  const [isTogglingStore, setIsTogglingStore] = useState<boolean>(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const digitalFileInputRef = useRef<HTMLInputElement | null>(null);

  const parsedUniqueCodes = useMemo(
    () => parseClubUniqueCodesList(form.uniqueCodesText),
    [form.uniqueCodesText],
  );
  const isUniquePoolMode =
    form.deliveryType === 'instant_code' && form.codeMode === 'unique_pool';

  const handleToggleStoreEnabled = async () => {
    setIsTogglingStore(true);
    setFeedback(null);
    try {
      const res = await appContainer.clubService.setStoreEnabledAsync(
        currentUser,
        !storeEnabled,
      );
      if (!res.ok) {
        setFeedback({
          variant: 'error',
          message: res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('admin.club.store.error.invalidItem'),
        });
        return;
      }
      window.dispatchEvent(new CustomEvent(CLUB_STATE_CHANGED_EVENT));
      setFeedback({
        variant: 'success',
        message: !storeEnabled
          ? t('admin.club.store.enabledSaved')
          : t('admin.club.store.disabledSaved'),
      });
      await onReload();
    } finally {
      setIsTogglingStore(false);
    }
  };

  const handleImagePick = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    const processed = await processClubStoreImageFileAsync(file);
    if (!processed.ok || !processed.dataUrl) {
      setFeedback({
        variant: 'error',
        message: processed.messageKey
          ? t(processed.messageKey as ResourceKey)
          : t('admin.club.store.imageError.invalidImage'),
      });
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      return;
    }
    setForm((prev) => ({ ...prev, imageDataUrl: processed.dataUrl }));
  };

  const handleRemoveImage = () => {
    setForm((prev) => ({ ...prev, imageDataUrl: undefined }));
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleDigitalFilePick = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    setIsUploadingDigitalFile(true);
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      const res = await appContainer.clubService.uploadStoreDigitalFileAsync(
        currentUser,
        {
          originalFileName: file.name,
          bytes,
        },
      );
      if (!res.ok || !res.data) {
        setFeedback({
          variant: 'error',
          message: res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('admin.club.store.digitalFileError.invalid'),
        });
        if (digitalFileInputRef.current) {
          digitalFileInputRef.current.value = '';
        }
        return;
      }
      setForm((prev) => ({
        ...prev,
        digitalFileId: res.data!.fileId,
        digitalFileName: res.data!.fileName,
      }));
    } finally {
      setIsUploadingDigitalFile(false);
    }
  };

  const handleRemoveDigitalFile = () => {
    setForm((prev) => ({
      ...prev,
      digitalFileId: undefined,
      digitalFileName: undefined,
    }));
    if (digitalFileInputRef.current) {
      digitalFileInputRef.current.value = '';
    }
  };

  const handleStartEdit = (item: ClubStoreItem) => {
    setForm({
      id: item.id,
      title: item.title,
      description: item.description,
      coinPrice: String(item.coinPrice),
      unlimitedStock: item.stock === null,
      stock: item.stock === null ? '10' : String(item.stock),
      deliveryType: item.deliveryType ?? 'manual_delivery',
      codeMode: item.codeMode ?? 'single_shared',
      sharedCode: item.sharedCode ?? '',
      uniqueCodesText: (item.uniqueCodes ?? []).join('\n'),
      digitalFileId: item.digitalFileId,
      digitalFileName: item.digitalFileName,
      digitalExternalUrl: item.digitalExternalUrl ?? '',
      deliveryHint: item.deliveryHint ?? '',
      imageDataUrl: item.imageDataUrl,
      isActive: item.isActive,
    });
    setFeedback(null);
  };

  const handleResetForm = () => {
    setForm(EMPTY_FORM);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    if (digitalFileInputRef.current) {
      digitalFileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFeedback(null);
    setIsSaving(true);
    try {
      const parsedPrice = Number.parseInt(form.coinPrice, 10);
      const parsedStock = isUniquePoolMode
        ? parsedUniqueCodes.length
        : form.unlimitedStock
          ? null
          : Number.parseInt(form.stock, 10);

      const res = await appContainer.clubService.saveStoreItemAsync(currentUser, {
        id: form.id,
        title: form.title,
        description: form.description,
        coinPrice: Number.isFinite(parsedPrice) ? parsedPrice : 0,
        stock:
          parsedStock === null
            ? null
            : Number.isFinite(parsedStock)
              ? parsedStock
              : -1,
        deliveryType: form.deliveryType,
        codeMode: form.deliveryType === 'instant_code' ? form.codeMode : undefined,
        sharedCode:
          form.deliveryType === 'instant_code' && form.codeMode === 'single_shared'
            ? form.sharedCode
            : null,
        uniqueCodes:
          form.deliveryType === 'instant_code' && form.codeMode === 'unique_pool'
            ? parsedUniqueCodes
            : null,
        digitalFileId:
          form.deliveryType === 'instant_file' ? (form.digitalFileId ?? null) : null,
        digitalFileName:
          form.deliveryType === 'instant_file' ? (form.digitalFileName ?? null) : null,
        digitalExternalUrl:
          form.deliveryType === 'instant_file'
            ? form.digitalExternalUrl.trim() || null
            : null,
        deliveryHint:
          form.deliveryType === 'manual_delivery'
            ? form.deliveryHint || undefined
            : undefined,
        imageDataUrl: form.imageDataUrl ?? null,
        isActive: form.isActive,
      });

      if (!res.ok) {
        setFeedback({
          variant: 'error',
          message: res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('admin.club.store.error.invalidItem'),
        });
        return;
      }

      handleResetForm();
      window.dispatchEvent(new CustomEvent(CLUB_STATE_CHANGED_EVENT));
      setFeedback({
        variant: 'success',
        message: form.id
          ? t('admin.club.store.itemUpdated')
          : t('admin.club.store.itemCreated'),
      });
      await onReload();
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleItemActive = async (item: ClubStoreItem) => {
    setFeedback(null);
    const res = await appContainer.clubService.toggleStoreItemActiveAsync(
      currentUser,
      item.id,
      !item.isActive,
    );
    if (res.ok) {
      window.dispatchEvent(new CustomEvent(CLUB_STATE_CHANGED_EVENT));
      await onReload();
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    setFeedback(null);
    const res = await appContainer.clubService.deleteStoreItemAsync(
      currentUser,
      itemId,
    );
    setConfirmDeleteId(null);
    if (res.ok) {
      if (form.id === itemId) {
        handleResetForm();
      }
      window.dispatchEvent(new CustomEvent(CLUB_STATE_CHANGED_EVENT));
      setFeedback({
        variant: 'success',
        message: t('admin.club.store.itemDeleted'),
      });
      await onReload();
    }
  };

  return (
    <div className="space-y-6">
      {/* Store Master Switch */}
      <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
              {t('admin.club.store.toggleTitle')}
            </h2>
            <Tag
              label={
                storeEnabled
                  ? t('admin.settings.flagEnabled')
                  : t('admin.settings.flagDisabled')
              }
              variant={storeEnabled ? 'success' : 'neutral'}
            />
          </div>
          <p className="text-xs text-[var(--color-muted)]">
            {t('admin.club.store.toggleSubtitle')}
          </p>
        </div>

        <Button
          type="button"
          variant={storeEnabled ? 'outline' : 'primary'}
          size="sm"
          disabled={isTogglingStore}
          onClick={() => void handleToggleStoreEnabled()}
        >
          {storeEnabled
            ? t('admin.club.store.disableButton')
            : t('admin.club.store.enableButton')}
        </Button>
      </section>

      {feedback && (
        <Alert
          variant={feedback.variant}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      )}

      {/* Add / Edit Item Form */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--color-border)]">
          <h3 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
            {form.id
              ? t('admin.club.store.formEditTitle')
              : t('admin.club.store.formCreateTitle')}
          </h3>
          {form.id && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              startIcon={<X className="w-3.5 h-3.5" />}
              onClick={handleResetForm}
            >
              {t('common.cancel')}
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
            <label
              htmlFor="club-store-title"
              className="block text-xs font-medium text-[var(--color-text)]"
            >
              {t('admin.club.store.field.title')}
            </label>
            <input
              id="club-store-title"
              type="text"
              required
              maxLength={120}
              value={form.title}
              onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
              placeholder={t('admin.club.store.placeholder.title')}
              className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="club-store-price"
              className="block text-xs font-medium text-[var(--color-text)]"
            >
              {t('admin.club.store.field.coinPrice')}
            </label>
            <input
              id="club-store-price"
              type="number"
              dir="ltr"
              required
              min={1}
              max={1000000}
              value={form.coinPrice}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, coinPrice: e.target.value }))
              }
              className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-sm font-mono tabular-nums-strict"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="club-store-stock"
                className="text-xs font-medium text-[var(--color-text)]"
              >
                {t('admin.club.store.field.stock')}
              </label>
              {!isUniquePoolMode && (
                <label className="inline-flex items-center gap-1.5 text-xs text-[var(--color-muted)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.unlimitedStock}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        unlimitedStock: e.target.checked,
                      }))
                    }
                  />
                  <span>{t('club.store.stockUnlimited')}</span>
                </label>
              )}
            </div>
            {isUniquePoolMode ? (
              <div className="min-h-[40px] px-3 py-2 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] text-xs font-semibold text-[var(--color-primary)] flex items-center tabular-nums-strict">
                {t('admin.club.store.uniquePoolStockAuto', {
                  count: toPersianDigits(parsedUniqueCodes.length),
                })}
              </div>
            ) : (
              <input
                id="club-store-stock"
                type="number"
                dir="ltr"
                min={0}
                max={100000}
                disabled={form.unlimitedStock}
                value={form.unlimitedStock ? '' : form.stock}
                placeholder={form.unlimitedStock ? t('club.store.stockUnlimited') : '10'}
                onChange={(e) => setForm((prev) => ({ ...prev, stock: e.target.value }))}
                className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-sm font-mono tabular-nums-strict disabled:opacity-50"
              />
            )}
          </div>
        </div>

        {/* Delivery Type Selector & Conditional Delivery Fields */}
        <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)]/50 p-4 space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="club-store-delivery-type"
              className="block text-xs font-semibold text-[var(--color-text)]"
            >
              {t('admin.club.store.field.deliveryType')}
            </label>
            <select
              id="club-store-delivery-type"
              value={form.deliveryType}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  deliveryType: e.target.value as ClubStoreDeliveryType,
                }))
              }
              className="w-full sm:max-w-md min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-sm"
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

          {form.deliveryType === 'instant_code' && (
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-[var(--color-text)]">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="club-store-code-mode"
                    checked={form.codeMode === 'single_shared'}
                    onChange={() =>
                      setForm((prev) => ({ ...prev, codeMode: 'single_shared' }))
                    }
                  />
                  <span>{t('admin.club.store.codeMode.single_shared')}</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="club-store-code-mode"
                    checked={form.codeMode === 'unique_pool'}
                    onChange={() =>
                      setForm((prev) => ({ ...prev, codeMode: 'unique_pool' }))
                    }
                  />
                  <span>{t('admin.club.store.codeMode.unique_pool')}</span>
                </label>
              </div>

              {form.codeMode === 'single_shared' ? (
                <div className="space-y-1.5">
                  <label
                    htmlFor="club-store-shared-code"
                    className="block text-xs font-medium text-[var(--color-text)]"
                  >
                    {t('admin.club.store.field.sharedCode')}
                  </label>
                  <input
                    id="club-store-shared-code"
                    type="text"
                    dir="ltr"
                    maxLength={160}
                    value={form.sharedCode}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, sharedCode: e.target.value }))
                    }
                    placeholder={t('admin.club.store.placeholder.sharedCode')}
                    className="w-full sm:max-w-md min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-sm font-mono"
                  />
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="club-store-unique-codes"
                      className="text-xs font-medium text-[var(--color-text)]"
                    >
                      {t('admin.club.store.field.uniqueCodes')}
                    </label>
                    <span className="text-xs font-bold text-[var(--color-primary)] tabular-nums-strict">
                      {t('admin.club.store.uniqueCodesReadyCount', {
                        count: toPersianDigits(parsedUniqueCodes.length),
                      })}
                    </span>
                  </div>
                  <textarea
                    id="club-store-unique-codes"
                    dir="ltr"
                    rows={4}
                    value={form.uniqueCodesText}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, uniqueCodesText: e.target.value }))
                    }
                    placeholder={t('admin.club.store.placeholder.uniqueCodes')}
                    className="w-full px-3 py-2 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-xs sm:text-sm font-mono"
                  />
                  <p className="text-[11px] text-[var(--color-muted)]">
                    {t('admin.club.store.uniqueCodesHint')}
                  </p>
                </div>
              )}
            </div>
          )}

          {form.deliveryType === 'instant_file' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
              <div className="space-y-2">
                <span className="block text-xs font-medium text-[var(--color-text)]">
                  {t('admin.club.store.field.digitalFileUpload')}
                </span>
                <input
                  ref={digitalFileInputRef}
                  type="file"
                  accept=".pdf,.mp3,.mp4,.zip,.png,.jpg,.jpeg"
                  onChange={(e) => void handleDigitalFilePick(e)}
                  className="hidden"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isUploadingDigitalFile}
                    startIcon={<FileUp className="w-4 h-4" />}
                    onClick={() => digitalFileInputRef.current?.click()}
                  >
                    {isUploadingDigitalFile
                      ? t('common.loading')
                      : t('admin.club.store.uploadDigitalFileButton')}
                  </Button>
                  {form.digitalFileId && (
                    <>
                      <span className="text-xs font-medium text-[var(--color-success-text)] truncate max-w-[200px]">
                        {form.digitalFileName || form.digitalFileId}
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleRemoveDigitalFile}
                      >
                        {t('admin.club.store.removeDigitalFileButton')}
                      </Button>
                    </>
                  )}
                </div>
                <p className="text-[11px] text-[var(--color-muted)]">
                  {t('admin.club.store.digitalFileHint')}
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="club-store-digital-url"
                  className="block text-xs font-medium text-[var(--color-text)]"
                >
                  {t('admin.club.store.field.digitalExternalUrl')}
                </label>
                <input
                  id="club-store-digital-url"
                  type="url"
                  dir="ltr"
                  maxLength={600}
                  value={form.digitalExternalUrl}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      digitalExternalUrl: e.target.value,
                    }))
                  }
                  placeholder="https://example.com/reward.pdf"
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-xs sm:text-sm font-mono"
                />
                <p className="text-[11px] text-[var(--color-muted)]">
                  {t('admin.club.store.digitalExternalUrlHint')}
                </p>
              </div>
            </div>
          )}

          {form.deliveryType === 'manual_delivery' && (
            <div className="space-y-1.5 pt-1">
              <label
                htmlFor="club-store-delivery"
                className="block text-xs font-medium text-[var(--color-text)]"
              >
                {t('admin.club.store.field.deliveryHint')}
              </label>
              <input
                id="club-store-delivery"
                type="text"
                maxLength={240}
                value={form.deliveryHint}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, deliveryHint: e.target.value }))
                }
                placeholder={t('admin.club.store.placeholder.deliveryHint')}
                className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-xs sm:text-sm"
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="club-store-desc"
              className="block text-xs font-medium text-[var(--color-text)]"
            >
              {t('admin.club.store.field.description')}
            </label>
            <textarea
              id="club-store-desc"
              rows={3}
              maxLength={500}
              value={form.description}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, description: e.target.value }))
              }
              placeholder={t('admin.club.store.placeholder.description')}
              className="w-full px-3 py-2 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-xs sm:text-sm"
            />
          </div>

          <div className="space-y-3">
            {/* Secure Raster Image Picker (PNG/WebP/JPG only; SVG blocked) */}
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[var(--color-text)]">
                {t('admin.club.store.field.image')}
              </span>
              <div className="flex flex-wrap items-center gap-3">
                <div className="w-16 h-12 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] overflow-hidden flex items-center justify-center shrink-0">
                  {form.imageDataUrl ? (
                    <img
                      src={form.imageDataUrl}
                      alt={form.title || t('admin.club.store.field.image')}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Gift className="w-5 h-5 text-[var(--color-muted)]" aria-hidden="true" />
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/webp,image/jpeg"
                  onChange={(e) => void handleImagePick(e)}
                  className="hidden"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  startIcon={<ImagePlus className="w-4 h-4" />}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {t('admin.club.store.uploadImageButton')}
                </Button>
                {form.imageDataUrl && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleRemoveImage}
                  >
                    {t('admin.club.store.removeImageButton')}
                  </Button>
                )}
              </div>
              <p className="text-[11px] text-[var(--color-muted)]">
                {t('admin.club.store.imageHint')}
              </p>
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-[var(--color-border)] flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[var(--color-text)] cursor-pointer">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, isActive: e.target.checked }))
              }
            />
            <span>{t('admin.club.store.field.isActive')}</span>
          </label>

          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={isSaving}
            startIcon={form.id ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          >
            {form.id
              ? t('admin.club.store.updateButton')
              : t('admin.club.store.addButton')}
          </Button>
        </div>
      </form>

      {/* Store Items List */}
      <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--color-border)]">
          <h3 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
            {t('admin.club.store.listTitle')}
          </h3>
          <span className="text-xs text-[var(--color-muted)] tabular-nums-strict">
            {toPersianDigits(items.length)}
          </span>
        </div>

        {items.length === 0 ? (
          <p className="py-6 text-center text-xs sm:text-sm text-[var(--color-muted)]">
            {t('admin.club.store.emptyList')}
          </p>
        ) : (
          <div className="space-y-3">
            {items.map((item) => {
              const effectiveStock = getEffectiveStoreItemStock(item);
              return (
                <article
                  key={item.id}
                  className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)]/50 p-4 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    <div className="w-16 h-12 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] overflow-hidden flex items-center justify-center shrink-0">
                      {item.imageDataUrl ? (
                        <img
                          src={item.imageDataUrl}
                          alt={item.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Gift
                          className="w-5 h-5 text-[var(--color-muted)]"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-bold text-[var(--color-text)] truncate">
                          {item.title}
                        </h4>
                        <Tag
                          label={
                            item.isActive
                              ? t('admin.settings.flagEnabled')
                              : t('admin.settings.flagDisabled')
                          }
                          variant={item.isActive ? 'success' : 'neutral'}
                        />
                        <Tag
                          label={t(getAdminDeliveryBadgeKey(item.deliveryType))}
                          variant={getAdminDeliveryBadgeVariant(item.deliveryType)}
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--color-muted)] tabular-nums-strict">
                        <span className="font-bold text-[var(--color-primary)]">
                          {toPersianDigits(item.coinPrice)} {t('club.unit.coin')}
                        </span>
                        <span>•</span>
                        <span>
                          {effectiveStock === null
                            ? t('club.store.stockUnlimited')
                            : effectiveStock <= 0
                              ? t('club.store.stockOut')
                              : t('club.store.stockRemaining', {
                                  count: toPersianDigits(effectiveStock),
                                })}
                        </span>
                      </div>
                    </div>
                  </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    startIcon={<Edit3 className="w-3.5 h-3.5" />}
                    onClick={() => handleStartEdit(item)}
                  >
                    {t('common.edit')}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void handleToggleItemActive(item)}
                  >
                    {item.isActive
                      ? t('admin.club.store.deactivateButton')
                      : t('admin.club.store.activateButton')}
                  </Button>
                  {confirmDeleteId === item.id ? (
                    <div className="inline-flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        onClick={() => void handleDeleteItem(item.id)}
                      >
                        {t('common.confirm')}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        {t('common.cancel')}
                      </Button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      startIcon={<Trash2 className="w-3.5 h-3.5" />}
                      onClick={() => setConfirmDeleteId(item.id)}
                    >
                      {t('common.delete')}
                    </Button>
                  )}
                </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
