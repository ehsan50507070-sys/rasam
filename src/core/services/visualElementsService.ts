import type { IClock } from '../abstractions/IClock';
import type { ILogger } from '../abstractions/ILogger';
import type { IVisualElementsRepository } from '../abstractions/visualElementsRepository';
import type { AppUser } from '../domain/auth';
import {
  ALL_VISUAL_PLACEMENT_SLOTS,
  SINGLE_CORNER_SLOTS,
  SLOT_DEFAULT_MODE,
  SLOT_DEFAULT_SIZE_PX,
  VISUAL_ELEMENT_LIMITS,
  type AllowedVisualMimeType,
  type VisualAgeScope,
  type VisualAnchor,
  type VisualAnimation,
  type VisualColorThemeScope,
  type VisualDeviceScope,
  type VisualDisplayMode,
  type VisualElementRecord,
  type VisualObjectFit,
  type VisualPageFilter,
  type VisualPlacementSlot,
} from '../domain/visualElements';
import type { AgeThemeRouteScope, AgeVisualTheme } from './ageThemeService';
import type { PermissionPolicyService } from './permissionPolicyService';

export interface VisualMatchContext {
  routeScope: AgeThemeRouteScope;
  slot: VisualPlacementSlot;
  pageFilter: VisualPageFilter;
  viewportWidth: number;
  activeAgeTheme: AgeVisualTheme;
  isDarkTheme: boolean;
}

export interface VisualQuotaUsage {
  count: number;
  maxCount: number;
  totalBytes: number;
  maxTotalBytes: number;
  percentBytes: number;
}

export interface VisualElementMutationInput {
  title: string;
  altText?: string;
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
  sortOrder?: number;
}

export interface VisualElementUploadValidationResult {
  ok: boolean;
  errorCode?:
    | 'FILE_TOO_LARGE'
    | 'SVG_FORBIDDEN'
    | 'INVALID_MAGIC_BYTES'
    | 'EMPTY_FILE';
  detectedMimeType?: AllowedVisualMimeType;
}

export interface VisualElementServiceResult<T = VisualElementRecord> {
  ok: boolean;
  statusCode: number;
  errorCode?: string;
  data?: T;
}

/**
 * Inspects binary Magic Bytes to verify PNG, WebP, or JPEG.
 * Strictly rejects SVG XML/text payloads even if spoofed with `.png` extension & `image/png` MIME.
 */
