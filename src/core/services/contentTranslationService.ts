import type { IClock } from '../abstractions/IClock';
import type { ILogger } from '../abstractions/ILogger';
import type { IContentRepository } from '../abstractions/contentRepository';
import type { IContentTranslationRepository } from '../abstractions/contentTranslationRepository';
import type { ISearchNormalizer } from '../abstractions/searchNormalizer';
import type { AppUser } from '../domain/auth';
import {
  CONTENT_LANGUAGE_CODES,
  CONTENT_LANGUAGE_LABELS,
  ContentStatus,
  type ContentFormat,
  type ContentItem,
  type ContentLanguageCode,
  type ContentTranslationLink,
} from '../domain/content';
import type { PermissionKey } from '../domain/permissions';
import type { AgeGroup } from '../domain/taxonomy';
import { isContentAllowedForAgeGroup } from './ageRuleService';
import { PermissionPolicyService } from './permissionPolicyService';
import { matchesNormalizedQuery } from './searchNormalizer';
import { normalizeContentLanguageCode } from './subtitleService';

export const TRANSLATION_ADMIN_ROUTE = '#/admin/content';
export const TRANSLATION_PERMISSION_KEY: PermissionKey = 'content.manage';

export type ContentTranslationErrorCode =
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'ENTITY_NOT_FOUND'
  | 'SELF_LINK_NOT_ALLOWED'
  | 'DUPLICATE_LANGUAGE_CONFLICT';

export interface ContentTranslationServiceResult<T = void> {
  ok: boolean;
  statusCode: 200 | 400 | 403 | 404;
  data?: T;
  errorCode?: ContentTranslationErrorCode;
  messageKey?: string;
}

export interface PublicContentTranslationItem {
  contentId: number;
  title: string;
  slug: string;
  format: ContentFormat;
  languageCode: ContentLanguageCode;
  languageLabel: string;
}

export interface AdminContentTranslationItem extends PublicContentTranslationItem {
  status: ContentStatus;
  groupKey: string;
}

export interface LinkableContentOption {
  contentId: number;
  title: string;
  slug: string;
  format: ContentFormat;
  status: ContentStatus;
  languageCode: ContentLanguageCode;
  languageLabel: string;
  isSameFormat: boolean;
}

export interface ContentTranslationServiceDeps {
  translationRepository: IContentTranslationRepository;
  contentRepository: IContentRepository;
  policyService: PermissionPolicyService;
  searchNormalizer: ISearchNormalizer;
  clock: IClock;
  logger: ILogger;
}

function getLanguageSortIndex(code: ContentLanguageCode): number {
  const idx = CONTENT_LANGUAGE_CODES.indexOf(code);
  return idx === -1 ? CONTENT_LANGUAGE_CODES.length : idx;
}

function generateTranslationGroupKey(nowIso: string, primaryId: number, targetId: number): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `tg_${crypto.randomUUID()}`;
  }
  const compact = nowIso.replace(/[^0-9]/g, '').slice(0, 14);
  const rand = Math.random().toString(36).slice(2, 10);
  return `tg_${compact}_${primaryId}_${targetId}_${rand}`;
}

export function resolveTranslationContentHash(
  item: Pick<PublicContentTranslationItem, 'format' | 'slug'>,
  flags: { isFilmsEnabled?: boolean; isBooksEnabled?: boolean },
): string {
  const encodedSlug = encodeURIComponent(item.slug);
  if (item.format === 'Film' && flags.isFilmsEnabled !== false) {
    return `#/films/${encodedSlug}`;
  }
  if (item.format === 'Book' && flags.isBooksEnabled !== false) {
    return `#/books/${encodedSlug}`;
  }
  return `#/content/${encodedSlug}`;
}

export class ContentTranslationService {
  private readonly translationRepository: IContentTranslationRepository;
  private readonly contentRepository: IContentRepository;
  private readonly policyService: PermissionPolicyService;
  private readonly searchNormalizer: ISearchNormalizer;
  private readonly clock: IClock;
  private readonly logger: ILogger;

