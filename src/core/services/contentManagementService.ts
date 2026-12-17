import type { IClock } from '../abstractions/IClock';
import type { ILogger } from '../abstractions/ILogger';
import type {
  ContentAggregate,
  IContentRepository,
} from '../abstractions/contentRepository';
import type { ISearchNormalizer } from '../abstractions/searchNormalizer';
import type { ITaxonomyRepository } from '../abstractions/taxonomyRepository';
import { notifyCatalogDataMutated } from './catalogCacheInvalidation';
import type { AppUser } from '../domain/auth';
import {
  CONTENT_FORMATS,
  CONTENT_LANGUAGE_LABELS,
  ContentFileKind,
  ContentStatus,
  FileStorageType,
  isContentSoftDeleted,
  type AdaptiveStreamProtocol,
  type AudienceLevel,
  type ContentFile,
  type ContentFormat,
  type ContentImpactTier,
  type ContentItem,
  type ContentLanguageCode,
  type ContentSource,
  type DuplicateOverrideAudit,
  type TargetGender,
  type VideoQualityLabel,
} from '../domain/content';
import type { PermissionKey } from '../domain/permissions';
import type { StoredFileMetadata } from '../domain/storage';
import type {
  AgeGroup,
  ImpactLevel,
  Person,
  Tag,
  Topic,
} from '../domain/taxonomy';
import {
  CONTENT_SUMMARY_MAX_LENGTH,
  CONTENT_TITLE_MAX_LENGTH,
  SOURCE_TITLE_MAX_LENGTH,
  validateForPublish,
  type PublishValidationError,
} from './contentPublishValidator';
import { validateExternalUrl } from './externalLinkService';
import { FileUploadService, type UploadFileInput } from './fileUploadService';
import { validateFileCompatibilityWithContentFormat } from './fileValidationService';
import { sanitizeHtml } from './htmlSanitizer';
import { normalizeDigits } from './identifierService';
import { PermissionPolicyService } from './permissionPolicyService';
import { matchesNormalizedQuery } from './searchNormalizer';
import {
  detectStreamProtocol,
  normalizeVideoQualityLabel,
} from './adaptiveStreamService';
import { ensureUniqueSlug } from './slugService';
import { normalizeContentLanguageCode } from './subtitleService';
import { buildTopicTree, type TopicTreeNode } from './taxonomyService';
import {
  ContentRevisionService,
  parseSourcesSnapshotJson,
} from './contentRevisionService';
import {
  normalizeAudienceLevel,
  normalizeDateText,
  normalizeImpactTier,
  normalizeSpeakerName,
  normalizeTargetGender,
  parseDurationToSeconds,
  parseProductionYear,
  resolveImpactLevelIdForTier,
} from './contentIdentityService';
import {
  buildDuplicateCorpus,
  detectDuplicateContent,
  type DuplicateCheckCandidate,
  type DuplicateCheckResult,
} from './duplicateDetectionService';

export function canActorOverrideDuplicate(actor: AppUser | null): boolean {
  return Boolean(actor && actor.isActive && actor.role === 'SuperAdmin');
}

export const CONTENT_ROUTE_PATH = '#/admin/content';
export const CONTENT_PERMISSION_KEY: PermissionKey = 'content.manage';
export const SOURCE_NOTE_MAX_LENGTH = 500;
export const MAX_READ_WATCH_MINUTES = 10000;

export type ContentManagementErrorCode =
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'ENTITY_NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'INVALID_CREATED_BY_USER'
  | 'PUBLISH_VALIDATION_FAILED'
  | 'FILE_UPLOAD_FAILED'
  | 'FILE_FORMAT_MISMATCH'
  | 'REVISION_NOT_FOUND'
  | 'REVISIONS_UNAVAILABLE'
  | 'DUPLICATE_CONTENT_BLOCKED';

export interface ContentServiceResult<T = void> {
  ok: boolean;
  statusCode: 200 | 400 | 403 | 404 | 409;
  data?: T;
  errorCode?: ContentManagementErrorCode;
  messageKey?: string;
  validationErrors?: PublishValidationError[];
  duplicateCheck?: DuplicateCheckResult;
}

export interface AdminContentListFilter {
  search?: string;
  status?: 'all' | ContentStatus;
  format?: 'all' | ContentFormat;
  topicId?: 'all' | number;
  page?: number;
  pageSize?: number;
}

export interface AdminContentSummary {
  item: ContentItem;
  sourcesCount: number;
  filesCount: number;
  topicIds: number[];
  ageGroupIds: number[];
}

