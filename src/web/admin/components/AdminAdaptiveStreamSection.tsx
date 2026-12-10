import { Link2, Plus, Radio, Trash2, Upload } from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import {
  ContentFileKind,
  FileStorageType,
  type AdaptiveStreamProtocol,
} from '../../../core/domain/content';
import { detectStreamProtocol } from '../../../core/services/adaptiveStreamService';
import type { SaveContentFileInput } from '../../../core/services/contentManagementService';
import { validateExternalUrl } from '../../../core/services/externalLinkService';
import { useAuth } from '../../auth/AuthContext';
import { Alert, Button, FormField, type SelectOption } from '../../components/ui';
import type { ResourceKey } from '../../resources/fa';
import { t } from '../../resources/i18n';
import { appContainer } from '../../services/appContainer';

export interface AdminAdaptiveStreamSectionProps {
  files: SaveContentFileInput[];
  onChangeFiles: (updater: (prev: SaveContentFileInput[]) => SaveContentFileInput[]) => void;
}

export function AdminAdaptiveStreamSection({
  files,
  onChangeFiles,
}: AdminAdaptiveStreamSectionProps) {
  const { currentUser } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [manifestUrl, setManifestUrl] = useState<string>('');
  const [protocolChoice, setProtocolChoice] = useState<'auto' | 'hls' | 'dash'>('auto');
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  const protocolOptions: SelectOption[] = [
    { value: 'auto', label: t('admin.stream.protocolAuto') },
    { value: 'hls', label: 'HLS (.m3u8)' },
    { value: 'dash', label: 'DASH (.mpd)' },
  ];

  const manifestEntries = files
    .map((file, index) => ({ file, index }))
    .filter((entry) => entry.file.kind === ContentFileKind.StreamManifest);

  const handleAddExternalManifest = () => {
    setFeedback(null);
    const check = validateExternalUrl(manifestUrl);
    if (!check.isValid || !check.normalizedUrl) {
      setFeedback({ type: 'error', text: t('admin.stream.error.invalidUrl') });
      return;
    }

    const detected = detectStreamProtocol(check.normalizedUrl);
    const resolvedProtocol: AdaptiveStreamProtocol =
      protocolChoice === 'auto'
        ? detected === 'dash'
          ? 'dash'
          : 'hls'
        : protocolChoice;

    const derivedName =
      check.normalizedUrl.split('/').pop()?.split('?')[0]?.trim() ||
      (resolvedProtocol === 'dash' ? 'manifest.mpd' : 'master.m3u8');

    const mimeType =
      resolvedProtocol === 'dash'
        ? 'application/dash+xml'
        : 'application/vnd.apple.mpegurl';

    onChangeFiles((prev) => [
      ...prev,
      {
        kind: ContentFileKind.StreamManifest,
        storageType: FileStorageType.External,
        storageKey: null,
        externalUrl: check.normalizedUrl,
        originalFileName: derivedName,
        mimeType,
        sizeBytes: null,
        isDownloadable: false,
        sortOrder: prev.length + 1,
        qualityLabel: 'auto',
        streamProtocol: resolvedProtocol,
      },
    ]);

    setManifestUrl('');
    setProtocolChoice('auto');
    setFeedback({ type: 'success', text: t('admin.stream.feedback.added') });
  };

  const handleUploadManifestFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }

    setFeedback(null);
    setIsUploading(true);
    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      const res = await appContainer.contentManagementService.uploadContentFileAsync(
        currentUser,
        {
          bytes,
          originalFileName: file.name,
        },
      );

      if (!res.ok || !res.data) {
        setFeedback({
          type: 'error',
          text: t((res.messageKey as ResourceKey) ?? 'storage.error.generic'),
        });
        return;
      }

      const meta = res.data;
      const detected = detectStreamProtocol(meta.originalFileName, meta.mimeType);
      const resolvedProtocol: AdaptiveStreamProtocol =
        detected === 'dash' ? 'dash' : 'hls';

      onChangeFiles((prev) => [
        ...prev,
        {
          kind: ContentFileKind.StreamManifest,
          storageType: FileStorageType.Local,
          storageKey: meta.storageKey,
          externalUrl: null,
          originalFileName: meta.originalFileName,
          mimeType: meta.mimeType,
          sizeBytes: meta.sizeBytes,
          isDownloadable: false,
          sortOrder: prev.length + 1,
          qualityLabel: 'auto',
          streamProtocol: resolvedProtocol,
        },
      ]);

      setFeedback({ type: 'success', text: t('admin.stream.feedback.added') });
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemoveManifest = (fileIndex: number) => {
    onChangeFiles((prev) =>
      prev
        .filter((_, idx) => idx !== fileIndex)
        .map((item, idx) => ({ ...item, sortOrder: idx + 1 })),
    );
  };

  return (
    <div className="pt-5 border-t border-[var(--color-border)] space-y-4">
      <div className="space-y-1">
        <h3 className="text-sm sm:text-base font-bold text-[var(--color-text)] flex items-center gap-2">
          <Radio className="w-4 h-4 text-[var(--color-primary)] shrink-0" aria-hidden="true" />
          <span>{t('admin.stream.sectionTitle')}</span>
        </h3>
        <p className="text-xs text-[var(--color-muted)] leading-relaxed">
          {t('admin.stream.sectionHint')}
        </p>
      </div>

      {feedback && (
        <Alert
          variant={feedback.type === 'success' ? 'success' : 'error'}
          message={feedback.text}
          onDismiss={() => setFeedback(null)}
        />
      )}

      <div className="p-4 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <FormField
              id="adaptive-stream-url"
              label={t('admin.stream.urlLabel')}
              value={manifestUrl}
              onChange={setManifestUrl}
              placeholder={t('admin.stream.urlPlaceholder')}
            />
          </div>
          <FormField
            id="adaptive-stream-protocol"
            label={t('admin.stream.protocolLabel')}
            kind="select"
            value={protocolChoice}
            onChange={(val) => setProtocolChoice(val as 'auto' | 'hls' | 'dash')}
            options={protocolOptions}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={handleAddExternalManifest}
            startIcon={<Plus className="w-4 h-4" />}
          >
            {t('admin.stream.addUrlButton')}
          </Button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".m3u8,.mpd,application/vnd.apple.mpegurl,application/dash+xml"
            onChange={(e) => void handleUploadManifestFile(e)}
            className="hidden"
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={isUploading}
            onClick={() => fileInputRef.current?.click()}
            startIcon={<Upload className="w-4 h-4" />}
          >
            {isUploading ? t('admin.stream.uploading') : t('admin.stream.uploadButton')}
          </Button>
        </div>
      </div>

      {manifestEntries.length === 0 ? (
        <p className="text-xs text-[var(--color-muted)] py-3 text-center border border-dashed border-[var(--color-border)] rounded-[var(--radius-control)]">
          {t('admin.stream.empty')}
        </p>
      ) : (
        <ul className="divide-y divide-[var(--color-border)] border border-[var(--color-border)] rounded-[var(--radius-control)] bg-[var(--color-surface)]">
          {manifestEntries.map(({ file, index }) => {
            const isExternal = file.storageType === FileStorageType.External;
            const protocol =
              file.streamProtocol ??
              detectStreamProtocol(file.externalUrl || file.originalFileName, file.mimeType);

            return (
              <li
                key={`manifest-${file.storageKey ?? file.externalUrl ?? index}-${index}`}
                className="p-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                    <span className="font-semibold text-[var(--color-primary)] uppercase">
                      {protocol === 'dash' ? 'DASH' : 'HLS'}
                    </span>
                    <span aria-hidden="true" className="text-[var(--color-muted)]">·</span>
                    <span dir="ltr" className="font-mono font-semibold text-[var(--color-text)] truncate max-w-xs">
                      {file.originalFileName}
                    </span>
                    <span aria-hidden="true" className="text-[var(--color-muted)]">·</span>
                    <span className="text-[var(--color-muted)] inline-flex items-center gap-1">
                      <Link2 className="w-3 h-3" aria-hidden="true" />
                      {isExternal
                        ? t('admin.stream.sourceExternal')
                        : t('admin.stream.sourceLocal')}
                    </span>
                  </div>
                  {(file.externalUrl || file.storageKey) && (
                    <p dir="ltr" className="text-xs font-mono text-[var(--color-muted)] truncate max-w-md">
                      {file.externalUrl ?? file.storageKey}
                    </p>
                  )}
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="danger"
                  onClick={() => handleRemoveManifest(index)}
                  startIcon={<Trash2 className="w-3.5 h-3.5" />}
                >
                  {t('admin.stream.removeButton')}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
