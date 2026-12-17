import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import type { ContentAggregate } from '../../../../core/abstractions/contentRepository';
import {
  CONTENT_FORMATS,
  CONTENT_LANGUAGE_CODES,
  CONTENT_LANGUAGE_LABELS,
  ContentFileKind,
  ContentStatus,
  FileStorageType,
  type AudienceLevel,
  type ContentFormat,
  type ContentImpactTier,
  type ContentLanguageCode,
  type TargetGender,
} from '../../../../core/domain/content';
import { FILM_KINDS, type FilmKind } from '../../../../core/domain/portals';
import type {
  AgeGroup,
  ImpactLevel,
  Person,
  Tag as TagModel,
} from '../../../../core/domain/taxonomy';
import {
  formatDurationSeconds,
  normalizeAudienceLevel,
  normalizeImpactTier,
  normalizeTargetGender,
  resolveImpactLevelIdForTier,
} from '../../../../core/services/contentIdentityService';
import {
  canActorOverrideDuplicate,
  SOURCE_NOTE_MAX_LENGTH,
  type SaveContentFileInput,
  type SaveContentSourceInput,
} from '../../../../core/services/contentManagementService';
import {
  SOURCE_TITLE_MAX_LENGTH,
  type PublishValidationError,
} from '../../../../core/services/contentPublishValidator';
import { validateFileCompatibilityWithContentFormat } from '../../../../core/services/fileValidationService';
import {
  computeFastFileFingerprint,
  type DuplicateCheckResult,
} from '../../../../core/services/duplicateDetectionService';
import { validateExternalUrl } from '../../../../core/services/externalLinkService';
import { isSafeAnchorHref } from '../../../../core/services/htmlSanitizer';
import { generateSlug } from '../../../../core/services/slugService';
import type { SmartImportSuggestions } from '../../../../core/services/smartImportParser';
import { normalizeContentLanguageCode } from '../../../../core/services/subtitleService';
import type { TopicTreeNode } from '../../../../core/services/taxonomyService';
import { useAuth } from '../../../auth/AuthContext';
import type { SelectOption } from '../../../components/ui';
import type { ResourceKey } from '../../../resources/fa';
import { t } from '../../../resources/i18n';
import { navigateToHash } from '../../../router/HashRouter';
import { appContainer } from '../../../services/appContainer';
import { smartImportDraftBridge } from '../../../services/smartImportDraftBridge';
import {
  flattenTopicTree,
  getFormatResourceKey,
  getStatusInfo,
  mapValidationFieldToTab,
  type ContentFormFeedback,
  type FormTabKey,
  type SubtitleDraftItem,
  type UseAdminContentFormResult,
} from './types';

const VIDEO_FILE_EXT_RE = /\.(?:mp4|webm|mkv|mov|m4v|m3u8|mpd)(?:$|\?)/i;

function hasAttachedVideoMedia(files: readonly SaveContentFileInput[]): boolean {
  return files.some((file) => {
    if (file.kind === ContentFileKind.StreamManifest) {
      return true;
    }
    if (file.mimeType && file.mimeType.toLowerCase().startsWith('video/')) {
      return true;
    }
    if (file.originalFileName && VIDEO_FILE_EXT_RE.test(file.originalFileName)) {
      return true;
    }
    if (file.externalUrl) {
      const lowerUrl = file.externalUrl.toLowerCase();
      if (VIDEO_FILE_EXT_RE.test(lowerUrl) || lowerUrl.includes('aparat.com')) {
        return true;
      }
    }
    return false;
  });
}

export interface UseAdminContentFormOptions {
  currentRoute: string;
  contentId?: number;
}

