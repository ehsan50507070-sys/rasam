/**
 * Stage 47 Educator UX: Deep-linking media timestamps (?t=125, ?t=2m5s, ?t=01:02:05).
 * Works cleanly with HashRouter (`#/content/slug?t=125`) and window search (`?t=125#/content/slug`).
 */

function toLatinDigits(raw: string): string {
  return raw
    .replace(/[۰-۹]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (ch) => String(ch.charCodeAt(0) - 0x0660));
}

/**
 * Safely parses a timestamp string into a non-negative integer number of seconds.
 * Supports:
 * - Plain seconds: `125`, `125.7`, `۱۲۵`
 * - Human units: `2m5s`, `1h2m5s`, `45s`, `3m`
 * - Clock format: `02:05`, `01:02:05`
 * Returns `null` for any invalid, negative, NaN, infinite, or malicious input.
 */
export function parseTimestampValue(raw: string | null | undefined): number | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const cleaned = toLatinDigits(raw).trim().toLowerCase();
  if (!cleaned || cleaned.length > 32) {
    return null;
  }

  // Reject negative signs or non-whitelisted characters immediately
  if (!/^[0-9hms.:]+$/.test(cleaned)) {
    return null;
  }

  // 1. Plain numeric seconds (e.g., "125" or "125.4")
  if (/^\d+(?:\.\d+)?$/.test(cleaned)) {
    const val = Number(cleaned);
    if (!Number.isFinite(val) || val < 0 || val > 86_400 * 7) {
      return null;
    }
    return Math.floor(val);
  }

  // 2. Clock format (MM:SS or HH:MM:SS)
  if (cleaned.includes(':')) {
    const parts = cleaned.split(':');
    if (parts.length !== 2 && parts.length !== 3) {
      return null;
    }
    const nums = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : Number.NaN));
    if (nums.some((n) => !Number.isFinite(n) || n < 0)) {
      return null;
    }
    if (parts.length === 2) {
      const [m, s] = nums;
      if (s >= 60) return null;
      return m * 60 + s;
    }
    const [h, m, s] = nums;
    if (m >= 60 || s >= 60) return null;
    return h * 3600 + m * 60 + s;
  }

  // 3. Unit format (e.g., "1h2m5s", "2m5s", "45s", "1h30m")
  const unitMatch = cleaned.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  if (unitMatch && (unitMatch[1] || unitMatch[2] || unitMatch[3])) {
    const h = unitMatch[1] ? Number(unitMatch[1]) : 0;
    const m = unitMatch[2] ? Number(unitMatch[2]) : 0;
    const s = unitMatch[3] ? Number(unitMatch[3]) : 0;
    const total = h * 3600 + m * 60 + s;
    if (!Number.isFinite(total) || total < 0 || total > 86_400 * 7) {
      return null;
    }
    return Math.floor(total);
  }

  return null;
}

/**
 * Extracts `?t=` from either a HashRouter hash (`#/content/123?t=125`) or a window search string
 * (`?t=125#/content/123`), giving strict priority to the query inside the hash.
 */
export function parseTimestampFromUrl(
  hashOrUrl?: string | null,
  windowSearchFallback?: string | null,
): number | null {
  const source =
    typeof hashOrUrl === 'string'
      ? hashOrUrl
      : typeof window !== 'undefined'
        ? window.location.hash
        : '';

  const fallbackSearch =
    typeof windowSearchFallback === 'string'
      ? windowSearchFallback
      : typeof window !== 'undefined'
        ? window.location.search
        : '';

  // Priority 1: Query inside hash segment (e.g., "#/content/slug?t=125" or "https://site/?t=10#/content/slug?t=125")
  const hashIdx = source.indexOf('#');
  const hashPart = hashIdx >= 0 ? source.slice(hashIdx + 1) : source;
  const hashQueryIdx = hashPart.indexOf('?');
  if (hashQueryIdx >= 0) {
    const params = new URLSearchParams(hashPart.slice(hashQueryIdx + 1));
    const tVal = params.get('t');
    if (tVal !== null) {
      const parsed = parseTimestampValue(tVal);
      if (parsed !== null) {
        return parsed;
      }
      // Explicitly invalid t in hash does not fall back to a stale search param
      return null;
    }
  }

  // Priority 2: Query before hash (if full URL passed) or window.location.search
  let preHashQuery = '';
  if (hashIdx >= 0) {
    const beforeHash = source.slice(0, hashIdx);
    const qIdx = beforeHash.indexOf('?');
    if (qIdx >= 0) {
      preHashQuery = beforeHash.slice(qIdx + 1);
    }
  }
  const searchStr = preHashQuery || fallbackSearch.replace(/^\?/, '');
  if (searchStr) {
    const params = new URLSearchParams(searchStr);
    const tVal = params.get('t');
    if (tVal !== null) {
      return parseTimestampValue(tVal);
    }
  }

  return null;
}

