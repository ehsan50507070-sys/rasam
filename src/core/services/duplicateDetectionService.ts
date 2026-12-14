import type { ISearchNormalizer } from '../abstractions/searchNormalizer';
import {
  isContentSoftDeleted,
  type ContentFile,
  type ContentItem,
  type ContentSource,
} from '../domain/content';
import { defaultSearchNormalizer } from './searchNormalizer';

export const DUPLICATE_TITLE_BLOCK_THRESHOLD = 82;
export const DUPLICATE_BODY_BLOCK_THRESHOLD = 84;
export const DUPLICATE_WARNING_THRESHOLD = 68;
export const FAST_FINGERPRINT_SMALL_LIMIT_BYTES = 256 * 1024;
export const FAST_FINGERPRINT_SLICE_BYTES = 64 * 1024;

export type DuplicateMatchReason =
  | 'canonical_url'
  | 'file_fingerprint'
  | 'title_similarity'
  | 'summary_body';

export interface DuplicateMatch {
  contentId: number | null;
  slug: string;
  title: string;
  score: number;
  reasons: DuplicateMatchReason[];
  primaryReason: DuplicateMatchReason;
  matchedValue?: string;
  inTrash: boolean;
  /** Non-null when the duplicate comes from another block within the same batch import */
  batchBlockIndex?: number;
}

export interface DuplicateCheckCandidate {
  title: string;
  summary?: string | null;
  body?: string | null;
  sourceUrls?: readonly (string | null | undefined)[];
  mediaFingerprints?: readonly string[];
  excludeContentId?: number | string | null;
}

export interface DuplicateCorpusEntry {
  item: ContentItem;
  sourceUrls?: readonly string[];
  mediaFingerprints?: readonly string[];
}

export interface DuplicateCheckResult {
  isBlocked: boolean;
  highestScore: number;
  matches: DuplicateMatch[];
}

export interface BatchDuplicateItemResult {
  blockIndex: number;
  title: string;
  result: DuplicateCheckResult;
}

export interface BatchDuplicateCheckResult {
  hasAnyBlocked: boolean;
  blockedCount: number;
  items: BatchDuplicateItemResult[];
}

const GENERIC_TITLE_PREFIXES: readonly string[] = [
  'فیلم کوتاه',
  'کلیپ کوتاه',
  'کلیپ صوتی',
  'کلیپ تصویری',
  'فایل صوتی',
  'ویدیو کوتاه',
  'ویدئو کوتاه',
  'کلیپ',
  'ویدیو',
  'ویدئو',
  'فیلم',
  'مستند',
  'پادکست',
  'صوت',
  'مقاله',
  'کتاب',
  'جزوه',
  'short film',
  'video clip',
  'clip',
  'video',
  'audio',
  'podcast',
  'article',
];

const PERSIAN_ORDINAL_MAP: Readonly<Record<string, string>> = Object.freeze({
  اول: '1',
  یکم: '1',
  نخست: '1',
  دوم: '2',
  سوم: '3',
  چهارم: '4',
  پنجم: '5',
  ششم: '6',
  هفتم: '7',
  هشتم: '8',
  نهم: '9',
  دهم: '10',
  یازدهم: '11',
  دوازدهم: '12',
  سیزدهم: '13',
  چهاردهم: '14',
  پانزدهم: '15',
  شانزدهم: '16',
  هفدهم: '17',
  هجدهم: '18',
  نوزدهم: '19',
  بیستم: '20',
});

const STOP_WORDS = new Set<string>([
  'و',
  'در',
  'به',
  'از',
  'که',
  'این',
  'است',
  'را',
  'با',
  'برای',
  'یک',
  'های',
  'ها',
  'می',
  'شود',
  'شده',
  'تا',
  'بر',
  'آن',
  'یا',
  'هم',
  'اما',
  'اگر',
  'چون',
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
  'from',
  'are',
  'was',
  'were',
  'into',
  'about',
]);

