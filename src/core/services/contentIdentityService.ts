import type {
  AudienceLevel,
  ContentImpactTier,
  ContentItem,
  TargetGender,
} from '../domain/content';
import type { ImpactLevel } from '../domain/taxonomy';
import { normalizeDigits } from './identifierService';

export const MAX_DURATION_SECONDS = 864_000; // 240 hours upper guard
export const MAX_SPEAKER_NAME_LENGTH = 160;
export const MAX_DATE_STRING_LENGTH = 32;

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'] as const;

function toPersianDigitsInline(value: string): string {
  return value.replace(/\d/g, (ch) => PERSIAN_DIGITS[Number(ch)] ?? ch);
}

function normalizeToken(raw: string | null | undefined): string {
  if (!raw) {
    return '';
  }
  return normalizeDigits(String(raw))
    .replace(/\u064A/g, '\u06CC') // Arabic Yeh -> Persian Yeh
    .replace(/\u0643/g, '\u06A9') // Arabic Kaf -> Persian Kaf
    .replace(/\u200C/g, ' ')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .trim()
    .toLowerCase();
}

export function normalizeTargetGender(raw?: string | null): TargetGender {
  const token = normalizeToken(raw).replace(/\s+/g, '');
  if (!token) {
    return 'all';
  }
  if (
    token === 'male' ||
    token === 'boy' ||
    token === 'boys' ||
    token === 'پسر' ||
    token === 'پسرانه' ||
    token === 'پسران' ||
    token === 'مخصوصپسر' ||
    token === 'مخصوصپسران' ||
    token === 'مردانه' ||
    token === 'اقایان' ||
    token === 'آقایان'
  ) {
    return 'male';
  }
  if (
    token === 'female' ||
    token === 'girl' ||
    token === 'girls' ||
    token === 'دختر' ||
    token === 'دخترانه' ||
    token === 'دختران' ||
    token === 'مخصوصدختر' ||
    token === 'مخصوصدختران' ||
    token === 'زنانه' ||
    token === 'بانوان'
  ) {
    return 'female';
  }
  return 'all';
}

export function normalizeAudienceLevel(raw?: string | null): AudienceLevel {
  const token = normalizeToken(raw).replace(/\s+/g, '');
  if (!token) {
    return 'public';
  }
  if (
    token === 'elite' ||
    token === 'specialist' ||
    token === 'advanced' ||
    token === 'نخبگانی' ||
    token === 'نخبه' ||
    token === 'تخصصی' ||
    token === 'پژوهشی' ||
    token === 'پیشرفته'
  ) {
    return 'elite';
  }
  return 'public';
}

export function parseBooleanFlag(
  raw?: string | boolean | null,
): { valid: boolean; value: boolean } {
  if (typeof raw === 'boolean') {
    return { valid: true, value: raw };
  }
  const token = normalizeToken(raw).replace(/\s+/g, '');
  if (!token) {
    return { valid: true, value: false };
  }
  if (
    token === 'true' ||
    token === 'yes' ||
    token === '1' ||
    token === 'بله' ||
    token === 'اری' ||
    token === 'آری' ||
    token === 'بلی' ||
    token === 'اره' ||
    token === 'آره' ||
    token === 'هست' ||
    token === 'دارد' ||
    token === 'مناسب'
  ) {
    return { valid: true, value: true };
  }
  if (
    token === 'false' ||
    token === 'no' ||
    token === '0' ||
    token === 'خیر' ||
    token === 'نه' ||
    token === 'نیست' ||
    token === 'ندارد' ||
    token === 'نامناسب'
  ) {
    return { valid: true, value: false };
  }
  return { valid: false, value: false };
}

