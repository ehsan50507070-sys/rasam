import { ExternalLink, FileUp, Send, Trash2, UploadCloud } from 'lucide-react';
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { USER_SUBMISSION_ALLOWED_EXTENSIONS } from '../../../core/services/audienceParticipationService';
import { useAuth } from '../../auth/AuthContext';
import { OfficialChannelIcon } from '../OfficialChannelIcon';
import { Alert, Button, FormField } from '../ui';
import type { ResourceKey } from '../../resources/fa';
import { formatNumber } from '../../resources/formatters';
import { t } from '../../resources/i18n';
import { appContainer } from '../../services/appContainer';

export interface SubmitContentTabProps {
  adminEitaaUrl: string;
}

function formatFileSizeKb(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${formatNumber((bytes / (1024 * 1024)).toFixed(1))} MB`;
  }
  return `${formatNumber(Math.max(1, Math.round(bytes / 1024)))} KB`;
}

export function SubmitContentTab({ adminEitaaUrl }: SubmitContentTabProps) {
  const { currentUser } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [sourceOrProducer, setSourceOrProducer] = useState('');
  const [suggestedTopic, setSuggestedTopic] = useState('');
  const [suggestedAgeKey, setSuggestedAgeKey] = useState('youth');
  const [link, setLink] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [submitterName, setSubmitterName] = useState(
    () => currentUser?.displayName ?? '',
  );
  const [contactInfo, setContactInfo] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const acceptAttr = USER_SUBMISSION_ALLOWED_EXTENSIONS.map(
    (ext) => `.${ext}`,
  ).join(',');

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    setSelectedFile(file);
    setErrorMsg(null);
  };

  const handleClearFile = () => {
    setSelectedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }

    setErrorMsg(null);
    setSuccessMsg(null);

    if (!link.trim() && !selectedFile) {
      setErrorMsg(t('participation.submit.error.linkOrFileRequired'));
      return;
    }

    setIsSubmitting(true);
    try {
      let filePayload: { originalFileName: string; bytes: Uint8Array } | null =
        null;
      if (selectedFile) {
        const buffer = await selectedFile.arrayBuffer();
        filePayload = {
          originalFileName: selectedFile.name,
          bytes: new Uint8Array(buffer),
        };
      }

      const res =
        await appContainer.audienceParticipationService.submitUserContentAsync(
          currentUser,
          {
            title,
            description,
            sourceOrProducer,
            suggestedTopic,
            suggestedAgeKey,
            link: link.trim() || null,
            file: filePayload,
            submitterName,
            contactInfo,
          },
        );

      if (!res.ok) {
        setErrorMsg(
          t(
            (res.messageKey ??
              'participation.submit.error.titleInvalid') as ResourceKey,
          ),
        );
        return;
      }

      setTitle('');
      setDescription('');
      setSourceOrProducer('');
      setSuggestedTopic('');
      setSuggestedAgeKey('youth');
      setLink('');
      handleClearFile();
      setContactInfo('');
      setSuccessMsg(t('participation.submit.success'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)] flex items-center gap-2">
            <UploadCloud
              className="w-5 h-5 text-[var(--color-primary)] shrink-0"
              aria-hidden="true"
            />
            <span>{t('participation.submit.title')}</span>
          </h2>
          <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
            {t('participation.submit.subtitle')}
          </p>
        </div>

        {errorMsg && (
          <Alert
            variant="error"
            message={errorMsg}
            onDismiss={() => setErrorMsg(null)}
          />
        )}
        {successMsg && (
          <Alert
            variant="success"
            message={successMsg}
            onDismiss={() => setSuccessMsg(null)}
          />
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField
              id="participation-submit-title"
              label={t('participation.submit.field.title')}
              value={title}
              onChange={(v) => {
                setTitle(v);
                setErrorMsg(null);
              }}
              placeholder={t('participation.submit.field.titlePlaceholder')}
              required
              disabled={isSubmitting}
            />

            <FormField
              id="participation-submit-age"
              label={t('participation.submit.field.ageGroup')}
              kind="select"
              value={suggestedAgeKey}
              onChange={setSuggestedAgeKey}
              disabled={isSubmitting}
              options={[
                { value: 'child', label: t('participation.age.child') },
                { value: 'teen', label: t('participation.age.teen') },
                { value: 'youth', label: t('participation.age.youth') },
              ]}
            />

            <FormField
              id="participation-submit-topic"
              label={t('participation.submit.field.topic')}
              value={suggestedTopic}
              onChange={setSuggestedTopic}
              placeholder={t('participation.submit.field.topicPlaceholder')}
              disabled={isSubmitting}
            />

            <FormField
              id="participation-submit-source"
              label={t('participation.submit.field.source')}
              value={sourceOrProducer}
              onChange={setSourceOrProducer}
              placeholder={t('participation.submit.field.sourcePlaceholder')}
              disabled={isSubmitting}
            />
          </div>

          <FormField
            id="participation-submit-desc"
            label={t('participation.submit.field.description')}
            kind="textarea"
            rows={3}
            value={description}
            onChange={setDescription}
            placeholder={t('participation.submit.field.descriptionPlaceholder')}
            disabled={isSubmitting}
          />

          <div className="p-4 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="participation-submit-link"
                className="block text-sm font-medium text-[var(--color-text)]"
              >
                {t('participation.submit.field.link')}
              </label>
              <input
                id="participation-submit-link"
                type="url"
                dir="ltr"
                value={link}
                onChange={(e) => {
                  setLink(e.target.value);
                  setErrorMsg(null);
                }}
                placeholder={t('participation.submit.field.linkPlaceholder')}
                disabled={isSubmitting}
                className="w-full min-h-[42px] rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] placeholder:text-[var(--color-muted)] border border-[var(--color-border-strong)] px-3.5 py-2 text-sm text-left focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-primary)]"
              />
            </div>

            <div className="space-y-2">
              <label
                htmlFor="participation-submit-file"
                className="block text-sm font-medium text-[var(--color-text)]"
              >
                {t('participation.submit.field.file')}
              </label>

              <div className="flex flex-wrap items-center gap-3">
                <input
                  ref={fileInputRef}
                  id="participation-submit-file"
                  type="file"
                  accept={acceptAttr}
                  onChange={handleFileChange}
                  disabled={isSubmitting}
                  className="hidden"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isSubmitting}
                  startIcon={<FileUp className="w-4 h-4" />}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {t('participation.submit.field.chooseFile')}
                </Button>

                {selectedFile && (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] border border-[var(--color-border)] text-xs text-[var(--color-text)]">
                    <span className="font-medium truncate max-w-[200px]">
                      {selectedFile.name}
                    </span>
                    <span className="text-[var(--color-muted)] tabular-nums-strict">
                      ({formatFileSizeKb(selectedFile.size)})
                    </span>
                    <button
                      type="button"
                      onClick={handleClearFile}
                      aria-label={t('participation.submit.field.removeFile')}
                      className="text-[var(--color-error-text)] hover:opacity-80 p-0.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>

              <p className="text-xs text-[var(--color-muted)]">
                {t('participation.submit.field.fileHint')}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField
              id="participation-submit-name"
              label={t('participation.submit.field.submitterName')}
              value={submitterName}
              onChange={setSubmitterName}
              disabled={isSubmitting}
            />
            <FormField
              id="participation-submit-contact"
              label={t('participation.submit.field.contactInfo')}
              value={contactInfo}
              onChange={setContactInfo}
              placeholder={t('participation.submit.field.contactPlaceholder')}
              disabled={isSubmitting}
            />
          </div>

          <div className="pt-1 flex justify-end">
            <Button
              type="submit"
              variant="primary"
              disabled={isSubmitting}
              startIcon={<Send className="w-4 h-4" />}
            >
              {isSubmitting
                ? t('participation.submit.submittingButton')
                : t('participation.submit.submitButton')}
            </Button>
          </div>
        </form>
      </section>

      {adminEitaaUrl && (
        <aside className="bg-[var(--color-surface)] border border-[var(--color-primary)]/40 rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] flex items-center justify-center shrink-0">
              <OfficialChannelIcon
                platform="eitaa"
                className="w-5 h-5 text-[var(--color-primary)]"
              />
            </div>
            <div className="space-y-1 min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
                {t('participation.eitaaBox.title')}
              </h3>
              <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
                {t('participation.eitaaBox.desc')}
              </p>
            </div>
          </div>

          <a
            href={adminEitaaUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-[var(--radius-control)] bg-[var(--color-primary-button)] text-[var(--color-on-primary)] text-xs sm:text-sm font-semibold hover:opacity-95 transition-opacity shrink-0"
          >
            <OfficialChannelIcon platform="eitaa" className="w-4 h-4 shrink-0" />
            <span>{t('participation.eitaaBox.button')}</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          </a>
        </aside>
      )}
    </div>
  );
}
