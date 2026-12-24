import type { IClock } from '../abstractions/IClock';
import type { ContentAggregate, IContentRepository } from '../abstractions/contentRepository';
import type { ILogger } from '../abstractions/ILogger';
import type { ISearchNormalizer } from '../abstractions/searchNormalizer';
import type { ITaxonomyRepository } from '../abstractions/taxonomyRepository';
import type { AppUser } from '../domain/auth';
import {
  AUDIENCE_LEVEL_VALUES,
  CONTENT_IMPACT_TIERS,
  ContentStatus,
  TARGET_GENDER_VALUES,
  isContentSoftDeleted,
  type AudienceLevel,
  type ContentFormat,
  type ContentImpactTier,
  type ContentItem,
  type TargetGender,
} from '../domain/content';
import type { PermissionKey } from '../domain/permissions';
import type { ContentPollSummary } from '../domain/polls';
import {
  CANONICAL_AGE_GROUP_KEYS,
  getCanonicalDisplayAgeGroups,
  normalizeToCanonicalAgeKey,
  type AgeGroup,
  type CanonicalAgeGroupKey,
} from '../domain/taxonomy';
import { notifyCatalogDataMutated } from './catalogCacheInvalidation';
import {
  normalizeImpactTier,
  resolveImpactLevelIdForTier,
} from './contentIdentityService';
import type { ContentRevisionService } from './contentRevisionService';
import { PermissionPolicyService } from './permissionPolicyService';
import type { PollService } from './pollService';
import { sanitizePollPlainText } from './pollService';

export const MODERATION_DESK_ROUTE = '#/admin/moderation-desk';
export const MODERATION_DESK_PERMISSION: PermissionKey = 'content.manage';
export const REVIEW_DUE_SOON_DAYS = 7;

export type ModerationPresetTab =
  | 'all'
  | 'review_due'
  | 'duplicate_flagged'
  | 'poll_feedback'
  | 'unreviewed';

export type ModerationDeskErrorCode =
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'ENTITY_NOT_FOUND'
  | 'ITEM_IN_TRASH'
  | 'INVALID_INPUT'
  | 'AGE_GROUP_REQUIRED'
  | 'REVISION_UNAVAILABLE'
  | 'REVISION_NOT_FOUND';

export interface ModerationDeskResult<T = void> {
  ok: boolean;
  statusCode: 200 | 400 | 403 | 404 | 409;
  data?: T;
  errorCode?: ModerationDeskErrorCode;
  messageKey?: string;
}

export interface QuickEditPatchInput {
  isInternational?: boolean;
  impactTier?: ContentImpactTier;
  targetGender?: TargetGender;
  audienceLevel?: AudienceLevel;
  /** Canonical 3-group keys ('child' | 'teen' | 'youth'); must remain non-empty */
  ageGroupKeys?: readonly string[];
  /** Optional explicit ageGroup IDs; must remain non-empty */
  ageGroupIds?: readonly number[];
  /** Optional explicit Persian/human change note override */
  changeNote?: string;
}

export interface MarkContentReviewedOptions {
  note?: string | null;
  /** Optional explicit extension of reviewDueDate by N months from now (e.g. 6) */
  extendReviewDueMonths?: number | null;
}

export interface QuickEditOutcome {
  item: ContentItem;
  ageGroupIds: number[];
  ageGroupKeys: CanonicalAgeGroupKey[];
  versionId: number | null;
  versionNumber: number | null;
  previousVersionId: number | null;
  previousVersionNumber: number | null;
  changeNote: string;
}

export interface ModerationQueueFilter {
  preset?: ModerationPresetTab;
  search?: string;
  format?: 'all' | ContentFormat;
  status?: 'all' | ContentStatus;
  ageGroupKey?: 'all' | CanonicalAgeGroupKey;
  isInternational?: 'all' | 'yes' | 'no';
  targetGender?: 'all' | TargetGender;
  impactTier?: 'all' | ContentImpactTier;
  page?: number;
  pageSize?: number;
}

export interface ModerationQueueItem {
  item: ContentItem;
  impactTier: ContentImpactTier;
  targetGender: TargetGender;
  audienceLevel: AudienceLevel;
  isInternational: boolean;
  ageGroupIds: number[];
  ageGroupKeys: CanonicalAgeGroupKey[];
  isReviewDue: boolean;
  isReviewOverdue: boolean;
  isUnreviewed: boolean;
  hasDuplicateFlag: boolean;
  pollSummary: ContentPollSummary;
}

export interface ModerationPresetCounts {
  all: number;
  review_due: number;
  duplicate_flagged: number;
  poll_feedback: number;
  unreviewed: number;
}

export interface ModerationQueuePage {
  items: ModerationQueueItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  trashedCount: number;
  presetCounts: ModerationPresetCounts;
  canonicalAgeGroups: AgeGroup[];
}

const DEFAULT_EMPTY_POLL_SUMMARY = (contentId: number): ContentPollSummary => ({
  contentId: String(contentId),
  totalResponses: 0,
  yesCount: 0,
  noCount: 0,
  descriptiveCount: 0,
  unreviewedCount: 0,
});

