import type { IClock } from '../abstractions/IClock';
import type { ILogger } from '../abstractions/ILogger';
import type { IContentSubtitleRepository } from '../abstractions/subtitleRepository';
import type { AppUser } from '../domain/auth';
import type {
  ContentSubtitle,
  UpsertContentSubtitleInput,
} from '../domain/subtitles';
import { notifyCatalogDataMutated } from './catalogCacheInvalidation';
import { PermissionPolicyService } from './permissionPolicyService';
import {
  convertSrtToVtt,
  getDefaultSubtitleLabel,
  getSubtitleDirection,
  normalizeSubtitleLanguageCode,
  validateSubtitleCues,
  type SubtitleValidationResult,
} from './subtitleToolService';

export interface ContentSubtitleServiceDeps {
  repository: IContentSubtitleRepository;
  policyService: PermissionPolicyService;
  clock: IClock;
  logger: ILogger;
  /** Optional content repository reference whose catalog cache listeners should also be invalidated */
  catalogInvalidationTarget?: object;
}

export interface UpsertSubtitleOptions {
  /** When true, replaces an existing subtitle for the same (contentId, languageCode) */
  replaceExisting?: boolean;
  routePath?: string;
}

export interface UpsertSubtitleResult {
  ok: boolean;
  statusCode: 200 | 400 | 403 | 404 | 409;
  data?: ContentSubtitle;
  existingSubtitle?: ContentSubtitle;
  validation?: SubtitleValidationResult;
  errorCode?: 'UNAUTHORIZED' | 'DUPLICATE_LANGUAGE' | 'INVALID_VTT' | 'INVALID_CONTENT_ID';
  replaced?: boolean;
}

export interface SubtitleActionResult {
  ok: boolean;
  statusCode: 200 | 403 | 404;
  data?: ContentSubtitle;
}

const ADMIN_CONTENT_ROUTE = '#/admin/content';

export class ContentSubtitleService {
  private readonly repository: IContentSubtitleRepository;
  private readonly policyService: PermissionPolicyService;
  private readonly clock: IClock;
  private readonly logger: ILogger;
  private readonly catalogInvalidationTarget?: object;

  constructor(deps: ContentSubtitleServiceDeps) {
    this.repository = deps.repository;
    this.policyService = deps.policyService;
    this.clock = deps.clock;
    this.logger = deps.logger;
    this.catalogInvalidationTarget = deps.catalogInvalidationTarget;
  }

  private invalidateCaches(): void {
    notifyCatalogDataMutated(this.repository);
    if (this.catalogInvalidationTarget) {
      notifyCatalogDataMutated(this.catalogInvalidationTarget);
    }
  }

  public async getSubtitlesForContentAsync(contentId: number): Promise<ContentSubtitle[]> {
    if (!Number.isInteger(contentId) || contentId <= 0) {
      return [];
    }
    return this.repository.getSubtitlesByContentIdAsync(contentId);
  }

  public async getAllSubtitlesAsync(): Promise<ContentSubtitle[]> {
    return this.repository.getAllSubtitlesAsync();
  }

