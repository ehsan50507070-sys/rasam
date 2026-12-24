import {
  ArrowDown,
  ArrowUp,
  Check,
  Edit3,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Monitor,
  Plus,
  RotateCcw,
  Save,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
  type FormEvent,
} from 'react';
import {
  ALL_VISUAL_PLACEMENT_SLOTS,
  SLOT_DEFAULT_MODE,
  SLOT_DEFAULT_SIZE_PX,
  VISUAL_ELEMENT_LIMITS,
  type VisualAgeScope,
  type VisualAnchor,
  type VisualAnimation,
  type VisualColorThemeScope,
  type VisualDeviceScope,
  type VisualDisplayMode,
  type VisualElementRecord,
  type VisualObjectFit,
  type VisualPageFilter,
  type VisualPlacementSlot,
} from '../../../core/domain/visualElements';
import type { ColorThemeId } from '../../../core/services/displayPreferencesService';
import {
  buildDefaultVisualElementForm,
  validateUploadedVisualBytesAsync,
  type VisualElementMutationInput,
  type VisualQuotaUsage,
} from '../../../core/services/visualElementsService';
import { useAuth } from '../../auth/AuthContext';
import {
  acquireVisualElementUrl,
  invalidateVisualElementUrlsForId,
  releaseVisualElementUrl,
} from '../../components/themes/visualElementUrlCache';
import { Alert, Button } from '../../components/ui';
import type { ResourceKey } from '../../resources/fa';
import { formatNumber } from '../../resources/formatters';
import { t } from '../../resources/i18n';
import { appContainer } from '../../services/appContainer';

type PreviewFrame = 'mobile_drawer' | 'desktop_page';

const PREVIEW_SIMULATOR_PALETTES: Record<
  ColorThemeId,
  {
    bgPage: string;
    bgSurface: string;
    bgControl: string;
    borderSubtle: string;
    textPrimary: string;
    accent: string;
  }
> = {
  light_warm: {
    bgPage: '#FAF8F4',
    bgSurface: '#FFFFFF',
    bgControl: '#F3EFE7',
    borderSubtle: '#E7E2D8',
    textPrimary: '#182B49',
    accent: '#0E7490',
  },
  dark_navy: {
    bgPage: '#0F172A',
    bgSurface: '#182235',
    bgControl: '#202D44',
    borderSubtle: '#2A3954',
    textPrimary: '#F1F5F9',
    accent: '#22B8CF',
  },
  dark_emerald: {
    bgPage: '#0B1320',
    bgSurface: '#131E30',
    bgControl: '#1B2940',
    borderSubtle: '#263650',
    textPrimary: '#EFF4FA',
    accent: '#22B8CF',
  },
};

function formatBytesMb(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return mb < 0.01 && bytes > 0 ? '0.01' : mb.toFixed(2);
}

function getSlotLabelKey(slot: VisualPlacementSlot): ResourceKey {
  return `admin.visualElements.slot.${slot}` as ResourceKey;
}

function mapErrorCodeToKey(errorCode?: string): ResourceKey {
  switch (errorCode) {
    case 'SVG_FORBIDDEN':
      return 'admin.visualElements.error.svgForbidden';
    case 'FILE_TOO_LARGE':
      return 'admin.visualElements.error.fileTooLarge';
    case 'INVALID_MAGIC_BYTES':
    case 'EMPTY_FILE':
      return 'admin.visualElements.error.invalidImage';
    case 'QUOTA_COUNT_EXCEEDED':
      return 'admin.visualElements.error.quotaCount';
    case 'QUOTA_BYTES_EXCEEDED':
      return 'admin.visualElements.error.quotaBytes';
    case 'INVALID_TITLE':
      return 'admin.visualElements.error.invalidTitle';
    case 'FORBIDDEN':
      return 'admin.visualElements.error.forbidden';
    default:
      return 'admin.visualElements.error.generic';
  }
}

function notifyVisualElementsChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('meraj:visual-elements-changed'));
  }
}

function RecordThumbnail({ element }: { element: VisualElementRecord }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    const nextUrl = acquireVisualElementUrl(element.id, element.updatedAt, element.blob);
    setUrl(nextUrl);
    return () => {
      releaseVisualElementUrl(element.id, element.updatedAt);
    };
  }, [element.id, element.updatedAt, element.blob]);

  if (!url) {
    return (
      <div className="w-12 h-12 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] flex items-center justify-center shrink-0">
        <ImageIcon className="w-5 h-5 text-[var(--color-muted)]" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div className="w-12 h-12 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] flex items-center justify-center overflow-hidden p-1 shrink-0">
      <img
        src={url}
        alt={element.altText || element.title}
        className="max-w-full max-h-full object-contain"
      />
    </div>
  );
}

