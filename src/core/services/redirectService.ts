import type { IClock } from '../abstractions/IClock';
import type { IContentRepository } from '../abstractions/contentRepository';
import type { ILogger } from '../abstractions/ILogger';
import type { IContentRedirectRepository } from '../abstractions/redirectRepository';
import type { AppUser } from '../domain/auth';
import { isContentSoftDeleted, type ContentFormat, type ContentItem } from '../domain/content';
import type { PermissionKey } from '../domain/permissions';
import type { ContentRedirect } from '../domain/redirects';
import { PermissionPolicyService } from './permissionPolicyService';

export const MAX_REDIRECT_HOPS = 5;
export const REDIRECT_PERMISSION_KEY: PermissionKey = 'content.manage';
export const REDIRECT_ADMIN_ROUTE = '#/admin/content';

export type RedirectServiceErrorCode =
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'INVALID_INPUT'
  | 'SELF_REDIRECT_FORBIDDEN'
  | 'TARGET_NOT_FOUND'
  | 'TARGET_IN_TRASH'
  | 'REDIRECT_CYCLE_DETECTED';

export interface RedirectServiceResult<T = void> {
  ok: boolean;
  statusCode: 200 | 400 | 403 | 404 | 409;
  data?: T;
  errorCode?: RedirectServiceErrorCode;
  messageKey?: string;
}

export interface CreateRedirectRequest {
  sourceContentId: number | string;
  sourceSlug?: string | null;
  targetContentId: number | string;
  reason?: string | null;
}

export interface ResolvedRedirectTarget {
  redirect: ContentRedirect;
  targetItem: ContentItem;
  targetContentId: string;
  targetSlug: string;
  targetFormat: ContentFormat;
  hops: number;
}

export interface ContentRedirectRow extends ContentRedirect {
  sourceTitle?: string;
  targetTitle?: string;
  targetSlug?: string;
  targetFormat?: ContentFormat;
  targetIsActive: boolean;
}