export function useAdminContentForm({
  currentRoute,
  contentId,
}: UseAdminContentFormOptions): UseAdminContentFormResult {
  const { currentUser } = useAuth();
  const [activeTab, setActiveTab] = useState<FormTabKey>('basic');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isPublishing, setIsPublishing] = useState<boolean>(false);
  const [isArchiving, setIsArchiving] = useState<boolean>(false);
  const [isUploadingThumb, setIsUploadingThumb] = useState<boolean>(false);
  const [isUploadingFile, setIsUploadingFile] = useState<boolean>(false);

  // Loaded entity state
  const [editingId, setEditingId] = useState<number | undefined>(contentId);
  const [status, setStatus] = useState<ContentStatus>(ContentStatus.Draft);

  // Taxonomy options
  const [topicTree, setTopicTree] = useState<TopicTreeNode[]>([]);
  const [tags, setTags] = useState<TagModel[]>([]);
  const [persons, setPersons] = useState<Person[]>([]);
  const [impactLevels, setImpactLevels] = useState<ImpactLevel[]>([]);
  const [activeAgeGroups, setActiveAgeGroups] = useState<AgeGroup[]>([]);

  // Form fields
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(Boolean(contentId));
  const [summary, setSummary] = useState('');
  const [format, setFormat] = useState<ContentFormat>('Article');
  const [languageCode, setLanguageCode] = useState<ContentLanguageCode>('fa');
  const [readWatchMinutes, setReadWatchMinutes] = useState('');
  const [isFeatured, setIsFeatured] = useState(false);
  const [thumbnailKey, setThumbnailKey] = useState<string | null>(null);
  const [thumbnailPreviewUrl, setThumbnailPreviewUrl] = useState<string | null>(null);
  const [body, setBody] = useState('');
  const [showBodyPreview, setShowBodyPreview] = useState(false);

  // Stage 42 complete content identity fields
  const [publishedDate, setPublishedDate] = useState('');
  const [durationInput, setDurationInput] = useState('');
  const [productionYear, setProductionYear] = useState('');
  const [speakerName, setSpeakerName] = useState('');
  const [reviewDueDate, setReviewDueDate] = useState('');
  const [impactTier, setImpactTier] = useState<ContentImpactTier>('normal');
  const [targetGender, setTargetGender] = useState<TargetGender>('all');
  const [audienceLevel, setAudienceLevel] = useState<AudienceLevel>('public');
  const [isInternational, setIsInternational] = useState(false);

  // FilmInfo fields (Stage 23, shown when format === 'Film')
  const [filmKind, setFilmKind] = useState<FilmKind>('Film');
  const [filmReleaseYear, setFilmReleaseYear] = useState('');
  const [filmRuntimeMinutes, setFilmRuntimeMinutes] = useState('');
  const [filmAgeRatingNote, setFilmAgeRatingNote] = useState('');
  const [filmIsWeeklyPick, setFilmIsWeeklyPick] = useState(false);

  // BookInfo fields (Stage 24, shown when format === 'Book')
  const [bookAuthor, setBookAuthor] = useState('');
  const [bookPublisher, setBookPublisher] = useState('');
  const [bookPublishYear, setBookPublishYear] = useState('');
  const [bookPages, setBookPages] = useState('');
  const [bookKeyExcerpts, setBookKeyExcerpts] = useState('');
  const [bookStudioNote, setBookStudioNote] = useState('');

  // Collections
  const [files, setFiles] = useState<SaveContentFileInput[]>([]);
  const [subtitles, setSubtitles] = useState<SubtitleDraftItem[]>([]);
  const [sources, setSources] = useState<SaveContentSourceInput[]>([]);
  const [topicIds, setTopicIds] = useState<number[]>([]);
  const [tagIds, setTagIds] = useState<number[]>([]);
  const [personIds, setPersonIds] = useState<number[]>([]);
  const [impactLevelId, setImpactLevelId] = useState<string>('');
  const [ageGroupIds, setAgeGroupIds] = useState<number[]>([]);

  // Tab 1 link modal
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkUrlInput, setLinkUrlInput] = useState('');
  const [linkTextInput, setLinkTextInput] = useState('');
  const [linkModalError, setLinkModalError] = useState<string | null>(null);
  const bodyTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Tab 2 inputs
  const [newFileKind, setNewFileKind] = useState<ContentFileKind>(ContentFileKind.Main);
  const [newLocalDownloadable, setNewLocalDownloadable] = useState<boolean>(true);
  const [externalUrlInput, setExternalUrlInput] = useState('');
  const [externalNameInput, setExternalNameInput] = useState('');
  const localFileInputRef = useRef<HTMLInputElement | null>(null);
  const thumbFileInputRef = useRef<HTMLInputElement | null>(null);

  // Tab 3 source inputs
  const [sourceTitleInput, setSourceTitleInput] = useState('');
  const [sourceUrlInput, setSourceUrlInput] = useState('');
  const [sourceNoteInput, setSourceNoteInput] = useState('');

  // Tab 4 search inputs
  const [tagSearch, setTagSearch] = useState('');
  const [personSearch, setPersonSearch] = useState('');

  // Feedback & validation state
  const [feedback, setFeedback] = useState<ContentFormFeedback | null>(null);
  const [validationErrors, setValidationErrors] = useState<PublishValidationError[]>([]);
  const [archiveModalOpen, setArchiveModalOpen] = useState(false);
  const [changeNote, setChangeNote] = useState('');
  const [revisionCount, setRevisionCount] = useState<number>(0);
  const [revisionHistoryOpen, setRevisionHistoryOpen] = useState(false);
  const [smartImportPrefilled, setSmartImportPrefilled] = useState(false);
  const [remainingSuggestions, setRemainingSuggestions] =
    useState<SmartImportSuggestions | null>(null);

  // Stage 45 duplicate detection & SuperAdmin override state
  const [mediaFingerprints, setMediaFingerprints] = useState<string[]>([]);
  const [duplicateCheck, setDuplicateCheck] = useState<DuplicateCheckResult | null>(null);
  const [isCheckingDuplicate, setIsCheckingDuplicate] = useState(false);
  const [duplicateOverrideConfirmed, setDuplicateOverrideConfirmed] = useState(false);
  const [duplicateOverrideNote, setDuplicateOverrideNote] = useState('');
  const preserveInitialOverrideRef = useRef(false);

  const justCreatedIdRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);
  const thumbnailUrlRef = useRef<string | null>(null);

  const revokeThumbnailUrl = useCallback(() => {
    if (thumbnailUrlRef.current) {
      URL.revokeObjectURL(thumbnailUrlRef.current);
      thumbnailUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      revokeThumbnailUrl();
    };
  }, [revokeThumbnailUrl]);

  const refreshRevisionCount = useCallback(
    async (targetId: number) => {
      const countsRes = await appContainer.contentRevisionService.getRevisionCountsMapAsync(
        currentUser,
        [targetId],
      );
      if (isMountedRef.current && countsRes.ok && countsRes.data) {
        setRevisionCount(countsRes.data[targetId] ?? 0);
      }
    },
    [currentUser],
  );

  const loadThumbnailPreview = useCallback(
    async (key: string | null) => {
      revokeThumbnailUrl();
      if (isMountedRef.current) {
        setThumbnailPreviewUrl(null);
      }
      if (!key) return;
      const res = await appContainer.fileUploadService.openPublicMediaAsync(key);
      if (res.ok && res.bytes && res.metadata) {
        const copy = new Uint8Array(res.bytes.byteLength);
        copy.set(res.bytes);
        const blob = new Blob([copy.buffer], { type: res.metadata.mimeType });
        const url = URL.createObjectURL(blob);
        if (!isMountedRef.current) {
          URL.revokeObjectURL(url);
          return;
        }
        revokeThumbnailUrl();
        thumbnailUrlRef.current = url;
        setThumbnailPreviewUrl(url);
      }
    },
    [revokeThumbnailUrl],
  );

  const loadForm = useCallback(async () => {
    if (contentId !== undefined && justCreatedIdRef.current === contentId) {
      justCreatedIdRef.current = null;
      return;
    }
    setIsLoading(true);
    setFeedback(null);
    setValidationErrors([]);
    try {
      const taxRes = await appContainer.contentManagementService.getTaxonomyOptionsForContent(
        currentUser,
      );
      if (!isMountedRef.current) return;
      const loadedImpactLevels = taxRes.ok && taxRes.data ? taxRes.data.impactLevels : [];
      if (taxRes.ok && taxRes.data) {
        setTopicTree(taxRes.data.topicTree);
        setTags(taxRes.data.tags);
        setPersons(taxRes.data.persons);
        setImpactLevels(taxRes.data.impactLevels);
        setActiveAgeGroups(taxRes.data.activeAgeGroups);
      }

      if (contentId !== undefined) {
        const aggRes = await appContainer.contentManagementService.getContentAggregate(
          currentUser,
          contentId,
        );
        if (!isMountedRef.current) return;
        if (!aggRes.ok || !aggRes.data) {
          setFeedback({
            variant: 'error',
            message: aggRes.messageKey
              ? t(aggRes.messageKey as ResourceKey)
              : t('admin.content.error.notFound'),
          });
          return;
        }

        const agg = aggRes.data;
        setEditingId(agg.item.id);
        setStatus(agg.item.status);
        setTitle(agg.item.title);
        setSlug(agg.item.slug);
        setSlugManuallyEdited(true);
        setSummary(agg.item.summary);
        setFormat(agg.item.format);
        setLanguageCode(normalizeContentLanguageCode(agg.item.languageCode));
        setReadWatchMinutes(
          agg.item.readWatchMinutes !== null ? String(agg.item.readWatchMinutes) : '',
        );
        setIsFeatured(agg.item.isFeatured);
        setThumbnailKey(agg.item.thumbnailKey);
        await loadThumbnailPreview(agg.item.thumbnailKey);
        if (!isMountedRef.current) return;
        setBody(agg.item.body ?? '');

        setSources(
          agg.sources.map((s) => ({
            title: s.title,
            url: s.url ?? '',
            note: s.note ?? '',
            sortOrder: s.sortOrder,
          })),
        );
        setFiles(
          agg.files.map((f) => ({
            kind: f.kind,
            storageType: f.storageType,
            storageKey: f.storageKey,
            externalUrl: f.externalUrl,
            originalFileName: f.originalFileName,
            mimeType: f.mimeType,
            sizeBytes: f.sizeBytes,
            isDownloadable: f.isDownloadable,
            sortOrder: f.sortOrder,
            subtitleLang: f.subtitleLang ?? null,
            subtitleLabel: f.subtitleLabel ?? null,
            isDefaultTrack: Boolean(f.isDefaultTrack),
            qualityLabel: f.qualityLabel ?? null,
            bandwidthKbps: f.bandwidthKbps ?? null,
            streamProtocol: f.streamProtocol ?? null,
          })),
        );
        const persistedSubs =
          await appContainer.contentSubtitleService.getSubtitlesForContentAsync(agg.item.id);
        if (!isMountedRef.current) return;
        setSubtitles(
          persistedSubs.map((sub) => ({
            clientKey: `sub-id-${sub.id}`,
            id: sub.id,
            languageCode: sub.languageCode,
            label: sub.label,
            direction: sub.direction,
            isDefault: sub.isDefault,
            vttContent: sub.vttContent,
            initialVttContent: sub.vttContent,
            accumulatedShiftSeconds: 0,
            cueCount: sub.cueCount,
            originalFormat: sub.originalFormat,
            externalUrl: sub.externalUrl ?? null,
            detectedEncoding: sub.detectedEncoding,
            originalFileName: sub.originalFileName ?? null,
          })),
        );
        setTopicIds(agg.topicIds);
        setTagIds(agg.tagIds);
        setPersonIds(agg.personIds);
        const resolvedTier = normalizeImpactTier(agg.item, loadedImpactLevels);
        setImpactTier(resolvedTier);
        setImpactLevelId(agg.item.impactLevelId !== null ? String(agg.item.impactLevelId) : '');
        setAgeGroupIds(agg.ageGroupIds);
        setPublishedDate(agg.item.publishedDate ?? '');
        setDurationInput(
          typeof agg.item.durationSeconds === 'number' && agg.item.durationSeconds > 0
            ? formatDurationSeconds(agg.item.durationSeconds, false)
            : '',
        );
        setProductionYear(
          agg.item.productionYear !== null && agg.item.productionYear !== undefined
            ? String(agg.item.productionYear)
            : '',
        );
        setSpeakerName(agg.item.speakerName ?? '');
        setReviewDueDate(agg.item.reviewDueDate ?? '');
        setTargetGender(normalizeTargetGender(agg.item.targetGender));
        setAudienceLevel(normalizeAudienceLevel(agg.item.audienceLevel));
        setIsInternational(Boolean(agg.item.isInternational));
        setMediaFingerprints(agg.item.mediaFingerprints ?? []);
        setDuplicateCheck(null);
        setDuplicateOverrideConfirmed(false);
        setDuplicateOverrideNote('');
        void refreshRevisionCount(agg.item.id);
        if (agg.item.format === 'Film') {
          const filmRes =
            await appContainer.filmPortalService.getFilmInfoByContentIdForAdminAsync(
              currentUser,
              agg.item.id,
            );
          if (!isMountedRef.current) return;
          if (filmRes.ok && filmRes.data) {
            setFilmKind(filmRes.data.kind);
            const relYearStr =
              filmRes.data.releaseYear !== null ? String(filmRes.data.releaseYear) : '';
            setFilmReleaseYear(relYearStr);
            if (
              (agg.item.productionYear === null || agg.item.productionYear === undefined) &&
              relYearStr
            ) {
              setProductionYear(relYearStr);
            }
            setFilmRuntimeMinutes(
              filmRes.data.runtimeMinutes !== null ? String(filmRes.data.runtimeMinutes) : '',
            );
            setFilmAgeRatingNote(filmRes.data.ageRatingNote ?? '');
            setFilmIsWeeklyPick(filmRes.data.isWeeklyPick);
          } else {
            setFilmKind('Film');
            setFilmReleaseYear('');
            setFilmRuntimeMinutes('');
            setFilmAgeRatingNote('');
            setFilmIsWeeklyPick(false);
          }
        } else {
          setFilmKind('Film');
          setFilmReleaseYear('');
          setFilmRuntimeMinutes('');
          setFilmAgeRatingNote('');
          setFilmIsWeeklyPick(false);
        }
        if (agg.item.format === 'Book') {
          const bookRes =
            await appContainer.bookPortalService.getBookInfoByContentIdForAdminAsync(
              currentUser,
              agg.item.id,
            );
          if (!isMountedRef.current) return;
          if (bookRes.ok && bookRes.data) {
            setBookAuthor(bookRes.data.author);
            setBookPublisher(bookRes.data.publisher ?? '');
            setBookPublishYear(
              bookRes.data.publishYear !== null ? String(bookRes.data.publishYear) : '',
            );
            setBookPages(
              bookRes.data.pages !== null ? String(bookRes.data.pages) : '',
            );
            setBookKeyExcerpts(bookRes.data.keyExcerpts ?? '');
            setBookStudioNote(bookRes.data.studioNote ?? '');
          } else {
            setBookAuthor('');
            setBookPublisher('');
            setBookPublishYear('');
            setBookPages('');
            setBookKeyExcerpts('');
            setBookStudioNote('');
          }
        } else {
          setBookAuthor('');
          setBookPublisher('');
          setBookPublishYear('');
          setBookPages('');
          setBookKeyExcerpts('');
          setBookStudioNote('');
        }
        setSmartImportPrefilled(false);
        setRemainingSuggestions(null);
      } else {
        const pendingTransfer = smartImportDraftBridge.consumePendingTransfer();
        if (pendingTransfer) {
          const { draft, suggestions } = pendingTransfer;
          setEditingId(undefined);
          setStatus(ContentStatus.Draft);
          setTitle(draft.title);
          setSlug(draft.slug);
          setSlugManuallyEdited(Boolean(draft.slug));
          setSummary(draft.summary);
          setFormat(draft.format);
          setLanguageCode('fa');
          setReadWatchMinutes(
            draft.readWatchMinutes !== null ? String(draft.readWatchMinutes) : '',
          );
          setIsFeatured(false);
          setThumbnailKey(null);
          await loadThumbnailPreview(null);
          if (!isMountedRef.current) return;
          setBody(draft.bodyHtml);
          setSources(
            draft.sources.map((s) => ({
              title: s.title,
              url: s.url ?? '',
              note: s.note ?? '',
              sortOrder: s.sortOrder,
            })),
          );
          setFiles([]);
          setTopicIds(draft.topicIds);
          setTagIds(draft.tagIds);
          setPersonIds(draft.personIds);
          setImpactTier(draft.impactTier);
          const resolvedImpId =
            draft.impactLevelId ??
            resolveImpactLevelIdForTier(draft.impactTier, loadedImpactLevels);
          setImpactLevelId(resolvedImpId !== null ? String(resolvedImpId) : '');
          setAgeGroupIds(draft.ageGroupIds);
          setPublishedDate(draft.publishedDate ?? '');
          setDurationInput(
            typeof draft.durationSeconds === 'number' && draft.durationSeconds > 0
              ? formatDurationSeconds(draft.durationSeconds, false)
              : '',
          );
          const draftYearStr =
            draft.productionYear !== null && draft.productionYear !== undefined
              ? String(draft.productionYear)
              : '';
          setProductionYear(draftYearStr);
          setSpeakerName(draft.speakerName ?? '');
          setReviewDueDate(draft.reviewDueDate ?? '');
          setTargetGender(draft.targetGender);
          setAudienceLevel(draft.audienceLevel);
          setIsInternational(draft.isInternational);
          setFilmKind('Film');
          setFilmReleaseYear(draft.format === 'Film' ? draftYearStr : '');
          setFilmRuntimeMinutes(
            draft.format === 'Film' && draft.readWatchMinutes !== null
              ? String(draft.readWatchMinutes)
              : '',
          );
          setFilmAgeRatingNote('');
          setFilmIsWeeklyPick(false);
          setBookAuthor('');
          setBookPublisher('');
          setBookPublishYear('');
          setBookPages('');
          setBookKeyExcerpts('');
          setBookStudioNote('');
          setSmartImportPrefilled(true);
          setRemainingSuggestions(suggestions);
          setMediaFingerprints([]);
          setDuplicateCheck(null);
          const transferredOverride = Boolean(pendingTransfer.duplicateOverrideConfirmed);
          preserveInitialOverrideRef.current = transferredOverride;
          setDuplicateOverrideConfirmed(transferredOverride);
          setDuplicateOverrideNote(pendingTransfer.duplicateOverrideNote ?? '');
        } else {
          setEditingId(undefined);
          setStatus(ContentStatus.Draft);
          setTitle('');
          setSlug('');
          setSlugManuallyEdited(false);
          setSummary('');
          setFormat('Article');
          setLanguageCode('fa');
          setReadWatchMinutes('');
          setIsFeatured(false);
          setThumbnailKey(null);
          await loadThumbnailPreview(null);
          if (!isMountedRef.current) return;
          setBody('');
          setSources([]);
          setFiles([]);
          setTopicIds([]);
          setTagIds([]);
          setPersonIds([]);
          setImpactTier('normal');
          setImpactLevelId('');
          setAgeGroupIds([]);
          setPublishedDate('');
          setDurationInput('');
          setProductionYear('');
          setSpeakerName('');
          setReviewDueDate('');
          setTargetGender('all');
          setAudienceLevel('public');
          setIsInternational(false);
          setFilmKind('Film');
          setFilmReleaseYear('');
          setFilmRuntimeMinutes('');
          setFilmAgeRatingNote('');
          setFilmIsWeeklyPick(false);
          setBookAuthor('');
          setBookPublisher('');
          setBookPublishYear('');
          setBookPages('');
          setBookKeyExcerpts('');
          setBookStudioNote('');
          setSmartImportPrefilled(false);
          setRemainingSuggestions(null);
          setMediaFingerprints([]);
          setDuplicateCheck(null);
          setDuplicateOverrideConfirmed(false);
          setDuplicateOverrideNote('');
        }
      }
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }, [contentId, currentUser, loadThumbnailPreview, refreshRevisionCount]);

  useEffect(() => {
    void loadForm();
  }, [loadForm]);

  const errorTabsSet = useMemo(() => {
    const set = new Set<FormTabKey>();
    for (const err of validationErrors) {
      set.add(mapValidationFieldToTab(err.field));
    }
    return set;
  }, [validationErrors]);

  const flattenedTopics = useMemo(() => flattenTopicTree(topicTree), [topicTree]);

  const filteredTags = useMemo(() => {
    const q = tagSearch.trim().toLowerCase();
    if (!q) return tags;
    return tags.filter(
      (item) => item.name.toLowerCase().includes(q) || item.slug.toLowerCase().includes(q),
    );
  }, [tags, tagSearch]);

  const filteredPersons = useMemo(() => {
    const q = personSearch.trim().toLowerCase();
    if (!q) return persons;
    return persons.filter(
      (item) => item.name.toLowerCase().includes(q) || item.slug.toLowerCase().includes(q),
    );
  }, [persons, personSearch]);

  const formatOptions: SelectOption[] = useMemo(
    () =>
      CONTENT_FORMATS.map((fmt) => ({
        value: fmt,
        label: t(getFormatResourceKey(fmt)),
      })),
    [],
  );

  const filmKindOptions: SelectOption[] = useMemo(
    () =>
      FILM_KINDS.map((kind) => ({
        value: kind,
        label: t(`films.kind.${kind}` as ResourceKey),
      })),
    [],
  );

  const fileKindOptions: SelectOption[] = useMemo(
    () => [
      { value: String(ContentFileKind.Main), label: t('content.fileKind.Main') },
      { value: String(ContentFileKind.Preview), label: t('content.fileKind.Preview') },
      { value: String(ContentFileKind.Attachment), label: t('content.fileKind.Attachment') },
    ],
    [],
  );

  const languageOptions: SelectOption[] = useMemo(
    () =>
      CONTENT_LANGUAGE_CODES.map((code) => ({
        value: code,
        label: `${CONTENT_LANGUAGE_LABELS[code]} (${code})`,
      })),
    [],
  );

  const impactLevelOptions: SelectOption[] = useMemo(
    () => [
      { value: '', label: t('admin.content.taxonomy.impactLevelNone') },
      ...impactLevels.map((lvl) => ({
        value: String(lvl.id),
        label: lvl.name,
      })),
    ],
    [impactLevels],
  );

  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (!slugManuallyEdited) {
      setSlug(generateSlug(val));
    }
  };

  const handleSlugChange = (val: string) => {
    setSlugManuallyEdited(true);
    setSlug(val);
  };

  const handleImpactTierChange = (nextTier: ContentImpactTier) => {
    setImpactTier(nextTier);
    const resolvedId = resolveImpactLevelIdForTier(nextTier, impactLevels);
    setImpactLevelId(resolvedId !== null ? String(resolvedId) : '');
  };

  const handleProductionYearChange = (val: string) => {
    setProductionYear(val);
    if (format === 'Film') {
      setFilmReleaseYear(val);
    }
  };

  const handleFilmReleaseYearChange = (val: string) => {
    setFilmReleaseYear(val);
    setProductionYear(val);
  };

  const handlePickThumbnail = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setIsUploadingThumb(true);
    setFeedback(null);
    try {
      const buffer = await file.arrayBuffer();
      const res = await appContainer.contentManagementService.uploadThumbnailAsync(currentUser, {
        originalFileName: file.name,
        bytes: new Uint8Array(buffer),
      });
      if (!isMountedRef.current) return;
      if (!res.ok || !res.data) {
        setFeedback({
          variant: 'error',
          message: res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('storage.error.generic'),
        });
        return;
      }
      setThumbnailKey(res.data.storageKey);
      await loadThumbnailPreview(res.data.storageKey);
    } finally {
      if (isMountedRef.current) {
        setIsUploadingThumb(false);
      }
    }
  };

  const handleRemoveThumbnail = () => {
    setThumbnailKey(null);
    void loadThumbnailPreview(null);
  };

  const insertHtmlSnippet = (before: string, after: string, fallbackInner: string) => {
    const textarea = bodyTextareaRef.current;
    if (!textarea) {
      setBody((prev) => `${prev}${prev ? '\n' : ''}${before}${fallbackInner}${after}`);
      return;
    }
    const start = textarea.selectionStart ?? body.length;
    const end = textarea.selectionEnd ?? body.length;
    const selected = body.slice(start, end) || fallbackInner;
    const next = `${body.slice(0, start)}${before}${selected}${after}${body.slice(end)}`;
    setBody(next);
    window.requestAnimationFrame(() => {
      textarea.focus();
      const cursorPos = start + before.length + selected.length + after.length;
      textarea.setSelectionRange(cursorPos, cursorPos);
    });
  };

  const handleInsertSafeLink = () => {
    const trimmedUrl = linkUrlInput.trim();
    if (!isSafeAnchorHref(trimmedUrl)) {
      setLinkModalError(t('admin.content.error.invalidUrl'));
      return;
    }
    const label = linkTextInput.trim() || t('admin.content.editor.linkDefaultText');
    const escapedHref = trimmedUrl
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    insertHtmlSnippet(`<a href="${escapedHref}" rel="noopener noreferrer">`, '</a>', label);
    setLinkUrlInput('');
    setLinkTextInput('');
    setLinkModalError(null);
    setLinkModalOpen(false);
  };

  const handlePickLocalContentFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const compat = validateFileCompatibilityWithContentFormat(
      format,
      newFileKind,
      file.name,
      file.type,
    );
    if (!compat.isValid) {
      const formatLabel = t(`content.format.${format}` as ResourceKey);
      const allowedList = compat.allowedExtensions.map((ext) => `.${ext}`).join('، ');
      setFeedback({
        variant: 'error',
        message: t('admin.content.error.formatFileMismatchDetailed', {
          format: formatLabel,
          allowed: allowedList,
        }),
      });
      return;
    }

    setIsUploadingFile(true);
    setFeedback(null);
    try {
      // Stage 45: compute fast sampled SHA-256 fingerprint before uploading
      const fastFingerprint = await computeFastFileFingerprint(file);
      if (isMountedRef.current && fastFingerprint) {
        setMediaFingerprints((prev) =>
          prev.includes(fastFingerprint) ? prev : [...prev, fastFingerprint],
        );
      }
      const buffer = await file.arrayBuffer();
      const res = await appContainer.contentManagementService.uploadContentFileAsync(
        currentUser,
        {
          originalFileName: file.name,
          bytes: new Uint8Array(buffer),
        },
        {
          contentFormat: format,
          fileKind: newFileKind,
        },
      );
      if (!isMountedRef.current) return;
      if (!res.ok || !res.data) {
        setFeedback({
          variant: 'error',
          message: res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('storage.error.generic'),
        });
        return;
      }

      const meta = res.data;
      setFiles((prev) => [
        ...prev,
        {
          kind: newFileKind,
          storageType: FileStorageType.Local,
          storageKey: meta.storageKey,
          externalUrl: null,
          originalFileName: meta.originalFileName,
          mimeType: meta.mimeType,
          sizeBytes: meta.sizeBytes,
          isDownloadable: newLocalDownloadable,
          sortOrder: prev.length + 1,
        },
      ]);
    } finally {
      if (isMountedRef.current) {
        setIsUploadingFile(false);
      }
    }
  };

  const handleAddExternalFile = () => {
    setFeedback(null);
    const urlCheck = validateExternalUrl(externalUrlInput);
    if (!urlCheck.isValid || !urlCheck.normalizedUrl) {
      setFeedback({
        variant: 'error',
        message: t('admin.content.error.invalidExternalFileUrl'),
      });
      return;
    }
    const trimmedName = externalNameInput.trim();
    if (!trimmedName) {
      setFeedback({
        variant: 'error',
        message: t('admin.content.error.externalFileNameRequired'),
      });
      return;
    }

    setFiles((prev) => [
      ...prev,
      {
        kind: newFileKind,
        storageType: FileStorageType.External,
        storageKey: null,
        externalUrl: urlCheck.normalizedUrl,
        originalFileName: trimmedName,
        mimeType: 'text/html',
        sizeBytes: null,
        isDownloadable: false,
        sortOrder: prev.length + 1,
      },
    ]);
    setExternalUrlInput('');
    setExternalNameInput('');
  };

  const moveFile = (index: number, direction: -1 | 1) => {
    setFiles((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy.map((f, idx) => ({ ...f, sortOrder: idx + 1 }));
    });
  };

  const toggleFileDownloadable = (index: number, checked: boolean) => {
    setFiles((prev) =>
      prev.map((f, idx) => {
        if (idx !== index || f.storageType === FileStorageType.External) return f;
        return { ...f, isDownloadable: checked };
      }),
    );
  };

  const removeFileAt = (index: number) => {
    setFiles((prev) =>
      prev.filter((_, idx) => idx !== index).map((f, idx) => ({ ...f, sortOrder: idx + 1 })),
    );
  };

  const handleAddSource = () => {
    setFeedback(null);
    const trimmedTitle = sourceTitleInput.trim();
    if (!trimmedTitle || trimmedTitle.length > SOURCE_TITLE_MAX_LENGTH) {
      setFeedback({
        variant: 'error',
        message: t('admin.content.error.invalidSourceTitle'),
      });
      return;
    }

    const trimmedNote = sourceNoteInput.trim();
    if (trimmedNote.length > SOURCE_NOTE_MAX_LENGTH) {
      setFeedback({
        variant: 'error',
        message: t('admin.content.error.invalidSourceNote'),
      });
      return;
    }

    let normalizedUrl: string | null = null;
    const rawUrl = sourceUrlInput.trim();
    if (rawUrl) {
      const urlCheck = validateExternalUrl(rawUrl);
      if (!urlCheck.isValid || !urlCheck.normalizedUrl) {
        setFeedback({
          variant: 'error',
          message: t('admin.content.error.invalidUrl'),
        });
        return;
      }
      normalizedUrl = urlCheck.normalizedUrl;
    }

    setSources((prev) => [
      ...prev,
      {
        title: trimmedTitle,
        url: normalizedUrl,
        note: trimmedNote || null,
        sortOrder: prev.length + 1,
      },
    ]);
    setSourceTitleInput('');
    setSourceUrlInput('');
    setSourceNoteInput('');
  };

  const moveSource = (index: number, direction: -1 | 1) => {
    setSources((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy.map((s, idx) => ({ ...s, sortOrder: idx + 1 }));
    });
  };

  const removeSourceAt = (index: number) => {
    setSources((prev) =>
      prev.filter((_, idx) => idx !== index).map((s, idx) => ({ ...s, sortOrder: idx + 1 })),
    );
  };

  const toggleIdSelection = (
    id: number,
    setter: (updater: (prev: number[]) => number[]) => void,
  ) => {
    setter((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const buildSavePayload = () => {
    const resolvedImpactId =
      resolveImpactLevelIdForTier(impactTier, impactLevels) ??
      (impactLevelId ? Number(impactLevelId) : null);
    const effectiveYearInput =
      productionYear.trim() || (format === 'Film' ? filmReleaseYear.trim() : '');
    return {
      id: editingId,
      title,
      slug,
      summary,
      body,
      format,
      impactLevelId: resolvedImpactId,
      impactTier,
      readWatchMinutes: readWatchMinutes.trim() || null,
      durationSeconds: durationInput.trim() || null,
      publishedDate: publishedDate.trim() || null,
      productionYear: effectiveYearInput || null,
      speakerName: speakerName.trim() || null,
      reviewDueDate: reviewDueDate.trim() || null,
      targetGender,
      audienceLevel,
      isInternational,
      thumbnailKey,
      isFeatured,
      languageCode,
      sources,
      files,
      topicIds,
      tagIds,
      personIds,
      ageGroupIds,
      mediaFingerprints,
      duplicateOverrideConfirmed,
      duplicateOverrideNote: duplicateOverrideNote.trim() || null,
      changeNote: changeNote.trim() || null,
    };
  };

  const handleSave = async (): Promise<number | null> => {
    setIsSaving(true);
    setFeedback(null);
    setValidationErrors([]);
    try {
      const res = await appContainer.contentManagementService.saveDraft(
        currentUser,
        buildSavePayload(),
      );
      if (!isMountedRef.current) return null;
      if (!res.ok || !res.data) {
        if (res.validationErrors) {
          setValidationErrors(res.validationErrors);
        }
        if (res.duplicateCheck) {
          setDuplicateCheck(res.duplicateCheck);
        }
        setFeedback({
          variant: 'error',
          title: res.validationErrors
            ? t('admin.content.form.publishChecklistFailedTitle')
            : undefined,
          message: res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('admin.content.error.notFound'),
        });
        return null;
      }

      const saved = res.data;
      setEditingId(saved.item.id);
      setStatus(saved.item.status);
      setSlug(saved.item.slug);
      setBody(saved.item.body ?? '');

      if (saved.item.format === 'Film') {
        const filmInfoRes = await appContainer.filmPortalService.upsertFilmInfoAsync(
          currentUser,
          {
            contentId: saved.item.id,
            kind: filmKind,
            releaseYear: filmReleaseYear,
            runtimeMinutes: filmRuntimeMinutes,
            ageRatingNote: filmAgeRatingNote,
            isWeeklyPick: filmIsWeeklyPick,
          },
          {
            sourceContext: 'contentForm',
            routePath: currentRoute,
          },
        );
        if (!isMountedRef.current) return null;
        if (!filmInfoRes.ok) {
          setActiveTab('basic');
          setFeedback({
            variant: 'error',
            message: filmInfoRes.messageKey
              ? t(filmInfoRes.messageKey as ResourceKey)
              : t('admin.portals.film.error.invalidReleaseYear'),
          });
          if (editingId === undefined) {
            justCreatedIdRef.current = saved.item.id;
            navigateToHash(`/admin/content/edit/${saved.item.id}`);
          }
          return null;
        }
      } else if (saved.item.format === 'Book') {
        const bookInfoRes = await appContainer.bookPortalService.upsertBookInfoAsync(
          currentUser,
          {
            contentId: saved.item.id,
            author: bookAuthor,
            publisher: bookPublisher,
            publishYear: bookPublishYear,
            pages: bookPages,
            keyExcerpts: bookKeyExcerpts,
            studioNote: bookStudioNote,
          },
          {
            sourceContext: 'contentForm',
            routePath: currentRoute,
          },
        );
        if (!isMountedRef.current) return null;
        if (!bookInfoRes.ok) {
          setActiveTab('basic');
          setFeedback({
            variant: 'error',
            message: bookInfoRes.messageKey
              ? t(bookInfoRes.messageKey as ResourceKey)
              : t('admin.portals.book.error.authorRequired'),
          });
          if (editingId === undefined) {
            justCreatedIdRef.current = saved.item.id;
            navigateToHash(`/admin/content/edit/${saved.item.id}`);
          }
          return null;
        }
      }

      const syncedSubsRes =
        await appContainer.contentSubtitleService.syncSubtitlesForContentAsync(
          currentUser,
          saved.item.id,
          subtitles.map((s) => ({
            id: s.id,
            languageCode: s.languageCode,
            label: s.label,
            isDefault: s.isDefault,
            vttContent: s.vttContent,
            originalFormat: s.originalFormat,
            externalUrl: s.externalUrl ?? null,
            detectedEncoding: s.detectedEncoding,
            originalFileName: s.originalFileName ?? null,
          })),
          currentRoute,
        );
      if (!isMountedRef.current) return null;
      if (syncedSubsRes.ok) {
        setSubtitles(
          syncedSubsRes.saved.map((sub) => ({
            clientKey: `sub-id-${sub.id}`,
            id: sub.id,
            languageCode: sub.languageCode,
            label: sub.label,
            direction: sub.direction,
            isDefault: sub.isDefault,
            vttContent: sub.vttContent,
            initialVttContent: sub.vttContent,
            accumulatedShiftSeconds: 0,
            cueCount: sub.cueCount,
            originalFormat: sub.originalFormat,
            externalUrl: sub.externalUrl ?? null,
            detectedEncoding: sub.detectedEncoding,
            originalFileName: sub.originalFileName ?? null,
          })),
        );
      }

      setChangeNote('');
      void refreshRevisionCount(saved.item.id);
      setFeedback({
        variant: 'success',
        message: t('admin.content.form.savedSuccess'),
      });
      if (editingId === undefined) {
        justCreatedIdRef.current = saved.item.id;
        navigateToHash(`/admin/content/edit/${saved.item.id}`);
      }
      return saved.item.id;
    } finally {
      if (isMountedRef.current) {
        setIsSaving(false);
      }
    }
  };

  const handlePublish = async () => {
    setIsPublishing(true);
    setFeedback(null);
    setValidationErrors([]);
    try {
      const saveRes = await appContainer.contentManagementService.saveDraft(
        currentUser,
        buildSavePayload(),
      );
      if (!isMountedRef.current) return;
      if (!saveRes.ok || !saveRes.data) {
        if (saveRes.validationErrors) {
          setValidationErrors(saveRes.validationErrors);
        }
        if (saveRes.duplicateCheck) {
          setDuplicateCheck(saveRes.duplicateCheck);
        }
        setFeedback({
          variant: 'error',
          title: saveRes.validationErrors
            ? t('admin.content.form.publishChecklistFailedTitle')
            : undefined,
          message: saveRes.messageKey
            ? t(saveRes.messageKey as ResourceKey)
            : t('admin.content.error.notFound'),
        });
        return;
      }

      const savedId = saveRes.data.item.id;
      setEditingId(savedId);
      setSlug(saveRes.data.item.slug);
      setBody(saveRes.data.item.body ?? '');

      if (saveRes.data.item.format === 'Film') {
        const filmInfoRes = await appContainer.filmPortalService.upsertFilmInfoAsync(
          currentUser,
          {
            contentId: savedId,
            kind: filmKind,
            releaseYear: filmReleaseYear,
            runtimeMinutes: filmRuntimeMinutes,
            ageRatingNote: filmAgeRatingNote,
            isWeeklyPick: filmIsWeeklyPick,
          },
          {
            sourceContext: 'contentForm',
            routePath: currentRoute,
          },
        );
        if (!isMountedRef.current) return;
        if (!filmInfoRes.ok) {
          setActiveTab('basic');
          setFeedback({
            variant: 'error',
            message: filmInfoRes.messageKey
              ? t(filmInfoRes.messageKey as ResourceKey)
              : t('admin.portals.film.error.invalidReleaseYear'),
          });
          if (editingId === undefined) {
            justCreatedIdRef.current = savedId;
            navigateToHash(`/admin/content/edit/${savedId}`);
          }
          return;
        }
      } else if (saveRes.data.item.format === 'Book') {
        const bookInfoRes = await appContainer.bookPortalService.upsertBookInfoAsync(
          currentUser,
          {
            contentId: savedId,
            author: bookAuthor,
            publisher: bookPublisher,
            publishYear: bookPublishYear,
            pages: bookPages,
            keyExcerpts: bookKeyExcerpts,
            studioNote: bookStudioNote,
          },
          {
            sourceContext: 'contentForm',
            routePath: currentRoute,
          },
        );
        if (!isMountedRef.current) return;
        if (!bookInfoRes.ok) {
          setActiveTab('basic');
          setFeedback({
            variant: 'error',
            message: bookInfoRes.messageKey
              ? t(bookInfoRes.messageKey as ResourceKey)
              : t('admin.portals.book.error.authorRequired'),
          });
          if (editingId === undefined) {
            justCreatedIdRef.current = savedId;
            navigateToHash(`/admin/content/edit/${savedId}`);
          }
          return;
        }
      }

      const syncedSubsRes =
        await appContainer.contentSubtitleService.syncSubtitlesForContentAsync(
          currentUser,
          savedId,
          subtitles.map((s) => ({
            id: s.id,
            languageCode: s.languageCode,
            label: s.label,
            isDefault: s.isDefault,
            vttContent: s.vttContent,
            originalFormat: s.originalFormat,
            externalUrl: s.externalUrl ?? null,
            detectedEncoding: s.detectedEncoding,
            originalFileName: s.originalFileName ?? null,
          })),
          currentRoute,
        );
      if (!isMountedRef.current) return;
      if (syncedSubsRes.ok) {
        setSubtitles(
          syncedSubsRes.saved.map((sub) => ({
            clientKey: `sub-id-${sub.id}`,
            id: sub.id,
            languageCode: sub.languageCode,
            label: sub.label,
            direction: sub.direction,
            isDefault: sub.isDefault,
            vttContent: sub.vttContent,
            initialVttContent: sub.vttContent,
            accumulatedShiftSeconds: 0,
            cueCount: sub.cueCount,
            originalFormat: sub.originalFormat,
            externalUrl: sub.externalUrl ?? null,
            detectedEncoding: sub.detectedEncoding,
            originalFileName: sub.originalFileName ?? null,
          })),
        );
      }

      const pubRes = await appContainer.contentManagementService.publishContent(
        currentUser,
        savedId,
      );
      if (!isMountedRef.current) return;
      if (!pubRes.ok || !pubRes.data) {
        if (pubRes.validationErrors) {
          setValidationErrors(pubRes.validationErrors);
          const firstTab = mapValidationFieldToTab(pubRes.validationErrors[0].field);
          setActiveTab(firstTab);
        }
        setFeedback({
          variant: 'error',
          title: t('admin.content.form.publishChecklistFailedTitle'),
          message: pubRes.messageKey
            ? t(pubRes.messageKey as ResourceKey)
            : t('admin.content.error.notFound'),
        });
        return;
      }

      setStatus(pubRes.data.item.status);
      setChangeNote('');
      void refreshRevisionCount(savedId);
      setValidationErrors([]);
      setFeedback({
        variant: 'success',
        message: t('admin.content.form.publishedSuccess'),
      });
      if (editingId === undefined) {
        justCreatedIdRef.current = savedId;
        navigateToHash(`/admin/content/edit/${savedId}`);
      }
    } finally {
      if (isMountedRef.current) {
        setIsPublishing(false);
      }
    }
  };

  const handleArchive = async () => {
    if (!editingId) return;
    setIsArchiving(true);
    setFeedback(null);
    try {
      const res = await appContainer.contentManagementService.archiveContent(
        currentUser,
        editingId,
        changeNote.trim() || null,
      );
      if (!isMountedRef.current) return;
      if (res.ok && res.data) {
        setStatus(res.data.status);
        setChangeNote('');
        void refreshRevisionCount(editingId);
        setArchiveModalOpen(false);
        setFeedback({
          variant: 'warning',
          message: t('admin.content.list.feedback.archived', { title: res.data.title }),
        });
      } else if (res.messageKey) {
        setFeedback({
          variant: 'error',
          message: t(res.messageKey as ResourceKey),
        });
      }
    } finally {
      if (isMountedRef.current) {
        setIsArchiving(false);
      }
    }
  };

  const handleRestore = async () => {
    if (!editingId) return;
    setIsSaving(true);
    setFeedback(null);
    try {
      const res = await appContainer.contentManagementService.restoreToDraft(
        currentUser,
        editingId,
        changeNote.trim() || null,
      );
      if (!isMountedRef.current) return;
      if (res.ok && res.data) {
        setStatus(res.data.status);
        setChangeNote('');
        void refreshRevisionCount(editingId);
        setFeedback({
          variant: 'success',
          message: t('admin.content.list.feedback.restored', { title: res.data.title }),
        });
      } else if (res.messageKey) {
        setFeedback({
          variant: 'error',
          message: t(res.messageKey as ResourceKey),
        });
      }
    } finally {
      if (isMountedRef.current) {
        setIsSaving(false);
      }
    }
  };

  const handleRolledBack = (updatedAggregate: ContentAggregate) => {
    setStatus(updatedAggregate.item.status);
    setTitle(updatedAggregate.item.title);
    setSlug(updatedAggregate.item.slug);
    setSummary(updatedAggregate.item.summary);
    setFormat(updatedAggregate.item.format);
    setLanguageCode(normalizeContentLanguageCode(updatedAggregate.item.languageCode));
    setReadWatchMinutes(
      updatedAggregate.item.readWatchMinutes !== null
        ? String(updatedAggregate.item.readWatchMinutes)
        : '',
    );
    setIsFeatured(updatedAggregate.item.isFeatured);
    setThumbnailKey(updatedAggregate.item.thumbnailKey);
    void loadThumbnailPreview(updatedAggregate.item.thumbnailKey);
    setBody(updatedAggregate.item.body ?? '');
    setSources(
      updatedAggregate.sources.map((s) => ({
        title: s.title,
        url: s.url ?? '',
        note: s.note ?? '',
        sortOrder: s.sortOrder,
      })),
    );
    setTopicIds(updatedAggregate.topicIds);
    setTagIds(updatedAggregate.tagIds);
    setPersonIds(updatedAggregate.personIds);
    setImpactTier(normalizeImpactTier(updatedAggregate.item, impactLevels));
    setImpactLevelId(
      updatedAggregate.item.impactLevelId !== null
        ? String(updatedAggregate.item.impactLevelId)
        : '',
    );
    setPublishedDate(updatedAggregate.item.publishedDate ?? '');
    setDurationInput(
      typeof updatedAggregate.item.durationSeconds === 'number' &&
        updatedAggregate.item.durationSeconds > 0
        ? formatDurationSeconds(updatedAggregate.item.durationSeconds, false)
        : '',
    );
    setProductionYear(
      updatedAggregate.item.productionYear !== null &&
        updatedAggregate.item.productionYear !== undefined
        ? String(updatedAggregate.item.productionYear)
        : '',
    );
    setSpeakerName(updatedAggregate.item.speakerName ?? '');
    setReviewDueDate(updatedAggregate.item.reviewDueDate ?? '');
    setTargetGender(normalizeTargetGender(updatedAggregate.item.targetGender));
    setAudienceLevel(normalizeAudienceLevel(updatedAggregate.item.audienceLevel));
    setIsInternational(Boolean(updatedAggregate.item.isInternational));
    setAgeGroupIds(updatedAggregate.ageGroupIds);
    setValidationErrors([]);
    setChangeNote('');
    void refreshRevisionCount(updatedAggregate.item.id);
    setFeedback({
      variant: 'success',
      message: t('admin.content.form.rollbackReloadSuccess'),
    });
  };

  const statusInfo = getStatusInfo(status);
  const externalPreviewCheck = useMemo(
    () => (externalUrlInput.trim() ? validateExternalUrl(externalUrlInput) : null),
    [externalUrlInput],
  );
  const showSubtitlesTab = useMemo(
    () =>
      format === 'Video' ||
      format === 'Film' ||
      hasAttachedVideoMedia(files) ||
      subtitles.length > 0,
    [format, files, subtitles.length],
  );

  useEffect(() => {
    if (!showSubtitlesTab && activeTab === 'subtitles') {
      setActiveTab('basic');
    }
  }, [showSubtitlesTab, activeTab]);

  const canOverrideDuplicate = canActorOverrideDuplicate(currentUser);

  const duplicateSourceUrls = useMemo(() => {
    const urls: string[] = [];
    for (const s of sources) {
      if (s.url) urls.push(s.url);
    }
    for (const f of files) {
      if (f.externalUrl) urls.push(f.externalUrl);
    }
    return urls;
  }, [sources, files]);

  const recheckDuplicates = useCallback(async () => {
    const hasSignal =
      title.trim().length >= 3 ||
      summary.trim().length >= 20 ||
      duplicateSourceUrls.length > 0 ||
      mediaFingerprints.length > 0;
    if (!hasSignal) {
      setDuplicateCheck(null);
      return;
    }
    setIsCheckingDuplicate(true);
    try {
      const res = await appContainer.contentManagementService.checkDuplicatesAsync(currentUser, {
        title,
        summary,
        body,
        sourceUrls: duplicateSourceUrls,
        mediaFingerprints,
        excludeContentId: editingId ?? null,
      });
      if (!isMountedRef.current) return;
      if (res.ok && res.data) {
        setDuplicateCheck(res.data);
      }
    } finally {
      if (isMountedRef.current) {
        setIsCheckingDuplicate(false);
      }
    }
  }, [
    body,
    currentUser,
    duplicateSourceUrls,
    editingId,
    mediaFingerprints,
    summary,
    title,
  ]);

  useEffect(() => {
    if (isLoading) return;
    if (preserveInitialOverrideRef.current) {
      preserveInitialOverrideRef.current = false;
    } else {
      setDuplicateOverrideConfirmed(false);
    }
    const timer = window.setTimeout(() => {
      void recheckDuplicates();
    }, 500);
    return () => {
      window.clearTimeout(timer);
    };
  }, [isLoading, recheckDuplicates]);

  const isDuplicateSaveBlocked = Boolean(
    duplicateCheck?.isBlocked && (!canOverrideDuplicate || !duplicateOverrideConfirmed),
  );

  return {
    activeTab,
    setActiveTab,
    isLoading,
    isSaving,
    isPublishing,
    isArchiving,
    editingId,
    status,
    statusInfo,
    title,
    slug,
    changeNote,
    setChangeNote,
    revisionCount,
    openRevisionHistory: () => setRevisionHistoryOpen(true),
    openArchiveModal: () => setArchiveModalOpen(true),
    smartImportPrefilled,
    dismissSmartImportNotice: () => setSmartImportPrefilled(false),
    remainingSuggestions,
    feedback,
    dismissFeedback: () => setFeedback(null),
    validationErrors,
    errorTabsSet,
    handleSave,
    handlePublish,
    handleRestore,
    duplicateCheck,
    isCheckingDuplicate,
    canOverrideDuplicate,
    duplicateOverrideConfirmed,
    setDuplicateOverrideConfirmed,
    duplicateOverrideNote,
    setDuplicateOverrideNote,
    isDuplicateSaveBlocked,
    recheckDuplicates,
    basicTabProps: {
      editingId,
      title,
      onTitleChange: handleTitleChange,
      slug,
      onSlugChange: handleSlugChange,
      summary,
      onSummaryChange: setSummary,
      format,
      onFormatChange: setFormat,
      formatOptions,
      languageCode,
      onLanguageCodeChange: setLanguageCode,
      languageOptions,
      readWatchMinutes,
      onReadWatchMinutesChange: setReadWatchMinutes,
      isFeatured,
      onIsFeaturedChange: setIsFeatured,
      publishedDate,
      onPublishedDateChange: setPublishedDate,
      durationInput,
      onDurationInputChange: setDurationInput,
      productionYear,
      onProductionYearChange: handleProductionYearChange,
      speakerName,
      onSpeakerNameChange: setSpeakerName,
      reviewDueDate,
      onReviewDueDateChange: setReviewDueDate,
      bookAuthor,
      onBookAuthorChange: setBookAuthor,
      bookPublisher,
      onBookPublisherChange: setBookPublisher,
      bookPublishYear,
      onBookPublishYearChange: setBookPublishYear,
      bookPages,
      onBookPagesChange: setBookPages,
      bookKeyExcerpts,
      onBookKeyExcerptsChange: setBookKeyExcerpts,
      bookStudioNote,
      onBookStudioNoteChange: setBookStudioNote,
      filmKind,
      onFilmKindChange: setFilmKind,
      filmKindOptions,
      filmReleaseYear,
      onFilmReleaseYearChange: handleFilmReleaseYearChange,
      filmRuntimeMinutes,
      onFilmRuntimeMinutesChange: setFilmRuntimeMinutes,
      filmAgeRatingNote,
      onFilmAgeRatingNoteChange: setFilmAgeRatingNote,
      filmIsWeeklyPick,
      onFilmIsWeeklyPickChange: setFilmIsWeeklyPick,
      thumbnailKey,
      thumbnailPreviewUrl,
      isUploadingThumb,
      thumbFileInputRef,
      onPickThumbnail: handlePickThumbnail,
      onRemoveThumbnail: handleRemoveThumbnail,
      body,
      onBodyChange: setBody,
      showBodyPreview,
      onToggleBodyPreview: () => setShowBodyPreview((prev) => !prev),
      bodyTextareaRef,
      onInsertHtmlSnippet: insertHtmlSnippet,
      onOpenLinkModal: () => {
        setLinkModalError(null);
        setLinkModalOpen(true);
      },
    },
    filesTabProps: {
      format,
      files,
      onChangeFiles: setFiles,
      newFileKind,
      onNewFileKindChange: setNewFileKind,
      fileKindOptions,
      newLocalDownloadable,
      onNewLocalDownloadableChange: setNewLocalDownloadable,
      isUploadingFile,
      localFileInputRef,
      onPickLocalContentFile: handlePickLocalContentFile,
      externalUrlInput,
      onExternalUrlInputChange: setExternalUrlInput,
      externalPreviewCheck,
      externalNameInput,
      onExternalNameInputChange: setExternalNameInput,
      onAddExternalFile: handleAddExternalFile,
      onToggleFileDownloadable: toggleFileDownloadable,
      onMoveFile: moveFile,
      onRemoveFileAt: removeFileAt,
      subtitleCount: subtitles.length,
      showSubtitlesTab,
      onOpenSubtitlesTab: () => setActiveTab('subtitles'),
    },
    subtitlesTabProps: {
      subtitles,
      onChangeSubtitles: setSubtitles,
    },
    showSubtitlesTab,
    subtitleCount: subtitles.length,
    sourcesTabProps: {
      sources,
      sourceTitleInput,
      onSourceTitleInputChange: setSourceTitleInput,
      sourceUrlInput,
      onSourceUrlInputChange: setSourceUrlInput,
      sourceNoteInput,
      onSourceNoteInputChange: setSourceNoteInput,
      onAddSource: handleAddSource,
      onMoveSource: moveSource,
      onRemoveSourceAt: removeSourceAt,
    },
    taxonomyTabProps: {
      flattenedTopics,
      topicIds,
      onToggleTopicId: (id) => toggleIdSelection(id, setTopicIds),
      impactTier,
      onImpactTierChange: handleImpactTierChange,
      impactLevelId,
      onImpactLevelIdChange: setImpactLevelId,
      impactLevelOptions,
      tagSearch,
      onTagSearchChange: setTagSearch,
      filteredTags,
      tagIds,
      onToggleTagId: (id) => toggleIdSelection(id, setTagIds),
      personSearch,
      onPersonSearchChange: setPersonSearch,
      filteredPersons,
      personIds,
      onTogglePersonId: (id) => toggleIdSelection(id, setPersonIds),
    },
    audienceTabProps: {
      activeAgeGroups,
      ageGroupIds,
      onToggleAgeGroupId: (id) => toggleIdSelection(id, setAgeGroupIds),
      targetGender,
      onTargetGenderChange: setTargetGender,
      audienceLevel,
      onAudienceLevelChange: setAudienceLevel,
      isInternational,
      onIsInternationalChange: setIsInternational,
    },
    modalsProps: {
      editingId,
      title,
      slug,
      linkModalOpen,
      onCloseLinkModal: () => setLinkModalOpen(false),
      linkUrlInput,
      onLinkUrlInputChange: setLinkUrlInput,
      linkTextInput,
      onLinkTextInputChange: setLinkTextInput,
      linkModalError,
      onInsertSafeLink: handleInsertSafeLink,
      archiveModalOpen,
      onCloseArchiveModal: () => setArchiveModalOpen(false),
      isArchiving,
      onConfirmArchive: handleArchive,
      revisionHistoryOpen,
      onCloseRevisionHistory: () => setRevisionHistoryOpen(false),
      onRolledBack: handleRolledBack,
    },
  };
}
