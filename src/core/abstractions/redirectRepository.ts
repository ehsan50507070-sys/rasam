import type { ContentRedirect } from '../domain/redirects';

export interface IContentRedirectRepository {
  getAllRedirectsAsync(): Promise<ContentRedirect[]>;
  getRedirectByIdAsync(id: string): Promise<ContentRedirect | null>;
  getRedirectBySourceContentIdAsync(sourceContentId: string): Promise<ContentRedirect | null>;
  getRedirectBySourceSlugAsync(sourceSlug: string): Promise<ContentRedirect | null>;
  getRedirectsByTargetContentIdAsync(targetContentId: string): Promise<ContentRedirect[]>;
  saveRedirectAsync(redirect: ContentRedirect): Promise<ContentRedirect>;
  deleteRedirectAsync(id: string): Promise<void>;
  deleteRedirectsBySourceContentIdAsync(sourceContentId: string): Promise<number>;
}
