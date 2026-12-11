import type { DataStoreKey, IDataStore } from '../../core/abstractions/IDataStore';
import type { ILinkHealthRepository } from '../../core/abstractions/linkHealthRepository';
import type { LinkCheckEntry } from '../../core/domain/linkHealth';
import { STORE_NAMES } from './migrations';

export interface LinkHealthDataStorePort extends IDataStore {
  getByKey<T>(storeName: string, key: DataStoreKey): Promise<T | null>;
  addRecordWithAutoId<T extends object>(storeName: string, record: T): Promise<number>;
  clearStore?(storeName: string): Promise<void>;
  getAllByIndex?<T>(
    storeName: string,
    indexName: string,
    indexValue: DataStoreKey,
  ): Promise<T[]>;
}

export class IndexedDbLinkHealthRepository implements ILinkHealthRepository {
  private readonly dataStore: LinkHealthDataStorePort;

  constructor(dataStore: LinkHealthDataStorePort) {
    this.dataStore = dataStore;
  }

  public async getAllReports(): Promise<LinkCheckEntry[]> {
    const rows = await this.dataStore.getAll<LinkCheckEntry>(STORE_NAMES.LINK_CHECK_REPORTS);
    return rows.map((row) => ({ ...row }));
  }

  public async getReportById(id: number): Promise<LinkCheckEntry | null> {
    const found = await this.dataStore.getByKey<LinkCheckEntry>(
      STORE_NAMES.LINK_CHECK_REPORTS,
      id,
    );
    return found ? { ...found } : null;
  }

  public async replaceAllReports(
    entries: Array<Omit<LinkCheckEntry, 'id'>>,
  ): Promise<LinkCheckEntry[]> {
    await this.clearReports();
    const saved: LinkCheckEntry[] = [];
    for (const entry of entries) {
      const id = await this.dataStore.addRecordWithAutoId(
        STORE_NAMES.LINK_CHECK_REPORTS,
        entry,
      );
      saved.push({ ...entry, id });
    }
    return saved;
  }

  public async upsertReport(entry: LinkCheckEntry): Promise<LinkCheckEntry> {
    await this.dataStore.putRecord(STORE_NAMES.LINK_CHECK_REPORTS, entry);
    return { ...entry };
  }

  public async deleteReportsByContentId(contentId: number): Promise<void> {
    let rows: LinkCheckEntry[];
    if (this.dataStore.getAllByIndex) {
      rows = await this.dataStore.getAllByIndex<LinkCheckEntry>(
        STORE_NAMES.LINK_CHECK_REPORTS,
        'by_contentId',
        contentId,
      );
    } else {
      const all = await this.dataStore.getAll<LinkCheckEntry>(STORE_NAMES.LINK_CHECK_REPORTS);
      rows = all.filter((row) => row.contentId === contentId);
    }
    for (const row of rows) {
      await this.dataStore.deleteByKey(STORE_NAMES.LINK_CHECK_REPORTS, row.id);
    }
  }

  public async clearReports(): Promise<void> {
    if (this.dataStore.clearStore) {
      await this.dataStore.clearStore(STORE_NAMES.LINK_CHECK_REPORTS);
      return;
    }
    const existing = await this.dataStore.getAll<LinkCheckEntry>(STORE_NAMES.LINK_CHECK_REPORTS);
    for (const row of existing) {
      await this.dataStore.deleteByKey(STORE_NAMES.LINK_CHECK_REPORTS, row.id);
    }
  }
}