export function detectImageMimeFromMagicBytes(
  bytes: Uint8Array,
): AllowedVisualMimeType | null {
  if (bytes.byteLength < 12) {
    return null;
  }

  // Reject any XML/SVG text header upfront
  const headText = new TextDecoder('utf-8', { fatal: false })
    .decode(bytes.subarray(0, Math.min(256, bytes.byteLength)))
    .trimStart()
    .toLowerCase();
  if (
    headText.startsWith('<svg') ||
    headText.startsWith('<?xml') ||
    headText.includes('<svg')
  ) {
    return null;
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: RIFF .... WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  return null;
}

export async function validateUploadedVisualBytesAsync(params: {
  bytes: Uint8Array;
  fileName?: string;
  claimedMimeType?: string;
}): Promise<VisualElementUploadValidationResult> {
  const { bytes, fileName = '', claimedMimeType = '' } = params;
  if (!bytes || bytes.byteLength === 0) {
    return { ok: false, errorCode: 'EMPTY_FILE' };
  }

  if (bytes.byteLength > VISUAL_ELEMENT_LIMITS.MAX_RAW_FILE_BYTES) {
    return { ok: false, errorCode: 'FILE_TOO_LARGE' };
  }

  const lowerClaimed = claimedMimeType.trim().toLowerCase();
  const lowerName = fileName.trim().toLowerCase();
  if (lowerClaimed.includes('svg') || lowerName.endsWith('.svg')) {
    return { ok: false, errorCode: 'SVG_FORBIDDEN' };
  }

  const headPreview = new TextDecoder('utf-8', { fatal: false })
    .decode(bytes.subarray(0, Math.min(256, bytes.byteLength)))
    .trimStart()
    .toLowerCase();
  if (
    headPreview.startsWith('<svg') ||
    headPreview.startsWith('<?xml') ||
    headPreview.includes('<svg')
  ) {
    return { ok: false, errorCode: 'SVG_FORBIDDEN' };
  }

  const detected = detectImageMimeFromMagicBytes(bytes);
  if (!detected) {
    return { ok: false, errorCode: 'INVALID_MAGIC_BYTES' };
  }

  return { ok: true, detectedMimeType: detected };
}

export function validateVisualElementGeometry(input: {
  slot: string;
  displayMode: string;
  sizePx: number;
  maxHeightPx: number;
  offsetX: number;
  offsetY: number;
  rotationDeg: number;
  opacity: number;
}): { ok: boolean; errorCode?: string } {
  if (!ALL_VISUAL_PLACEMENT_SLOTS.includes(input.slot as VisualPlacementSlot)) {
    return { ok: false, errorCode: 'INVALID_SLOT' };
  }
  if (input.displayMode !== 'sticker' && input.displayMode !== 'banner') {
    return { ok: false, errorCode: 'INVALID_DISPLAY_MODE' };
  }
  if (
    !Number.isFinite(input.sizePx) ||
    input.sizePx < VISUAL_ELEMENT_LIMITS.MIN_SIZE_PX ||
    input.sizePx > VISUAL_ELEMENT_LIMITS.MAX_SIZE_PX
  ) {
    return { ok: false, errorCode: 'INVALID_SIZE_PX' };
  }
  if (
    !Number.isFinite(input.maxHeightPx) ||
    input.maxHeightPx < VISUAL_ELEMENT_LIMITS.MIN_BANNER_HEIGHT_PX ||
    input.maxHeightPx > VISUAL_ELEMENT_LIMITS.MAX_BANNER_HEIGHT_PX
  ) {
    return { ok: false, errorCode: 'INVALID_MAX_HEIGHT_PX' };
  }
  if (
    !Number.isFinite(input.offsetX) ||
    input.offsetX < VISUAL_ELEMENT_LIMITS.MIN_OFFSET_PX ||
    input.offsetX > VISUAL_ELEMENT_LIMITS.MAX_OFFSET_PX ||
    !Number.isFinite(input.offsetY) ||
    input.offsetY < VISUAL_ELEMENT_LIMITS.MIN_OFFSET_PX ||
    input.offsetY > VISUAL_ELEMENT_LIMITS.MAX_OFFSET_PX
  ) {
    return { ok: false, errorCode: 'INVALID_OFFSET' };
  }
  if (
    !Number.isFinite(input.rotationDeg) ||
    input.rotationDeg < VISUAL_ELEMENT_LIMITS.MIN_ROTATION_DEG ||
    input.rotationDeg > VISUAL_ELEMENT_LIMITS.MAX_ROTATION_DEG
  ) {
    return { ok: false, errorCode: 'INVALID_ROTATION' };
  }
  if (
    !Number.isFinite(input.opacity) ||
    input.opacity < VISUAL_ELEMENT_LIMITS.MIN_OPACITY ||
    input.opacity > VISUAL_ELEMENT_LIMITS.MAX_OPACITY
  ) {
    return { ok: false, errorCode: 'INVALID_OPACITY' };
  }
  return { ok: true };
}

/**
 * Maps a HashRouter path to a canonical VisualPageFilter page key.
 */
export function resolvePublicPageFilterKey(rawHashRoute: string): VisualPageFilter {
  const clean = String(rawHashRoute ?? '')
    .replace(/^#/, '')
    .split('?')[0]
    .replace(/\/+$/, '')
    .toLowerCase();

  if (clean === '' || clean === '/') {
    return 'home';
  }
  if (clean === '/content' || clean === '/content-bank') {
    return 'content_bank';
  }
  if (
    clean.startsWith('/content/') ||
    clean.startsWith('/films/') ||
    clean.startsWith('/books/')
  ) {
    return 'content_detail';
  }
  if (clean === '/films' || clean === '/books' || clean === '/games') {
    return 'portals';
  }
  return 'all_public';
}

/**
 * Pure, deterministic matching engine for all 11 visual placement slots.
 * Strictly returns `[]` on any non-public routeScope (admin, health, setup, auth).
 */
export function getMatchingVisualElements(
  elements: readonly VisualElementRecord[],
  context: VisualMatchContext,
): VisualElementRecord[] {
  // Strict isolation: NEVER render public decorative characters in admin, health, setup, or auth
  if (context.routeScope !== 'public') {
    return [];
  }

  const isMobile = context.viewportWidth < VISUAL_ELEMENT_LIMITS.MOBILE_BREAKPOINT_PX;

  const matched = elements
    .filter((el) => {
      if (!el.isActive) {
        return false;
      }
      if (el.slot !== context.slot) {
        return false;
      }
      if (el.deviceScope === 'mobile_only' && !isMobile) {
        return false;
      }
      if (el.deviceScope === 'desktop_only' && isMobile) {
        return false;
      }
      if (el.pageFilter !== 'all_public' && el.pageFilter !== context.pageFilter) {
        return false;
      }
      if (el.ageScope === 'default_only') {
        if (context.activeAgeTheme !== 'default') {
          return false;
        }
      } else if (el.ageScope !== 'all' && el.ageScope !== context.activeAgeTheme) {
        return false;
      }
      if (el.colorThemeScope === 'light_only' && context.isDarkTheme) {
        return false;
      }
      if (el.colorThemeScope === 'dark_only' && !context.isDarkTheme) {
        return false;
      }
      return true;
    })
    .sort(
      (a, b) =>
        a.sortOrder - b.sortOrder ||
        a.createdAt.localeCompare(b.createdAt) ||
        a.id.localeCompare(b.id),
    );

  // Prevent accidental overlap clutter in single-corner slots (keep top priority by sortOrder)
  if (SINGLE_CORNER_SLOTS.has(context.slot) && matched.length > 1) {
    return [matched[0]];
  }

  return matched;
}

/**
 * Browser canvas optimizer preserving full Alpha channel for stickers (<=512px) and banners (<=1200px).
 * Safely falls back to the already Magic-Bytes-validated Blob in headless Node environments.
 */
export async function optimizeVisualElementBlobAsync(params: {
  bytes: Uint8Array;
  detectedMimeType: AllowedVisualMimeType;
  displayMode: VisualDisplayMode;
}): Promise<{
  blob: Blob;
  mimeType: AllowedVisualMimeType;
  width: number;
  height: number;
  sizeBytes: number;
}> {
  const { bytes, detectedMimeType, displayMode } = params;
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const rawBlob = new Blob([copy.buffer], { type: detectedMimeType });

  if (
    typeof document === 'undefined' ||
    typeof Image === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return {
      blob: rawBlob,
      mimeType: detectedMimeType,
      width: displayMode === 'banner' ? 1200 : 256,
      height: displayMode === 'banner' ? 320 : 256,
      sizeBytes: rawBlob.size,
    };
  }

  const maxDim =
    displayMode === 'banner'
      ? VISUAL_ELEMENT_LIMITS.MAX_BANNER_DIMENSION_PX
      : VISUAL_ELEMENT_LIMITS.MAX_STICKER_DIMENSION_PX;

  const objectUrl = URL.createObjectURL(rawBlob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('IMAGE_DECODE_FAILED'));
      el.src = objectUrl;
    });

    const naturalW = Math.max(1, img.naturalWidth || 256);
    const naturalH = Math.max(1, img.naturalHeight || 256);
    const scale = Math.min(1, maxDim / Math.max(naturalW, naturalH));
    const targetW = Math.max(1, Math.round(naturalW * scale));
    const targetH = Math.max(1, Math.round(naturalH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        blob: rawBlob,
        mimeType: detectedMimeType,
        width: naturalW,
        height: naturalH,
        sizeBytes: rawBlob.size,
      };
    }

    // Clear transparent canvas before drawing to guarantee alpha preservation
    ctx.clearRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const preferredMime: AllowedVisualMimeType =
      detectedMimeType === 'image/jpeg' ? 'image/jpeg' : 'image/webp';

    const encodedBlob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(
        (b) => resolve(b),
        preferredMime,
        preferredMime === 'image/jpeg' ? 0.88 : 0.9,
      );
    });

    // If WebP encoding isn't supported by browser, fall back to PNG for alpha preservation
    let finalBlob = encodedBlob;
    let finalMime: AllowedVisualMimeType = preferredMime;
    if (!finalBlob || (preferredMime === 'image/webp' && finalBlob.type !== 'image/webp')) {
      finalMime = detectedMimeType === 'image/jpeg' ? 'image/jpeg' : 'image/png';
      finalBlob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob((b) => resolve(b), finalMime, 0.9);
      });
    }

    if (!finalBlob) {
      return {
        blob: rawBlob,
        mimeType: detectedMimeType,
        width: naturalW,
        height: naturalH,
        sizeBytes: rawBlob.size,
      };
    }

    // Keep whichever is smaller when dimensions did not shrink
    if (scale === 1 && rawBlob.size <= finalBlob.size) {
      return {
        blob: rawBlob,
        mimeType: detectedMimeType,
        width: naturalW,
        height: naturalH,
        sizeBytes: rawBlob.size,
      };
    }

    return {
      blob: finalBlob,
      mimeType: finalMime,
      width: targetW,
      height: targetH,
      sizeBytes: finalBlob.size,
    };
  } catch {
    return {
      blob: rawBlob,
      mimeType: detectedMimeType,
      width: displayMode === 'banner' ? 1200 : 256,
      height: displayMode === 'banner' ? 320 : 256,
      sizeBytes: rawBlob.size,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function buildDefaultVisualElementForm(
  slot: VisualPlacementSlot = 'mobile_drawer_bottom',
): VisualElementMutationInput {
  const mode = SLOT_DEFAULT_MODE[slot];
  return {
    title: '',
    altText: '',
    displayMode: mode,
    slot,
    anchor: slot === 'mobile_drawer_bottom' || slot === 'viewport_floating_corner' ? 'end' : 'center',
    sizePx: SLOT_DEFAULT_SIZE_PX[slot],
    maxHeightPx: 180,
    objectFit: 'contain',
    offsetX: 12,
    offsetY: 8,
    rotationDeg: 0,
    opacity: 1,
    animation: 'none',
    replaceDefaultIllustration: false,
    deviceScope:
      slot === 'mobile_drawer_top' || slot === 'mobile_drawer_bottom'
        ? 'mobile_only'
        : 'all',
    pageFilter: 'all_public',
    ageScope: 'all',
    colorThemeScope: 'all',
    isActive: true,
  };
}

function generateVisualElementId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `ve_${crypto.randomUUID()}`;
  }
  return `ve_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export class VisualElementsService {
  private readonly repository: IVisualElementsRepository;
  private readonly policyService: PermissionPolicyService;
  private readonly clock: IClock;
  private readonly logger: ILogger;

  constructor(params: {
    repository: IVisualElementsRepository;
    policyService: PermissionPolicyService;
    clock: IClock;
    logger: ILogger;
  }) {
    this.repository = params.repository;
    this.policyService = params.policyService;
    this.clock = params.clock;
    this.logger = params.logger;
  }

  private async canManageVisualElementsAsync(actor: AppUser | null): Promise<boolean> {
    if (!actor || !actor.isActive) {
      return false;
    }
    const authz = await this.policyService.authorizeAnyPermission(
      actor,
      ['settings.manage', 'layout.manage'],
      '/admin/settings/visual-elements',
      { logDenied: false },
    );
    return authz.allowed;
  }

  public async listAllPublicAsync(): Promise<VisualElementRecord[]> {
    return this.repository.getAllAsync();
  }

  public async getMatchingForContextAsync(
    context: VisualMatchContext,
  ): Promise<VisualElementRecord[]> {
    if (context.routeScope !== 'public') {
      return [];
    }
    const all = await this.repository.getAllAsync();
    return getMatchingVisualElements(all, context);
  }

  public async getQuotaUsageAsync(): Promise<VisualQuotaUsage> {
    const all = await this.repository.getAllAsync();
    const totalBytes = all.reduce((sum, item) => sum + (item.sizeBytes || 0), 0);
    const percentBytes = Math.min(
      100,
      Math.round((totalBytes / VISUAL_ELEMENT_LIMITS.MAX_TOTAL_BYTES) * 100),
    );
    return {
      count: all.length,
      maxCount: VISUAL_ELEMENT_LIMITS.MAX_COUNT,
      totalBytes,
      maxTotalBytes: VISUAL_ELEMENT_LIMITS.MAX_TOTAL_BYTES,
      percentBytes,
    };
  }

  public async createElementAsync(
    actor: AppUser | null,
    input: VisualElementMutationInput,
    upload: { bytes: Uint8Array; fileName?: string; claimedMimeType?: string },
  ): Promise<VisualElementServiceResult> {
    if (!(await this.canManageVisualElementsAsync(actor))) {
      return { ok: false, statusCode: 403, errorCode: 'FORBIDDEN' };
    }

    const title = input.title.trim();
    if (title.length < 2 || title.length > 120) {
      return { ok: false, statusCode: 400, errorCode: 'INVALID_TITLE' };
    }

    const geom = validateVisualElementGeometry(input);
    if (!geom.ok) {
      return { ok: false, statusCode: 400, errorCode: geom.errorCode };
    }

    const uploadCheck = await validateUploadedVisualBytesAsync(upload);
    if (!uploadCheck.ok || !uploadCheck.detectedMimeType) {
      return { ok: false, statusCode: 400, errorCode: uploadCheck.errorCode };
    }

    const existing = await this.repository.getAllAsync();
    if (existing.length >= VISUAL_ELEMENT_LIMITS.MAX_COUNT) {
      return { ok: false, statusCode: 409, errorCode: 'QUOTA_COUNT_EXCEEDED' };
    }

    const optimized = await optimizeVisualElementBlobAsync({
      bytes: upload.bytes,
      detectedMimeType: uploadCheck.detectedMimeType,
      displayMode: input.displayMode,
    });

    const currentBytes = existing.reduce((sum, item) => sum + (item.sizeBytes || 0), 0);
    if (currentBytes + optimized.sizeBytes > VISUAL_ELEMENT_LIMITS.MAX_TOTAL_BYTES) {
      return { ok: false, statusCode: 409, errorCode: 'QUOTA_BYTES_EXCEEDED' };
    }

    const nowIso = this.clock.nowUtcIso();
    const maxSort = existing.reduce((m, item) => Math.max(m, item.sortOrder), 0);
    const record: VisualElementRecord = {
      id: generateVisualElementId(),
      title,
      altText: (input.altText ?? '').trim().slice(0, 180),
      mimeType: optimized.mimeType,
      blob: optimized.blob,
      width: optimized.width,
      height: optimized.height,
      sizeBytes: optimized.sizeBytes,
      displayMode: input.displayMode,
      slot: input.slot,
      anchor: input.anchor,
      sizePx: Math.round(input.sizePx),
      maxHeightPx: Math.round(input.maxHeightPx),
      objectFit: input.objectFit,
      offsetX: Math.round(input.offsetX),
      offsetY: Math.round(input.offsetY),
      rotationDeg: Math.round(input.rotationDeg),
      opacity: Number(input.opacity.toFixed(2)),
      animation: input.animation,
      replaceDefaultIllustration: Boolean(input.replaceDefaultIllustration),
      deviceScope: input.deviceScope,
      pageFilter: input.pageFilter,
      ageScope: input.ageScope,
      colorThemeScope: input.colorThemeScope,
      isActive: Boolean(input.isActive),
      sortOrder: typeof input.sortOrder === 'number' ? input.sortOrder : maxSort + 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const saved = await this.repository.saveAsync(record);
    this.logger.info('VISUAL_ELEMENT_CREATED', {
      id: saved.id,
      slot: saved.slot,
      sizeBytes: saved.sizeBytes,
      actorId: actor?.id,
    });
    return { ok: true, statusCode: 201, data: saved };
  }

  public async updateElementAsync(
    actor: AppUser | null,
    id: string,
    input: VisualElementMutationInput,
    newUpload?: { bytes: Uint8Array; fileName?: string; claimedMimeType?: string } | null,
  ): Promise<VisualElementServiceResult> {
    if (!(await this.canManageVisualElementsAsync(actor))) {
      return { ok: false, statusCode: 403, errorCode: 'FORBIDDEN' };
    }

    const existing = await this.repository.getByIdAsync(id);
    if (!existing) {
      return { ok: false, statusCode: 404, errorCode: 'NOT_FOUND' };
    }

    const title = input.title.trim();
    if (title.length < 2 || title.length > 120) {
      return { ok: false, statusCode: 400, errorCode: 'INVALID_TITLE' };
    }

    const geom = validateVisualElementGeometry(input);
    if (!geom.ok) {
      return { ok: false, statusCode: 400, errorCode: geom.errorCode };
    }

    let blob = existing.blob;
    let mimeType = existing.mimeType;
    let width = existing.width;
    let height = existing.height;
    let sizeBytes = existing.sizeBytes;

    if (newUpload) {
      const uploadCheck = await validateUploadedVisualBytesAsync(newUpload);
      if (!uploadCheck.ok || !uploadCheck.detectedMimeType) {
        return { ok: false, statusCode: 400, errorCode: uploadCheck.errorCode };
      }

      const optimized = await optimizeVisualElementBlobAsync({
        bytes: newUpload.bytes,
        detectedMimeType: uploadCheck.detectedMimeType,
        displayMode: input.displayMode,
      });

      const all = await this.repository.getAllAsync();
      const otherBytes = all
        .filter((item) => item.id !== id)
        .reduce((sum, item) => sum + (item.sizeBytes || 0), 0);
      if (otherBytes + optimized.sizeBytes > VISUAL_ELEMENT_LIMITS.MAX_TOTAL_BYTES) {
        return { ok: false, statusCode: 409, errorCode: 'QUOTA_BYTES_EXCEEDED' };
      }

      blob = optimized.blob;
      mimeType = optimized.mimeType;
      width = optimized.width;
      height = optimized.height;
      sizeBytes = optimized.sizeBytes;
    }

    const updated: VisualElementRecord = {
      ...existing,
      title,
      altText: (input.altText ?? '').trim().slice(0, 180),
      blob,
      mimeType,
      width,
      height,
      sizeBytes,
      displayMode: input.displayMode,
      slot: input.slot,
      anchor: input.anchor,
      sizePx: Math.round(input.sizePx),
      maxHeightPx: Math.round(input.maxHeightPx),
      objectFit: input.objectFit,
      offsetX: Math.round(input.offsetX),
      offsetY: Math.round(input.offsetY),
      rotationDeg: Math.round(input.rotationDeg),
      opacity: Number(input.opacity.toFixed(2)),
      animation: input.animation,
      replaceDefaultIllustration: Boolean(input.replaceDefaultIllustration),
      deviceScope: input.deviceScope,
      pageFilter: input.pageFilter,
      ageScope: input.ageScope,
      colorThemeScope: input.colorThemeScope,
      isActive: Boolean(input.isActive),
      sortOrder: typeof input.sortOrder === 'number' ? input.sortOrder : existing.sortOrder,
      updatedAt: this.clock.nowUtcIso(),
    };

    const saved = await this.repository.saveAsync(updated);
    this.logger.info('VISUAL_ELEMENT_UPDATED', { id: saved.id, slot: saved.slot, actorId: actor?.id });
    return { ok: true, statusCode: 200, data: saved };
  }

  public async toggleActiveAsync(
    actor: AppUser | null,
    id: string,
    isActive: boolean,
  ): Promise<VisualElementServiceResult> {
    if (!(await this.canManageVisualElementsAsync(actor))) {
      return { ok: false, statusCode: 403, errorCode: 'FORBIDDEN' };
    }
    const existing = await this.repository.getByIdAsync(id);
    if (!existing) {
      return { ok: false, statusCode: 404, errorCode: 'NOT_FOUND' };
    }
    const saved = await this.repository.saveAsync({
      ...existing,
      isActive,
      updatedAt: this.clock.nowUtcIso(),
    });
    return { ok: true, statusCode: 200, data: saved };
  }

  public async reorderElementAsync(
    actor: AppUser | null,
    id: string,
    direction: 'up' | 'down',
  ): Promise<VisualElementServiceResult<VisualElementRecord[]>> {
    if (!(await this.canManageVisualElementsAsync(actor))) {
      return { ok: false, statusCode: 403, errorCode: 'FORBIDDEN' };
    }
    const all = await this.repository.getAllAsync();
    const idx = all.findIndex((item) => item.id === id);
    if (idx === -1) {
      return { ok: false, statusCode: 404, errorCode: 'NOT_FOUND' };
    }
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= all.length) {
      return { ok: true, statusCode: 200, data: all };
    }
    const next = [...all];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);

    const nowIso = this.clock.nowUtcIso();
    const updatedList: VisualElementRecord[] = [];
    for (let i = 0; i < next.length; i += 1) {
      const item = next[i];
      const nextSort = i + 1;
      if (item.sortOrder !== nextSort) {
        const saved = await this.repository.saveAsync({
          ...item,
          sortOrder: nextSort,
          updatedAt: nowIso,
        });
        updatedList.push(saved);
      } else {
        updatedList.push(item);
      }
    }
    return { ok: true, statusCode: 200, data: updatedList };
  }

  public async deleteElementAsync(
    actor: AppUser | null,
    id: string,
  ): Promise<VisualElementServiceResult<null>> {
    if (!(await this.canManageVisualElementsAsync(actor))) {
      return { ok: false, statusCode: 403, errorCode: 'FORBIDDEN' };
    }
    const existing = await this.repository.getByIdAsync(id);
    if (!existing) {
      return { ok: false, statusCode: 404, errorCode: 'NOT_FOUND' };
    }
    await this.repository.deleteAsync(id);
    this.logger.info('VISUAL_ELEMENT_DELETED', { id, actorId: actor?.id });
    return { ok: true, statusCode: 200, data: null };
  }
}