export function parseImpactTierLabel(
  raw?: string | null,
): ContentImpactTier | null {
  const token = normalizeToken(raw).replace(/\s+/g, '');
  if (!token) {
    return null;
  }
  if (
    token === 'nab' ||
    token === 'high' ||
    token === 'special' ||
    token === 'excellent' ||
    token === 'top' ||
    token === 'ناب' ||
    token === 'ویژه' ||
    token === 'عالی' ||
    token === 'زیاد' ||
    token === 'بالا' ||
    token === 'برگزیده' ||
    token === 'اثربخش' ||
    token.includes('ناب') ||
    token.includes('ویژه') ||
    token.includes('عالی') ||
    token.includes('زیاد')
  ) {
    return 'nab';
  }
  if (
    token === 'normal' ||
    token === 'standard' ||
    token === 'regular' ||
    token === 'medium' ||
    token === 'low' ||
    token === 'معمولی' ||
    token === 'عادی' ||
    token === 'متوسط' ||
    token === 'کم' ||
    token === 'پایین' ||
    token.includes('معمولی') ||
    token.includes('عادی') ||
    token.includes('متوسط') ||
    token.includes('کم')
  ) {
    return 'normal';
  }
  return null;
}

export interface NormalizeImpactTierInput {
  impactTier?: ContentImpactTier | string | null;
  impactLevelId?: number | null;
  impactLevelName?: string | null;
  impactLevels?: readonly ImpactLevel[];
}

/**
 * Maps explicit 2-tier values OR legacy 3-tier ImpactLevel records (کم / متوسط / زیاد)
 * into the simplified Stage 42 2-tier system ('nab' | 'normal').
 */
export function normalizeImpactTier(
  input: NormalizeImpactTierInput | ContentItem | null | undefined,
  impactLevels?: readonly ImpactLevel[],
): ContentImpactTier {
  if (!input) {
    return 'normal';
  }

  const levels =
    impactLevels ??
    ('impactLevels' in input && Array.isArray(input.impactLevels)
      ? input.impactLevels
      : undefined);

  if (input.impactTier === 'nab' || input.impactTier === 'normal') {
    return input.impactTier;
  }
  if (typeof input.impactTier === 'string') {
    const parsedExplicit = parseImpactTierLabel(input.impactTier);
    if (parsedExplicit) {
      return parsedExplicit;
    }
  }

  if ('impactLevelName' in input && typeof input.impactLevelName === 'string') {
    const parsedName = parseImpactTierLabel(input.impactLevelName);
    if (parsedName) {
      return parsedName;
    }
  }

  const levelId = input.impactLevelId ?? null;
  if (levelId !== null && levels && levels.length > 0) {
    const matched = levels.find((lvl) => lvl.id === levelId);
    if (matched) {
      const parsed = parseImpactTierLabel(matched.name);
      if (parsed) {
        return parsed;
      }
      const maxSort = Math.max(...levels.map((lvl) => lvl.sortOrder));
      if (levels.length >= 2 && matched.sortOrder >= maxSort) {
        return 'nab';
      }
      return 'normal';
    }
  }

  // Fallback for legacy seeded INITIAL_IMPACT_LEVELS (1=کم, 2=متوسط, 3=زیاد) when lookup list is absent
  if (levelId === 3) {
    return 'nab';
  }
  return 'normal';
}

/**
 * Resolves a compatible legacy ImpactLevel.id for a chosen 2-tier impact ('nab' | 'normal')
 * so existing Stage 1–41 database references remain cleanly synchronized.
 */
export function resolveImpactLevelIdForTier(
  tier: ContentImpactTier,
  impactLevels: readonly ImpactLevel[],
  currentImpactLevelId?: number | null,
): number | null {
  if (!impactLevels || impactLevels.length === 0) {
    return currentImpactLevelId ?? null;
  }

  if (typeof currentImpactLevelId === 'number') {
    const existing = impactLevels.find((lvl) => lvl.id === currentImpactLevelId);
    if (
      existing &&
      normalizeImpactTier({ impactLevelId: existing.id, impactLevelName: existing.name }, impactLevels) ===
        tier
    ) {
      return existing.id;
    }
  }

  const sorted = [...impactLevels].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  if (tier === 'nab') {
    const explicit = sorted.find((lvl) => {
      const t = normalizeToken(lvl.name).replace(/\s+/g, '');
      return t.includes('ناب') || t.includes('ویژه') || t.includes('عالی');
    });
    if (explicit) return explicit.id;
    const high = sorted.find(
      (lvl) => normalizeImpactTier({ impactLevelName: lvl.name }, sorted) === 'nab',
    );
    return high ? high.id : sorted[sorted.length - 1].id;
  }

  const explicitNormal = sorted.find((lvl) => {
    const t = normalizeToken(lvl.name).replace(/\s+/g, '');
    return t.includes('معمولی') || t.includes('عادی');
  });
  if (explicitNormal) return explicitNormal.id;

  const medium = sorted.find((lvl) => {
    const t = normalizeToken(lvl.name).replace(/\s+/g, '');
    return t.includes('متوسط');
  });
  if (medium) return medium.id;

  const anyNormal = sorted.find(
    (lvl) => normalizeImpactTier({ impactLevelName: lvl.name }, sorted) === 'normal',
  );
  return anyNormal ? anyNormal.id : sorted[0].id;
}

