import {
  CheckCircle2,
  Download,
  Edit3,
  ExternalLink,
  Play,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type {
  AdminChannelSuggestionRow,
  AdminContentSubmissionRow,
  AdminCulturalVowRow,
  CulturalVowSkillKey,
  CulturalVowWorkflowStatus,
  SubmissionReviewStatus,
} from '../../../core/services/audienceParticipationService';
import type { TrustedChannelItem } from '../../../core/services/extensionSettingsService';
import {
  OFFICIAL_CHANNEL_PLATFORMS,
  type OfficialChannelPlatform,
} from '../../../core/services/officialChannelsService';
import { useAuth } from '../../auth/AuthContext';
import { PlatformIcon } from '../../components/PlatformIcon';
import { Alert, Button, FormField, Tag, type TagVariant } from '../../components/ui';
import type { ResourceKey } from '../../resources/fa';
import {
  formatJalaliDateTimePersian,
  formatNumber,
  toPersianDigits,
} from '../../resources/formatters';
import { t } from '../../resources/i18n';
import { appContainer } from '../../services/appContainer';
import { CustomPlatformIconPicker } from './CustomPlatformIconPicker';

function getReviewStatusVariant(status: SubmissionReviewStatus): TagVariant {
  if (status === 'approved') return 'success';
  if (status === 'rejected') return 'accent';
  return 'warning';
}

function getReviewStatusLabelKey(status: SubmissionReviewStatus): ResourceKey {
  return `admin.participation.status.${status}` as ResourceKey;
}

function getVowStatusVariant(status: CulturalVowWorkflowStatus): TagVariant {
  if (status === 'completed' || status === 'accepted') return 'success';
  if (status === 'in_review') return 'warning';
  return 'neutral';
}

function getVowStatusLabelKey(status: CulturalVowWorkflowStatus): ResourceKey {
  return `admin.participation.vowStatus.${status}` as ResourceKey;
}

function getPlatformLabelKey(platform: OfficialChannelPlatform): ResourceKey {
  return `channels.platform.${platform}` as ResourceKey;
}

function getSkillLabelKey(skill: CulturalVowSkillKey): ResourceKey {
  return `culturalVow.skill.${skill}` as ResourceKey;
}

// ==================== Tab 2: Admin Content Submissions ====================

export function AdminSubmissionsTab() {
  const { currentUser } = useAuth();
  const [rows, setRows] = useState<AdminContentSubmissionRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);
  const [drafts, setDrafts] = useState<
    Record<number, { status: SubmissionReviewStatus; note: string }>
  >({});
  const [previewMedia, setPreviewMedia] = useState<{
    submissionId: number;
    url: string;
    mimeType: string;
    fileName: string;
  } | null>(null);

  const revokePreview = useCallback(() => {
    setPreviewMedia((prev) => {
      if (prev) {
        URL.revokeObjectURL(prev.url);
      }
      return null;
    });
  }, []);

  useEffect(() => {
    return () => {
      revokePreview();
    };
  }, [revokePreview]);

  const loadRows = useCallback(async () => {
    setIsLoading(true);
    try {
      const res =
        await appContainer.audienceParticipationService.listAdminContentSubmissionsAsync(
          currentUser,
        );
      if (res.ok && res.data) {
        setRows(res.data);
        const initialDrafts: Record<
          number,
          { status: SubmissionReviewStatus; note: string }
        > = {};
        for (const r of res.data) {
          initialDrafts[r.id] = {
            status: r.payload.reviewStatus,
            note: r.adminNote ?? '',
          };
        }
        setDrafts(initialDrafts);
      }
    } finally {
      setIsLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    void loadRows();
  }, [loadRows]);

  const handleSave = async (id: number) => {
    const draft = drafts[id];
    if (!draft) return;
    setFeedback(null);
    const res =
      await appContainer.audienceParticipationService.updateContentSubmissionByAdminAsync(
        currentUser,
        id,
        { reviewStatus: draft.status, adminNote: draft.note },
      );
    if (!res.ok) {
      setFeedback({
        variant: 'error',
        message: res.messageKey
          ? t(res.messageKey as ResourceKey)
          : t('admin.forbidden.title'),
      });
      return;
    }
    setFeedback({
      variant: 'success',
      message: t('admin.participation.submissions.saved'),
    });
    await loadRows();
  };

  const handlePreviewOrDownload = async (
    id: number,
    mode: 'preview' | 'download',
  ) => {
    setFeedback(null);
    const res =
      await appContainer.audienceParticipationService.readSubmissionFileByAdminAsync(
        currentUser,
        id,
      );
    if (!res.ok || !res.data) {
      setFeedback({
        variant: 'error',
        message: res.messageKey
          ? t(res.messageKey as ResourceKey)
          : t('admin.participation.error.fileNotFound'),
      });
      return;
    }
    const blob = new Blob([new Uint8Array(res.data.bytes)], {
      type: res.data.mimeType,
    });
    const url = URL.createObjectURL(blob);

    if (mode === 'download') {
      const a = document.createElement('a');
      a.href = url;
      a.download = res.data.fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      return;
    }

    revokePreview();
    setPreviewMedia({
      submissionId: id,
      url,
      mimeType: res.data.mimeType,
      fileName: res.data.fileName,
    });
  };

  const handleDeleteFile = async (id: number) => {
    setFeedback(null);
    if (previewMedia?.submissionId === id) {
      revokePreview();
    }
    const res =
      await appContainer.audienceParticipationService.deleteSubmissionFileByAdminAsync(
        currentUser,
        id,
      );
    if (!res.ok) {
      setFeedback({
        variant: 'error',
        message: res.messageKey
          ? t(res.messageKey as ResourceKey)
          : t('admin.forbidden.title'),
      });
      return;
    }
    setFeedback({
      variant: 'success',
      message: t('admin.participation.submissions.fileDeleted'),
    });
    await loadRows();
  };

  return (
    <div className="space-y-4">
      {feedback && (
        <Alert
          variant={feedback.variant}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      )}

      {previewMedia && (
        <section className="bg-[var(--color-surface)] border border-[var(--color-primary)]/40 rounded-[var(--radius-card)] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs sm:text-sm font-bold text-[var(--color-text)] truncate">
              {previewMedia.fileName}
            </p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              startIcon={<X className="w-4 h-4" />}
              onClick={revokePreview}
            >
              {t('admin.officialChannels.cancelEditButton')}
            </Button>
          </div>
          {previewMedia.mimeType.startsWith('video/') ? (
            <video
              controls
              src={previewMedia.url}
              className="w-full max-h-[380px] rounded-[var(--radius-control)] bg-black"
            />
          ) : previewMedia.mimeType.startsWith('audio/') ? (
            <audio controls src={previewMedia.url} className="w-full" />
          ) : (
            <iframe
              src={previewMedia.url}
              title={previewMedia.fileName}
              className="w-full h-[420px] rounded-[var(--radius-control)] border border-[var(--color-border)]"
            />
          )}
        </section>
      )}

      {isLoading ? (
        <div className="h-28 rounded-[var(--radius-card)] bg-[var(--color-surface)] border border-[var(--color-border)] animate-pulse" />
      ) : rows.length === 0 ? (
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-8 text-center text-sm text-[var(--color-muted)]">
          {t('admin.participation.submissions.empty')}
        </div>
      ) : (
        rows.map((row) => {
          const draft = drafts[row.id] ?? {
            status: row.payload.reviewStatus,
            note: row.adminNote ?? '',
          };
          return (
            <article
              key={row.id}
              className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-4 sm:p-5 space-y-3.5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
                      {row.title}
                    </h3>
                    <Tag
                      label={t(
                        getReviewStatusLabelKey(row.payload.reviewStatus),
                      )}
                      variant={getReviewStatusVariant(row.payload.reviewStatus)}
                    />
                    <Tag
                      label={t(
                        `participation.age.${row.payload.suggestedAgeKey}` as ResourceKey,
                      )}
                      variant="neutral"
                    />
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--color-muted)]">
                    {row.payload.sourceOrProducer && (
                      <span>
                        {t('admin.participation.submissions.sourceLabel')}:{' '}
                        <strong className="text-[var(--color-text)]">
                          {row.payload.sourceOrProducer}
                        </strong>
                      </span>
                    )}
                    {row.payload.suggestedTopic && (
                      <span>
                        {t('admin.participation.submissions.topicLabel')}:{' '}
                        <strong className="text-[var(--color-text)]">
                          {row.payload.suggestedTopic}
                        </strong>
                      </span>
                    )}
                    {row.payload.submitterName && (
                      <span>
                        {t('admin.participation.submissions.submitterLabel')}:{' '}
                        {row.payload.submitterName}
                      </span>
                    )}
                    {row.payload.contactInfo && (
                      <span>
                        {t('admin.participation.submissions.contactLabel')}:{' '}
                        {row.payload.contactInfo}
                      </span>
                    )}
                  </div>
                </div>
                <span className="text-[11px] text-[var(--color-muted)] tabular-nums-strict">
                  {formatJalaliDateTimePersian(row.createdAt)}
                </span>
              </div>

              {row.description && (
                <p className="text-xs sm:text-sm text-[var(--color-text)] leading-relaxed whitespace-pre-wrap">
                  {row.description}
                </p>
              )}

              {/* Link & File Actions */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                {row.link && (
                  <a
                    href={row.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] text-xs font-medium text-[var(--color-primary)] hover:underline"
                  >
                    <span>{t('admin.participation.submissions.openLink')}</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                )}

                {row.payload.fileId ? (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      startIcon={<Play className="w-3.5 h-3.5" />}
                      onClick={() =>
                        void handlePreviewOrDownload(row.id, 'preview')
                      }
                    >
                      {t('admin.participation.submissions.previewFile')}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      startIcon={<Download className="w-3.5 h-3.5" />}
                      onClick={() =>
                        void handlePreviewOrDownload(row.id, 'download')
                      }
                    >
                      {t('admin.participation.submissions.downloadFile')} (
                      {row.payload.fileName})
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      startIcon={<Trash2 className="w-3.5 h-3.5" />}
                      onClick={() => void handleDeleteFile(row.id)}
                    >
                      {t('admin.participation.submissions.deleteFile')}
                    </Button>
                  </>
                ) : (
                  <span className="text-xs text-[var(--color-muted)]">
                    {t('admin.participation.submissions.noFile')}
                  </span>
                )}
              </div>

              {/* Status & Admin Note Controls */}
              <div className="pt-3 border-t border-[var(--color-border)] grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <div className="md:col-span-3">
                  <select
                    value={draft.status}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [row.id]: {
                          ...draft,
                          status: e.target.value as SubmissionReviewStatus,
                        },
                      }))
                    }
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-xs sm:text-sm"
                  >
                    <option value="pending">
                      {t('admin.participation.status.pending')}
                    </option>
                    <option value="approved">
                      {t('admin.participation.status.approved')}
                    </option>
                    <option value="rejected">
                      {t('admin.participation.status.rejected')}
                    </option>
                  </select>
                </div>
                <div className="md:col-span-6">
                  <input
                    type="text"
                    value={draft.note}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [row.id]: { ...draft, note: e.target.value },
                      }))
                    }
                    placeholder={t(
                      'admin.participation.submissions.notePlaceholder',
                    )}
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] placeholder:text-[var(--color-muted)] border border-[var(--color-border-strong)] text-xs sm:text-sm"
                  />
                </div>
                <div className="md:col-span-3 flex justify-end">
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    startIcon={<Save className="w-3.5 h-3.5" />}
                    onClick={() => void handleSave(row.id)}
                  >
                    {t('admin.participation.submissions.saveReview')}
                  </Button>
                </div>
              </div>
            </article>
          );
        })
      )}
    </div>
  );
}

