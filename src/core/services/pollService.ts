import type { IClock } from '../abstractions/IClock';
import type { IContentRepository } from '../abstractions/contentRepository';
import type { ILogger } from '../abstractions/ILogger';
import type { IPollRepository } from '../abstractions/pollRepository';
import type { AppUser } from '../domain/auth';
import {
  CONTENT_FORMATS,
  ContentStatus,
  isContentSoftDeleted,
  type ContentFormat,
  type ContentItem,
} from '../domain/content';
import type { PermissionKey } from '../domain/permissions';
import {
  POLL_LABEL_MAX_LENGTH,
  POLL_PLACEHOLDER_MAX_LENGTH,
  POLL_QUESTION_MAX_LENGTH,
  POLL_RESPONSE_MAX_LENGTH,
  POLL_RESPONSE_MIN_LENGTH,
  POLL_SUBMIT_COOLDOWN_MS,
  POLL_TITLE_MAX_LENGTH,
  type AdvisoryPoll,
  type ContentPollSummary,
  type PollChoice,
  type PollResponse,
  type PollScope,
  type PollStatsSummary,
  type PollType,
} from '../domain/polls';
import { PermissionPolicyService } from './permissionPolicyService';

export const POLL_ADMIN_ROUTE = '#/admin/polls';
export const POLL_REQUIRED_PERMISSIONS: readonly PermissionKey[] = [
  'polls.manage',
  'moderation.manage',
  'content.manage',
  'settings.manage',
] as const;

const ANON_VOTER_STORAGE_KEY = 'rassam_poll_voter_key_v1';

export type PollServiceErrorCode =
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'INVALID_INPUT'
  | 'POLL_NOT_FOUND'
  | 'POLL_INACTIVE'
  | 'CONTENT_NOT_ELIGIBLE'
  | 'SCOPE_MISMATCH'
  | 'DUPLICATE_VOTE'
  | 'RATE_LIMITED'
  | 'RESPONSE_TOO_SHORT'
  | 'RESPONSE_TOO_LONG'
  | 'RESPONSE_NOT_FOUND';

export interface PollServiceResult<T = void> {
  ok: boolean;
  statusCode: 200 | 400 | 403 | 404 | 409 | 429;
  data?: T;
  errorCode?: PollServiceErrorCode;
  messageKey?: string;
}

export interface UpsertPollInput {
  title: string;
  question: string;
  type: PollType;
  isActive?: boolean;
  scope: PollScope;
  targetFormat?: ContentFormat;
  targetContentId?: string | number | null;
  yesLabel?: string | null;
  noLabel?: string | null;
  placeholder?: string | null;
  sortOrder?: number;
}

export interface SubmitPollResponseInput {
  pollId: string;
  contentId: string | number;
  voterKey: string;
  choice?: PollChoice;
  text?: string;
}

export interface AdminPollListItem {
  poll: AdvisoryPoll;
  stats: PollStatsSummary;
  targetContentTitle?: string;
}

export interface AdminPollResponseRow {
  response: PollResponse;
  pollTitle: string;
  pollQuestion: string;
  pollType: PollType;
  contentTitle?: string;
  contentSlug?: string;
}

export interface AdminPollResponseFilter {
  pollId?: string;
  contentId?: string;
  onlyUnreviewed?: boolean;
  page?: number;
  pageSize?: number;
}

