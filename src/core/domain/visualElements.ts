export type AllowedVisualMimeType = 'image/png' | 'image/webp' | 'image/jpeg';

export type VisualDisplayMode = 'sticker' | 'banner';

export type VisualPlacementSlot =
  | 'mobile_drawer_top'
  | 'mobile_drawer_bottom'
  | 'viewport_floating_corner'
  | 'home_hero'
  | 'home_mid'
  | 'content_bank_header'
  | 'content_bank_filters'
  | 'content_bank_card_corner'
  | 'content_detail_header'
  | 'portals_header'
  | 'site_footer';

export const ALL_VISUAL_PLACEMENT_SLOTS: readonly VisualPlacementSlot[] = [
  'mobile_drawer_top',
  'mobile_drawer_bottom',
  'viewport_floating_corner',
  'home_hero',
  'home_mid',
  'content_bank_header',
  'content_bank_filters',
  'content_bank_card_corner',
  'content_detail_header',
  'portals_header',
  'site_footer',
] as const;

export type VisualAnchor = 'start' | 'center' | 'end';

export type VisualObjectFit = 'contain' | 'cover';

export type VisualAnimation = 'none' | 'gentle_float' | 'gentle_wave';

export type VisualDeviceScope = 'all' | 'mobile_only' | 'desktop_only';

export type VisualPageFilter =
  | 'all_public'
  | 'home'
  | 'content_bank'
  | 'content_detail'
  | 'portals';

export type VisualAgeScope = 'all' | 'child' | 'teen' | 'youth' | 'default_only';

export type VisualColorThemeScope = 'all' | 'light_only' | 'dark_only';

export interface VisualElementRecord {
  id: string;
  title: string;
  altText: string;
  mimeType: AllowedVisualMimeType;
  blob: Blob;
  width: number;
  height: number;
  sizeBytes: number;
  displayMode: VisualDisplayMode;
  slot: VisualPlacementSlot;
  anchor: VisualAnchor;
  sizePx: number;
  maxHeightPx: number;
  objectFit: VisualObjectFit;
  offsetX: number;
  offsetY: number;
  rotationDeg: number;
  opacity: number;
  animation: VisualAnimation;
  replaceDefaultIllustration: boolean;
  deviceScope: VisualDeviceScope;
  pageFilter: VisualPageFilter;
  ageScope: VisualAgeScope;
  colorThemeScope: VisualColorThemeScope;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export const VISUAL_ELEMENT_LIMITS = {
  MAX_COUNT: 40,
  MAX_TOTAL_BYTES: 15 * 1024 * 1024, // 15 MB total store quota guard
  MAX_RAW_FILE_BYTES: 3 * 1024 * 1024, // 3 MB per uploaded raw image
  MAX_STICKER_DIMENSION_PX: 512,
  MAX_BANNER_DIMENSION_PX: 1200,
  MIN_SIZE_PX: 32,
  MAX_SIZE_PX: 360,
  MIN_BANNER_HEIGHT_PX: 100,
  MAX_BANNER_HEIGHT_PX: 360,
  MIN_OFFSET_PX: 0,
  MAX_OFFSET_PX: 64,
  MIN_ROTATION_DEG: -15,
  MAX_ROTATION_DEG: 15,
  MIN_OPACITY: 0.2,
  MAX_OPACITY: 1.0,
  MOBILE_BREAKPOINT_PX: 768,
} as const;

export const SLOT_DEFAULT_SIZE_PX: Readonly<Record<VisualPlacementSlot, number>> = {
  mobile_drawer_top: 84,
  mobile_drawer_bottom: 110,
  viewport_floating_corner: 96,
  home_hero: 160,
  home_mid: 140,
  content_bank_header: 120,
  content_bank_filters: 112,
  content_bank_card_corner: 48,
  content_detail_header: 110,
  portals_header: 128,
  site_footer: 96,
};

export const SLOT_DEFAULT_MODE: Readonly<Record<VisualPlacementSlot, VisualDisplayMode>> = {
  mobile_drawer_top: 'sticker',
  mobile_drawer_bottom: 'sticker',
  viewport_floating_corner: 'sticker',
  home_hero: 'banner',
  home_mid: 'banner',
  content_bank_header: 'banner',
  content_bank_filters: 'sticker',
  content_bank_card_corner: 'sticker',
  content_detail_header: 'banner',
  portals_header: 'banner',
  site_footer: 'sticker',
};

export const SINGLE_CORNER_SLOTS: ReadonlySet<VisualPlacementSlot> = new Set([
  'content_bank_card_corner',
  'viewport_floating_corner',
]);
