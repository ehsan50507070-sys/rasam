import { Radio, Send } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  CHANNEL_AGE_GROUP_KEYS,
  type ChannelAgeGroupKey,
} from '../../../core/services/extensionSettingsService';
import {
  OFFICIAL_CHANNEL_PLATFORMS,
  type OfficialChannelPlatform,
} from '../../../core/services/officialChannelsService';
import { useAuth } from '../../auth/AuthContext';
import { Alert, Button, FormField } from '../ui';
import type { ResourceKey } from '../../resources/fa';
import { t } from '../../resources/i18n';
import { appContainer } from '../../services/appContainer';
import { ChannelAgeGroupCheckboxes } from './ChannelAgeGroupCheckboxes';

function getPlatformLabelKey(platform: OfficialChannelPlatform): ResourceKey {
  return `channels.platform.${platform}` as ResourceKey;
}

export function SuggestChannelTab() {
  const { currentUser } = useAuth();

  const [channelName, setChannelName] = useState('');
  const [platform, setPlatform] = useState<string>('eitaa');
  const [channelLinkOrHandle, setChannelLinkOrHandle] = useState('');
  const [mainTopic, setMainTopic] = useState('');
  const [ageGroups, setAgeGroups] = useState<ChannelAgeGroupKey[]>([
    ...CHANNEL_AGE_GROUP_KEYS,
  ]);
  const [description, setDescription] = useState('');
  const [submitterName, setSubmitterName] = useState(
    () => currentUser?.displayName ?? '',
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [ageError, setAgeError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }

    setErrorMsg(null);
    setAgeError(null);
    setSuccessMsg(null);

    if (ageGroups.length === 0) {
      setAgeError(t('participation.suggestChannel.error.ageGroupsRequired'));
      return;
    }

    setIsSubmitting(true);

    try {
      const res =
        await appContainer.audienceParticipationService.submitChannelSuggestionAsync(
          currentUser,
          {
            channelName,
            platform,
            channelLinkOrHandle,
            mainTopic,
            ageGroups,
            description,
            submitterName,
          },
        );

      if (!res.ok) {
        setErrorMsg(
          t(
            (res.messageKey ??
              'participation.suggestChannel.error.nameInvalid') as ResourceKey,
          ),
        );
        return;
      }

      setChannelName('');
      setPlatform('eitaa');
      setChannelLinkOrHandle('');
      setMainTopic('');
      setAgeGroups([...CHANNEL_AGE_GROUP_KEYS]);
      setDescription('');
      setSuccessMsg(t('participation.suggestChannel.success'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-4">
      <div className="space-y-1">
        <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)] flex items-center gap-2">
          <Radio
            className="w-5 h-5 text-[var(--color-primary)] shrink-0"
            aria-hidden="true"
          />
          <span>{t('participation.suggestChannel.title')}</span>
        </h2>
        <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
          {t('participation.suggestChannel.subtitle')}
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
            id="suggest-channel-name"
            label={t('participation.suggestChannel.field.name')}
            value={channelName}
            onChange={(v) => {
              setChannelName(v);
              setErrorMsg(null);
            }}
            placeholder={t('participation.suggestChannel.field.namePlaceholder')}
            required
            disabled={isSubmitting}
          />

          <FormField
            id="suggest-channel-platform"
            label={t('participation.suggestChannel.field.platform')}
            kind="select"
            value={platform}
            onChange={setPlatform}
            disabled={isSubmitting}
            options={OFFICIAL_CHANNEL_PLATFORMS.map((key) => ({
              value: key,
              label: t(getPlatformLabelKey(key)),
            }))}
          />

          <div className="space-y-1.5 w-full">
            <label
              htmlFor="suggest-channel-link"
              className="block text-sm font-medium text-[var(--color-text)]"
            >
              {t('participation.suggestChannel.field.linkOrHandle')}
              <span
                className="text-[var(--color-error-text)] ms-1"
                aria-hidden="true"
              >
                *
              </span>
            </label>
            <input
              id="suggest-channel-link"
              type="text"
              dir="ltr"
              value={channelLinkOrHandle}
              onChange={(e) => {
                setChannelLinkOrHandle(e.target.value);
                setErrorMsg(null);
              }}
              placeholder={t(
                'participation.suggestChannel.field.linkPlaceholder',
              )}
              required
              disabled={isSubmitting}
              className="w-full min-h-[42px] rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] placeholder:text-[var(--color-muted)] border border-[var(--color-border-strong)] px-3.5 py-2 text-sm text-left focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-primary)]"
            />
          </div>

          <FormField
            id="suggest-channel-topic"
            label={t('participation.suggestChannel.field.topic')}
            value={mainTopic}
            onChange={setMainTopic}
            placeholder={t('participation.suggestChannel.field.topicPlaceholder')}
            disabled={isSubmitting}
          />

          <FormField
            id="suggest-channel-submitter"
            label={t('participation.suggestChannel.field.submitterName')}
            value={submitterName}
            onChange={setSubmitterName}
            disabled={isSubmitting}
          />
        </div>

        <ChannelAgeGroupCheckboxes
          idPrefix="suggest-channel-age"
          label={t('participation.suggestChannel.field.ageGroup')}
          value={ageGroups}
          onChange={(next) => {
            setAgeGroups(next);
            setAgeError(null);
            setErrorMsg(null);
          }}
          disabled={isSubmitting}
          errorText={ageError}
        />

        <FormField
          id="suggest-channel-description"
          label={t('participation.suggestChannel.field.description')}
          kind="textarea"
          rows={3}
          value={description}
          onChange={setDescription}
          placeholder={t(
            'participation.suggestChannel.field.descriptionPlaceholder',
          )}
          disabled={isSubmitting}
        />

        <div className="pt-1 flex justify-end">
          <Button
            type="submit"
            variant="primary"
            disabled={isSubmitting}
            startIcon={<Send className="w-4 h-4" />}
          >
            {isSubmitting
              ? t('participation.suggestChannel.submittingButton')
              : t('participation.suggestChannel.submitButton')}
          </Button>
        </div>
      </form>
    </section>
  );
}
