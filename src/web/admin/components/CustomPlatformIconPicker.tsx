import { ImagePlus, RotateCcw } from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import type { OfficialChannelPlatform } from '../../../core/services/officialChannelsService';
import { processCustomPlatformIconFileAsync } from '../../../core/services/platformIconService';
import { PlatformIcon } from '../../components/PlatformIcon';
import { Button } from '../../components/ui';
import type { ResourceKey } from '../../resources/fa';
import { t } from '../../resources/i18n';

export interface CustomPlatformIconPickerProps {
  id: string;
  platform: OfficialChannelPlatform;
  value: string;
  onChange: (nextDataUrl: string) => void;
  disabled?: boolean;
}

/**
 * Admin-only optional custom icon uploader with live preview, strict Magic Bytes
 * validation (PNG/WebP/JPEG only, SVG banned), 96x96 canvas downscaling, and reset button.
 */
export function CustomPlatformIconPicker({
  id,
  platform,
  value,
  onChange,
  disabled = false,
}: CustomPlatformIconPickerProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    setErrorMsg(null);
    setIsProcessing(true);
    try {
      const result = await processCustomPlatformIconFileAsync(file);
      if (!result.ok || !result.dataUrl) {
        setErrorMsg(
          t(
            (result.messageKey ??
              'admin.platformIcon.error.invalidImage') as ResourceKey,
          ),
        );
        return;
      }
      onChange(result.dataUrl);
    } finally {
      setIsProcessing(false);
      if (inputRef.current) {
        inputRef.current.value = '';
      }
    }
  };

  const handleReset = () => {
    setErrorMsg(null);
    onChange('');
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  };

  return (
    <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span
            className="inline-flex items-center justify-center w-10 h-10 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] text-[var(--color-primary)] shrink-0 overflow-hidden"
            title={t('admin.platformIcon.previewLabel')}
          >
            <PlatformIcon
              platform={platform}
              customIconDataUrl={value || undefined}
              className="w-6 h-6"
            />
          </span>
          <div className="min-w-0 space-y-0.5">
            <label
              htmlFor={id}
              className="block text-xs sm:text-sm font-medium text-[var(--color-text)]"
            >
              {t('admin.platformIcon.label')}
            </label>
            <p className="text-[11px] text-[var(--color-muted)] leading-relaxed">
              {t('admin.platformIcon.hint')}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={inputRef}
            id={id}
            type="file"
            accept=".png,.webp,.jpg,.jpeg,image/png,image/webp,image/jpeg"
            onChange={(e) => void handleFileChange(e)}
            disabled={disabled || isProcessing}
            className="hidden"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled || isProcessing}
            startIcon={<ImagePlus className="w-3.5 h-3.5" />}
            onClick={() => inputRef.current?.click()}
          >
            {isProcessing
              ? t('admin.platformIcon.processing')
              : t('admin.platformIcon.uploadButton')}
          </Button>

          {value && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled || isProcessing}
              startIcon={<RotateCcw className="w-3.5 h-3.5" />}
              onClick={handleReset}
            >
              {t('admin.platformIcon.resetButton')}
            </Button>
          )}
        </div>
      </div>

      {errorMsg && (
        <p role="alert" className="text-xs font-medium text-[var(--color-error-text)]">
          {errorMsg}
        </p>
      )}
    </div>
  );
}
