import type { DataStoreKey, IDataStore } from '../../core/abstractions/IDataStore';
import type { IContentRevisionRepository } from '../../core/abstractions/contentRevisionRepository';
import type { ContentRevision } from '../../core/domain/revisions';
import { STORE_NAMES } from './migrations';

export interface RevisionDataStorePort extends IDataStore {
  getByKey<T>(storeName: string, key: DataStoreKey): Promise<T | null>;
  addRecordWithAutoId<T extends object>(storeName: string, record: T): Promise<number>;
  getAllByIndex?<T>(
    storeName: string,
    indexName: string,
    indexValue: DataStoreKey,
  ): Promise<T[]>;
}

export class IndexedDbContentRevisionRepository implements IContentRevisionRepository {
  private readonly dataStore: RevisionDataStorePort;

  constructor(dataStore: RevisionDataStorePort) {
    this.dataStore = dataStore;
  }

  public async getByContentId(contentId: number): Promise<ContentRevision[]> {
    let rows: ContentRevision[];
    if (this.dataStore.getAllByIndex) {
      rows = await this.dataStore.getAllByIndex<ContentRevision>(
        STORE_NAMES.CONTENT_REVISIONS,
        'by_contentId',
        contentId,
      );
    } else {
      const all = await this.dataStore.getAll<ContentRevision>(
        STORE_NAMES.CONTENT_REVISIONS,
      );
      rows = all.filter((rev) => rev.contentId === contentId);
    }
    return [...rows].sort((a, b) => b.versionNumber - a.versionNumber || b.id - a.id);
  }

  public async getById(revisionId: number): Promise<ContentRevision | null> {
    return this.dataStore.getByKey<ContentRevision>(
      STORE_NAMES.CONTENT_REVISIONS,
      revisionId,
    );
  }

  public async getLatestByContentId(contentId: number): Promise<ContentRevision | null> {
    const rows = await this.getByContentId(contentId);
    return rows.length > 0 ? rows[0] : null;
  }

  public async countByContentId(contentId: number): Promise<number> {
    const rows = await this.getByContentId(contentId);
    return rows.length;
  }

  public async createRevision(
    revision: Omit<ContentRevision, 'id'>,
  ): Promise<ContentRevision> {
    const id = await this.dataStore.addRecordWithAutoId(
      STORE_NAMES.CONTENT_REVISIONS,
      revision,
    );
    return { ...revision, id };
  }

  public async deleteByIds(ids: number[]): Promise<void> {
    for (const id of ids) {
      await this.dataStore.deleteByKey(STORE_NAMES.CONTENT_REVISIONS, id);
    }
  }
}
