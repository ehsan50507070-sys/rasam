import type { OfflineContentPack, StudyEntry } from '../domain/study';

export interface IStudyRepository {
  getEntryById(id: number): Promise<StudyEntry | null>;
  createEntry(entry: Omit<StudyEntry, 'id'>): Promise<StudyEntry>;
  updateEntry(entry: StudyEntry): Promise<StudyEntry>;
  deleteEntry(id: number): Promise<boolean>;
  getEntriesByActorAndContent(
    actorKey: string,
    contentId: number,
  ): Promise<StudyEntry[]>;
  getEntriesByActor(actorKey: string): Promise<StudyEntry[]>;
  deleteEntriesByActor(actorKey: string): Promise<number>;

  getOfflinePackByContentId(
    contentId: number,
  ): Promise<OfflineContentPack | null>;
  getOfflinePackBySlug(slug: string): Promise<OfflineContentPack | null>;
  putOfflinePack(pack: OfflineContentPack): Promise<OfflineContentPack>;
  deleteOfflinePack(contentId: number): Promise<boolean>;
  getAllOfflinePacks(): Promise<OfflineContentPack[]>;
}