export function AdminVisualElementsManager() {
  const { currentUser } = useAuth();
  const [items, setItems] = useState<VisualElementRecord[]>([]);
  const [quota, setQuota] = useState<VisualQuotaUsage>({
    count: 0,
    maxCount: VISUAL_ELEMENT_LIMITS.MAX_COUNT,
    totalBytes: 0,
    maxTotalBytes: VISUAL_ELEMENT_LIMITS.MAX_TOTAL_BYTES,
    percentBytes: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [form, setForm] = useState<VisualElementMutationInput>(() =>
    buildDefaultVisualElementForm('mobile_drawer_bottom'),
  );
  const [pendingUpload, setPendingUpload] = useState<{
    bytes: Uint8Array;
    fileName: string;
    claimedMimeType: string;
    previewUrl: string;
  } | null>(null);
  const [editingPreviewUrl, setEditingPreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [previewTheme, setPreviewTheme] = useState<ColorThemeId>('light_warm');
  const [previewFrame, setPreviewFrame] = useState<PreviewFrame>('mobile_drawer');
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadList = useCallback(async () => {
    setIsLoading(true);
    try {
      await appContainer.ensureInitializedAtStartup();
      const [all, usage] = await Promise.all([
        appContainer.visualElementsService.listAllPublicAsync(),
        appContainer.visualElementsService.getQuotaUsageAsync(),
      ]);
      setItems(all);
      setQuota(usage);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    return () => {
      if (pendingUpload?.previewUrl) {
        URL.revokeObjectURL(pendingUpload.previewUrl);
      }
    };
  }, [pendingUpload]);

  const editingRecord = useMemo(
    () => (editingId ? items.find((item) => item.id === editingId) ?? null : null),
    [editingId, items],
  );

  useEffect(() => {
    if (!editingRecord) {
      setEditingPreviewUrl(null);
      return;
    }
    const url = acquireVisualElementUrl(
      editingRecord.id,
      editingRecord.updatedAt,
      editingRecord.blob,
    );
    setEditingPreviewUrl(url);
    return () => {
      releaseVisualElementUrl(editingRecord.id, editingRecord.updatedAt);
    };
  }, [editingRecord]);

  const activePreviewUrl = pendingUpload?.previewUrl ?? editingPreviewUrl;

  const resetForm = useCallback((slot: VisualPlacementSlot = 'mobile_drawer_bottom') => {
    setEditingId(null);
    setForm(buildDefaultVisualElementForm(slot));
    setPendingUpload((prev) => {
      if (prev?.previewUrl) {
        URL.revokeObjectURL(prev.previewUrl);
      }
      return null;
    });
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

  const handleSlotChange = (nextSlot: VisualPlacementSlot) => {
    const suggestedMode = SLOT_DEFAULT_MODE[nextSlot];
    const suggestedSize = SLOT_DEFAULT_SIZE_PX[nextSlot];
    const isDrawerSlot =
      nextSlot === 'mobile_drawer_top' || nextSlot === 'mobile_drawer_bottom';
    setForm((prev) => ({
      ...prev,
      slot: nextSlot,
      displayMode: editingId ? prev.displayMode : suggestedMode,
      sizePx: editingId ? prev.sizePx : suggestedSize,
      deviceScope: editingId ? prev.deviceScope : isDrawerSlot ? 'mobile_only' : 'all',
    }));
    setPreviewFrame(isDrawerSlot ? 'mobile_drawer' : 'desktop_page');
  };

  const handleSelectedFile = async (file: File | null | undefined) => {
    if (!file) {
      return;
    }
    setFeedback(null);
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const check = await validateUploadedVisualBytesAsync({
      bytes,
      fileName: file.name,
      claimedMimeType: file.type,
    });
    if (!check.ok || !check.detectedMimeType) {
      setFeedback({
        variant: 'error',
        message: t(mapErrorCodeToKey(check.errorCode)),
      });
      return;
    }
    const blob = new Blob([bytes], { type: check.detectedMimeType });
    const previewUrl = URL.createObjectURL(blob);
    setPendingUpload((prev) => {
      if (prev?.previewUrl) {
        URL.revokeObjectURL(prev.previewUrl);
      }
      return {
        bytes,
        fileName: file.name,
        claimedMimeType: file.type || check.detectedMimeType!,
        previewUrl,
      };
    });
    if (!form.title.trim()) {
      const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 80);
      setForm((prev) => ({ ...prev, title: cleanName || prev.title }));
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    void handleSelectedFile(file);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFeedback(null);

    if (!editingId && !pendingUpload) {
      setFeedback({
        variant: 'error',
        message: t('admin.visualElements.error.fileRequired'),
      });
      return;
    }

    setIsSaving(true);
    try {
      const res = editingId
        ? await appContainer.visualElementsService.updateElementAsync(
            currentUser,
            editingId,
            form,
            pendingUpload
              ? {
                  bytes: pendingUpload.bytes,
                  fileName: pendingUpload.fileName,
                  claimedMimeType: pendingUpload.claimedMimeType,
                }
              : null,
          )
        : await appContainer.visualElementsService.createElementAsync(currentUser, form, {
            bytes: pendingUpload!.bytes,
            fileName: pendingUpload!.fileName,
            claimedMimeType: pendingUpload!.claimedMimeType,
          });

      if (!res.ok) {
        setFeedback({
          variant: 'error',
          message: t(mapErrorCodeToKey(res.errorCode)),
        });
        return;
      }

      if (editingId) {
        invalidateVisualElementUrlsForId(editingId);
      }
      notifyVisualElementsChanged();
      await loadList();
      resetForm(form.slot);
      setFeedback({
        variant: 'success',
        message: editingId
          ? t('admin.visualElements.feedback.updated')
          : t('admin.visualElements.feedback.created'),
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleStartEdit = (record: VisualElementRecord) => {
    setFeedback(null);
    setConfirmDeleteId(null);
    setEditingId(record.id);
    setPendingUpload((prev) => {
      if (prev?.previewUrl) {
        URL.revokeObjectURL(prev.previewUrl);
      }
      return null;
    });
    setForm({
      title: record.title,
      altText: record.altText,
      displayMode: record.displayMode,
      slot: record.slot,
      anchor: record.anchor,
      sizePx: record.sizePx,
      maxHeightPx: record.maxHeightPx,
      objectFit: record.objectFit,
      offsetX: record.offsetX,
      offsetY: record.offsetY,
      rotationDeg: record.rotationDeg,
      opacity: record.opacity,
      animation: record.animation,
      replaceDefaultIllustration: record.replaceDefaultIllustration,
      deviceScope: record.deviceScope,
      pageFilter: record.pageFilter,
      ageScope: record.ageScope,
      colorThemeScope: record.colorThemeScope,
      isActive: record.isActive,
      sortOrder: record.sortOrder,
    });
    setPreviewFrame(
      record.slot === 'mobile_drawer_top' || record.slot === 'mobile_drawer_bottom'
        ? 'mobile_drawer'
        : 'desktop_page',
    );
  };

  const handleToggleActive = async (record: VisualElementRecord) => {
    const res = await appContainer.visualElementsService.toggleActiveAsync(
      currentUser,
      record.id,
      !record.isActive,
    );
    if (res.ok) {
      notifyVisualElementsChanged();
      await loadList();
    }
  };

  const handleReorder = async (id: string, direction: 'up' | 'down') => {
    const res = await appContainer.visualElementsService.reorderElementAsync(
      currentUser,
      id,
      direction,
    );
    if (res.ok) {
      notifyVisualElementsChanged();
      await loadList();
    }
  };

  const handleDelete = async (id: string) => {
    const res = await appContainer.visualElementsService.deleteElementAsync(currentUser, id);
    if (res.ok) {
      invalidateVisualElementUrlsForId(id);
      if (editingId === id) {
        resetForm();
      }
      setConfirmDeleteId(null);
      notifyVisualElementsChanged();
      await loadList();
      setFeedback({
        variant: 'success',
        message: t('admin.visualElements.feedback.deleted'),
      });
    } else {
      setFeedback({
        variant: 'error',
        message: t(mapErrorCodeToKey(res.errorCode)),
      });
    }
  };

  // Live Preview Simulator computed style (uses official Rassam palette)
  const simPalette = PREVIEW_SIMULATOR_PALETTES[previewTheme];
  const previewAnimClass =
    form.animation === 'gentle_float'
      ? 'rassam-ve-anim-gentle_float'
      : form.animation === 'gentle_wave'
        ? 'rassam-ve-anim-gentle_wave'
        : '';

  const previewJustifyClass =
    form.anchor === 'start'
      ? 'justify-start'
      : form.anchor === 'end'
        ? 'justify-end'
        : 'justify-center';

  const scaledPreviewWidth = Math.min(form.sizePx, previewFrame === 'mobile_drawer' ? 160 : 190);
  const previewImgStyle: CSSProperties =
    form.displayMode === 'banner'
      ? {
          width: '100%',
          maxHeight: `${Math.min(form.maxHeightPx, 110)}px`,
          objectFit: form.objectFit,
          opacity: form.opacity,
          transform: form.rotationDeg ? `rotate(${form.rotationDeg}deg)` : undefined,
        }
      : {
          width: `${scaledPreviewWidth}px`,
          maxWidth: '100%',
          height: 'auto',
          objectFit: form.objectFit,
          opacity: form.opacity,
          transform: form.rotationDeg ? `rotate(${form.rotationDeg}deg)` : undefined,
        };

  const renderPreviewSprite = () => {
    const sprite = activePreviewUrl ? (
      <img
        src={activePreviewUrl}
        alt={form.altText || form.title || ''}
        style={previewImgStyle}
        className={form.displayMode === 'banner' ? 'rounded-md' : ''}
      />
    ) : (
      <div
        style={{
          width: form.displayMode === 'banner' ? '100%' : `${Math.min(scaledPreviewWidth, 96)}px`,
          height: form.displayMode === 'banner' ? '52px' : `${Math.min(scaledPreviewWidth, 96)}px`,
          opacity: form.opacity,
          transform: form.rotationDeg ? `rotate(${form.rotationDeg}deg)` : undefined,
          borderColor: simPalette.accent,
          color: simPalette.accent,
          backgroundColor: simPalette.bgControl,
        }}
        className="rounded-lg border-2 border-dashed flex flex-col items-center justify-center gap-1 text-[10px] font-semibold p-1.5"
      >
        <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span className="truncate max-w-full">
          {form.displayMode === 'banner'
            ? t('admin.visualElements.mode.banner')
            : t('admin.visualElements.mode.sticker')}
        </span>
      </div>
    );

    return (
      <div
        style={{
          paddingInlineStart: form.anchor === 'start' ? `${Math.round(form.offsetX / 2)}px` : undefined,
          paddingInlineEnd: form.anchor === 'end' ? `${Math.round(form.offsetX / 2)}px` : undefined,
          paddingBlockStart: `${Math.round(form.offsetY / 2)}px`,
        }}
        className={`w-full flex items-center ${previewJustifyClass} pointer-events-none select-none`}
      >
        <div className={previewAnimClass}>{sprite}</div>
      </div>
    );
  };

  return (
    <section
      id="admin-visual-elements-manager"
      className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-6"
    >
      {/* Header + Quota Indicator */}
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[var(--color-border)]">
        <div className="space-y-1 max-w-2xl">
          <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)] flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[var(--color-primary)] shrink-0" aria-hidden="true" />
            <span>{t('admin.visualElements.title')}</span>
          </h2>
          <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
            {t('admin.visualElements.subtitle')}
          </p>
        </div>

        {/* Quota Progress Box */}
        <div className="min-w-[210px] rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="font-semibold text-[var(--color-text)]">
              {t('admin.visualElements.quotaTitle')}
            </span>
            <span className="text-[var(--color-muted)] tabular-nums-strict">
              {formatNumber(quota.count)} / {formatNumber(quota.maxCount)}
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-[var(--color-surface)] border border-[var(--color-border)] overflow-hidden">
            <div
              className="h-full bg-[var(--color-primary)] transition-all duration-200"
              style={{ width: `${Math.max(2, quota.percentBytes)}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-[var(--color-muted)] tabular-nums-strict">
            <span>
              {formatBytesMb(quota.totalBytes)} MB / {formatBytesMb(quota.maxTotalBytes)} MB
            </span>
            <span>{formatNumber(quota.percentBytes)}%</span>
          </div>
        </div>
      </div>

      {feedback && (
        <Alert
          variant={feedback.variant === 'success' ? 'success' : 'error'}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      )}

      {/* Main 2-Column Split: Form Controls + Live Preview Simulator */}
      <form onSubmit={(e) => void handleSubmit(e)} className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left/Start Column: Upload + Configuration Form */}
        <div className="xl:col-span-7 space-y-4">
          {/* Drag & Drop Upload Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`rounded-[var(--radius-control)] border-2 border-dashed p-4 transition-colors ${
              isDragging
                ? 'border-[var(--color-primary)] bg-[var(--color-surface-alt)]'
                : 'border-[var(--color-border-strong)] bg-[var(--color-surface-alt)]/60'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-[var(--radius-control)] bg-[var(--color-surface)] border border-[var(--color-border)] flex items-center justify-center shrink-0">
                  <Upload className="w-5 h-5 text-[var(--color-primary)]" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-semibold text-[var(--color-text)] truncate">
                    {pendingUpload
                      ? pendingUpload.fileName
                      : editingId
                        ? t('admin.visualElements.uploadReplaceHint')
                        : t('admin.visualElements.uploadDropHint')}
                  </p>
                  <p className="text-[11px] text-[var(--color-muted)]">
                    {t('admin.visualElements.uploadSecurityNote')}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/webp,image/jpeg"
                  onChange={(e) => void handleSelectedFile(e.target.files?.[0])}
                  className="hidden"
                  id="admin-visual-element-file-input"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  startIcon={<Upload className="w-3.5 h-3.5" />}
                >
                  {t('admin.visualElements.chooseFileButton')}
                </Button>
              </div>
            </div>
          </div>

          {/* Basic Info: Title + Alt Text */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--color-text)] block">
                {t('admin.visualElements.field.title')}
              </span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={form.title}
                onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                placeholder={t('admin.visualElements.field.titlePlaceholder')}
                className="w-full min-h-[38px] px-3 py-1.5 rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text)]"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--color-text)] block">
                {t('admin.visualElements.field.altText')}
              </span>
              <input
                type="text"
                maxLength={180}
                value={form.altText ?? ''}
                onChange={(e) => setForm((prev) => ({ ...prev, altText: e.target.value }))}
                placeholder={t('admin.visualElements.field.altPlaceholder')}
                className="w-full min-h-[38px] px-3 py-1.5 rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text)]"
              />
            </label>
          </div>

          {/* Slot + Display Mode + Anchor */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--color-text)] block">
                {t('admin.visualElements.field.slot')}
              </span>
              <select
                value={form.slot}
                onChange={(e) => handleSlotChange(e.target.value as VisualPlacementSlot)}
                className="w-full min-h-[38px] px-2.5 py-1.5 rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text)]"
              >
                {ALL_VISUAL_PLACEMENT_SLOTS.map((slotKey) => (
                  <option key={slotKey} value={slotKey}>
                    {t(getSlotLabelKey(slotKey))}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--color-text)] block">
                {t('admin.visualElements.field.displayMode')}
              </span>
              <select
                value={form.displayMode}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    displayMode: e.target.value as VisualDisplayMode,
                  }))
                }
                className="w-full min-h-[38px] px-2.5 py-1.5 rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text)]"
              >
                <option value="sticker">{t('admin.visualElements.mode.sticker')}</option>
                <option value="banner">{t('admin.visualElements.mode.banner')}</option>
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--color-text)] block">
                {t('admin.visualElements.field.anchor')}
              </span>
              <select
                value={form.anchor}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, anchor: e.target.value as VisualAnchor }))
                }
                className="w-full min-h-[38px] px-2.5 py-1.5 rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text)]"
              >
                <option value="start">{t('admin.visualElements.anchor.start')}</option>
                <option value="center">{t('admin.visualElements.anchor.center')}</option>
                <option value="end">{t('admin.visualElements.anchor.end')}</option>
              </select>
            </label>
          </div>

          {/* Sliders: Size / MaxHeight, OffsetX, OffsetY, Rotation, Opacity */}
          <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 text-xs">
            {form.displayMode === 'sticker' ? (
              <label className="space-y-1">
                <div className="flex justify-between">
                  <span className="font-semibold text-[var(--color-text)]">
                    {t('admin.visualElements.field.sizePx')}
                  </span>
                  <span className="tabular-nums-strict text-[var(--color-muted)]">
                    {formatNumber(form.sizePx)}px
                  </span>
                </div>
                <input
                  type="range"
                  min={VISUAL_ELEMENT_LIMITS.MIN_SIZE_PX}
                  max={VISUAL_ELEMENT_LIMITS.MAX_SIZE_PX}
                  value={form.sizePx}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, sizePx: Number(e.target.value) }))
                  }
                  className="w-full accent-[var(--color-primary)]"
                />
              </label>
            ) : (
              <label className="space-y-1">
                <div className="flex justify-between">
                  <span className="font-semibold text-[var(--color-text)]">
                    {t('admin.visualElements.field.maxHeightPx')}
                  </span>
                  <span className="tabular-nums-strict text-[var(--color-muted)]">
                    {formatNumber(form.maxHeightPx)}px
                  </span>
                </div>
                <input
                  type="range"
                  min={VISUAL_ELEMENT_LIMITS.MIN_BANNER_HEIGHT_PX}
                  max={VISUAL_ELEMENT_LIMITS.MAX_BANNER_HEIGHT_PX}
                  value={form.maxHeightPx}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, maxHeightPx: Number(e.target.value) }))
                  }
                  className="w-full accent-[var(--color-primary)]"
                />
              </label>
            )}

            <label className="space-y-1">
              <div className="flex justify-between">
                <span className="font-semibold text-[var(--color-text)]">
                  {t('admin.visualElements.field.offsetX')}
                </span>
                <span className="tabular-nums-strict text-[var(--color-muted)]">
                  {formatNumber(form.offsetX)}px
                </span>
              </div>
              <input
                type="range"
                min={VISUAL_ELEMENT_LIMITS.MIN_OFFSET_PX}
                max={VISUAL_ELEMENT_LIMITS.MAX_OFFSET_PX}
                value={form.offsetX}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, offsetX: Number(e.target.value) }))
                }
                className="w-full accent-[var(--color-primary)]"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between">
                <span className="font-semibold text-[var(--color-text)]">
                  {t('admin.visualElements.field.offsetY')}
                </span>
                <span className="tabular-nums-strict text-[var(--color-muted)]">
                  {formatNumber(form.offsetY)}px
                </span>
              </div>
              <input
                type="range"
                min={VISUAL_ELEMENT_LIMITS.MIN_OFFSET_PX}
                max={VISUAL_ELEMENT_LIMITS.MAX_OFFSET_PX}
                value={form.offsetY}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, offsetY: Number(e.target.value) }))
                }
                className="w-full accent-[var(--color-primary)]"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between">
                <span className="font-semibold text-[var(--color-text)]">
                  {t('admin.visualElements.field.rotation')}
                </span>
                <span dir="ltr" className="tabular-nums-strict text-[var(--color-muted)]">
                  {form.rotationDeg}°
                </span>
              </div>
              <input
                type="range"
                min={VISUAL_ELEMENT_LIMITS.MIN_ROTATION_DEG}
                max={VISUAL_ELEMENT_LIMITS.MAX_ROTATION_DEG}
                value={form.rotationDeg}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, rotationDeg: Number(e.target.value) }))
                }
                className="w-full accent-[var(--color-primary)]"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between">
                <span className="font-semibold text-[var(--color-text)]">
                  {t('admin.visualElements.field.opacity')}
                </span>
                <span className="tabular-nums-strict text-[var(--color-muted)]">
                  {formatNumber(Math.round(form.opacity * 100))}%
                </span>
              </div>
              <input
                type="range"
                min={VISUAL_ELEMENT_LIMITS.MIN_OPACITY}
                max={VISUAL_ELEMENT_LIMITS.MAX_OPACITY}
                step={0.05}
                value={form.opacity}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, opacity: Number(e.target.value) }))
                }
                className="w-full accent-[var(--color-primary)]"
              />
            </label>

          </div>

          {/* Display Style & Targeting Rules (Spacious 2-3 col grid so selects never clip) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 items-end text-xs">
            <label className="space-y-1">
              <span className="font-semibold text-[var(--color-text)] block">
                {t('admin.visualElements.field.objectFit')}
              </span>
              <select
                value={form.objectFit}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    objectFit: e.target.value as VisualObjectFit,
                  }))
                }
                className="w-full min-h-[38px] px-2.5 py-1.5 rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text)]"
              >
                <option value="contain">contain</option>
                <option value="cover">cover</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-[var(--color-text)] block">
                {t('admin.visualElements.field.animation')}
              </span>
              <select
                value={form.animation}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    animation: e.target.value as VisualAnimation,
                  }))
                }
                className="w-full min-h-[38px] px-2.5 py-1.5 rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text)]"
              >
                <option value="none">{t('admin.visualElements.anim.none')}</option>
                <option value="gentle_float">{t('admin.visualElements.anim.float')}</option>
                <option value="gentle_wave">{t('admin.visualElements.anim.wave')}</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-[var(--color-text)] block">
                {t('admin.visualElements.field.deviceScope')}
              </span>
              <select
                value={form.deviceScope}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    deviceScope: e.target.value as VisualDeviceScope,
                  }))
                }
                className="w-full min-h-[38px] px-2.5 py-1.5 rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text)]"
              >
                <option value="all">{t('admin.visualElements.device.all')}</option>
                <option value="mobile_only">{t('admin.visualElements.device.mobile')}</option>
                <option value="desktop_only">{t('admin.visualElements.device.desktop')}</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-[var(--color-text)] block">
                {t('admin.visualElements.field.pageFilter')}
              </span>
              <select
                value={form.pageFilter}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    pageFilter: e.target.value as VisualPageFilter,
                  }))
                }
                className="w-full min-h-[38px] px-2.5 py-1.5 rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text)]"
              >
                <option value="all_public">{t('admin.visualElements.page.all')}</option>
                <option value="home">{t('admin.visualElements.page.home')}</option>
                <option value="content_bank">{t('admin.visualElements.page.contentBank')}</option>
                <option value="content_detail">{t('admin.visualElements.page.contentDetail')}</option>
                <option value="portals">{t('admin.visualElements.page.portals')}</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-[var(--color-text)] block">
                {t('admin.visualElements.field.ageScope')}
              </span>
              <select
                value={form.ageScope}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    ageScope: e.target.value as VisualAgeScope,
                  }))
                }
                className="w-full min-h-[38px] px-2.5 py-1.5 rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text)]"
              >
                <option value="all">{t('admin.visualElements.age.all')}</option>
                <option value="child">{t('admin.visualElements.age.child')}</option>
                <option value="teen">{t('admin.visualElements.age.teen')}</option>
                <option value="youth">{t('admin.visualElements.age.youth')}</option>
                <option value="default_only">{t('admin.visualElements.age.defaultOnly')}</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-[var(--color-text)] block">
                {t('admin.visualElements.field.colorThemeScope')}
              </span>
              <select
                value={form.colorThemeScope}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    colorThemeScope: e.target.value as VisualColorThemeScope,
                  }))
                }
                className="w-full min-h-[38px] px-2.5 py-1.5 rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text)]"
              >
                <option value="all">{t('admin.visualElements.themeScope.all')}</option>
                <option value="light_only">{t('admin.visualElements.themeScope.light')}</option>
                <option value="dark_only">{t('admin.visualElements.themeScope.dark')}</option>
              </select>
            </label>
          </div>

          {/* Toggles + Submit */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--color-border)]">
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, isActive: e.target.checked }))
                  }
                  className="w-4 h-4 rounded accent-[var(--color-primary)]"
                />
                <span className="font-medium text-[var(--color-text)]">
                  {t('admin.visualElements.field.isActive')}
                </span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={form.replaceDefaultIllustration}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      replaceDefaultIllustration: e.target.checked,
                    }))
                  }
                  className="w-4 h-4 rounded accent-[var(--color-primary)]"
                />
                <span className="font-medium text-[var(--color-text)]">
                  {t('admin.visualElements.field.replaceDefault')}
                </span>
              </label>
            </div>

            <div className="flex items-center gap-2">
              {editingId && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => resetForm(form.slot)}
                  startIcon={<RotateCcw className="w-3.5 h-3.5" />}
                >
                  {t('admin.visualElements.cancelEditButton')}
                </Button>
              )}
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={isSaving}
                startIcon={
                  editingId ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />
                }
              >
                {editingId
                  ? t('admin.visualElements.updateButton')
                  : t('admin.visualElements.createButton')}
              </Button>
            </div>
          </div>
        </div>

        {/* Right/End Column: Live Preview Simulator (3 Color Themes x Mobile Drawer / Desktop Frame) */}
        <div className="xl:col-span-5 flex flex-col gap-3 rounded-[var(--radius-card)] border border-[var(--color-border-strong)] bg-[var(--color-surface-alt)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs sm:text-sm font-bold text-[var(--color-text)]">
              {t('admin.visualElements.preview.title')}
            </h3>
            <div className="flex items-center gap-1 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] p-0.5">
              <button
                type="button"
                aria-pressed={previewFrame === 'mobile_drawer'}
                onClick={() => setPreviewFrame('mobile_drawer')}
                className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-[calc(var(--radius-control)-2px)] ${
                  previewFrame === 'mobile_drawer'
                    ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)]'
                    : 'text-[var(--color-muted)] hover:text-[var(--color-text)]'
                }`}
              >
                <Smartphone className="w-3 h-3" aria-hidden="true" />
                <span>{t('admin.visualElements.preview.mobileDrawer')}</span>
              </button>
              <button
                type="button"
                aria-pressed={previewFrame === 'desktop_page'}
                onClick={() => setPreviewFrame('desktop_page')}
                className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-[calc(var(--radius-control)-2px)] ${
                  previewFrame === 'desktop_page'
                    ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)]'
                    : 'text-[var(--color-muted)] hover:text-[var(--color-text)]'
                }`}
              >
                <Monitor className="w-3 h-3" aria-hidden="true" />
                <span>{t('admin.visualElements.preview.desktopFrame')}</span>
              </button>
            </div>
          </div>

          {/* 3 Color Theme Swatch Switcher for Simulator */}
          <div className="grid grid-cols-3 gap-1.5">
            {(['light_warm', 'dark_navy', 'dark_emerald'] as const).map((themeId) => {
              const p = PREVIEW_SIMULATOR_PALETTES[themeId];
              const isSelected = previewTheme === themeId;
              const labelKey: ResourceKey =
                themeId === 'light_warm'
                  ? 'admin.visualElements.preview.themeLight'
                  : themeId === 'dark_navy'
                    ? 'admin.visualElements.preview.themeDarkNavy'
                    : 'admin.visualElements.preview.themeDark';
              return (
                <button
                  key={themeId}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setPreviewTheme(themeId)}
                  className={`flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold rounded-[var(--radius-control)] border transition-colors whitespace-nowrap ${
                    isSelected
                      ? 'border-[var(--color-primary)] bg-[var(--color-surface)] text-[var(--color-primary)] shadow-sm'
                      : 'border-[var(--color-border)] bg-[var(--color-surface)]/70 text-[var(--color-muted)] hover:text-[var(--color-text)]'
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-full border-2 shrink-0"
                    style={{ backgroundColor: p.bgPage, borderColor: p.accent }}
                    aria-hidden="true"
                  />
                  <span>{t(labelKey)}</span>
                </button>
              );
            })}
          </div>

          {/* Simulated Viewport Stage */}
          <div
            style={{
              backgroundColor: simPalette.bgPage,
              borderColor: simPalette.borderSubtle,
              color: simPalette.textPrimary,
            }}
            className="flex-1 min-h-[290px] rounded-[var(--radius-control)] border p-3 flex items-center justify-center overflow-hidden relative"
          >
            {previewFrame === 'mobile_drawer' ? (
              <div
                style={{
                  backgroundColor: simPalette.bgSurface,
                  borderColor: simPalette.borderSubtle,
                }}
                className="w-[220px] min-h-[260px] rounded-xl border shadow-lg flex flex-col overflow-hidden"
              >
                <div
                  style={{ borderColor: simPalette.borderSubtle }}
                  className="px-3 py-2 border-b space-y-1.5"
                >
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span>{t('app.name')}</span>
                    <X className="w-3 h-3 opacity-60" aria-hidden="true" />
                  </div>
                  {form.slot === 'mobile_drawer_top' && renderPreviewSprite()}
                </div>
                <div className="p-3 space-y-1.5 text-[11px] flex-1">
                  <div
                    style={{ backgroundColor: simPalette.bgControl }}
                    className="h-5 rounded px-2 flex items-center font-semibold"
                  >
                    {t('layout.nav.home')}
                  </div>
                  <div className="h-5 rounded px-2 flex items-center opacity-75">
                    {t('layout.nav.contentBank')}
                  </div>
                  <div className="h-5 rounded px-2 flex items-center opacity-75">
                    {t('layout.nav.books')}
                  </div>
                </div>
                <div className="mt-auto px-3 pb-3 pt-1">
                  {form.slot !== 'mobile_drawer_top' && renderPreviewSprite()}
                </div>
              </div>
            ) : (
              <div className="w-full h-full flex flex-col gap-2.5">
                {/* Simulated Desktop Header */}
                <div
                  style={{
                    backgroundColor: simPalette.bgSurface,
                    borderColor: simPalette.borderSubtle,
                  }}
                  className="h-8 rounded-md border px-3 flex items-center justify-between text-[11px] font-bold"
                >
                  <span>{t('app.name')}</span>
                  <span
                    style={{ backgroundColor: simPalette.accent }}
                    className="w-10 h-3 rounded-sm opacity-80"
                    aria-hidden="true"
                  />
                </div>

                {/* Simulated Hero / Banner / Card Region */}
                <div
                  style={{
                    backgroundColor: simPalette.bgSurface,
                    borderColor: simPalette.borderSubtle,
                  }}
                  className="flex-1 rounded-md border p-3 flex flex-col justify-between relative overflow-hidden"
                >
                  <div className="space-y-1">
                    <span
                      style={{ color: simPalette.accent }}
                      className="text-[10px] font-bold block"
                    >
                      {t(getSlotLabelKey(form.slot))}
                    </span>
                    <div
                      style={{ backgroundColor: simPalette.bgControl }}
                      className="h-2.5 w-2/3 rounded"
                    />
                  </div>
                  <div className="my-2">{renderPreviewSprite()}</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[1, 2, 3].map((idx) => (
                      <div
                        key={idx}
                        style={{
                          backgroundColor: simPalette.bgControl,
                          borderColor: simPalette.borderSubtle,
                        }}
                        className="h-8 rounded border"
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </form>

      {/* Registered Elements List */}
      <div className="space-y-3 pt-4 border-t border-[var(--color-border)]">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[var(--color-text)]">
            {t('admin.visualElements.listTitle')} ({formatNumber(items.length)})
          </h3>
        </div>

        {isLoading ? (
          <p className="text-xs text-[var(--color-muted)] py-4">
            {t('admin.visualElements.loading')}
          </p>
        ) : items.length === 0 ? (
          <div className="rounded-[var(--radius-control)] border border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface-alt)] p-6 text-center text-xs text-[var(--color-muted)]">
            {t('admin.visualElements.emptyList')}
          </div>
        ) : (
          <div className="space-y-2.5">
            {items.map((record, index) => (
              <div
                key={record.id}
                className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] p-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <RecordThumbnail element={record} />
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[var(--color-text)] truncate">
                        {record.title}
                      </span>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-[var(--radius-control)] ${
                          record.isActive
                            ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)]'
                            : 'bg-[var(--color-surface)] text-[var(--color-muted)] border border-[var(--color-border)]'
                        }`}
                      >
                        {record.isActive
                          ? t('admin.visualElements.status.active')
                          : t('admin.visualElements.status.inactive')}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--color-muted)] flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums-strict">
                      <span>{t(getSlotLabelKey(record.slot))}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {record.displayMode === 'banner'
                          ? t('admin.visualElements.mode.banner')
                          : t('admin.visualElements.mode.sticker')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {record.width}×{record.height} ({Math.max(1, Math.round(record.sizeBytes / 1024))} KB)
                      </span>
                    </p>
                  </div>
                </div>

                {/* Row Actions: Reorder, Toggle Active, Edit, Delete */}
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => void handleReorder(record.id, 'up')}
                    aria-label={t('admin.visualElements.action.moveUp')}
                    className="inline-flex items-center justify-center w-8 h-8 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] disabled:opacity-40 hover:border-[var(--color-primary)]"
                  >
                    <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={index === items.length - 1}
                    onClick={() => void handleReorder(record.id, 'down')}
                    aria-label={t('admin.visualElements.action.moveDown')}
                    className="inline-flex items-center justify-center w-8 h-8 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] disabled:opacity-40 hover:border-[var(--color-primary)]"
                  >
                    <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleActive(record)}
                    aria-label={
                      record.isActive
                        ? t('admin.visualElements.action.deactivate')
                        : t('admin.visualElements.action.activate')
                    }
                    className="inline-flex items-center justify-center w-8 h-8 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:border-[var(--color-primary)]"
                  >
                    {record.isActive ? (
                      <Eye className="w-3.5 h-3.5 text-[var(--color-primary)]" aria-hidden="true" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5 text-[var(--color-muted)]" aria-hidden="true" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStartEdit(record)}
                    aria-label={t('admin.visualElements.action.edit')}
                    className="inline-flex items-center justify-center w-8 h-8 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:border-[var(--color-primary)]"
                  >
                    <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  {confirmDeleteId === record.id ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleDelete(record.id)}
                        className="inline-flex items-center gap-1 h-8 px-2.5 text-[11px] font-semibold rounded-[var(--radius-control)] bg-[var(--color-danger)] text-[var(--color-on-danger)] hover:bg-[var(--color-danger-hover)] transition-colors"
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{t('admin.visualElements.action.confirmDelete')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        aria-label={t('admin.visualElements.cancelEditButton')}
                        className="inline-flex items-center justify-center w-8 h-8 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(record.id)}
                      aria-label={t('admin.visualElements.action.delete')}
                      className="inline-flex items-center justify-center w-8 h-8 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-error-text)] hover:border-[var(--color-error-border)] transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export default AdminVisualElementsManager;
