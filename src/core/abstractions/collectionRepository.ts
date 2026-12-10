import type {
  Collection,
  CollectionItem,
  CollectionProgress,
} from '../domain/collections';

export interface ICollectionRepository {
  getAllCollectionsAsync(): Promise<Collection[]>;
  getCollectionByIdAsync(id: number): Promise<Collection | null>;
  getCollectionBySlugAsync(slug: string): Promise<Collection | null>;
  createCollectionAsync(record: Omit<Collection, 'id'>): Promise<Collection>;
  updateCollectionAsync(record: Collection): Promise<Collection>;
  deleteCollectionAsync(id: number): Promise<void>;

  getAllCollectionItemsAsync(): Promise<CollectionItem[]>;
  getItemsByCollectionIdAsync(collectionId: number): Promise<CollectionItem[]>;
  getItemsByContentIdAsync(contentId: number): Promise<CollectionItem[]>;
  replaceCollectionItemsAsync(
    collectionId: number,
    items: readonly Omit<CollectionItem, 'id' | 'collectionId'>[],
  ): Promise<CollectionItem[]>;
  deleteItemsByCollectionIdAsync(collectionId: number): Promise<void>;

  getProgressAsync(
    collectionId: number,
    actorKey: string,
  ): Promise<CollectionProgress | null>;
  getProgressByActorAsync(actorKey: string): Promise<CollectionProgress[]>;
  saveProgressAsync(record: CollectionProgress): Promise<CollectionProgress>;
  deleteProgressByCollectionIdAsync(collectionId: number): Promise<void>;
}
