import type { IClock } from '../abstractions/IClock';
import type { IContentRepository } from '../abstractions/contentRepository';
import type { IFileStorage } from '../abstractions/fileStorage';
import type { ILogger } from '../abstractions/ILogger';
import type { IContentSubtitleRepository } from '../abstractions/subtitleRepository';
import type { AppUser } from '../domain/auth';
import { isContentSoftDeleted, type ContentItem } from '../domain/content';
import type { PermissionKey } from '../domain/permissions';
import type { ContentRedirect } from '../domain/redirects';
import { notifyCatalogDataMutated } from './catalogCacheInvalidation';
import { PermissionPolicyService } from './permissionPolicyService';
import type { RedirectService } from './redirectService';

export const TRASH_RETENTION_DAYS = 30;
export const TRASH_RETENTION_MS = TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;
export const TRASH_PERMISSION_KEY: PermissionKey = 'content.manage';
export const TRASH_ADMIN_ROUTE = '#/admin/content';

export type TrashServiceErrorCode =
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'ENTITY_NOT_FOUND'
  | 'ALREADY_IN_TRASH'
  | 'NOT_IN_TRASH'
  | 'REDIRECT_ERROR'
  | 'DELETE_UNSUPPORTED';

export interface TrashServiceResult<T = void> {
  ok: boolean;
  statusCode: 200 | 400 | 403 | 404 | 409;
  data?: T;
  errorCode?: TrashServiceErrorCode;
  messageKey?: string;
}

export interface SoftDeleteContentOptions {
  reason?: string | null;
  redirectToContentId?: number | string | null;
}

export interface SoftDeleteContentOutcome {
  item: ContentItem;
  redirect?: ContentRedirect | null;
  flattenedRedirectsCount: number;
  incomingRedirectsWarningCount: number;
}

export interface RestoreContentOutcome {
  item: ContentItem;
  removedOutgoingRedirectsCount: number;
}

export interface PermanentDeleteOutcome {
  deletedContentId: number;
  freedStorageKeys: string[];
  affectedIncomingRedirectsCount: number;
}

export interface TrashContentEntry {
  item: ContentItem;
  remainingDays: number;
  isExpired: boolean;
  outgoingRedirect: ContentRedirect | null;
  redirectTargetTitle?: string;
  incomingRedirectsCount: number;
}

export interface PurgeExpiredTrashReport {
  purgedIds: number[];
  purgedCount: number;
  checkedAt: string;
}

export function computePurgeAtIso(deletedAtIso: string): string {
  const baseMs = Date.parse(deletedAtIso);
  const safeMs = Number.isFinite(baseMs) ? baseMs : Date.now();
  return new Date(safeMs + TRASH_RETENTION_MS).toISOString();
}

export function getRemainingTrashDays(
  item: Pick<ContentItem, 'deletedAt' | 'purgeAt'>,
  now: Date | string = new Date(),
): number {
  if (!isContentSoftDeleted(item)) {
    return TRASH_RETENTION_DAYS;
  }
  const nowMs = typeof now === 'string' ? Date.parse(now) : now.getTime();
  const purgeMs = item.purgeAt
    ? Date.parse(item.purgeAt)
    : Date.parse(computePurgeAtIso(item.deletedAt!));
  if (!Number.isFinite(purgeMs) || !Number.isFinite(nowMs)) {
    return 0;
  }
  const diffMs = purgeMs - nowMs;
  if (diffMs <= 0) {
    return 0;
  }
  return Math.ceil(diffMs / (24 * 60 * 60 * 1000));
}

export class TrashService {
  private readonly contentRepository: IContentRepository;
  private readonly redirectService: RedirectService;
  private readonly policyService: PermissionPolicyService;
  private readonly clock: IClock;
  private readonly logger: ILogger;
  private readonly subtitleRepository?: IContentSubtitleRepository;
  private readonly fileStorage?: IFileStorage;

