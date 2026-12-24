import {
  AlertTriangle,
  ArrowLeftRight,
  Clock,
  Eye,
  FileText,
  History,
  Link2,
  RotateCcw,
  User as UserIcon,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ContentAggregate } from '../../../core/abstractions/contentRepository';
import {
  CONTENT_LANGUAGE_LABELS,
  ContentStatus,
  type ContentFormat,
  type ContentLanguageCode,
} from '../../../core/domain/content';
import type {
  ContentRevisionEventType,
  ContentRevisionSummary,
} from '../../../core/domain/revisions';
import type { PublishValidationError } from '../../../core/services/contentPublishValidator';
import {
  MAX_CHANGE_NOTE_LENGTH,
  type ContentRevisionComparisonPayload,
  type ContentRevisionDetailPayload,
} from '../../../core/services/contentRevisionService';
import type {
  MetadataChangeField,
  TextDiffResult,
} from '../../../core/services/textDiffService';
import { useAuth } from '../../auth/AuthContext';
import { SanitizedArticleBody } from '../../components/players/SanitizedArticleBody';
import { Alert, Button, Modal, Tag } from '../../components/ui';
import { useLocale } from '../../context/LocaleContext';
import type { ResourceKey } from '../../resources/fa';
import { formatDateTime, formatNumber } from '../../resources/formatters';
import { t } from '../../resources/i18n';
import { appContainer } from '../../services/appContainer';

export interface ContentRevisionHistoryModalProps {
  open: boolean;
  contentId: number;
  contentTitle: string;
  onClose: () => void;
  onRolledBack?: (updatedAggregate: ContentAggregate) => void;
}

type DetailTab = 'preview' | 'compare';

function getStatusBadge(status: ContentStatus): {
  labelKey: ResourceKey;
  variant: 'neutral' | 'success' | 'warning';
} {
  switch (status) {
    case ContentStatus.Published:
      return { labelKey: 'content.status.Published', variant: 'success' };
    case ContentStatus.Archived:
      return { labelKey: 'content.status.Archived', variant: 'warning' };
    case ContentStatus.Draft:
    default:
      return { labelKey: 'content.status.Draft', variant: 'neutral' };
  }
}

function getFormatLabelKey(format: ContentFormat): ResourceKey {
  switch (format) {
    case 'Video':
      return 'content.format.Video';
    case 'Audio':
      return 'content.format.Audio';
    case 'Article':
      return 'content.format.Article';
    case 'Image':
      return 'content.format.Image';
    case 'Pdf':
      return 'content.format.Pdf';
    case 'Presentation':
      return 'content.format.Presentation';
    case 'Book':
      return 'content.format.Book';
    case 'Film':
    default:
      return 'content.format.Film';
  }
}

function getEventBadgeInfo(
  eventType: ContentRevisionEventType,
  restoredFromVersion: number | null,
  lang: 'fa' | 'en',
): { label: string; variant: 'neutral' | 'primary' | 'accent' | 'success' | 'warning' } {
  switch (eventType) {
    case 'created':
      return { label: t('admin.revisions.event.created'), variant: 'primary' };
    case 'published':
      return { label: t('admin.revisions.event.published'), variant: 'success' };
    case 'archived':
      return { label: t('admin.revisions.event.archived'), variant: 'warning' };
    case 'restored_to_draft':
      return { label: t('admin.revisions.event.restoredToDraft'), variant: 'neutral' };
    case 'rollback':
      return {
        label:
          restoredFromVersion !== null
            ? t('admin.revisions.event.rollbackFrom', {
                version: formatNumber(restoredFromVersion, lang),
              })
            : t('admin.revisions.event.rollback'),
        variant: 'primary',
      };
    case 'updated':
    default:
      return { label: t('admin.revisions.event.updated'), variant: 'neutral' };
  }
}

function getMetadataFieldLabel(field: MetadataChangeField): string {
  switch (field) {
    case 'format':
      return t('admin.revisions.meta.format');
    case 'languageCode':
      return t('admin.revisions.meta.languageCode');
    case 'isFeatured':
      return t('admin.revisions.meta.isFeatured');
    case 'readWatchMinutes':
      return t('admin.revisions.meta.readWatchMinutes');
    case 'thumbnailKey':
      return t('admin.revisions.meta.thumbnailKey');
    case 'statusAtSnapshot':
      return t('admin.revisions.meta.statusAtSnapshot');
    case 'sources':
      return t('admin.revisions.meta.sources');
    case 'topicIds':
      return t('admin.revisions.meta.topicIds');
    case 'tagIds':
      return t('admin.revisions.meta.tagIds');
    case 'personIds':
      return t('admin.revisions.meta.personIds');
    case 'ageGroupIds':
      return t('admin.revisions.meta.ageGroupIds');
    default:
      return field;
  }
}

