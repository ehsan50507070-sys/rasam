import {
  AlertTriangle,
  Captions,
  Check,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  FileText,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  MAX_SUBTITLE_FILE_SIZE_BYTES,
  STANDARD_SUBTITLE_LANGUAGES,
  type SubtitleDetectedEncoding,
  type SubtitleOriginalFormat,
} from '../../../../core/domain/subtitles';
import {
  convertSrtToVtt,
  decodeSubtitleFileBuffer,
  formatSecondsToVttTimestamp,
  getDefaultSubtitleLabel,
  getSubtitleDirection,
  normalizeSubtitleLanguageCode,
  parseVttCues,
  shiftSubtitleTiming,
  validateSubtitleCues,
  type SubtitleValidationIssue,
} from '../../../../core/services/subtitleToolService';
import { Alert, Button, FormField, type SelectOption } from '../../../components/ui';
import type { ResourceKey } from '../../../resources/fa';
import { toPersianDigits } from '../../../resources/formatters';
import { t } from '../../../resources/i18n';
import type { AdminContentSubtitlesSectionProps, SubtitleDraftItem } from './types';

type InputMode = 'upload' | 'paste';

function formatIssueText(issue: SubtitleValidationIssue): string {
  const line = toPersianDigits(issue.lineNumber);
  switch (issue.code) {
    case 'MISSING_WEBVTT_HEADER':
      return t('admin.subtitles44.validation.missingHeader', { line });
    case 'INVALID_TIMESTAMP':
      return t('admin.subtitles44.validation.invalidTimestamp', { line });
    case 'START_AFTER_OR_EQUAL_END':
      return t('admin.subtitles44.validation.startAfterEnd', { line });
    case 'NO_VALID_CUES':
      return t('admin.subtitles44.validation.noValidCues');
    case 'OVERLAPPING_CUES':
      return t('admin.subtitles44.validation.overlappingCues', { line });
    case 'EMPTY_CUE_TEXT':
      return t('admin.subtitles44.validation.emptyCueText', { line });
    default:
      return issue.code;
  }
}