  constructor(deps: {
    contentRepository: IContentRepository;
    redirectService: RedirectService;
    policyService: PermissionPolicyService;
    clock: IClock;
    logger: ILogger;
    subtitleRepository?: IContentSubtitleRepository;
    fileStorage?: IFileStorage;
  }) {
    this.contentRepository = deps.contentRepository;
    this.redirectService = deps.redirectService;
    this.policyService = deps.policyService;
    this.clock = deps.clock;
    this.logger = deps.logger;
    this.subtitleRepository = deps.subtitleRepository;
    this.fileStorage = deps.fileStorage;
  }

  private async authorizeManage<T>(actor: AppUser | null): Promise<TrashServiceResult<T> | null> {
    const auth = await this.policyService.authorizeAnyPermission(
      actor,
      [TRASH_PERMISSION_KEY, 'moderation.manage'],
      TRASH_ADMIN_ROUTE,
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

  /**
   * Moves a content item to the 30-day trash WITHOUT altering its 3-state `ContentStatus`.
   * Optionally creates a safe flattened redirect to a canonical replacement item.
   */
  public async softDeleteContent(
    contentId: number,
    actor: AppUser | null,
    options?: SoftDeleteContentOptions,
  ): Promise<TrashServiceResult<SoftDeleteContentOutcome>> {
    const denied = await this.authorizeManage<SoftDeleteContentOutcome>(actor);
    if (denied) return denied;

    const existing = await this.contentRepository.getContentItemById(contentId);
    if (!existing) {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'ENTITY_NOT_FOUND',
        messageKey: 'admin.content.error.notFound',
      };
    }

    if (isContentSoftDeleted(existing)) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'ALREADY_IN_TRASH',
        messageKey: 'admin.trash45.error.alreadyInTrash',
      };
    }

    const incomingBefore = await this.redirectService.getIncomingRedirectsAsync(contentId);
    let createdRedirect: ContentRedirect | null = null;
    let flattenedRedirectsCount = 0;

    if (
      options?.redirectToContentId !== null &&
      options?.redirectToContentId !== undefined &&
      String(options.redirectToContentId).trim().length > 0
    ) {
      const redirRes = await this.redirectService.createRedirectAsync(actor, {
        sourceContentId: existing.id,
        sourceSlug: existing.slug,
        targetContentId: options.redirectToContentId,
        reason: options.reason?.trim() || undefined,
      });
      if (!redirRes.ok || !redirRes.data) {
        return {
          ok: false,
          statusCode: redirRes.statusCode,
          errorCode: 'REDIRECT_ERROR',
          messageKey: redirRes.messageKey ?? 'admin.redirects45.error.invalidInput',
        };
      }
      createdRedirect = redirRes.data.redirect;
      flattenedRedirectsCount = redirRes.data.flattenedCount;
    }

    const nowIso = this.clock.nowUtcIso();
    const purgeAt = computePurgeAtIso(nowIso);
    const deletedBy =
      actor?.displayName?.trim() || actor?.email || String(actor?.id ?? 'system');

    const updated: ContentItem = {
      ...existing,
      // Keep 3-state ContentStatus untouched!
      deletedAt: nowIso,
      deletedBy,
      deleteReason: options?.reason?.trim() || undefined,
      purgeAt,
      updatedAt: nowIso,
    };

    await this.contentRepository.updateContentItem(updated);
    notifyCatalogDataMutated(this.contentRepository);

    this.logger.info('ADMIN_CONTENT_SOFT_DELETED', {
      actorId: actor?.id,
      deletedBy,
      contentId: updated.id,
      slug: updated.slug,
      preservedStatus: updated.status,
      deletedAt: nowIso,
      purgeAt,
      reason: updated.deleteReason ?? null,
      redirectTargetId: createdRedirect?.targetContentId ?? null,
      flattenedRedirectsCount,
    });

