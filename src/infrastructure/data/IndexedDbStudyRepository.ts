import type { DataStoreKey, IDataStore } from '../../core/abstractions/IDataStore';
import type { IStudyRepository } from '../../core/abstractions/studyRepository';
import type { OfflineContentPack, StudyEntry } from '../../core/domain/study';
import { STORE_NAMES } from './migrations';

export interface StudyDataStorePort extends IDataStore {
  getByKey<T>(storeName: string, key: DataStoreKey): Promise<T | null>;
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

export class IndexedDbStudyRepository implements IStudyRepository {
  private readonly dataStore: StudyDataStorePort;

  constructor(dataStore: StudyDataStorePort) {
    this.dataStore = dataStore;
  }

  public async getEntryById(id: number): Promise<StudyEntry | null> {
    return this.dataStore.getByKey<StudyEntry>(STORE_NAMES.STUDY_NOTES, id);
  }

  public async createEntry(entry: Omit<StudyEntry, 'id'>): Promise<StudyEntry> {
    const id = await this.dataStore.addRecordWithAutoId(
      STORE_NAMES.STUDY_NOTES,
      entry,
    );
    return { ...entry, id };
  }

  public async updateEntry(entry: StudyEntry): Promise<StudyEntry> {
    await this.dataStore.putRecord(STORE_NAMES.STUDY_NOTES, entry);
    return entry;
  }

  public async deleteEntry(id: number): Promise<boolean> {
    const existing = await this.getEntryById(id);
    if (!existing) {
      return false;
    }
    await this.dataStore.deleteByKey(STORE_NAMES.STUDY_NOTES, id);
    return true;
  }

  public async getEntriesByActorAndContent(
    actorKey: string,
    contentId: number,
  ): Promise<StudyEntry[]> {
    if (this.dataStore.getAllByIndex) {
      return this.dataStore.getAllByIndex<StudyEntry>(
        STORE_NAMES.STUDY_NOTES,
        'by_actor_content',
        [actorKey, contentId],
      );
    }
    const all = await this.dataStore.getAll<StudyEntry>(STORE_NAMES.STUDY_NOTES);
    return all.filter((e) => e.actorKey === actorKey && e.contentId === contentId);
  }

  public async getEntriesByActor(actorKey: string): Promise<StudyEntry[]> {
    if (this.dataStore.getAllByIndex) {
      return this.dataStore.getAllByIndex<StudyEntry>(
        STORE_NAMES.STUDY_NOTES,
        'by_actorKey',
        actorKey,
      );
    }
    const all = await this.dataStore.getAll<StudyEntry>(STORE_NAMES.STUDY_NOTES);
    return all.filter((e) => e.actorKey === actorKey);
  }

  public async deleteEntriesByActor(actorKey: string): Promise<number> {
    const entries = await this.getEntriesByActor(actorKey);
    for (const entry of entries) {
      await this.dataStore.deleteByKey(STORE_NAMES.STUDY_NOTES, entry.id);
    }
    return entries.length;
  }

  public async getOfflinePackByContentId(
    contentId: number,
  ): Promise<OfflineContentPack | null> {
    return this.dataStore.getByKey<OfflineContentPack>(
      STORE_NAMES.OFFLINE_PACKS,
      contentId,
    );
  }

  public async getOfflinePackBySlug(
    slug: string,
  ): Promise<OfflineContentPack | null> {
    const normalized = slug.trim();
    if (!normalized) {
      return null;
    }
    if (this.dataStore.getByIndex) {
      const exact = await this.dataStore.getByIndex<OfflineContentPack>(
        STORE_NAMES.OFFLINE_PACKS,
        'by_slug',
        normalized,
      );
      if (exact) {
        return exact;
      }
    }
    const all = await this.getAllOfflinePacks();
    const lower = normalized.toLowerCase();
    return all.find((p) => p.slug.trim().toLowerCase() === lower) ?? null;
  }

  public async putOfflinePack(
    pack: OfflineContentPack,
  ): Promise<OfflineContentPack> {
    await this.dataStore.putRecord(STORE_NAMES.OFFLINE_PACKS, pack);
    return pack;
  }

  public async deleteOfflinePack(contentId: number): Promise<boolean> {
    const existing = await this.getOfflinePackByContentId(contentId);
    if (!existing) {
      return false;
    }
    await this.dataStore.deleteByKey(STORE_NAMES.OFFLINE_PACKS, contentId);
    return true;
  }

  public async getAllOfflinePacks(): Promise<OfflineContentPack[]> {
    return this.dataStore.getAll<OfflineContentPack>(STORE_NAMES.OFFLINE_PACKS);
  }
}
