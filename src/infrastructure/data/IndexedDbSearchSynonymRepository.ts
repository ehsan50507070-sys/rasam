import type { ISearchSynonymRepository } from '../../core/abstractions/searchEnhancementsRepository';
import type { SearchSynonymGroup } from '../../core/domain/searchEnhancements';
import { IndexedDbDataStore } from './IndexedDbDataStore';
import { STORE_NAMES } from './migrations';

export class IndexedDbSearchSynonymRepository implements ISearchSynonymRepository {
  private readonly store: IndexedDbDataStore;

  constructor(store: IndexedDbDataStore) {
    this.store = store;
  }

  public async getAllSynonymGroupsAsync(): Promise<SearchSynonymGroup[]> {
    return this.store.getAll<SearchSynonymGroup>(STORE_NAMES.SEARCH_SYNONYMS);
  }

  public async getSynonymGroupByIdAsync(id: number): Promise<SearchSynonymGroup | null> {
    return this.store.getByKey<SearchSynonymGroup>(STORE_NAMES.SEARCH_SYNONYMS, id);
  }

  public async createSynonymGroupAsync(
    input: Omit<SearchSynonymGroup, 'id'>,
  ): Promise<SearchSynonymGroup> {
    const id = await this.store.addRecordWithAutoId(STORE_NAMES.SEARCH_SYNONYMS, input);
    return {
      ...input,
      id,
    };
  }

  public async updateSynonymGroupAsync(
    record: SearchSynonymGroup,
  ): Promise<SearchSynonymGroup> {
    await this.store.putRecord(STORE_NAMES.SEARCH_SYNONYMS, record);
    return record;
  }

  public async deleteSynonymGroupAsync(id: number): Promise<void> {
    await this.store.deleteByKey(STORE_NAMES.SEARCH_SYNONYMS, id);
  }
}