    return {
      ok: true,
      statusCode: 200,
      data: {
        item: updated,
        redirect: createdRedirect,
        flattenedRedirectsCount,
        incomingRedirectsWarningCount: createdRedirect ? 0 : incomingBefore.length,
      },
    };
  }

  /**
   * Restores a soft-deleted content item back to active visibility (preserving its original
   * 3-state status) and automatically removes any outgoing redirect where
   * `sourceContentId === String(contentId)` so it will never redirect away again.
   */
  public async restoreContent(
    contentId: number,
    actor: AppUser | null,
  ): Promise<TrashServiceResult<RestoreContentOutcome>> {
    const denied = await this.authorizeManage<RestoreContentOutcome>(actor);
    if (denied) return denied;

    const existing = await this.contentRepository.getContentItemById(contentId);
    if (!existing) {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'ENTITY_NOT_FOUND',
        messageKey: 'admin.content.error.notFound',
      };
    }

    if (!isContentSoftDeleted(existing)) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'NOT_IN_TRASH',
        messageKey: 'admin.trash45.error.notInTrash',
      };
    }

    const nowIso = this.clock.nowUtcIso();
    const restored: ContentItem = {
      ...existing,
      deletedAt: null,
      deletedBy: undefined,
      deleteReason: undefined,
      purgeAt: null,
      updatedAt: nowIso,
    };

    await this.contentRepository.updateContentItem(restored);
    const removedOutgoingRedirectsCount =
      await this.redirectService.deleteOutgoingRedirectsForContentAsync(existing.id);

    notifyCatalogDataMutated(this.contentRepository);

    this.logger.info('ADMIN_CONTENT_RESTORED_FROM_TRASH', {
      actorId: actor?.id,
      contentId: restored.id,
      slug: restored.slug,
      status: restored.status,
      removedOutgoingRedirectsCount,
    });

    return {
      ok: true,
      statusCode: 200,
      data: {
        item: restored,
        removedOutgoingRedirectsCount,
      },
    };
  }

  private async purgePhysicalContentInternalAsync(
    item: ContentItem,
  ): Promise<{ freedStorageKeys: string[]; affectedIncomingRedirectsCount: number }> {
    const incoming = await this.redirectService.getIncomingRedirectsAsync(item.id);
    const [allItems, allFiles, itemFiles] = await Promise.all([
      this.contentRepository.getAllContentItems(),
      this.contentRepository.getAllFiles(),
      this.contentRepository.getFilesByContentId(item.id),
    ]);

    // Collect storage keys owned ONLY by this item (never delete shared keys)
    const keysUsedElsewhere = new Set<string>();
    for (const other of allItems) {
      if (other.id !== item.id && other.thumbnailKey) {
        keysUsedElsewhere.add(other.thumbnailKey);
      }
    }
    for (const f of allFiles) {
      if (f.contentId !== item.id && f.storageKey) {
        keysUsedElsewhere.add(f.storageKey);
      }
    }

    const candidateKeys = new Set<string>();
    if (item.thumbnailKey) {
      candidateKeys.add(item.thumbnailKey);
    }
    for (const f of itemFiles) {
      if (f.storageKey) {
        candidateKeys.add(f.storageKey);
      }
    }

    const freedStorageKeys: string[] = [];
    if (this.fileStorage) {
      for (const key of candidateKeys) {
        if (!keysUsedElsewhere.has(key)) {
          try {
            await this.fileStorage.deleteAsync(key);
            freedStorageKeys.push(key);
          } catch {
            // Best-effort storage cleanup
          }
        }
      }
    }

    if (this.subtitleRepository) {
      await this.subtitleRepository.deleteSubtitlesByContentIdAsync(item.id);
    }

    if (typeof this.contentRepository.deleteContentItem === 'function') {
      await this.contentRepository.deleteContentItem(item.id);
    } else {
      throw new Error('DELETE_UNSUPPORTED');
    }

    return {
      freedStorageKeys,
      affectedIncomingRedirectsCount: incoming.length,
    };
  }

  /**
   * Permanently deletes a content item and frees unreferenced media/subtitles.
   * Outgoing redirects from this contentId are preserved intentionally so historical links
   * to a purged duplicate keep redirecting to the canonical replacement!
   */
  public async permanentlyDeleteContent(
    contentId: number,
    actor: AppUser | null,
  ): Promise<TrashServiceResult<PermanentDeleteOutcome>> {
    const denied = await this.authorizeManage<PermanentDeleteOutcome>(actor);
    if (denied) return denied;

    const existing = await this.contentRepository.getContentItemById(contentId);
    if (!existing) {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'ENTITY_NOT_FOUND',
        messageKey: 'admin.content.error.notFound',
      };
    }

    if (typeof this.contentRepository.deleteContentItem !== 'function') {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'DELETE_UNSUPPORTED',
        messageKey: 'admin.trash45.error.deleteUnsupported',
      };
    }

    const outcome = await this.purgePhysicalContentInternalAsync(existing);
    notifyCatalogDataMutated(this.contentRepository);

    this.logger.info('ADMIN_CONTENT_PERMANENTLY_DELETED', {
      actorId: actor?.id,
      contentId: existing.id,
      slug: existing.slug,
      freedStorageKeysCount: outcome.freedStorageKeys.length,
      affectedIncomingRedirectsCount: outcome.affectedIncomingRedirectsCount,
    });

    return {
      ok: true,
      statusCode: 200,
      data: {
        deletedContentId: existing.id,
        freedStorageKeys: outcome.freedStorageKeys,
        affectedIncomingRedirectsCount: outcome.affectedIncomingRedirectsCount,
      },
    };
  }

  /**
   * Automatically purges soft-deleted items whose `purgeAt <= now`.
   * Safe to run automatically when opening the admin panel or in automated tests.
   */
  public async purgeExpiredTrash(
    now?: Date | string,
  ): Promise<PurgeExpiredTrashReport> {
    const checkedIso =
      now instanceof Date
        ? now.toISOString()
        : typeof now === 'string' && now.trim()
          ? now
          : this.clock.nowUtcIso();
    const nowMs = Date.parse(checkedIso);

    if (typeof this.contentRepository.deleteContentItem !== 'function') {
      return { purgedIds: [], purgedCount: 0, checkedAt: checkedIso };
    }

    const allItems = await this.contentRepository.getAllContentItems();
    const expired = allItems.filter((item) => {
      if (!isContentSoftDeleted(item)) return false;
      const purgeIso = item.purgeAt || computePurgeAtIso(item.deletedAt!);
      const purgeMs = Date.parse(purgeIso);
      return Number.isFinite(purgeMs) && purgeMs <= nowMs;
    });

    const purgedIds: number[] = [];
    for (const item of expired) {
      await this.purgePhysicalContentInternalAsync(item);
      purgedIds.push(item.id);
    }

    if (purgedIds.length > 0) {
      notifyCatalogDataMutated(this.contentRepository);
      this.logger.info('TRASH_EXPIRED_ITEMS_PURGED', {
        purgedCount: purgedIds.length,
        purgedIds,
        checkedAt: checkedIso,
      });
    }

    return {
      purgedIds,
      purgedCount: purgedIds.length,
      checkedAt: checkedIso,
    };
  }

  public async listTrashContentsAsync(
    actor: AppUser | null,
  ): Promise<TrashServiceResult<TrashContentEntry[]>> {
    const denied = await this.authorizeManage<TrashContentEntry[]>(actor);
    if (denied) return denied;

    const allItems = await this.contentRepository.getAllContentItems();
    const redirectsRes = await this.redirectService.listRedirectsAsync(actor);
    const redirects = redirectsRes.ok && redirectsRes.data ? redirectsRes.data : [];

    const outgoingBySourceId = new Map<string, (typeof redirects)[number]>();
    const incomingCountByTargetId = new Map<string, number>();
    for (const r of redirects) {
      outgoingBySourceId.set(r.sourceContentId, r);
      incomingCountByTargetId.set(
        r.targetContentId,
        (incomingCountByTargetId.get(r.targetContentId) ?? 0) + 1,
      );
    }

    const nowIso = this.clock.nowUtcIso();
    const trashed = allItems
      .filter((item) => isContentSoftDeleted(item))
      .sort((a, b) => Date.parse(b.deletedAt ?? '') - Date.parse(a.deletedAt ?? ''))
      .map((item): TrashContentEntry => {
        const remainingDays = getRemainingTrashDays(item, nowIso);
        const out = outgoingBySourceId.get(String(item.id)) ?? null;
        return {
          item,
          remainingDays,
          isExpired: remainingDays <= 0,
          outgoingRedirect: out,
          redirectTargetTitle: out?.targetTitle,
          incomingRedirectsCount: incomingCountByTargetId.get(String(item.id)) ?? 0,
        };
      });

    return {
      ok: true,
      statusCode: 200,
      data: trashed,
    };
  }
}
