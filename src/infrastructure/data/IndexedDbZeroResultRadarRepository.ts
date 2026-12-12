import type { IZeroResultRadarRepository } from '../../core/abstractions/searchEnhancementsRepository';
import type { ZeroResultSearchRecord } from '../../core/domain/searchEnhancements';
import { IndexedDbDataStore } from './IndexedDbDataStore';
import { STORE_NAMES } from './migrations';

export class IndexedDbZeroResultRadarRepository implements IZeroResultRadarRepository {
  private readonly store: IndexedDbDataStore;

  constructor(store: IndexedDbDataStore) {
    this.store = store;
  }

  public async getAllZeroResultRecordsAsync(): Promise<ZeroResultSearchRecord[]> {
    return this.store.getAll<ZeroResultSearchRecord>(STORE_NAMES.ZERO_RESULT_SEARCHES);
  }

  public async getZeroResultRecordByKeyAsync(
    key: string,
  ): Promise<ZeroResultSearchRecord | null> {
    return this.store.getByKey<ZeroResultSearchRecord>(
      STORE_NAMES.ZERO_RESULT_SEARCHES,
      key,
    );
  }

  public async upsertZeroResultRecordAsync(
    record: ZeroResultSearchRecord,
  ): Promise<ZeroResultSearchRecord> {
    await this.store.putRecord(STORE_NAMES.ZERO_RESULT_SEARCHES, record);
    return record;
  }

  public async deleteZeroResultRecordByKeyAsync(key: string): Promise<void> {
    await this.store.deleteByKey(STORE_NAMES.ZERO_RESULT_SEARCHES, key);
  }

  public async clearZeroResultRecordsAsync(): Promise<void> {
    await this.store.clearStore(STORE_NAMES.ZERO_RESULT_SEARCHES);
  }
}
