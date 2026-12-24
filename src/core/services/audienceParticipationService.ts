import type { IAdminRepository } from '../abstractions/adminRepository';
import type { IContentRequestRepository } from '../abstractions/contentRequestRepository';
import type { IFileStorage } from '../abstractions/fileStorage';
import type { IClock } from '../abstractions/IClock';
import type { ILogger } from '../abstractions/ILogger';
import type { AppUser } from '../domain/auth';
import {
  ContentRequestStatus,
  type ContentRequestItem,
} from '../domain/requests';
import type { CanonicalAgeGroupKey } from '../domain/taxonomy';
import {
  deriveLegacyAgeGroupKey,
  ExtensionSettingsService,
  normalizeChannelAgeGroups,
  type ChannelAgeGroupKey,
  type TrustedChannelAgeKey,
  type TrustedChannelItem,
} from './extensionSettingsService';
import {
  DEFAULT_MAX_OTHER_MB,
  DEFAULT_MAX_VIDEO_MB,
  extractNormalizedExtension,
  getValidationErrorMessageKey,
  validateUploadedFile,
} from './fileValidationService';
import {
  isValidOfficialChannelPlatform,
  validateOfficialChannelUrl,
  type OfficialChannelPlatform,
} from './officialChannelsService';
import {
  MAX_DONATION_AMOUNT_TOMAN,
  MIN_DONATION_AMOUNT_TOMAN,
} from './paymentGatewayAdapter';
import { PermissionPolicyService } from './permissionPolicyService';

export const USER_SUBMISSION_ALLOWED_EXTENSIONS = [
  'mp4',
  'webm',
  'mp3',
  'pdf',
] as const;

export const CULTURAL_VOW_SKILL_KEYS = [
  'translation',
  'subtitling',
  'editing_graphics',
  'curation',
  'social_sharing',
  'other',
] as const;

export type CulturalVowSkillKey = (typeof CULTURAL_VOW_SKILL_KEYS)[number];

export type SubmissionReviewStatus = 'pending' | 'approved' | 'rejected';
export type CulturalVowWorkflowStatus =
  | 'new'
  | 'in_review'
  | 'accepted'
  | 'completed';

export interface ContentSubmissionPayload {
  sourceOrProducer: string;
  suggestedTopic: string;
  suggestedAgeKey: CanonicalAgeGroupKey;
  submitterName: string;
  contactInfo: string;
  fileId: string | null;
  fileName: string | null;
  fileMimeType: string | null;
  fileSizeBytes: number | null;
  reviewStatus: SubmissionReviewStatus;
}

export interface ChannelSuggestionPayload {
  platform: OfficialChannelPlatform;
  channelLinkOrHandle: string;
  mainTopic: string;
  ageGroups: ChannelAgeGroupKey[];
  suitableAgeKey: TrustedChannelAgeKey;
  submitterName: string;
  reviewStatus: SubmissionReviewStatus;
  promotedChannelId: string | null;
}

export interface CulturalVowParticipationPayload {
  fullName: string;
  contactInfo: string;
  skills: CulturalVowSkillKey[];
  availability: string;
  notes: string;
  vowStatus: CulturalVowWorkflowStatus;
}

export interface CulturalVowDonationPayload {
  amountToman: number;
  trackingCode: string;
  donorName: string;
  intentionNote: string;
  vowStatus: CulturalVowWorkflowStatus;
}

export interface AdminContentSubmissionRow {
  id: number;
  userId: number;
  title: string;
  description: string;
  link: string | null;
  adminNote: string | null;
  createdAt: string;
  updatedAt: string;
  payload: ContentSubmissionPayload;
}

export interface AdminChannelSuggestionRow {
  id: number;
  userId: number;
  channelName: string;
  description: string;
  adminNote: string | null;
  createdAt: string;
  updatedAt: string;
  payload: ChannelSuggestionPayload;
}

export interface AdminCulturalVowRow {
  id: number;
  userId: number;
  kind: 'participation' | 'donation';
  title: string;
  adminNote: string | null;
  createdAt: string;
  updatedAt: string;
  participation?: CulturalVowParticipationPayload;
  donation?: CulturalVowDonationPayload;
}

export interface SubmissionFileUploadInput {
  originalFileName: string;
  bytes: Uint8Array;
  overrideSizeBytes?: number;
}

export interface SubmitUserContentInput {
  title: string;
  description?: string;
  sourceOrProducer?: string;
  suggestedTopic?: string;
  suggestedAgeKey?: CanonicalAgeGroupKey | string;
  link?: string | null;
  file?: SubmissionFileUploadInput | null;
  submitterName?: string;
  contactInfo?: string;
}

export interface SubmitChannelSuggestionInput {
  channelName: string;
  platform: string;
  channelLinkOrHandle: string;
  mainTopic?: string;
  ageGroups?: readonly string[];
  suitableAgeKey?: TrustedChannelAgeKey | string;
  description?: string;
  submitterName?: string;
}