export interface AdminContentListResult {
  items: AdminContentSummary[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface SaveContentSourceInput {
  title: string;
  url?: string | null;
  note?: string | null;
  sortOrder?: number;
}

export interface SaveContentFileInput {
  kind: ContentFileKind;
  storageType: FileStorageType;
  storageKey?: string | null;
  externalUrl?: string | null;
  originalFileName: string;
  mimeType: string;
  sizeBytes?: number | null;
  isDownloadable: boolean;
  sortOrder?: number;
  subtitleLang?: ContentLanguageCode | null;
  subtitleLabel?: string | null;
  isDefaultTrack?: boolean;
  qualityLabel?: VideoQualityLabel | null;
  bandwidthKbps?: number | null;
  streamProtocol?: AdaptiveStreamProtocol | null;
}

export interface SaveContentDraftInput {
  id?: number | null;
  title: string;
  slug?: string;
  summary: string;
  body?: string | null;
  format: ContentFormat;
  impactLevelId?: number | null;
  readWatchMinutes?: number | string | null;
  thumbnailKey?: string | null;
  isFeatured: boolean;
  languageCode?: ContentLanguageCode | string;
  sources: SaveContentSourceInput[];
  files: SaveContentFileInput[];
  topicIds: number[];
  tagIds: number[];
  personIds: number[];
  ageGroupIds: number[];
  changeNote?: string | null;
  /** Stage 42: Complete Content Identity & 2-Tier Impact */
  targetGender?: TargetGender | string;
  publishedDate?: string | null;
  durationSeconds?: number | string | null;
  isInternational?: boolean;
  audienceLevel?: AudienceLevel | string;
  productionYear?: number | string | null;
  reviewDueDate?: string | null;
  speakerName?: string | null;
  impactTier?: ContentImpactTier | string | null;
  /** Stage 45: Fast SHA-256 fingerprints of uploaded media files */
  mediaFingerprints?: string[];
  /** Stage 45: SuperAdmin-only explicit duplicate override confirmation */
  duplicateOverrideConfirmed?: boolean;
  /** Stage 45: Optional SuperAdmin note explaining why duplicate was approved */
  duplicateOverrideNote?: string | null;
}

export interface ContentTaxonomyOptions {
  topics: Topic[];
  topicTree: TopicTreeNode[];
  tags: Tag[];
  persons: Person[];
  impactLevels: ImpactLevel[];
  activeAgeGroups: AgeGroup[];
}

export interface PublicContentSummary {
  item: ContentItem;
  ageGroupIds: number[];
  topicIds: number[];
  topicNames: string[];
}

function parseOptionalPositiveMinutes(
  value: number | string | null | undefined,
): { valid: boolean; parsed: number | null } {
  if (value === null || value === undefined || String(value).trim() === '') {
    return { valid: true, parsed: null };
  }
  const normalized = normalizeDigits(String(value)).trim();
  if (!/^\d+$/.test(normalized)) {
    return { valid: false, parsed: null };
  }
  const num = Number(normalized);
  if (!Number.isSafeInteger(num) || num <= 0 || num > MAX_READ_WATCH_MINUTES) {
    return { valid: false, parsed: null };
  }
  return { valid: true, parsed: num };
}

function isValidFormat(value: unknown): value is ContentFormat {
  return typeof value === 'string' && (CONTENT_FORMATS as readonly string[]).includes(value);
}

export class ContentManagementService {
  private readonly contentRepository: IContentRepository;
  private readonly taxonomyRepository: ITaxonomyRepository;
  private readonly policyService: PermissionPolicyService;
  private readonly fileUploadService: FileUploadService;
  private readonly searchNormalizer: ISearchNormalizer;
  private readonly clock: IClock;
  private readonly logger: ILogger;
  private readonly revisionService?: ContentRevisionService;

  constructor(
    contentRepository: IContentRepository,
    taxonomyRepository: ITaxonomyRepository,
    policyService: PermissionPolicyService,
    fileUploadService: FileUploadService,
    searchNormalizer: ISearchNormalizer,
    clock: IClock,
    logger: ILogger,
    revisionService?: ContentRevisionService,
  ) {
    this.contentRepository = contentRepository;
    this.taxonomyRepository = taxonomyRepository;
    this.policyService = policyService;
    this.fileUploadService = fileUploadService;
    this.searchNormalizer = searchNormalizer;
    this.clock = clock;
    this.logger = logger;
    this.revisionService = revisionService;
  }

  private async authorizeContent<T>(
    actor: AppUser | null,
    routePath: string = CONTENT_ROUTE_PATH,
  ): Promise<ContentServiceResult<T> | null> {
    const auth = await this.policyService.authorizePermission(
      actor,
      CONTENT_PERMISSION_KEY,
      routePath,
    );
    if (auth.allowed) {
      return null;
    }
    return {
      ok: false,
      statusCode: auth.statusCode,
      errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
      messageKey: auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
    };
  }

  private async loadAggregateInternal(contentId: number): Promise<ContentAggregate | null> {
    const item = await this.contentRepository.getContentItemById(contentId);
    if (!item) {
      return null;
    }
    const [sources, files, topicIds, tagIds, personIds, ageGroupIds] = await Promise.all([
      this.contentRepository.getSourcesByContentId(contentId),
      this.contentRepository.getFilesByContentId(contentId),
      this.contentRepository.getTopicIdsByContentId(contentId),
      this.contentRepository.getTagIdsByContentId(contentId),
      this.contentRepository.getPersonIdsByContentId(contentId),
      this.contentRepository.getAgeGroupIdsByContentId(contentId),
    ]);

    return {
      item,
      sources,
      files,
      topicIds,
      tagIds,
      personIds,
      ageGroupIds,
    };
  }

  private async buildNormalizedSearchTextFor(params: {
    title: string;
    summary: string;
    bodyHtml: string | null;
    topicIds: readonly number[];
    tagIds: readonly number[];
    personIds: readonly number[];
    sources: readonly Pick<ContentSource, 'title'>[];
    speakerName?: string | null;
  }): Promise<string> {
    const [allTopics, allTags, allPersons] = await Promise.all([
      this.taxonomyRepository.getAllTopics(),
      this.taxonomyRepository.getAllTags(),
      this.taxonomyRepository.getAllPersons(),
    ]);

    const topicSet = new Set(params.topicIds);
    const tagSet = new Set(params.tagIds);
    const personSet = new Set(params.personIds);
    const personNames = allPersons.filter((x) => personSet.has(x.id)).map((x) => x.name);
    if (params.speakerName && params.speakerName.trim()) {
      personNames.push(params.speakerName.trim());
    }

    return this.searchNormalizer.buildSearchText({
      title: params.title,
      summary: params.summary,
      bodyHtml: params.bodyHtml,
      topicNames: allTopics.filter((x) => topicSet.has(x.id)).map((x) => x.name),
      tagNames: allTags.filter((x) => tagSet.has(x.id)).map((x) => x.name),
      personNames,
      sourceTitles: params.sources.map((s) => s.title),
    });
  }

  public async getTaxonomyOptionsForContent(
    actor: AppUser | null,
  ): Promise<ContentServiceResult<ContentTaxonomyOptions>> {
    const denied = await this.authorizeContent<ContentTaxonomyOptions>(actor);
    if (denied) return denied;

    const [topics, tags, persons, impactLevels, allAgeGroups] = await Promise.all([
      this.taxonomyRepository.getAllTopics(),
      this.taxonomyRepository.getAllTags(),
      this.taxonomyRepository.getAllPersons(),
      this.taxonomyRepository.getAllImpactLevels(),
      this.taxonomyRepository.getAllAgeGroups(),
    ]);

    const sortedTopics = [...topics].sort(
      (a, b) => a.sortOrder - b.sortOrder || a.id - b.id,
    );
    const topicTree = buildTopicTree(sortedTopics, new Map());
    const sortedTags = [...tags].sort((a, b) => a.name.localeCompare(b.name, 'fa'));
    const sortedPersons = [...persons].sort((a, b) => a.name.localeCompare(b.name, 'fa'));
    const sortedImpacts = [...impactLevels].sort(
      (a, b) => a.sortOrder - b.sortOrder || a.id - b.id,
    );
    const activeAgeGroups = allAgeGroups
      .filter((group) => group.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);

    return {
      ok: true,
      statusCode: 200,
      data: {
        topics: sortedTopics,
        topicTree,
        tags: sortedTags,
        persons: sortedPersons,
        impactLevels: sortedImpacts,
        activeAgeGroups,
      },
    };
  }

  public async listAdminContents(
    actor: AppUser | null,
    filter: AdminContentListFilter = {},
  ): Promise<ContentServiceResult<AdminContentListResult>> {
    const denied = await this.authorizeContent<AdminContentListResult>(actor);
    if (denied) return denied;

    const [allItems, allSources, allFiles, allContentTopics, allContentAgeGroups] =
      await Promise.all([
        this.contentRepository.getAllContentItems(),
        this.contentRepository.getAllSources(),
        this.contentRepository.getAllFiles(),
        this.contentRepository.getAllContentTopics(),
        this.contentRepository.getAllContentAgeGroups(),
      ]);

    const sourcesCountMap = new Map<number, number>();
    for (const s of allSources) {
      sourcesCountMap.set(s.contentId, (sourcesCountMap.get(s.contentId) ?? 0) + 1);
    }

    const filesCountMap = new Map<number, number>();
    for (const f of allFiles) {
      filesCountMap.set(f.contentId, (filesCountMap.get(f.contentId) ?? 0) + 1);
    }

    const topicIdsMap = new Map<number, number[]>();
    for (const ct of allContentTopics) {
      const arr = topicIdsMap.get(ct.contentId) ?? [];
      arr.push(ct.topicId);
      topicIdsMap.set(ct.contentId, arr);
    }

    const ageGroupIdsMap = new Map<number, number[]>();
    for (const cag of allContentAgeGroups) {
      const arr = ageGroupIdsMap.get(cag.contentId) ?? [];
      arr.push(cag.ageGroupId);
      ageGroupIdsMap.set(cag.contentId, arr);
    }

    const filtered = allItems
      .filter((item) => {
        if (isContentSoftDeleted(item)) {
          return false;
        }
        if (filter.status && filter.status !== 'all' && item.status !== filter.status) {
          return false;
        }
        if (filter.format && filter.format !== 'all' && item.format !== filter.format) {
          return false;
        }
        if (filter.topicId && filter.topicId !== 'all') {
          const itemTopics = topicIdsMap.get(item.id) ?? [];
          if (!itemTopics.includes(filter.topicId)) {
            return false;
          }
        }
        if (filter.search && filter.search.trim().length > 0) {
          return matchesNormalizedQuery(
            this.searchNormalizer,
            [item.searchText, item.title, item.summary, item.slug],
            filter.search,
          );
        }
        return true;
      })
      .sort((a, b) => {
        const dateCompare = b.updatedAt.localeCompare(a.updatedAt);
        return dateCompare !== 0 ? dateCompare : b.id - a.id;
      });

    const pageSize = Math.max(1, filter.pageSize ?? 10);
    const totalCount = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
    const page = Math.min(Math.max(1, filter.page ?? 1), totalPages);
    const startIdx = (page - 1) * pageSize;

    const pagedItems: AdminContentSummary[] = filtered
      .slice(startIdx, startIdx + pageSize)
      .map((item) => ({
        item,
        sourcesCount: sourcesCountMap.get(item.id) ?? 0,
        filesCount: filesCountMap.get(item.id) ?? 0,
        topicIds: topicIdsMap.get(item.id) ?? [],
        ageGroupIds: ageGroupIdsMap.get(item.id) ?? [],
      }));

    return {
      ok: true,
      statusCode: 200,
      data: {
        items: pagedItems,
        totalCount,
        page,
        pageSize,
        totalPages,
      },
    };
  }

  public async getContentAggregate(
    actor: AppUser | null,
    contentId: number,
  ): Promise<ContentServiceResult<ContentAggregate>> {
    const denied = await this.authorizeContent<ContentAggregate>(
      actor,
      `${CONTENT_ROUTE_PATH}/edit/${contentId}`,
    );
    if (denied) return denied;

    const aggregate = await this.loadAggregateInternal(contentId);
    if (!aggregate) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'ENTITY_NOT_FOUND',
        messageKey: 'admin.content.error.notFound',
      };
    }

    return {
      ok: true,
      statusCode: 200,
      data: aggregate,
    };
  }