function downloadVttFile(vttContent: string, fileName: string): void {
  const blob = new Blob([vttContent], { type: 'text/vtt;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 500);
}

export function AdminContentSubtitlesSection({
  subtitles,
  onChangeSubtitles,
}: AdminContentSubtitlesSectionProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [inputMode, setInputMode] = useState<InputMode>('upload');
  const [selectedLangOption, setSelectedLangOption] = useState<string>('fa');
  const [customLangCode, setCustomLangCode] = useState<string>('');
  const [trackLabel, setTrackLabel] = useState<string>(getDefaultSubtitleLabel('fa'));
  const [makeDefault, setMakeDefault] = useState<boolean>(subtitles.length === 0);

  // Composer working state (before adding/replacing into list)
  const [draftVtt, setDraftVtt] = useState<string>('');
  const [draftInitialVtt, setDraftInitialVtt] = useState<string>('');
  const [draftFormat, setDraftFormat] = useState<SubtitleOriginalFormat>('vtt');
  const [draftEncoding, setDraftEncoding] = useState<SubtitleDetectedEncoding | undefined>(
    undefined,
  );
  const [draftFileName, setDraftFileName] = useState<string | null>(null);
  const [pasteInput, setPasteInput] = useState<string>('');

  // Duplicate language confirmation banner
  const [duplicateConflictLang, setDuplicateConflictLang] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error' | 'warning';
    text: string;
  } | null>(null);

  // Per-track UI state (inline editing, custom shift input, preview expand)
  const [editingClientKey, setEditingClientKey] = useState<string | null>(null);
  const [editingText, setEditingText] = useState<string>('');
  const [customShiftByKey, setCustomShiftByKey] = useState<Record<string, string>>({});

  const languageOptions: SelectOption[] = useMemo(
    () => [
      ...STANDARD_SUBTITLE_LANGUAGES.map((lang) => ({
        value: lang.code,
        label: `${lang.label} — ${lang.nativeLabel} (${lang.code})`,
      })),
      {
        value: '__custom__',
        label: t('admin.subtitles44.langCustomOption'),
      },
    ],
    [],
  );

  const effectiveLangCode = useMemo(() => {
    if (selectedLangOption === '__custom__') {
      return normalizeSubtitleLanguageCode(customLangCode || 'fa');
    }
    return normalizeSubtitleLanguageCode(selectedLangOption);
  }, [selectedLangOption, customLangCode]);

  const composerValidation = useMemo(
    () => (draftVtt.trim() ? validateSubtitleCues(draftVtt) : null),
    [draftVtt],
  );

  const composerPreviewCues = useMemo(
    () => (draftVtt.trim() ? parseVttCues(draftVtt).slice(0, 4) : []),
    [draftVtt],
  );

  const handleSelectLangOption = (val: string) => {
    setDuplicateConflictLang(null);
    const prevCode =
      selectedLangOption === '__custom__' ? customLangCode : selectedLangOption;
    const prevDefault = getDefaultSubtitleLabel(prevCode);
    setSelectedLangOption(val);
    if (val !== '__custom__') {
      if (!trackLabel.trim() || trackLabel.trim() === prevDefault) {
        setTrackLabel(getDefaultSubtitleLabel(val));
      }
    }
  };

  const handleFileSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }

    setFeedback(null);
    setDuplicateConflictLang(null);

    if (file.size > MAX_SUBTITLE_FILE_SIZE_BYTES) {
      setFeedback({
        variant: 'error',
        text: t('admin.subtitles44.error.fileTooLarge'),
      });
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      const decoded = decodeSubtitleFileBuffer(buffer);
      const isSrt = file.name.toLowerCase().endsWith('.srt') || !decoded.text.trimStart().startsWith('WEBVTT');
      const converted = convertSrtToVtt(decoded.text);
      const validation = validateSubtitleCues(converted);

      setDraftVtt(converted);
      setDraftInitialVtt(converted);
      setDraftFormat(isSrt ? 'srt' : 'vtt');
      setDraftEncoding(decoded.detectedEncoding);
      setDraftFileName(file.name);

      if (!validation.isValid) {
        setFeedback({
          variant: 'warning',
          text: t('admin.subtitles44.feedback.convertedWithErrors'),
        });
      } else {
        setFeedback({
          variant: 'success',
          text: t('admin.subtitles44.feedback.fileReady', {
            encoding: decoded.detectedEncoding.toUpperCase(),
            cues: toPersianDigits(validation.cueCount),
          }),
        });
      }
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      setFeedback({
        variant: 'error',
        text:
          code === 'SUBTITLE_FILE_TOO_LARGE'
            ? t('admin.subtitles44.error.fileTooLarge')
            : t('admin.subtitles44.error.readFailed'),
      });
    }
  };

  const handleConvertPasted = () => {
    setFeedback(null);
    setDuplicateConflictLang(null);
    if (!pasteInput.trim()) {
      setFeedback({
        variant: 'error',
        text: t('admin.subtitles44.error.emptyPaste'),
      });
      return;
    }
    const converted = convertSrtToVtt(pasteInput);
    const validation = validateSubtitleCues(converted);
    setDraftVtt(converted);
    setDraftInitialVtt(converted);
    setDraftFormat('pasted');
    setDraftEncoding('utf-8');
    setDraftFileName(`subtitle-${effectiveLangCode}.vtt`);
    setFeedback({
      variant: validation.isValid ? 'success' : 'warning',
      text: validation.isValid
        ? t('admin.subtitles44.feedback.pasteReady', {
            cues: toPersianDigits(validation.cueCount),
          })
        : t('admin.subtitles44.feedback.convertedWithErrors'),
    });
  };

  const commitDraftTrack = (replaceExisting: boolean) => {
    setFeedback(null);

    if (selectedLangOption === '__custom__' && !customLangCode.trim()) {
      setFeedback({
        variant: 'error',
        text: t('admin.subtitles44.error.customLangRequired'),
      });
      return;
    }

    if (!draftVtt.trim()) {
      setFeedback({
        variant: 'error',
        text: t('admin.subtitles44.error.noSubtitleLoaded'),
      });
      return;
    }

    const validation = validateSubtitleCues(draftVtt);
    if (!validation.isValid) {
      setFeedback({
        variant: 'error',
        text: t('admin.subtitles44.error.invalidVttCannotAdd'),
      });
      return;
    }

    const existingIndex = subtitles.findIndex(
      (item) => normalizeSubtitleLanguageCode(item.languageCode) === effectiveLangCode,
    );

    if (existingIndex !== -1 && !replaceExisting) {
      setDuplicateConflictLang(effectiveLangCode);
      setFeedback({
        variant: 'warning',
        text: t('admin.subtitles44.warning.duplicateLanguage', {
          lang: effectiveLangCode,
        }),
      });
      return;
    }

    const resolvedLabel = trackLabel.trim() || getDefaultSubtitleLabel(effectiveLangCode);
    const direction = getSubtitleDirection(effectiveLangCode);
    const shouldBeDefault =
      makeDefault ||
      subtitles.length === 0 ||
      (existingIndex !== -1 && subtitles[existingIndex].isDefault);

    const nextDraft: SubtitleDraftItem = {
      clientKey:
        existingIndex !== -1
          ? subtitles[existingIndex].clientKey
          : `sub-${effectiveLangCode}-${Date.now()}`,
      id: existingIndex !== -1 ? subtitles[existingIndex].id : undefined,
      languageCode: effectiveLangCode,
      label: resolvedLabel,
      direction,
      isDefault: shouldBeDefault,
      vttContent: draftVtt,
      initialVttContent: draftInitialVtt || draftVtt,
      accumulatedShiftSeconds: 0,
      cueCount: validation.cueCount,
      originalFormat: draftFormat,
      detectedEncoding: draftEncoding,
      originalFileName: draftFileName ?? `subtitle-${effectiveLangCode}.vtt`,
    };

    onChangeSubtitles((prev) => {
      const updated =
        existingIndex !== -1
          ? prev.map((item, idx) => (idx === existingIndex ? nextDraft : item))
          : [...prev, nextDraft];

      if (!shouldBeDefault) {
        return updated;
      }
      return updated.map((item) => ({
        ...item,
        isDefault: item.clientKey === nextDraft.clientKey,
      }));
    });

    setDuplicateConflictLang(null);
    setDraftVtt('');
    setDraftInitialVtt('');
    setPasteInput('');
    setDraftFileName(null);
    setDraftEncoding(undefined);
    setMakeDefault(false);
    setFeedback({
      variant: 'success',
      text:
        existingIndex !== -1
          ? t('admin.subtitles44.feedback.replaced', { label: resolvedLabel })
          : t('admin.subtitles44.feedback.added', { label: resolvedLabel }),
    });
  };

  const handleShiftTrack = (clientKey: string, deltaSeconds: number) => {
    if (!Number.isFinite(deltaSeconds) || deltaSeconds === 0) {
      return;
    }
    onChangeSubtitles((prev) =>
      prev.map((item) => {
        if (item.clientKey !== clientKey) {
          return item;
        }
        const nextAccumulated = Math.round((item.accumulatedShiftSeconds + deltaSeconds) * 1000) / 1000;
        const shiftedVtt = shiftSubtitleTiming(item.initialVttContent, nextAccumulated);
        const validation = validateSubtitleCues(shiftedVtt);
        return {
          ...item,
          vttContent: shiftedVtt,
          accumulatedShiftSeconds: nextAccumulated,
          cueCount: validation.cueCount,
        };
      }),
    );
  };

  const handleResetTrackTiming = (clientKey: string) => {
    onChangeSubtitles((prev) =>
      prev.map((item) => {
        if (item.clientKey !== clientKey) {
          return item;
        }
        const validation = validateSubtitleCues(item.initialVttContent);
        return {
          ...item,
          vttContent: item.initialVttContent,
          accumulatedShiftSeconds: 0,
          cueCount: validation.cueCount,
        };
      }),
    );
  };

  const handleSetDefault = (clientKey: string) => {
    onChangeSubtitles((prev) =>
      prev.map((item) => ({
        ...item,
        isDefault: item.clientKey === clientKey,
      })),
    );
  };

  const handleRemoveTrack = (clientKey: string) => {
    if (editingClientKey === clientKey) {
      setEditingClientKey(null);
      setEditingText('');
    }
    onChangeSubtitles((prev) => prev.filter((item) => item.clientKey !== clientKey));
  };

  const handleStartDirectEdit = (item: SubtitleDraftItem) => {
    setEditingClientKey(item.clientKey);
    setEditingText(item.vttContent);
  };

  const handleSaveDirectEdit = (clientKey: string) => {
    const cleaned = convertSrtToVtt(editingText);
    const validation = validateSubtitleCues(cleaned);
    if (!validation.isValid) {
      setFeedback({
        variant: 'error',
        text: t('admin.subtitles44.error.invalidVttCannotAdd'),
      });
      return;
    }
    onChangeSubtitles((prev) =>
      prev.map((item) =>
        item.clientKey === clientKey
          ? {
              ...item,
              vttContent: cleaned,
              initialVttContent: cleaned,
              accumulatedShiftSeconds: 0,
              cueCount: validation.cueCount,
            }
          : item,
      ),
    );
    setEditingClientKey(null);
    setEditingText('');
    setFeedback({
      variant: 'success',
      text: t('admin.subtitles44.feedback.editedSaved'),
    });
  };

  const composerDirection = getSubtitleDirection(effectiveLangCode);

  return (
    <section className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-6">
      {/* Header */}
      <header className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--color-border)]">
        <div className="space-y-1">
          <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)] flex items-center gap-2">
            <Captions className="w-5 h-5 text-[var(--color-primary)] shrink-0" aria-hidden="true" />
            <span>{t('admin.subtitles44.title')}</span>
          </h2>
          <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
            {t('admin.subtitles44.subtitle')}
          </p>
        </div>

        <div className="text-xs text-[var(--color-muted)] tabular-nums-strict whitespace-nowrap shrink-0">
          {t('admin.subtitles44.trackCountSummary', {
            count: toPersianDigits(subtitles.length),
          })}
        </div>
      </header>

      {feedback && (
        <Alert
          variant={feedback.variant}
          message={feedback.text}
          onDismiss={() => setFeedback(null)}
        />
      )}

      {/* Duplicate language explicit replacement banner */}
      {duplicateConflictLang && (
        <div className="rounded-[var(--radius-control)] border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] p-4 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-[var(--color-warning-text)]">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {t('admin.subtitles44.warning.duplicateLanguageConfirm', {
                lang: duplicateConflictLang,
              })}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              size="sm"
              variant="primary"
              onClick={() => commitDraftTrack(true)}
            >
              {t('admin.subtitles44.action.replaceExisting')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setDuplicateConflictLang(null)}
            >
              {t('common.cancel')}
            </Button>
          </div>
        </div>
      )}

      {/* Add New Subtitle Composer */}
      <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-[var(--color-text)]">
            {t('admin.subtitles44.composerTitle')}
          </h3>

          {/* Input Mode Segmented Toggle */}
          <div
            role="group"
            aria-label={t('admin.subtitles44.inputModeAria')}
            className="inline-flex items-center gap-1 p-1 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)]"
          >
            <button
              type="button"
              aria-pressed={inputMode === 'upload'}
              onClick={() => setInputMode('upload')}
              className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 text-xs font-medium rounded-[var(--radius-control)] transition-colors whitespace-nowrap shrink-0 ${
                inputMode === 'upload'
                  ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)]'
                  : 'text-[var(--color-text)] hover:bg-[var(--color-surface-alt)]'
              }`}
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t('admin.subtitles44.modeUpload')}</span>
            </button>
            <button
              type="button"
              aria-pressed={inputMode === 'paste'}
              onClick={() => setInputMode('paste')}
              className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 text-xs font-medium rounded-[var(--radius-control)] transition-colors whitespace-nowrap shrink-0 ${
                inputMode === 'paste'
                  ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)]'
                  : 'text-[var(--color-text)] hover:bg-[var(--color-surface-alt)]'
              }`}
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t('admin.subtitles44.modePaste')}</span>
            </button>
          </div>
        </div>

        {/* Language, Custom Code & Label */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <FormField
            id="sub44-lang-select"
            label={t('admin.subtitles44.langLabel')}
            kind="select"
            value={selectedLangOption}
            onChange={handleSelectLangOption}
            options={languageOptions}
          />

          {selectedLangOption === '__custom__' && (
            <FormField
              id="sub44-custom-lang"
              label={t('admin.subtitles44.customLangLabel')}
              value={customLangCode}
              onChange={(val) => {
                setDuplicateConflictLang(null);
                setCustomLangCode(val);
              }}
              placeholder={t('admin.subtitles44.customLangPlaceholder')}
            />
          )}

          <FormField
            id="sub44-track-label"
            label={t('admin.subtitles44.displayLabel')}
            value={trackLabel}
            onChange={setTrackLabel}
            placeholder={t('admin.subtitles44.displayLabelPlaceholder')}
          />
        </div>

        <label className="inline-flex items-center gap-2 text-xs sm:text-sm text-[var(--color-text)] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={makeDefault}
            onChange={(e) => setMakeDefault(e.target.checked)}
            className="w-4 h-4 accent-[var(--color-primary)]"
          />
          <span>{t('admin.subtitles44.defaultCheckbox')}</span>
        </label>

        {/* Method A: Upload .srt / .vtt */}
        {inputMode === 'upload' ? (
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <input
              ref={fileInputRef}
              type="file"
              accept=".vtt,.srt,text/vtt,application/x-subrip"
              onChange={(e) => void handleFileSelected(e)}
              className="hidden"
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              startIcon={<Upload className="w-4 h-4" />}
            >
              {t('admin.subtitles44.uploadFileButton')}
            </Button>
            <span className="text-xs text-[var(--color-muted)]">
              {t('admin.subtitles44.uploadHint')}
            </span>
          </div>
        ) : (
          /* Method B: Paste direct SRT/VTT text */
          <div className="space-y-2.5 pt-1">
            <label
              htmlFor="sub44-paste-input"
              className="block text-xs font-semibold text-[var(--color-text)]"
            >
              {t('admin.subtitles44.pasteLabel')}
            </label>
            <textarea
              id="sub44-paste-input"
              rows={5}
              dir="ltr"
              value={pasteInput}
              onChange={(e) => setPasteInput(e.target.value)}
              placeholder={t('admin.subtitles44.pastePlaceholder')}
              className="w-full rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-3 font-mono text-xs text-[var(--color-text)] leading-relaxed"
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleConvertPasted}
            >
              {t('admin.subtitles44.convertAndValidateButton')}
            </Button>
          </div>
        )}

        {/* Composer Validation Summary & Preview */}
        {composerValidation && (
          <div className="pt-4 border-t border-[var(--color-border)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[var(--color-muted)] tabular-nums-strict">
                <span
                  className={`inline-flex items-center gap-1 font-semibold ${
                    composerValidation.isValid
                      ? 'text-[var(--color-success-text)]'
                      : 'text-[var(--color-error-text)]'
                  }`}
                >
                  {composerValidation.isValid ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {composerValidation.isValid
                      ? t('admin.subtitles44.statusValid')
                      : t('admin.subtitles44.statusInvalid')}
                  </span>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {t('admin.subtitles44.cueCountMeta', {
                    count: toPersianDigits(composerValidation.cueCount),
                  })}
                </span>
                <span aria-hidden="true">·</span>
                <span dir="ltr" className="font-mono">
                  {formatSecondsToVttTimestamp(composerValidation.totalDurationSeconds)}
                </span>
                {draftEncoding && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span dir="ltr" className="font-mono uppercase">
                      {draftEncoding}
                    </span>
                  </>
                )}
              </div>

              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={!composerValidation.isValid}
                onClick={() => commitDraftTrack(false)}
              >
                {t('admin.subtitles44.addTrackButton')}
              </Button>
            </div>

            {composerValidation.errors.length > 0 && (
              <ul className="list-disc pr-5 text-xs text-[var(--color-error-text)] space-y-1">
                {composerValidation.errors.slice(0, 5).map((err, i) => (
                  <li key={`err-${i}`}>{formatIssueText(err)}</li>
                ))}
              </ul>
            )}

            {composerValidation.warnings.length > 0 && (
              <ul className="list-disc pr-5 text-xs text-[var(--color-warning-text)] space-y-1">
                {composerValidation.warnings.slice(0, 4).map((warn, i) => (
                  <li key={`warn-${i}`}>{formatIssueText(warn)}</li>
                ))}
              </ul>
            )}

            {composerPreviewCues.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold text-[var(--color-muted)]">
                  {t('admin.subtitles44.previewHeading')}
                </p>
                <div className="divide-y divide-[var(--color-border)] rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)]">
                  {composerPreviewCues.map((cue) => (
                    <div
                      key={`preview-${cue.index}`}
                      className="px-3 py-2 flex flex-col sm:flex-row sm:items-center gap-2 text-xs"
                    >
                      <span
                        dir="ltr"
                        className="font-mono text-[11px] text-[var(--color-muted)] tabular-nums-strict whitespace-nowrap shrink-0"
                      >
                        {cue.startTimestamp} → {cue.endTimestamp}
                      </span>
                      <span
                        dir={composerDirection}
                        className="text-[var(--color-text)] leading-relaxed flex-1 min-w-0"
                      >
                        {cue.text}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Registered Subtitles List */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-[var(--color-text)]">
          {t('admin.subtitles44.listTitle')}
        </h3>

        {subtitles.length === 0 ? (
          <div className="py-8 px-4 text-center border border-dashed border-[var(--color-border)] rounded-[var(--radius-control)] text-xs sm:text-sm text-[var(--color-muted)]">
            {t('admin.subtitles44.emptyList')}
          </div>
        ) : (
          <ul className="divide-y divide-[var(--color-border)] border border-[var(--color-border)] rounded-[var(--radius-control)] bg-[var(--color-surface)]">
            {subtitles.map((item) => {
              const validation = validateSubtitleCues(item.vttContent);
              const previewCues = parseVttCues(item.vttContent).slice(0, 3);
              const isEditing = editingClientKey === item.clientKey;
              const customShiftVal = customShiftByKey[item.clientKey] ?? '';

              return (
                <li key={item.clientKey} className="p-4 space-y-3.5">
                  {/* Row Header */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                        <span className="font-bold text-[var(--color-text)]">{item.label}</span>
                        <span aria-hidden="true" className="text-[var(--color-muted)]">
                          ·
                        </span>
                        <span
                          dir="ltr"
                          className="font-mono text-xs text-[var(--color-primary)] uppercase"
                        >
                          {item.languageCode}
                        </span>
                        <span aria-hidden="true" className="text-[var(--color-muted)]">
                          ·
                        </span>
                        <span className="text-xs text-[var(--color-muted)] uppercase">
                          {item.direction}
                        </span>
                        {item.isDefault && (
                          <>
                            <span aria-hidden="true" className="text-[var(--color-muted)]">
                              ·
                            </span>
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-success-text)]">
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{t('admin.subtitles44.defaultBadge')}</span>
                            </span>
                          </>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--color-muted)] tabular-nums-strict">
                        <span>
                          {t('admin.subtitles44.cueCountMeta', {
                            count: toPersianDigits(validation.cueCount),
                          })}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span dir="ltr" className="font-mono">
                          {formatSecondsToVttTimestamp(validation.totalDurationSeconds)}
                        </span>
                        {item.detectedEncoding && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span dir="ltr" className="font-mono uppercase">
                              {item.detectedEncoding}
                            </span>
                          </>
                        )}
                        {item.accumulatedShiftSeconds !== 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span dir="ltr" className="font-mono text-[var(--color-primary)]">
                              {item.accumulatedShiftSeconds > 0
                                ? `+${item.accumulatedShiftSeconds}s`
                                : `${item.accumulatedShiftSeconds}s`}
                            </span>
                          </>
                        )}
                        {validation.warnings.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[var(--color-warning-text)]">
                              {t('admin.subtitles44.warningCountMeta', {
                                count: toPersianDigits(validation.warnings.length),
                              })}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Primary Track Actions */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        aria-pressed={item.isDefault}
                        onClick={() => handleSetDefault(item.clientKey)}
                        className={`inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 text-xs font-medium rounded-[var(--radius-control)] border transition-colors whitespace-nowrap shrink-0 ${
                          item.isDefault
                            ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                            : 'bg-[var(--color-surface-alt)] text-[var(--color-text)] border-[var(--color-border)] hover:border-[var(--color-border-strong)]'
                        }`}
                      >
                        {item.isDefault && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                        <span>
                          {item.isDefault
                            ? t('admin.subtitles44.defaultBadge')
                            : t('admin.subtitles44.setDefaultButton')}
                        </span>
                      </button>

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          isEditing
                            ? setEditingClientKey(null)
                            : handleStartDirectEdit(item)
                        }
                        startIcon={
                          isEditing ? (
                            <X className="w-3.5 h-3.5" />
                          ) : (
                            <Edit3 className="w-3.5 h-3.5" />
                          )
                        }
                      >
                        {isEditing
                          ? t('common.cancel')
                          : t('admin.subtitles44.editTextButton')}
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          downloadVttFile(
                            item.vttContent,
                            `subtitle-${item.languageCode}.vtt`,
                          )
                        }
                        startIcon={<Download className="w-3.5 h-3.5" />}
                      >
                        {t('admin.subtitles44.downloadVttButton')}
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        variant="danger"
                        onClick={() => handleRemoveTrack(item.clientKey)}
                        startIcon={<Trash2 className="w-3.5 h-3.5" />}
                      >
                        {t('admin.subtitles44.deleteButton')}
                      </Button>
                    </div>
                  </div>

                  {/* Timing Shift Toolbar */}
                  <div className="pt-2.5 border-t border-[var(--color-border)] flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-xs text-[var(--color-muted)] whitespace-nowrap shrink-0">
                      <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{t('admin.subtitles44.shiftLabel')}:</span>
                    </span>

                    {([-1, -0.5, 0.5, 1] as const).map((delta) => (
                      <button
                        key={delta}
                        type="button"
                        dir="ltr"
                        onClick={() => handleShiftTrack(item.clientKey, delta)}
                        className="min-h-[32px] px-2.5 py-1 text-xs font-mono font-medium rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] text-[var(--color-text)] hover:border-[var(--color-primary)] transition-colors tabular-nums-strict whitespace-nowrap shrink-0"
                      >
                        {delta > 0 ? `+${delta}s` : `${delta}s`}
                      </button>
                    ))}

                    <div className="inline-flex items-center gap-1.5">
                      <input
                        type="number"
                        step="0.1"
                        dir="ltr"
                        aria-label={t('admin.subtitles44.customShiftPlaceholder')}
                        placeholder={t('admin.subtitles44.customShiftPlaceholder')}
                        value={customShiftVal}
                        onChange={(e) =>
                          setCustomShiftByKey((prev) => ({
                            ...prev,
                            [item.clientKey]: e.target.value,
                          }))
                        }
                        className="w-24 min-h-[32px] px-2 py-1 text-xs font-mono rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text)] tabular-nums-strict"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          const parsed = Number.parseFloat(customShiftVal);
                          if (Number.isFinite(parsed) && parsed !== 0) {
                            handleShiftTrack(item.clientKey, parsed);
                            setCustomShiftByKey((prev) => ({
                              ...prev,
                              [item.clientKey]: '',
                            }));
                          }
                        }}
                      >
                        {t('admin.subtitles44.applyShiftButton')}
                      </Button>
                    </div>

                    {item.accumulatedShiftSeconds !== 0 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => handleResetTrackTiming(item.clientKey)}
                        startIcon={<RotateCcw className="w-3.5 h-3.5" />}
                      >
                        {t('admin.subtitles44.resetTimingButton')}
                      </Button>
                    )}
                  </div>

                  {/* Direct VTT Text Editor */}
                  {isEditing ? (
                    <div className="space-y-2.5 pt-2">
                      <textarea
                        rows={8}
                        dir="ltr"
                        value={editingText}
                        onChange={(e) => setEditingText(e.target.value)}
                        className="w-full rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface-alt)] p-3 font-mono text-xs text-[var(--color-text)] leading-relaxed"
                      />
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="primary"
                          onClick={() => handleSaveDirectEdit(item.clientKey)}
                        >
                          {t('admin.subtitles44.saveEditedTextButton')}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setEditingClientKey(null)}
                        >
                          {t('common.cancel')}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    previewCues.length > 0 && (
                      <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] divide-y divide-[var(--color-border)]">
                        {previewCues.map((cue) => (
                          <div
                            key={`${item.clientKey}-cue-${cue.index}`}
                            className="px-3 py-1.5 flex flex-col sm:flex-row sm:items-center gap-2 text-xs"
                          >
                            <span
                              dir="ltr"
                              className="font-mono text-[11px] text-[var(--color-muted)] tabular-nums-strict whitespace-nowrap shrink-0"
                            >
                              {cue.startTimestamp} → {cue.endTimestamp}
                            </span>
                            <span
                              dir={item.direction}
                              className="text-[var(--color-text)] truncate flex-1 min-w-0"
                            >
                              {cue.text}
                            </span>
                          </div>
                        ))}
                      </div>
                    )
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Persistence Hint */}
      <p className="text-xs text-[var(--color-muted)] pt-2 border-t border-[var(--color-border)]">
        {t('admin.subtitles44.saveReminder' as ResourceKey)}
      </p>
    </section>
  );
}

export default AdminContentSubtitlesSection;