const TRACKING_QUERY_PARAMS = new Set<string>([
  'ref',
  'fbclid',
  'gclid',
  'si',
  'feature',
  'pp',
  'igshid',
  'mc_cid',
  'mc_eid',
  's',
  'share',
  'spm',
  'source',
  'yclid',
  'msclkid',
]);

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function sha256Fallback(messageBytes: Uint8Array): string {
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);

  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);

  const bitLen = messageBytes.length * 8;
  const paddedLen = Math.ceil((messageBytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(messageBytes);
  padded[messageBytes.length] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 =
        ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^
        ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^
        (w[i - 15] >>> 3);
      const s1 =
        ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^
        ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^
        (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i += 1) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  return Array.from(H, (val) => val.toString(16).padStart(8, '0')).join('');
}

async function digestSha256Hex(bytes: Uint8Array): Promise<string> {
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle?.digest) {
    try {
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', copy.buffer);
      return bytesToHex(new Uint8Array(hashBuffer));
    } catch {
      // Fall through to pure JS SHA-256
    }
  }
  return sha256Fallback(bytes);
}

/**
 * Memory-safe fast file fingerprint:
 * - Files <= 256 KiB: SHA-256 over the full blob bytes.
 * - Larger files: SHA-256 over [first 64 KiB + middle 64 KiB + last 64 KiB + exact size + MIME type]
 *   read lazily via Blob.slice(), safe even for multi-gigabyte videos.
 */
export async function computeFastFileFingerprint(file: Blob): Promise<string> {
  const size = typeof file.size === 'number' ? file.size : 0;
  const mimeType = (file.type || 'application/octet-stream').trim().toLowerCase();

  if (size <= FAST_FINGERPRINT_SMALL_LIMIT_BYTES) {
    const buf = await file.arrayBuffer();
    const hex = await digestSha256Hex(new Uint8Array(buf));
    return `fp1:full:${hex}`;
  }

  const sliceLen = FAST_FINGERPRINT_SLICE_BYTES;
  const midStart = Math.max(0, Math.floor(size / 2) - Math.floor(sliceLen / 2));
  const tailStart = Math.max(0, size - sliceLen);

  const [headBuf, midBuf, tailBuf] = await Promise.all([
    file.slice(0, sliceLen).arrayBuffer(),
    file.slice(midStart, midStart + sliceLen).arrayBuffer(),
    file.slice(tailStart, size).arrayBuffer(),
  ]);

  const metaBytes = new TextEncoder().encode(`|size=${size}|mime=${mimeType}`);
  const head = new Uint8Array(headBuf);
  const mid = new Uint8Array(midBuf);
  const tail = new Uint8Array(tailBuf);

  const combined = new Uint8Array(
    head.byteLength + mid.byteLength + tail.byteLength + metaBytes.byteLength,
  );
  let offset = 0;
  combined.set(head, offset);
  offset += head.byteLength;
  combined.set(mid, offset);
  offset += mid.byteLength;
  combined.set(tail, offset);
  offset += tail.byteLength;
  combined.set(metaBytes, offset);

  const hex = await digestSha256Hex(combined);
  return `fp1:sampled:${hex}`;
}

/**
 * Canonicalizes a source/media URL so tracking params, protocol differences,
 * trailing slashes, www/m subdomains, YouTube shortlinks, and Aparat embed links
 * all map to one canonical identifier.
 */
