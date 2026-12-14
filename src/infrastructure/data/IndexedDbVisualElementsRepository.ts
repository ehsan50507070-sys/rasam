import type { IVisualElementsRepository } from '../../core/abstractions/visualElementsRepository';
import type { VisualElementRecord } from '../../core/domain/visualElements';
import type { IndexedDbDataStore } from './IndexedDbDataStore';
import { STORE_NAMES } from './migrations';

export class IndexedDbVisualElementsRepository implements IVisualElementsRepository {
  private readonly dataStore: IndexedDbDataStore;

  constructor(dataStore: IndexedDbDataStore) {
    this.dataStore = dataStore;
  }

  public async getAllAsync(): Promise<VisualElementRecord[]> {
    const rows = await this.dataStore.getAll<VisualElementRecord>(
      STORE_NAMES.VISUAL_ELEMENTS,
    );
    return rows.sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt));
  }

  public async getByIdAsync(id: string): Promise<VisualElementRecord | null> {
    return this.dataStore.getByKey<VisualElementRecord>(STORE_NAMES.VISUAL_ELEMENTS, id);
  }

  public async saveAsync(record: VisualElementRecord): Promise<VisualElementRecord> {
    await this.dataStore.putRecord(STORE_NAMES.VISUAL_ELEMENTS, record);
    return record;
  }

  public async deleteAsync(id: string): Promise<void> {
    await this.dataStore.deleteByKey(STORE_NAMES.VISUAL_ELEMENTS, id);
  }
}
