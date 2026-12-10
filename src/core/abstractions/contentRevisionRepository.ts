import type { ContentRevision } from '../domain/revisions';

export interface IContentRevisionRepository {
  getByContentId(contentId: number): Promise<ContentRevision[]>;
  getById(revisionId: number): Promise<ContentRevision | null>;
  getLatestByContentId(contentId: number): Promise<ContentRevision | null>;
  countByContentId(contentId: number): Promise<number>;
  createRevision(revision: Omit<ContentRevision, 'id'>): Promise<ContentRevision>;
  deleteByIds(ids: number[]): Promise<void>;
}