export function canonicalizeUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return null;
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return null;
  }

  let candidate = trimmed;
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(candidate)) {
    if (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/|$)/.test(candidate)) {
      candidate = `https://${candidate}`;
    } else {
      return null;
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }

  const protocol = parsed.protocol.toLowerCase();
  if (protocol !== 'http:' && protocol !== 'https:') {
    return null;
  }

  let host = parsed.hostname.toLowerCase().replace(/^(?:www\.|m\.)+/, '');
  let pathname = parsed.pathname.replace(/\/{2,}/g, '/').replace(/\/+$/, '') || '';

  // YouTube canonicalization: youtu.be/<id>, youtube.com/watch?v=<id>, /shorts/<id>, /embed/<id>
  if (host === 'youtu.be' || host === 'youtube.com' || host === 'youtube-nocookie.com') {
    let videoId: string | null = null;
    if (host === 'youtu.be') {
      const seg = pathname.split('/').filter(Boolean)[0];
      if (seg) videoId = seg;
    } else {
      const vParam = parsed.searchParams.get('v');
      if (vParam && vParam.trim()) {
        videoId = vParam.trim();
      } else {
        const pathMatch = pathname.match(/^\/(?:shorts|embed|live|v)\/([A-Za-z0-9_-]{6,})/);
        if (pathMatch) {
          videoId = pathMatch[1];
        }
      }
    }
    if (videoId) {
      return `https://youtube.com/watch?v=${videoId}`;
    }
    host = 'youtube.com';
  }

  // Aparat canonicalization: aparat.com/v/<hash>, /embed/<hash>, /video/video/embed/videohash/<hash>/...
  if (host === 'aparat.com' || host.endsWith('.aparat.com')) {
    const aparatMatch =
      pathname.match(/^\/v\/([A-Za-z0-9_-]+)/i) ??
      pathname.match(/^\/embed\/([A-Za-z0-9_-]+)/i) ??
      pathname.match(/\/videohash\/([A-Za-z0-9_-]+)/i);
    if (aparatMatch) {
      return `https://aparat.com/v/${aparatMatch[1]}`;
    }
    host = 'aparat.com';
  }

  const keptParams: Array<[string, string]> = [];
  parsed.searchParams.forEach((value, key) => {
    const lowerKey = key.toLowerCase();
    if (lowerKey.startsWith('utm_') || TRACKING_QUERY_PARAMS.has(lowerKey)) {
      return;
    }
    keptParams.push([lowerKey, value.trim()]);
  });
  keptParams.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));

  const queryString =
    keptParams.length > 0
      ? `?${keptParams.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&')}`
      : '';

  return `https://${host}${pathname}${queryString}`;
}

export interface NormalizedTitleInfo {
  normalizedFull: string;
  baseWithoutMarkers: string;
  seriesMarkers: string[];
}

function stripGenericPrefixes(normalized: string): string {
  let current = normalized.trim();
  let changed = true;
  while (changed) {
    changed = false;
    for (const prefix of GENERIC_TITLE_PREFIXES) {
      if (current === prefix) {
        return current;
      }
      if (current.startsWith(`${prefix} `)) {
        const rest = current.slice(prefix.length).trim();
        if (rest.length >= 3) {
          current = rest;
          changed = true;
          break;
        }
      }
    }
  }
  return current;
}

/**
 * Extracts normalized series/episode/season/part markers from a title so that
 * consecutive episodes (e.g. "قسمت ۱" vs "قسمت ۲", "Part 1" vs "Part 2", "فصل ۱ قسمت ۲")
 * are distinguished and never falsely blocked as duplicates.
 */
export function extractNormalizedTitleInfo(
  rawTitle: string,
  normalizer: ISearchNormalizer = defaultSearchNormalizer,
): NormalizedTitleInfo {
  const normalizedRaw = stripGenericPrefixes(normalizer.normalize(rawTitle));
  const markers: string[] = [];
  let stripped = normalizedRaw;

  // 1. S01E02 style markers
  stripped = stripped.replace(/\bs0*(\d{1,3})\s*e0*(\d{1,3})\b/gi, (_, s: string, e: string) => {
    markers.push(`season:${Number(s)}`);
    markers.push(`ep:${Number(e)}`);
    return ' ';
  });

  // 2. Persian season / episode / part / lesson keywords with digits or Persian ordinals
  const ordinalAlternation = Object.keys(PERSIAN_ORDINAL_MAP).join('|');
  const persianSeriesRegex = new RegExp(
    `(?:^|\\s)(فصل|قسمت|بخش|شماره|جلسه|درس|جلد)\\s+(0*\\d{1,4}|${ordinalAlternation})(?=\\s|$)`,
    'gu',
  );
  stripped = stripped.replace(persianSeriesRegex, (_, kind: string, numRaw: string) => {
    const num = PERSIAN_ORDINAL_MAP[numRaw] ?? String(Number(numRaw));
    const bucket = kind === 'فصل' ? 'season' : kind === 'جلد' ? 'vol' : 'ep';
    markers.push(`${bucket}:${num}`);
    return ' ';
  });

  // 3. English episode / part / season / chapter / vol keywords
  const englishSeriesRegex =
    /(?:^|\s)(season|episode|ep|part|pt|chapter|ch|vol|volume|lesson)\s*0*(\d{1,4})(?=\s|$)/gi;
  stripped = stripped.replace(englishSeriesRegex, (_, kind: string, numRaw: string) => {
    const lower = kind.toLowerCase();
    const bucket = lower === 'season' ? 'season' : lower.startsWith('vol') ? 'vol' : 'ep';
    markers.push(`${bucket}:${Number(numRaw)}`);
    return ' ';
  });

  // 4. Trailing standalone sequence number (1..999, ignoring 4-digit years like 1404 / 2026)
  if (markers.length === 0) {
    const trailingNumMatch = stripped.match(/^(.*\S)\s+0*([1-9]\d{0,2})$/);
    if (trailingNumMatch) {
      const candidateBase = trailingNumMatch[1].trim();
      const numVal = Number(trailingNumMatch[2]);
      if (candidateBase.length >= 3 && numVal >= 1 && numVal <= 999) {
        markers.push(`seq:${numVal}`);
        stripped = candidateBase;
      }
    }
  }

  const baseWithoutMarkers = stripped.replace(/\s+/g, ' ').trim();
  const normalizedFull =
    markers.length > 0 ? `${baseWithoutMarkers} ${markers.join(' ')}`.trim() : normalizedRaw;

  return {
    normalizedFull,
    baseWithoutMarkers: baseWithoutMarkers || normalizedRaw,
    seriesMarkers: markers,
  };
}

