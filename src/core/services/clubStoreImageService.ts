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

// ============================================================================
// Club Store Instant Digital File & External HTTPS URL Validation
// ============================================================================

/** Maximum allowed size for uploaded digital reward files (25 MB) */
export const CLUB_DIGITAL_FILE_MAX_BYTES = 25 * 1024 * 1024;

export const ALLOWED_CLUB_DIGITAL_FILE_EXTENSIONS = [
  'pdf',
  'mp3',
  'mp4',
  'zip',
  'png',
  'jpg',
  'jpeg',
] as const;

export type AllowedClubDigitalFileExtension =
  (typeof ALLOWED_CLUB_DIGITAL_FILE_EXTENSIONS)[number];

export interface ClubDigitalFileValidationResult {
  valid: boolean;
  extension?: AllowedClubDigitalFileExtension;
  detectedMime?: string;
  errorCode?:
    | 'EMPTY_FILE'
    | 'SVG_FORBIDDEN'
    | 'UNSUPPORTED_FILE_EXTENSION'
    | 'FILE_TOO_LARGE'
    | 'INVALID_FILE_MAGIC_BYTES';
  messageKey?: string;
}

function detectClubDigitalMimeFromMagicBytes(
  bytes: Uint8Array,
  ext: AllowedClubDigitalFileExtension,
): string | null {
  if (bytes.byteLength < 4) {
    return null;
  }

  if (ext === 'pdf') {
    // %PDF-
    if (
      bytes.byteLength >= 5 &&
      bytes[0] === 0x25 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x44 &&
      bytes[3] === 0x46 &&
      bytes[4] === 0x2d
    ) {
      return 'application/pdf';
    }
    return null;
  }

  if (ext === 'zip') {
    // PK\x03\x04 or PK\x05\x06 (empty zip) or PK\x07\x08
    if (
      bytes[0] === 0x50 &&
      bytes[1] === 0x4b &&
      ((bytes[2] === 0x03 && bytes[3] === 0x04) ||
        (bytes[2] === 0x05 && bytes[3] === 0x06) ||
        (bytes[2] === 0x07 && bytes[3] === 0x08))
    ) {
      return 'application/zip';
    }
    return null;
  }

  if (ext === 'mp3') {
    // ID3 tag header OR MPEG frame sync
    const isId3 = bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33;
    const isMpegSync = bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0;
    return isId3 || isMpegSync ? 'audio/mpeg' : null;
  }

  if (ext === 'mp4') {
    // ISO Base Media File Format: "ftyp" at offset 4
    if (
      bytes.byteLength >= 8 &&
      bytes[4] === 0x66 &&
      bytes[5] === 0x74 &&
      bytes[6] === 0x79 &&
      bytes[7] === 0x70
    ) {
      return 'video/mp4';
    }
    return null;
  }

  if (ext === 'png') {
    return detectImageMimeFromMagicBytes(bytes) === 'image/png'
      ? 'image/png'
      : null;
  }

  if (ext === 'jpg' || ext === 'jpeg') {
    return detectImageMimeFromMagicBytes(bytes) === 'image/jpeg'
      ? 'image/jpeg'
      : null;
  }

  return null;
}

/**
 * Strictly validates an admin-uploaded digital reward file for Club Store (`instant_file`).
 * - Allows ONLY `.pdf`, `.mp3`, `.mp4`, `.zip`, `.png`, `.jpg`, `.jpeg`
 * - Strictly bans `.svg`/`.svgz` and any SVG/XML/HTML/script payload
 * - Verifies Magic Bytes match the declared extension
 */
export function validateClubDigitalFileBytes(
  bytes: Uint8Array,
  originalFileName: string,
): ClubDigitalFileValidationResult {
  const trimmedName = (originalFileName ?? '').trim();
  const lowerName = trimmedName.toLowerCase();
  if (lowerName.endsWith('.svg') || lowerName.endsWith('.svgz')) {
    return {
      valid: false,
      errorCode: 'SVG_FORBIDDEN',
      messageKey: 'admin.club.store.digitalFileError.svgForbidden',
    };
  }

  if (!bytes || bytes.byteLength === 0) {
    return {
      valid: false,
      errorCode: 'EMPTY_FILE',
      messageKey: 'admin.club.store.digitalFileError.invalid',
    };
  }

  if (looksLikeSvgOrXmlPayload(bytes)) {
    return {
      valid: false,
      errorCode: 'SVG_FORBIDDEN',
      messageKey: 'admin.club.store.digitalFileError.svgForbidden',
    };
  }

  const dotIdx = lowerName.lastIndexOf('.');
  const rawExt = dotIdx >= 0 ? lowerName.slice(dotIdx + 1) : '';
  if (
    !(ALLOWED_CLUB_DIGITAL_FILE_EXTENSIONS as readonly string[]).includes(rawExt)
  ) {
    return {
      valid: false,
      errorCode: 'UNSUPPORTED_FILE_EXTENSION',
      messageKey: 'admin.club.store.digitalFileError.unsupportedType',
    };
  }

  if (bytes.byteLength > CLUB_DIGITAL_FILE_MAX_BYTES) {
    return {
      valid: false,
      errorCode: 'FILE_TOO_LARGE',
      messageKey: 'admin.club.store.digitalFileError.tooLarge',
    };
  }

  const ext = rawExt as AllowedClubDigitalFileExtension;
  const detectedMime = detectClubDigitalMimeFromMagicBytes(bytes, ext);
  if (!detectedMime) {
    return {
      valid: false,
      errorCode: 'INVALID_FILE_MAGIC_BYTES',
      messageKey: 'admin.club.store.digitalFileError.invalid',
    };
  }

  return {
    valid: true,
    extension: ext,
    detectedMime,
  };
}

/**
 * Validates an optional external digital delivery URL.
 * Strictly requires `https://` protocol and blocks `http:`, `javascript:`, `data:`, and HTML tags.
 */
export function validateClubExternalHttpsUrl(raw: unknown): {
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
  if (trimmed.length > 600 || /[\u0000-\u001f\u007f<>]/.test(trimmed)) {
    return { valid: false };
  }
  if (!/^https:\/\//i.test(trimmed)) {
    return { valid: false };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' || !parsed.hostname) {
      return { valid: false };
    }
    return { valid: true, normalized: parsed.toString() };
  } catch {
    return { valid: false };
  }
}