// ==================== Tab 3: Admin User Channel Suggestions ====================

export function AdminChannelSuggestionsTab() {
  const { currentUser } = useAuth();
  const [rows, setRows] = useState<AdminChannelSuggestionRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);
  const [drafts, setDrafts] = useState<
    Record<number, { status: SubmissionReviewStatus; note: string }>
  >({});

  const loadRows = useCallback(async () => {
    setIsLoading(true);
    try {
      const res =
        await appContainer.audienceParticipationService.listAdminChannelSuggestionsAsync(
          currentUser,
        );
      if (res.ok && res.data) {
        setRows(res.data);
        const init: Record<
          number,
          { status: SubmissionReviewStatus; note: string }
        > = {};
        for (const r of res.data) {
          init[r.id] = {
            status: r.payload.reviewStatus,
            note: r.adminNote ?? '',
          };
        }
        setDrafts(init);
      }
    } finally {
      setIsLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    void loadRows();
  }, [loadRows]);

  const handleSave = async (id: number) => {
    const draft = drafts[id];
    if (!draft) return;
    setFeedback(null);
    const res =
      await appContainer.audienceParticipationService.updateChannelSuggestionByAdminAsync(
        currentUser,
        id,
        { reviewStatus: draft.status, adminNote: draft.note },
      );
    if (!res.ok) {
      setFeedback({
        variant: 'error',
        message: res.messageKey
          ? t(res.messageKey as ResourceKey)
          : t('admin.forbidden.title'),
      });
      return;
    }
    setFeedback({
      variant: 'success',
      message: t('admin.participation.suggestions.saved'),
    });
    await loadRows();
  };

  const handlePromote = async (id: number) => {
    setFeedback(null);
    const res =
      await appContainer.audienceParticipationService.approveAndPromoteChannelSuggestionAsync(
        currentUser,
        id,
      );
    if (!res.ok) {
      setFeedback({
        variant: 'error',
        message: res.messageKey
          ? t(res.messageKey as ResourceKey)
          : t('admin.extensions.error.invalidHttpsUrl'),
      });
      return;
    }
    window.dispatchEvent(new CustomEvent('meraj:trusted-channels-changed'));
    setFeedback({
      variant: 'success',
      message: t('admin.participation.suggestions.promotedSuccess'),
    });
    await loadRows();
  };

  return (
    <div className="space-y-4">
      {feedback && (
        <Alert
          variant={feedback.variant}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      )}

      {isLoading ? (
        <div className="h-28 rounded-[var(--radius-card)] bg-[var(--color-surface)] border border-[var(--color-border)] animate-pulse" />
      ) : rows.length === 0 ? (
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-8 text-center text-sm text-[var(--color-muted)]">
          {t('admin.participation.suggestions.empty')}
        </div>
      ) : (
        rows.map((row) => {
          const draft = drafts[row.id] ?? {
            status: row.payload.reviewStatus,
            note: row.adminNote ?? '',
          };
          const isHttps = row.payload.channelLinkOrHandle.startsWith('https://');
          return (
            <article
              key={row.id}
              className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-4 sm:p-5 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="w-9 h-9 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] flex items-center justify-center shrink-0">
                    <PlatformIcon
                      platform={row.payload.platform}
                      className="w-4 h-4 text-[var(--color-primary)]"
                    />
                  </span>
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
                        {row.channelName}
                      </h3>
                      <Tag
                        label={t(getPlatformLabelKey(row.payload.platform))}
                        variant="neutral"
                      />
                      <Tag
                        label={t(
                          getReviewStatusLabelKey(row.payload.reviewStatus),
                        )}
                        variant={getReviewStatusVariant(
                          row.payload.reviewStatus,
                        )}
                      />
                      {row.payload.promotedChannelId && (
                        <Tag
                          label={t(
                            'admin.participation.suggestions.promotedBadge',
                          )}
                          variant="success"
                        />
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--color-muted)]">
                      {isHttps ? (
                        <a
                          href={row.payload.channelLinkOrHandle}
                          target="_blank"
                          rel="noopener noreferrer"
                          dir="ltr"
                          className="font-mono text-[var(--color-primary)] hover:underline inline-flex items-center gap-1"
                        >
                          <span>{row.payload.channelLinkOrHandle}</span>
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      ) : (
                        <code dir="ltr" className="font-mono">
                          {row.payload.channelLinkOrHandle}
                        </code>
                      )}
                      {row.payload.mainTopic && (
                        <span>• {row.payload.mainTopic}</span>
                      )}
                      <span>
                        •{' '}
                        {t(
                          `participation.age.${row.payload.suitableAgeKey}` as ResourceKey,
                        )}
                      </span>
                    </div>
                  </div>
                </div>

                {!row.payload.promotedChannelId && (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    startIcon={<CheckCircle2 className="w-4 h-4" />}
                    onClick={() => void handlePromote(row.id)}
                  >
                    {t('admin.participation.suggestions.promoteButton')}
                  </Button>
                )}
              </div>

              {row.description && (
                <p className="text-xs sm:text-sm text-[var(--color-text)] leading-relaxed whitespace-pre-wrap">
                  {row.description}
                </p>
              )}

              <div className="pt-3 border-t border-[var(--color-border)] grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <div className="md:col-span-3">
                  <select
                    value={draft.status}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [row.id]: {
                          ...draft,
                          status: e.target.value as SubmissionReviewStatus,
                        },
                      }))
                    }
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-xs sm:text-sm"
                  >
                    <option value="pending">
                      {t('admin.participation.status.pending')}
                    </option>
                    <option value="approved">
                      {t('admin.participation.status.approved')}
                    </option>
                    <option value="rejected">
                      {t('admin.participation.status.rejected')}
                    </option>
                  </select>
                </div>
                <div className="md:col-span-6">
                  <input
                    type="text"
                    value={draft.note}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [row.id]: { ...draft, note: e.target.value },
                      }))
                    }
                    placeholder={t(
                      'admin.participation.submissions.notePlaceholder',
                    )}
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] placeholder:text-[var(--color-muted)] border border-[var(--color-border-strong)] text-xs sm:text-sm"
                  />
                </div>
                <div className="md:col-span-3 flex justify-end">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    startIcon={<Save className="w-3.5 h-3.5" />}
                    onClick={() => void handleSave(row.id)}
                  >
                    {t('admin.participation.submissions.saveReview')}
                  </Button>
                </div>
              </div>
            </article>
          );
        })
      )}
    </div>
  );
}