function tokenizeForSimilarity(normalized: string, removeStopWords = false): string[] {
  if (!normalized) return [];
  return normalized
    .split(' ')
    .filter((token) => token.length > 0 && (!removeStopWords || !STOP_WORDS.has(token)));
}

function computeTokenJaccard(tokensA: readonly string[], tokensB: readonly string[]): number {
  if (tokensA.length === 0 || tokensB.length === 0) {
    return 0;
  }
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) {
      intersection += 1;
    }
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function buildCharBigrams(text: string): Map<string, number> {
  const compact = text.replace(/\s+/g, ' ').trim();
  const counts = new Map<string, number>();
  if (compact.length < 2) {
    if (compact.length === 1) {
      counts.set(compact, 1);
    }
    return counts;
  }
  for (let i = 0; i < compact.length - 1; i += 1) {
    const gram = compact.slice(i, i + 2);
    counts.set(gram, (counts.get(gram) ?? 0) + 1);
  }
  return counts;
}

function computeBigramDice(textA: string, textB: string): number {
  if (!textA || !textB) return 0;
  if (textA === textB) return 1;
  const mapA = buildCharBigrams(textA);
  const mapB = buildCharBigrams(textB);
  let totalA = 0;
  let totalB = 0;
  let overlap = 0;
  mapA.forEach((countA, gram) => {
    totalA += countA;
    const countB = mapB.get(gram) ?? 0;
    if (countB > 0) {
      overlap += Math.min(countA, countB);
    }
  });
  mapB.forEach((countB) => {
    totalB += countB;
  });
  const denom = totalA + totalB;
  return denom === 0 ? 0 : (2 * overlap) / denom;
}

function areSeriesMarkersDifferent(a: readonly string[], b: readonly string[]): boolean {
  if (a.length === 0 && b.length === 0) {
    return false;
  }
  if (a.length !== b.length) {
    return true;
  }
  const sortedA = [...a].sort();
  const sortedB = [...b].sort();
  for (let i = 0; i < sortedA.length; i += 1) {
    if (sortedA[i] !== sortedB[i]) {
      return true;
    }
  }
  return false;
}

/**
 * Computes series-aware title similarity in [0, 100].
 * Distinct episodes of the same series ("قسمت ۱" vs "قسمت ۲", "Part 1" vs "Part 2")
 * are explicitly damped below the blocking threshold so valid sequels are never blocked.
 */
