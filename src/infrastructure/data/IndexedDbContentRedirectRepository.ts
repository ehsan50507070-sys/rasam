import type { IContentRedirectRepository } from '../../core/abstractions/redirectRepository';
import type { ContentRedirect } from '../../core/domain/redirects';
import { IndexedDbDataStore } from './IndexedDbDataStore';
import { STORE_NAMES } from './migrations';

export class IndexedDbContentRedirectRepository implements IContentRedirectRepository {
  private readonly store: IndexedDbDataStore;

  constructor(store: IndexedDbDataStore) {
    this.store = store;
  }

  public async getAllRedirectsAsync(): Promise<ContentRedirect[]> {
    const items = await this.store.getAll<ContentRedirect>(STORE_NAMES.CONTENT_REDIRECTS);
    return items.sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || a.id.localeCompare(b.id),
    );
  }

  public async getRedirectByIdAsync(id: string): Promise<ContentRedirect | null> {
    return this.store.getByKey<ContentRedirect>(STORE_NAMES.CONTENT_REDIRECTS, id);
  }

  public async getRedirectBySourceContentIdAsync(
    sourceContentId: string,
  ): Promise<ContentRedirect | null> {
    const normalized = sourceContentId.trim();
    if (!normalized) return null;
    try {
      const byIdx = await this.store.getByIndex<ContentRedirect>(
        STORE_NAMES.CONTENT_REDIRECTS,
        'by_sourceContentId',
        normalized,
      );
      if (byIdx) return byIdx;
    } catch {
      // Fallback scan when index isn't present in an older test DB
    }
    const all = await this.getAllRedirectsAsync();
    return all.find((item) => item.sourceContentId === normalized) ?? null;
  }

  public async getRedirectBySourceSlugAsync(sourceSlug: string): Promise<ContentRedirect | null> {
    const normalized = sourceSlug.trim().toLowerCase();
    if (!normalized) return null;
    try {
      const byIdx = await this.store.getByIndex<ContentRedirect>(
        STORE_NAMES.CONTENT_REDIRECTS,
        'by_sourceSlug',
        normalized,
      );
      if (byIdx) return byIdx;
    } catch {
      // Fallback scan
    }
    const all = await this.getAllRedirectsAsync();
    return (
      all.find((item) => (item.sourceSlug ?? '').trim().toLowerCase() === normalized) ?? null
    );
  }

  public async getRedirectsByTargetContentIdAsync(
    targetContentId: string,
  ): Promise<ContentRedirect[]> {
    const normalized = targetContentId.trim();
    if (!normalized) return [];
    try {
      const byIdx = await this.store.getAllByIndex<ContentRedirect>(
        STORE_NAMES.CONTENT_REDIRECTS,
        'by_targetContentId',
        normalized,
      );
      if (byIdx.length > 0) {
        return byIdx;
      }
    } catch {
      // Fallback scan
    }
    const all = await this.getAllRedirectsAsync();
    return all.filter((item) => item.targetContentId === normalized);
  }

  public async saveRedirectAsync(redirect: ContentRedirect): Promise<ContentRedirect> {
    const normalized: ContentRedirect = {
      ...redirect,
      sourceContentId: redirect.sourceContentId.trim(),
      sourceSlug: redirect.sourceSlug?.trim().toLowerCase() || undefined,
      targetContentId: redirect.targetContentId.trim(),
    };
    await this.store.putRecord(STORE_NAMES.CONTENT_REDIRECTS, normalized);
    return normalized;
  }

  public async deleteRedirectAsync(id: string): Promise<void> {
    await this.store.deleteByKey(STORE_NAMES.CONTENT_REDIRECTS, id);
  }

  public async deleteRedirectsBySourceContentIdAsync(sourceContentId: string): Promise<number> {
    const normalized = sourceContentId.trim();
    const all = await this.getAllRedirectsAsync();
    const matching = all.filter((item) => item.sourceContentId === normalized);
    for (const item of matching) {
      await this.store.deleteByKey(STORE_NAMES.CONTENT_REDIRECTS, item.id);
    }
    return matching.length;
  }
}
