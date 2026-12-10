import type { DataStoreKey, IDataStore } from '../../core/abstractions/IDataStore';
import type { IContentTranslationRepository } from '../../core/abstractions/contentTranslationRepository';
import type { ContentTranslationLink } from '../../core/domain/content';
import { STORE_NAMES } from './migrations';

export interface ContentTranslationDataStorePort extends IDataStore {
  addRecordWithAutoId<T extends object>(storeName: string, record: T): Promise<number>;
  getByIndex?<T>(
    storeName: string,
    indexName: string,
    indexValue: DataStoreKey,
  ): Promise<T | null>;
  getAllByIndex?<T>(
    storeName: string,
    indexName: string,
    indexValue: DataStoreKey,
  ): Promise<T[]>;
}

export class IndexedDbContentTranslationRepository
  implements IContentTranslationRepository
{
  private readonly dataStore: ContentTranslationDataStorePort;

  constructor(dataStore: ContentTranslationDataStorePort) {
    this.dataStore = dataStore;
  }

  public async getLinkByContentId(
    contentId: number,
  ): Promise<ContentTranslationLink | null> {
    if (this.dataStore.getByIndex) {
      return this.dataStore.getByIndex<ContentTranslationLink>(
        STORE_NAMES.CONTENT_TRANSLATIONS,
        'by_contentId',
        contentId,
      );
    }
    const all = await this.getAllLinks();
    return all.find((link) => link.contentId === contentId) ?? null;
  }

  public async getLinksByGroupKey(
    groupKey: string,
  ): Promise<ContentTranslationLink[]> {
    if (this.dataStore.getAllByIndex) {
      return this.dataStore.getAllByIndex<ContentTranslationLink>(
        STORE_NAMES.CONTENT_TRANSLATIONS,
        'by_groupKey',
        groupKey,
      );
    }
    const all = await this.getAllLinks();
    return all.filter((link) => link.groupKey === groupKey);
  }

  public async getAllLinks(): Promise<ContentTranslationLink[]> {
    return this.dataStore.getAll<ContentTranslationLink>(
      STORE_NAMES.CONTENT_TRANSLATIONS,
    );
  }

  public async createLink(
    link: Omit<ContentTranslationLink, 'id'>,
  ): Promise<ContentTranslationLink> {
    const id = await this.dataStore.addRecordWithAutoId(
      STORE_NAMES.CONTENT_TRANSLATIONS,
      link,
    );
    return { ...link, id };
  }

  public async updateLink(link: ContentTranslationLink): Promise<void> {
    await this.dataStore.putRecord(STORE_NAMES.CONTENT_TRANSLATIONS, link);
  }

  public async deleteLinkById(id: number): Promise<void> {
    await this.dataStore.deleteByKey(STORE_NAMES.CONTENT_TRANSLATIONS, id);
  }
}
