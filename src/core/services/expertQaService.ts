import type { IContentRequestRepository } from '../abstractions/contentRequestRepository';
import type { IClock } from '../abstractions/IClock';
import type { ILogger } from '../abstractions/ILogger';
import type { AppUser } from '../domain/auth';
import {
  ContentRequestStatus,
  type ContentRequestItem,
} from '../domain/requests';
import {
  normalizeChannelAgeGroups,
  type ChannelAgeGroupKey,
} from './extensionSettingsService';
import { PermissionPolicyService } from './permissionPolicyService';

export type ExpertQaCategory =
  | 'content'
  | 'site'
  | 'religious'
  | 'political'
  | 'family_edu'
  | 'other';

export const EXPERT_QA_CATEGORIES: readonly ExpertQaCategory[] = [
  'content',
  'site',
  'religious',
  'political',
  'family_edu',
  'other',
] as const;

export type ExpertQaPrivacyPreference = 'private' | 'public_ok';
export type ExpertQaStatus = 'pending' | 'answered' | 'closed';
export type ExpertQaVisibility = 'private' | 'public';

export interface ExpertQuestion {
  id: number;
  userId: number;
  userDisplayName: string;
  category: ExpertQaCategory;
  contentId?: string;
  contentTitle?: string;
  contentRouteHash?: string;
  subject: string;
  questionText: string;
  preferredPrivacy: ExpertQaPrivacyPreference;
  status: ExpertQaStatus;
  visibility: ExpertQaVisibility;
  ageGroups: ChannelAgeGroupKey[];
  answerText?: string;
  answeredByName?: string;
  answeredAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExpertQuestionPayload {
  userDisplayName: string;
  category: ExpertQaCategory;
  contentId?: string;
  contentTitle?: string;
  contentRouteHash?: string;
  preferredPrivacy: ExpertQaPrivacyPreference;
  status: ExpertQaStatus;
  visibility: ExpertQaVisibility;
  ageGroups: ChannelAgeGroupKey[];
  answerText?: string;
  answeredByName?: string;
  answeredAt?: string;
}

export interface SubmitExpertQuestionInput {
  category: ExpertQaCategory | string;
  subject: string;
  questionText: string;
  preferredPrivacy?: ExpertQaPrivacyPreference;
  contentId?: string | number | null;
  contentTitle?: string | null;
  contentRouteHash?: string | null;
  /** Optional canonical age keys of the linked content used as default public ageGroups */
  contentAgeGroups?: readonly string[];
}

export interface ListPublicExpertQuestionsFilter {
  category?: ExpertQaCategory | 'all';
  contentId?: string | number | null;
  search?: string;
  activeAgeKey?: string | null;
}

export interface ListAdminExpertQuestionsFilter {
  status?: ExpertQaStatus | 'all';
  category?: ExpertQaCategory | 'all';
  visibility?: ExpertQaVisibility | 'all';
  search?: string;
}

export interface AdminAnswerExpertQuestionInput {
  answerText: string;
  answeredByName?: string;
  visibility: ExpertQaVisibility;
  status?: ExpertQaStatus;
  ageGroups?: readonly string[];
}

export interface ExpertQaActionResult<T = undefined> {
  ok: boolean;
  statusCode: 200 | 201 | 400 | 401 | 403 | 404;
  data?: T;
  errorCode?: string;
  messageKey?: string;
}

export interface ExpertQaServiceDependencies {
  contentRequestRepository: IContentRequestRepository;
  permissionPolicyService: PermissionPolicyService;
  clock: IClock;
  logger: ILogger;
}

export const DEFAULT_EXPERT_ANSWERER_NAME = 'کارشناس رسام';

export function isValidExpertQaCategory(value: string): value is ExpertQaCategory {
  return (EXPERT_QA_CATEGORIES as readonly string[]).includes(value);
}

/**
 * Strips non-printable control characters while preserving newlines.
 * Rendered strictly as React plain text (zero HTML injection / XSS safe).
 */
export function sanitizePlainText(raw: string | null | undefined, maxLen: number): string {
  if (!raw || typeof raw !== 'string') {
    return '';
  }
  const cleaned = raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
  return cleaned.slice(0, maxLen);
}

export function sanitizeInternalRouteHash(raw: string | null | undefined): string | undefined {
  if (!raw || typeof raw !== 'string') {
    return undefined;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return undefined;
  }
  // Only permit safe internal hash paths such as #/content/..., #/films/..., #/books/...
  const normalized = trimmed.startsWith('#/')
    ? trimmed
    : trimmed.startsWith('/')
      ? `#${trimmed}`
      : '';
  if (!normalized || normalized.includes('javascript:') || normalized.includes('<')) {
    return undefined;
  }
  if (
    !normalized.startsWith('#/content/') &&
    !normalized.startsWith('#/films/') &&
    !normalized.startsWith('#/books/') &&
    !normalized.startsWith('#/games/')
  ) {
    return undefined;
  }
  return normalized.slice(0, 240);
}

/**
 * Computes default public `ageGroups` for a newly submitted question:
 * - If linked to content with known age groups, inherit them (normalized).
 * - Otherwise default safely to `['youth']` (never leaks into child view unless explicitly approved).
 */
export function deriveDefaultQuestionAgeGroups(
  contentAgeGroups?: readonly string[],
): ChannelAgeGroupKey[] {
  if (Array.isArray(contentAgeGroups) && contentAgeGroups.length > 0) {
    const normalized = normalizeChannelAgeGroups({ ageGroups: contentAgeGroups });
    if (normalized.length > 0) {
      return normalized;
    }
  }
  return ['youth'];
}

/**
 * Child-safety rule (Zero Leak):
 * When the active age filter is `'child'`, ONLY public Q&As whose `ageGroups`
 * explicitly include `'child'` are allowed.
 */
export function isExpertQuestionAllowedForAgeFilter(
  question: Pick<ExpertQuestion, 'ageGroups'>,
  activeAgeKey: string | null | undefined,
): boolean {
  const normalizedActive = (activeAgeKey ?? '').trim().toLowerCase();
  if (normalizedActive !== 'child') {
    return true;
  }
  return question.ageGroups.includes('child');
}

function safeParsePayload(raw: string | null | undefined): Partial<ExpertQuestionPayload> | null {
  if (!raw || typeof raw !== 'string') {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }
    return parsed as Partial<ExpertQuestionPayload>;
  } catch {
    return null;
  }
}