export function computeTitleSimilarityPercent(
  titleA: string,
  titleB: string,
  normalizer: ISearchNormalizer = defaultSearchNormalizer,
): number {
  const infoA = extractNormalizedTitleInfo(titleA, normalizer);
  const infoB = extractNormalizedTitleInfo(titleB, normalizer);

  if (!infoA.normalizedFull || !infoB.normalizedFull) {
    return 0;
  }

  // Exact match (including equivalent episode markers like "قسمت ۱" == "قسمت اول")
  if (infoA.normalizedFull === infoB.normalizedFull) {
    return 100;
  }

  // Check series episode protection:
  // If both titles have series markers (or one has a series marker on the exact same base)
  // and their markers differ, damp similarity firmly below blocking threshold.
  const markersDiffer = areSeriesMarkersDifferent(infoA.seriesMarkers, infoB.seriesMarkers);

  const baseTokensA = tokenizeForSimilarity(infoA.baseWithoutMarkers, false);
  const baseTokensB = tokenizeForSimilarity(infoB.baseWithoutMarkers, false);
  const baseJaccard = computeTokenJaccard(baseTokensA, baseTokensB);
  const baseDice = computeBigramDice(infoA.baseWithoutMarkers, infoB.baseWithoutMarkers);
  const baseCombined = 0.55 * baseJaccard + 0.45 * baseDice;

  if (markersDiffer && (infoA.seriesMarkers.length > 0 || infoB.seriesMarkers.length > 0)) {
    // Same series base with different episode/season number -> damp sharply (max 52%)
    const damped = Math.min(0.52, baseCombined * 0.55);
    return Math.round(damped * 100);
  }

  const fullTokensA = tokenizeForSimilarity(infoA.normalizedFull, false);
  const fullTokensB = tokenizeForSimilarity(infoB.normalizedFull, false);
  const jaccard = computeTokenJaccard(fullTokensA, fullTokensB);
  const dice = computeBigramDice(infoA.normalizedFull, infoB.normalizedFull);
  const combined = 0.55 * jaccard + 0.45 * dice;

  return Math.min(100, Math.round(combined * 100));
}

/**
 * Computes summary + body similarity in [0, 100] using Stage 39 Persian normalization.
 * Requires enough meaningful content on both sides so short boilerplate never false-positives.
 */
export function computeBodySimilarityPercent(
  summaryA: string | null | undefined,
  bodyA: string | null | undefined,
  summaryB: string | null | undefined,
  bodyB: string | null | undefined,
  normalizer: ISearchNormalizer = defaultSearchNormalizer,
): number {
  const combinedA = `${summaryA ?? ''} ${(bodyA ?? '').slice(0, 1500)}`.trim();
  const combinedB = `${summaryB ?? ''} ${(bodyB ?? '').slice(0, 1500)}`.trim();
  if (!combinedA || !combinedB) {
    return 0;
  }

  const normA = normalizer.normalize(combinedA);
  const normB = normalizer.normalize(combinedB);
  if (normA.length < 30 || normB.length < 30) {
    return 0;
  }

  const tokensA = tokenizeForSimilarity(normA, true);
  const tokensB = tokenizeForSimilarity(normB, true);
  if (tokensA.length < 5 || tokensB.length < 5) {
    return 0;
  }

  if (normA === normB) {
    return 100;
  }

  const jaccard = computeTokenJaccard(tokensA, tokensB);
  const dice = computeBigramDice(normA.slice(0, 800), normB.slice(0, 800));
  return Math.min(100, Math.round((0.6 * jaccard + 0.4 * dice) * 100));
}

function collectCanonicalUrls(urls: readonly (string | null | undefined)[] | undefined): Set<string> {
  const result = new Set<string>();
  if (!urls) return result;
  for (const url of urls) {
    const canonical = canonicalizeUrl(url);
    if (canonical) {
      result.add(canonical);
    }
  }
  return result;
}

function collectFingerprints(fingerprints: readonly string[] | undefined): Set<string> {
  const result = new Set<string>();
  if (!fingerprints) return result;
  for (const fp of fingerprints) {
    const trimmed = fp.trim();
    if (trimmed) {
      result.add(trimmed);
    }
  }
  return result;
}

/**
 * Helper to assemble a DuplicateCorpusEntry list from raw content items, sources, and files.
 */
