import type {
  SearchSynonymGroup,
  ZeroResultSearchRecord,
} from '../domain/searchEnhancements';

export interface ISearchSynonymRepository {
  getAllSynonymGroupsAsync(): Promise<SearchSynonymGroup[]>;
  getSynonymGroupByIdAsync(id: number): Promise<SearchSynonymGroup | null>;
  createSynonymGroupAsync(
    input: Omit<SearchSynonymGroup, 'id'>,
  ): Promise<SearchSynonymGroup>;
  updateSynonymGroupAsync(record: SearchSynonymGroup): Promise<SearchSynonymGroup>;
  deleteSynonymGroupAsync(id: number): Promise<void>;
}

export interface IZeroResultRadarRepository {
  getAllZeroResultRecordsAsync(): Promise<ZeroResultSearchRecord[]>;
  getZeroResultRecordByKeyAsync(key: string): Promise<ZeroResultSearchRecord | null>;
  upsertZeroResultRecordAsync(
    record: ZeroResultSearchRecord,
  ): Promise<ZeroResultSearchRecord>;
  deleteZeroResultRecordByKeyAsync(key: string): Promise<void>;
  clearZeroResultRecordsAsync(): Promise<void>;
}
