import type { IClock } from '../abstractions/IClock';
import type { ILogger } from '../abstractions/ILogger';
import type { ContentAggregate } from '../abstractions/contentRepository';
import type { IContentRevisionRepository } from '../abstractions/contentRevisionRepository';
import type { AppUser } from '../domain/auth';
import type { ContentSource } from '../domain/content';
import type { PermissionKey } from '../domain/permissions';
import type {
  ContentRevision,
  ContentRevisionEventType,
  ContentRevisionSourceSnapshot,
  ContentRevisionSummary,
} from '../domain/revisions';
import { sanitizeHtml } from './htmlSanitizer';
import { PermissionPolicyService } from './permissionPolicyService';
import {
  compareContentRevisions,
  type ContentRevisionComparison,
} from './textDiffService';

export const MAX_REVISIONS_PER_CONTENT = 50;
export const MAX_CHANGE_NOTE_LENGTH = 300;
const REVISION_ROUTE_PATH = '#/admin/content';
const REVISION_PERMISSION_KEY: PermissionKey = 'content.manage';

export type ContentRevisionErrorCode =
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'REVISION_NOT_FOUND'
  | 'INVALID_INPUT';

export interface ContentRevisionServiceResult<T = void> {
  ok: boolean;
  statusCode: 200 | 400 | 403 | 404;
  data?: T;
  errorCode?: ContentRevisionErrorCode;
  messageKey?: string;
}

export interface ContentRevisionDetailPayload {
  revision: ContentRevision;
  sources: ContentRevisionSourceSnapshot[];
}

export interface ContentRevisionComparisonPayload {
  fromRevision: ContentRevision;
  toRevision: ContentRevision;
  comparison: ContentRevisionComparison;
}

export interface RecordSnapshotInternalParams {
  aggregate: ContentAggregate;
  actor: AppUser;
  eventType: ContentRevisionEventType;
  changeNote?: string | null;
  restoredFromVersion?: number | null;
  maxRevisions?: number;
}

export function sanitizeChangeNote(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) {
    return null;
  }
  return cleaned.length > MAX_CHANGE_NOTE_LENGTH
    ? cleaned.slice(0, MAX_CHANGE_NOTE_LENGTH).trim()
    : cleaned;
}

export function serializeSourcesSnapshot(
  sources: readonly Pick<ContentSource, 'title' | 'url' | 'note' | 'sortOrder'>[],
): string {
  const normalized: ContentRevisionSourceSnapshot[] = [...sources]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((src, idx) => ({
      title: (src.title ?? '').trim(),
      url: src.url ? src.url.trim() : null,
      note: src.note ? src.note.trim() : null,
      sortOrder: typeof src.sortOrder === 'number' ? src.sortOrder : idx,
    }));
  return JSON.stringify(normalized);
}

export function parseSourcesSnapshotJson(json: string): ContentRevisionSourceSnapshot[] {
  if (!json) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(json);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed
      .filter(
        (entry): entry is ContentRevisionSourceSnapshot =>
          Boolean(entry) &&
          typeof entry === 'object' &&
          typeof (entry as { title?: unknown }).title === 'string',
      )
      .map((entry, idx) => ({
        title: entry.title.trim(),
        url: typeof entry.url === 'string' && entry.url.trim() ? entry.url.trim() : null,
        note: typeof entry.note === 'string' && entry.note.trim() ? entry.note.trim() : null,
        sortOrder: typeof entry.sortOrder === 'number' ? entry.sortOrder : idx,
      }));
  } catch {
    return [];
  }
}

