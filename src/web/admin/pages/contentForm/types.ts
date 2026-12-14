import type { ChangeEvent, Dispatch, RefObject, SetStateAction } from 'react';
import type { ContentAggregate } from '../../../../core/abstractions/contentRepository';
import {
  ContentFileKind,
  ContentStatus,
  type AudienceLevel,
  type ContentFormat,
  type ContentImpactTier,
  type ContentLanguageCode,
  type TargetGender,
} from '../../../../core/domain/content';
import type { FilmKind } from '../../../../core/domain/portals';
import type {
  SubtitleDetectedEncoding,
  SubtitleDirection,
  SubtitleOriginalFormat,
} from '../../../../core/domain/subtitles';
import type {
  AgeGroup,
  Person,
  Tag as TagModel,
  Topic,
} from '../../../../core/domain/taxonomy';
import type {
  SaveContentFileInput,
  SaveContentSourceInput,
} from '../../../../core/services/contentManagementService';
import type {
  PublishValidationError,
  PublishValidationField,
} from '../../../../core/services/contentPublishValidator';
import type { ExternalLinkValidationResult } from '../../../../core/services/externalLinkService';
import type { DuplicateCheckResult } from '../../../../core/services/duplicateDetectionService';
import type { SmartImportSuggestions } from '../../../../core/services/smartImportParser';
import type { TopicTreeNode } from '../../../../core/services/taxonomyService';
import type { SelectOption } from '../../../components/ui';
import type { ResourceKey } from '../../../resources/fa';
import { toPersianDigits } from '../../../resources/formatters';
import { t } from '../../../resources/i18n';

export const CONTENT_FORM_TAB_KEYS = [
  'basic',
  'files',
  'sources',
  'taxonomy',
  'audience',
] as const;

/** Stage 44 adds conditional lazy 'subtitles' tab while preserving Stage 41's 5 base tabs contract */
export type FormTabKey = (typeof CONTENT_FORM_TAB_KEYS)[number] | 'subtitles';

export interface SubtitleDraftItem {
  clientKey: string;
  id?: number;
  languageCode: string;
  label: string;
  direction: SubtitleDirection;
  isDefault: boolean;
  vttContent: string;
  initialVttContent: string;
  accumulatedShiftSeconds: number;
  cueCount: number;
  originalFormat: SubtitleOriginalFormat;
  externalUrl?: string | null;
  detectedEncoding?: SubtitleDetectedEncoding;
  originalFileName?: string | null;
}

export interface AdminContentSubtitlesSectionProps {
  subtitles: SubtitleDraftItem[];
  onChangeSubtitles: Dispatch<SetStateAction<SubtitleDraftItem[]>>;
}

export interface ContentFormFeedback {
  variant: 'success' | 'error' | 'warning';
  title?: string;
  message: string;
}

