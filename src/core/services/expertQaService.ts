import type { IAdminRepository } from '../abstractions/adminRepository';
import type { IContentRequestRepository } from '../abstractions/contentRequestRepository';
import type { IClock } from '../abstractions/IClock';
import type { ILogger } from '../abstractions/ILogger';
import type { AppUser } from '../domain/auth';
import {
  ContentRequestStatus,
  type ContentRequestItem,
} from '../domain/requests';
import {
  CHANNEL_AGE_GROUP_KEYS,
  normalizeChannelAgeGroups,
  type ChannelAgeGroupKey,
} from './extensionSettingsService';
import { PermissionPolicyService } from './permissionPolicyService';

export const EXPERT_QA_CATEGORIES_SETTING_KEY = 'ExpertQa.Categories' as const;
export const DEFAULT_EXPERT_ANSWERER_NAME = 'کارشناس رسام';

export type ExpertQaStatus = 'pending' | 'answered' | 'closed';

/**
 * Admin-managed Q&A & FAQ category.
 * Stored under `siteSettings['ExpertQa.Categories']` with an empty default `[]`.
 * Zero hardcoded/default categories exist in the codebase.
 */
export interface QaCategory {
  id: string;
  title: string;
  order: number;
  createdAt: string;
}

/**
 * Admin-managed Frequently Asked Question (FAQ) item.
 * Stored in `contentRequests` store with `recordType: 'expert_faq'` (zero DB_VERSION bump).
 */
export interface FaqItem {
  id: number;
  question: string;
  answer: string;
  categoryId?: string;
  contentId?: string;
  contentTitle?: string;
  contentRouteHash?: string;
  ageGroups: ChannelAgeGroupKey[];
  isActive: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
}

interface FaqItemPayload {
  categoryId?: string;
  contentId?: string;
  contentTitle?: string;
  contentRouteHash?: string;
  ageGroups: ChannelAgeGroupKey[];
  isActive: boolean;
  order: number;
}

/**
 * Personal user-to-expert question.
 * Stored in `contentRequests` store with `recordType: 'expert_qa'` (zero DB_VERSION bump).
 * Inherently personal (user <-> expert); never published directly as a public thread.
 * Admin may optionally promote an edited, anonymized version into `FaqItem`.
 */
export interface ExpertQuestion {
  id: number;
  userId: number;
  userDisplayName: string;
  categoryId?: string;
  contentId?: string;
  contentTitle?: string;
  contentRouteHash?: string;
  subject: string;
  questionText: string;
  status: ExpertQaStatus;
  answerText?: string;
  answeredByName?: string;
  answeredAt?: string;
  promotedFaqId?: number;
  createdAt: string;
  updatedAt: string;
}

interface ExpertQuestionPayload {
  userDisplayName: string;
  categoryId?: string;
  contentId?: string;
  contentTitle?: string;
  contentRouteHash?: string;
  status: ExpertQaStatus;
  answerText?: string;
  answeredByName?: string;
  answeredAt?: string;
  promotedFaqId?: number;
}

export interface SubmitExpertQuestionInput {
  categoryId?: string | null;
  subject: string;
  questionText: string;
  contentId?: string | number | null;
  contentTitle?: string | null;
  contentRouteHash?: string | null;
}

export interface ListPublicFaqsFilter {
  ageGroupFilter?: string | null;
  categoryId?: string | 'all' | null;
  contentId?: string | number | null;
  query?: string;
}

export interface ListAdminExpertQuestionsFilter {
  status?: ExpertQaStatus | 'all';
  categoryId?: string | 'all';
  search?: string;
}

export interface AdminAnswerExpertQuestionInput {
  answerText: string;
  answeredByName?: string;
  status?: ExpertQaStatus;
}

export interface CreateFaqInput {
  question: string;
  answer: string;
  categoryId?: string | null;
  contentId?: string | number | null;
  contentTitle?: string | null;
  contentRouteHash?: string | null;
  ageGroups: readonly string[];
  isActive?: boolean;
  order?: number;
}

export interface UpdateFaqInput {
  question?: string;
  answer?: string;
  categoryId?: string | null;
  contentId?: string | number | null;
  contentTitle?: string | null;
  contentRouteHash?: string | null;
  ageGroups?: readonly string[];
  isActive?: boolean;
  order?: number;
}