export function toContentRevisionSummary(
  revision: ContentRevision,
): ContentRevisionSummary {
  const sources = parseSourcesSnapshotJson(revision.sourcesSnapshotJson);
  return {
    id: revision.id,
    contentId: revision.contentId,
    versionNumber: revision.versionNumber,
    eventType: revision.eventType,
    statusAtSnapshot: revision.statusAtSnapshot,
    title: revision.title,
    slug: revision.slug,
    summary: revision.summary,
    format: revision.format,
    languageCode: revision.languageCode,
    impactLevelId: revision.impactLevelId,
    readWatchMinutes: revision.readWatchMinutes,
    thumbnailKey: revision.thumbnailKey,
    isFeatured: revision.isFeatured,
    sourcesCount: sources.length,
    topicIds: [...revision.topicIds],
    tagIds: [...revision.tagIds],
    personIds: [...revision.personIds],
    ageGroupIds: [...revision.ageGroupIds],
    actorId: revision.actorId,
    actorDisplayName: revision.actorDisplayName,
    changeNote: revision.changeNote,
    restoredFromVersion: revision.restoredFromVersion,
    createdAt: revision.createdAt,
    isInternational: revision.isInternational,
    targetGender: revision.targetGender,
    audienceLevel: revision.audienceLevel,
    impactTier: revision.impactTier,
    reviewDueDate: revision.reviewDueDate,
    lastReviewedAt: revision.lastReviewedAt,
    lastReviewedBy: revision.lastReviewedBy,
  };
}

function sortedNumericKey(ids: readonly number[]): string {
  return JSON.stringify([...ids].sort((a, b) => a - b));
}

function isSnapshotContentIdentical(
  latest: ContentRevision,
  candidate: Omit<ContentRevision, 'id' | 'versionNumber' | 'eventType' | 'statusAtSnapshot' | 'actorId' | 'actorDisplayName' | 'changeNote' | 'restoredFromVersion' | 'createdAt'>,
): boolean {
  return (
    latest.title === candidate.title &&
    latest.slug === candidate.slug &&
    latest.summary === candidate.summary &&
    (latest.body ?? null) === (candidate.body ?? null) &&
    latest.format === candidate.format &&
    latest.languageCode === candidate.languageCode &&
    (latest.impactLevelId ?? null) === (candidate.impactLevelId ?? null) &&
    (latest.readWatchMinutes ?? null) === (candidate.readWatchMinutes ?? null) &&
    (latest.thumbnailKey ?? null) === (candidate.thumbnailKey ?? null) &&
    latest.isFeatured === candidate.isFeatured &&
    latest.sourcesSnapshotJson === candidate.sourcesSnapshotJson &&
    sortedNumericKey(latest.topicIds) === sortedNumericKey(candidate.topicIds) &&
    sortedNumericKey(latest.tagIds) === sortedNumericKey(candidate.tagIds) &&
    sortedNumericKey(latest.personIds) === sortedNumericKey(candidate.personIds) &&
    sortedNumericKey(latest.ageGroupIds) === sortedNumericKey(candidate.ageGroupIds) &&
    Boolean(latest.isInternational) === Boolean(candidate.isInternational) &&
    (latest.targetGender ?? 'all') === (candidate.targetGender ?? 'all') &&
    (latest.audienceLevel ?? 'public') === (candidate.audienceLevel ?? 'public') &&
    (latest.impactTier ?? 'normal') === (candidate.impactTier ?? 'normal') &&
    (latest.reviewDueDate ?? null) === (candidate.reviewDueDate ?? null) &&
    (latest.lastReviewedAt ?? null) === (candidate.lastReviewedAt ?? null)
  );
}

export class ContentRevisionService {
  private readonly revisionRepository: IContentRevisionRepository;
  private readonly policyService: PermissionPolicyService;
  private readonly clock: IClock;
  private readonly logger: ILogger;

  constructor(
    revisionRepository: IContentRevisionRepository,
    policyService: PermissionPolicyService,
    clock: IClock,
    logger: ILogger,
  ) {
    this.revisionRepository = revisionRepository;
    this.policyService = policyService;
    this.clock = clock;
    this.logger = logger;
  }