export function buildDuplicateCorpus(
  items: readonly ContentItem[],
  allSources: readonly ContentSource[],
  allFiles: readonly ContentFile[] = [],
): DuplicateCorpusEntry[] {
  const urlsByContentId = new Map<number, string[]>();
  for (const src of allSources) {
    if (src.url && src.url.trim()) {
      const bucket = urlsByContentId.get(src.contentId) ?? [];
      bucket.push(src.url);
      urlsByContentId.set(src.contentId, bucket);
    }
  }
  for (const file of allFiles) {
    if (file.externalUrl && file.externalUrl.trim()) {
      const bucket = urlsByContentId.get(file.contentId) ?? [];
      bucket.push(file.externalUrl);
      urlsByContentId.set(file.contentId, bucket);
    }
  }

  return items.map((item) => ({
    item,
    sourceUrls: urlsByContentId.get(item.id) ?? [],
    mediaFingerprints: item.mediaFingerprints ?? [],
  }));
}

/**
 * Core Stage 45 duplicate detection engine.
 * Evaluates all 4 criteria:
 * 1. Series-safe normalized title similarity (>= 82% blocks)
 * 2. Canonical source/media URL match (100% blocks)
 * 3. Fast file fingerprint match (100% blocks)
 * 4. Summary/body normalized similarity (>= 84% blocks)
 * Honors `excludeContentId` during edits and flags trash hits with `inTrash: true`.
 */
export function detectDuplicateContent(
  candidate: DuplicateCheckCandidate,
  corpus: readonly DuplicateCorpusEntry[],
  normalizer: ISearchNormalizer = defaultSearchNormalizer,
): DuplicateCheckResult {
  const excludeIdStr =
    candidate.excludeContentId !== null && candidate.excludeContentId !== undefined
      ? String(candidate.excludeContentId).trim()
      : null;

  const candidateUrls = collectCanonicalUrls(candidate.sourceUrls);
  const candidateFps = collectFingerprints(candidate.mediaFingerprints);
  const candidateTitleInfo = extractNormalizedTitleInfo(candidate.title ?? '', normalizer);

  const matches: DuplicateMatch[] = [];

  for (const entry of corpus) {
    const existing = entry.item;
    if (excludeIdStr && String(existing.id) === excludeIdStr) {
      continue;
    }

    const reasons: DuplicateMatchReason[] = [];
    let bestScore = 0;
    let primaryReason: DuplicateMatchReason = 'title_similarity';
    let matchedValue: string | undefined;

    // Criterion 2: Canonical URL exact match -> 100%
    if (candidateUrls.size > 0) {
      const entryUrls = collectCanonicalUrls(entry.sourceUrls);
      for (const cUrl of candidateUrls) {
        if (entryUrls.has(cUrl)) {
          reasons.push('canonical_url');
          bestScore = 100;
          primaryReason = 'canonical_url';
          matchedValue = cUrl;
          break;
        }
      }
    }

    // Criterion 3: Fast media file fingerprint exact match -> 100%
    if (candidateFps.size > 0) {
      const entryFps = collectFingerprints(
        entry.mediaFingerprints ?? existing.mediaFingerprints,
      );
      for (const fp of candidateFps) {
        if (entryFps.has(fp)) {
          reasons.push('file_fingerprint');
          if (bestScore < 100) {
            bestScore = 100;
            primaryReason = 'file_fingerprint';
            matchedValue = fp;
          }
          break;
        }
      }
    }

    // Criterion 1: Series-safe title similarity
    const titleScore = computeTitleSimilarityPercent(
      candidate.title ?? '',
      existing.title ?? '',
      normalizer,
    );
    if (titleScore >= DUPLICATE_TITLE_BLOCK_THRESHOLD) {
      reasons.push('title_similarity');
      if (titleScore > bestScore) {
        bestScore = titleScore;
        primaryReason = 'title_similarity';
        matchedValue = existing.title;
      }
    }

    // Criterion 4: Summary/body similarity (skip if series episode markers explicitly differ on same series!)
    const existingTitleInfo = extractNormalizedTitleInfo(existing.title ?? '', normalizer);
    const isDifferentEpisodeOfSameSeries =
      areSeriesMarkersDifferent(candidateTitleInfo.seriesMarkers, existingTitleInfo.seriesMarkers) &&
      (candidateTitleInfo.seriesMarkers.length > 0 || existingTitleInfo.seriesMarkers.length > 0) &&
      computeBigramDice(
        candidateTitleInfo.baseWithoutMarkers,
        existingTitleInfo.baseWithoutMarkers,
      ) >= 0.75;

    if (!isDifferentEpisodeOfSameSeries) {
      const bodyScore = computeBodySimilarityPercent(
        candidate.summary,
        candidate.body,
        existing.summary,
        existing.body,
        normalizer,
      );
      if (bodyScore >= DUPLICATE_BODY_BLOCK_THRESHOLD) {
        reasons.push('summary_body');
        if (bodyScore > bestScore) {
          bestScore = bodyScore;
          primaryReason = 'summary_body';
        }
      }
    }

    if (reasons.length > 0 && bestScore >= DUPLICATE_TITLE_BLOCK_THRESHOLD) {
      matches.push({
        contentId: existing.id,
        slug: existing.slug,
        title: existing.title,
        score: bestScore,
        reasons,
        primaryReason,
        matchedValue,
        inTrash: isContentSoftDeleted(existing),
      });
    }
  }

  matches.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.inTrash !== b.inTrash) return a.inTrash ? 1 : -1;
    return (a.contentId ?? 0) - (b.contentId ?? 0);
  });

  const highestScore = matches.length > 0 ? matches[0].score : 0;
  return {
    isBlocked: matches.length > 0 && highestScore >= DUPLICATE_TITLE_BLOCK_THRESHOLD,
    highestScore,
    matches,
  };
}

