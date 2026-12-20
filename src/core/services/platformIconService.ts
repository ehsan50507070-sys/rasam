import { detectImageMimeFromMagicBytes } from './visualElementsService';

/** Maximum raw uploaded icon file size before canvas downscaling (200 KB) */
export const CUSTOM_ICON_MAX_RAW_BYTES = 200 * 1024;
/** Maximum downscaled width/height in pixels for custom channel icons */
export const CUSTOM_ICON_MAX_DIMENSION = 96;
/** Maximum allowed base64 data URL length stored in siteSettings JSON */
export const CUSTOM_ICON_MAX_DATA_URL_LENGTH = 90_000;

export const ALLOWED_CUSTOM_ICON_MIMES = [
  'image/png',
  'image/webp',
  'image/jpeg',
] as const;

export type AllowedCustomIconMime = (typeof ALLOWED_CUSTOM_ICON_MIMES)[number];

export interface CustomIconValidationResult {
  valid: boolean;
  detectedMime?: AllowedCustomIconMime;
  errorCode?:
    | 'EMPTY_FILE'
    | 'SVG_FORBIDDEN'
    | 'FILE_TOO_LARGE'
    | 'INVALID_IMAGE_MAGIC_BYTES'
    | 'INVALID_DATA_URL';
  messageKey?: string;
}

const SAFE_ICON_DATA_URL_REGEX =
  /^data:(image\/(?:png|webp|jpeg));base64,([A-Za-z0-9+/=]+)$/;

function looksLikeSvgOrXmlBytes(bytes: Uint8Array): boolean {
  const sampleLen = Math.min(bytes.length, 512);
  let text = '';
  for (let i = 0; i < sampleLen; i += 1) {
    text += String.fromCharCode(bytes[i]);
  }
  const lower = text.trimStart().toLowerCase();
  return (
    lower.includes('<svg') ||
    lower.includes('<!doctype svg') ||
    lower.startsWith('<?xml') ||
    lower.includes('<script')
  );
}

function decodeBase64ToBytes(base64: string): Uint8Array | null {
  try {
    if (typeof atob === 'function') {
      const binary = atob(base64);
      const out = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        out[i] = binary.charCodeAt(i);
      }
      return out;
    }
    if (typeof Buffer !== 'undefined') {
      return new Uint8Array(Buffer.from(base64, 'base64'));
    }
    return null;
  } catch {
    return null;
  }
}

export function encodeBytesToBase64(bytes: Uint8Array): string {
  if (typeof btoa === 'function') {
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      const slice = bytes.subarray(i, i + chunkSize);
      binary += String.fromCharCode(...slice);
    }
    return btoa(binary);
  }
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  return '';
}

/**
 * Strictly validates uploaded custom icon binary bytes via Magic Bytes.
 * Blocks .svg/.svgz extensions and SVG/XML payloads (even disguised as .png).
 * Allows ONLY genuine PNG, WebP, or JPEG up to CUSTOM_ICON_MAX_RAW_BYTES (200 KB).
 */
export function validateCustomPlatformIconBytes(
  bytes: Uint8Array,
  originalFileName: string,
): CustomIconValidationResult {
  const lowerName = (originalFileName ?? '').trim().toLowerCase();
  if (lowerName.endsWith('.svg') || lowerName.endsWith('.svgz')) {
    return {
      valid: false,
      errorCode: 'SVG_FORBIDDEN',
      messageKey: 'admin.platformIcon.error.svgForbidden',
    };
  }

  if (!bytes || bytes.byteLength === 0) {
    return {
      valid: false,
      errorCode: 'EMPTY_FILE',
      messageKey: 'admin.platformIcon.error.invalidImage',
    };
  }

  if (looksLikeSvgOrXmlBytes(bytes)) {
    return {
      valid: false,
      errorCode: 'SVG_FORBIDDEN',
      messageKey: 'admin.platformIcon.error.svgForbidden',
    };
  }

  if (bytes.byteLength > CUSTOM_ICON_MAX_RAW_BYTES) {
    return {
      valid: false,
      errorCode: 'FILE_TOO_LARGE',
      messageKey: 'admin.platformIcon.error.tooLarge',
    };
  }

  const detectedMime = detectImageMimeFromMagicBytes(bytes);
  if (!detectedMime) {
    return {
      valid: false,
      errorCode: 'INVALID_IMAGE_MAGIC_BYTES',
      messageKey: 'admin.platformIcon.error.invalidImage',
    };
  }

  return {
    valid: true,
    detectedMime,
  };
}