  private async authorize<T>(
    actor: AppUser | null,
    routePath: string = REVISION_ROUTE_PATH,
  ): Promise<ContentRevisionServiceResult<T> | null> {
    const auth = await this.policyService.authorizeAnyPermission(
      actor,
      [REVISION_PERMISSION_KEY, 'moderation.manage'],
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

  public async recordSnapshotInternalAsync(
    params: RecordSnapshotInternalParams,
  ): Promise<ContentRevision> {
    const { aggregate, actor, eventType } = params;
    const item = aggregate.item;
    const cleanNote = sanitizeChangeNote(params.changeNote);
    const maxAllowed =
      typeof params.maxRevisions === 'number' &&
      Number.isInteger(params.maxRevisions) &&
      params.maxRevisions > 0
        ? params.maxRevisions
        : MAX_REVISIONS_PER_CONTENT;

    const cleanBody = item.body ? sanitizeHtml(item.body) : null;
    const sourcesSnapshotJson = serializeSourcesSnapshot(aggregate.sources);
    const topicIds = [...aggregate.topicIds];
    const tagIds = [...aggregate.tagIds];
    const personIds = [...aggregate.personIds];
    const ageGroupIds = [...aggregate.ageGroupIds];

    const latest = await this.revisionRepository.getLatestByContentId(item.id);

    if (
      eventType === 'updated' &&
      !cleanNote &&
      latest &&
      isSnapshotContentIdentical(latest, {
        contentId: item.id,
        title: item.title,
        slug: item.slug,
        summary: item.summary,
        body: cleanBody,
        format: item.format,
        languageCode: item.languageCode,
        impactLevelId: item.impactLevelId,
        readWatchMinutes: item.readWatchMinutes,
        thumbnailKey: item.thumbnailKey,
        isFeatured: item.isFeatured,
        sourcesSnapshotJson,
        topicIds,
        tagIds,
        personIds,
        ageGroupIds,
        isInternational: Boolean(item.isInternational),
        targetGender: item.targetGender ?? 'all',
        audienceLevel: item.audienceLevel ?? 'public',
        impactTier: item.impactTier,
        reviewDueDate: item.reviewDueDate ?? null,
        lastReviewedAt: item.lastReviewedAt ?? null,
        lastReviewedBy: item.lastReviewedBy,
        lastReviewNote: item.lastReviewNote,
      })
    ) {
      return latest;
    }

    const nextVersionNumber = (latest?.versionNumber ?? 0) + 1;
    const actorDisplayName =
      (actor.displayName ?? '').trim() ||
      (actor.email ?? '').trim() ||
      `#${actor.id}`;

    const created = await this.revisionRepository.createRevision({
      contentId: item.id,
      versionNumber: nextVersionNumber,
      eventType,
      statusAtSnapshot: item.status,
      title: item.title,
      slug: item.slug,
      summary: item.summary,
      body: cleanBody,
      format: item.format,
      languageCode: item.languageCode,
      impactLevelId: item.impactLevelId,
      readWatchMinutes: item.readWatchMinutes,
      thumbnailKey: item.thumbnailKey,
      isFeatured: item.isFeatured,
      sourcesSnapshotJson,
      topicIds,
      tagIds,
      personIds,
      ageGroupIds,
      actorId: actor.id,
      actorDisplayName,
      changeNote: cleanNote,
      restoredFromVersion:
        eventType === 'rollback' ? (params.restoredFromVersion ?? null) : null,
      createdAt: this.clock.nowUtcIso(),
      isInternational: Boolean(item.isInternational),
      targetGender: item.targetGender ?? 'all',
      audienceLevel: item.audienceLevel ?? 'public',
      impactTier: item.impactTier,
      reviewDueDate: item.reviewDueDate ?? null,
      lastReviewedAt: item.lastReviewedAt ?? null,
      lastReviewedBy: item.lastReviewedBy,
      lastReviewNote: item.lastReviewNote,
    });

    // Enforce retention cap by pruning the oldest revisions while preserving monotonic version numbers
    const allForContent = await this.revisionRepository.getByContentId(item.id);
    if (allForContent.length > maxAllowed) {
      const sortedNewestFirst = [...allForContent].sort(
        (a, b) => b.versionNumber - a.versionNumber || b.id - a.id,
      );
      const excessIds = sortedNewestFirst.slice(maxAllowed).map((rev) => rev.id);
      if (excessIds.length > 0) {
        await this.revisionRepository.deleteByIds(excessIds);
      }
    }

    this.logger.info('CONTENT_REVISION_RECORDED', {
      contentId: item.id,
      versionNumber: created.versionNumber,
      eventType: created.eventType,
      actorId: actor.id,
    });

    return created;
  }

  public async getRevisionByIdInternalAsync(
    revisionId: number,
  ): Promise<ContentRevision | null> {
    return this.revisionRepository.getById(revisionId);
  }

  public async listRevisionsForContentAsync(
    actor: AppUser | null,
    contentId: number,
  ): Promise<ContentRevisionServiceResult<ContentRevisionSummary[]>> {
    const denied = await this.authorize<ContentRevisionSummary[]>(
      actor,
      `${REVISION_ROUTE_PATH}/edit/${contentId}`,
    );
    if (denied) return denied;

    if (!Number.isInteger(contentId) || contentId <= 0) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_INPUT',
        messageKey: 'admin.content.error.notFound',
      };
    }

    const rows = await this.revisionRepository.getByContentId(contentId);
    const summaries = [...rows]
      .sort((a, b) => b.versionNumber - a.versionNumber || b.id - a.id)
      .map(toContentRevisionSummary);

    return {
      ok: true,
      statusCode: 200,
      data: summaries,
    };
  }

