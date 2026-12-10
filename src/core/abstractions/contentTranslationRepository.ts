import type { ContentTranslationLink } from '../domain/content';

export interface IContentTranslationRepository {
  getLinkByContentId(contentId: number): Promise<ContentTranslationLink | null>;
  getLinksByGroupKey(groupKey: string): Promise<ContentTranslationLink[]>;
  getAllLinks(): Promise<ContentTranslationLink[]>;
  createLink(link: Omit<ContentTranslationLink, 'id'>): Promise<ContentTranslationLink>;
  updateLink(link: ContentTranslationLink): Promise<void>;
  deleteLinkById(id: number): Promise<void>;
}
