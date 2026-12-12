import type { ContentSubtitle } from '../domain/subtitles';

export interface IContentSubtitleRepository {
  getAllSubtitlesAsync(): Promise<ContentSubtitle[]>;
  getSubtitlesByContentIdAsync(contentId: number): Promise<ContentSubtitle[]>;
  getSubtitleByIdAsync(id: number): Promise<ContentSubtitle | null>;
  getSubtitleByContentAndLangAsync(
    contentId: number,
    languageCode: string,
  ): Promise<ContentSubtitle | null>;
  createSubtitleAsync(input: Omit<ContentSubtitle, 'id'>): Promise<ContentSubtitle>;
  updateSubtitleAsync(subtitle: ContentSubtitle): Promise<ContentSubtitle>;
  deleteSubtitleAsync(id: number): Promise<void>;
  deleteSubtitlesByContentIdAsync(contentId: number): Promise<void>;
}