/**
 * Safely clamps a seek target against known media duration so seeking near/past the end
 * never locks or immediately finishes playback.
 */
export function clampSeekTargetSeconds(
  targetSeconds: number,
  durationSeconds: number | null | undefined,
): number {
  if (!Number.isFinite(targetSeconds) || targetSeconds <= 0) {
    return 0;
  }
  const safeTarget = Math.floor(targetSeconds);
  if (
    typeof durationSeconds === 'number' &&
    Number.isFinite(durationSeconds) &&
    durationSeconds > 0
  ) {
    if (durationSeconds <= 2) {
      return 0;
    }
    const maxSafe = Math.max(0, Math.floor(durationSeconds - 2));
    return Math.min(safeTarget, maxSafe);
  }
  return safeTarget;
}

/**
 * Priority rule: explicit `?t=` in URL ALWAYS overrides saved Resume Playback position.
 */
export function resolveEffectiveInitialSeekSeconds(
  urlTimestampSeconds: number | null,
  resumePositionSeconds: number | null,
): { seconds: number | null; source: 'url' | 'resume' | 'none' } {
  if (
    typeof urlTimestampSeconds === 'number' &&
    Number.isFinite(urlTimestampSeconds) &&
    urlTimestampSeconds >= 0
  ) {
    return { seconds: Math.floor(urlTimestampSeconds), source: 'url' };
  }
  if (
    typeof resumePositionSeconds === 'number' &&
    Number.isFinite(resumePositionSeconds) &&
    resumePositionSeconds >= 5
  ) {
    return { seconds: Math.floor(resumePositionSeconds), source: 'resume' };
  }
  return { seconds: null, source: 'none' };
}

/**
 * Builds a timestamped HashRouter URL preserving all existing query parameters.
 * Sets `t=Math.floor(seconds)` when `seconds >= 1`; removes `t` when `seconds < 1`.
 */
export function buildTimestampedContentUrl(
  baseHashOrRoute: string,
  seconds: number,
  originBase?: string,
): string {
  const trimmed = (baseHashOrRoute || '#/').trim();
  const hashIdx = trimmed.indexOf('#');
  const beforeHash = hashIdx >= 0 ? trimmed.slice(0, hashIdx) : '';
  const hashContent = hashIdx >= 0 ? trimmed.slice(hashIdx + 1) : trimmed;

  const queryIdx = hashContent.indexOf('?');
  const rawPath = queryIdx >= 0 ? hashContent.slice(0, queryIdx) : hashContent;
  const rawQuery = queryIdx >= 0 ? hashContent.slice(queryIdx + 1) : '';
  const normalizedPath = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;

  const params = new URLSearchParams(rawQuery);
  const wholeSec = Number.isFinite(seconds) ? Math.floor(seconds) : 0;
  if (wholeSec >= 1) {
    params.set('t', String(wholeSec));
  } else {
    params.delete('t');
  }

  const nextQuery = params.toString();
  const nextHash = `#${normalizedPath}${nextQuery ? `?${nextQuery}` : ''}`;

  const prefix =
    typeof originBase === 'string'
      ? originBase
      : beforeHash ||
        (typeof window !== 'undefined'
          ? `${window.location.origin}${window.location.pathname}`
          : '');

  return `${prefix}${nextHash}`;
}

/**
 * Formats whole seconds cleanly as `MM:SS` or `HH:MM:SS` (Latin digits; convert via toPersianDigits in Persian UI).
 */
export function formatTimestampClock(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Copies text to clipboard using Clipboard API with a safe textarea fallback for non-HTTPS contexts.
 */
export async function copyTextToClipboardSafe(text: string): Promise<boolean> {
  if (!text) return false;
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy execCommand fallback
    }
  }
  if (typeof document === 'undefined') {
    return false;
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