export interface SubmitCulturalVowParticipationInput {
  fullName: string;
  contactInfo: string;
  skills: readonly string[];
  availability?: string;
  notes?: string;
}

export interface SubmitCulturalVowDonationInput {
  amountToman: number;
  trackingCode: string;
  donorName?: string;
  intentionNote?: string;
}

export interface ParticipationActionResult<T = undefined> {
  ok: boolean;
  statusCode: 200 | 201 | 400 | 401 | 403 | 404;
  data?: T;
  errorCode?: string;
  messageKey?: string;
}

function mapReviewStatusToRequestStatus(
  status: SubmissionReviewStatus,
): ContentRequestStatus {
  if (status === 'approved') {
    return ContentRequestStatus.Done;
  }
  if (status === 'rejected') {
    return ContentRequestStatus.Rejected;
  }
  return ContentRequestStatus.Submitted;
}

function mapVowStatusToRequestStatus(
  status: CulturalVowWorkflowStatus,
): ContentRequestStatus {
  switch (status) {
    case 'in_review':
      return ContentRequestStatus.InProgress;
    case 'accepted':
    case 'completed':
      return ContentRequestStatus.Done;
    case 'new':
    default:
      return ContentRequestStatus.Submitted;
  }
}

/**
 * Validates either an https:// URL or a safe channel handle (@username or alphanumeric handle).
 * Strictly rejects javascript:, data:, http:, html tags, or control characters.
 */
export function validateChannelLinkOrHandle(raw: string): {
  valid: boolean;
  normalized: string;
  isHttpsUrl: boolean;
} {
  const trimmed = (raw ?? '').trim();
  if (trimmed.length < 2 || trimmed.length > 300) {
    return { valid: false, normalized: '', isHttpsUrl: false };
  }
  if (/[\u0000-\u001f\u007f<>]/.test(trimmed)) {
    return { valid: false, normalized: '', isHttpsUrl: false };
  }
  if (/^(javascript|data|vbscript|file|http):/i.test(trimmed)) {
    return { valid: false, normalized: '', isHttpsUrl: false };
  }

  if (/^https:\/\//i.test(trimmed)) {
    const check = validateOfficialChannelUrl(trimmed);
    return {
      valid: check.valid,
      normalized: check.normalizedUrl,
      isHttpsUrl: check.valid,
    };
  }

  // Handle format: optional leading @, followed by safe handle characters
  const handle = trimmed.startsWith('@') ? trimmed.slice(1) : trimmed;
  if (/^[a-zA-Z0-9._-]{2,64}$/.test(handle)) {
    return { valid: true, normalized: `@${handle}`, isHttpsUrl: false };
  }

  return { valid: false, normalized: '', isHttpsUrl: false };
}

/**
 * Converts a validated channel link or @handle into a strict https:// URL
 * suitable for promotion into Trusted Channels.
 */
export function resolveChannelHttpsUrl(
  platform: OfficialChannelPlatform,
  linkOrHandle: string,
): string | null {
  const check = validateChannelLinkOrHandle(linkOrHandle);
  if (!check.valid) {
    return null;
  }
  if (check.isHttpsUrl) {
    return check.normalized;
  }

  const cleanHandle = check.normalized.replace(/^@/, '');
  const baseMap: Record<OfficialChannelPlatform, string | null> = {
    eitaa: `https://eitaa.com/${cleanHandle}`,
    bale: `https://ble.ir/${cleanHandle}`,
    rubika: `https://rubika.ir/${cleanHandle}`,
    soroush: `https://splus.ir/${cleanHandle}`,
    aparat: `https://www.aparat.com/${cleanHandle}`,
    telegram: `https://t.me/${cleanHandle}`,
    instagram: `https://instagram.com/${cleanHandle}`,
    youtube: `https://youtube.com/@${cleanHandle}`,
    website: null,
  };

  const candidate = baseMap[platform];
  if (!candidate) {
    return null;
  }
  const urlCheck = validateOfficialChannelUrl(candidate);
  return urlCheck.valid ? urlCheck.normalizedUrl : null;
}

function normalizeCanonicalAge(raw: unknown): CanonicalAgeGroupKey {
  if (typeof raw !== 'string') {
    return 'youth';
  }
  const lower = raw.trim().toLowerCase();
  if (lower === 'child' || lower === 'teen' || lower === 'youth') {
    return lower;
  }
  return 'youth';
}