export interface AdminPollResponsePage {
  items: AdminPollResponseRow[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/**
 * Strips HTML/script/style tags and control characters from user poll input,
 * returning strictly plain text safe for display without innerHTML.
 */
export function sanitizePollPlainText(raw: string | null | undefined): string {
  if (typeof raw !== 'string') {
    return '';
  }
  return raw
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\r\n|\r/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Neutralizes CSV Formula Injection (OWASP) and escapes quotes/commas/newlines.
 */
export function escapeSafeCsvCell(rawValue: string | number | boolean | null | undefined): string {
  const str = rawValue === null || rawValue === undefined ? '' : String(rawValue);
  const needsFormulaGuard = /^[ \t]*[=+\-@\t\r]/.test(str);
  const safe = needsFormulaGuard ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Resolves a stable voter key for duplicate prevention:
 * - Authenticated user -> `user:<id>`
 * - Anonymous visitor -> persistent `anon:<uuid>` stored in localStorage
 */
export function resolveVoterKey(user: AppUser | null): string {
  if (user && user.isActive && Number.isInteger(user.id) && user.id > 0) {
    return `user:${user.id}`;
  }
  try {
    if (typeof localStorage !== 'undefined') {
      const existing = localStorage.getItem(ANON_VOTER_STORAGE_KEY);
      if (existing && existing.startsWith('anon:') && existing.length >= 12) {
        return existing;
      }
      const generated =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? `anon:${crypto.randomUUID()}`
          : `anon:${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
      localStorage.setItem(ANON_VOTER_STORAGE_KEY, generated);
      return generated;
    }
  } catch {
    // Ignore storage quota or SSR errors
  }
  return `anon:session-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function doesPollMatchContent(
  poll: Pick<AdvisoryPoll, 'scope' | 'targetFormat' | 'targetContentId'>,
  content: Pick<ContentItem, 'id' | 'format'>,
): boolean {
  if (poll.scope === 'all') {
    return true;
  }
  if (poll.scope === 'format') {
    return Boolean(poll.targetFormat) && poll.targetFormat === content.format;
  }
  if (poll.scope === 'content') {
    return Boolean(poll.targetContentId) && String(poll.targetContentId) === String(content.id);
  }
  return false;
}

function scopePriority(scope: PollScope): number {
  if (scope === 'content') return 0;
  if (scope === 'format') return 1;
  return 2;
}

function generateEntityId(prefix: string, nowIso: string): string {
  const stamp = Date.parse(nowIso) || Date.now();
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${stamp}_${rand}`;
}

function isValidFormat(value: unknown): value is ContentFormat {
  return typeof value === 'string' && (CONTENT_FORMATS as readonly string[]).includes(value);
}

/**
 * Advisory Poll Service (Stage 46).
 *
 * STRICT ADVISORY-ONLY INVARIANT:
 * This service NEVER modifies ContentStatus, impactTier/impactLevelId, or deletedAt/trash state.
 * It only reads content eligibility and persists advisory polls & responses.
 */
export class PollService {
  private readonly pollRepository: IPollRepository;
  private readonly contentRepository: IContentRepository;
  private readonly policyService: PermissionPolicyService;
  private readonly clock: IClock;
  private readonly logger: ILogger;
  private readonly lastSubmitMsByVoter = new Map<string, number>();

  constructor(deps: {
    pollRepository: IPollRepository;
    contentRepository: IContentRepository;
    policyService: PermissionPolicyService;
    clock: IClock;
    logger: ILogger;
  }) {
    this.pollRepository = deps.pollRepository;
    this.contentRepository = deps.contentRepository;
    this.policyService = deps.policyService;
    this.clock = deps.clock;
    this.logger = deps.logger;
  }

  private async authorizeAdmin<T>(actor: AppUser | null): Promise<PollServiceResult<T> | null> {
    if (!actor || !actor.isActive || actor.role === 'Member') {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'NOT_FOUND',
        messageKey: 'notFound.title',
      };
    }
    if (actor.role === 'SuperAdmin') {
      return null;
    }
    const perms = await this.policyService.getUserPermissions(actor);
    const allowed = POLL_REQUIRED_PERMISSIONS.some((key) => perms.includes(key));
    if (allowed) {
      return null;
    }
    this.logger.warn('ADMIN_POLL_ACCESS_DENIED', {
      actorId: actor.id,
      routePath: POLL_ADMIN_ROUTE,
      requiredAnyOf: POLL_REQUIRED_PERMISSIONS,
    });
    return {
      ok: false,
      statusCode: 403,
      errorCode: 'FORBIDDEN',
      messageKey: 'admin.forbidden.title',
    };
  }

  /**
   * Returns active polls matching a published, non-deleted content item,
   * ordered by scope specificity (`content` -> `format` -> `all`) then `sortOrder`.
   */
  public async getActivePollsForContent(
    content: Pick<ContentItem, 'id' | 'format' | 'status' | 'deletedAt'> | null | undefined,
  ): Promise<AdvisoryPoll[]> {
    if (!content || content.status !== ContentStatus.Published || isContentSoftDeleted(content)) {
      return [];
    }
    const allPolls = await this.pollRepository.getAllPollsAsync();
    return allPolls
      .filter((poll) => poll.isActive && doesPollMatchContent(poll, content))
      .sort(
        (a, b) =>
          scopePriority(a.scope) - scopePriority(b.scope) ||
          a.sortOrder - b.sortOrder ||
          Date.parse(a.createdAt) - Date.parse(b.createdAt),
      );
  }

  /**
   * Returns a map of `pollId -> PollResponse` already submitted by `voterKey` for a content item.
   */
  public async getVoterResponsesForContentAsync(
    contentId: string | number,
    voterKey: string,
  ): Promise<Record<string, PollResponse>> {
    const cid = String(contentId).trim();
    const vkey = voterKey.trim();
    if (!cid || !vkey) {
      return {};
    }
    const responses = await this.pollRepository.getResponsesByContentIdAsync(cid);
    const result: Record<string, PollResponse> = {};
    for (const resp of responses) {
      if (resp.voterKey === vkey) {
        result[resp.pollId] = resp;
      }
    }
    return result;
  }

  /**
   * Submits an advisory poll response after enforcing:
   * - Active poll & Published non-deleted content & scope match
   * - 3-second per-voter client rate limit
   * - Duplicate prevention on (pollId, contentId, voterKey)
   * - Strict plain-text sanitization & 3..1000 char length guard for descriptive polls
   *
   * NEVER mutates the target ContentItem.
   */
  public async submitPollResponse(
    input: SubmitPollResponseInput,
  ): Promise<PollServiceResult<PollResponse>> {
    const pollId = (input.pollId ?? '').trim();
    const contentIdStr = String(input.contentId ?? '').trim();
    const contentIdNum = Number(contentIdStr);
    const voterKey = (input.voterKey ?? '').trim();

    if (!pollId || !contentIdStr || !Number.isInteger(contentIdNum) || contentIdNum <= 0 || !voterKey) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_INPUT',
        messageKey: 'polls46.error.invalidInput',
      };
    }

    const [poll, content] = await Promise.all([
      this.pollRepository.getPollByIdAsync(pollId),
      this.contentRepository.getContentItemById(contentIdNum),
    ]);

    if (!poll) {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'POLL_NOT_FOUND',
        messageKey: 'polls46.error.pollNotFound',
      };
    }

    if (!poll.isActive) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'POLL_INACTIVE',
        messageKey: 'polls46.error.pollInactive',
      };
    }

    if (!content || content.status !== ContentStatus.Published || isContentSoftDeleted(content)) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'CONTENT_NOT_ELIGIBLE',
        messageKey: 'polls46.error.contentNotEligible',
      };
    }

    if (!doesPollMatchContent(poll, content)) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'SCOPE_MISMATCH',
        messageKey: 'polls46.error.scopeMismatch',
      };
    }

    // Duplicate check BEFORE updating rate-limit timestamp so repeat attempts get a clear 409
    const existing = await this.pollRepository.getResponseByCompositeAsync(
      pollId,
      contentIdStr,
      voterKey,
    );
    if (existing) {
      return {
        ok: false,
        statusCode: 409,
        errorCode: 'DUPLICATE_VOTE',
        messageKey: 'polls46.error.duplicateVote',
      };
    }

    // Validate response payload BEFORE rate-limit consumption
    let choice: PollChoice | undefined;
    let cleanText: string | undefined;

    if (poll.type === 'yes_no') {
      if (input.choice !== 'yes' && input.choice !== 'no') {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'INVALID_INPUT',
          messageKey: 'polls46.error.choiceRequired',
        };
      }
      choice = input.choice;
    } else {
      const sanitized = sanitizePollPlainText(input.text);
      if (sanitized.length < POLL_RESPONSE_MIN_LENGTH) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'RESPONSE_TOO_SHORT',
          messageKey: 'polls46.error.textTooShort',
        };
      }
      if (sanitized.length > POLL_RESPONSE_MAX_LENGTH) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'RESPONSE_TOO_LONG',
          messageKey: 'polls46.error.textTooLong',
        };
      }
      cleanText = sanitized;
    }

    // Lightweight 3-second client rate limit per voterKey
    const nowDate = this.clock.now();
    const nowMs = nowDate.getTime();
    const lastMs = this.lastSubmitMsByVoter.get(voterKey);
    if (lastMs !== undefined && nowMs - lastMs < POLL_SUBMIT_COOLDOWN_MS) {
      return {
        ok: false,
        statusCode: 429,
        errorCode: 'RATE_LIMITED',
        messageKey: 'polls46.error.rateLimited',
      };
    }

    const nowIso = nowDate.toISOString();
    const record: PollResponse = {
      id: generateEntityId('pollresp', nowIso),
      pollId,
      contentId: contentIdStr,
      voterKey,
      choice,
      text: cleanText,
      createdAt: nowIso,
      isReviewedByAdmin: false,
    };

    const saved = await this.pollRepository.saveResponseAsync(record);
    this.lastSubmitMsByVoter.set(voterKey, nowMs);

    return {
      ok: true,
      statusCode: 200,
      data: saved,
    };
  }

  /**
   * Batch aggregation avoiding N+1 queries in the Moderator Quick-Edit Desk.
   * Reads `pollResponses` once and returns a map keyed by stringified `contentId`.
   */
  public async getPollSummariesByContentIds(
    contentIds: readonly (string | number)[],
  ): Promise<Map<string, ContentPollSummary>> {
    const requested = new Set(
      contentIds.map((id) => String(id).trim()).filter((id) => id.length > 0),
    );
    const summaries = new Map<string, ContentPollSummary>();
    for (const cid of requested) {
      summaries.set(cid, {
        contentId: cid,
        totalResponses: 0,
        yesCount: 0,
        noCount: 0,
        descriptiveCount: 0,
        unreviewedCount: 0,
      });
    }
    if (requested.size === 0) {
      return summaries;
    }

    const allResponses = await this.pollRepository.getAllResponsesAsync();
    for (const resp of allResponses) {
      const bucket = summaries.get(resp.contentId);
      if (!bucket) continue;
      bucket.totalResponses += 1;
      if (resp.choice === 'yes') bucket.yesCount += 1;
      else if (resp.choice === 'no') bucket.noCount += 1;
      if (typeof resp.text === 'string' && resp.text.trim().length > 0) {
        bucket.descriptiveCount += 1;
      }
      if (!resp.isReviewedByAdmin) {
        bucket.unreviewedCount += 1;
      }
    }

    return summaries;
  }

  // ------------------------- Admin CRUD & Moderation -------------------------

  private validatePollInput(input: UpsertPollInput): {
    ok: boolean;
    errorCode?: PollServiceErrorCode;
    messageKey?: string;
    normalized?: {
      title: string;
      question: string;
      type: PollType;
      isActive: boolean;
      scope: PollScope;
      targetFormat?: ContentFormat;
      targetContentId?: string;
      yesLabel?: string;
      noLabel?: string;
      placeholder?: string;
      sortOrder: number;
    };
  } {
    const title = sanitizePollPlainText(input.title);
    const question = sanitizePollPlainText(input.question);
    if (!title || title.length > POLL_TITLE_MAX_LENGTH) {
      return {
        ok: false,
        errorCode: 'INVALID_INPUT',
        messageKey: 'admin.polls46.error.invalidTitle',
      };
    }
    if (!question || question.length > POLL_QUESTION_MAX_LENGTH) {
      return {
        ok: false,
        errorCode: 'INVALID_INPUT',
        messageKey: 'admin.polls46.error.invalidQuestion',
      };
    }
    if (input.type !== 'yes_no' && input.type !== 'descriptive') {
      return {
        ok: false,
        errorCode: 'INVALID_INPUT',
        messageKey: 'admin.polls46.error.invalidType',
      };
    }
    if (input.scope !== 'all' && input.scope !== 'format' && input.scope !== 'content') {
      return {
        ok: false,
        errorCode: 'INVALID_INPUT',
        messageKey: 'admin.polls46.error.invalidScope',
      };
    }

    let targetFormat: ContentFormat | undefined;
    let targetContentId: string | undefined;

    if (input.scope === 'format') {
      if (!isValidFormat(input.targetFormat)) {
        return {
          ok: false,
          errorCode: 'INVALID_INPUT',
          messageKey: 'admin.polls46.error.targetFormatRequired',
        };
      }
      targetFormat = input.targetFormat;
    } else if (input.scope === 'content') {
      const cid = String(input.targetContentId ?? '').trim();
      if (!cid || !Number.isInteger(Number(cid)) || Number(cid) <= 0) {
        return {
          ok: false,
          errorCode: 'INVALID_INPUT',
          messageKey: 'admin.polls46.error.targetContentRequired',
        };
      }
      targetContentId = cid;
    }

    const yesLabelRaw = sanitizePollPlainText(input.yesLabel);
    const noLabelRaw = sanitizePollPlainText(input.noLabel);
    const placeholderRaw = sanitizePollPlainText(input.placeholder);

    const sortOrder =
      typeof input.sortOrder === 'number' && Number.isFinite(input.sortOrder)
        ? Math.trunc(input.sortOrder)
        : 0;

    return {
      ok: true,
      normalized: {
        title,
        question,
        type: input.type,
        isActive: input.isActive !== false,
        scope: input.scope,
        targetFormat,
        targetContentId,
        yesLabel: yesLabelRaw ? yesLabelRaw.slice(0, POLL_LABEL_MAX_LENGTH) : undefined,
        noLabel: noLabelRaw ? noLabelRaw.slice(0, POLL_LABEL_MAX_LENGTH) : undefined,
        placeholder: placeholderRaw
          ? placeholderRaw.slice(0, POLL_PLACEHOLDER_MAX_LENGTH)
          : undefined,
        sortOrder,
      },
    };
  }

  public async createPollAsync(
    actor: AppUser | null,
    input: UpsertPollInput,
  ): Promise<PollServiceResult<AdvisoryPoll>> {
    const denied = await this.authorizeAdmin<AdvisoryPoll>(actor);
    if (denied) return denied;

    const validated = this.validatePollInput(input);
    if (!validated.ok || !validated.normalized) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: validated.errorCode ?? 'INVALID_INPUT',
        messageKey: validated.messageKey ?? 'polls46.error.invalidInput',
      };
    }

    const nowIso = this.clock.nowUtcIso();
    const createdBy =
      actor?.displayName?.trim() || actor?.email?.trim() || String(actor?.id ?? 'admin');

    const poll: AdvisoryPoll = {
      id: generateEntityId('poll', nowIso),
      ...validated.normalized,
      createdAt: nowIso,
      updatedAt: nowIso,
      createdBy,
    };

    const saved = await this.pollRepository.savePollAsync(poll);
    this.logger.info('ADMIN_POLL_CREATED', {
      actorId: actor?.id,
      pollId: saved.id,
      scope: saved.scope,
      type: saved.type,
    });

    return {
      ok: true,
      statusCode: 200,
      data: saved,
    };
  }

  public async updatePollAsync(
    actor: AppUser | null,
    pollId: string,
    input: UpsertPollInput,
  ): Promise<PollServiceResult<AdvisoryPoll>> {
    const denied = await this.authorizeAdmin<AdvisoryPoll>(actor);
    if (denied) return denied;

    const existing = await this.pollRepository.getPollByIdAsync(pollId);
    if (!existing) {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'POLL_NOT_FOUND',
        messageKey: 'polls46.error.pollNotFound',
      };
    }

    const validated = this.validatePollInput(input);
    if (!validated.ok || !validated.normalized) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: validated.errorCode ?? 'INVALID_INPUT',
        messageKey: validated.messageKey ?? 'polls46.error.invalidInput',
      };
    }

    const updated: AdvisoryPoll = {
      ...existing,
      ...validated.normalized,
      updatedAt: this.clock.nowUtcIso(),
    };

    const saved = await this.pollRepository.savePollAsync(updated);
    this.logger.info('ADMIN_POLL_UPDATED', {
      actorId: actor?.id,
      pollId: saved.id,
      isActive: saved.isActive,
      scope: saved.scope,
    });

    return {
      ok: true,
      statusCode: 200,
      data: saved,
    };
  }

  /**
   * Activates or deactivates a poll without ever removing its historical responses.
   */
  public async togglePollActiveAsync(
    actor: AppUser | null,
    pollId: string,
    isActive: boolean,
  ): Promise<PollServiceResult<AdvisoryPoll>> {
    const denied = await this.authorizeAdmin<AdvisoryPoll>(actor);
    if (denied) return denied;

    const existing = await this.pollRepository.getPollByIdAsync(pollId);
    if (!existing) {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'POLL_NOT_FOUND',
        messageKey: 'polls46.error.pollNotFound',
      };
    }

    const updated: AdvisoryPoll = {
      ...existing,
      isActive: Boolean(isActive),
      updatedAt: this.clock.nowUtcIso(),
    };
    const saved = await this.pollRepository.savePollAsync(updated);
    this.logger.info('ADMIN_POLL_TOGGLED', {
      actorId: actor?.id,
      pollId: saved.id,
      isActive: saved.isActive,
    });

    return {
      ok: true,
      statusCode: 200,
      data: saved,
    };
  }

  public async listPollsForAdminAsync(
    actor: AppUser | null,
  ): Promise<PollServiceResult<AdminPollListItem[]>> {
    const denied = await this.authorizeAdmin<AdminPollListItem[]>(actor);
    if (denied) return denied;

    const [polls, responses, contents] = await Promise.all([
      this.pollRepository.getAllPollsAsync(),
      this.pollRepository.getAllResponsesAsync(),
      this.contentRepository.getAllContentItems(),
    ]);

    const contentTitleMap = new Map<string, string>();
    for (const item of contents) {
      contentTitleMap.set(String(item.id), item.title);
    }

    const statsMap = new Map<string, PollStatsSummary>();
    for (const poll of polls) {
      statsMap.set(poll.id, {
        pollId: poll.id,
        totalResponses: 0,
        yesCount: 0,
        noCount: 0,
        yesPercent: 0,
        noPercent: 0,
        descriptiveCount: 0,
        unreviewedCount: 0,
      });
    }

    for (const resp of responses) {
      const bucket = statsMap.get(resp.pollId);
      if (!bucket) continue;
      bucket.totalResponses += 1;
      if (resp.choice === 'yes') bucket.yesCount += 1;
      else if (resp.choice === 'no') bucket.noCount += 1;
      if (typeof resp.text === 'string' && resp.text.trim().length > 0) {
        bucket.descriptiveCount += 1;
      }
      if (!resp.isReviewedByAdmin) {
        bucket.unreviewedCount += 1;
      }
    }

    const items: AdminPollListItem[] = polls.map((poll) => {
      const stats = statsMap.get(poll.id)!;
      const ynTotal = stats.yesCount + stats.noCount;
      if (ynTotal > 0) {
        stats.yesPercent = Math.round((stats.yesCount / ynTotal) * 100);
        stats.noPercent = 100 - stats.yesPercent;
      }
      return {
        poll,
        stats,
        targetContentTitle: poll.targetContentId
          ? contentTitleMap.get(poll.targetContentId)
          : undefined,
      };
    });

    return {
      ok: true,
      statusCode: 200,
      data: items,
    };
  }

  public async listPollResponsesAsync(
    actor: AppUser | null,
    filter: AdminPollResponseFilter = {},
  ): Promise<PollServiceResult<AdminPollResponsePage>> {
    const denied = await this.authorizeAdmin<AdminPollResponsePage>(actor);
    if (denied) return denied;

    const [polls, allResponses, contents] = await Promise.all([
      this.pollRepository.getAllPollsAsync(),
      filter.pollId
        ? this.pollRepository.getResponsesByPollIdAsync(filter.pollId)
        : filter.contentId
          ? this.pollRepository.getResponsesByContentIdAsync(filter.contentId)
          : this.pollRepository.getAllResponsesAsync(),
      this.contentRepository.getAllContentItems(),
    ]);

    const pollMap = new Map<string, AdvisoryPoll>();
    for (const p of polls) pollMap.set(p.id, p);

    const contentMap = new Map<string, ContentItem>();
    for (const c of contents) contentMap.set(String(c.id), c);

    const filtered = allResponses.filter((resp) => {
      if (filter.pollId && resp.pollId !== filter.pollId) return false;
      if (filter.contentId && resp.contentId !== filter.contentId) return false;
      if (filter.onlyUnreviewed && resp.isReviewedByAdmin) return false;
      return true;
    });

    const pageSize = Math.max(1, Math.min(100, filter.pageSize ?? 20));
    const totalCount = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
    const page = Math.max(1, Math.min(totalPages, filter.page ?? 1));
    const start = (page - 1) * pageSize;

    const items: AdminPollResponseRow[] = filtered.slice(start, start + pageSize).map((resp) => {
      const poll = pollMap.get(resp.pollId);
      const content = contentMap.get(resp.contentId);
      return {
        response: resp,
        pollTitle: poll?.title ?? resp.pollId,
        pollQuestion: poll?.question ?? '',
        pollType: poll?.type ?? (resp.choice ? 'yes_no' : 'descriptive'),
        contentTitle: content?.title,
        contentSlug: content?.slug,
      };
    });

    return {
      ok: true,
      statusCode: 200,
      data: {
        items,
        totalCount,
        page,
        pageSize,
        totalPages,
      },
    };
  }

  public async markResponseReviewedAsync(
    actor: AppUser | null,
    responseId: string,
    isReviewed: boolean = true,
  ): Promise<PollServiceResult<PollResponse>> {
    const denied = await this.authorizeAdmin<PollResponse>(actor);
    if (denied) return denied;

    const existing = await this.pollRepository.getResponseByIdAsync(responseId);
    if (!existing) {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'RESPONSE_NOT_FOUND',
        messageKey: 'polls46.error.responseNotFound',
      };
    }

    const updated: PollResponse = {
      ...existing,
      isReviewedByAdmin: Boolean(isReviewed),
    };
    const saved = await this.pollRepository.saveResponseAsync(updated);

    return {
      ok: true,
      statusCode: 200,
      data: saved,
    };
  }

  /**
   * Exports poll responses as UTF-8 BOM CSV with strict CSV Formula Injection protection.
   */
  public async exportPollResponsesCsvAsync(
    actor: AppUser | null,
    pollId?: string,
  ): Promise<PollServiceResult<string>> {
    const denied = await this.authorizeAdmin<string>(actor);
    if (denied) return denied;

    const [polls, responses, contents] = await Promise.all([
      this.pollRepository.getAllPollsAsync(),
      pollId
        ? this.pollRepository.getResponsesByPollIdAsync(pollId)
        : this.pollRepository.getAllResponsesAsync(),
      this.contentRepository.getAllContentItems(),
    ]);

    const pollMap = new Map<string, AdvisoryPoll>();
    for (const p of polls) pollMap.set(p.id, p);
    const contentMap = new Map<string, ContentItem>();
    for (const c of contents) contentMap.set(String(c.id), c);

    const headers = [
      'response_id',
      'poll_id',
      'poll_title',
      'poll_question',
      'poll_type',
      'content_id',
      'content_title',
      'choice',
      'text',
      'is_reviewed_by_admin',
      'created_at',
    ];
    const lines = [headers.join(',')];

    for (const resp of responses) {
      const poll = pollMap.get(resp.pollId);
      const content = contentMap.get(resp.contentId);
      lines.push(
        [
          resp.id,
          resp.pollId,
          poll?.title ?? '',
          poll?.question ?? '',
          poll?.type ?? '',
          resp.contentId,
          content?.title ?? '',
          resp.choice ?? '',
          resp.text ?? '',
          resp.isReviewedByAdmin ? 'true' : 'false',
          resp.createdAt,
        ]
          .map((cell) => escapeSafeCsvCell(cell))
          .join(','),
      );
    }

    return {
      ok: true,
      statusCode: 200,
      data: `\uFEFF${lines.join('\r\n')}`,
    };
  }
}
