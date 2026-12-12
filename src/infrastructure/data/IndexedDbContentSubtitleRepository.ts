import type { IContentSubtitleRepository } from '../../core/abstractions/subtitleRepository';
import type { ContentSubtitle } from '../../core/domain/subtitles';
import { IndexedDbDataStore } from './IndexedDbDataStore';
import { STORE_NAMES } from './migrations';

export class IndexedDbContentSubtitleRepository implements IContentSubtitleRepository {
  private readonly store: IndexedDbDataStore;

  constructor(store: IndexedDbDataStore) {
    this.store = store;
  }

  public async getAllSubtitlesAsync(): Promise<ContentSubtitle[]> {
    return this.store.getAll<ContentSubtitle>(STORE_NAMES.CONTENT_SUBTITLES);
  }

  public async getSubtitlesByContentIdAsync(contentId: number): Promise<ContentSubtitle[]> {
    const all = await this.store.getAll<ContentSubtitle>(STORE_NAMES.CONTENT_SUBTITLES);
    return all
      .filter((item) => item.contentId === contentId)
      .sort((a, b) => {
        if (a.isDefault !== b.isDefault) {
          return a.isDefault ? -1 : 1;
        }
        return a.languageCode.localeCompare(b.languageCode);
      });
  }

  public async getSubtitleByIdAsync(id: number): Promise<ContentSubtitle | null> {
    return this.store.getByKey<ContentSubtitle>(STORE_NAMES.CONTENT_SUBTITLES, id);
  }

  public async getSubtitleByContentAndLangAsync(
    contentId: number,
    languageCode: string,
  ): Promise<ContentSubtitle | null> {
    const normalized = languageCode.trim().toLowerCase();
    try {
      const byIdx = await this.store.getByIndex<ContentSubtitle>(
        STORE_NAMES.CONTENT_SUBTITLES,
        'by_content_lang',
        [contentId, normalized],
      );
      if (byIdx) {
        return byIdx;
      }
    } catch {
      // Fallback scan if index isn't present in an older test DB
    }
    const all = await this.getSubtitlesByContentIdAsync(contentId);
    return all.find((item) => item.languageCode.trim().toLowerCase() === normalized) ?? null;
  }

  public async createSubtitleAsync(
    input: Omit<ContentSubtitle, 'id'>,
  ): Promise<ContentSubtitle> {
    const id = await this.store.addRecordWithAutoId(STORE_NAMES.CONTENT_SUBTITLES, input);
    return {
      ...input,
      id,
    };
  }

  public async updateSubtitleAsync(subtitle: ContentSubtitle): Promise<ContentSubtitle> {
    await this.store.putRecord(STORE_NAMES.CONTENT_SUBTITLES, subtitle);
    return subtitle;
  }

  public async deleteSubtitleAsync(id: number): Promise<void> {
    await this.store.deleteByKey(STORE_NAMES.CONTENT_SUBTITLES, id);
  }

  public async deleteSubtitlesByContentIdAsync(contentId: number): Promise<void> {
    const existing = await this.getSubtitlesByContentIdAsync(contentId);
    for (const item of existing) {
      await this.store.deleteByKey(STORE_NAMES.CONTENT_SUBTITLES, item.id);
    }
  }
}
