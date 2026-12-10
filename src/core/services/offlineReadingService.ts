import type { IClock } from '../abstractions/IClock';
import type { IContentRepository } from '../abstractions/contentRepository';
import type { ILogger } from '../abstractions/ILogger';
import type { IStudyRepository } from '../abstractions/studyRepository';
import { ContentStatus } from '../domain/content';
import type { OfflineContentPack, OfflinePackSource } from '../domain/study';
import type { AgeGroup } from '../domain/taxonomy';
import { isContentAllowedForAgeGroup } from './ageRuleService';
import { sanitizeHtml } from './htmlSanitizer';

export type OfflinePackErrorCode = 'NOT_FOUND' | 'FORBIDDEN_AGE';

export type SaveOfflinePackResult =
  | { ok: true; pack: OfflineContentPack }
  | { ok: false; statusCode: 403 | 404; errorCode: OfflinePackErrorCode };

export interface OfflineLibrarySummary {
  packs: OfflineContentPack[];
  totalBytes: number;
}

export function estimateUtf8Bytes(input: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(input).byteLength;
  }
  return input.length * 2;
}

export class OfflineReadingService {
  private readonly studyRepository: IStudyRepository;
  private readonly contentRepository: IContentRepository;
  private readonly clock: IClock;
  private readonly logger?: ILogger;

  constructor(params: {
    studyRepository: IStudyRepository;
    contentRepository: IContentRepository;
    clock: IClock;
    logger?: ILogger;
  }) {
    this.studyRepository = params.studyRepository;
    this.contentRepository = params.contentRepository;
    this.clock = params.clock;
    this.logger = params.logger;
  }

  public async saveContentForOfflineAsync(
    contentId: number,
    activeAgeGroup: AgeGroup | null,
  ): Promise<SaveOfflinePackResult> {
    const item = await this.contentRepository.getContentItemById(contentId);
    if (!item || item.status !== ContentStatus.Published) {
      return { ok: false, statusCode: 404, errorCode: 'NOT_FOUND' };
    }

    const [ageGroupIds, rawSources, existingPack] = await Promise.all([
      this.contentRepository.getAgeGroupIdsByContentId(contentId),
      this.contentRepository.getSourcesByContentId(contentId),
      this.studyRepository.getOfflinePackByContentId(contentId),
    ]);

    if (!isContentAllowedForAgeGroup(ageGroupIds, activeAgeGroup)) {
      return { ok: false, statusCode: 403, errorCode: 'FORBIDDEN_AGE' };
    }

    const cleanBodyHtml = item.body ? sanitizeHtml(item.body) : null;
    const sources: OfflinePackSource[] = rawSources.map((src) => ({
      title: src.title,
      url: src.url,
      note: src.note,
    }));

    const nowIso = this.clock.nowUtcIso();
    const payloadForSize = JSON.stringify({
      title: item.title,
      summary: item.summary,
      bodyHtml: cleanBodyHtml,
      sources,
    });

    const pack: OfflineContentPack = {
      contentId: item.id,
      slug: item.slug,
      title: item.title,
      summary: item.summary,
      format: item.format,
      bodyHtml: cleanBodyHtml,
      sources,
      ageGroupIds: [...ageGroupIds],
      estimatedBytes: estimateUtf8Bytes(payloadForSize),
      savedAt: existingPack?.savedAt ?? nowIso,
      updatedAt: nowIso,
    };

    const saved = await this.studyRepository.putOfflinePack(pack);
    this.logger?.info('OFFLINE_PACK_SAVED', {
      contentId: saved.contentId,
      estimatedBytes: saved.estimatedBytes,
    });

    return { ok: true, pack: saved };
  }

  public async removeOfflinePackAsync(
    contentId: number,
  ): Promise<{ ok: true; removed: boolean }> {
    const removed = await this.studyRepository.deleteOfflinePack(contentId);
    return { ok: true, removed };
  }

  public async isSavedOfflineAsync(contentId: number): Promise<boolean> {
    const pack = await this.studyRepository.getOfflinePackByContentId(contentId);
    return pack !== null;
  }

  public async getOfflinePackBySlugAsync(
    slug: string,
    activeAgeGroup: AgeGroup | null,
  ): Promise<OfflineContentPack | null> {
    const pack = await this.studyRepository.getOfflinePackBySlug(slug);
    if (!pack) {
      return null;
    }
    if (!isContentAllowedForAgeGroup(pack.ageGroupIds, activeAgeGroup)) {
      return null;
    }
    return pack;
  }

  public async getOfflinePackByContentIdAsync(
    contentId: number,
    activeAgeGroup: AgeGroup | null,
  ): Promise<OfflineContentPack | null> {
    const pack = await this.studyRepository.getOfflinePackByContentId(contentId);
    if (!pack) {
      return null;
    }
    if (!isContentAllowedForAgeGroup(pack.ageGroupIds, activeAgeGroup)) {
      return null;
    }
    return pack;
  }

  public async listOfflinePacksAsync(
    activeAgeGroup: AgeGroup | null,
  ): Promise<OfflineLibrarySummary> {
    const all = await this.studyRepository.getAllOfflinePacks();
    const allowed = all
      .filter((pack) => isContentAllowedForAgeGroup(pack.ageGroupIds, activeAgeGroup))
      .sort((a, b) => b.savedAt.localeCompare(a.savedAt) || b.contentId - a.contentId);

    const totalBytes = allowed.reduce(
      (sum, pack) => sum + (Number.isFinite(pack.estimatedBytes) ? pack.estimatedBytes : 0),
      0,
    );

    return {
      packs: allowed,
      totalBytes,
    };
  }
}