function formatMetadataDisplayValue(
  field: MetadataChangeField,
  rawValue: string,
  lang: 'fa' | 'en',
): string {
  if (field === 'isFeatured') {
    return rawValue === 'true'
      ? t('admin.revisions.common.yes')
      : t('admin.revisions.common.no');
  }
  if (field === 'statusAtSnapshot') {
    const code = Number(rawValue);
    if (code === ContentStatus.Published) return t('content.status.Published');
    if (code === ContentStatus.Archived) return t('content.status.Archived');
    return t('content.status.Draft');
  }
  if (field === 'languageCode') {
    return (
      CONTENT_LANGUAGE_LABELS[rawValue as ContentLanguageCode] ?? rawValue
    );
  }
  if (field === 'format') {
    return t(getFormatLabelKey(rawValue as ContentFormat));
  }
  if (field === 'readWatchMinutes' && rawValue !== '-') {
    return formatNumber(rawValue, lang);
  }
  return rawValue;
}

function InlineDiffBlock({
  title,
  diff,
  lang,
}: {
  title: string;
  diff: TextDiffResult;
  lang: 'fa' | 'en';
}) {
  return (
    <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-bold text-[var(--color-text)]">{title}</h4>
        <div className="flex items-center gap-2 text-[11px] tabular-nums-strict">
          {diff.hasChanges ? (
            <>
              <span className="px-2 py-0.5 rounded bg-[var(--color-success-bg)] text-[var(--color-success-text)] font-semibold">
                +{formatNumber(diff.addedCount, lang)} {t('admin.revisions.diff.added')}
              </span>
              <span className="px-2 py-0.5 rounded bg-[var(--color-error-bg)] text-[var(--color-error-text)] font-semibold">
                -{formatNumber(diff.removedCount, lang)} {t('admin.revisions.diff.removed')}
              </span>
            </>
          ) : (
            <span className="text-[var(--color-muted)]">
              {t('admin.revisions.diff.noChanges')}
            </span>
          )}
        </div>
      </div>

      {diff.segments.length === 0 ? (
        <p className="text-xs text-[var(--color-muted)]">—</p>
      ) : (
        <div className="text-xs sm:text-sm leading-7 whitespace-pre-wrap break-words text-[var(--color-text)] bg-[var(--color-surface-alt)] rounded-[var(--radius-control)] p-3 border border-[var(--color-border)]">
          {diff.segments.map((segment, idx) => {
            if (segment.type === 'added') {
              return (
                <ins
                  key={`add-${idx}`}
                  className="bg-[var(--color-success-bg)] text-[var(--color-success-text)] no-underline rounded px-0.5"
                >
                  {segment.text}
                </ins>
              );
            }
            if (segment.type === 'removed') {
              return (
                <del
                  key={`rem-${idx}`}
                  className="bg-[var(--color-error-bg)] text-[var(--color-error-text)] line-through rounded px-0.5"
                >
                  {segment.text}
                </del>
              );
            }
            return <span key={`eq-${idx}`}>{segment.text}</span>;
          })}
        </div>
      )}
    </div>
  );
}