// ==================== Tab 4: Manage Trusted Channels ====================

export function AdminTrustedChannelsTab() {
  const { currentUser } = useAuth();
  const [channels, setChannels] = useState<TrustedChannelItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [platform, setPlatform] = useState<string>('eitaa');
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [topic, setTopic] = useState('');
  const [ageGroupKey, setAgeGroupKey] = useState('all');
  const [description, setDescription] = useState('');
  const [customIconDataUrl, setCustomIconDataUrl] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);

  const loadChannels = useCallback(async () => {
    const res =
      await appContainer.extensionSettingsService.listAdminTrustedChannelsAsync(
        currentUser,
      );
    if (res.ok && res.data) {
      setChannels(res.data);
    }
  }, [currentUser]);

  useEffect(() => {
    void loadChannels();
  }, [loadChannels]);

  const resetForm = () => {
    setEditingId(null);
    setPlatform('eitaa');
    setName('');
    setUrl('');
    setTopic('');
    setAgeGroupKey('all');
    setDescription('');
    setCustomIconDataUrl('');
    setIsActive(true);
  };

  const persist = async (
    nextList: Array<Omit<TrustedChannelItem, 'id' | 'sortOrder'> & { id?: string }>,
    successKey: ResourceKey,
  ) => {
    setIsSaving(true);
    setFeedback(null);
    try {
      const res =
        await appContainer.extensionSettingsService.saveTrustedChannelsAsync(
          currentUser,
          nextList,
        );
      if (!res.ok || !res.data) {
        setFeedback({
          variant: 'error',
          message: res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('admin.extensions.error.invalidHttpsUrl'),
        });
        return false;
      }
      setChannels(res.data);
      window.dispatchEvent(new CustomEvent('meraj:trusted-channels-changed'));
      setFeedback({ variant: 'success', message: t(successKey) });
      return true;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const entry = {
      id: editingId ?? undefined,
      platform: platform as OfficialChannelPlatform,
      name: name.trim(),
      url: url.trim(),
      topic: topic.trim(),
      ageGroupKey: ageGroupKey as TrustedChannelItem['ageGroupKey'],
      description: description.trim(),
      isActive,
      customIconDataUrl: customIconDataUrl || undefined,
    };
    const nextList = editingId
      ? channels.map((c) => (c.id === editingId ? entry : c))
      : [...channels, entry];
    const ok = await persist(nextList, 'admin.trustedChannels.saved');
    if (ok) {
      resetForm();
    }
  };

  const handleEdit = (item: TrustedChannelItem) => {
    setEditingId(item.id);
    setPlatform(item.platform);
    setName(item.name);
    setUrl(item.url);
    setTopic(item.topic);
    setAgeGroupKey(item.ageGroupKey);
    setDescription(item.description);
    setCustomIconDataUrl(item.customIconDataUrl ?? '');
    setIsActive(item.isActive);
  };

  return (
    <div className="space-y-5">
      {feedback && (
        <Alert
          variant={feedback.variant}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      )}

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 space-y-4"
      >
        <h3 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
          {t('admin.trustedChannels.title')}
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <FormField
            id="trusted-ch-name"
            label={t('admin.trustedChannels.field.name')}
            value={name}
            onChange={setName}
            required
          />

          <FormField
            id="trusted-ch-platform"
            label={t('admin.officialChannels.field.platform')}
            kind="select"
            value={platform}
            onChange={setPlatform}
            options={OFFICIAL_CHANNEL_PLATFORMS.map((p) => ({
              value: p,
              label: t(getPlatformLabelKey(p)),
            }))}
          />

          <div className="space-y-1.5">
            <label
              htmlFor="trusted-ch-url"
              className="block text-sm font-medium text-[var(--color-text)]"
            >
              {t('admin.officialChannels.field.url')}
              <span className="text-[var(--color-error-text)] ms-1">*</span>
            </label>
            <input
              id="trusted-ch-url"
              type="url"
              dir="ltr"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://eitaa.com/..."
              required
              className="w-full min-h-[42px] rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] px-3.5 py-2 text-sm text-left"
            />
          </div>

          <FormField
            id="trusted-ch-topic"
            label={t('admin.trustedChannels.field.topic')}
            value={topic}
            onChange={setTopic}
          />

          <FormField
            id="trusted-ch-age"
            label={t('admin.trustedChannels.field.ageGroup')}
            kind="select"
            value={ageGroupKey}
            onChange={setAgeGroupKey}
            options={[
              { value: 'all', label: t('participation.age.all') },
              { value: 'child', label: t('participation.age.child') },
              { value: 'teen', label: t('participation.age.teen') },
              { value: 'youth', label: t('participation.age.youth') },
            ]}
          />

          <div className="flex items-end pb-2">
            <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[var(--color-text)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="w-4 h-4 accent-[var(--color-primary)] rounded"
              />
              <span>{t('admin.trustedChannels.field.isActive')}</span>
            </label>
          </div>
        </div>

        <FormField
          id="trusted-ch-desc"
          label={t('admin.trustedChannels.field.description')}
          kind="textarea"
          rows={2}
          value={description}
          onChange={setDescription}
        />

        <CustomPlatformIconPicker
          id="trusted-ch-custom-icon"
          platform={platform as OfficialChannelPlatform}
          value={customIconDataUrl}
          onChange={setCustomIconDataUrl}
          disabled={isSaving}
        />

        <div className="flex flex-wrap items-center justify-end gap-2">
          {editingId && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={resetForm}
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
            startIcon={
              editingId ? (
                <Save className="w-4 h-4" />
              ) : (
                <Plus className="w-4 h-4" />
              )
            }
          >
            {editingId
              ? t('admin.trustedChannels.saveButton')
              : t('admin.trustedChannels.addButton')}
          </Button>
        </div>
      </form>

      {channels.length === 0 ? (
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-8 text-center text-sm text-[var(--color-muted)]">
          {t('admin.trustedChannels.empty')}
        </div>
      ) : (
        <div className="space-y-3">
          {channels.map((ch) => (
            <article
              key={ch.id}
              className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-4 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <span className="w-9 h-9 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] flex items-center justify-center shrink-0 overflow-hidden">
                  <PlatformIcon
                    platform={ch.platform}
                    customIconDataUrl={ch.customIconDataUrl}
                    className="w-5 h-5 text-[var(--color-primary)]"
                  />
                </span>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[var(--color-text)]">
                      {ch.name}
                    </span>
                    <Tag
                      label={
                        ch.isActive
                          ? t('admin.officialChannels.statusActive')
                          : t('admin.officialChannels.statusInactive')
                      }
                      variant={ch.isActive ? 'success' : 'neutral'}
                    />
                    {ch.topic && <Tag label={ch.topic} variant="primary" />}
                  </div>
                  <a
                    href={ch.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    dir="ltr"
                    className="text-xs font-mono text-[var(--color-primary)] hover:underline block truncate"
                  >
                    {ch.url}
                  </a>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isSaving}
                  onClick={() =>
                    void persist(
                      channels.map((c) =>
                        c.id === ch.id ? { ...c, isActive: !c.isActive } : c,
                      ),
                      'admin.trustedChannels.saved',
                    )
                  }
                >
                  {ch.isActive
                    ? t('admin.officialChannels.action.deactivate')
                    : t('admin.officialChannels.action.activate')}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  startIcon={<Edit3 className="w-3.5 h-3.5" />}
                  onClick={() => handleEdit(ch)}
                >
                  {t('admin.officialChannels.action.edit')}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isSaving}
                  startIcon={<Trash2 className="w-3.5 h-3.5" />}
                  onClick={() =>
                    void persist(
                      channels.filter((c) => c.id !== ch.id),
                      'admin.trustedChannels.deleted',
                    )
                  }
                >
                  {t('admin.officialChannels.action.delete')}
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

// ==================== Tab 5: Admin Cultural Vow ====================

export function AdminCulturalVowTab() {
  const { currentUser } = useAuth();
  const [rows, setRows] = useState<AdminCulturalVowRow[]>([]);
  const [kindFilter, setKindFilter] = useState<
    'all' | 'participation' | 'donation'
  >('all');
  const [isLoading, setIsLoading] = useState(true);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);
  const [drafts, setDrafts] = useState<
    Record<number, { status: CulturalVowWorkflowStatus; note: string }>
  >({});

  const loadRows = useCallback(async () => {
    setIsLoading(true);
    try {
      const res =
        await appContainer.audienceParticipationService.listAdminCulturalVowsAsync(
          currentUser,
        );
      if (res.ok && res.data) {
        setRows(res.data);
        const init: Record<
          number,
          { status: CulturalVowWorkflowStatus; note: string }
        > = {};
        for (const r of res.data) {
          const st =
            r.kind === 'donation'
              ? r.donation?.vowStatus ?? 'new'
              : r.participation?.vowStatus ?? 'new';
          init[r.id] = { status: st, note: r.adminNote ?? '' };
        }
        setDrafts(init);
      }
    } finally {
      setIsLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    void loadRows();
  }, [loadRows]);

  const handleSave = async (id: number) => {
    const draft = drafts[id];
    if (!draft) return;
    setFeedback(null);
    const res =
      await appContainer.audienceParticipationService.updateCulturalVowByAdminAsync(
        currentUser,
        id,
        { vowStatus: draft.status, adminNote: draft.note },
      );
    if (!res.ok) {
      setFeedback({
        variant: 'error',
        message: res.messageKey
          ? t(res.messageKey as ResourceKey)
          : t('admin.forbidden.title'),
      });
      return;
    }
    setFeedback({
      variant: 'success',
      message: t('admin.participation.vow.saved'),
    });
    await loadRows();
  };

  const filteredRows = rows.filter((r) =>
    kindFilter === 'all' ? true : r.kind === kindFilter,
  );

  return (
    <div className="space-y-4">
      {feedback && (
        <Alert
          variant={feedback.variant}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      )}

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['all', 'admin.participation.vow.filterAll'],
            ['participation', 'admin.participation.vow.filterParticipation'],
            ['donation', 'admin.participation.vow.filterDonation'],
          ] as const
        ).map(([val, labelKey]) => (
          <button
            key={val}
            type="button"
            onClick={() => setKindFilter(val)}
            className={`px-3.5 py-1.5 rounded-[var(--radius-control)] text-xs sm:text-sm font-medium border transition-colors ${
              kindFilter === val
                ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                : 'bg-[var(--color-surface)] text-[var(--color-text)] border-[var(--color-border)] hover:bg-[var(--color-surface-alt)]'
            }`}
          >
            {t(labelKey)}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="h-28 rounded-[var(--radius-card)] bg-[var(--color-surface)] border border-[var(--color-border)] animate-pulse" />
      ) : filteredRows.length === 0 ? (
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-8 text-center text-sm text-[var(--color-muted)]">
          {t('admin.participation.vow.empty')}
        </div>
      ) : (
        filteredRows.map((row) => {
          const currentStatus: CulturalVowWorkflowStatus =
            row.kind === 'donation'
              ? row.donation?.vowStatus ?? 'new'
              : row.participation?.vowStatus ?? 'new';
          const draft = drafts[row.id] ?? {
            status: currentStatus,
            note: row.adminNote ?? '',
          };

          return (
            <article
              key={row.id}
              className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-4 sm:p-5 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Tag
                      label={
                        row.kind === 'donation'
                          ? t('admin.participation.vow.kindDonation')
                          : t('admin.participation.vow.kindParticipation')
                      }
                      variant={row.kind === 'donation' ? 'primary' : 'neutral'}
                    />
                    <Tag
                      label={t(getVowStatusLabelKey(currentStatus))}
                      variant={getVowStatusVariant(currentStatus)}
                    />
                    <h3 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
                      {row.kind === 'donation'
                        ? row.donation?.donorName || row.title
                        : row.participation?.fullName || row.title}
                    </h3>
                  </div>

                  {row.kind === 'participation' && row.participation && (
                    <div className="space-y-1.5 text-xs text-[var(--color-muted)]">
                      <p>
                        {t('admin.participation.submissions.contactLabel')}:{' '}
                        <strong className="text-[var(--color-text)]">
                          {row.participation.contactInfo}
                        </strong>
                        {row.participation.availability && (
                          <> • {row.participation.availability}</>
                        )}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {row.participation.skills.map((skill) => (
                          <Tag
                            key={skill}
                            label={t(getSkillLabelKey(skill))}
                            variant="neutral"
                          />
                        ))}
                      </div>
                      {row.participation.notes && (
                        <p className="text-[var(--color-text)] whitespace-pre-wrap pt-1">
                          {row.participation.notes}
                        </p>
                      )}
                    </div>
                  )}

                  {row.kind === 'donation' && row.donation && (
                    <div className="space-y-1 text-xs text-[var(--color-muted)]">
                      <p className="font-semibold text-[var(--color-text)] tabular-nums-strict">
                        {t('admin.participation.vow.amountLabel', {
                          amount: formatNumber(
                            row.donation.amountToman.toLocaleString('en-US'),
                          ),
                        })}{' '}
                        • {t('admin.participation.vow.trackingLabel')}:{' '}
                        <code dir="ltr" className="font-mono">
                          {toPersianDigits(row.donation.trackingCode)}
                        </code>
                      </p>
                      {row.donation.intentionNote && (
                        <p className="text-[var(--color-text)] whitespace-pre-wrap">
                          {row.donation.intentionNote}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <span className="text-[11px] text-[var(--color-muted)] tabular-nums-strict">
                  {formatJalaliDateTimePersian(row.createdAt)}
                </span>
              </div>

              <div className="pt-3 border-t border-[var(--color-border)] grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <div className="md:col-span-3">
                  <select
                    value={draft.status}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [row.id]: {
                          ...draft,
                          status: e.target.value as CulturalVowWorkflowStatus,
                        },
                      }))
                    }
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-xs sm:text-sm"
                  >
                    <option value="new">
                      {t('admin.participation.vowStatus.new')}
                    </option>
                    <option value="in_review">
                      {t('admin.participation.vowStatus.in_review')}
                    </option>
                    <option value="accepted">
                      {t('admin.participation.vowStatus.accepted')}
                    </option>
                    <option value="completed">
                      {t('admin.participation.vowStatus.completed')}
                    </option>
                  </select>
                </div>
                <div className="md:col-span-6">
                  <input
                    type="text"
                    value={draft.note}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [row.id]: { ...draft, note: e.target.value },
                      }))
                    }
                    placeholder={t(
                      'admin.participation.submissions.notePlaceholder',
                    )}
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] placeholder:text-[var(--color-muted)] border border-[var(--color-border-strong)] text-xs sm:text-sm"
                  />
                </div>
                <div className="md:col-span-3 flex justify-end">
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    startIcon={<Save className="w-3.5 h-3.5" />}
                    onClick={() => void handleSave(row.id)}
                  >
                    {t('admin.participation.submissions.saveReview')}
                  </Button>
                </div>
              </div>
            </article>
          );
        })
      )}
    </div>
  );
}
