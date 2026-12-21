import { encodeBytesToBase64 } from './platformIconService';
import { detectImageMimeFromMagicBytes } from './visualElementsService';

/** Maximum raw uploaded store item image file size before downscaling (512 KB) */
export const CLUB_STORE_IMAGE_MAX_RAW_BYTES = 512 * 1024;
/** Maximum downscaled width/height in pixels for store item thumbnails */
export const CLUB_STORE_IMAGE_MAX_DIMENSION = 480;
/** Maximum allowed base64 data URL length stored in siteSettings JSON */
export const CLUB_STORE_IMAGE_MAX_DATA_URL_LENGTH = 260_000;

export const ALLOWED_CLUB_STORE_IMAGE_MIMES = [
  'image/png',
  'image/webp',
  'image/jpeg',
] as const;

export type AllowedClubStoreImageMime =
  (typeof ALLOWED_CLUB_STORE_IMAGE_MIMES)[number];

export interface ClubStoreImageValidationResult {
  valid: boolean;
  detectedMime?: AllowedClubStoreImageMime;
  errorCode?:
    | 'EMPTY_FILE'
    | 'SVG_FORBIDDEN'
    | 'FILE_TOO_LARGE'
    | 'INVALID_IMAGE_MAGIC_BYTES'
    | 'INVALID_DATA_URL';
  messageKey?: string;
}

const SAFE_STORE_IMAGE_DATA_URL_REGEX =
  /^data:(image\/(?:png|webp|jpeg));base64,([A-Za-z0-9+/=]+)$/;

function looksLikeSvgOrXmlPayload(bytes: Uint8Array): boolean {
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

function decodeBase64Header(base64: string): Uint8Array | null {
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

/**
 * Strictly validates uploaded store item image bytes via Magic Bytes.
 * Blocks .svg/.svgz extensions and SVG/XML payloads (even disguised as .png).
 * Allows ONLY genuine PNG, WebP, or JPEG up to 512 KB.
 */
export function validateClubStoreImageBytes(
  bytes: Uint8Array,
  originalFileName: string,
): ClubStoreImageValidationResult {
  const lowerName = (originalFileName ?? '').trim().toLowerCase();
  if (lowerName.endsWith('.svg') || lowerName.endsWith('.svgz')) {
    return {
      valid: false,
      errorCode: 'SVG_FORBIDDEN',
      messageKey: 'admin.club.store.imageError.svgForbidden',
    };
  }

  if (!bytes || bytes.byteLength === 0) {
    return {
      valid: false,
      errorCode: 'EMPTY_FILE',
      messageKey: 'admin.club.store.imageError.invalidImage',
    };
  }

  if (looksLikeSvgOrXmlPayload(bytes)) {
    return {
      valid: false,
      errorCode: 'SVG_FORBIDDEN',
      messageKey: 'admin.club.store.imageError.svgForbidden',
    };
  }

  if (bytes.byteLength > CLUB_STORE_IMAGE_MAX_RAW_BYTES) {
    return {
      valid: false,
      errorCode: 'FILE_TOO_LARGE',
      messageKey: 'admin.club.store.imageError.tooLarge',
    };
  }

  const detectedMime = detectImageMimeFromMagicBytes(bytes);
  if (!detectedMime) {
    return {
      valid: false,
      errorCode: 'INVALID_IMAGE_MAGIC_BYTES',
      messageKey: 'admin.club.store.imageError.invalidImage',
    };
  }

  return {
    valid: true,
    detectedMime,
  };
}

/**
 * Validates a stored or submitted store item `imageDataUrl` string.
 * Allows ONLY `data:image/(png|webp|jpeg);base64,...` whose decoded Magic Bytes
 * match the declared MIME and never contain SVG/XML.
 */
export function validateClubStoreImageDataUrl(raw: unknown): {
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
  if (trimmed.length > CLUB_STORE_IMAGE_MAX_DATA_URL_LENGTH) {
    return { valid: false };
  }

  const match = SAFE_STORE_IMAGE_DATA_URL_REGEX.exec(trimmed);
  if (!match) {
    return { valid: false };
  }

  const declaredMime = match[1] as AllowedClubStoreImageMime;
  const base64Payload = match[2];
  const headerSlice = base64Payload.slice(0, Math.min(base64Payload.length, 64));
  const paddedLength = Math.floor(headerSlice.length / 4) * 4;
  if (paddedLength < 16) {
    return { valid: false };
  }
  const headerBytes = decodeBase64Header(headerSlice.slice(0, paddedLength));
  if (!headerBytes || looksLikeSvgOrXmlPayload(headerBytes)) {
    return { valid: false };
  }
  const detectedMime = detectImageMimeFromMagicBytes(headerBytes);
  if (!detectedMime || detectedMime !== declaredMime) {
    return { valid: false };
  }

  return { valid: true, normalized: trimmed };
}

/**
 * Browser-side helper: validates a File via Magic Bytes, optionally downscales
 * to <= 480px on an offscreen Canvas, and returns a safe CSP-compatible data URL.
 */
export async function processClubStoreImageFileAsync(file: File): Promise<{
  ok: boolean;
  dataUrl?: string;
  errorCode?: ClubStoreImageValidationResult['errorCode'];
  messageKey?: string;
}> {
  const rawBuffer = await file.arrayBuffer();
  const rawBytes = new Uint8Array(rawBuffer);
  const check = validateClubStoreImageBytes(rawBytes, file.name);
  if (!check.valid || !check.detectedMime) {
    return {
      ok: false,
      errorCode: check.errorCode,
      messageKey: check.messageKey ?? 'admin.club.store.imageError.invalidImage',
    };
  }

  const rawDataUrl = `data:${check.detectedMime};base64,${encodeBytesToBase64(rawBytes)}`;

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

        const maxDim = CLUB_STORE_IMAGE_MAX_DIMENSION;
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
          const candidateUrl =
            check.detectedMime === 'image/jpeg'
              ? canvas.toDataURL('image/jpeg', 0.84)
              : canvas.toDataURL('image/webp', 0.86).startsWith('data:image/webp')
                ? canvas.toDataURL('image/webp', 0.86)
                : canvas.toDataURL('image/png');
          const validatedCandidate = validateClubStoreImageDataUrl(candidateUrl);
          if (validatedCandidate.valid && validatedCandidate.normalized) {
            return { ok: true, dataUrl: validatedCandidate.normalized };
          }
        }
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    } catch {
      // Fallback to validated raw data URL below
    }
  }

  const fallbackValidation = validateClubStoreImageDataUrl(rawDataUrl);
  if (!fallbackValidation.valid || !fallbackValidation.normalized) {
    return {
      ok: false,
      errorCode: 'FILE_TOO_LARGE',
      messageKey: 'admin.club.store.imageError.tooLarge',
    };
  }
  return { ok: true, dataUrl: fallbackValidation.normalized };
}
