import type { DataStoreKey, IDataStore } from '../../core/abstractions/IDataStore';
import type { ICollectionRepository } from '../../core/abstractions/collectionRepository';
import type {
  Collection,
  CollectionItem,
  CollectionProgress,
} from '../../core/domain/collections';
import { STORE_NAMES } from './migrations';

export interface CollectionDataStorePort extends IDataStore {
  getByKey<T>(storeName: string, key: DataStoreKey): Promise<T | null>;
  addRecordWithAutoId<T extends object>(storeName: string, record: T): Promise<number>;
  getByIndex?<T>(
    storeName: string,
    indexName: string,
    key: DataStoreKey,
  ): Promise<T | null>;
  getAllByIndex?<T>(
    storeName: string,
    indexName: string,
    key: DataStoreKey,
  ): Promise<T[]>;
}

export function buildCollectionProgressKey(
  actorKey: string,
  collectionId: number,
): string {
  return `${actorKey}:${collectionId}`;
}

export class IndexedDbCollectionRepository implements ICollectionRepository {
  private readonly dataStore: CollectionDataStorePort;

  constructor(dataStore: CollectionDataStorePort) {
    this.dataStore = dataStore;
  }

  public async getAllCollectionsAsync(): Promise<Collection[]> {
    return this.dataStore.getAll<Collection>(STORE_NAMES.COLLECTIONS);
  }

  public async getCollectionByIdAsync(id: number): Promise<Collection | null> {
    return this.dataStore.getByKey<Collection>(STORE_NAMES.COLLECTIONS, id);
  }

  public async getCollectionBySlugAsync(slug: string): Promise<Collection | null> {
    if (this.dataStore.getByIndex) {
      const byIndex = await this.dataStore.getByIndex<Collection>(
        STORE_NAMES.COLLECTIONS,
        'by_slug',
        slug,
      );
      if (byIndex) {
        return byIndex;
      }
    }
    const all = await this.getAllCollectionsAsync();
    const targetLower = slug.trim().toLowerCase();
    return all.find((c) => c.slug.trim().toLowerCase() === targetLower) ?? null;
  }

  public async createCollectionAsync(
    record: Omit<Collection, 'id'>,
  ): Promise<Collection> {
    const id = await this.dataStore.addRecordWithAutoId(
      STORE_NAMES.COLLECTIONS,
      record,
    );
    return { ...record, id };
  }

  public async updateCollectionAsync(record: Collection): Promise<Collection> {
    await this.dataStore.putRecord<Collection>(STORE_NAMES.COLLECTIONS, record);
    return record;
  }

  public async deleteCollectionAsync(id: number): Promise<void> {
    await this.dataStore.deleteByKey(STORE_NAMES.COLLECTIONS, id);
  }

  public async getAllCollectionItemsAsync(): Promise<CollectionItem[]> {
    return this.dataStore.getAll<CollectionItem>(STORE_NAMES.COLLECTION_ITEMS);
  }

  public async getItemsByCollectionIdAsync(
    collectionId: number,
  ): Promise<CollectionItem[]> {
    const rows = this.dataStore.getAllByIndex
      ? await this.dataStore.getAllByIndex<CollectionItem>(
          STORE_NAMES.COLLECTION_ITEMS,
          'by_collectionId',
          collectionId,
        )
      : (await this.getAllCollectionItemsAsync()).filter(
          (item) => item.collectionId === collectionId,
        );
    return [...rows].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  }

  public async getItemsByContentIdAsync(contentId: number): Promise<CollectionItem[]> {
    const rows = this.dataStore.getAllByIndex
      ? await this.dataStore.getAllByIndex<CollectionItem>(
          STORE_NAMES.COLLECTION_ITEMS,
          'by_contentId',
          contentId,
        )
      : (await this.getAllCollectionItemsAsync()).filter(
          (item) => item.contentId === contentId,
        );
    return [...rows].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  }

  public async replaceCollectionItemsAsync(
    collectionId: number,
    items: readonly Omit<CollectionItem, 'id' | 'collectionId'>[],
  ): Promise<CollectionItem[]> {
    await this.deleteItemsByCollectionIdAsync(collectionId);

    const saved: CollectionItem[] = [];
    const seenContentIds = new Set<number>();
    let order = 1;

    for (const raw of items) {
      if (seenContentIds.has(raw.contentId)) {
        continue;
      }
      seenContentIds.add(raw.contentId);
      const record: Omit<CollectionItem, 'id'> = {
        collectionId,
        contentId: raw.contentId,
        sectionTitle: raw.sectionTitle,
        stepNote: raw.stepNote,
        sortOrder: order,
      };
      const id = await this.dataStore.addRecordWithAutoId(
        STORE_NAMES.COLLECTION_ITEMS,
        record,
      );
      saved.push({ ...record, id });
      order += 1;
    }

    return saved;
  }

  public async deleteItemsByCollectionIdAsync(collectionId: number): Promise<void> {
    const existing = await this.getItemsByCollectionIdAsync(collectionId);
    for (const row of existing) {
      await this.dataStore.deleteByKey(STORE_NAMES.COLLECTION_ITEMS, row.id);
    }
  }

  public async getProgressAsync(
    collectionId: number,
    actorKey: string,
  ): Promise<CollectionProgress | null> {
    const key = buildCollectionProgressKey(actorKey, collectionId);
    return this.dataStore.getByKey<CollectionProgress>(
      STORE_NAMES.COLLECTION_PROGRESS,
      key,
    );
  }

  public async getProgressByActorAsync(
    actorKey: string,
  ): Promise<CollectionProgress[]> {
    if (this.dataStore.getAllByIndex) {
      return this.dataStore.getAllByIndex<CollectionProgress>(
        STORE_NAMES.COLLECTION_PROGRESS,
        'by_actorKey',
        actorKey,
      );
    }
    const all = await this.dataStore.getAll<CollectionProgress>(
      STORE_NAMES.COLLECTION_PROGRESS,
    );
    return all.filter((row) => row.actorKey === actorKey);
  }

  public async saveProgressAsync(
    record: CollectionProgress,
  ): Promise<CollectionProgress> {
    await this.dataStore.putRecord<CollectionProgress>(
      STORE_NAMES.COLLECTION_PROGRESS,
      record,
    );
    return record;
  }

  public async deleteProgressByCollectionIdAsync(
    collectionId: number,
  ): Promise<void> {
    const rows = this.dataStore.getAllByIndex
      ? await this.dataStore.getAllByIndex<CollectionProgress>(
          STORE_NAMES.COLLECTION_PROGRESS,
          'by_collectionId',
          collectionId,
        )
      : (
          await this.dataStore.getAll<CollectionProgress>(
            STORE_NAMES.COLLECTION_PROGRESS,
          )
        ).filter((row) => row.collectionId === collectionId);

    for (const row of rows) {
      await this.dataStore.deleteByKey(STORE_NAMES.COLLECTION_PROGRESS, row.key);
    }
  }
}