function generateRedirectId(sourceContentId: string, nowIso: string): string {
  const stamp = Date.parse(nowIso) || Date.now();
  const rand = Math.random().toString(36).slice(2, 8);
  return `redir_${sourceContentId}_${stamp}_${rand}`;
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/**
 * Pure helper to build the destination public hash route for a redirected content item,
 * preserving existing query parameters (e.g. `?t=125`) and appending a non-intrusive
 * `redirected=1` flag so the destination detail page can show the polite redirect banner.
 */
export function buildRedirectTargetHash(
  targetItem: Pick<ContentItem, 'slug' | 'format'>,
  currentHashOrQuery: string,
  routePrefixOverride?: '/content' | '/films' | '/books',
  fallbackWindowSearch?: string,
): string {
  const basePath =
    routePrefixOverride ??
    (targetItem.format === 'Film'
      ? '/films'
      : targetItem.format === 'Book'
        ? '/books'
        : '/content');

  const queryIndex = currentHashOrQuery.indexOf('?');
  const rawQuery = queryIndex >= 0 ? currentHashOrQuery.slice(queryIndex + 1) : '';
  const params = new URLSearchParams(rawQuery);
  if (!params.has('t') && fallbackWindowSearch) {
    const fallbackParams = new URLSearchParams(fallbackWindowSearch.replace(/^\?/, ''));
    const tVal = fallbackParams.get('t');
    if (tVal !== null) {
      params.set('t', tVal);
    }
  }
  params.set('redirected', '1');
  const qs = params.toString();

  return `#${basePath}/${encodeURIComponent(targetItem.slug)}${qs ? `?${qs}` : ''}`;
}

export class RedirectService {
  private readonly redirectRepository: IContentRedirectRepository;
  private readonly contentRepository: IContentRepository;
  private readonly policyService: PermissionPolicyService;
  private readonly clock: IClock;
  private readonly logger: ILogger;

  constructor(deps: {
    redirectRepository: IContentRedirectRepository;
    contentRepository: IContentRepository;
    policyService: PermissionPolicyService;
    clock: IClock;
    logger: ILogger;
  }) {
    this.redirectRepository = deps.redirectRepository;
    this.contentRepository = deps.contentRepository;
    this.policyService = deps.policyService;
    this.clock = deps.clock;
    this.logger = deps.logger;
  }

  private async authorizeManage<T>(actor: AppUser | null): Promise<RedirectServiceResult<T> | null> {
    const auth = await this.policyService.authorizePermission(
      actor,
      REDIRECT_PERMISSION_KEY,
      REDIRECT_ADMIN_ROUTE,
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

  private async findContentByIdStr(idStr: string): Promise<ContentItem | null> {
    const numId = Number.parseInt(idStr.trim(), 10);
    if (!Number.isFinite(numId) || numId <= 0) {
      return null;
    }
    return this.contentRepository.getContentItemById(numId);
  }

  /**
   * Creates or updates a redirect `sourceContentId -> targetContentId` with:
   * 1. Self-redirect rejection
   * 2. Active non-trashed target verification
   * 3. Cycle detection (up to MAX_REDIRECT_HOPS = 5)
   * 4. Automatic chain flattening (both downstream `B -> C` and upstream `A -> B` become `A -> C`)
   */
  public async createRedirectAsync(
    actor: AppUser | null,
    input: CreateRedirectRequest,
  ): Promise<RedirectServiceResult<{ redirect: ContentRedirect; flattenedCount: number }>> {
    const denied = await this.authorizeManage<{ redirect: ContentRedirect; flattenedCount: number }>(
      actor,
    );
    if (denied) return denied;

    const sourceId = String(input.sourceContentId ?? '').trim();
    const initialTargetId = String(input.targetContentId ?? '').trim();
    if (!sourceId || !initialTargetId) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_INPUT',
        messageKey: 'admin.redirects45.error.invalidInput',
      };
    }

    if (sourceId === initialTargetId) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'SELF_REDIRECT_FORBIDDEN',
        messageKey: 'admin.redirects45.error.selfRedirect',
      };
    }

    const allRedirects = await this.redirectRepository.getAllRedirectsAsync();
    const bySource = new Map<string, ContentRedirect>();
    for (const r of allRedirects) {
      bySource.set(r.sourceContentId, r);
    }

    // Cycle detection & downstream flattening walk (MAX_REDIRECT_HOPS = 5)
    let resolvedTargetId = initialTargetId;
    const visited = new Set<string>([sourceId]);
    let hops = 0;

    while (hops < MAX_REDIRECT_HOPS) {
      if (visited.has(resolvedTargetId)) {
        return {
          ok: false,
          statusCode: 409,
          errorCode: 'REDIRECT_CYCLE_DETECTED',
          messageKey: 'admin.redirects45.error.cycleDetected',
        };
      }
      visited.add(resolvedTargetId);
      const next = bySource.get(resolvedTargetId);
      if (!next) {
        break;
      }
      resolvedTargetId = next.targetContentId;
      hops += 1;
    }

    if (visited.has(resolvedTargetId) && bySource.has(resolvedTargetId)) {
      return {
        ok: false,
        statusCode: 409,
        errorCode: 'REDIRECT_CYCLE_DETECTED',
        messageKey: 'admin.redirects45.error.cycleDetected',
      };
    }
    if (resolvedTargetId === sourceId) {
      return {
        ok: false,
        statusCode: 409,
        errorCode: 'REDIRECT_CYCLE_DETECTED',
        messageKey: 'admin.redirects45.error.cycleDetected',
      };
    }

    // Validate final destination exists and is NOT in trash
    const targetItem = await this.findContentByIdStr(resolvedTargetId);
    if (!targetItem) {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'TARGET_NOT_FOUND',
        messageKey: 'admin.redirects45.error.targetNotFound',
      };
    }
    if (isContentSoftDeleted(targetItem)) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'TARGET_IN_TRASH',
        messageKey: 'admin.redirects45.error.targetInTrash',
      };
    }

    // Resolve sourceSlug automatically from existing content if not explicitly supplied
    let sourceSlug = input.sourceSlug?.trim().toLowerCase() || undefined;
    if (!sourceSlug) {
      const sourceItem = await this.findContentByIdStr(sourceId);
      if (sourceItem?.slug) {
        sourceSlug = sourceItem.slug.trim().toLowerCase();
      }
    }

    const nowIso = this.clock.nowUtcIso();
    const existingForSource = bySource.get(sourceId);
    const createdBy = actor?.displayName?.trim() || actor?.email || String(actor?.id ?? 'system');
    const saved = await this.redirectRepository.saveRedirectAsync({
      id: existingForSource?.id ?? generateRedirectId(sourceId, nowIso),
      sourceContentId: sourceId,
      sourceSlug: sourceSlug ?? existingForSource?.sourceSlug,
      targetContentId: resolvedTargetId,
      reason: input.reason?.trim() || existingForSource?.reason || undefined,
      createdAt: existingForSource?.createdAt ?? nowIso,
      createdBy: existingForSource?.createdBy ?? createdBy,
      hitCount: existingForSource?.hitCount ?? 0,
      lastHitAt: existingForSource?.lastHitAt,
    });

    // Upstream flattening: any redirect X -> sourceId now points directly to resolvedTargetId
    let flattenedCount = 0;
    for (const candidate of allRedirects) {
      if (
        candidate.sourceContentId !== sourceId &&
        candidate.targetContentId === sourceId
      ) {
        if (candidate.sourceContentId === resolvedTargetId) {
          // Avoid creating a degenerate self-loop if somehow present
          await this.redirectRepository.deleteRedirectAsync(candidate.id);
        } else {
          await this.redirectRepository.saveRedirectAsync({
            ...candidate,
            targetContentId: resolvedTargetId,
          });
          flattenedCount += 1;
        }
      }
    }

    this.logger.info('ADMIN_CONTENT_REDIRECT_SAVED', {
      actorId: actor?.id,
      redirectId: saved.id,
      sourceContentId: saved.sourceContentId,
      sourceSlug: saved.sourceSlug ?? null,
      targetContentId: saved.targetContentId,
      flattenedCount,
    });

    return {
      ok: true,
      statusCode: 200,
      data: { redirect: saved, flattenedCount },
    };
  }

  /**
   * Public runtime resolver: given a contentId or slug that is missing or soft-deleted,
   * resolves the final active target content item, increments hitCount & lastHitAt,
   * and returns the destination details.
   */
  public async resolveRedirectAsync(
    contentIdOrSlug: string | number,
    options?: { recordHit?: boolean },
  ): Promise<ResolvedRedirectTarget | null> {
    const raw = String(contentIdOrSlug ?? '').trim();
    if (!raw) return null;

    let firstRedirect = await this.redirectRepository.getRedirectBySourceContentIdAsync(raw);
    if (!firstRedirect) {
      firstRedirect = await this.redirectRepository.getRedirectBySourceSlugAsync(raw.toLowerCase());
    }
    if (!firstRedirect) {
      // Also check if `raw` is a slug of a soft-deleted item whose redirect was keyed by contentId
      const bySlug = await this.contentRepository.getContentItemBySlug(raw);
      if (bySlug && isContentSoftDeleted(bySlug)) {
        firstRedirect = await this.redirectRepository.getRedirectBySourceContentIdAsync(
          String(bySlug.id),
        );
      }
    }
    if (!firstRedirect) {
      return null;
    }

    // Defensive hop walk with cycle guard up to MAX_REDIRECT_HOPS
    let current = firstRedirect;
    const visited = new Set<string>([current.sourceContentId]);
    let hops = 1;

    while (hops < MAX_REDIRECT_HOPS) {
      if (visited.has(current.targetContentId)) {
        return null;
      }
      visited.add(current.targetContentId);
      const next = await this.redirectRepository.getRedirectBySourceContentIdAsync(
        current.targetContentId,
      );
      if (!next) {
        break;
      }
      current = next;
      hops += 1;
    }

    const targetItem = await this.findContentByIdStr(current.targetContentId);
    if (!targetItem || isContentSoftDeleted(targetItem)) {
      return null;
    }

    const shouldRecordHit = options?.recordHit !== false;
    let updatedRedirect = firstRedirect;
    if (shouldRecordHit) {
      updatedRedirect = await this.redirectRepository.saveRedirectAsync({
        ...firstRedirect,
        hitCount: (firstRedirect.hitCount ?? 0) + 1,
        lastHitAt: this.clock.nowUtcIso(),
      });
    }

    return {
      redirect: updatedRedirect,
      targetItem,
      targetContentId: String(targetItem.id),
      targetSlug: targetItem.slug,
      targetFormat: targetItem.format,
      hops,
    };
  }

  public async getIncomingRedirectsAsync(targetContentId: number | string): Promise<ContentRedirect[]> {
    return this.redirectRepository.getRedirectsByTargetContentIdAsync(String(targetContentId).trim());
  }

  public async deleteOutgoingRedirectsForContentAsync(
    sourceContentId: number | string,
  ): Promise<number> {
    return this.redirectRepository.deleteRedirectsBySourceContentIdAsync(
      String(sourceContentId).trim(),
    );
  }

  public async listRedirectsAsync(
    actor: AppUser | null,
  ): Promise<RedirectServiceResult<ContentRedirectRow[]>> {
    const denied = await this.authorizeManage<ContentRedirectRow[]>(actor);
    if (denied) return denied;

    const [redirects, allItems] = await Promise.all([
      this.redirectRepository.getAllRedirectsAsync(),
      this.contentRepository.getAllContentItems(),
    ]);
    const itemById = new Map<string, ContentItem>();
    for (const item of allItems) {
      itemById.set(String(item.id), item);
    }

    const rows: ContentRedirectRow[] = redirects.map((r) => {
      const src = itemById.get(r.sourceContentId);
      const dst = itemById.get(r.targetContentId);
      return {
        ...r,
        sourceTitle: src?.title,
        targetTitle: dst?.title,
        targetSlug: dst?.slug,
        targetFormat: dst?.format,
        targetIsActive: Boolean(dst && !isContentSoftDeleted(dst)),
      };
    });

    return {
      ok: true,
      statusCode: 200,
      data: rows,
    };
  }

  public async deleteRedirectAsync(
    actor: AppUser | null,
    redirectId: string,
  ): Promise<RedirectServiceResult<void>> {
    const denied = await this.authorizeManage<void>(actor);
    if (denied) return denied;

    const existing = await this.redirectRepository.getRedirectByIdAsync(redirectId);
    if (!existing) {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'NOT_FOUND',
        messageKey: 'admin.redirects45.error.notFound',
      };
    }

    await this.redirectRepository.deleteRedirectAsync(redirectId);
    this.logger.info('ADMIN_CONTENT_REDIRECT_DELETED', {
      actorId: actor?.id,
      redirectId,
      sourceContentId: existing.sourceContentId,
      targetContentId: existing.targetContentId,
    });

    return { ok: true, statusCode: 200 };
  }

  public exportRedirectsAsJson(rows: readonly ContentRedirectRow[]): string {
    const payload = {
      schemaVersion: 1,
      httpStatus: 301,
      exportedAtUtc: this.clock.nowUtcIso(),
      totalRules: rows.length,
      rules: rows.map((row) => ({
        id: row.id,
        sourceContentId: row.sourceContentId,
        sourceSlug: row.sourceSlug ?? null,
        sourcePath: row.sourceSlug ? `/content/${row.sourceSlug}` : `/content/${row.sourceContentId}`,
        targetContentId: row.targetContentId,
        targetSlug: row.targetSlug ?? null,
        targetPath: row.targetSlug
          ? `${row.targetFormat === 'Film' ? '/films' : row.targetFormat === 'Book' ? '/books' : '/content'}/${row.targetSlug}`
          : `/content/${row.targetContentId}`,
        httpStatus: 301,
        reason: row.reason ?? null,
        hitCount: row.hitCount,
        lastHitAt: row.lastHitAt ?? null,
        createdAt: row.createdAt,
        createdBy: row.createdBy,
      })),
    };
    return JSON.stringify(payload, null, 2);
  }

  public exportRedirectsAsCsv(rows: readonly ContentRedirectRow[]): string {
    const headers = [
      'id',
      'source_content_id',
      'source_slug',
      'target_content_id',
      'target_slug',
      'http_status',
      'reason',
      'hit_count',
      'last_hit_at',
      'created_at',
      'created_by',
    ];
    const lines = [headers.join(',')];
    for (const row of rows) {
      lines.push(
        [
          row.id,
          row.sourceContentId,
          row.sourceSlug ?? '',
          row.targetContentId,
          row.targetSlug ?? '',
          '301',
          row.reason ?? '',
          String(row.hitCount ?? 0),
          row.lastHitAt ?? '',
          row.createdAt,
          row.createdBy,
        ]
          .map(escapeCsvCell)
          .join(','),
      );
    }
    return `\uFEFF${lines.join('\r\n')}`;
  }
}