  constructor(deps: ContentTranslationServiceDeps) {
    this.translationRepository = deps.translationRepository;
    this.contentRepository = deps.contentRepository;
    this.policyService = deps.policyService;
    this.searchNormalizer = deps.searchNormalizer;
    this.clock = deps.clock;
    this.logger = deps.logger;
  }

  private async authorizeAdmin<T>(
    actor: AppUser | null,
  ): Promise<ContentTranslationServiceResult<T> | null> {
    const auth = await this.policyService.authorizePermission(
      actor,
      TRANSLATION_PERMISSION_KEY,
      TRANSLATION_ADMIN_ROUTE,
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

  private async buildAdminSiblingsForContent(
    contentId: number,
  ): Promise<AdminContentTranslationItem[]> {
    const currentLink = await this.translationRepository.getLinkByContentId(contentId);
    if (!currentLink) {
      return [];
    }

    const groupLinks = await this.translationRepository.getLinksByGroupKey(
      currentLink.groupKey,
    );

    const siblings: AdminContentTranslationItem[] = [];
    for (const link of groupLinks) {
      if (link.contentId === contentId) {
        continue;
      }
      const item = await this.contentRepository.getContentItemById(link.contentId);
      if (!item) {
        continue;
      }
      const lang = normalizeContentLanguageCode(item.languageCode ?? link.languageCode);
      siblings.push({
        contentId: item.id,
        title: item.title,
        slug: item.slug,
        format: item.format,
        status: item.status,
        languageCode: lang,
        languageLabel: CONTENT_LANGUAGE_LABELS[lang],
        groupKey: link.groupKey,
      });
    }

    siblings.sort(
      (a, b) =>
        getLanguageSortIndex(a.languageCode) - getLanguageSortIndex(b.languageCode) ||
        a.contentId - b.contentId,
    );
    return siblings;
  }

  public async getAdminTranslationsForContentAsync(
    actor: AppUser | null,
    contentId: number,
  ): Promise<ContentTranslationServiceResult<AdminContentTranslationItem[]>> {
    const denied = await this.authorizeAdmin<AdminContentTranslationItem[]>(actor);
    if (denied) {
      return denied;
    }

    const siblings = await this.buildAdminSiblingsForContent(contentId);
    return {
      ok: true,
      statusCode: 200,
      data: siblings,
    };
  }

  public async searchLinkableContentAsync(
    actor: AppUser | null,
    currentContentId: number,
    query: string,
    preferredFormat?: ContentFormat,
    limit = 15,
  ): Promise<ContentTranslationServiceResult<LinkableContentOption[]>> {
    const denied = await this.authorizeAdmin<LinkableContentOption[]>(actor);
    if (denied) {
      return denied;
    }

    const [allItems, currentLink] = await Promise.all([
      this.contentRepository.getAllContentItems(),
      this.translationRepository.getLinkByContentId(currentContentId),
    ]);

    const excludedIds = new Set<number>([currentContentId]);
    if (currentLink) {
      const existingGroup = await this.translationRepository.getLinksByGroupKey(
        currentLink.groupKey,
      );
      for (const l of existingGroup) {
        excludedIds.add(l.contentId);
      }
    }

    const normalizedQuery = this.searchNormalizer.normalize(query ?? '');

    const candidates: LinkableContentOption[] = [];
    for (const item of allItems) {
      if (excludedIds.has(item.id)) {
        continue;
      }
      if (normalizedQuery) {
        if (
          !matchesNormalizedQuery(
            this.searchNormalizer,
            [item.title, item.slug, item.summary],
            query ?? '',
          )
        ) {
          continue;
        }
      }
      const lang = normalizeContentLanguageCode(item.languageCode);
      candidates.push({
        contentId: item.id,
        title: item.title,
        slug: item.slug,
        format: item.format,
        status: item.status,
        languageCode: lang,
        languageLabel: CONTENT_LANGUAGE_LABELS[lang],
        isSameFormat: preferredFormat ? item.format === preferredFormat : false,
      });
    }

    // Prioritize items with matching content format first, then most recently updated
    candidates.sort((a, b) => {
      if (a.isSameFormat !== b.isSameFormat) {
        return a.isSameFormat ? -1 : 1;
      }
      return b.contentId - a.contentId;
    });

    return {
      ok: true,
      statusCode: 200,
      data: candidates.slice(0, Math.max(1, limit)),
    };
  }

  public async linkContentTranslationsAsync(
    actor: AppUser | null,
    primaryContentId: number,
    targetContentId: number,
  ): Promise<ContentTranslationServiceResult<AdminContentTranslationItem[]>> {
    const denied = await this.authorizeAdmin<AdminContentTranslationItem[]>(actor);
    if (denied || !actor) {
      return denied!;
    }

    if (
      !Number.isSafeInteger(primaryContentId) ||
      !Number.isSafeInteger(targetContentId) ||
      primaryContentId <= 0 ||
      targetContentId <= 0
    ) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'ENTITY_NOT_FOUND',
        messageKey: 'admin.translations.error.notFound',
      };
    }

    if (primaryContentId === targetContentId) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'SELF_LINK_NOT_ALLOWED',
        messageKey: 'admin.translations.error.selfLink',
      };
    }

    const [primaryItem, targetItem] = await Promise.all([
      this.contentRepository.getContentItemById(primaryContentId),
      this.contentRepository.getContentItemById(targetContentId),
    ]);

    if (!primaryItem || !targetItem) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'ENTITY_NOT_FOUND',
        messageKey: 'admin.translations.error.notFound',
      };
    }

    const [primaryLink, targetLink] = await Promise.all([
      this.translationRepository.getLinkByContentId(primaryContentId),
      this.translationRepository.getLinkByContentId(targetContentId),
    ]);

    const primaryGroupLinks = primaryLink
      ? await this.translationRepository.getLinksByGroupKey(primaryLink.groupKey)
      : [];
    const targetGroupLinks =
      targetLink && targetLink.groupKey !== primaryLink?.groupKey
        ? await this.translationRepository.getLinksByGroupKey(targetLink.groupKey)
        : [];

    // Gather all unique content items participating in the merged group
    const mergedMap = new Map<
      number,
      { item: ContentItem; existingLink: ContentTranslationLink | null }
    >();

    const allExistingLinks = [...primaryGroupLinks, ...targetGroupLinks];
    for (const link of allExistingLinks) {
      if (mergedMap.has(link.contentId)) {
        continue;
      }
      const item =
        link.contentId === primaryContentId
          ? primaryItem
          : link.contentId === targetContentId
            ? targetItem
            : await this.contentRepository.getContentItemById(link.contentId);
      if (item) {
        mergedMap.set(item.id, { item, existingLink: link });
      }
    }

    if (!mergedMap.has(primaryContentId)) {
      mergedMap.set(primaryContentId, {
        item: primaryItem,
        existingLink: primaryLink,
      });
    }
    if (!mergedMap.has(targetContentId)) {
      mergedMap.set(targetContentId, {
        item: targetItem,
        existingLink: targetLink,
      });
    }

    // Check for duplicate languageCode across distinct items in the merged group
    const seenLanguages = new Map<ContentLanguageCode, number>();
    for (const [cid, entry] of mergedMap.entries()) {
      const lang = normalizeContentLanguageCode(entry.item.languageCode);
      const conflictId = seenLanguages.get(lang);
      if (conflictId !== undefined && conflictId !== cid) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'DUPLICATE_LANGUAGE_CONFLICT',
          messageKey: 'admin.translations.error.duplicateLanguage',
        };
      }
      seenLanguages.set(lang, cid);
    }

    const nowIso = this.clock.nowUtcIso();
    const resolvedGroupKey =
      primaryLink?.groupKey ??
      targetLink?.groupKey ??
      generateTranslationGroupKey(nowIso, primaryContentId, targetContentId);

    // Persist unified groupKey and current languageCode for all members
    for (const [cid, entry] of mergedMap.entries()) {
      const lang = normalizeContentLanguageCode(entry.item.languageCode);
      if (entry.existingLink) {
        if (
          entry.existingLink.groupKey !== resolvedGroupKey ||
          entry.existingLink.languageCode !== lang
        ) {
          await this.translationRepository.updateLink({
            ...entry.existingLink,
            groupKey: resolvedGroupKey,
            languageCode: lang,
          });
        }
      } else {
        await this.translationRepository.createLink({
          groupKey: resolvedGroupKey,
          contentId: cid,
          languageCode: lang,
          createdAt: nowIso,
        });
      }
    }

    this.logger.info('Content translation group updated', {
      actorId: actor.id,
      groupKey: resolvedGroupKey,
      primaryContentId,
      targetContentId,
      groupSize: mergedMap.size,
    });

    const siblings = await this.buildAdminSiblingsForContent(primaryContentId);
    return {
      ok: true,
      statusCode: 200,
      data: siblings,
    };
  }

  public async unlinkContentTranslationAsync(
    actor: AppUser | null,
    contentId: number,
  ): Promise<ContentTranslationServiceResult<void>> {
    const denied = await this.authorizeAdmin<void>(actor);
    if (denied || !actor) {
      return denied!;
    }

    const existing = await this.translationRepository.getLinkByContentId(contentId);
    if (!existing) {
      return {
        ok: true,
        statusCode: 200,
      };
    }

    const groupKey = existing.groupKey;
    await this.translationRepository.deleteLinkById(existing.id);

    // Clean up single remaining orphan in that group automatically
    const remaining = await this.translationRepository.getLinksByGroupKey(groupKey);
    if (remaining.length === 1) {
      await this.translationRepository.deleteLinkById(remaining[0].id);
    }

    this.logger.info('Content item unlinked from translation group', {
      actorId: actor.id,
      contentId,
      groupKey,
      remainingCount: remaining.length <= 1 ? 0 : remaining.length,
    });

    return {
      ok: true,
      statusCode: 200,
    };
  }

  public async getPublicTranslationsForContentAsync(
    contentId: number,
    activeAgeGroup: AgeGroup | null,
  ): Promise<PublicContentTranslationItem[]> {
    const currentLink = await this.translationRepository.getLinkByContentId(contentId);
    if (!currentLink) {
      return [];
    }

    const groupLinks = await this.translationRepository.getLinksByGroupKey(
      currentLink.groupKey,
    );
    if (groupLinks.length <= 1) {
      return [];
    }

    const results: PublicContentTranslationItem[] = [];

    for (const link of groupLinks) {
      if (link.contentId === contentId) {
        continue;
      }

      const sibling = await this.contentRepository.getContentItemById(link.contentId);
      if (!sibling || sibling.status !== ContentStatus.Published) {
        continue;
      }

      const siblingAgeIds = await this.contentRepository.getAgeGroupIdsByContentId(
        sibling.id,
      );
      if (!isContentAllowedForAgeGroup(siblingAgeIds, activeAgeGroup)) {
        continue;
      }

      const lang = normalizeContentLanguageCode(sibling.languageCode ?? link.languageCode);
      results.push({
        contentId: sibling.id,
        title: sibling.title,
        slug: sibling.slug,
        format: sibling.format,
        languageCode: lang,
        languageLabel: CONTENT_LANGUAGE_LABELS[lang],
      });
    }

    results.sort(
      (a, b) =>
        getLanguageSortIndex(a.languageCode) - getLanguageSortIndex(b.languageCode) ||
        a.contentId - b.contentId,
    );

    return results;
  }
}