function toLatinDigits(raw: string): string {
  return raw
    .replace(/[۰-۹]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (ch) => String(ch.charCodeAt(0) - 0x0660));
}

/**
 * Converts a Jalali (13xx/14xx) date tuple to approximate UTC epoch ms (exact civil Jalali algorithm).
 */
function jalaliToUtcMs(jy: number, jm: number, jd: number): number {
  const jy2 = jy - 979;
  const jm2 = jm - 1;
  const jd2 = jd - 1;
  let jDayNo = 365 * jy2 + Math.floor(jy2 / 33) * 8 + Math.floor(((jy2 % 33) + 3) / 4);
  for (let i = 0; i < jm2; i += 1) {
    jDayNo += i < 6 ? 31 : 30;
  }
  jDayNo += jd2;
  let gDayNo = jDayNo + 79;
  let gy = 1600 + 400 * Math.floor(gDayNo / 146097);
  gDayNo %= 146097;
  let leap = true;
  if (gDayNo >= 36525) {
    gDayNo -= 1;
    gy += 100 * Math.floor(gDayNo / 36524);
    gDayNo %= 36524;
    if (gDayNo >= 365) gDayNo += 1;
    else leap = false;
  }
  gy += 4 * Math.floor(gDayNo / 1461);
  gDayNo %= 1461;
  if (gDayNo >= 366) {
    leap = false;
    gDayNo -= 1;
    gy += Math.floor(gDayNo / 365);
    gDayNo %= 365;
  }
  const gDaysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let gm = 0;
  while (gm < 12 && gDayNo >= gDaysInMonth[gm]) {
    gDayNo -= gDaysInMonth[gm];
    gm += 1;
  }
  return Date.UTC(gy, gm, gDayNo + 1);
}

/**
 * Parses Stage 42 `reviewDueDate` (ISO Gregorian `YYYY-MM-DD` or Jalali `1405/03/20`) into UTC ms.
 */
export function parseReviewDueDateMs(raw: string | null | undefined): number | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = toLatinDigits(raw).trim();
  if (!cleaned) return null;

  const match = cleaned.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (match) {
    const y = Number(match[1]);
    const m = Number(match[2]);
    const d = Number(match[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      if (y >= 1300 && y <= 1599) {
        return jalaliToUtcMs(y, m, d);
      }
      return Date.UTC(y, m - 1, d);
    }
  }
  const direct = Date.parse(cleaned);
  return Number.isFinite(direct) ? direct : null;
}

export function evaluateReviewDueStatus(
  reviewDueDate: string | null | undefined,
  nowMs: number,
): { isDue: boolean; isOverdue: boolean } {
  const dueMs = parseReviewDueDateMs(reviewDueDate);
  if (dueMs === null) {
    return { isDue: false, isOverdue: false };
  }
  const sevenDaysMs = REVIEW_DUE_SOON_DAYS * 24 * 60 * 60 * 1000;
  return {
    isOverdue: dueMs <= nowMs,
    isDue: dueMs <= nowMs + sevenDaysMs,
  };
}

export function isItemUnreviewed(item: Pick<ContentItem, 'updatedAt' | 'lastReviewedAt'>): boolean {
  if (!item.lastReviewedAt || !item.lastReviewedAt.trim()) {
    return true;
  }
  const reviewedMs = Date.parse(item.lastReviewedAt);
  const updatedMs = Date.parse(item.updatedAt);
  if (!Number.isFinite(reviewedMs)) {
    return true;
  }
  if (Number.isFinite(updatedMs) && updatedMs > reviewedMs) {
    return true;
  }
  return false;
}