export interface PromoteQuestionToFaqResult {
  question: ExpertQuestion;
  faq: FaqItem;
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
  adminRepository: IAdminRepository;
  permissionPolicyService: PermissionPolicyService;
  clock: IClock;
  logger: ILogger;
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
 * Child-safety rule (Zero Leak):
 * When the active age filter is `'child'`, ONLY FAQ items whose `ageGroups`
 * explicitly include `'child'` are allowed.
 */
export function isFaqAllowedForAgeFilter(
  faq: Pick<FaqItem, 'ageGroups'>,
  activeAgeKey: string | null | undefined,
): boolean {
  const normalizedActive = (activeAgeKey ?? '').trim().toLowerCase();
  if (normalizedActive !== 'child') {
    return true;
  }
  return faq.ageGroups.includes('child');
}

export function parseQaCategoriesJson(raw: string | null | undefined): QaCategory[] {
  if (!raw || typeof raw !== 'string') {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    const items: QaCategory[] = [];
    const seenIds = new Set<string>();
    for (let i = 0; i < parsed.length; i += 1) {
      const entry = parsed[i];
      if (!entry || typeof entry !== 'object') {
        continue;
      }
      const record = entry as Record<string, unknown>;
      const id =
        typeof record.id === 'string' && record.id.trim().length > 0
          ? record.id.trim().slice(0, 64)
          : '';
      const title =
        typeof record.title === 'string' ? sanitizePlainText(record.title, 80) : '';
      if (!id || !title || seenIds.has(id)) {
        continue;
      }
      seenIds.add(id);
      const order =
        typeof record.order === 'number' && Number.isFinite(record.order)
          ? Math.max(0, Math.floor(record.order))
          : i;
      const createdAt =
        typeof record.createdAt === 'string' && record.createdAt.trim().length > 0
          ? record.createdAt.trim()
          : '';
      items.push({ id, title, order, createdAt });
    }
    return items
      .sort((a, b) => a.order - b.order)
      .map((item, idx) => ({ ...item, order: idx }));
  } catch {
    return [];
  }
}

function generateCategoryId(index: number): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `qacat_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `qacat_${Date.now().toString(36)}_${index}`;
}

function safeParseJsonObject(raw: string | null | undefined): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'string') {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

function parseExplicitAgeGroups(raw: readonly string[] | undefined): ChannelAgeGroupKey[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return [];
  }
  const filtered = raw.filter((item) => {
    const lower = String(item ?? '').trim().toLowerCase();
    return (
      lower === 'child' ||
      lower === 'teen' ||
      lower === 'youth' ||
      lower === 'adult' ||
      lower === 'all'
    );
  });
  if (filtered.length === 0) {
    return [];
  }
  return normalizeChannelAgeGroups({ ageGroups: filtered });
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

function normalizeOptionalContentId(raw: string | number | null | undefined): {
  contentId?: string;
  numericContentId: number | null;
} {
  if (raw === null || raw === undefined) {
    return { numericContentId: null };
  }
  const str = String(raw).trim().slice(0, 64);
  if (!str) {
    return { numericContentId: null };
  }
  return {
    contentId: str,
    numericContentId: /^\d+$/.test(str) ? Number.parseInt(str, 10) : null,
  };
}

function toExpertQuestion(
  item: ContentRequestItem,
  validCategoryIds?: ReadonlySet<string>,
): ExpertQuestion {
  const payload = safeParseJsonObject(item.payloadJson);

  const rawCategoryId =
    typeof payload?.categoryId === 'string' && payload.categoryId.trim().length > 0
      ? payload.categoryId.trim()
      : undefined;
  const categoryId =
    rawCategoryId && (!validCategoryIds || validCategoryIds.has(rawCategoryId))
      ? rawCategoryId
      : undefined;

  const status: ExpertQaStatus =
    payload?.status === 'answered' || payload?.status === 'closed'
      ? payload.status
      : 'pending';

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

  const contentRouteHash = sanitizeInternalRouteHash(
    typeof payload?.contentRouteHash === 'string' ? payload.contentRouteHash : item.link,
  );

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

  const promotedFaqId =
    typeof payload?.promotedFaqId === 'number' &&
    Number.isInteger(payload.promotedFaqId) &&
    payload.promotedFaqId > 0
      ? payload.promotedFaqId
      : undefined;

  return {
    id: item.id,
    userId: item.userId,
    userDisplayName:
      typeof payload?.userDisplayName === 'string' &&
      payload.userDisplayName.trim().length > 0
        ? payload.userDisplayName.trim()
        : '',
    ...(categoryId ? { categoryId } : {}),
    ...(contentIdRaw ? { contentId: contentIdRaw } : {}),
    ...(contentTitle ? { contentTitle } : {}),
    ...(contentRouteHash ? { contentRouteHash } : {}),
    subject: item.title,
    questionText: item.description,
    status,
    ...(answerText ? { answerText } : {}),
    ...(answeredByName ? { answeredByName } : {}),
    ...(answeredAt ? { answeredAt } : {}),
    ...(promotedFaqId ? { promotedFaqId } : {}),
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

function toFaqItem(
  item: ContentRequestItem,
  validCategoryIds?: ReadonlySet<string>,
): FaqItem {
  const payload = safeParseJsonObject(item.payloadJson);

  const rawCategoryId =
    typeof payload?.categoryId === 'string' && payload.categoryId.trim().length > 0
      ? payload.categoryId.trim()
      : undefined;
  const categoryId =
    rawCategoryId && (!validCategoryIds || validCategoryIds.has(rawCategoryId))
      ? rawCategoryId
      : undefined;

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

  const contentRouteHash = sanitizeInternalRouteHash(
    typeof payload?.contentRouteHash === 'string' ? payload.contentRouteHash : item.link,
  );

  const ageGroups =
    Array.isArray(payload?.ageGroups) && payload.ageGroups.length > 0
      ? normalizeChannelAgeGroups({ ageGroups: payload.ageGroups })
      : [...CHANNEL_AGE_GROUP_KEYS];

  const isActive = payload?.isActive !== false;
  const order =
    typeof payload?.order === 'number' && Number.isFinite(payload.order)
      ? Math.max(0, Math.floor(payload.order))
      : 0;

  return {
    id: item.id,
    question: item.title,
    answer: item.description,
    ...(categoryId ? { categoryId } : {}),
    ...(contentIdRaw ? { contentId: contentIdRaw } : {}),
    ...(contentTitle ? { contentTitle } : {}),
    ...(contentRouteHash ? { contentRouteHash } : {}),
    ageGroups,
    isActive,
    order,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

export class ExpertQaService {
  private readonly contentRequestRepository: IContentRequestRepository;
  private readonly adminRepository: IAdminRepository;
  private readonly permissionPolicyService: PermissionPolicyService;
  private readonly clock: IClock;
  private readonly logger: ILogger;

  constructor(deps: ExpertQaServiceDependencies) {
    this.contentRequestRepository = deps.contentRequestRepository;
    this.adminRepository = deps.adminRepository;
    this.permissionPolicyService = deps.permissionPolicyService;
    this.clock = deps.clock;
    this.logger = deps.logger;
  }

  private async authorizeExpertAdminAsync(actor: AppUser | null) {
    return this.permissionPolicyService.authorizeAnyPermission(
      actor,
      ['expert_qa.manage', 'requests.manage', 'comments.moderate'],
      '#/admin/expert-qa',
    );
  }

  private async saveCategoriesRawAsync(categories: readonly QaCategory[]): Promise<QaCategory[]> {
    const normalized: QaCategory[] = categories.map((cat, idx) => ({
      id: cat.id,
      title: cat.title.trim(),
      order: idx,
      createdAt: cat.createdAt,
    }));
    await this.adminRepository.upsertSiteSettings([
      {
        key: EXPERT_QA_CATEGORIES_SETTING_KEY,
        value: JSON.stringify(normalized),
      },
    ]);
    return normalized;
  }

  // =========================================================================
  // 1. Admin-Managed Categories (100% empty by default: [])
  // =========================================================================

  public async listCategoriesAsync(): Promise<QaCategory[]> {
    const setting = await this.adminRepository.getSiteSettingByKey(
      EXPERT_QA_CATEGORIES_SETTING_KEY,
    );
    return parseQaCategoriesJson(setting?.value);
  }

  public async createCategoryAsync(
    actor: AppUser | null,
    rawTitle: string,
  ): Promise<ExpertQaActionResult<QaCategory>> {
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

    const title = sanitizePlainText(rawTitle, 80);
    if (title.length < 2) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_CATEGORY_TITLE',
        messageKey: 'admin.expertQa.categories.error.invalidTitle',
      };
    }

    const current = await this.listCategoriesAsync();
    const lowerTitle = title.toLowerCase();
    if (current.some((c) => c.title.toLowerCase() === lowerTitle)) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'DUPLICATE_CATEGORY',
        messageKey: 'admin.expertQa.categories.error.duplicate',
      };
    }

    const created: QaCategory = {
      id: generateCategoryId(current.length),
      title,
      order: current.length,
      createdAt: this.clock.nowUtcIso(),
    };

    const saved = await this.saveCategoriesRawAsync([...current, created]);
    const finalItem = saved.find((c) => c.id === created.id) ?? created;

    this.logger.info('ADMIN_EXPERT_QA_CATEGORY_CREATED', {
      actorId: actor.id,
      categoryId: finalItem.id,
    });

    return { ok: true, statusCode: 201, data: finalItem };
  }

  public async updateCategoryAsync(
    actor: AppUser | null,
    categoryId: string,
    rawTitle: string,
  ): Promise<ExpertQaActionResult<QaCategory>> {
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

    const title = sanitizePlainText(rawTitle, 80);
    if (title.length < 2) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_CATEGORY_TITLE',
        messageKey: 'admin.expertQa.categories.error.invalidTitle',
      };
    }

    const current = await this.listCategoriesAsync();
    const targetIdx = current.findIndex((c) => c.id === categoryId);
    if (targetIdx < 0) {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'NOT_FOUND',
        messageKey: 'admin.expertQa.categories.error.notFound',
      };
    }

    const lowerTitle = title.toLowerCase();
    if (current.some((c) => c.id !== categoryId && c.title.toLowerCase() === lowerTitle)) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'DUPLICATE_CATEGORY',
        messageKey: 'admin.expertQa.categories.error.duplicate',
      };
    }

    const next = current.map((c) => (c.id === categoryId ? { ...c, title } : c));
    const saved = await this.saveCategoriesRawAsync(next);
    const updatedItem = saved.find((c) => c.id === categoryId)!;

    this.logger.info('ADMIN_EXPERT_QA_CATEGORY_UPDATED', {
      actorId: actor.id,
      categoryId,
    });

    return { ok: true, statusCode: 200, data: updatedItem };
  }

  public async reorderCategoryAsync(
    actor: AppUser | null,
    categoryId: string,
    direction: 'up' | 'down',
  ): Promise<ExpertQaActionResult<QaCategory[]>> {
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

    const current = await this.listCategoriesAsync();
    const idx = current.findIndex((c) => c.id === categoryId);
    if (idx < 0) {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'NOT_FOUND',
        messageKey: 'admin.expertQa.categories.error.notFound',
      };
    }

    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= current.length) {
      return { ok: true, statusCode: 200, data: current };
    }

    const reordered = [...current];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(swapIdx, 0, moved);
    const saved = await this.saveCategoriesRawAsync(reordered);

    return { ok: true, statusCode: 200, data: saved };
  }

  /**
   * Safely deletes a category and unlinks `categoryId` -> `undefined`
   * on all linked `expert_qa` and `expert_faq` records so zero broken references remain.
   */
  public async deleteCategoryAsync(
    actor: AppUser | null,
    categoryId: string,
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

    const current = await this.listCategoriesAsync();
    if (!current.some((c) => c.id === categoryId)) {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'NOT_FOUND',
        messageKey: 'admin.expertQa.categories.error.notFound',
      };
    }

    await this.saveCategoriesRawAsync(current.filter((c) => c.id !== categoryId));

    // Safely clear categoryId on any linked expert_qa or expert_faq records
    const allRecords = await this.contentRequestRepository.getAllContentRequests();
    const now = this.clock.nowUtcIso();
    for (const raw of allRecords) {
      if (raw.recordType !== 'expert_qa' && raw.recordType !== 'expert_faq') {
        continue;
      }
      const payload = safeParseJsonObject(raw.payloadJson);
      if (payload && payload.categoryId === categoryId) {
        const cleanedPayload = { ...payload };
        delete cleanedPayload.categoryId;
        await this.contentRequestRepository.updateContentRequest({
          ...raw,
          payloadJson: JSON.stringify(cleanedPayload),
          updatedAt: now,
        });
      }
    }

    this.logger.info('ADMIN_EXPERT_QA_CATEGORY_DELETED', {
      actorId: actor.id,
      categoryId,
    });

    return { ok: true, statusCode: 200 };
  }

  // =========================================================================
  // 2. Frequently Asked Questions (FAQ — Admin-Managed, Zero-Leak Child Safe)
  // =========================================================================

  public async listPublicFaqsAsync(
    filter: ListPublicFaqsFilter = {},
  ): Promise<FaqItem[]> {
    const [all, categories] = await Promise.all([
      this.contentRequestRepository.getAllContentRequests(),
      this.listCategoriesAsync(),
    ]);
    const validCatIds = new Set(categories.map((c) => c.id));
    const queryNorm = (filter.query ?? '').trim().toLowerCase();
    const targetContentId =
      filter.contentId !== null &&
      filter.contentId !== undefined &&
      String(filter.contentId).trim().length > 0
        ? String(filter.contentId).trim()
        : null;
    const targetCatId =
      filter.categoryId && filter.categoryId !== 'all'
        ? filter.categoryId.trim()
        : null;

    const results: FaqItem[] = [];
    for (const raw of all) {
      if (raw.recordType !== 'expert_faq') {
        continue;
      }
      const faq = toFaqItem(raw, validCatIds);
      if (!faq.isActive) {
        continue;
      }
      // STRICT Zero-Leak Child Safety
      if (!isFaqAllowedForAgeFilter(faq, filter.ageGroupFilter)) {
        continue;
      }
      if (targetCatId && faq.categoryId !== targetCatId) {
        continue;
      }
      if (targetContentId && faq.contentId !== targetContentId) {
        continue;
      }
      if (queryNorm) {
        const haystack = [faq.question, faq.answer, faq.contentTitle ?? '']
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(queryNorm)) {
          continue;
        }
      }
      results.push(faq);
    }

    return results.sort((a, b) => {
      if (a.order !== b.order) {
        return a.order - b.order;
      }
      return b.createdAt.localeCompare(a.createdAt);
    });
  }

  public async listAllFaqsAsync(
    actor: AppUser | null,
  ): Promise<ExpertQaActionResult<FaqItem[]>> {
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

    const [all, categories] = await Promise.all([
      this.contentRequestRepository.getAllContentRequests(),
      this.listCategoriesAsync(),
    ]);
    const validCatIds = new Set(categories.map((c) => c.id));

    const items = all
      .filter((r) => r.recordType === 'expert_faq')
      .map((r) => toFaqItem(r, validCatIds))
      .sort((a, b) => {
        if (a.order !== b.order) {
          return a.order - b.order;
        }
        return b.createdAt.localeCompare(a.createdAt);
      });

    return { ok: true, statusCode: 200, data: items };
  }

  public async createFaqAsync(
    actor: AppUser | null,
    input: CreateFaqInput,
  ): Promise<ExpertQaActionResult<FaqItem>> {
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

    const question = sanitizePlainText(input.question, 300);
    if (question.length < 3) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_FAQ_QUESTION',
        messageKey: 'admin.expertQa.faq.error.questionInvalid',
      };
    }

    const answer = sanitizePlainText(input.answer, 6000);
    if (answer.length < 2) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_FAQ_ANSWER',
        messageKey: 'admin.expertQa.faq.error.answerInvalid',
      };
    }

    const ageGroups = parseExplicitAgeGroups(input.ageGroups);
    if (ageGroups.length === 0) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'AGE_GROUPS_REQUIRED',
        messageKey: 'admin.expertQa.faq.error.ageGroupsRequired',
      };
    }

    const categories = await this.listCategoriesAsync();
    const validCatIds = new Set(categories.map((c) => c.id));
    const requestedCatId =
      typeof input.categoryId === 'string' ? input.categoryId.trim() : '';
    const categoryId =
      requestedCatId && validCatIds.has(requestedCatId) ? requestedCatId : undefined;

    const { contentId, numericContentId } = normalizeOptionalContentId(input.contentId);
    const contentTitle = contentId
      ? sanitizePlainText(input.contentTitle ?? '', 200) || undefined
      : undefined;
    const contentRouteHash = contentId
      ? sanitizeInternalRouteHash(input.contentRouteHash)
      : undefined;

    const existingAll = await this.contentRequestRepository.getAllContentRequests();
    const existingFaqCount = existingAll.filter((r) => r.recordType === 'expert_faq').length;
    const order =
      typeof input.order === 'number' && Number.isFinite(input.order)
        ? Math.max(0, Math.floor(input.order))
        : existingFaqCount;

    const isActive = input.isActive !== false;
    const payload: FaqItemPayload = {
      ...(categoryId ? { categoryId } : {}),
      ...(contentId ? { contentId } : {}),
      ...(contentTitle ? { contentTitle } : {}),
      ...(contentRouteHash ? { contentRouteHash } : {}),
      ageGroups,
      isActive,
      order,
    };

    const now = this.clock.nowUtcIso();
    const created = await this.contentRequestRepository.createContentRequest({
      userId: actor.id,
      title: question,
      description: answer,
      link: contentRouteHash ?? null,
      status: isActive ? ContentRequestStatus.Done : ContentRequestStatus.Submitted,
      adminNote: null,
      linkedContentId: numericContentId,
      createdAt: now,
      updatedAt: now,
      recordType: 'expert_faq',
      payloadJson: JSON.stringify(payload),
    });

    this.logger.info('ADMIN_EXPERT_FAQ_CREATED', {
      actorId: actor.id,
      faqId: created.id,
      ageGroups,
      isActive,
    });

    return {
      ok: true,
      statusCode: 201,
      data: toFaqItem(created, validCatIds),
    };
  }

  public async updateFaqAsync(
    actor: AppUser | null,
    faqId: number,
    input: UpdateFaqInput,
  ): Promise<ExpertQaActionResult<FaqItem>> {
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
      await this.contentRequestRepository.getContentRequestById(faqId);
    if (!existing || existing.recordType !== 'expert_faq') {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'NOT_FOUND',
        messageKey: 'admin.expertQa.faq.error.notFound',
      };
    }

    const categories = await this.listCategoriesAsync();
    const validCatIds = new Set(categories.map((c) => c.id));
    const current = toFaqItem(existing, validCatIds);

    const question =
      input.question !== undefined
        ? sanitizePlainText(input.question, 300)
        : current.question;
    if (question.length < 3) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_FAQ_QUESTION',
        messageKey: 'admin.expertQa.faq.error.questionInvalid',
      };
    }

    const answer =
      input.answer !== undefined
        ? sanitizePlainText(input.answer, 6000)
        : current.answer;
    if (answer.length < 2) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_FAQ_ANSWER',
        messageKey: 'admin.expertQa.faq.error.answerInvalid',
      };
    }

    let ageGroups = current.ageGroups;
    if (input.ageGroups !== undefined) {
      const parsed = parseExplicitAgeGroups(input.ageGroups);
      if (parsed.length === 0) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'AGE_GROUPS_REQUIRED',
          messageKey: 'admin.expertQa.faq.error.ageGroupsRequired',
        };
      }
      ageGroups = parsed;
    }

    let categoryId = current.categoryId;
    if (input.categoryId !== undefined) {
      const trimmed =
        typeof input.categoryId === 'string' ? input.categoryId.trim() : '';
      categoryId = trimmed && validCatIds.has(trimmed) ? trimmed : undefined;
    }

    let contentId = current.contentId;
    let numericContentId = existing.linkedContentId;
    let contentTitle = current.contentTitle;
    let contentRouteHash = current.contentRouteHash;

    if (input.contentId !== undefined) {
      const norm = normalizeOptionalContentId(input.contentId);
      contentId = norm.contentId;
      numericContentId = norm.numericContentId;
      if (!contentId) {
        contentTitle = undefined;
        contentRouteHash = undefined;
      } else {
        contentTitle =
          input.contentTitle !== undefined
            ? sanitizePlainText(input.contentTitle ?? '', 200) || undefined
            : current.contentTitle;
        contentRouteHash =
          input.contentRouteHash !== undefined
            ? sanitizeInternalRouteHash(input.contentRouteHash)
            : current.contentRouteHash;
      }
    }

    const isActive =
      input.isActive !== undefined ? Boolean(input.isActive) : current.isActive;
    const order =
      typeof input.order === 'number' && Number.isFinite(input.order)
        ? Math.max(0, Math.floor(input.order))
        : current.order;

    const nextPayload: FaqItemPayload = {
      ...(categoryId ? { categoryId } : {}),
      ...(contentId ? { contentId } : {}),
      ...(contentTitle ? { contentTitle } : {}),
      ...(contentRouteHash ? { contentRouteHash } : {}),
      ageGroups,
      isActive,
      order,
    };

    const now = this.clock.nowUtcIso();
    const updated: ContentRequestItem = {
      ...existing,
      title: question,
      description: answer,
      link: contentRouteHash ?? null,
      status: isActive ? ContentRequestStatus.Done : ContentRequestStatus.Submitted,
      linkedContentId: numericContentId,
      payloadJson: JSON.stringify(nextPayload),
      updatedAt: now,
    };

    await this.contentRequestRepository.updateContentRequest(updated);

    this.logger.info('ADMIN_EXPERT_FAQ_UPDATED', {
      actorId: actor.id,
      faqId,
      isActive,
      ageGroups,
    });

    return {
      ok: true,
      statusCode: 200,
      data: toFaqItem(updated, validCatIds),
    };
  }

  public async deleteFaqAsync(
    actor: AppUser | null,
    faqId: number,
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
      await this.contentRequestRepository.getContentRequestById(faqId);
    if (!existing || existing.recordType !== 'expert_faq') {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'NOT_FOUND',
        messageKey: 'admin.expertQa.faq.error.notFound',
      };
    }

    await this.contentRequestRepository.deleteContentRequest(faqId);

    // Clear promotedFaqId reference on any expert_qa record pointing to this deleted FAQ
    const allRecords = await this.contentRequestRepository.getAllContentRequests();
    const now = this.clock.nowUtcIso();
    for (const raw of allRecords) {
      if (raw.recordType !== 'expert_qa') {
        continue;
      }
      const payload = safeParseJsonObject(raw.payloadJson);
      if (payload && payload.promotedFaqId === faqId) {
        const cleaned = { ...payload };
        delete cleaned.promotedFaqId;
        await this.contentRequestRepository.updateContentRequest({
          ...raw,
          payloadJson: JSON.stringify(cleaned),
          updatedAt: now,
        });
      }
    }

    this.logger.info('ADMIN_EXPERT_FAQ_DELETED', {
      actorId: actor.id,
      faqId,
    });

    return { ok: true, statusCode: 200 };
  }

  // =========================================================================
  // 3. Personal User Questions to Expert (100% Personal, Login Gate Enforced)
  // =========================================================================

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

    const categories = await this.listCategoriesAsync();
    const validCatIds = new Set(categories.map((c) => c.id));
    const requestedCatId =
      typeof input.categoryId === 'string' ? input.categoryId.trim() : '';
    const categoryId =
      requestedCatId && validCatIds.has(requestedCatId) ? requestedCatId : undefined;

    const { contentId, numericContentId } = normalizeOptionalContentId(input.contentId);
    const contentTitle = contentId
      ? sanitizePlainText(input.contentTitle ?? '', 200) || undefined
      : undefined;
    const contentRouteHash = contentId
      ? sanitizeInternalRouteHash(input.contentRouteHash)
      : undefined;

    const payload: ExpertQuestionPayload = {
      userDisplayName: sanitizePlainText(actor.displayName, 100) || `User #${actor.id}`,
      ...(categoryId ? { categoryId } : {}),
      ...(contentId ? { contentId } : {}),
      ...(contentTitle ? { contentTitle } : {}),
      ...(contentRouteHash ? { contentRouteHash } : {}),
      status: 'pending',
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
      hasCategory: Boolean(categoryId),
      hasContent: Boolean(contentId),
    });

    return {
      ok: true,
      statusCode: 201,
      data: toExpertQuestion(created, validCatIds),
    };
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

    const [mine, categories] = await Promise.all([
      this.contentRequestRepository.getContentRequestsByUserId(actor.id),
      this.listCategoriesAsync(),
    ]);
    const validCatIds = new Set(categories.map((c) => c.id));

    const items = mine
      .filter((r) => r.recordType === 'expert_qa' && r.userId === actor.id)
      .map((r) => toExpertQuestion(r, validCatIds))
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

    const [all, categories] = await Promise.all([
      this.contentRequestRepository.getAllContentRequests(),
      this.listCategoriesAsync(),
    ]);
    const validCatIds = new Set(categories.map((c) => c.id));
    const searchNorm = (filter.search ?? '').trim().toLowerCase();

    const items = all
      .filter((r) => r.recordType === 'expert_qa')
      .map((r) => toExpertQuestion(r, validCatIds))
      .filter((q) => {
        if (filter.status && filter.status !== 'all' && q.status !== filter.status) {
          return false;
        }
        if (
          filter.categoryId &&
          filter.categoryId !== 'all' &&
          q.categoryId !== filter.categoryId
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

  public async answerQuestionAsync(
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

    const categories = await this.listCategoriesAsync();
    const validCatIds = new Set(categories.map((c) => c.id));
    const current = toExpertQuestion(existing, validCatIds);
    const answerText = sanitizePlainText(input.answerText, 6000);

    const nextStatus: ExpertQaStatus =
      input.status === 'closed'
        ? 'closed'
        : answerText.length > 0
          ? 'answered'
          : 'pending';

    if (nextStatus === 'answered' && answerText.length < 2) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'ANSWER_REQUIRED',
        messageKey: 'admin.expertQa.error.answerRequired',
      };
    }

    const answeredByName =
      sanitizePlainText(input.answeredByName ?? '', 100) ||
      current.answeredByName ||
      DEFAULT_EXPERT_ANSWERER_NAME;

    const now = this.clock.nowUtcIso();
    const nextPayload: ExpertQuestionPayload = {
      userDisplayName: current.userDisplayName,
      ...(current.categoryId ? { categoryId: current.categoryId } : {}),
      ...(current.contentId ? { contentId: current.contentId } : {}),
      ...(current.contentTitle ? { contentTitle: current.contentTitle } : {}),
      ...(current.contentRouteHash
        ? { contentRouteHash: current.contentRouteHash }
        : {}),
      status: nextStatus,
      ...(answerText ? { answerText, answeredByName, answeredAt: now } : {}),
      ...(current.promotedFaqId ? { promotedFaqId: current.promotedFaqId } : {}),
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
    });

    return {
      ok: true,
      statusCode: 200,
      data: toExpertQuestion(updated, validCatIds),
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

    const categories = await this.listCategoriesAsync();
    const validCatIds = new Set(categories.map((c) => c.id));
    const current = toExpertQuestion(existing, validCatIds);
    const now = this.clock.nowUtcIso();

    const nextPayload: ExpertQuestionPayload = {
      userDisplayName: current.userDisplayName,
      ...(current.categoryId ? { categoryId: current.categoryId } : {}),
      ...(current.contentId ? { contentId: current.contentId } : {}),
      ...(current.contentTitle ? { contentTitle: current.contentTitle } : {}),
      ...(current.contentRouteHash
        ? { contentRouteHash: current.contentRouteHash }
        : {}),
      status: 'closed',
      ...(current.answerText ? { answerText: current.answerText } : {}),
      ...(current.answeredByName ? { answeredByName: current.answeredByName } : {}),
      ...(current.answeredAt ? { answeredAt: current.answeredAt } : {}),
      ...(current.promotedFaqId ? { promotedFaqId: current.promotedFaqId } : {}),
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
      data: toExpertQuestion(updated, validCatIds),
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

    return { ok: true, statusCode: 200 };
  }

  /**
   * Promotes an edited, completely anonymized FAQ entry from a user's question
   * and records `promotedFaqId` on the source question.
   * Zero personal user info (`userId`, `userDisplayName`) is copied into the FAQ.
   */
  public async promoteQuestionToFaqAsync(
    actor: AppUser | null,
    questionId: number,
    faqPayload: CreateFaqInput,
  ): Promise<ExpertQaActionResult<PromoteQuestionToFaqResult>> {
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

    const createdFaqRes = await this.createFaqAsync(actor, faqPayload);
    if (!createdFaqRes.ok || !createdFaqRes.data) {
      return {
        ok: false,
        statusCode: createdFaqRes.statusCode,
        errorCode: createdFaqRes.errorCode,
        messageKey: createdFaqRes.messageKey,
      };
    }

    const categories = await this.listCategoriesAsync();
    const validCatIds = new Set(categories.map((c) => c.id));
    const current = toExpertQuestion(existing, validCatIds);
    const now = this.clock.nowUtcIso();

    const nextPayload: ExpertQuestionPayload = {
      userDisplayName: current.userDisplayName,
      ...(current.categoryId ? { categoryId: current.categoryId } : {}),
      ...(current.contentId ? { contentId: current.contentId } : {}),
      ...(current.contentTitle ? { contentTitle: current.contentTitle } : {}),
      ...(current.contentRouteHash
        ? { contentRouteHash: current.contentRouteHash }
        : {}),
      status: current.status,
      ...(current.answerText ? { answerText: current.answerText } : {}),
      ...(current.answeredByName ? { answeredByName: current.answeredByName } : {}),
      ...(current.answeredAt ? { answeredAt: current.answeredAt } : {}),
      promotedFaqId: createdFaqRes.data.id,
    };

    const updated: ContentRequestItem = {
      ...existing,
      payloadJson: JSON.stringify(nextPayload),
      updatedAt: now,
    };
    await this.contentRequestRepository.updateContentRequest(updated);

    this.logger.info('ADMIN_EXPERT_QA_PROMOTED_TO_FAQ', {
      actorId: actor.id,
      questionId,
      faqId: createdFaqRes.data.id,
    });

    return {
      ok: true,
      statusCode: 201,
      data: {
        question: toExpertQuestion(updated, validCatIds),
        faq: createdFaqRes.data,
      },
    };
  }
}