  public async upsertSubtitleAsync(
    actor: AppUser | null,
    input: UpsertContentSubtitleInput,
    options?: UpsertSubtitleOptions,
  ): Promise<UpsertSubtitleResult> {
    const auth = await this.policyService.authorizePermission(
      actor,
      'content.manage',
      options?.routePath ?? ADMIN_CONTENT_ROUTE,
    );
    if (!auth.allowed) {
      return { ok: false, statusCode: auth.statusCode, errorCode: 'UNAUTHORIZED' };
    }

    if (!Number.isInteger(input.contentId) || input.contentId <= 0) {
      return { ok: false, statusCode: 400, errorCode: 'INVALID_CONTENT_ID' };
    }

    const languageCode = normalizeSubtitleLanguageCode(input.languageCode);
    const label = (input.label ?? '').trim() || getDefaultSubtitleLabel(languageCode);
    const direction = getSubtitleDirection(languageCode);
    const hasExternalOnly =
      input.originalFormat === 'external' &&
      Boolean(input.externalUrl?.trim()) &&
      !input.vttContent.trim();

    let cleanVtt = '';
    let cueCount = 0;
    let validation: SubtitleValidationResult | undefined;

    if (!hasExternalOnly) {
      cleanVtt = convertSrtToVtt(input.vttContent);
      validation = validateSubtitleCues(cleanVtt);
      if (!validation.isValid) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'INVALID_VTT',
          validation,
        };
      }
      cueCount = validation.cueCount;
    }

    const existingForLang = await this.repository.getSubtitleByContentAndLangAsync(
      input.contentId,
      languageCode,
    );

    const isUpdatingSameRecord =
      Boolean(existingForLang) && input.id !== undefined && existingForLang!.id === input.id;

    if (existingForLang && !isUpdatingSameRecord && !options?.replaceExisting) {
      return {
        ok: false,
        statusCode: 409,
        errorCode: 'DUPLICATE_LANGUAGE',
        existingSubtitle: existingForLang,
        validation,
      };
    }

    const existingList = await this.repository.getSubtitlesByContentIdAsync(input.contentId);
    const shouldBeDefault =
      input.isDefault !== undefined
        ? Boolean(input.isDefault)
        : existingList.length === 0 || Boolean(existingForLang?.isDefault);

    const nowIso = this.clock.nowUtcIso();
    const targetId = isUpdatingSameRecord
      ? existingForLang!.id
      : existingForLang && options?.replaceExisting
        ? existingForLang.id
        : input.id;

    // Enforce single default subtitle per contentId
    if (shouldBeDefault) {
      for (const other of existingList) {
        if (other.id !== targetId && other.isDefault) {
          await this.repository.updateSubtitleAsync({
            ...other,
            isDefault: false,
            updatedAt: nowIso,
          });
        }
      }
    }

    let saved: ContentSubtitle;
    let replaced = false;

    if (targetId !== undefined) {
      const prev = existingList.find((item) => item.id === targetId);
      if (prev) {
        replaced = !isUpdatingSameRecord && Boolean(existingForLang);
        saved = await this.repository.updateSubtitleAsync({
          id: prev.id,
          contentId: input.contentId,
          languageCode,
          label,
          direction,
          isDefault: shouldBeDefault,
          vttContent: cleanVtt,
          cueCount,
          originalFormat: input.originalFormat,
          externalUrl: input.externalUrl ?? null,
          detectedEncoding: input.detectedEncoding,
          originalFileName: input.originalFileName ?? prev.originalFileName ?? null,
          updatedAt: nowIso,
        });
      } else {
        saved = await this.repository.createSubtitleAsync({
          contentId: input.contentId,
          languageCode,
          label,
          direction,
          isDefault: shouldBeDefault,
          vttContent: cleanVtt,
          cueCount,
          originalFormat: input.originalFormat,
          externalUrl: input.externalUrl ?? null,
          detectedEncoding: input.detectedEncoding,
          originalFileName: input.originalFileName ?? null,
          updatedAt: nowIso,
        });
      }
    } else {
      saved = await this.repository.createSubtitleAsync({
        contentId: input.contentId,
        languageCode,
        label,
        direction,
        isDefault: shouldBeDefault,
        vttContent: cleanVtt,
        cueCount,
        originalFormat: input.originalFormat,
        externalUrl: input.externalUrl ?? null,
        detectedEncoding: input.detectedEncoding,
        originalFileName: input.originalFileName ?? null,
        updatedAt: nowIso,
      });
    }

    this.invalidateCaches();
    this.logger.info(
      targetId !== undefined ? 'CONTENT_SUBTITLE_UPDATED' : 'CONTENT_SUBTITLE_CREATED',
      {
        subtitleId: saved.id,
        contentId: saved.contentId,
        languageCode: saved.languageCode,
        label: saved.label,
        isDefault: saved.isDefault,
        cueCount: saved.cueCount,
        replaced,
        actorId: actor?.id ?? null,
      },
    );

    return {
      ok: true,
      statusCode: 200,
      data: saved,
      validation,
      replaced,
    };
  }

  public async setDefaultSubtitleAsync(
    actor: AppUser | null,
    contentId: number,
    subtitleId: number,
    routePath = ADMIN_CONTENT_ROUTE,
  ): Promise<SubtitleActionResult> {
    const auth = await this.policyService.authorizePermission(
      actor,
      'content.manage',
      routePath,
    );
    if (!auth.allowed) {
      return { ok: false, statusCode: auth.statusCode };
    }

    const list = await this.repository.getSubtitlesByContentIdAsync(contentId);
    const target = list.find((item) => item.id === subtitleId);
    if (!target) {
      return { ok: false, statusCode: 404 };
    }

    const nowIso = this.clock.nowUtcIso();
    let updatedTarget = target;
    for (const item of list) {
      const nextDefault = item.id === subtitleId;
      if (item.isDefault !== nextDefault) {
        const updated = await this.repository.updateSubtitleAsync({
          ...item,
          isDefault: nextDefault,
          updatedAt: nowIso,
        });
        if (item.id === subtitleId) {
          updatedTarget = updated;
        }
      }
    }

    this.invalidateCaches();
    this.logger.info('CONTENT_SUBTITLE_DEFAULT_CHANGED', {
      contentId,
      subtitleId,
      languageCode: target.languageCode,
      actorId: actor?.id ?? null,
    });

    return { ok: true, statusCode: 200, data: updatedTarget };
  }

  public async deleteSubtitleAsync(
    actor: AppUser | null,
    subtitleId: number,
    routePath = ADMIN_CONTENT_ROUTE,
  ): Promise<SubtitleActionResult> {
    const auth = await this.policyService.authorizePermission(
      actor,
      'content.manage',
      routePath,
    );
    if (!auth.allowed) {
      return { ok: false, statusCode: auth.statusCode };
    }

    const existing = await this.repository.getSubtitleByIdAsync(subtitleId);
    if (!existing) {
      return { ok: false, statusCode: 404 };
    }

    await this.repository.deleteSubtitleAsync(subtitleId);
    this.invalidateCaches();
    this.logger.info('CONTENT_SUBTITLE_DELETED', {
      subtitleId: existing.id,
      contentId: existing.contentId,
      languageCode: existing.languageCode,
      actorId: actor?.id ?? null,
    });

    return { ok: true, statusCode: 200, data: existing };
  }

  /**
   * Synchronizes the full list of draft subtitles edited inside AdminContentFormPage
   * for a given contentId (creating, updating, and removing deleted languages cleanly).
   */
  public async syncSubtitlesForContentAsync(
    actor: AppUser | null,
    contentId: number,
    drafts: readonly Omit<UpsertContentSubtitleInput, 'contentId'>[],
    routePath = ADMIN_CONTENT_ROUTE,
  ): Promise<{ ok: boolean; statusCode: 200 | 400 | 403 | 404; saved: ContentSubtitle[] }> {
    const auth = await this.policyService.authorizePermission(
      actor,
      'content.manage',
      routePath,
    );
    if (!auth.allowed) {
      return { ok: false, statusCode: auth.statusCode, saved: [] };
    }

    // Deduplicate drafts by normalized languageCode (last wins) and ensure at most one default
    const byLang = new Map<string, Omit<UpsertContentSubtitleInput, 'contentId'>>();
    for (const draft of drafts) {
      const lang = normalizeSubtitleLanguageCode(draft.languageCode);
      byLang.set(lang, { ...draft, languageCode: lang });
    }
    const normalizedDrafts = Array.from(byLang.values());
    let defaultSeen = false;
    const finalDrafts = normalizedDrafts.map((d) => {
      if (d.isDefault && !defaultSeen) {
        defaultSeen = true;
        return { ...d, isDefault: true };
      }
      return { ...d, isDefault: false };
    });

    const existing = await this.repository.getSubtitlesByContentIdAsync(contentId);
    const keepLangs = new Set(finalDrafts.map((d) => d.languageCode));

    for (const prev of existing) {
      if (!keepLangs.has(normalizeSubtitleLanguageCode(prev.languageCode))) {
        await this.repository.deleteSubtitleAsync(prev.id);
      }
    }

    const saved: ContentSubtitle[] = [];
    for (const draft of finalDrafts) {
      const res = await this.upsertSubtitleAsync(
        actor,
        {
          ...draft,
          contentId,
        },
        { replaceExisting: true, routePath },
      );
      if (!res.ok || !res.data) {
        return {
          ok: false,
          statusCode: res.statusCode === 409 ? 400 : res.statusCode,
          saved,
        };
      }
      saved.push(res.data);
    }

    this.invalidateCaches();
    return { ok: true, statusCode: 200, saved };
  }
}
