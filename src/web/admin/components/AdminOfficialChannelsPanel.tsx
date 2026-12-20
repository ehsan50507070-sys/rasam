import { Edit2, ExternalLink, Plus, Radio, Save, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  OFFICIAL_CHANNEL_PLATFORMS,
  validateOfficialChannelUrl,
  type OfficialChannelItem,
  type OfficialChannelPlatform,
} from '../../../core/services/officialChannelsService';
import { useAuth } from '../../auth/AuthContext';
import { PlatformIcon } from '../../components/PlatformIcon';
import { Alert, Button, FormField, Tag } from '../../components/ui';
import type { ResourceKey } from '../../resources/fa';
import { t } from '../../resources/i18n';
import { appContainer } from '../../services/appContainer';
import { CustomPlatformIconPicker } from './CustomPlatformIconPicker';

function getPlatformLabelKey(platform: OfficialChannelPlatform): ResourceKey {
  return `channels.platform.${platform}` as ResourceKey;
}

export function AdminOfficialChannelsPanel() {
  const { currentUser } = useAuth();
  const [channels, setChannels] = useState<OfficialChannelItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [platform, setPlatform] = useState<OfficialChannelPlatform>('eitaa');
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [customIconDataUrl, setCustomIconDataUrl] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);

  const loadChannels = useCallback(async () => {
    const res = await appContainer.officialChannelsService.listAdminChannelsAsync(currentUser);
    if (res.ok && res.items) {
      setChannels(res.items);
    }
  }, [currentUser]);

  useEffect(() => {
    void loadChannels();
  }, [loadChannels]);

  const resetForm = () => {
    setEditingId(null);
    setPlatform('eitaa');
    setTitle('');
    setUrl('');
    setCustomIconDataUrl('');
    setIsActive(true);
  };

  const persistChannels = async (
    nextList: OfficialChannelItem[],
    successKey: ResourceKey,
  ): Promise<boolean> => {
    setIsSaving(true);
    setFeedback(null);
    try {
      const res = await appContainer.officialChannelsService.saveChannelsAsync(
        currentUser,
        nextList,
      );
      if (!res.ok || !res.items) {
        setFeedback({
          variant: 'error',
          message: res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('admin.officialChannels.error.generic'),
        });
        return false;
      }
      setChannels(res.items);
      window.dispatchEvent(new CustomEvent('meraj:official-channels-changed'));
      setFeedback({
        variant: 'success',
        message: t(successKey),
      });
      return true;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFeedback(null);

    const trimmedTitle = title.trim();
    if (trimmedTitle.length < 2 || trimmedTitle.length > 80) {
      setFeedback({
        variant: 'error',
        message: t('admin.officialChannels.error.invalidTitle'),
      });
      return;
    }

    const urlCheck = validateOfficialChannelUrl(url);
    if (!urlCheck.valid) {
      setFeedback({
        variant: 'error',
        message: t('admin.officialChannels.error.invalidUrl'),
      });
      return;
    }

    const nextList: OfficialChannelItem[] = editingId
      ? channels.map((item) =>
          item.id === editingId
            ? {
                ...item,
                platform,
                title: trimmedTitle,
                url: urlCheck.normalizedUrl,
                isActive,
                customIconDataUrl: customIconDataUrl || undefined,
              }
            : item,
        )
      : [
          ...channels,
          {
            id: '',
            platform,
            title: trimmedTitle,
            url: urlCheck.normalizedUrl,
            isActive,
            sortOrder: channels.length,
            ...(customIconDataUrl ? { customIconDataUrl } : {}),
          },
        ];

    const saved = await persistChannels(nextList, 'admin.officialChannels.feedback.saved');
    if (saved) {
      resetForm();
    }
  };

  const handleStartEdit = (channel: OfficialChannelItem) => {
    setEditingId(channel.id);
    setPlatform(channel.platform);
    setTitle(channel.title);
    setUrl(channel.url);
    setCustomIconDataUrl(channel.customIconDataUrl ?? '');
    setIsActive(channel.isActive);
    setFeedback(null);
  };

  const handleToggleActive = async (channel: OfficialChannelItem) => {
    const nextList = channels.map((item) =>
      item.id === channel.id ? { ...item, isActive: !item.isActive } : item,
    );
    await persistChannels(nextList, 'admin.officialChannels.feedback.saved');
  };

  const handleDelete = async (channelId: string) => {
    const nextList = channels.filter((item) => item.id !== channelId);
    const saved = await persistChannels(nextList, 'admin.officialChannels.feedback.deleted');
    if (saved && editingId === channelId) {
      resetForm();
    }
  };

  return (
    <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-5">
      <div className="space-y-1 pb-4 border-b border-[var(--color-border)]">
        <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)] flex items-center gap-2">
          <Radio className="w-5 h-5 text-[var(--color-primary)] shrink-0" aria-hidden="true" />
          <span>{t('admin.officialChannels.title')}</span>
        </h2>
        <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
          {t('admin.officialChannels.subtitle')}
        </p>
      </div>

      {feedback && (
        <Alert
          variant={feedback.variant}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      )}

      {/* Add / Edit Channel Form */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] p-4 space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <FormField
            id="official-channel-platform"
            label={t('admin.officialChannels.field.platform')}
            kind="select"
            value={platform}
            onChange={(val) => setPlatform(val as OfficialChannelPlatform)}
            options={OFFICIAL_CHANNEL_PLATFORMS.map((key) => ({
              value: key,
              label: t(getPlatformLabelKey(key)),
            }))}
          />

          <FormField
            id="official-channel-title"
            label={t('admin.officialChannels.field.title')}
            value={title}
            onChange={setTitle}
            placeholder={t('admin.officialChannels.field.titlePlaceholder')}
            required
          />

          <div className="space-y-1.5 w-full">
            <label
              htmlFor="official-channel-url"
              className="block text-sm font-medium text-[var(--color-text)]"
            >
              {t('admin.officialChannels.field.url')}
              <span className="text-[var(--color-error-text)] ms-1" aria-hidden="true">
                *
              </span>
            </label>
            <input
              id="official-channel-url"
              type="url"
              dir="ltr"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder={t('admin.officialChannels.field.urlPlaceholder')}
              required
              className="w-full rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] placeholder:text-[var(--color-muted)] border border-[var(--color-border-strong)] hover:border-[var(--color-muted)] transition-colors duration-150 px-3.5 py-2.5 text-sm text-left focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-primary)]"
            />
          </div>
        </div>

        <CustomPlatformIconPicker
          id="official-channel-custom-icon"
          platform={platform}
          value={customIconDataUrl}
          onChange={setCustomIconDataUrl}
          disabled={isSaving}
        />

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[var(--color-text)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="w-4 h-4 accent-[var(--color-primary)] rounded"
            />
            <span>{t('admin.officialChannels.field.isActive')}</span>
          </label>

          <div className="flex flex-wrap items-center gap-2">
            {editingId && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={resetForm}
                disabled={isSaving}
                startIcon={<X className="w-4 h-4" />}
              >
                {t('admin.officialChannels.cancelEditButton')}
              </Button>
            )}
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={isSaving}
              startIcon={editingId ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            >
              {editingId
                ? t('admin.officialChannels.saveChannelButton')
                : t('admin.officialChannels.addButton')}
            </Button>
          </div>
        </div>
      </form>

      {/* Channel List */}
      {channels.length === 0 ? (
        <p className="text-xs sm:text-sm text-[var(--color-muted)] py-3 leading-relaxed">
          {t('admin.officialChannels.empty')}
        </p>
      ) : (
        <ul className="divide-y divide-[var(--color-border)]">
          {channels.map((channel) => (
            <li
              key={channel.id}
              className="py-3 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <span className="inline-flex items-center justify-center w-9 h-9 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] text-[var(--color-primary)] shrink-0 overflow-hidden">
                  <PlatformIcon
                    platform={channel.platform}
                    customIconDataUrl={channel.customIconDataUrl}
                    className="w-5 h-5"
                  />
                </span>
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--color-text)] truncate">
                      {channel.title}
                    </span>
                    <Tag
                      label={t(getPlatformLabelKey(channel.platform))}
                      variant="neutral"
                    />
                    <Tag
                      label={
                        channel.isActive
                          ? t('admin.officialChannels.statusActive')
                          : t('admin.officialChannels.statusInactive')
                      }
                      variant={channel.isActive ? 'success' : 'neutral'}
                    />
                  </div>
                  <a
                    href={channel.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    dir="ltr"
                    className="inline-flex items-center gap-1 text-xs text-[var(--color-muted)] hover:text-[var(--color-primary)] hover:underline break-all"
                  >
                    <span>{channel.url}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                  </a>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isSaving}
                  onClick={() => void handleToggleActive(channel)}
                >
                  {channel.isActive
                    ? t('admin.officialChannels.action.deactivate')
                    : t('admin.officialChannels.action.activate')}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isSaving}
                  onClick={() => handleStartEdit(channel)}
                  startIcon={<Edit2 className="w-3.5 h-3.5" />}
                >
                  {t('admin.officialChannels.action.edit')}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isSaving}
                  onClick={() => void handleDelete(channel.id)}
                  startIcon={<Trash2 className="w-3.5 h-3.5 text-[var(--color-danger)]" />}
                >
                  {t('admin.officialChannels.action.delete')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