/**
 * Formats seconds into MM:SS or HH:MM:SS (with optional Persian digits).
 */
export function formatDurationSeconds(
  seconds: number | null | undefined,
  options?: boolean | { persianDigits?: boolean },
): string {
  if (
    seconds === null ||
    seconds === undefined ||
    !Number.isFinite(seconds) ||
    seconds <= 0
  ) {
    return '';
  }

  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;

  const pad2 = (n: number) => String(n).padStart(2, '0');
  const formatted =
    hours > 0
      ? `${pad2(hours)}:${pad2(minutes)}:${pad2(secs)}`
      : `${pad2(minutes)}:${pad2(secs)}`;

  const usePersianDigits =
    typeof options === 'boolean' ? options : Boolean(options?.persianDigits);

  return usePersianDigits ? toPersianDigitsInline(formatted) : formatted;
}

export interface ParsedDurationResult {
  valid: boolean;
  seconds: number | null;
  minutes: number | null;
}

/**
 * Parses duration strings into exact seconds AND equivalent minutes:
 * - "HH:MM:SS" (e.g. "01:15:30" or "۱:۰۵:۲۰")
 * - "MM:SS" (e.g. "04:30" or "۱۲:۰۵")
 * - Unit-qualified Persian/English strings ("12 دقیقه", "90 ثانیه", "1 ساعت و 20 دقیقه", "3 دقیقه و 45 ثانیه", "90s", "15m")
 * - Plain integer ("12" / "۱۲") -> treated as minutes for 100% Stage 10 compatibility (minutes=12, seconds=720)
 */
export function parseDurationToSeconds(
  raw: string | number | null | undefined,
): ParsedDurationResult {
  if (raw === null || raw === undefined) {
    return { valid: true, seconds: null, minutes: null };
  }

  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 0 || raw > MAX_DURATION_SECONDS) {
      return { valid: false, seconds: null, minutes: null };
    }
    const sec = Math.round(raw);
    if (sec === 0) {
      return { valid: true, seconds: null, minutes: null };
    }
    return {
      valid: true,
      seconds: sec,
      minutes: Math.max(1, Math.round(sec / 60)),
    };
  }

  const normalized = normalizeToken(raw);
  if (!normalized) {
    return { valid: true, seconds: null, minutes: null };
  }

  // 1. Colon format: HH:MM:SS or MM:SS
  const colonMatch = normalized.match(/^(\d{1,3}):(\d{1,2})(?::(\d{1,2}))?$/);
  if (colonMatch) {
    const p1 = Number(colonMatch[1]);
    const p2 = Number(colonMatch[2]);
    const p3 = colonMatch[3] !== undefined ? Number(colonMatch[3]) : null;
    if (p3 !== null) {
      // HH:MM:SS
      if (p2 >= 60 || p3 >= 60) {
        return { valid: false, seconds: null, minutes: null };
      }
      const total = p1 * 3600 + p2 * 60 + p3;
      if (total <= 0 || total > MAX_DURATION_SECONDS) {
        return { valid: false, seconds: null, minutes: null };
      }
      return { valid: true, seconds: total, minutes: Math.max(1, Math.round(total / 60)) };
    }
    // MM:SS
    if (p2 >= 60) {
      return { valid: false, seconds: null, minutes: null };
    }
    const total = p1 * 60 + p2;
    if (total <= 0 || total > MAX_DURATION_SECONDS) {
      return { valid: false, seconds: null, minutes: null };
    }
    return { valid: true, seconds: total, minutes: Math.max(1, Math.round(total / 60)) };
  }

  // 2. Unit-qualified phrases (hours / minutes / seconds)
  let totalSeconds = 0;
  let matchedAnyUnit = false;

  const hourRegex = /(\d+)\s*(?:ساعت|س|hours?|hrs?|h\b)/g;
  const minRegex = /(\d+)\s*(?:دقیقه|د|minutes?|mins?|min\b|m\b)/g;
  const secRegex = /(\d+)\s*(?:ثانیه|ث|seconds?|secs?|sec\b|s\b)/g;

  for (const m of normalized.matchAll(hourRegex)) {
    totalSeconds += Number(m[1]) * 3600;
    matchedAnyUnit = true;
  }
  for (const m of normalized.matchAll(minRegex)) {
    totalSeconds += Number(m[1]) * 60;
    matchedAnyUnit = true;
  }
  for (const m of normalized.matchAll(secRegex)) {
    totalSeconds += Number(m[1]);
    matchedAnyUnit = true;
  }

  if (matchedAnyUnit) {
    if (!Number.isSafeInteger(totalSeconds) || totalSeconds <= 0 || totalSeconds > MAX_DURATION_SECONDS) {
      return { valid: false, seconds: null, minutes: null };
    }
    return {
      valid: true,
      seconds: totalSeconds,
      minutes: Math.max(1, Math.round(totalSeconds / 60)),
    };
  }

  // 3. Plain integer -> minutes (Stage 10 backward compatibility)
  const plainInt = normalized.match(/^(\d+)$/);
  if (plainInt) {
    const mins = Number(plainInt[1]);
    if (!Number.isSafeInteger(mins) || mins <= 0 || mins > 10_000) {
      return { valid: false, seconds: null, minutes: null };
    }
    return {
      valid: true,
      seconds: mins * 60,
      minutes: mins,
    };
  }

  return { valid: false, seconds: null, minutes: null };
}