function safeParseJson<T>(raw: string | null | undefined): T | null {
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export interface AudienceParticipationServiceDeps {
  contentRequestRepository: IContentRequestRepository;
  adminRepository: IAdminRepository;
  fileStorage: IFileStorage;
  extensionSettingsService: ExtensionSettingsService;
  permissionPolicyService: PermissionPolicyService;
  clock: IClock;
  logger: ILogger;
}

export class AudienceParticipationService {
  private readonly contentRequestRepository: IContentRequestRepository;
  private readonly adminRepository: IAdminRepository;
  private readonly fileStorage: IFileStorage;
  private readonly extensionSettingsService: ExtensionSettingsService;
  private readonly permissionPolicyService: PermissionPolicyService;
  private readonly clock: IClock;
  private readonly logger: ILogger;

  constructor(deps: AudienceParticipationServiceDeps) {
    this.contentRequestRepository = deps.contentRequestRepository;
    this.adminRepository = deps.adminRepository;
    this.fileStorage = deps.fileStorage;
    this.extensionSettingsService = deps.extensionSettingsService;
    this.permissionPolicyService = deps.permissionPolicyService;
    this.clock = deps.clock;
    this.logger = deps.logger;
  }

  private async getUploadLimitsMbAsync(): Promise<{
    maxVideoMb: number;
    maxOtherMb: number;
  }> {
    const [videoSetting, otherSetting] = await Promise.all([
      this.adminRepository.getSiteSettingByKey('Upload.MaxVideoMb'),
      this.adminRepository.getSiteSettingByKey('Upload.MaxOtherMb'),
    ]);
    const parsedVideo = Number.parseInt(videoSetting?.value ?? '', 10);
    const parsedOther = Number.parseInt(otherSetting?.value ?? '', 10);
    return {
      maxVideoMb:
        Number.isFinite(parsedVideo) && parsedVideo > 0
          ? parsedVideo
          : DEFAULT_MAX_VIDEO_MB,
      maxOtherMb:
        Number.isFinite(parsedOther) && parsedOther > 0
          ? parsedOther
          : DEFAULT_MAX_OTHER_MB,
    };
  }

  private ensureAuthenticatedMember(
    actor: AppUser | null,
  ): actor is AppUser {
    return Boolean(actor && actor.isActive && !actor.isDeleted && actor.id > 0);
  }

  // ==================== 1. User Content Submissions ====================

  public async submitUserContentAsync(
    actor: AppUser | null,
    input: SubmitUserContentInput,
  ): Promise<ParticipationActionResult<AdminContentSubmissionRow>> {
    if (!this.ensureAuthenticatedMember(actor)) {
      return {
        ok: false,
        statusCode: 401,
        errorCode: 'AUTH_REQUIRED',
        messageKey: 'participation.authRequired.error',
      };
    }

    const title = (input.title ?? '').trim();
    if (title.length < 2 || title.length > 180) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'TITLE_INVALID',
        messageKey: 'participation.submit.error.titleInvalid',
      };
    }

    const rawLink = (input.link ?? '').trim();
    const hasLink = rawLink.length > 0;
    const hasFile = Boolean(input.file && input.file.originalFileName);

    if (!hasLink && !hasFile) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'LINK_OR_FILE_REQUIRED',
        messageKey: 'participation.submit.error.linkOrFileRequired',
      };
    }

    let normalizedLink: string | null = null;
    if (hasLink) {
      const urlCheck = validateOfficialChannelUrl(rawLink);
      if (!urlCheck.valid) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'INVALID_LINK',
          messageKey: 'participation.submit.error.invalidHttpsLink',
        };
      }
      normalizedLink = urlCheck.normalizedUrl;
    }

    let savedFileId: string | null = null;
    let savedFileName: string | null = null;
    let savedFileMime: string | null = null;
    let savedFileSize: number | null = null;

    if (input.file) {
      const ext = extractNormalizedExtension(input.file.originalFileName);
      if (
        !ext ||
        !(USER_SUBMISSION_ALLOWED_EXTENSIONS as readonly string[]).includes(ext)
      ) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'UNSUPPORTED_SUBMISSION_FILE',
          messageKey: 'participation.submit.error.unsupportedFileType',
        };
      }

      const limits = await this.getUploadLimitsMbAsync();
      const validation = validateUploadedFile({
        originalFileName: input.file.originalFileName,
        bytes: input.file.bytes,
        visibility: 'private',
        maxVideoMb: limits.maxVideoMb,
        maxOtherMb: limits.maxOtherMb,
        overrideSizeBytes: input.file.overrideSizeBytes,
      });

      if (!validation.isValid) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: validation.errorCode ?? 'INVALID_FILE',
          messageKey: getValidationErrorMessageKey(validation.errorCode),
        };
      }

      const stored = await this.fileStorage.saveAsync({
        bytes: input.file.bytes,
        originalFileName: input.file.originalFileName,
        contentType: validation.detectedMimeType ?? 'application/octet-stream',
        visibility: 'private',
        uploadedById: actor?.id ?? null,
      });

      savedFileId = stored.storageKey;
      savedFileName = stored.originalFileName;
      savedFileMime = stored.mimeType;
      savedFileSize = stored.sizeBytes;
    }

    const payload: ContentSubmissionPayload = {
      sourceOrProducer: (input.sourceOrProducer ?? '').trim().slice(0, 150),
      suggestedTopic: (input.suggestedTopic ?? '').trim().slice(0, 100),
      suggestedAgeKey: normalizeCanonicalAge(input.suggestedAgeKey),
      submitterName: (
        input.submitterName?.trim() ||
        actor.displayName ||
        ''
      ).slice(0, 80),
      contactInfo: (input.contactInfo ?? '').trim().slice(0, 120),
      fileId: savedFileId,
      fileName: savedFileName,
      fileMimeType: savedFileMime,
      fileSizeBytes: savedFileSize,
      reviewStatus: 'pending',
    };

    const nowIso = this.clock.nowUtcIso();
    const created = await this.contentRequestRepository.createContentRequest({
      userId: actor.id,
      title,
      description: (input.description ?? '').trim().slice(0, 1500),
      link: normalizedLink,
      status: ContentRequestStatus.Submitted,
      adminNote: null,
      linkedContentId: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      recordType: 'content_submission',
      payloadJson: JSON.stringify(payload),
    });

    this.logger.info('USER_CONTENT_SUBMISSION_CREATED', {
      submissionId: created.id,
      userId: actor.id,
      hasLink: Boolean(normalizedLink),
      hasFile: Boolean(savedFileId),
    });

    return {
      ok: true,
      statusCode: 201,
      data: this.toContentSubmissionRow(created, payload),
    };
  }

  private toContentSubmissionRow(
    item: ContentRequestItem,
    parsedPayload?: ContentSubmissionPayload | null,
  ): AdminContentSubmissionRow {
    const payload =
      parsedPayload ??
      safeParseJson<ContentSubmissionPayload>(item.payloadJson) ?? {
        sourceOrProducer: '',
        suggestedTopic: '',
        suggestedAgeKey: 'youth',
        submitterName: '',
        contactInfo: '',
        fileId: null,
        fileName: null,
        fileMimeType: null,
        fileSizeBytes: null,
        reviewStatus: 'pending',
      };
    return {
      id: item.id,
      userId: item.userId,
      title: item.title,
      description: item.description,
      link: item.link,
      adminNote: item.adminNote,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      payload,
    };
  }

  public async listAdminContentSubmissionsAsync(
    actor: AppUser | null,
  ): Promise<ParticipationActionResult<AdminContentSubmissionRow[]>> {
    const auth = await this.permissionPolicyService.authorizePermission(
      actor,
      'requests.manage',
      '#/admin/requests',
    );
    if (!auth.allowed) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey:
          auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    const all = await this.contentRequestRepository.getAllContentRequests();
    const rows = all
      .filter((r) => r.recordType === 'content_submission')
      .map((r) => this.toContentSubmissionRow(r))
      .sort(
        (a, b) =>
          Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id - a.id,
      );

    return { ok: true, statusCode: 200, data: rows };
  }

  public async updateContentSubmissionByAdminAsync(
    actor: AppUser | null,
    id: number,
    input: { reviewStatus: SubmissionReviewStatus; adminNote?: string | null },
  ): Promise<ParticipationActionResult<AdminContentSubmissionRow>> {
    const auth = await this.permissionPolicyService.authorizePermission(
      actor,
      'requests.manage',
      '#/admin/requests',
    );
    if (!auth.allowed || !actor) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey:
          auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    const existing =
      await this.contentRequestRepository.getContentRequestById(id);
    if (!existing || existing.recordType !== 'content_submission') {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'NOT_FOUND',
        messageKey: 'requests.admin.error.notFound',
      };
    }

    const row = this.toContentSubmissionRow(existing);
    const nextPayload: ContentSubmissionPayload = {
      ...row.payload,
      reviewStatus: input.reviewStatus,
    };
    const trimmedNote = (input.adminNote ?? '').trim().slice(0, 1000);
    const updated: ContentRequestItem = {
      ...existing,
      status: mapReviewStatusToRequestStatus(input.reviewStatus),
      adminNote: trimmedNote || null,
      payloadJson: JSON.stringify(nextPayload),
      updatedAt: this.clock.nowUtcIso(),
    };
    await this.contentRequestRepository.updateContentRequest(updated);

    return {
      ok: true,
      statusCode: 200,
      data: this.toContentSubmissionRow(updated, nextPayload),
    };
  }

  public async readSubmissionFileByAdminAsync(
    actor: AppUser | null,
    submissionId: number,
  ): Promise<
    ParticipationActionResult<{
      bytes: Uint8Array;
      fileName: string;
      mimeType: string;
    }>
  > {
    const auth = await this.permissionPolicyService.authorizePermission(
      actor,
      'requests.manage',
      '#/admin/requests',
    );
    if (!auth.allowed) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey:
          auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    const existing =
      await this.contentRequestRepository.getContentRequestById(submissionId);
    if (!existing || existing.recordType !== 'content_submission') {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'NOT_FOUND',
        messageKey: 'requests.admin.error.notFound',
      };
    }

    const row = this.toContentSubmissionRow(existing);
    if (!row.payload.fileId) {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'FILE_NOT_FOUND',
        messageKey: 'admin.participation.error.fileNotFound',
      };
    }

    const loaded = await this.fileStorage.openReadAsync(row.payload.fileId);
    if (!loaded) {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'FILE_NOT_FOUND',
        messageKey: 'admin.participation.error.fileNotFound',
      };
    }

    return {
      ok: true,
      statusCode: 200,
      data: {
        bytes: loaded.bytes,
        fileName: row.payload.fileName ?? loaded.metadata.originalFileName,
        mimeType: row.payload.fileMimeType ?? loaded.metadata.mimeType,
      },
    };
  }

  public async deleteSubmissionFileByAdminAsync(
    actor: AppUser | null,
    submissionId: number,
  ): Promise<ParticipationActionResult<AdminContentSubmissionRow>> {
    const auth = await this.permissionPolicyService.authorizePermission(
      actor,
      'requests.manage',
      '#/admin/requests',
    );
    if (!auth.allowed || !actor) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey:
          auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    const existing =
      await this.contentRequestRepository.getContentRequestById(submissionId);
    if (!existing || existing.recordType !== 'content_submission') {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'NOT_FOUND',
        messageKey: 'requests.admin.error.notFound',
      };
    }

    const row = this.toContentSubmissionRow(existing);
    if (row.payload.fileId) {
      await this.fileStorage.deleteAsync(row.payload.fileId);
    }

    const nextPayload: ContentSubmissionPayload = {
      ...row.payload,
      fileId: null,
      fileName: null,
      fileMimeType: null,
      fileSizeBytes: null,
    };
    const updated: ContentRequestItem = {
      ...existing,
      payloadJson: JSON.stringify(nextPayload),
      updatedAt: this.clock.nowUtcIso(),
    };
    await this.contentRequestRepository.updateContentRequest(updated);

    this.logger.info('USER_SUBMISSION_FILE_DELETED', {
      actorId: actor.id,
      submissionId,
    });

    return {
      ok: true,
      statusCode: 200,
      data: this.toContentSubmissionRow(updated, nextPayload),
    };
  }

  // ==================== 2. User Channel Suggestions ====================

  public async submitChannelSuggestionAsync(
    actor: AppUser | null,
    input: SubmitChannelSuggestionInput,
  ): Promise<ParticipationActionResult<AdminChannelSuggestionRow>> {
    if (!this.ensureAuthenticatedMember(actor)) {
      return {
        ok: false,
        statusCode: 401,
        errorCode: 'AUTH_REQUIRED',
        messageKey: 'participation.authRequired.error',
      };
    }

    const channelName = (input.channelName ?? '').trim();
    if (channelName.length < 2 || channelName.length > 100) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_CHANNEL_NAME',
        messageKey: 'participation.suggestChannel.error.nameInvalid',
      };
    }

    const platform = (input.platform ?? '').trim();
    if (!isValidOfficialChannelPlatform(platform)) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_PLATFORM',
        messageKey: 'admin.officialChannels.error.invalidPlatform',
      };
    }

    const linkCheck = validateChannelLinkOrHandle(input.channelLinkOrHandle);
    if (!linkCheck.valid) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_CHANNEL_LINK',
        messageKey: 'participation.suggestChannel.error.linkInvalid',
      };
    }

    if (platform === 'website' && !linkCheck.isHttpsUrl) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'WEBSITE_REQUIRES_HTTPS',
        messageKey: 'participation.suggestChannel.error.websiteHttpsRequired',
      };
    }

    if (input.ageGroups !== undefined) {
      const validExplicit = input.ageGroups.filter((raw) => {
        const lower = String(raw ?? '').trim().toLowerCase();
        return (
          lower === 'child' ||
          lower === 'teen' ||
          lower === 'youth' ||
          lower === 'adult' ||
          lower === 'all'
        );
      });
      if (validExplicit.length === 0) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'AGE_GROUPS_REQUIRED',
          messageKey: 'participation.suggestChannel.error.ageGroupsRequired',
        };
      }
    }

    const ageGroups = normalizeChannelAgeGroups({
      ageGroups: input.ageGroups,
      ageGroupKey: input.suitableAgeKey,
    });

    const payload: ChannelSuggestionPayload = {
      platform,
      channelLinkOrHandle: linkCheck.normalized,
      mainTopic: (input.mainTopic ?? '').trim().slice(0, 80),
      ageGroups,
      suitableAgeKey: deriveLegacyAgeGroupKey(ageGroups),
      submitterName: (
        input.submitterName?.trim() ||
        actor.displayName ||
        ''
      ).slice(0, 80),
      reviewStatus: 'pending',
      promotedChannelId: null,
    };

    const nowIso = this.clock.nowUtcIso();
    const created = await this.contentRequestRepository.createContentRequest({
      userId: actor.id,
      title: channelName,
      description: (input.description ?? '').trim().slice(0, 600),
      link: linkCheck.isHttpsUrl ? linkCheck.normalized : null,
      status: ContentRequestStatus.Submitted,
      adminNote: null,
      linkedContentId: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      recordType: 'channel_suggestion',
      payloadJson: JSON.stringify(payload),
    });

    this.logger.info('USER_CHANNEL_SUGGESTION_CREATED', {
      suggestionId: created.id,
      userId: actor.id,
      platform,
    });

    return {
      ok: true,
      statusCode: 201,
      data: this.toChannelSuggestionRow(created, payload),
    };
  }

  private toChannelSuggestionRow(
    item: ContentRequestItem,
    parsedPayload?: ChannelSuggestionPayload | null,
  ): AdminChannelSuggestionRow {
    const rawPayload: (Partial<ChannelSuggestionPayload> & { ageGroup?: string }) | null =
      parsedPayload ??
      safeParseJson<Partial<ChannelSuggestionPayload> & { ageGroup?: string }>(
        item.payloadJson,
      );
    const ageGroups = normalizeChannelAgeGroups({
      ageGroups: rawPayload?.ageGroups,
      ageGroupKey: rawPayload?.suitableAgeKey,
      ageGroup: rawPayload?.ageGroup,
    });
    const payload: ChannelSuggestionPayload = {
      platform: rawPayload?.platform ?? 'eitaa',
      channelLinkOrHandle: rawPayload?.channelLinkOrHandle ?? item.link ?? '',
      mainTopic: rawPayload?.mainTopic ?? '',
      ageGroups,
      suitableAgeKey: deriveLegacyAgeGroupKey(ageGroups),
      submitterName: rawPayload?.submitterName ?? '',
      reviewStatus: rawPayload?.reviewStatus ?? 'pending',
      promotedChannelId: rawPayload?.promotedChannelId ?? null,
    };
    return {
      id: item.id,
      userId: item.userId,
      channelName: item.title,
      description: item.description,
      adminNote: item.adminNote,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      payload,
    };
  }

  public async listAdminChannelSuggestionsAsync(
    actor: AppUser | null,
  ): Promise<ParticipationActionResult<AdminChannelSuggestionRow[]>> {
    const auth = await this.permissionPolicyService.authorizePermission(
      actor,
      'requests.manage',
      '#/admin/requests',
    );
    if (!auth.allowed) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey:
          auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    const all = await this.contentRequestRepository.getAllContentRequests();
    const rows = all
      .filter((r) => r.recordType === 'channel_suggestion')
      .map((r) => this.toChannelSuggestionRow(r))
      .sort(
        (a, b) =>
          Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id - a.id,
      );

    return { ok: true, statusCode: 200, data: rows };
  }

  public async updateChannelSuggestionByAdminAsync(
    actor: AppUser | null,
    id: number,
    input: { reviewStatus: SubmissionReviewStatus; adminNote?: string | null },
  ): Promise<ParticipationActionResult<AdminChannelSuggestionRow>> {
    const auth = await this.permissionPolicyService.authorizePermission(
      actor,
      'requests.manage',
      '#/admin/requests',
    );
    if (!auth.allowed || !actor) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey:
          auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    const existing =
      await this.contentRequestRepository.getContentRequestById(id);
    if (!existing || existing.recordType !== 'channel_suggestion') {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'NOT_FOUND',
        messageKey: 'requests.admin.error.notFound',
      };
    }

    const row = this.toChannelSuggestionRow(existing);
    const nextPayload: ChannelSuggestionPayload = {
      ...row.payload,
      reviewStatus: input.reviewStatus,
    };
    const updated: ContentRequestItem = {
      ...existing,
      status: mapReviewStatusToRequestStatus(input.reviewStatus),
      adminNote: (input.adminNote ?? '').trim().slice(0, 1000) || null,
      payloadJson: JSON.stringify(nextPayload),
      updatedAt: this.clock.nowUtcIso(),
    };
    await this.contentRequestRepository.updateContentRequest(updated);

    return {
      ok: true,
      statusCode: 200,
      data: this.toChannelSuggestionRow(updated, nextPayload),
    };
  }

  public async approveAndPromoteChannelSuggestionAsync(
    actor: AppUser | null,
    suggestionId: number,
    overrideHttpsUrl?: string,
  ): Promise<
    ParticipationActionResult<{
      suggestion: AdminChannelSuggestionRow;
      trustedChannel: TrustedChannelItem;
    }>
  > {
    const auth = await this.permissionPolicyService.authorizePermission(
      actor,
      'requests.manage',
      '#/admin/requests',
    );
    if (!auth.allowed || !actor) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey:
          auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    const existing =
      await this.contentRequestRepository.getContentRequestById(suggestionId);
    if (!existing || existing.recordType !== 'channel_suggestion') {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'NOT_FOUND',
        messageKey: 'requests.admin.error.notFound',
      };
    }

    const row = this.toChannelSuggestionRow(existing);
    const resolvedUrl = overrideHttpsUrl?.trim()
      ? validateOfficialChannelUrl(overrideHttpsUrl.trim()).normalizedUrl || null
      : resolveChannelHttpsUrl(
          row.payload.platform,
          row.payload.channelLinkOrHandle,
        );

    if (!resolvedUrl) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_PROMOTION_URL',
        messageKey: 'admin.extensions.error.invalidHttpsUrl',
      };
    }

    const promotedRes =
      await this.extensionSettingsService.appendTrustedChannelAsync(actor, {
        platform: row.payload.platform,
        name: row.channelName,
        url: resolvedUrl,
        topic: row.payload.mainTopic,
        ageGroups: row.payload.ageGroups,
        ageGroupKey: deriveLegacyAgeGroupKey(row.payload.ageGroups),
        description: row.description,
        isActive: true,
      });

    if (!promotedRes.ok || !promotedRes.data) {
      return {
        ok: false,
        statusCode: promotedRes.statusCode,
        errorCode: promotedRes.errorCode,
        messageKey: promotedRes.messageKey,
      };
    }

    const nextPayload: ChannelSuggestionPayload = {
      ...row.payload,
      reviewStatus: 'approved',
      promotedChannelId: promotedRes.data.id,
    };

    const updated: ContentRequestItem = {
      ...existing,
      status: ContentRequestStatus.Done,
      link: resolvedUrl,
      payloadJson: JSON.stringify(nextPayload),
      updatedAt: this.clock.nowUtcIso(),
    };
    await this.contentRequestRepository.updateContentRequest(updated);

    return {
      ok: true,
      statusCode: 200,
      data: {
        suggestion: this.toChannelSuggestionRow(updated, nextPayload),
        trustedChannel: promotedRes.data,
      },
    };
  }

  // ==================== 3. Cultural Vow (Participation & Donation Report) ====================

  public async submitCulturalVowParticipationAsync(
    actor: AppUser | null,
    input: SubmitCulturalVowParticipationInput,
  ): Promise<ParticipationActionResult<AdminCulturalVowRow>> {
    const flags =
      await this.extensionSettingsService.getPublicExtensionFlagsAsync();
    if (!flags.culturalVowEnabled) {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'MODULE_DISABLED',
        messageKey: 'notFound.title',
      };
    }

    if (!this.ensureAuthenticatedMember(actor)) {
      return {
        ok: false,
        statusCode: 401,
        errorCode: 'AUTH_REQUIRED',
        messageKey: 'participation.authRequired.error',
      };
    }

    const fullName = (input.fullName ?? '').trim();
    if (fullName.length < 2 || fullName.length > 100) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_FULL_NAME',
        messageKey: 'culturalVow.participation.error.nameInvalid',
      };
    }

    const contactInfo = (input.contactInfo ?? '').trim();
    if (contactInfo.length < 3 || contactInfo.length > 120) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_CONTACT',
        messageKey: 'culturalVow.participation.error.contactInvalid',
      };
    }

    const validSkills = Array.from(
      new Set(
        (input.skills ?? []).filter((skill): skill is CulturalVowSkillKey =>
          (CULTURAL_VOW_SKILL_KEYS as readonly string[]).includes(skill),
        ),
      ),
    );
    if (validSkills.length === 0) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'SKILLS_REQUIRED',
        messageKey: 'culturalVow.participation.error.skillsRequired',
      };
    }

    const payload: CulturalVowParticipationPayload = {
      fullName,
      contactInfo,
      skills: validSkills,
      availability: (input.availability ?? '').trim().slice(0, 160),
      notes: (input.notes ?? '').trim().slice(0, 1000),
      vowStatus: 'new',
    };

    const nowIso = this.clock.nowUtcIso();
    const created = await this.contentRequestRepository.createContentRequest({
      userId: actor.id,
      title: fullName,
      description: payload.notes || payload.availability || fullName,
      link: null,
      status: ContentRequestStatus.Submitted,
      adminNote: null,
      linkedContentId: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      recordType: 'cultural_vow_participation',
      payloadJson: JSON.stringify(payload),
    });

    this.logger.info('CULTURAL_VOW_PARTICIPATION_CREATED', {
      vowId: created.id,
      userId: actor.id,
      skillsCount: validSkills.length,
    });

    return {
      ok: true,
      statusCode: 201,
      data: this.toCulturalVowRow(created),
    };
  }

  public async submitCulturalVowDonationReportAsync(
    actor: AppUser | null,
    input: SubmitCulturalVowDonationInput,
  ): Promise<ParticipationActionResult<AdminCulturalVowRow>> {
    const flags =
      await this.extensionSettingsService.getPublicExtensionFlagsAsync();
    if (!flags.culturalVowEnabled) {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'MODULE_DISABLED',
        messageKey: 'notFound.title',
      };
    }

    if (!this.ensureAuthenticatedMember(actor)) {
      return {
        ok: false,
        statusCode: 401,
        errorCode: 'AUTH_REQUIRED',
        messageKey: 'participation.authRequired.error',
      };
    }

    if (
      !Number.isFinite(input.amountToman) ||
      !Number.isInteger(input.amountToman) ||
      input.amountToman < MIN_DONATION_AMOUNT_TOMAN ||
      input.amountToman > MAX_DONATION_AMOUNT_TOMAN
    ) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_AMOUNT',
        messageKey: 'culturalVow.finance.error.invalidAmount',
      };
    }

    const trackingCode = (input.trackingCode ?? '').trim();
    if (trackingCode.length < 3 || trackingCode.length > 80) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_TRACKING_CODE',
        messageKey: 'culturalVow.finance.error.invalidTrackingCode',
      };
    }

    const payload: CulturalVowDonationPayload = {
      amountToman: input.amountToman,
      trackingCode,
      donorName: (input.donorName?.trim() || actor.displayName || '').slice(
        0,
        100,
      ),
      intentionNote: (input.intentionNote ?? '').trim().slice(0, 600),
      vowStatus: 'new',
    };

    const nowIso = this.clock.nowUtcIso();
    const created = await this.contentRequestRepository.createContentRequest({
      userId: actor.id,
      title: payload.donorName || trackingCode,
      description: payload.intentionNote || trackingCode,
      link: null,
      status: ContentRequestStatus.Submitted,
      adminNote: null,
      linkedContentId: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      recordType: 'cultural_vow_donation',
      payloadJson: JSON.stringify(payload),
    });

    this.logger.info('CULTURAL_VOW_DONATION_REPORT_CREATED', {
      vowId: created.id,
      userId: actor.id,
      amountToman: payload.amountToman,
    });

    return {
      ok: true,
      statusCode: 201,
      data: this.toCulturalVowRow(created),
    };
  }

  private toCulturalVowRow(item: ContentRequestItem): AdminCulturalVowRow {
    if (item.recordType === 'cultural_vow_donation') {
      const donation =
        safeParseJson<CulturalVowDonationPayload>(item.payloadJson) ?? {
          amountToman: 0,
          trackingCode: item.title,
          donorName: '',
          intentionNote: item.description,
          vowStatus: 'new',
        };
      return {
        id: item.id,
        userId: item.userId,
        kind: 'donation',
        title: item.title,
        adminNote: item.adminNote,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
        donation,
      };
    }

    const participation =
      safeParseJson<CulturalVowParticipationPayload>(item.payloadJson) ?? {
        fullName: item.title,
        contactInfo: '',
        skills: [],
        availability: '',
        notes: item.description,
        vowStatus: 'new',
      };
    return {
      id: item.id,
      userId: item.userId,
      kind: 'participation',
      title: item.title,
      adminNote: item.adminNote,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      participation,
    };
  }

  public async listAdminCulturalVowsAsync(
    actor: AppUser | null,
  ): Promise<ParticipationActionResult<AdminCulturalVowRow[]>> {
    const auth = await this.permissionPolicyService.authorizeAnyPermission(
      actor,
      ['cultural_vow.manage', 'requests.manage', 'settings.manage'],
      '#/admin/cultural-vow',
    );
    if (!auth.allowed) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey:
          auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    const all = await this.contentRequestRepository.getAllContentRequests();
    const rows = all
      .filter(
        (r) =>
          r.recordType === 'cultural_vow_participation' ||
          r.recordType === 'cultural_vow_donation',
      )
      .map((r) => this.toCulturalVowRow(r))
      .sort(
        (a, b) =>
          Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id - a.id,
      );

    return { ok: true, statusCode: 200, data: rows };
  }

  public async updateCulturalVowByAdminAsync(
    actor: AppUser | null,
    id: number,
    input: {
      vowStatus: CulturalVowWorkflowStatus;
      adminNote?: string | null;
    },
  ): Promise<ParticipationActionResult<AdminCulturalVowRow>> {
    const auth = await this.permissionPolicyService.authorizeAnyPermission(
      actor,
      ['cultural_vow.manage', 'requests.manage', 'settings.manage'],
      '#/admin/cultural-vow',
    );
    if (!auth.allowed || !actor) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey:
          auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    const existing =
      await this.contentRequestRepository.getContentRequestById(id);
    if (
      !existing ||
      (existing.recordType !== 'cultural_vow_participation' &&
        existing.recordType !== 'cultural_vow_donation')
    ) {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'NOT_FOUND',
        messageKey: 'requests.admin.error.notFound',
      };
    }

    const row = this.toCulturalVowRow(existing);
    const nextPayloadJson =
      row.kind === 'donation' && row.donation
        ? JSON.stringify({ ...row.donation, vowStatus: input.vowStatus })
        : JSON.stringify({
            ...(row.participation ?? {}),
            vowStatus: input.vowStatus,
          });

    const updated: ContentRequestItem = {
      ...existing,
      status: mapVowStatusToRequestStatus(input.vowStatus),
      adminNote: (input.adminNote ?? '').trim().slice(0, 1000) || null,
      payloadJson: nextPayloadJson,
      updatedAt: this.clock.nowUtcIso(),
    };
    await this.contentRequestRepository.updateContentRequest(updated);

    return {
      ok: true,
      statusCode: 200,
      data: this.toCulturalVowRow(updated),
    };
  }
}