function addMonthsToIsoDate(nowDate: Date, months: number): string {
  const next = new Date(nowDate.getTime());
  next.setUTCMonth(next.getUTCMonth() + months);
  const y = next.getUTCFullYear();
  const m = String(next.getUTCMonth() + 1).padStart(2, '0');
  const d = String(next.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function describeQuickEditChangeFa(patch: QuickEditPatchInput): string {
  if (patch.changeNote && patch.changeNote.trim()) {
    return patch.changeNote.trim();
  }
  const parts: string[] = [];
  if (typeof patch.isInternational === 'boolean') {
    parts.push(
      patch.isInternational ? 'فعال‌سازی برچسب بین‌المللی' : 'حذف برچسب بین‌المللی',
    );
  }
  if (patch.impactTier) {
    parts.push(
      patch.impactTier === 'nab' ? 'تغییر اثرگذاری به ناب' : 'تغییر اثرگذاری به معمولی',
    );
  }
  if (patch.targetGender) {
    const genderLabel =
      patch.targetGender === 'male'
        ? 'پسران'
        : patch.targetGender === 'female'
          ? 'دختران'
          : 'عمومی';
    parts.push(`تغییر جنسیت مخاطب به ${genderLabel}`);
  }
  if (patch.audienceLevel) {
    parts.push(
      patch.audienceLevel === 'elite'
        ? 'تغییر سطح مخاطب به نخبگانی'
        : 'تغییر سطح مخاطب به عمومی',
    );
  }
  if (patch.ageGroupKeys || patch.ageGroupIds) {
    parts.push('به‌روزرسانی گروه‌های سنی');
  }
  if (parts.length === 0) {
    return 'ویرایش سریع ناظر';
  }
  return `ویرایش سریع ناظر: ${parts.join('، ')}`;
}

/**
 * Moderator Quick-Edit Desk Service (Stage 46).
 *
 * Enforces:
 * - Per-contentId async serialization queue (Anti-Race Condition Mutex)
 * - Fresh read from repository before every mutation (never relies on stale UI state)
 * - Pure non-destructive patch (body, files, subtitles, sources untouched)
 * - Stage 36 revision history & 1-click rollback
 * - Stage 39 search text rebuild & catalog cache invalidation
 * - Strict 3-state ContentStatus preservation & soft-delete guard
 */
export class ModerationDeskService {
  private readonly contentRepository: IContentRepository;
  private readonly taxonomyRepository: ITaxonomyRepository;
  private readonly policyService: PermissionPolicyService;
  private readonly searchNormalizer: ISearchNormalizer;
  private readonly clock: IClock;
  private readonly logger: ILogger;
  private readonly revisionService?: ContentRevisionService;
  private readonly pollService?: PollService;

  /** Per-contentId promise tails guaranteeing sequential mutations without Lost Updates */
  private readonly contentQueues = new Map<number, Promise<unknown>>();

  constructor(deps: {
    contentRepository: IContentRepository;
    taxonomyRepository: ITaxonomyRepository;
    policyService: PermissionPolicyService;
    searchNormalizer: ISearchNormalizer;
    clock: IClock;
    logger: ILogger;
    revisionService?: ContentRevisionService;
    pollService?: PollService;
  }) {
    this.contentRepository = deps.contentRepository;
    this.taxonomyRepository = deps.taxonomyRepository;
    this.policyService = deps.policyService;
    this.searchNormalizer = deps.searchNormalizer;
    this.clock = deps.clock;
    this.logger = deps.logger;
    this.revisionService = deps.revisionService;
    this.pollService = deps.pollService;
  }

  /**
   * Serializes all mutations targeting the same `contentId` in strict FIFO order.
   */
  private enqueueForContent<T>(contentId: number, task: () => Promise<T>): Promise<T> {
    const prev = this.contentQueues.get(contentId) ?? Promise.resolve();
    const next = prev.then(task, task);
    const cleanup = next.finally(() => {
      if (this.contentQueues.get(contentId) === cleanup) {
        this.contentQueues.delete(contentId);
      }
    });
    this.contentQueues.set(contentId, cleanup);
    return next;
  }

  private async authorize<T>(actor: AppUser | null): Promise<ModerationDeskResult<T> | null> {
    const auth = await this.policyService.authorizeAnyPermission(
      actor,
      ['moderation.manage', MODERATION_DESK_PERMISSION],
      MODERATION_DESK_ROUTE,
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

  private async loadAggregate(contentId: number): Promise<ContentAggregate | null> {
    const item = await this.contentRepository.getContentItemById(contentId);
    if (!item) return null;
    const [sources, files, topicIds, tagIds, personIds, ageGroupIds] = await Promise.all([
      this.contentRepository.getSourcesByContentId(contentId),
      this.contentRepository.getFilesByContentId(contentId),
      this.contentRepository.getTopicIdsByContentId(contentId),
      this.contentRepository.getTagIdsByContentId(contentId),
      this.contentRepository.getPersonIdsByContentId(contentId),
      this.contentRepository.getAgeGroupIdsByContentId(contentId),
    ]);
    return { item, sources, files, topicIds, tagIds, personIds, ageGroupIds };
  }

  private async rebuildSearchText(aggregate: ContentAggregate): Promise<string> {
    const [topics, tags, persons] = await Promise.all([
      this.taxonomyRepository.getAllTopics(),
      this.taxonomyRepository.getAllTags(),
      this.taxonomyRepository.getAllPersons(),
    ]);
    const topicNames = topics
      .filter((t) => aggregate.topicIds.includes(t.id))
      .map((t) => t.name);
    const tagNames = tags.filter((t) => aggregate.tagIds.includes(t.id)).map((t) => t.name);
    const personNames = persons
      .filter((p) => aggregate.personIds.includes(p.id))
      .map((p) => p.name);

    const parts = [
      aggregate.item.title,
      aggregate.item.summary,
      aggregate.item.speakerName ?? '',
      ...topicNames,
      ...tagNames,
      ...personNames,
    ].filter((part) => typeof part === 'string' && part.trim().length > 0);

    return this.searchNormalizer.normalize(parts.join(' '));
  }

  private mapAgeGroupIdsToCanonicalKeys(
    ageGroupIds: readonly number[],
    allAgeGroups: readonly AgeGroup[],
  ): CanonicalAgeGroupKey[] {
    const byId = new Map<number, AgeGroup>();
    for (const g of allAgeGroups) byId.set(g.id, g);
    const keys = new Set<CanonicalAgeGroupKey>();
    for (const id of ageGroupIds) {
      const group = byId.get(id);
      const canonical = normalizeToCanonicalAgeKey(group?.key);
      if (canonical) {
        keys.add(canonical);
      }
    }
    return CANONICAL_AGE_GROUP_KEYS.filter((k) => keys.has(k));
  }

  /**
   * Ensures a baseline revision exists in Stage 36 history before the first quick edit,
   * returning the previous revision's id & versionNumber for 1-click Undo.
   */
  private async ensureBaselineRevisionAsync(
    aggregateBefore: ContentAggregate,
    actor: AppUser,
  ): Promise<{ previousVersionId: number | null; previousVersionNumber: number | null }> {
    if (!this.revisionService) {
      return { previousVersionId: null, previousVersionNumber: null };
    }
    const existingRes = await this.revisionService.listRevisionsForContentAsync(
      actor,
      aggregateBefore.item.id,
    );
    if (existingRes.ok && existingRes.data && existingRes.data.length > 0) {
      const latest = existingRes.data[0];
      return {
        previousVersionId: latest.id,
        previousVersionNumber: latest.versionNumber,
      };
    }
    const baseline = await this.revisionService.recordSnapshotInternalAsync({
      aggregate: aggregateBefore,
      actor,
      eventType: 'created',
      changeNote: 'نسخه پایه پیش از ویرایش سریع ناظر',
    });
    return {
      previousVersionId: baseline.id,
      previousVersionNumber: baseline.versionNumber,
    };
  }

  /**
   * Applies a non-destructive quick-edit patch inside the per-content sequential queue.
   */
  public async quickEditContent(
    contentId: number,
    actor: AppUser | null,
    patch: QuickEditPatchInput,
  ): Promise<ModerationDeskResult<QuickEditOutcome>> {
    const denied = await this.authorize<QuickEditOutcome>(actor);
    if (denied) return denied;

    if (!Number.isInteger(contentId) || contentId <= 0) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_INPUT',
        messageKey: 'admin.content.error.notFound',
      };
    }

    return this.enqueueForContent(contentId, async () => {
      const aggregate = await this.loadAggregate(contentId);
      if (!aggregate) {
        return {
          ok: false,
          statusCode: 404,
          errorCode: 'ENTITY_NOT_FOUND',
          messageKey: 'admin.content.error.notFound',
        };
      }

      if (isContentSoftDeleted(aggregate.item)) {
        return {
          ok: false,
          statusCode: 409,
          errorCode: 'ITEM_IN_TRASH',
          messageKey: 'admin.moderation46.error.itemInTrash',
        };
      }

      // Validate explicit enum fields
      if (
        patch.impactTier !== undefined &&
        !(CONTENT_IMPACT_TIERS as readonly string[]).includes(patch.impactTier)
      ) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'INVALID_INPUT',
          messageKey: 'admin.moderation46.error.invalidInput',
        };
      }
      if (
        patch.targetGender !== undefined &&
        !(TARGET_GENDER_VALUES as readonly string[]).includes(patch.targetGender)
      ) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'INVALID_INPUT',
          messageKey: 'admin.moderation46.error.invalidInput',
        };
      }
      if (
        patch.audienceLevel !== undefined &&
        !(AUDIENCE_LEVEL_VALUES as readonly string[]).includes(patch.audienceLevel)
      ) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'INVALID_INPUT',
          messageKey: 'admin.moderation46.error.invalidInput',
        };
      }

      const [allAgeGroups, allImpactLevels] = await Promise.all([
        this.taxonomyRepository.getAllAgeGroups(),
        this.taxonomyRepository.getAllImpactLevels(),
      ]);
      const canonicalDisplayGroups = getCanonicalDisplayAgeGroups(allAgeGroups);
      const idByCanonicalKey = new Map<CanonicalAgeGroupKey, number>();
      for (const grp of canonicalDisplayGroups) {
        const key = normalizeToCanonicalAgeKey(grp.key);
        if (key) idByCanonicalKey.set(key, grp.id);
      }

      // Resolve & validate age groups (NEVER allow empty set!)
      let nextAgeGroupIds = [...aggregate.ageGroupIds];
      let ageGroupsChanged = false;

      if (patch.ageGroupKeys !== undefined) {
        const resolvedIds = new Set<number>();
        for (const rawKey of patch.ageGroupKeys) {
          const canonical = normalizeToCanonicalAgeKey(rawKey);
          if (!canonical) {
            return {
              ok: false,
              statusCode: 400,
              errorCode: 'INVALID_INPUT',
              messageKey: 'admin.moderation46.error.invalidAgeGroup',
            };
          }
          const mappedId = idByCanonicalKey.get(canonical);
          if (mappedId !== undefined) {
            resolvedIds.add(mappedId);
          }
        }
        if (resolvedIds.size === 0) {
          return {
            ok: false,
            statusCode: 400,
            errorCode: 'AGE_GROUP_REQUIRED',
            messageKey: 'admin.moderation46.error.ageGroupRequired',
          };
        }
        nextAgeGroupIds = Array.from(resolvedIds).sort((a, b) => a - b);
        ageGroupsChanged = true;
      } else if (patch.ageGroupIds !== undefined) {
        const validSet = new Set<number>();
        const groupById = new Map<number, AgeGroup>();
        for (const g of allAgeGroups) groupById.set(g.id, g);

        for (const id of patch.ageGroupIds) {
          const grp = groupById.get(id);
          const canonical = normalizeToCanonicalAgeKey(grp?.key);
          if (canonical) {
            const canonicalId = idByCanonicalKey.get(canonical) ?? id;
            validSet.add(canonicalId);
          }
        }
        if (validSet.size === 0) {
          return {
            ok: false,
            statusCode: 400,
            errorCode: 'AGE_GROUP_REQUIRED',
            messageKey: 'admin.moderation46.error.ageGroupRequired',
          };
        }
        nextAgeGroupIds = Array.from(validSet).sort((a, b) => a - b);
        ageGroupsChanged = true;
      }

      // Capture baseline revision before applying mutation
      const { previousVersionId, previousVersionNumber } =
        await this.ensureBaselineRevisionAsync(aggregate, actor!);

      const nowIso = this.clock.nowUtcIso();
      const nextImpactTier: ContentImpactTier =
        patch.impactTier ?? normalizeImpactTier(aggregate.item, allImpactLevels);
      const nextImpactLevelId =
        patch.impactTier !== undefined
          ? resolveImpactLevelIdForTier(
              patch.impactTier,
              allImpactLevels,
              aggregate.item.impactLevelId,
            )
          : aggregate.item.impactLevelId;

      // Pure non-destructive patch: body, files, subtitles, sources, status, deletedAt stay untouched
      const updatedItem: ContentItem = {
        ...aggregate.item,
        isInternational:
          typeof patch.isInternational === 'boolean'
            ? patch.isInternational
            : Boolean(aggregate.item.isInternational),
        impactTier: nextImpactTier,
        impactLevelId: nextImpactLevelId,
        targetGender: patch.targetGender ?? aggregate.item.targetGender ?? 'all',
        audienceLevel: patch.audienceLevel ?? aggregate.item.audienceLevel ?? 'public',
        updatedAt: nowIso,
      };

      const updatedAggregate: ContentAggregate = {
        ...aggregate,
        item: updatedItem,
        ageGroupIds: nextAgeGroupIds,
      };

      updatedItem.searchText = await this.rebuildSearchText(updatedAggregate);

      await this.contentRepository.updateContentItem(updatedItem);
      if (ageGroupsChanged) {
        await this.contentRepository.replaceContentAgeGroups(contentId, nextAgeGroupIds);
      }

      // Invalidate Stage 39 catalog/search caches
      notifyCatalogDataMutated(this.contentRepository);

      const changeNote = describeQuickEditChangeFa(patch);
      let versionId: number | null = null;
      let versionNumber: number | null = null;
      if (this.revisionService) {
        const rev = await this.revisionService.recordSnapshotInternalAsync({
          aggregate: updatedAggregate,
          actor: actor!,
          eventType: 'updated',
          changeNote,
        });
        versionId = rev.id;
        versionNumber = rev.versionNumber;
      }

      this.logger.info('MODERATION_QUICK_EDIT_SAVED', {
        actorId: actor?.id,
        contentId,
        versionId,
        changeNote,
      });

      return {
        ok: true,
        statusCode: 200,
        data: {
          item: updatedItem,
          ageGroupIds: nextAgeGroupIds,
          ageGroupKeys: this.mapAgeGroupIdsToCanonicalKeys(nextAgeGroupIds, allAgeGroups),
          versionId,
          versionNumber,
          previousVersionId,
          previousVersionNumber,
          changeNote,
        },
      };
    });
  }

  /**
   * Marks a content item as reviewed by the moderator (`lastReviewedAt` / `lastReviewedBy`),
   * optionally extending an expired `reviewDueDate` by N months and recording a Stage 36 revision.
   */
  public async markContentReviewed(
    contentId: number,
    actor: AppUser | null,
    options: MarkContentReviewedOptions = {},
  ): Promise<ModerationDeskResult<QuickEditOutcome>> {
    const denied = await this.authorize<QuickEditOutcome>(actor);
    if (denied) return denied;

    if (!Number.isInteger(contentId) || contentId <= 0) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_INPUT',
        messageKey: 'admin.content.error.notFound',
      };
    }

    return this.enqueueForContent(contentId, async () => {
      const aggregate = await this.loadAggregate(contentId);
      if (!aggregate) {
        return {
          ok: false,
          statusCode: 404,
          errorCode: 'ENTITY_NOT_FOUND',
          messageKey: 'admin.content.error.notFound',
        };
      }

      if (isContentSoftDeleted(aggregate.item)) {
        return {
          ok: false,
          statusCode: 409,
          errorCode: 'ITEM_IN_TRASH',
          messageKey: 'admin.moderation46.error.itemInTrash',
        };
      }

      const { previousVersionId, previousVersionNumber } =
        await this.ensureBaselineRevisionAsync(aggregate, actor!);

      const nowDate = this.clock.now();
      const nowIso = nowDate.toISOString();
      const reviewerName =
        actor?.displayName?.trim() || actor?.email?.trim() || `#${actor?.id ?? 0}`;
      const cleanNote = sanitizePollPlainText(options.note).slice(0, 300) || undefined;

      let nextReviewDueDate = aggregate.item.reviewDueDate ?? null;
      const extendMonths =
        typeof options.extendReviewDueMonths === 'number' &&
        Number.isInteger(options.extendReviewDueMonths) &&
        options.extendReviewDueMonths > 0 &&
        options.extendReviewDueMonths <= 60
          ? options.extendReviewDueMonths
          : null;

      if (extendMonths !== null) {
        nextReviewDueDate = addMonthsToIsoDate(nowDate, extendMonths);
      }

      const updatedItem: ContentItem = {
        ...aggregate.item,
        lastReviewedAt: nowIso,
        lastReviewedBy: reviewerName,
        lastReviewNote: cleanNote ?? aggregate.item.lastReviewNote,
        reviewDueDate: nextReviewDueDate,
        // Keep updatedAt == nowIso == lastReviewedAt so isItemUnreviewed becomes false immediately
        updatedAt: nowIso,
      };

      const updatedAggregate: ContentAggregate = {
        ...aggregate,
        item: updatedItem,
      };

      await this.contentRepository.updateContentItem(updatedItem);
      notifyCatalogDataMutated(this.contentRepository);

      const changeNote =
        extendMonths !== null
          ? `تأیید بازبینی ناظر و تمدید تاریخ بازبینی دوره‌ای (${extendMonths} ماه)`
          : cleanNote
            ? `تأیید بازبینی ناظر: ${cleanNote}`
            : 'تأیید بازبینی ناظر (✓ بررسی شد)';

      let versionId: number | null = null;
      let versionNumber: number | null = null;
      if (this.revisionService) {
        const rev = await this.revisionService.recordSnapshotInternalAsync({
          aggregate: updatedAggregate,
          actor: actor!,
          eventType: 'updated',
          changeNote,
        });
        versionId = rev.id;
        versionNumber = rev.versionNumber;
      }

      const allAgeGroups = await this.taxonomyRepository.getAllAgeGroups();
      this.logger.info('MODERATION_CONTENT_REVIEWED', {
        actorId: actor?.id,
        contentId,
        lastReviewedAt: nowIso,
        extendedMonths: extendMonths,
      });

      return {
        ok: true,
        statusCode: 200,
        data: {
          item: updatedItem,
          ageGroupIds: [...aggregate.ageGroupIds],
          ageGroupKeys: this.mapAgeGroupIdsToCanonicalKeys(aggregate.ageGroupIds, allAgeGroups),
          versionId,
          versionNumber,
          previousVersionId,
          previousVersionNumber,
          changeNote,
        },
      };
    });
  }

  /**
   * 1-Click Rollback using Stage 36 revision snapshots.
   * Restores quick-edit metadata & ageGroupIds while preserving immutable Audit Trail
   * (records a new compensating `rollback` revision), invalidating Stage 39 search cache,
   * and NEVER reviving soft-deleted items.
   */
  public async rollbackQuickEdit(
    contentId: number,
    targetVersionId: number,
    actor: AppUser | null,
  ): Promise<ModerationDeskResult<QuickEditOutcome>> {
    const denied = await this.authorize<QuickEditOutcome>(actor);
    if (denied) return denied;

    if (!this.revisionService) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'REVISION_UNAVAILABLE',
        messageKey: 'admin.revisions.error.unavailable',
      };
    }

    if (!Number.isInteger(contentId) || contentId <= 0 || !Number.isInteger(targetVersionId) || targetVersionId <= 0) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_INPUT',
        messageKey: 'admin.revisions.error.notFound',
      };
    }

    return this.enqueueForContent(contentId, async () => {
      const aggregate = await this.loadAggregate(contentId);
      if (!aggregate) {
        return {
          ok: false,
          statusCode: 404,
          errorCode: 'ENTITY_NOT_FOUND',
          messageKey: 'admin.content.error.notFound',
        };
      }

      // CRITICAL: Never revive soft-deleted items via rollback
      if (isContentSoftDeleted(aggregate.item)) {
        return {
          ok: false,
          statusCode: 409,
          errorCode: 'ITEM_IN_TRASH',
          messageKey: 'admin.moderation46.error.itemInTrash',
        };
      }

      const targetRevision = await this.revisionService!.getRevisionByIdInternalAsync(targetVersionId);
      if (!targetRevision || targetRevision.contentId !== contentId) {
        return {
          ok: false,
          statusCode: 404,
          errorCode: 'REVISION_NOT_FOUND',
          messageKey: 'admin.revisions.error.notFound',
        };
      }

      const [allAgeGroups, allImpactLevels] = await Promise.all([
        this.taxonomyRepository.getAllAgeGroups(),
        this.taxonomyRepository.getAllImpactLevels(),
      ]);

      const nowIso = this.clock.nowUtcIso();
      const restoredImpactTier: ContentImpactTier =
        targetRevision.impactTier ??
        normalizeImpactTier(
          { impactLevelId: targetRevision.impactLevelId },
          allImpactLevels,
        );
      const restoredImpactLevelId =
        targetRevision.impactLevelId !== undefined
          ? targetRevision.impactLevelId
          : resolveImpactLevelIdForTier(restoredImpactTier, allImpactLevels);

      const updatedItem: ContentItem = {
        ...aggregate.item,
        // Never overwrite soft-delete fields or status; restore Stage 42/46 quick-edit fields
        isInternational:
          targetRevision.isInternational !== undefined
            ? Boolean(targetRevision.isInternational)
            : Boolean(aggregate.item.isInternational),
        impactTier: restoredImpactTier,
        impactLevelId: restoredImpactLevelId,
        targetGender: targetRevision.targetGender ?? aggregate.item.targetGender ?? 'all',
        audienceLevel: targetRevision.audienceLevel ?? aggregate.item.audienceLevel ?? 'public',
        reviewDueDate:
          targetRevision.reviewDueDate !== undefined
            ? targetRevision.reviewDueDate
            : aggregate.item.reviewDueDate,
        lastReviewedAt:
          targetRevision.lastReviewedAt !== undefined
            ? targetRevision.lastReviewedAt
            : aggregate.item.lastReviewedAt,
        lastReviewedBy:
          targetRevision.lastReviewedBy !== undefined
            ? targetRevision.lastReviewedBy
            : aggregate.item.lastReviewedBy,
        lastReviewNote:
          targetRevision.lastReviewNote !== undefined
            ? targetRevision.lastReviewNote
            : aggregate.item.lastReviewNote,
        updatedAt: nowIso,
      };

      const restoredAgeGroupIds =
        targetRevision.ageGroupIds.length > 0
          ? [...targetRevision.ageGroupIds]
          : [...aggregate.ageGroupIds];

      const updatedAggregate: ContentAggregate = {
        ...aggregate,
        item: updatedItem,
        ageGroupIds: restoredAgeGroupIds,
      };
      updatedItem.searchText = await this.rebuildSearchText(updatedAggregate);

      await this.contentRepository.updateContentItem(updatedItem);
      if (targetRevision.ageGroupIds.length > 0) {
        await this.contentRepository.replaceContentAgeGroups(contentId, restoredAgeGroupIds);
      }

      notifyCatalogDataMutated(this.contentRepository);

      const changeNote = `بازگشت سریع ناظر به نسخه ${targetRevision.versionNumber}`;
      const rollbackRev = await this.revisionService!.recordSnapshotInternalAsync({
        aggregate: updatedAggregate,
        actor: actor!,
        eventType: 'rollback',
        restoredFromVersion: targetRevision.versionNumber,
        changeNote,
      });

      this.logger.info('MODERATION_QUICK_EDIT_ROLLBACK', {
        actorId: actor?.id,
        contentId,
        restoredFromVersion: targetRevision.versionNumber,
        newVersionId: rollbackRev.id,
      });

      return {
        ok: true,
        statusCode: 200,
        data: {
          item: updatedItem,
          ageGroupIds: restoredAgeGroupIds,
          ageGroupKeys: this.mapAgeGroupIdsToCanonicalKeys(restoredAgeGroupIds, allAgeGroups),
          versionId: rollbackRev.id,
          versionNumber: rollbackRev.versionNumber,
          previousVersionId: targetRevision.id,
          previousVersionNumber: targetRevision.versionNumber,
          changeNote,
        },
      };
    });
  }

  /**
   * Queries the Moderator Quick-Edit Desk queue with preset tabs, combined filters,
   * automatic exclusion of Stage 45 trashed items, pagination, and batch poll summaries.
   */
  public async queryModerationQueue(
    actor: AppUser | null,
    filter: ModerationQueueFilter = {},
  ): Promise<ModerationDeskResult<ModerationQueuePage>> {
    const denied = await this.authorize<ModerationQueuePage>(actor);
    if (denied) return denied;

    const [allItems, allContentAgeGroups, allAgeGroups, allImpactLevels] = await Promise.all([
      this.contentRepository.getAllContentItems(),
      this.contentRepository.getAllContentAgeGroups(),
      this.taxonomyRepository.getAllAgeGroups(),
      this.taxonomyRepository.getAllImpactLevels(),
    ]);

    const canonicalAgeGroups = getCanonicalDisplayAgeGroups(allAgeGroups);
    const activeItems: ContentItem[] = [];
    let trashedCount = 0;

    for (const item of allItems) {
      if (isContentSoftDeleted(item)) {
        trashedCount += 1;
      } else {
        activeItems.push(item);
      }
    }

    const ageIdsByContent = new Map<number, number[]>();
    for (const rel of allContentAgeGroups) {
      const list = ageIdsByContent.get(rel.contentId);
      if (list) list.push(rel.ageGroupId);
      else ageIdsByContent.set(rel.contentId, [rel.ageGroupId]);
    }

    // Batch-load poll summaries in a single scan (zero N+1 queries)
    const pollSummaryMap = this.pollService
      ? await this.pollService.getPollSummariesByContentIds(activeItems.map((i) => i.id))
      : new Map<string, ContentPollSummary>();

    const nowMs = this.clock.now().getTime();

    const enriched: ModerationQueueItem[] = activeItems.map((item) => {
      const ageGroupIds = ageIdsByContent.get(item.id) ?? [];
      const ageGroupKeys = this.mapAgeGroupIdsToCanonicalKeys(ageGroupIds, allAgeGroups);
      const due = evaluateReviewDueStatus(item.reviewDueDate, nowMs);
      const unreviewed = isItemUnreviewed(item);
      const hasDuplicateFlag = Boolean(item.duplicateOverride);
      const pollSummary =
        pollSummaryMap.get(String(item.id)) ?? DEFAULT_EMPTY_POLL_SUMMARY(item.id);

      return {
        item,
        impactTier: normalizeImpactTier(item, allImpactLevels),
        targetGender: item.targetGender ?? 'all',
        audienceLevel: item.audienceLevel ?? 'public',
        isInternational: Boolean(item.isInternational),
        ageGroupIds,
        ageGroupKeys,
        isReviewDue: due.isDue,
        isReviewOverdue: due.isOverdue,
        isUnreviewed: unreviewed,
        hasDuplicateFlag,
        pollSummary,
      };
    });

    const presetCounts: ModerationPresetCounts = {
      all: enriched.length,
      review_due: enriched.filter((e) => e.isReviewDue).length,
      duplicate_flagged: enriched.filter((e) => e.hasDuplicateFlag).length,
      poll_feedback: enriched.filter((e) => e.pollSummary.totalResponses > 0).length,
      unreviewed: enriched.filter((e) => e.isUnreviewed).length,
    };

    const preset: ModerationPresetTab = filter.preset ?? 'all';
    const normalizedSearch = filter.search?.trim()
      ? this.searchNormalizer.normalize(filter.search.trim())
      : '';
    const searchTokens = normalizedSearch ? normalizedSearch.split(' ').filter(Boolean) : [];

    let filtered = enriched.filter((entry) => {
      if (preset === 'review_due' && !entry.isReviewDue) return false;
      if (preset === 'duplicate_flagged' && !entry.hasDuplicateFlag) return false;
      if (preset === 'poll_feedback' && entry.pollSummary.totalResponses <= 0) return false;
      if (preset === 'unreviewed' && !entry.isUnreviewed) return false;

      if (filter.format && filter.format !== 'all' && entry.item.format !== filter.format) {
        return false;
      }
      if (filter.status && filter.status !== 'all' && entry.item.status !== filter.status) {
        return false;
      }
      if (
        filter.ageGroupKey &&
        filter.ageGroupKey !== 'all' &&
        !entry.ageGroupKeys.includes(filter.ageGroupKey)
      ) {
        return false;
      }
      if (filter.isInternational === 'yes' && !entry.isInternational) return false;
      if (filter.isInternational === 'no' && entry.isInternational) return false;
      if (
        filter.targetGender &&
        filter.targetGender !== 'all' &&
        entry.targetGender !== filter.targetGender
      ) {
        return false;
      }
      if (
        filter.impactTier &&
        filter.impactTier !== 'all' &&
        entry.impactTier !== filter.impactTier
      ) {
        return false;
      }
      if (searchTokens.length > 0) {
        const haystack = this.searchNormalizer.normalize(
          `${entry.item.title} ${entry.item.slug} ${entry.item.summary} ${entry.item.searchText ?? ''}`,
        );
        for (const tok of searchTokens) {
          if (!haystack.includes(tok)) {
            return false;
          }
        }
      }
      return true;
    });

    // Context-aware sorting per preset
    if (preset === 'poll_feedback') {
      filtered = filtered.sort(
        (a, b) =>
          b.pollSummary.unreviewedCount - a.pollSummary.unreviewedCount ||
          b.pollSummary.noCount - a.pollSummary.noCount ||
          b.pollSummary.totalResponses - a.pollSummary.totalResponses ||
          Date.parse(b.item.updatedAt) - Date.parse(a.item.updatedAt),
      );
    } else if (preset === 'review_due') {
      filtered = filtered.sort((a, b) => {
        const aDue = parseReviewDueDateMs(a.item.reviewDueDate) ?? Number.MAX_SAFE_INTEGER;
        const bDue = parseReviewDueDateMs(b.item.reviewDueDate) ?? Number.MAX_SAFE_INTEGER;
        return aDue - bDue || Date.parse(b.item.updatedAt) - Date.parse(a.item.updatedAt);
      });
    } else {
      filtered = filtered.sort(
        (a, b) => Date.parse(b.item.updatedAt) - Date.parse(a.item.updatedAt) || b.item.id - a.item.id,
      );
    }

    const pageSize = Math.max(1, Math.min(100, filter.pageSize ?? 25));
    const totalCount = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
    const page = Math.max(1, Math.min(totalPages, filter.page ?? 1));
    const start = (page - 1) * pageSize;

    return {
      ok: true,
      statusCode: 200,
      data: {
        items: filtered.slice(start, start + pageSize),
        totalCount,
        page,
        pageSize,
        totalPages,
        trashedCount,
        presetCounts,
        canonicalAgeGroups,
      },
    };
  }
}
