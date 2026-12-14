/**
 * Stage 47 Iranian mobile number normalization and safe display masking.
 */

export function toLatinDigits(raw: string): string {
  return String(raw ?? '')
    .replace(/[۰-۹]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (ch) => String(ch.charCodeAt(0) - 0x0660));
}

/**
 * Normalizes any standard Iranian mobile input into canonical `09xxxxxxxxx` format:
 * - Converts Persian (`۰-۹`) and Arabic (`٠-٩`) digits to Latin
 * - Strips spaces, hyphens, parentheses, dots, and formatting characters
 * - Accepts `+989xxxxxxxxx`, `00989xxxxxxxxx`, `989xxxxxxxxx`, `09xxxxxxxxx`, and 10-digit `9xxxxxxxxx`
 * - Strictly validates against `/^09\d{9}$/`, returning `null` otherwise.
 */
export function normalizeIranianMobile(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const latin = toLatinDigits(raw)
    .replace(/[\s\-().\u200c\u200e\u200f\u202a-\u202e]/g, '')
    .trim();

  if (!latin) {
    return null;
  }

  let candidate = latin;
  if (candidate.startsWith('+98')) {
    candidate = `0${candidate.slice(3)}`;
  } else if (candidate.startsWith('0098')) {
    candidate = `0${candidate.slice(4)}`;
  } else if (candidate.startsWith('98') && candidate.length === 12) {
    candidate = `0${candidate.slice(2)}`;
  } else if (candidate.startsWith('9') && candidate.length === 10) {
    candidate = `0${candidate}`;
  }

  if (!/^09\d{9}$/.test(candidate)) {
    return null;
  }
  return candidate;
}

export function isValidIranianMobile(raw: string | null | undefined): boolean {
  return normalizeIranianMobile(raw) !== null;
}

/**
 * Safely masks a normalized or raw Iranian mobile for UI & audit logs (e.g. `0912***6789`).
 */
export function maskIranianMobile(raw: string | null | undefined): string {
  const normalized = normalizeIranianMobile(raw);
  if (!normalized) {
    return '09*********';
  }
  return `${normalized.slice(0, 4)}***${normalized.slice(7)}`;
}