  public async getRevisionDetailAsync(
    actor: AppUser | null,
    contentId: number,
    revisionId: number,
  ): Promise<ContentRevisionServiceResult<ContentRevisionDetailPayload>> {
    const denied = await this.authorize<ContentRevisionDetailPayload>(
      actor,
      `${REVISION_ROUTE_PATH}/edit/${contentId}`,
    );
    if (denied) return denied;

    const revision = await this.revisionRepository.getById(revisionId);
    if (!revision || revision.contentId !== contentId) {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'REVISION_NOT_FOUND',
        messageKey: 'admin.revisions.error.notFound',
      };
    }

    return {
      ok: true,
      statusCode: 200,
      data: {
        revision,
        sources: parseSourcesSnapshotJson(revision.sourcesSnapshotJson),
      },
    };
  }

  public async compareRevisionsAsync(
    actor: AppUser | null,
    contentId: number,
    fromRevisionId: number,
    toRevisionId: number,
  ): Promise<ContentRevisionServiceResult<ContentRevisionComparisonPayload>> {
    const denied = await this.authorize<ContentRevisionComparisonPayload>(
      actor,
      `${REVISION_ROUTE_PATH}/edit/${contentId}`,
    );
    if (denied) return denied;

    const [fromRevision, toRevision] = await Promise.all([
      this.revisionRepository.getById(fromRevisionId),
      this.revisionRepository.getById(toRevisionId),
    ]);

    if (
      !fromRevision ||
      !toRevision ||
      fromRevision.contentId !== contentId ||
      toRevision.contentId !== contentId
    ) {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'REVISION_NOT_FOUND',
        messageKey: 'admin.revisions.error.notFound',
      };
    }

    const comparison = compareContentRevisions(fromRevision, toRevision);

    return {
      ok: true,
      statusCode: 200,
      data: {
        fromRevision,
        toRevision,
        comparison,
      },
    };
  }

  public async getRevisionCountsMapAsync(
    actor: AppUser | null,
    contentIds: readonly number[],
  ): Promise<ContentRevisionServiceResult<Record<number, number>>> {
    const denied = await this.authorize<Record<number, number>>(
      actor,
      REVISION_ROUTE_PATH,
    );
    if (denied) return denied;

    const counts: Record<number, number> = {};
    const uniqueIds = Array.from(
      new Set(contentIds.filter((id) => Number.isInteger(id) && id > 0)),
    );

    await Promise.all(
      uniqueIds.map(async (id) => {
        counts[id] = await this.revisionRepository.countByContentId(id);
      }),
    );

    return {
      ok: true,
      statusCode: 200,
      data: counts,
    };
  }
}