/**
 * Checks a batch of Smart-Import blocks both against the existing database corpus
 * AND against earlier blocks within the same batch (intra-batch deduplication).
 */
export function checkBatchDuplicates(
  candidates: readonly DuplicateCheckCandidate[],
  corpus: readonly DuplicateCorpusEntry[],
  normalizer: ISearchNormalizer = defaultSearchNormalizer,
): BatchDuplicateCheckResult {
  const results: BatchDuplicateItemResult[] = [];
  const syntheticPreviousEntries: DuplicateCorpusEntry[] = [];

  for (let i = 0; i < candidates.length; i += 1) {
    const candidate = candidates[i];
    const corpusCheck = detectDuplicateContent(candidate, corpus, normalizer);
    const intraBatchCheck =
      syntheticPreviousEntries.length > 0
        ? detectDuplicateContent(candidate, syntheticPreviousEntries, normalizer)
        : { isBlocked: false, highestScore: 0, matches: [] };

    const intraMatches: DuplicateMatch[] = intraBatchCheck.matches.map((match) => ({
      ...match,
      contentId: null,
      batchBlockIndex: match.contentId !== null ? Math.abs(match.contentId) - 1 : undefined,
      inTrash: false,
    }));

    const combinedMatches = [...corpusCheck.matches, ...intraMatches].sort(
      (a, b) => b.score - a.score,
    );
    const highestScore = combinedMatches.length > 0 ? combinedMatches[0].score : 0;
    const isBlocked = combinedMatches.length > 0 && highestScore >= DUPLICATE_TITLE_BLOCK_THRESHOLD;

    results.push({
      blockIndex: i,
      title: candidate.title,
      result: {
        isBlocked,
        highestScore,
        matches: combinedMatches,
      },
    });

    // Register this block into synthetic corpus with negative index -(i+1) for subsequent blocks
    syntheticPreviousEntries.push({
      item: {
        id: -(i + 1),
        title: candidate.title,
        slug: `batch-block-${i + 1}`,
        summary: candidate.summary ?? '',
        body: candidate.body ?? null,
        format: 'Article',
        impactLevelId: null,
        status: 1,
        publishedAt: null,
        readWatchMinutes: null,
        thumbnailKey: null,
        isFeatured: false,
        languageCode: 'fa',
        searchText: '',
        viewCount: 0,
        downloadCount: 0,
        likeCount: 0,
        createdById: 0,
        createdAt: '',
        updatedAt: '',
        mediaFingerprints: candidate.mediaFingerprints
          ? [...candidate.mediaFingerprints]
          : undefined,
      },
      sourceUrls: (candidate.sourceUrls ?? []).filter(
        (u): u is string => typeof u === 'string' && u.trim().length > 0,
      ),
      mediaFingerprints: candidate.mediaFingerprints ?? [],
    });
  }

  const blockedCount = results.filter((r) => r.result.isBlocked).length;
  return {
    hasAnyBlocked: blockedCount > 0,
    blockedCount,
    items: results,
  };
}