export function getFormatResourceKey(format: ContentFormat): ResourceKey {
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

export function getFileKindResourceKey(kind: ContentFileKind): ResourceKey {
  switch (kind) {
    case ContentFileKind.Preview:
      return 'content.fileKind.Preview';
    case ContentFileKind.Attachment:
      return 'content.fileKind.Attachment';
    case ContentFileKind.Subtitle:
      return 'content.fileKind.Subtitle';
    case ContentFileKind.StreamManifest:
      return 'content.fileKind.StreamManifest';
    case ContentFileKind.Main:
    default:
      return 'content.fileKind.Main';
  }
}

export function getStatusInfo(status: ContentStatus): {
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

export function formatFileSize(sizeBytes: number | null | undefined): string {
  if (sizeBytes === null || sizeBytes === undefined || !Number.isFinite(sizeBytes)) {
    return '—';
  }
  if (sizeBytes < 1024) {
    return t('storage.size.bytes', { value: toPersianDigits(sizeBytes) });
  }
  if (sizeBytes < 1024 * 1024) {
    return t('storage.size.kb', { value: toPersianDigits(Math.round(sizeBytes / 1024)) });
  }
  const mb = (sizeBytes / (1024 * 1024)).toFixed(1);
  return t('storage.size.mb', { value: toPersianDigits(mb) });
}

export function mapValidationFieldToTab(field: PublishValidationField): FormTabKey {
  switch (field) {
    case 'files':
      return 'files';
    case 'sources':
      return 'sources';
    case 'topicIds':
      return 'taxonomy';
    case 'title':
    case 'summary':
    case 'format':
    case 'body':
    case 'thumbnailKey':
    default:
      return 'basic';
  }
}

export function flattenTopicTree(
  nodes: readonly TopicTreeNode[],
  out: Array<{ topic: Topic; depth: number }> = [],
): Array<{ topic: Topic; depth: number }> {
  for (const node of nodes) {
    out.push({ topic: node.topic, depth: node.depth });
    if (node.children.length > 0) {
      flattenTopicTree(node.children, out);
    }
  }
  return out;
}

export interface ContentFormBasicTabProps {
  editingId?: number;
  title: string;
  onTitleChange: (val: string) => void;
  slug: string;
  onSlugChange: (val: string) => void;
  summary: string;
  onSummaryChange: (val: string) => void;
  format: ContentFormat;
  onFormatChange: (val: ContentFormat) => void;
  formatOptions: SelectOption[];
  languageCode: ContentLanguageCode;
  onLanguageCodeChange: (val: ContentLanguageCode) => void;
  languageOptions: SelectOption[];
  readWatchMinutes: string;
  onReadWatchMinutesChange: (val: string) => void;
  isFeatured: boolean;
  onIsFeaturedChange: (val: boolean) => void;
  // Stage 42 identity fields
  publishedDate: string;
  onPublishedDateChange: (val: string) => void;
  durationInput: string;
  onDurationInputChange: (val: string) => void;
  productionYear: string;
  onProductionYearChange: (val: string) => void;
  speakerName: string;
  onSpeakerNameChange: (val: string) => void;
  reviewDueDate: string;
  onReviewDueDateChange: (val: string) => void;
  // Book fields
  bookAuthor: string;
  onBookAuthorChange: (val: string) => void;
  bookPublisher: string;
  onBookPublisherChange: (val: string) => void;
  bookPublishYear: string;
  onBookPublishYearChange: (val: string) => void;
  bookPages: string;
  onBookPagesChange: (val: string) => void;
  bookKeyExcerpts: string;
  onBookKeyExcerptsChange: (val: string) => void;
  bookStudioNote: string;
  onBookStudioNoteChange: (val: string) => void;
  // Film fields
  filmKind: FilmKind;
  onFilmKindChange: (val: FilmKind) => void;
  filmKindOptions: SelectOption[];
  filmReleaseYear: string;
  onFilmReleaseYearChange: (val: string) => void;
  filmRuntimeMinutes: string;
  onFilmRuntimeMinutesChange: (val: string) => void;
  filmAgeRatingNote: string;
  onFilmAgeRatingNoteChange: (val: string) => void;
  filmIsWeeklyPick: boolean;
  onFilmIsWeeklyPickChange: (val: boolean) => void;
  // Thumbnail
  thumbnailKey: string | null;
  thumbnailPreviewUrl: string | null;
  isUploadingThumb: boolean;
  thumbFileInputRef: RefObject<HTMLInputElement | null>;
  onPickThumbnail: (event: ChangeEvent<HTMLInputElement>) => Promise<void>;
  onRemoveThumbnail: () => void;
  // Body editor
  body: string;
  onBodyChange: (val: string) => void;
  showBodyPreview: boolean;
  onToggleBodyPreview: () => void;
  bodyTextareaRef: RefObject<HTMLTextAreaElement | null>;
  onInsertHtmlSnippet: (before: string, after: string, fallbackInner: string) => void;
  onOpenLinkModal: () => void;
}

export interface ContentFormFilesTabProps {
  format: ContentFormat;
  files: SaveContentFileInput[];
  onChangeFiles: Dispatch<SetStateAction<SaveContentFileInput[]>>;
  newFileKind: ContentFileKind;
  onNewFileKindChange: (val: ContentFileKind) => void;
  fileKindOptions: SelectOption[];
  newLocalDownloadable: boolean;
  onNewLocalDownloadableChange: (val: boolean) => void;
  isUploadingFile: boolean;
  localFileInputRef: RefObject<HTMLInputElement | null>;
  onPickLocalContentFile: (event: ChangeEvent<HTMLInputElement>) => Promise<void>;
  externalUrlInput: string;
  onExternalUrlInputChange: (val: string) => void;
  externalPreviewCheck: ExternalLinkValidationResult | null;
  externalNameInput: string;
  onExternalNameInputChange: (val: string) => void;
  onAddExternalFile: () => void;
  onToggleFileDownloadable: (index: number, checked: boolean) => void;
  onMoveFile: (index: number, direction: -1 | 1) => void;
  onRemoveFileAt: (index: number) => void;
  subtitleCount?: number;
  showSubtitlesTab?: boolean;
  onOpenSubtitlesTab?: () => void;
}

export interface ContentFormSourcesTabProps {
  sources: SaveContentSourceInput[];
  sourceTitleInput: string;
  onSourceTitleInputChange: (val: string) => void;
  sourceUrlInput: string;
  onSourceUrlInputChange: (val: string) => void;
  sourceNoteInput: string;
  onSourceNoteInputChange: (val: string) => void;
  onAddSource: () => void;
  onMoveSource: (index: number, direction: -1 | 1) => void;
  onRemoveSourceAt: (index: number) => void;
}

export interface ContentFormTaxonomyTabProps {
  flattenedTopics: Array<{ topic: Topic; depth: number }>;
  topicIds: number[];
  onToggleTopicId: (id: number) => void;
  impactTier: ContentImpactTier;
  onImpactTierChange: (val: ContentImpactTier) => void;
  impactLevelId?: string;
  onImpactLevelIdChange?: (val: string) => void;
  impactLevelOptions?: SelectOption[];
  tagSearch: string;
  onTagSearchChange: (val: string) => void;
  filteredTags: TagModel[];
  tagIds: number[];
  onToggleTagId: (id: number) => void;
  personSearch: string;
  onPersonSearchChange: (val: string) => void;
  filteredPersons: Person[];
  personIds: number[];
  onTogglePersonId: (id: number) => void;
}

export interface ContentFormAudienceTabProps {
  activeAgeGroups: AgeGroup[];
  ageGroupIds: number[];
  onToggleAgeGroupId: (id: number) => void;
  targetGender: TargetGender;
  onTargetGenderChange: (val: TargetGender) => void;
  audienceLevel: AudienceLevel;
  onAudienceLevelChange: (val: AudienceLevel) => void;
  isInternational: boolean;
  onIsInternationalChange: (val: boolean) => void;
}

export interface ContentFormModalsProps {
  editingId?: number;
  title: string;
  slug: string;
  linkModalOpen: boolean;
  onCloseLinkModal: () => void;
  linkUrlInput: string;
  onLinkUrlInputChange: (val: string) => void;
  linkTextInput: string;
  onLinkTextInputChange: (val: string) => void;
  linkModalError: string | null;
  onInsertSafeLink: () => void;
  archiveModalOpen: boolean;
  onCloseArchiveModal: () => void;
  isArchiving: boolean;
  onConfirmArchive: () => Promise<void>;
  revisionHistoryOpen: boolean;
  onCloseRevisionHistory: () => void;
  onRolledBack: (updatedAggregate: ContentAggregate) => void;
}

export interface UseAdminContentFormResult {
  activeTab: FormTabKey;
  setActiveTab: Dispatch<SetStateAction<FormTabKey>>;
  isLoading: boolean;
  isSaving: boolean;
  isPublishing: boolean;
  isArchiving: boolean;
  editingId?: number;
  status: ContentStatus;
  statusInfo: { labelKey: ResourceKey; variant: 'neutral' | 'success' | 'warning' };
  title: string;
  slug: string;
  changeNote: string;
  setChangeNote: Dispatch<SetStateAction<string>>;
  revisionCount: number;
  openRevisionHistory: () => void;
  openArchiveModal: () => void;
  smartImportPrefilled: boolean;
  dismissSmartImportNotice: () => void;
  remainingSuggestions: SmartImportSuggestions | null;
  feedback: ContentFormFeedback | null;
  dismissFeedback: () => void;
  validationErrors: PublishValidationError[];
  errorTabsSet: Set<FormTabKey>;
  handleSave: () => Promise<number | null>;
  handlePublish: () => Promise<void>;
  handleRestore: () => Promise<void>;
  // Stage 45 duplicate detection & SuperAdmin override
  duplicateCheck: DuplicateCheckResult | null;
  isCheckingDuplicate: boolean;
  canOverrideDuplicate: boolean;
  duplicateOverrideConfirmed: boolean;
  setDuplicateOverrideConfirmed: Dispatch<SetStateAction<boolean>>;
  duplicateOverrideNote: string;
  setDuplicateOverrideNote: Dispatch<SetStateAction<string>>;
  isDuplicateSaveBlocked: boolean;
  recheckDuplicates: () => Promise<void>;
  basicTabProps: ContentFormBasicTabProps;
  filesTabProps: ContentFormFilesTabProps;
  subtitlesTabProps: AdminContentSubtitlesSectionProps;
  showSubtitlesTab: boolean;
  subtitleCount: number;
  sourcesTabProps: ContentFormSourcesTabProps;
  taxonomyTabProps: ContentFormTaxonomyTabProps;
  audienceTabProps: ContentFormAudienceTabProps;
  modalsProps: ContentFormModalsProps;
}