  public async uploadThumbnailAsync(
    actor: AppUser | null,
    fileInput: Omit<UploadFileInput, 'visibility'>,
  ): Promise<ContentServiceResult<StoredFileMetadata>> {
    const res = await this.fileUploadService.uploadFileAsync(
      actor,
      {
        ...fileInput,
        visibility: 'public',
      },
      {
        allowedPermissions: [CONTENT_PERMISSION_KEY],
        routePath: CONTENT_ROUTE_PATH,
      },
    );

    if (!res.ok || !res.metadata) {
      return {
        ok: false,
        statusCode: res.statusCode,
        errorCode:
          res.statusCode === 404
            ? 'NOT_FOUND'
            : res.statusCode === 403
              ? 'FORBIDDEN'
              : 'FILE_UPLOAD_FAILED',
        messageKey: res.messageKey ?? 'storage.error.generic',
      };
    }

    return {
      ok: true,
      statusCode: 200,
      data: res.metadata,
    };
  }

  public async uploadContentFileAsync(
    actor: AppUser | null,
    fileInput: Omit<UploadFileInput, 'visibility'>,
    compatibilityContext?: {
      contentFormat?: ContentFormat;
      fileKind?: ContentFileKind;
    },
  ): Promise<ContentServiceResult<StoredFileMetadata>> {
    if (compatibilityContext?.contentFormat) {
      const targetKind = compatibilityContext.fileKind ?? ContentFileKind.Main;
      const compat = validateFileCompatibilityWithContentFormat(
        compatibilityContext.contentFormat,
        targetKind,
        fileInput.originalFileName,
      );
      if (!compat.isValid) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'FILE_FORMAT_MISMATCH',
          messageKey: 'admin.content.error.formatFileMismatch',
        };
      }
    }

    const res = await this.fileUploadService.uploadFileAsync(
      actor,
      {
        ...fileInput,
        visibility: 'private',
      },
      {
        allowedPermissions: [CONTENT_PERMISSION_KEY],
        routePath: CONTENT_ROUTE_PATH,
      },
    );

    if (!res.ok || !res.metadata) {
      return {
        ok: false,
        statusCode: res.statusCode,
        errorCode:
          res.statusCode === 404
            ? 'NOT_FOUND'
            : res.statusCode === 403
              ? 'FORBIDDEN'
              : 'FILE_UPLOAD_FAILED',
        messageKey: res.messageKey ?? 'storage.error.generic',
      };
    }

    return {
      ok: true,
      statusCode: 200,
      data: res.metadata,
    };
  }

  public async deleteStoredFileAsync(
    actor: AppUser | null,
    storageKey: string,
  ): Promise<ContentServiceResult<void>> {
    const res = await this.fileUploadService.deleteFileAsync(actor, storageKey, {
      allowedPermissions: [CONTENT_PERMISSION_KEY],
      routePath: CONTENT_ROUTE_PATH,
    });
    if (!res.ok) {
      return {
        ok: false,
        statusCode: res.statusCode,
        errorCode: res.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey: res.messageKey,
      };
    }
    return {
      ok: true,
      statusCode: 200,
    };
  }

  public async checkDuplicatesAsync(
    actor: AppUser | null,
    candidate: DuplicateCheckCandidate,
  ): Promise<ContentServiceResult<DuplicateCheckResult>> {
    const denied = await this.authorizeContent<DuplicateCheckResult>(actor);
    if (denied) return denied;

    const [allItems, allSources, allFiles] = await Promise.all([
      this.contentRepository.getAllContentItems(),
      this.contentRepository.getAllSources(),
      this.contentRepository.getAllFiles(),
    ]);
    const corpus = buildDuplicateCorpus(allItems, allSources, allFiles);
    const result = detectDuplicateContent(candidate, corpus, this.searchNormalizer);
    return {
      ok: true,
      statusCode: 200,
      data: result,
    };
  }

  public async saveDraft(
    actor: AppUser | null,
    input: SaveContentDraftInput,
  ): Promise<ContentServiceResult<ContentAggregate>> {
    const isEdit = typeof input.id === 'number' && input.id > 0;
    const denied = await this.authorizeContent<ContentAggregate>(
      actor,
      isEdit ? `${CONTENT_ROUTE_PATH}/edit/${input.id}` : `${CONTENT_ROUTE_PATH}/new`,
    );
    if (denied || !actor) return denied!;

    const creatorExists = await this.contentRepository.userExists(actor.id);
    if (!creatorExists) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_CREATED_BY_USER',
        messageKey: 'content.error.invalidCreatedByUser',
      };
    }

    const trimmedTitle = (input.title ?? '').trim();
    if (!trimmedTitle) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'VALIDATION_ERROR',
        messageKey: 'publish.error.titleRequired',
      };
    }
    if (trimmedTitle.length > CONTENT_TITLE_MAX_LENGTH) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'VALIDATION_ERROR',
        messageKey: 'publish.error.titleTooLong',
      };
    }

    const trimmedSummary = (input.summary ?? '').trim();
    if (trimmedSummary.length > CONTENT_SUMMARY_MAX_LENGTH) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'VALIDATION_ERROR',
        messageKey: 'publish.error.summaryTooLong',
      };
    }

    if (!isValidFormat(input.format)) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'VALIDATION_ERROR',
        messageKey: 'publish.error.invalidFormat',
      };
    }

    const minutesCheck = parseOptionalPositiveMinutes(input.readWatchMinutes);
    if (!minutesCheck.valid) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'VALIDATION_ERROR',
        messageKey: 'admin.content.error.invalidMinutes',
      };
    }

    const durationCheck = parseDurationToSeconds(input.durationSeconds);
    if (!durationCheck.valid) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'VALIDATION_ERROR',
        messageKey: 'admin.content.error.invalidDuration',
      };
    }

    const productionYearCheck = parseProductionYear(input.productionYear);
    if (!productionYearCheck.valid) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'VALIDATION_ERROR',
        messageKey: 'admin.content.error.invalidProductionYear',
      };
    }

    // Validate sources
    const normalizedSources: Omit<ContentSource, 'id'>[] = [];
    for (let i = 0; i < (input.sources ?? []).length; i += 1) {
      const src = input.sources[i];
      const srcTitle = (src.title ?? '').trim();
      if (!srcTitle || srcTitle.length > SOURCE_TITLE_MAX_LENGTH) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'VALIDATION_ERROR',
          messageKey: 'admin.content.error.invalidSourceTitle',
        };
      }

      const srcNote = (src.note ?? '').trim();
      if (srcNote.length > SOURCE_NOTE_MAX_LENGTH) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'VALIDATION_ERROR',
          messageKey: 'admin.content.error.invalidSourceNote',
        };
      }

      let normalizedSourceUrl: string | null = null;
      const rawUrl = (src.url ?? '').trim();
      if (rawUrl) {
        const urlCheck = validateExternalUrl(rawUrl);
        if (!urlCheck.isValid || !urlCheck.normalizedUrl) {
          return {
            ok: false,
            statusCode: 400,
            errorCode: 'VALIDATION_ERROR',
            messageKey: 'admin.content.error.invalidUrl',
          };
        }
        normalizedSourceUrl = urlCheck.normalizedUrl;
      }

      normalizedSources.push({
        contentId: input.id ?? 0,
        title: srcTitle,
        url: normalizedSourceUrl,
        note: srcNote || null,
        sortOrder: src.sortOrder ?? i + 1,
      });
    }

    // Validate files (enforce Rule 3.6: external links always have isDownloadable = false)
    const normalizedFiles: Omit<ContentFile, 'id'>[] = [];
    let hasDefaultSubtitleTrack = false;
    for (let i = 0; i < (input.files ?? []).length; i += 1) {
      const f = input.files[i];
      const isSubtitle = f.kind === ContentFileKind.Subtitle;
      const isStreamManifest = f.kind === ContentFileKind.StreamManifest;
      let subtitleFields: Pick<
        ContentFile,
        'subtitleLang' | 'subtitleLabel' | 'isDefaultTrack'
      > = {};

      if (isSubtitle) {
        const subLang = normalizeContentLanguageCode(f.subtitleLang);
        const rawLabel = (f.subtitleLabel ?? '').trim().slice(0, 60);
        const isDefault = Boolean(f.isDefaultTrack) && !hasDefaultSubtitleTrack;
        if (isDefault) {
          hasDefaultSubtitleTrack = true;
        }
        subtitleFields = {
          subtitleLang: subLang,
          subtitleLabel: rawLabel || CONTENT_LANGUAGE_LABELS[subLang],
          isDefaultTrack: isDefault,
        };
      }

      const normalizedQuality = normalizeVideoQualityLabel(f.qualityLabel);
      const normalizedBandwidth =
        typeof f.bandwidthKbps === 'number' &&
        Number.isFinite(f.bandwidthKbps) &&
        f.bandwidthKbps > 0
          ? Math.round(f.bandwidthKbps)
          : null;
      const detectedProtocol: AdaptiveStreamProtocol | null =
        f.streamProtocol ??
        (isStreamManifest
          ? detectStreamProtocol(
              f.externalUrl || f.originalFileName || f.storageKey || '',
              f.mimeType,
            )
          : null);

      const adaptiveFields: Pick<
        ContentFile,
        'qualityLabel' | 'bandwidthKbps' | 'streamProtocol'
      > = {
        ...(normalizedQuality ? { qualityLabel: normalizedQuality } : {}),
        ...(normalizedBandwidth !== null ? { bandwidthKbps: normalizedBandwidth } : {}),
        ...(detectedProtocol ? { streamProtocol: detectedProtocol } : {}),
      };

      if (f.storageType === FileStorageType.External) {
        const urlCheck = validateExternalUrl(f.externalUrl);
        if (!urlCheck.isValid || !urlCheck.normalizedUrl) {
          return {
            ok: false,
            statusCode: 400,
            errorCode: 'VALIDATION_ERROR',
            messageKey: 'admin.content.error.invalidExternalFileUrl',
          };
        }
        const fileName = (f.originalFileName ?? '').trim();
        if (!fileName) {
          return {
            ok: false,
            statusCode: 400,
            errorCode: 'VALIDATION_ERROR',
            messageKey: 'admin.content.error.externalFileNameRequired',
          };
        }

        const defaultExternalMime = isSubtitle
          ? 'text/vtt'
          : isStreamManifest
            ? detectedProtocol === 'dash'
              ? 'application/dash+xml'
              : 'application/vnd.apple.mpegurl'
            : 'text/html';

        normalizedFiles.push({
          contentId: input.id ?? 0,
          kind: f.kind,
          storageType: FileStorageType.External,
          storageKey: null,
          externalUrl: urlCheck.normalizedUrl,
          originalFileName: fileName,
          mimeType: f.mimeType || defaultExternalMime,
          sizeBytes: null,
          isDownloadable: false, // Rule 3.6: never downloadable for external links
          sortOrder: f.sortOrder ?? i + 1,
          ...subtitleFields,
          ...adaptiveFields,
        });
      } else {
        const key = (f.storageKey ?? '').trim();
        if (!key) {
          return {
            ok: false,
            statusCode: 400,
            errorCode: 'VALIDATION_ERROR',
            messageKey: 'admin.content.error.localFileMissingKey',
          };
        }
        const defaultLocalMime = isSubtitle
          ? 'text/vtt'
          : isStreamManifest
            ? detectedProtocol === 'dash'
              ? 'application/dash+xml'
              : 'application/vnd.apple.mpegurl'
            : 'application/octet-stream';

        normalizedFiles.push({
          contentId: input.id ?? 0,
          kind: f.kind,
          storageType:
            f.storageType === FileStorageType.S3
              ? FileStorageType.S3
              : FileStorageType.Local,
          storageKey: key,
          externalUrl: null,
          originalFileName: (f.originalFileName ?? '').trim() || key,
          mimeType: f.mimeType || defaultLocalMime,
          sizeBytes: f.sizeBytes ?? null,
          isDownloadable: isSubtitle || isStreamManifest ? false : Boolean(f.isDownloadable),
          sortOrder: f.sortOrder ?? i + 1,
          ...subtitleFields,
          ...adaptiveFields,
        });
      }
    }

    const sanitizedBody = sanitizeHtml(input.body);
    const cleanedBody = sanitizedBody.length > 0 ? sanitizedBody : null;
    const cleanedThumbnail =
      typeof input.thumbnailKey === 'string' && input.thumbnailKey.trim().length > 0
        ? input.thumbnailKey.trim()
        : null;

    let existingItem: ContentItem | null = null;
    if (isEdit) {
      existingItem = await this.contentRepository.getContentItemById(input.id!);
      if (!existingItem) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'ENTITY_NOT_FOUND',
          messageKey: 'admin.content.error.notFound',
        };
      }
    }

    // If editing already-Published content, preserve publish integrity
    if (existingItem && existingItem.status === ContentStatus.Published) {
      const check = validateForPublish({
        item: {
          title: trimmedTitle,
          summary: trimmedSummary,
          body: cleanedBody,
          format: input.format,
          thumbnailKey: cleanedThumbnail,
        },
        topicIds: input.topicIds ?? [],
        sources: normalizedSources,
        files: normalizedFiles,
      });

      if (!check.isValid) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'PUBLISH_VALIDATION_FAILED',
          messageKey: check.errors[0]?.messageKey,
          validationErrors: check.errors,
        };
      }
    }

    const [allItems, allSources, allFiles] = await Promise.all([
      this.contentRepository.getAllContentItems(),
      this.contentRepository.getAllSources(),
      this.contentRepository.getAllFiles(),
    ]);

    const resolvedFingerprints = Array.from(
      new Set(
        (input.mediaFingerprints !== undefined
          ? input.mediaFingerprints
          : (existingItem?.mediaFingerprints ?? [])
        )
          .map((fp) => fp.trim())
          .filter((fp) => fp.length > 0),
      ),
    );

    const candidateSourceUrls: string[] = [
      ...normalizedSources.map((s) => s.url).filter((u): u is string => Boolean(u)),
      ...normalizedFiles.map((f) => f.externalUrl).filter((u): u is string => Boolean(u)),
    ];

    const duplicateCorpus = buildDuplicateCorpus(allItems, allSources, allFiles);
    const duplicateCheck = detectDuplicateContent(
      {
        title: trimmedTitle,
        summary: trimmedSummary,
        body: cleanedBody,
        sourceUrls: candidateSourceUrls,
        mediaFingerprints: resolvedFingerprints,
        excludeContentId: existingItem?.id ?? null,
      },
      duplicateCorpus,
      this.searchNormalizer,
    );

    let duplicateOverrideAudit: DuplicateOverrideAudit | undefined = existingItem?.duplicateOverride;
    if (duplicateCheck.isBlocked) {
      const canOverride = canActorOverrideDuplicate(actor);
      if (!canOverride || !input.duplicateOverrideConfirmed) {
        this.logger.warn('CONTENT_DUPLICATE_BLOCKED', {
          actorId: actor.id,
          actorRole: actor.role,
          title: trimmedTitle,
          highestScore: duplicateCheck.highestScore,
          matchedIds: duplicateCheck.matches
            .map((m) => m.contentId)
            .filter((id): id is number => id !== null),
          canOverride,
        });
        return {
          ok: false,
          statusCode: 409,
          errorCode: 'DUPLICATE_CONTENT_BLOCKED',
          messageKey: 'admin.duplicates45.error.blocked',
          duplicateCheck,
        };
      }

      const overrideNow = this.clock.nowUtcIso();
      const matchedIds = duplicateCheck.matches
        .filter((m) => m.contentId !== null)
        .map((m) => String(m.contentId));
      const overrideNote = (input.duplicateOverrideNote ?? '').trim() || undefined;
      duplicateOverrideAudit = {
        approvedBy: actor.displayName?.trim() || actor.email || String(actor.id),
        approvedAt: overrideNow,
        matchedIds,
        note: overrideNote,
      };
      this.logger.warn('ADMIN_DUPLICATE_OVERRIDE_APPROVED', {
        actorId: actor.id,
        actorRole: actor.role,
        approvedBy: duplicateOverrideAudit.approvedBy,
        title: trimmedTitle,
        highestScore: duplicateCheck.highestScore,
        matchedIds,
        note: overrideNote ?? null,
      });
    }

    const otherSlugs = allItems
      .filter((item) => !existingItem || item.id !== existingItem.id)
      .map((item) => item.slug);
    const slugSource = (input.slug ?? '').trim() || trimmedTitle;
    const uniqueSlug = ensureUniqueSlug(slugSource, otherSlugs);

    const uniqueTopicIds = Array.from(new Set(input.topicIds ?? []));
    const uniqueTagIds = Array.from(new Set(input.tagIds ?? []));
    const uniquePersonIds = Array.from(new Set(input.personIds ?? []));
    const uniqueAgeGroupIds = Array.from(new Set(input.ageGroupIds ?? []));

    const resolvedSpeakerName =
      input.speakerName !== undefined
        ? normalizeSpeakerName(input.speakerName)
        : (existingItem?.speakerName ?? null);
    const resolvedTargetGender =
      input.targetGender !== undefined
        ? normalizeTargetGender(input.targetGender)
        : normalizeTargetGender(existingItem?.targetGender);
    const resolvedPublishedDate =
      input.publishedDate !== undefined
        ? normalizeDateText(input.publishedDate)
        : (existingItem?.publishedDate ?? null);
    const resolvedDurationSeconds =
      input.durationSeconds !== undefined
        ? durationCheck.seconds
        : (existingItem?.durationSeconds ?? null);
    const resolvedMinutes =
      minutesCheck.parsed ??
      (resolvedDurationSeconds && resolvedDurationSeconds > 0
        ? Math.max(1, Math.round(resolvedDurationSeconds / 60))
        : null);
    const resolvedIsInternational =
      input.isInternational !== undefined
        ? Boolean(input.isInternational)
        : Boolean(existingItem?.isInternational);
    const resolvedAudienceLevel =
      input.audienceLevel !== undefined
        ? normalizeAudienceLevel(input.audienceLevel)
        : normalizeAudienceLevel(existingItem?.audienceLevel);
    const resolvedProductionYear =
      input.productionYear !== undefined
        ? productionYearCheck.year
        : (existingItem?.productionYear ?? null);
    const resolvedReviewDueDate =
      input.reviewDueDate !== undefined
        ? normalizeDateText(input.reviewDueDate)
        : (existingItem?.reviewDueDate ?? null);

    const allImpactLevels = await this.taxonomyRepository.getAllImpactLevels();
    const resolvedImpactTier = normalizeImpactTier(
      {
        impactTier:
          input.impactTier !== undefined
            ? input.impactTier
            : input.impactLevelId !== undefined
              ? undefined
              : existingItem?.impactTier,
        impactLevelId:
          input.impactLevelId !== undefined
            ? input.impactLevelId
            : (existingItem?.impactLevelId ?? null),
      },
      allImpactLevels,
    );
    const resolvedImpactLevelId =
      input.impactLevelId !== undefined
        ? input.impactLevelId
        : input.impactTier !== undefined
          ? resolveImpactLevelIdForTier(
              resolvedImpactTier,
              allImpactLevels,
              existingItem?.impactLevelId ?? null,
            )
          : (existingItem?.impactLevelId ?? null);

    const searchText = await this.buildNormalizedSearchTextFor({
      title: trimmedTitle,
      summary: trimmedSummary,
      bodyHtml: cleanedBody,
      topicIds: uniqueTopicIds,
      tagIds: uniqueTagIds,
      personIds: uniquePersonIds,
      sources: normalizedSources,
      speakerName: resolvedSpeakerName,
    });

    const nowIso = this.clock.nowUtcIso();
    const resolvedLanguageCode = normalizeContentLanguageCode(
      input.languageCode ?? existingItem?.languageCode,
    );
    let savedItem: ContentItem;

    if (!existingItem) {
      savedItem = await this.contentRepository.createContentItem({
        title: trimmedTitle,
        slug: uniqueSlug,
        summary: trimmedSummary,
        body: cleanedBody,
        format: input.format,
        impactLevelId: resolvedImpactLevelId,
        impactTier: resolvedImpactTier,
        status: ContentStatus.Draft,
        publishedAt: null,
        readWatchMinutes: resolvedMinutes,
        thumbnailKey: cleanedThumbnail,
        isFeatured: Boolean(input.isFeatured),
        languageCode: resolvedLanguageCode,
        searchText,
        viewCount: 0,
        downloadCount: 0,
        likeCount: 0,
        createdById: actor.id,
        createdAt: nowIso,
        updatedAt: nowIso,
        targetGender: resolvedTargetGender,
        publishedDate: resolvedPublishedDate,
        durationSeconds: resolvedDurationSeconds,
        isInternational: resolvedIsInternational,
        audienceLevel: resolvedAudienceLevel,
        productionYear: resolvedProductionYear,
        reviewDueDate: resolvedReviewDueDate,
        speakerName: resolvedSpeakerName,
        mediaFingerprints: resolvedFingerprints.length > 0 ? resolvedFingerprints : undefined,
        duplicateOverride: duplicateOverrideAudit,
      });
    } else {
      savedItem = {
        ...existingItem,
        title: trimmedTitle,
        slug: uniqueSlug,
        summary: trimmedSummary,
        body: cleanedBody,
        format: input.format,
        impactLevelId: resolvedImpactLevelId,
        impactTier: resolvedImpactTier,
        readWatchMinutes: resolvedMinutes,
        thumbnailKey: cleanedThumbnail,
        isFeatured: Boolean(input.isFeatured),
        languageCode: resolvedLanguageCode,
        searchText,
        updatedAt: nowIso,
        targetGender: resolvedTargetGender,
        publishedDate: resolvedPublishedDate,
        durationSeconds: resolvedDurationSeconds,
        isInternational: resolvedIsInternational,
        audienceLevel: resolvedAudienceLevel,
        productionYear: resolvedProductionYear,
        reviewDueDate: resolvedReviewDueDate,
        speakerName: resolvedSpeakerName,
        mediaFingerprints: resolvedFingerprints.length > 0 ? resolvedFingerprints : undefined,
        duplicateOverride: duplicateOverrideAudit,
      };
      await this.contentRepository.updateContentItem(savedItem);
    }

    const [savedSources, savedFiles] = await Promise.all([
      this.contentRepository.replaceSources(
        savedItem.id,
        normalizedSources.map((s) => ({ ...s, contentId: savedItem.id })),
      ),
      this.contentRepository.replaceFiles(
        savedItem.id,
        normalizedFiles.map((f) => ({ ...f, contentId: savedItem.id })),
      ),
      this.contentRepository.replaceContentTopics(savedItem.id, uniqueTopicIds),
      this.contentRepository.replaceContentTags(savedItem.id, uniqueTagIds),
      this.contentRepository.replaceContentPersons(savedItem.id, uniquePersonIds),
      this.contentRepository.replaceContentAgeGroups(savedItem.id, uniqueAgeGroupIds),
    ]);

    const savedAggregate: ContentAggregate = {
      item: savedItem,
      sources: savedSources,
      files: savedFiles,
      topicIds: uniqueTopicIds,
      tagIds: uniqueTagIds,
      personIds: uniquePersonIds,
      ageGroupIds: uniqueAgeGroupIds,
    };

    if (this.revisionService) {
      await this.revisionService.recordSnapshotInternalAsync({
        aggregate: savedAggregate,
        actor,
        eventType: isEdit ? 'updated' : 'created',
        changeNote: input.changeNote ?? null,
      });
    }

    this.logger.info(isEdit ? 'ADMIN_CONTENT_UPDATED' : 'ADMIN_CONTENT_CREATED', {
      actorId: actor.id,
      contentId: savedItem.id,
      slug: savedItem.slug,
      status: savedItem.status,
    });

    notifyCatalogDataMutated(this.contentRepository);

    return {
      ok: true,
      statusCode: 200,
      data: savedAggregate,
    };
  }

  public async publishContent(
    actor: AppUser | null,
    contentId: number,
    changeNote?: string | null,
  ): Promise<ContentServiceResult<ContentAggregate>> {
    const denied = await this.authorizeContent<ContentAggregate>(actor);
    if (denied || !actor) return denied!;

    const aggregate = await this.loadAggregateInternal(contentId);
    if (!aggregate) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'ENTITY_NOT_FOUND',
        messageKey: 'admin.content.error.notFound',
      };
    }

    const validation = validateForPublish({
      item: aggregate.item,
      topicIds: aggregate.topicIds,
      sources: aggregate.sources,
      files: aggregate.files,
    });

    if (!validation.isValid) {
      this.logger.warn('ADMIN_CONTENT_PUBLISH_REJECTED', {
        actorId: actor.id,
        contentId,
        errorCodes: validation.errors.map((e) => e.code),
      });
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'PUBLISH_VALIDATION_FAILED',
        messageKey: validation.errors[0]?.messageKey,
        validationErrors: validation.errors,
      };
    }

    const nowIso = this.clock.nowUtcIso();
    const updatedSearchText = await this.buildNormalizedSearchTextFor({
      title: aggregate.item.title,
      summary: aggregate.item.summary,
      bodyHtml: aggregate.item.body,
      topicIds: aggregate.topicIds,
      tagIds: aggregate.tagIds,
      personIds: aggregate.personIds,
      sources: aggregate.sources,
    });

    const updatedItem: ContentItem = {
      ...aggregate.item,
      status: ContentStatus.Published,
      publishedAt: aggregate.item.publishedAt ?? nowIso,
      updatedAt: nowIso,
      searchText: updatedSearchText,
    };

    await this.contentRepository.updateContentItem(updatedItem);

    const publishedAggregate: ContentAggregate = {
      ...aggregate,
      item: updatedItem,
    };

    if (this.revisionService) {
      await this.revisionService.recordSnapshotInternalAsync({
        aggregate: publishedAggregate,
        actor,
        eventType: 'published',
        changeNote: changeNote ?? null,
      });
    }

    this.logger.info('ADMIN_CONTENT_PUBLISHED', {
      actorId: actor.id,
      contentId: updatedItem.id,
      slug: updatedItem.slug,
      publishedAt: updatedItem.publishedAt,
    });

    notifyCatalogDataMutated(this.contentRepository);

    return {
      ok: true,
      statusCode: 200,
      data: publishedAggregate,
    };
  }

  public async archiveContent(
    actor: AppUser | null,
    contentId: number,
    changeNote?: string | null,
  ): Promise<ContentServiceResult<ContentItem>> {
    const denied = await this.authorizeContent<ContentItem>(actor);
    if (denied || !actor) return denied!;

    const aggregate = await this.loadAggregateInternal(contentId);
    if (!aggregate) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'ENTITY_NOT_FOUND',
        messageKey: 'admin.content.error.notFound',
      };
    }

    const updated: ContentItem = {
      ...aggregate.item,
      status: ContentStatus.Archived,
      updatedAt: this.clock.nowUtcIso(),
    };
    await this.contentRepository.updateContentItem(updated);

    if (this.revisionService) {
      await this.revisionService.recordSnapshotInternalAsync({
        aggregate: { ...aggregate, item: updated },
        actor,
        eventType: 'archived',
        changeNote: changeNote ?? null,
      });
    }

    this.logger.info('ADMIN_CONTENT_ARCHIVED', {
      actorId: actor.id,
      contentId: updated.id,
      slug: updated.slug,
    });

    notifyCatalogDataMutated(this.contentRepository);

    return {
      ok: true,
      statusCode: 200,
      data: updated,
    };
  }

  public async restoreToDraft(
    actor: AppUser | null,
    contentId: number,
    changeNote?: string | null,
  ): Promise<ContentServiceResult<ContentItem>> {
    const denied = await this.authorizeContent<ContentItem>(actor);
    if (denied || !actor) return denied!;

    const aggregate = await this.loadAggregateInternal(contentId);
    if (!aggregate) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'ENTITY_NOT_FOUND',
        messageKey: 'admin.content.error.notFound',
      };
    }

    const updated: ContentItem = {
      ...aggregate.item,
      status: ContentStatus.Draft,
      updatedAt: this.clock.nowUtcIso(),
    };
    await this.contentRepository.updateContentItem(updated);

    if (this.revisionService) {
      await this.revisionService.recordSnapshotInternalAsync({
        aggregate: { ...aggregate, item: updated },
        actor,
        eventType: 'restored_to_draft',
        changeNote: changeNote ?? null,
      });
    }

    this.logger.info('ADMIN_CONTENT_RESTORED_TO_DRAFT', {
      actorId: actor.id,
      contentId: updated.id,
      slug: updated.slug,
    });

    notifyCatalogDataMutated(this.contentRepository);

    return {
      ok: true,
      statusCode: 200,
      data: updated,
    };
  }

  public async rollbackToRevisionAsync(
    actor: AppUser | null,
    contentId: number,
    revisionId: number,
    options?: {
      changeNote?: string | null;
      downgradeToDraftIfInvalid?: boolean;
    },
  ): Promise<ContentServiceResult<ContentAggregate>> {
    const denied = await this.authorizeContent<ContentAggregate>(
      actor,
      `${CONTENT_ROUTE_PATH}/edit/${contentId}`,
    );
    if (denied || !actor) return denied!;

    if (!this.revisionService) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'REVISIONS_UNAVAILABLE',
        messageKey: 'admin.revisions.error.notFound',
      };
    }

    const [currentAggregate, targetRevision] = await Promise.all([
      this.loadAggregateInternal(contentId),
      this.revisionService.getRevisionByIdInternalAsync(revisionId),
    ]);

    if (!currentAggregate) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'ENTITY_NOT_FOUND',
        messageKey: 'admin.content.error.notFound',
      };
    }

    if (!targetRevision || targetRevision.contentId !== contentId) {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'REVISION_NOT_FOUND',
        messageKey: 'admin.revisions.error.notFound',
      };
    }

    const sanitizedBody = targetRevision.body ? sanitizeHtml(targetRevision.body) : '';
    const cleanedBody = sanitizedBody.length > 0 ? sanitizedBody : null;
    const restoredSourcesInput = parseSourcesSnapshotJson(
      targetRevision.sourcesSnapshotJson,
    ).map((src, idx) => ({
      contentId,
      title: src.title,
      url: src.url,
      note: src.note,
      sortOrder: typeof src.sortOrder === 'number' ? src.sortOrder : idx + 1,
    }));

    const uniqueTopicIds = Array.from(new Set(targetRevision.topicIds ?? []));
    const uniqueTagIds = Array.from(new Set(targetRevision.tagIds ?? []));
    const uniquePersonIds = Array.from(new Set(targetRevision.personIds ?? []));
    const uniqueAgeGroupIds = Array.from(new Set(targetRevision.ageGroupIds ?? []));

    let nextStatus = currentAggregate.item.status;

    if (currentAggregate.item.status === ContentStatus.Published) {
      const check = validateForPublish({
        item: {
          title: targetRevision.title,
          summary: targetRevision.summary,
          body: cleanedBody,
          format: targetRevision.format,
          thumbnailKey: targetRevision.thumbnailKey,
        },
        topicIds: uniqueTopicIds,
        sources: restoredSourcesInput,
        files: currentAggregate.files,
      });

      if (!check.isValid) {
        if (options?.downgradeToDraftIfInvalid !== true) {
          return {
            ok: false,
            statusCode: 400,
            errorCode: 'PUBLISH_VALIDATION_FAILED',
            messageKey: check.errors[0]?.messageKey,
            validationErrors: check.errors,
          };
        }
        nextStatus = ContentStatus.Draft;
      }
    }

    const searchText = await this.buildNormalizedSearchTextFor({
      title: targetRevision.title,
      summary: targetRevision.summary,
      bodyHtml: cleanedBody,
      topicIds: uniqueTopicIds,
      tagIds: uniqueTagIds,
      personIds: uniquePersonIds,
      sources: restoredSourcesInput,
    });

    const nowIso = this.clock.nowUtcIso();
    // Preserve live id, slug, publishedAt, files, and view/download/like counters
    const updatedItem: ContentItem = {
      ...currentAggregate.item,
      title: targetRevision.title,
      summary: targetRevision.summary,
      body: cleanedBody,
      format: targetRevision.format,
      languageCode: normalizeContentLanguageCode(targetRevision.languageCode),
      impactLevelId: targetRevision.impactLevelId ?? null,
      readWatchMinutes: targetRevision.readWatchMinutes ?? null,
      thumbnailKey: targetRevision.thumbnailKey ?? null,
      isFeatured: Boolean(targetRevision.isFeatured),
      status: nextStatus,
      searchText,
      updatedAt: nowIso,
    };

    await this.contentRepository.updateContentItem(updatedItem);

    const [savedSources] = await Promise.all([
      this.contentRepository.replaceSources(contentId, restoredSourcesInput),
      this.contentRepository.replaceContentTopics(contentId, uniqueTopicIds),
      this.contentRepository.replaceContentTags(contentId, uniqueTagIds),
      this.contentRepository.replaceContentPersons(contentId, uniquePersonIds),
      this.contentRepository.replaceContentAgeGroups(contentId, uniqueAgeGroupIds),
    ]);

    const restoredAggregate: ContentAggregate = {
      item: updatedItem,
      sources: savedSources,
      files: currentAggregate.files,
      topicIds: uniqueTopicIds,
      tagIds: uniqueTagIds,
      personIds: uniquePersonIds,
      ageGroupIds: uniqueAgeGroupIds,
    };

    const recordedRollback = await this.revisionService.recordSnapshotInternalAsync({
      aggregate: restoredAggregate,
      actor,
      eventType: 'rollback',
      changeNote: options?.changeNote ?? null,
      restoredFromVersion: targetRevision.versionNumber,
    });

    this.logger.info('ADMIN_CONTENT_ROLLED_BACK', {
      actorId: actor.id,
      contentId,
      fromVersion: targetRevision.versionNumber,
      newVersion: recordedRollback.versionNumber,
      statusAfterRollback: updatedItem.status,
    });

    notifyCatalogDataMutated(this.contentRepository);

    return {
      ok: true,
      statusCode: 200,
      data: restoredAggregate,
    };
  }

  // ==================== Public Published-Only Read Queries ====================

  public async getPublicPublishedBySlug(slug: string): Promise<ContentAggregate | null> {
    const normalizedSlug = (slug ?? '').trim();
    if (!normalizedSlug) {
      return null;
    }

    const item = await this.contentRepository.getContentItemBySlug(normalizedSlug);
    if (!item || item.status !== ContentStatus.Published || isContentSoftDeleted(item)) {
      return null;
    }

    return this.loadAggregateInternal(item.id);
  }

  public async listPublicPublished(): Promise<ContentItem[]> {
    const all = await this.contentRepository.getAllContentItems();
    return all
      .filter((item) => item.status === ContentStatus.Published && !isContentSoftDeleted(item))
      .sort((a, b) => (b.publishedAt ?? b.createdAt).localeCompare(a.publishedAt ?? a.createdAt));
  }

  public async listPublicPublishedWithAudience(): Promise<PublicContentSummary[]> {
    const [allItems, allContentAgeGroups, allContentTopics, allTopics] = await Promise.all([
      this.contentRepository.getAllContentItems(),
      this.contentRepository.getAllContentAgeGroups(),
      this.contentRepository.getAllContentTopics(),
      this.taxonomyRepository.getAllTopics(),
    ]);

    const publishedItems = allItems.filter(
      (item) => item.status === ContentStatus.Published && !isContentSoftDeleted(item),
    );
    const topicNameById = new Map<number, string>(allTopics.map((topic) => [topic.id, topic.name]));

    const ageGroupsByContent = new Map<number, number[]>();
    for (const link of allContentAgeGroups) {
      const arr = ageGroupsByContent.get(link.contentId) ?? [];
      arr.push(link.ageGroupId);
      ageGroupsByContent.set(link.contentId, arr);
    }

    const topicIdsByContent = new Map<number, number[]>();
    for (const link of allContentTopics) {
      const arr = topicIdsByContent.get(link.contentId) ?? [];
      arr.push(link.topicId);
      topicIdsByContent.set(link.contentId, arr);
    }

    return publishedItems.map((item) => {
      const topicIds = topicIdsByContent.get(item.id) ?? [];
      const topicNames = topicIds
        .map((id) => topicNameById.get(id))
        .filter((name): name is string => Boolean(name));
      return {
        item,
        ageGroupIds: ageGroupsByContent.get(item.id) ?? [],
        topicIds,
        topicNames,
      };
    });
  }
}
