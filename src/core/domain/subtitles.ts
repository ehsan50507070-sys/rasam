export type SubtitleDirection = 'rtl' | 'ltr';

export type SubtitleOriginalFormat = 'vtt' | 'srt' | 'pasted' | 'external';

export type SubtitleDetectedEncoding = 'utf-8' | 'windows-1256';

export interface StandardSubtitleLanguageOption {
  code: string;
  label: string;
  nativeLabel: string;
  direction: SubtitleDirection;
}

export const STANDARD_SUBTITLE_LANGUAGES: readonly StandardSubtitleLanguageOption[] = [
  { code: 'fa', label: 'فارسی', nativeLabel: 'فارسی', direction: 'rtl' },
  { code: 'en', label: 'انگلیسی', nativeLabel: 'English', direction: 'ltr' },
  { code: 'ar', label: 'عربی', nativeLabel: 'العربية', direction: 'rtl' },
  { code: 'fr', label: 'فرانسوی', nativeLabel: 'Français', direction: 'ltr' },
  { code: 'es', label: 'اسپانیایی', nativeLabel: 'Español', direction: 'ltr' },
  { code: 'tr', label: 'ترکی', nativeLabel: 'Türkçe', direction: 'ltr' },
  { code: 'ur', label: 'اردو', nativeLabel: 'اردو', direction: 'rtl' },
  { code: 'ru', label: 'روسی', nativeLabel: 'Русский', direction: 'ltr' },
] as const;

export const MAX_SUBTITLE_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Persistent multilingual subtitle record stored directly in IndexedDB (`contentSubtitles`)
 * with full UTF-8 WebVTT text so clips have zero external-link fragility and 100% backup survival.
 */
export interface ContentSubtitle {
  id: number;
  contentId: number;
  /** Normalized BCP-47 / ISO-639 language code (e.g. 'fa', 'en', 'ar', 'fr', 'es', 'tr', 'ur', 'ru' or custom) */
  languageCode: string;
  /** Human-readable track label displayed in the player and admin UI */
  label: string;
  /** Text direction ('rtl' for fa/ar/ur/he, 'ltr' otherwise) */
  direction: SubtitleDirection;
  /** At most one subtitle per contentId can be true */
  isDefault: boolean;
  /** Full sanitized WebVTT UTF-8 text (may be empty string only for legacy external-URL-only records) */
  vttContent: string;
  /** Count of valid cues in vttContent */
  cueCount: number;
  /** How this subtitle was originally provided */
  originalFormat: SubtitleOriginalFormat;
  /** Optional legacy external URL for backward compatibility */
  externalUrl?: string | null;
  /** Detected encoding when imported from an uploaded file */
  detectedEncoding?: SubtitleDetectedEncoding;
  /** Original uploaded filename (optional metadata for download/export) */
  originalFileName?: string | null;
  /** ISO 8601 UTC timestamp */
  updatedAt: string;
}

export interface UpsertContentSubtitleInput {
  id?: number;
  contentId: number;
  languageCode: string;
  label: string;
  isDefault?: boolean;
  vttContent: string;
  originalFormat: SubtitleOriginalFormat;
  externalUrl?: string | null;
  detectedEncoding?: SubtitleDetectedEncoding;
  originalFileName?: string | null;
}

export type SubtitleFontSizeOption = 'sm' | 'md' | 'lg';

export type SubtitleBackgroundMode = 'transparent' | 'hardsub';

export interface SubtitleAppearancePrefs {
  fontSize: SubtitleFontSizeOption;
  backgroundMode: SubtitleBackgroundMode;
}

export const DEFAULT_SUBTITLE_APPEARANCE_PREFS: SubtitleAppearancePrefs = {
  fontSize: 'md',
  backgroundMode: 'transparent',
};