/**
 * Extracts and validates a 4-digit Jalali (1200–1500) or Gregorian (1800–2150) production year.
 */
export function parseProductionYear(
  raw: string | number | null | undefined,
): { valid: boolean; year: number | null } {
  if (raw === null || raw === undefined) {
    return { valid: true, year: null };
  }
  const str = normalizeDigits(String(raw)).trim();
  if (!str) {
    return { valid: true, year: null };
  }
  const match = str.match(/(\d{4})/);
  if (!match) {
    return { valid: false, year: null };
  }
  const year = Number(match[1]);
  const isValidJalali = year >= 1200 && year <= 1500;
  const isValidGregorian = year >= 1800 && year <= 2150;
  if (!isValidJalali && !isValidGregorian) {
    return { valid: false, year: null };
  }
  return { valid: true, year };
}

export function normalizeDateText(raw: string | null | undefined): string | null {
  if (raw === null || raw === undefined) {
    return null;
  }
  const cleaned = normalizeDigits(String(raw))
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim();
  if (!cleaned) {
    return null;
  }
  return cleaned.slice(0, MAX_DATE_STRING_LENGTH);
}

export function normalizeSpeakerName(raw: string | null | undefined): string | null {
  if (raw === null || raw === undefined) {
    return null;
  }
  const cleaned = String(raw)
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) {
    return null;
  }
  return cleaned.slice(0, MAX_SPEAKER_NAME_LENGTH);
}

export function applyContentItemDefaults(
  item: ContentItem,
  impactLevels?: readonly ImpactLevel[],
): ContentItem & {
  targetGender: TargetGender;
  isInternational: boolean;
  audienceLevel: AudienceLevel;
  impactTier: ContentImpactTier;
} {
  return {
    ...item,
    targetGender: normalizeTargetGender(item.targetGender),
    isInternational: Boolean(item.isInternational),
    audienceLevel: normalizeAudienceLevel(item.audienceLevel),
    impactTier: normalizeImpactTier(item, impactLevels),
    publishedDate: item.publishedDate ?? null,
    durationSeconds:
      typeof item.durationSeconds === 'number' && Number.isFinite(item.durationSeconds)
        ? item.durationSeconds
        : null,
    productionYear:
      typeof item.productionYear === 'number' && Number.isFinite(item.productionYear)
        ? item.productionYear
        : null,
    reviewDueDate: item.reviewDueDate ?? null,
    speakerName: item.speakerName ?? null,
  };
}