function mapExpertStatusToRequestStatus(status: ExpertQaStatus): ContentRequestStatus {
  if (status === 'answered') {
    return ContentRequestStatus.Done;
  }
  if (status === 'closed') {
    return ContentRequestStatus.Rejected;
  }
  return ContentRequestStatus.Submitted;
}

function toExpertQuestion(item: ContentRequestItem): ExpertQuestion {
  const payload = safeParsePayload(item.payloadJson);
  const rawCategory = typeof payload?.category === 'string' ? payload.category : 'other';
  const category: ExpertQaCategory = isValidExpertQaCategory(rawCategory)
    ? rawCategory
    : 'other';

  const preferredPrivacy: ExpertQaPrivacyPreference =
    payload?.preferredPrivacy === 'private' ? 'private' : 'public_ok';

  const status: ExpertQaStatus =
    payload?.status === 'answered' || payload?.status === 'closed'
      ? payload.status
      : 'pending';

  const visibility: ExpertQaVisibility =
    payload?.visibility === 'public' && status === 'answered' ? 'public' : 'private';

  const ageGroups =
    Array.isArray(payload?.ageGroups) && payload.ageGroups.length > 0
      ? normalizeChannelAgeGroups({ ageGroups: payload.ageGroups })
      : ['youth' as ChannelAgeGroupKey];

  const contentIdRaw =
    typeof payload?.contentId === 'string' && payload.contentId.trim().length > 0
      ? payload.contentId.trim()
      : item.linkedContentId !== null
        ? String(item.linkedContentId)
        : undefined;

  const contentTitle =
    typeof payload?.contentTitle === 'string' && payload.contentTitle.trim().length > 0
      ? payload.contentTitle.trim()
      : undefined;

  const contentRouteHash = sanitizeInternalRouteHash(payload?.contentRouteHash);

  const answerText =
    typeof payload?.answerText === 'string' && payload.answerText.trim().length > 0
      ? payload.answerText
      : undefined;

  const answeredByName =
    typeof payload?.answeredByName === 'string' && payload.answeredByName.trim().length > 0
      ? payload.answeredByName.trim()
      : undefined;

  const answeredAt =
    typeof payload?.answeredAt === 'string' && payload.answeredAt.trim().length > 0
      ? payload.answeredAt
      : undefined;

  return {
    id: item.id,
    userId: item.userId,
    userDisplayName:
      typeof payload?.userDisplayName === 'string' &&
      payload.userDisplayName.trim().length > 0
        ? payload.userDisplayName.trim()
        : '',
    category,
    ...(contentIdRaw ? { contentId: contentIdRaw } : {}),
    ...(contentTitle ? { contentTitle } : {}),
    ...(contentRouteHash ? { contentRouteHash } : {}),
    subject: item.title,
    questionText: item.description,
    preferredPrivacy,
    status,
    visibility,
    ageGroups,
    ...(answerText ? { answerText } : {}),
    ...(answeredByName ? { answeredByName } : {}),
    ...(answeredAt ? { answeredAt } : {}),
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

export class ExpertQaService {
  private readonly contentRequestRepository: IContentRequestRepository;
  private readonly permissionPolicyService: PermissionPolicyService;
  private readonly clock: IClock;
  private readonly logger: ILogger;

  constructor(deps: ExpertQaServiceDependencies) {
    this.contentRequestRepository = deps.contentRequestRepository;
    this.permissionPolicyService = deps.permissionPolicyService;
    this.clock = deps.clock;
    this.logger = deps.logger;
  }

  private async authorizeExpertAdminAsync(actor: AppUser | null) {
    return this.permissionPolicyService.authorizeAnyPermission(
      actor,
      ['requests.manage', 'comments.moderate'],
      '#/admin/expert-qa',
    );
  }

  public async submitQuestionAsync(
    actor: AppUser | null,
    input: SubmitExpertQuestionInput,
  ): Promise<ExpertQaActionResult<ExpertQuestion>> {
    if (!actor || !actor.isActive) {
      return {
        ok: false,
        statusCode: 401,
        errorCode: 'AUTH_REQUIRED',
        messageKey: 'expertQa.authRequired.error',
      };
    }

    const categoryRaw = typeof input.category === 'string' ? input.category.trim() : '';
    const category: ExpertQaCategory = isValidExpertQaCategory(categoryRaw)
      ? categoryRaw
      : 'other';

    const subject = sanitizePlainText(input.subject, 140);
    if (subject.length < 3) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_SUBJECT',
        messageKey: 'expertQa.form.error.subjectInvalid',
      };
    }

    const questionText = sanitizePlainText(input.questionText, 3000);
    if (questionText.length < 5) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_QUESTION',
        messageKey: 'expertQa.form.error.questionInvalid',
      };
    }

    const preferredPrivacy: ExpertQaPrivacyPreference =
      input.preferredPrivacy === 'private' ? 'private' : 'public_ok';

    const contentId =
      input.contentId !== null &&
      input.contentId !== undefined &&
      String(input.contentId).trim().length > 0
        ? String(input.contentId).trim().slice(0, 64)
        : undefined;
    const numericContentId =
      contentId && /^\d+$/.test(contentId) ? Number.parseInt(contentId, 10) : null;
    const contentTitle = contentId
      ? sanitizePlainText(input.contentTitle ?? '', 200) || undefined
      : undefined;
    const contentRouteHash = contentId
      ? sanitizeInternalRouteHash(input.contentRouteHash)
      : undefined;

    const defaultAgeGroups = deriveDefaultQuestionAgeGroups(input.contentAgeGroups);

    const payload: ExpertQuestionPayload = {
      userDisplayName: sanitizePlainText(actor.displayName, 100) || `User #${actor.id}`,
      category,
      ...(contentId ? { contentId } : {}),
      ...(contentTitle ? { contentTitle } : {}),
      ...(contentRouteHash ? { contentRouteHash } : {}),
      preferredPrivacy,
      status: 'pending',
      visibility: 'private',
      ageGroups: defaultAgeGroups,
    };

    const now = this.clock.nowUtcIso();
    const created = await this.contentRequestRepository.createContentRequest({
      userId: actor.id,
      title: subject,
      description: questionText,
      link: contentRouteHash ?? null,
      status: ContentRequestStatus.Submitted,
      adminNote: null,
      linkedContentId: numericContentId,
      createdAt: now,
      updatedAt: now,
      recordType: 'expert_qa',
      payloadJson: JSON.stringify(payload),
    });

    this.logger.info('EXPERT_QA_SUBMITTED', {
      questionId: created.id,
      userId: actor.id,
      category,
      hasContent: Boolean(contentId),
      preferredPrivacy,
    });

    return {
      ok: true,
      statusCode: 201,
      data: toExpertQuestion(created),
    };
  }

  public async listPublicQuestionsAsync(
    filter: ListPublicExpertQuestionsFilter = {},
  ): Promise<ExpertQuestion[]> {
    const all = await this.contentRequestRepository.getAllContentRequests();
    const searchNorm = (filter.search ?? '').trim().toLowerCase();
    const targetContentId =
      filter.contentId !== null &&
      filter.contentId !== undefined &&
      String(filter.contentId).trim().length > 0
        ? String(filter.contentId).trim()
        : null;

    const results: ExpertQuestion[] = [];
    for (const raw of all) {
      if (raw.recordType !== 'expert_qa') {
        continue;
      }
      const q = toExpertQuestion(raw);
      // STRICT visibility & status guard: only answered & explicitly public items
      if (q.status !== 'answered' || q.visibility !== 'public') {
        continue;
      }
      // STRICT Zero-Leak Child Safety
      if (!isExpertQuestionAllowedForAgeFilter(q, filter.activeAgeKey)) {
        continue;
      }
      if (
        filter.category &&
        filter.category !== 'all' &&
        q.category !== filter.category
      ) {
        continue;
      }
      if (targetContentId && q.contentId !== targetContentId) {
        continue;
      }
      if (searchNorm) {
        const haystack = [
          q.subject,
          q.questionText,
          q.answerText ?? '',
          q.contentTitle ?? '',
          q.answeredByName ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(searchNorm)) {
          continue;
        }
      }
      results.push(q);
    }

    return results.sort((a, b) =>
      (b.answeredAt ?? b.updatedAt).localeCompare(a.answeredAt ?? a.updatedAt),
    );
  }

  public async listMyQuestionsAsync(
    actor: AppUser | null,
  ): Promise<ExpertQaActionResult<ExpertQuestion[]>> {
    if (!actor || !actor.isActive) {
      return {
        ok: false,
        statusCode: 401,
        errorCode: 'AUTH_REQUIRED',
        messageKey: 'expertQa.authRequired.error',
      };
    }

    const mine = await this.contentRequestRepository.getContentRequestsByUserId(
      actor.id,
    );
    const items = mine
      .filter((r) => r.recordType === 'expert_qa' && r.userId === actor.id)
      .map(toExpertQuestion)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return {
      ok: true,
      statusCode: 200,
      data: items,
    };
  }

  public async listAdminQuestionsAsync(
    actor: AppUser | null,
    filter: ListAdminExpertQuestionsFilter = {},
  ): Promise<ExpertQaActionResult<ExpertQuestion[]>> {
    const auth = await this.authorizeExpertAdminAsync(actor);
    if (!auth.allowed || !actor) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey:
          auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    const all = await this.contentRequestRepository.getAllContentRequests();
    const searchNorm = (filter.search ?? '').trim().toLowerCase();

    const items = all
      .filter((r) => r.recordType === 'expert_qa')
      .map(toExpertQuestion)
      .filter((q) => {
        if (filter.status && filter.status !== 'all' && q.status !== filter.status) {
          return false;
        }
        if (
          filter.category &&
          filter.category !== 'all' &&
          q.category !== filter.category
        ) {
          return false;
        }
        if (
          filter.visibility &&
          filter.visibility !== 'all' &&
          q.visibility !== filter.visibility
        ) {
          return false;
        }
        if (searchNorm) {
          const haystack = [
            q.subject,
            q.questionText,
            q.answerText ?? '',
            q.userDisplayName,
            q.contentTitle ?? '',
          ]
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(searchNorm)) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        // Pending questions first, then newest
        if (a.status === 'pending' && b.status !== 'pending') {
          return -1;
        }
        if (b.status === 'pending' && a.status !== 'pending') {
          return 1;
        }
        return b.createdAt.localeCompare(a.createdAt);
      });

    return {
      ok: true,
      statusCode: 200,
      data: items,
    };
  }

  public async countPendingQuestionsAsync(actor: AppUser | null): Promise<number> {
    const res = await this.listAdminQuestionsAsync(actor, { status: 'pending' });
    if (!res.ok || !res.data) {
      return 0;
    }
    return res.data.length;
  }

  public async answerOrUpdateQuestionAsync(
    actor: AppUser | null,
    questionId: number,
    input: AdminAnswerExpertQuestionInput,
  ): Promise<ExpertQaActionResult<ExpertQuestion>> {
    const auth = await this.authorizeExpertAdminAsync(actor);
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
      await this.contentRequestRepository.getContentRequestById(questionId);
    if (!existing || existing.recordType !== 'expert_qa') {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'NOT_FOUND',
        messageKey: 'requests.admin.error.notFound',
      };
    }

    const current = toExpertQuestion(existing);
    const answerText = sanitizePlainText(input.answerText, 6000);
    const desiredVisibility: ExpertQaVisibility =
      input.visibility === 'public' ? 'public' : 'private';

    const nextStatus: ExpertQaStatus =
      input.status === 'closed'
        ? 'closed'
        : answerText.length > 0
          ? 'answered'
          : 'pending';

    if (desiredVisibility === 'public' && answerText.length < 2) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'ANSWER_REQUIRED',
        messageKey: 'admin.expertQa.error.answerRequired',
      };
    }

    if (nextStatus === 'answered' && answerText.length < 2) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'ANSWER_REQUIRED',
        messageKey: 'admin.expertQa.error.answerRequired',
      };
    }

    let resolvedAgeGroups: ChannelAgeGroupKey[] = current.ageGroups;
    if (Array.isArray(input.ageGroups)) {
      if (input.ageGroups.length === 0) {
        if (desiredVisibility === 'public') {
          return {
            ok: false,
            statusCode: 400,
            errorCode: 'AGE_GROUPS_REQUIRED',
            messageKey: 'admin.expertQa.error.ageGroupsRequired',
          };
        }
      } else {
        resolvedAgeGroups = normalizeChannelAgeGroups({
          ageGroups: input.ageGroups,
        });
      }
    }

    if (desiredVisibility === 'public' && resolvedAgeGroups.length === 0) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'AGE_GROUPS_REQUIRED',
        messageKey: 'admin.expertQa.error.ageGroupsRequired',
      };
    }

    const effectiveVisibility: ExpertQaVisibility =
      nextStatus === 'answered' ? desiredVisibility : 'private';

    const answeredByName =
      sanitizePlainText(input.answeredByName ?? '', 100) ||
      current.answeredByName ||
      DEFAULT_EXPERT_ANSWERER_NAME;

    const now = this.clock.nowUtcIso();
    const nextPayload: ExpertQuestionPayload = {
      userDisplayName: current.userDisplayName,
      category: current.category,
      ...(current.contentId ? { contentId: current.contentId } : {}),
      ...(current.contentTitle ? { contentTitle: current.contentTitle } : {}),
      ...(current.contentRouteHash
        ? { contentRouteHash: current.contentRouteHash }
        : {}),
      preferredPrivacy: current.preferredPrivacy,
      status: nextStatus,
      visibility: effectiveVisibility,
      ageGroups: resolvedAgeGroups,
      ...(answerText ? { answerText, answeredByName, answeredAt: now } : {}),
    };

    const updated: ContentRequestItem = {
      ...existing,
      status: mapExpertStatusToRequestStatus(nextStatus),
      adminNote: answerText ? answerText.slice(0, 500) : existing.adminNote,
      payloadJson: JSON.stringify(nextPayload),
      updatedAt: now,
    };

    await this.contentRequestRepository.updateContentRequest(updated);

    this.logger.info('ADMIN_EXPERT_QA_ANSWERED', {
      actorId: actor.id,
      questionId,
      status: nextStatus,
      visibility: effectiveVisibility,
      ageGroups: resolvedAgeGroups,
    });

    return {
      ok: true,
      statusCode: 200,
      data: toExpertQuestion(updated),
    };
  }

  public async closeQuestionAsync(
    actor: AppUser | null,
    questionId: number,
  ): Promise<ExpertQaActionResult<ExpertQuestion>> {
    const auth = await this.authorizeExpertAdminAsync(actor);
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
      await this.contentRequestRepository.getContentRequestById(questionId);
    if (!existing || existing.recordType !== 'expert_qa') {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'NOT_FOUND',
        messageKey: 'requests.admin.error.notFound',
      };
    }

    const current = toExpertQuestion(existing);
    const now = this.clock.nowUtcIso();
    const nextPayload: ExpertQuestionPayload = {
      userDisplayName: current.userDisplayName,
      category: current.category,
      ...(current.contentId ? { contentId: current.contentId } : {}),
      ...(current.contentTitle ? { contentTitle: current.contentTitle } : {}),
      ...(current.contentRouteHash
        ? { contentRouteHash: current.contentRouteHash }
        : {}),
      preferredPrivacy: current.preferredPrivacy,
      status: 'closed',
      visibility: 'private',
      ageGroups: current.ageGroups,
      ...(current.answerText ? { answerText: current.answerText } : {}),
      ...(current.answeredByName ? { answeredByName: current.answeredByName } : {}),
      ...(current.answeredAt ? { answeredAt: current.answeredAt } : {}),
    };

    const updated: ContentRequestItem = {
      ...existing,
      status: ContentRequestStatus.Rejected,
      payloadJson: JSON.stringify(nextPayload),
      updatedAt: now,
    };
    await this.contentRequestRepository.updateContentRequest(updated);

    this.logger.info('ADMIN_EXPERT_QA_CLOSED', {
      actorId: actor.id,
      questionId,
    });

    return {
      ok: true,
      statusCode: 200,
      data: toExpertQuestion(updated),
    };
  }

  public async deleteQuestionAsync(
    actor: AppUser | null,
    questionId: number,
  ): Promise<ExpertQaActionResult<void>> {
    const auth = await this.authorizeExpertAdminAsync(actor);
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
      await this.contentRequestRepository.getContentRequestById(questionId);
    if (!existing || existing.recordType !== 'expert_qa') {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'NOT_FOUND',
        messageKey: 'requests.admin.error.notFound',
      };
    }

    await this.contentRequestRepository.deleteContentRequest(questionId);

    this.logger.info('ADMIN_EXPERT_QA_DELETED', {
      actorId: actor.id,
      questionId,
    });

    return {
      ok: true,
      statusCode: 200,
    };
  }
}