/**
 * Validates a stored or submitted `customIconDataUrl` string.
 * Enforces `data:image/(png|webp|jpeg);base64,...`, rejects SVG data URLs,
 * enforces size cap, and verifies decoded Magic Bytes match the declared MIME.
 */
export function validateCustomIconDataUrl(raw: unknown): {
  valid: boolean;
  normalized?: string;
} {
  if (raw === undefined || raw === null || raw === '') {
    return { valid: true, normalized: undefined };
  }
  if (typeof raw !== 'string') {
    return { valid: false };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: true, normalized: undefined };
  }
  if (trimmed.length > CUSTOM_ICON_MAX_DATA_URL_LENGTH) {
    return { valid: false };
  }

  const match = SAFE_ICON_DATA_URL_REGEX.exec(trimmed);
  if (!match) {
    return { valid: false };
  }

  const declaredMime = match[1] as AllowedCustomIconMime;
  const base64Payload = match[2];
  // Decode only the header slice (first 64 base64 chars -> 48 bytes) for fast Magic Bytes verification
  const headerSlice = base64Payload.slice(0, Math.min(base64Payload.length, 64));
  const paddedLength = Math.floor(headerSlice.length / 4) * 4;
  if (paddedLength < 16) {
    return { valid: false };
  }
  const headerBytes = decodeBase64ToBytes(headerSlice.slice(0, paddedLength));
  if (!headerBytes || looksLikeSvgOrXmlBytes(headerBytes)) {
    return { valid: false };
  }
  const detectedMime = detectImageMimeFromMagicBytes(headerBytes);
  if (!detectedMime || detectedMime !== declaredMime) {
    return { valid: false };
  }

  return { valid: true, normalized: trimmed };
}

/**
 * Browser-side helper: validates a File with Magic Bytes, optionally downscales
 * to <= 96x96 on an offscreen Canvas preserving transparency, and returns a
 * safe CSP-compatible `data:image/(png|webp|jpeg);base64,...` URL.
 */
export async function processCustomPlatformIconFileAsync(file: File): Promise<{
  ok: boolean;
  dataUrl?: string;
  errorCode?: CustomIconValidationResult['errorCode'];
  messageKey?: string;
}> {
  const rawBuffer = await file.arrayBuffer();
  const rawBytes = new Uint8Array(rawBuffer);
  const check = validateCustomPlatformIconBytes(rawBytes, file.name);
  if (!check.valid || !check.detectedMime) {
    return {
      ok: false,
      errorCode: check.errorCode,
      messageKey: check.messageKey ?? 'admin.platformIcon.error.invalidImage',
    };
  }

  const rawDataUrl = `data:${check.detectedMime};base64,${encodeBytesToBase64(rawBytes)}`;

  // Downscale gently via Canvas in browser environments to keep JSON lightweight (<= 96x96)
  if (
    typeof document !== 'undefined' &&
    typeof Image !== 'undefined' &&
    typeof URL !== 'undefined' &&
    typeof URL.createObjectURL === 'function'
  ) {
    try {
      const blob = new Blob([rawBytes], { type: check.detectedMime });
      const objectUrl = URL.createObjectURL(blob);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('IMAGE_DECODE_FAILED'));
          el.src = objectUrl;
        });

        const maxDim = CUSTOM_ICON_MAX_DIMENSION;
        const width = img.naturalWidth || maxDim;
        const height = img.naturalHeight || maxDim;
        const scale = Math.min(1, maxDim / Math.max(width, height));
        const targetW = Math.max(1, Math.round(width * scale));
        const targetH = Math.max(1, Math.round(height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, targetW, targetH);
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const outputMime: AllowedCustomIconMime =
            check.detectedMime === 'image/jpeg' ? 'image/jpeg' : 'image/png';
          const candidateUrl =
            outputMime === 'image/jpeg'
              ? canvas.toDataURL('image/jpeg', 0.88)
              : canvas.toDataURL('image/png');
          const validatedCandidate = validateCustomIconDataUrl(candidateUrl);
          if (validatedCandidate.valid && validatedCandidate.normalized) {
            return { ok: true, dataUrl: validatedCandidate.normalized };
          }
        }
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    } catch {
      // Fall back to validated raw data URL below
    }
  }

  const fallbackValidation = validateCustomIconDataUrl(rawDataUrl);
  if (!fallbackValidation.valid || !fallbackValidation.normalized) {
    return {
      ok: false,
      errorCode: 'FILE_TOO_LARGE',
      messageKey: 'admin.platformIcon.error.tooLarge',
    };
  }
  return { ok: true, dataUrl: fallbackValidation.normalized };
}