export function ContentRevisionHistoryModal({
  open,
  contentId,
  contentTitle,
  onClose,
  onRolledBack,
}: ContentRevisionHistoryModalProps) {
  const { currentUser } = useAuth();
  const { language } = useLocale();

  const [summaries, setSummaries] = useState<ContentRevisionSummary[]>([]);
  const [isLoadingList, setIsLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const [selectedRevisionId, setSelectedRevisionId] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<DetailTab>('preview');

  const [detailPayload, setDetailPayload] = useState<ContentRevisionDetailPayload | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);

  const [compareFromId, setCompareFromId] = useState<number | null>(null);
  const [compareToId, setCompareToId] = useState<number | null>(null);
  const [comparisonPayload, setComparisonPayload] =
    useState<ContentRevisionComparisonPayload | null>(null);
  const [isLoadingCompare, setIsLoadingCompare] = useState(false);

  const [isConfirmingRollback, setIsConfirmingRollback] = useState(false);
  const [rollbackNote, setRollbackNote] = useState('');
  const [isRollingBack, setIsRollingBack] = useState(false);
  const [rollbackError, setRollbackError] = useState<string | null>(null);
  const [rollbackValidationErrors, setRollbackValidationErrors] = useState<
    PublishValidationError[]
  >([]);
  const [rollbackSuccessMsg, setRollbackSuccessMsg] = useState<string | null>(null);

  const loadRevisions = useCallback(
    async (preferSelectLatest = true) => {
      if (!open || !contentId) {
        return;
      }
      setIsLoadingList(true);
      setListError(null);
      try {
        const res = await appContainer.contentRevisionService.listRevisionsForContentAsync(
          currentUser,
          contentId,
        );
        if (!res.ok || !res.data) {
          setListError(t((res.messageKey as ResourceKey) ?? 'admin.revisions.error.loadFailed'));
          setSummaries([]);
          setSelectedRevisionId(null);
          return;
        }
        setSummaries(res.data);
        if (res.data.length > 0 && preferSelectLatest) {
          const latest = res.data[0];
          const previous = res.data[1] ?? res.data[0];
          setSelectedRevisionId(latest.id);
          setCompareToId(latest.id);
          setCompareFromId(previous.id);
        } else if (res.data.length === 0) {
          setSelectedRevisionId(null);
          setCompareFromId(null);
          setCompareToId(null);
        }
      } finally {
        setIsLoadingList(false);
      }
    },
    [open, contentId, currentUser],
  );

  useEffect(() => {
    if (open) {
      setActiveTab('preview');
      setIsConfirmingRollback(false);
      setRollbackNote('');
      setRollbackError(null);
      setRollbackValidationErrors([]);
      setRollbackSuccessMsg(null);
      void loadRevisions(true);
    }
  }, [open, contentId, loadRevisions]);

  // Keep compare pair sensible when selecting a revision in timeline
  const handleSelectRevision = (revId: number) => {
    setSelectedRevisionId(revId);
    setIsConfirmingRollback(false);
    setRollbackError(null);
    setRollbackValidationErrors([]);
    setRollbackSuccessMsg(null);

    const idx = summaries.findIndex((s) => s.id === revId);
    if (idx !== -1) {
      const olderNeighbor = summaries[idx + 1];
      if (olderNeighbor) {
        setCompareFromId(olderNeighbor.id);
        setCompareToId(revId);
      } else if (summaries.length >= 2) {
        setCompareFromId(revId);
        setCompareToId(summaries[0].id);
      } else {
        setCompareFromId(revId);
        setCompareToId(revId);
      }
    }
  };

  // Load selected revision detail for Preview tab
  useEffect(() => {
    if (!open || !selectedRevisionId) {
      setDetailPayload(null);
      return;
    }
    let active = true;
    setIsLoadingDetail(true);
    void (async () => {
      try {
        const res = await appContainer.contentRevisionService.getRevisionDetailAsync(
          currentUser,
          contentId,
          selectedRevisionId,
        );
        if (active && res.ok && res.data) {
          setDetailPayload(res.data);
        }
      } finally {
        if (active) setIsLoadingDetail(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [open, contentId, selectedRevisionId, currentUser]);

  // Load comparison when Compare tab is active
  useEffect(() => {
    if (!open || activeTab !== 'compare' || !compareFromId || !compareToId) {
      return;
    }
    let active = true;
    setIsLoadingCompare(true);
    void (async () => {
      try {
        const res = await appContainer.contentRevisionService.compareRevisionsAsync(
          currentUser,
          contentId,
          compareFromId,
          compareToId,
        );
        if (active && res.ok && res.data) {
          setComparisonPayload(res.data);
        }
      } finally {
        if (active) setIsLoadingCompare(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [open, activeTab, contentId, compareFromId, compareToId, currentUser]);

  const latestRevisionId = summaries[0]?.id ?? null;
  const selectedSummary = useMemo(
    () => summaries.find((s) => s.id === selectedRevisionId) ?? null,
    [summaries, selectedRevisionId],
  );
  const canRollbackSelected =
    selectedSummary !== null &&
    selectedSummary.id !== latestRevisionId &&
    !isRollingBack;

  const executeRollback = async (downgradeToDraftIfInvalid: boolean) => {
    if (!selectedSummary) return;
    setIsRollingBack(true);
    setRollbackError(null);
    setRollbackValidationErrors([]);
    setRollbackSuccessMsg(null);
    try {
      const res = await appContainer.contentManagementService.rollbackToRevisionAsync(
        currentUser,
        contentId,
        selectedSummary.id,
        {
          changeNote: rollbackNote.trim() || null,
          downgradeToDraftIfInvalid,
        },
      );

      if (!res.ok || !res.data) {
        if (res.errorCode === 'PUBLISH_VALIDATION_FAILED') {
          setRollbackValidationErrors(res.validationErrors ?? []);
          setRollbackError(t('admin.revisions.rollback.publishValidationBlocked'));
        } else {
          setRollbackError(
            t((res.messageKey as ResourceKey) ?? 'admin.revisions.error.rollbackFailed'),
          );
        }
        return;
      }

      setIsConfirmingRollback(false);
      setRollbackNote('');
      setRollbackValidationErrors([]);
      setRollbackSuccessMsg(
        t('admin.revisions.rollback.success', {
          version: formatNumber(selectedSummary.versionNumber, language),
        }),
      );
      await loadRevisions(true);
      onRolledBack?.(res.data);
    } finally {
      setIsRollingBack(false);
    }
  };

  const totalCompareChanges = useMemo(() => {
    if (!comparisonPayload) return null;
    const { titleDiff, summaryDiff, bodyDiff } = comparisonPayload.comparison;
    return {
      added: titleDiff.addedCount + summaryDiff.addedCount + bodyDiff.addedCount,
      removed: titleDiff.removedCount + summaryDiff.removedCount + bodyDiff.removedCount,
    };
  }, [comparisonPayload]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-5xl"
      title={t('admin.revisions.modalTitle', { title: contentTitle })}
      footer={
        <Button type="button" variant="secondary" size="sm" onClick={onClose}>
          {t('admin.revisions.common.close')}
        </Button>
      }
    >
      <div className="space-y-4">
        {listError && <Alert variant="error" message={listError} />}
        {rollbackSuccessMsg && <Alert variant="success" message={rollbackSuccessMsg} />}

        {isLoadingList ? (
          <div className="py-12 text-center text-sm text-[var(--color-muted)]">
            {t('admin.revisions.loading')}
          </div>
        ) : summaries.length === 0 ? (
          <div className="py-12 text-center space-y-2 rounded-[var(--radius-control)] border border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface-alt)] px-4">
            <History className="w-8 h-8 mx-auto text-[var(--color-muted)] opacity-70" aria-hidden="true" />
            <p className="text-sm font-semibold text-[var(--color-text)]">
              {t('admin.revisions.emptyTitle')}
            </p>
            <p className="text-xs text-[var(--color-muted)] max-w-md mx-auto">
              {t('admin.revisions.emptyHint')}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Timeline pane */}
            <aside className="lg:col-span-4 space-y-2 lg:max-h-[64vh] lg:overflow-y-auto pe-1">
              <div className="flex items-center justify-between text-xs text-[var(--color-muted)] pb-1">
                <span className="font-semibold text-[var(--color-text)]">
                  {t('admin.revisions.timelineHeading')}
                </span>
                <span className="tabular-nums-strict">
                  {t('admin.revisions.countBadge', {
                    count: formatNumber(summaries.length, language),
                  })}
                </span>
              </div>

              <ul className="space-y-2">
                {summaries.map((rev, index) => {
                  const isSelected = rev.id === selectedRevisionId;
                  const isLatest = index === 0;
                  const eventInfo = getEventBadgeInfo(
                    rev.eventType,
                    rev.restoredFromVersion,
                    language,
                  );
                  const statusInfo = getStatusBadge(rev.statusAtSnapshot);

                  return (
                    <li key={rev.id}>
                      <button
                        type="button"
                        onClick={() => handleSelectRevision(rev.id)}
                        className={`w-full text-start rounded-[var(--radius-control)] border p-3 transition-colors space-y-2 ${
                          isSelected
                            ? 'border-[var(--color-primary)] bg-[var(--color-surface-alt)] ring-1 ring-[var(--color-primary)]'
                            : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-border-strong)]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-[var(--color-primary)]/15 text-[var(--color-primary)] tabular-nums-strict">
                              {t('admin.revisions.versionLabel', {
                                version: formatNumber(rev.versionNumber, language),
                              })}
                            </span>
                            {isLatest && (
                              <span className="text-[10px] font-semibold text-[var(--color-success-text)] bg-[var(--color-success-bg)] px-1.5 py-0.5 rounded">
                                {t('admin.revisions.latestBadge')}
                              </span>
                            )}
                          </div>
                          <Tag label={t(statusInfo.labelKey)} variant={statusInfo.variant} />
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <Tag label={eventInfo.label} variant={eventInfo.variant} />
                        </div>

                        <div className="space-y-1 text-[11px] text-[var(--color-muted)]">
                          <div className="flex items-center gap-1.5">
                            <UserIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span className="truncate">{rev.actorDisplayName}</span>
                          </div>
                          <div className="flex items-center gap-1.5 tabular-nums-strict">
                            <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{formatDateTime(rev.createdAt, language)}</span>
                          </div>
                        </div>

                        {rev.changeNote && (
                          <p className="text-xs text-[var(--color-text)] bg-[var(--color-surface)] border border-[var(--color-border)] rounded px-2 py-1.5 leading-relaxed">
                            {rev.changeNote}
                          </p>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </aside>

            {/* Detail & Diff pane */}
            <section className="lg:col-span-8 space-y-4 lg:max-h-[64vh] lg:overflow-y-auto ps-1">
              {/* Tabs + Rollback CTA */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--color-border)]">
                <div className="inline-flex items-center gap-1 bg-[var(--color-surface-alt)] p-1 rounded-[var(--radius-control)] border border-[var(--color-border)]">
                  <button
                    type="button"
                    onClick={() => setActiveTab('preview')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-semibold transition-colors ${
                      activeTab === 'preview'
                        ? 'bg-[var(--color-surface)] text-[var(--color-primary)] shadow-xs'
                        : 'text-[var(--color-muted)] hover:text-[var(--color-text)]'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t('admin.revisions.tab.preview')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('compare')}
                    disabled={summaries.length < 2}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-semibold transition-colors disabled:opacity-45 ${
                      activeTab === 'compare'
                        ? 'bg-[var(--color-surface)] text-[var(--color-primary)] shadow-xs'
                        : 'text-[var(--color-muted)] hover:text-[var(--color-text)]'
                    }`}
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t('admin.revisions.tab.compare')}</span>
                  </button>
                </div>

                {selectedSummary && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={!canRollbackSelected}
                    startIcon={<RotateCcw className="w-3.5 h-3.5" />}
                    onClick={() => {
                      setIsConfirmingRollback((prev) => !prev);
                      setRollbackError(null);
                      setRollbackValidationErrors([]);
                    }}
                  >
                    {t('admin.revisions.rollback.button')}
                  </Button>
                )}
              </div>

              {/* Inline Rollback Confirmation */}
              {isConfirmingRollback && selectedSummary && (
                <div className="rounded-[var(--radius-control)] border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] p-4 space-y-3">
                  <div className="flex items-start gap-2">
                    <AlertTriangle
                      className="w-4 h-4 text-[var(--color-warning-text)] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="space-y-1">
                      <p className="text-xs sm:text-sm font-bold text-[var(--color-text)]">
                        {t('admin.revisions.rollback.confirmTitle', {
                          version: formatNumber(selectedSummary.versionNumber, language),
                        })}
                      </p>
                      <p className="text-xs text-[var(--color-muted)] leading-relaxed">
                        {t('admin.revisions.rollback.safeHint')}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="revision-rollback-note"
                      className="block text-xs font-semibold text-[var(--color-text)]"
                    >
                      {t('admin.revisions.rollback.noteLabel')}
                    </label>
                    <input
                      id="revision-rollback-note"
                      type="text"
                      maxLength={MAX_CHANGE_NOTE_LENGTH}
                      value={rollbackNote}
                      onChange={(e) => setRollbackNote(e.target.value)}
                      placeholder={t('admin.revisions.rollback.notePlaceholder')}
                      className="w-full rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2 text-xs sm:text-sm text-[var(--color-text)]"
                    />
                  </div>

                  {rollbackError && (
                    <div className="space-y-2">
                      <Alert variant="error" message={rollbackError} />
                      {rollbackValidationErrors.length > 0 && (
                        <div className="rounded-[var(--radius-control)] border border-[var(--color-error-border)] bg-[var(--color-error-bg)] px-3 py-2 text-xs text-[var(--color-error-text)]">
                          <ul className="list-disc ps-4 space-y-1">
                            {rollbackValidationErrors.map((err, idx) => (
                              <li key={`${err.code}-${idx}`}>
                                {t(err.messageKey as ResourceKey)}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={isRollingBack}
                      onClick={() => void executeRollback(false)}
                    >
                      {t('admin.revisions.rollback.confirmAction')}
                    </Button>
                    {rollbackValidationErrors.length > 0 && (
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        disabled={isRollingBack}
                        onClick={() => void executeRollback(true)}
                      >
                        {t('admin.revisions.rollback.downgradeToDraftAction')}
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isRollingBack}
                      onClick={() => {
                        setIsConfirmingRollback(false);
                        setRollbackError(null);
                        setRollbackValidationErrors([]);
                      }}
                    >
                      {t('admin.content.common.cancel')}
                    </Button>
                  </div>
                </div>
              )}

              {/* Preview Tab */}
              {activeTab === 'preview' && (
                <>
                  {isLoadingDetail || !detailPayload ? (
                    <div className="py-10 text-center text-xs text-[var(--color-muted)]">
                      {t('admin.revisions.loading')}
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] p-4 space-y-3">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <Tag
                            label={t(getFormatLabelKey(detailPayload.revision.format))}
                            variant="primary"
                          />
                          <Tag
                            label={
                              CONTENT_LANGUAGE_LABELS[
                                detailPayload.revision.languageCode as ContentLanguageCode
                              ] ?? detailPayload.revision.languageCode
                            }
                            variant="neutral"
                          />
                          {detailPayload.revision.isFeatured && (
                            <Tag
                              label={t('admin.revisions.meta.isFeatured')}
                              variant="warning"
                            />
                          )}
                          {detailPayload.revision.readWatchMinutes !== null && (
                            <Tag
                              label={t('admin.revisions.preview.minutes', {
                                count: formatNumber(
                                  detailPayload.revision.readWatchMinutes,
                                  language,
                                ),
                              })}
                              variant="neutral"
                            />
                          )}
                        </div>

                        <h3 className="text-base sm:text-lg font-bold text-[var(--color-text)] leading-snug">
                          {detailPayload.revision.title}
                        </h3>
                        {detailPayload.revision.summary && (
                          <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
                            {detailPayload.revision.summary}
                          </p>
                        )}
                      </div>

                      <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-2">
                        <h4 className="text-xs font-bold text-[var(--color-muted)] flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{t('admin.revisions.preview.bodyHeading')}</span>
                        </h4>
                        {detailPayload.revision.body ? (
                          <SanitizedArticleBody html={detailPayload.revision.body} />
                        ) : (
                          <p className="text-xs text-[var(--color-muted)]">
                            {t('admin.revisions.preview.emptyBody')}
                          </p>
                        )}
                      </div>

                      <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-2">
                        <h4 className="text-xs font-bold text-[var(--color-muted)] flex items-center gap-1.5">
                          <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {t('admin.revisions.preview.sourcesHeading', {
                              count: formatNumber(detailPayload.sources.length, language),
                            })}
                          </span>
                        </h4>
                        {detailPayload.sources.length === 0 ? (
                          <p className="text-xs text-[var(--color-muted)]">
                            {t('admin.revisions.preview.noSources')}
                          </p>
                        ) : (
                          <ul className="space-y-1.5 text-xs">
                            {detailPayload.sources.map((src, idx) => (
                              <li
                                key={`${src.title}-${idx}`}
                                className="rounded bg-[var(--color-surface-alt)] px-2.5 py-2 border border-[var(--color-border)]"
                              >
                                <div className="font-semibold text-[var(--color-text)]">
                                  {src.title}
                                </div>
                                {src.url && (
                                  <div
                                    dir="ltr"
                                    className="font-mono text-[11px] text-[var(--color-muted)] truncate"
                                  >
                                    {src.url}
                                  </div>
                                )}
                                {src.note && (
                                  <div className="text-[11px] text-[var(--color-muted)] mt-0.5">
                                    {src.note}
                                  </div>
                                )}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* Compare / Diff Tab */}
              {activeTab === 'compare' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] p-3">
                    <label className="space-y-1 text-xs">
                      <span className="font-semibold text-[var(--color-text)] block">
                        {t('admin.revisions.compare.fromLabel')}
                      </span>
                      <select
                        value={compareFromId ?? ''}
                        onChange={(e) => setCompareFromId(Number(e.target.value))}
                        className="w-full rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 py-1.5 text-xs text-[var(--color-text)]"
                      >
                        {summaries.map((rev) => (
                          <option key={`from-${rev.id}`} value={rev.id}>
                            {t('admin.revisions.versionOption', {
                              version: formatNumber(rev.versionNumber, language),
                              date: formatDateTime(rev.createdAt, language),
                            })}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="space-y-1 text-xs">
                      <span className="font-semibold text-[var(--color-text)] block">
                        {t('admin.revisions.compare.toLabel')}
                      </span>
                      <select
                        value={compareToId ?? ''}
                        onChange={(e) => setCompareToId(Number(e.target.value))}
                        className="w-full rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 py-1.5 text-xs text-[var(--color-text)]"
                      >
                        {summaries.map((rev) => (
                          <option key={`to-${rev.id}`} value={rev.id}>
                            {t('admin.revisions.versionOption', {
                              version: formatNumber(rev.versionNumber, language),
                              date: formatDateTime(rev.createdAt, language),
                            })}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  {isLoadingCompare || !comparisonPayload ? (
                    <div className="py-10 text-center text-xs text-[var(--color-muted)]">
                      {t('admin.revisions.loading')}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {totalCompareChanges && (
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-1">
                          <div className="flex items-center gap-2 tabular-nums-strict">
                            <span className="px-2.5 py-1 rounded-full bg-[var(--color-success-bg)] text-[var(--color-success-text)] font-bold">
                              +{formatNumber(totalCompareChanges.added, language)}{' '}
                              {t('admin.revisions.diff.added')}
                            </span>
                            <span className="px-2.5 py-1 rounded-full bg-[var(--color-error-bg)] text-[var(--color-error-text)] font-bold">
                              -{formatNumber(totalCompareChanges.removed, language)}{' '}
                              {t('admin.revisions.diff.removed')}
                            </span>
                          </div>
                          <span className="text-[11px] text-[var(--color-muted)]">
                            {comparisonPayload.comparison.bodyDiff.mode === 'line'
                              ? t('admin.revisions.diff.modeLine')
                              : t('admin.revisions.diff.modeWord')}
                          </span>
                        </div>
                      )}

                      <InlineDiffBlock
                        title={t('admin.revisions.diff.fieldTitle')}
                        diff={comparisonPayload.comparison.titleDiff}
                        lang={language}
                      />
                      <InlineDiffBlock
                        title={t('admin.revisions.diff.fieldSummary')}
                        diff={comparisonPayload.comparison.summaryDiff}
                        lang={language}
                      />
                      <InlineDiffBlock
                        title={t('admin.revisions.diff.fieldBody')}
                        diff={comparisonPayload.comparison.bodyDiff}
                        lang={language}
                      />

                      <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5 space-y-2">
                        <h4 className="text-xs font-bold text-[var(--color-text)]">
                          {t('admin.revisions.diff.metadataHeading')}
                        </h4>
                        {comparisonPayload.comparison.metadataChanges.length === 0 ? (
                          <p className="text-xs text-[var(--color-muted)]">
                            {t('admin.revisions.diff.noMetadataChanges')}
                          </p>
                        ) : (
                          <ul className="space-y-1.5 text-xs">
                            {comparisonPayload.comparison.metadataChanges.map((change) => (
                              <li
                                key={change.field}
                                className="flex flex-wrap items-center gap-2 rounded bg-[var(--color-surface-alt)] px-2.5 py-1.5 border border-[var(--color-border)]"
                              >
                                <span className="font-semibold text-[var(--color-text)]">
                                  {getMetadataFieldLabel(change.field)}:
                                </span>
                                <del className="bg-[var(--color-error-bg)] text-[var(--color-error-text)] px-1.5 py-0.5 rounded line-through">
                                  {formatMetadataDisplayValue(
                                    change.field,
                                    change.before,
                                    language,
                                  )}
                                </del>
                                <span className="text-[var(--color-muted)]" aria-hidden="true">
                                  →
                                </span>
                                <ins className="bg-[var(--color-success-bg)] text-[var(--color-success-text)] px-1.5 py-0.5 rounded no-underline font-medium">
                                  {formatMetadataDisplayValue(
                                    change.field,
                                    change.after,
                                    language,
                                  )}
                                </ins>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </Modal>
  );
}

export default ContentRevisionHistoryModal;
