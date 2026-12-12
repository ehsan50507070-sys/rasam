import {
  MAX_SUBTITLE_FILE_SIZE_BYTES,
  STANDARD_SUBTITLE_LANGUAGES,
  type SubtitleDetectedEncoding,
  type SubtitleDirection,
} from '../domain/subtitles';

export interface DecodedSubtitleFileResult {
  text: string;
  detectedEncoding: SubtitleDetectedEncoding;
}

export interface ParsedSubtitleCue {
  index: number;
  startSeconds: number;
  endSeconds: number;
  startTimestamp: string;
  endTimestamp: string;
  settings: string;
  text: string;
}

export type SubtitleValidationCode =
  | 'MISSING_WEBVTT_HEADER'
  | 'INVALID_TIMESTAMP'
  | 'START_AFTER_OR_EQUAL_END'
  | 'NO_VALID_CUES'
  | 'OVERLAPPING_CUES'
  | 'EMPTY_CUE_TEXT';

export interface SubtitleValidationIssue {
  code: SubtitleValidationCode;
  lineNumber: number;
  cueIndex?: number;
  detail?: string;
}

export interface SubtitleValidationResult {
  isValid: boolean;
  cueCount: number;
  totalDurationSeconds: number;
  errors: SubtitleValidationIssue[];
  warnings: SubtitleValidationIssue[];
}

const RTL_LANGUAGE_CODES = new Set(['fa', 'ar', 'ur', 'he', 'ps', 'ckb', 'sd', 'yi']);

/**
 * Pure-JS Windows-1256 high-byte (0x80..0xFF) Unicode codepoint table.
 * Used as a deterministic fallback if a runtime's TextDecoder lacks 'windows-1256'.
 */
const WINDOWS_1256_HIGH_MAP: readonly number[] = [
  0x20ac, 0x067e, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021,
  0x02c6, 0x2030, 0x0679, 0x2039, 0x0152, 0x0686, 0x0698, 0x0688,
  0x06af, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014,
  0x06a9, 0x2122, 0x0691, 0x203a, 0x0153, 0x200c, 0x200d, 0x06ba,
  0x00a0, 0x060c, 0x00a2, 0x00a3, 0x00a4, 0x00a5, 0x00a6, 0x00a7,
  0x00a8, 0x00a9, 0x06be, 0x00ab, 0x00ac, 0x00ad, 0x00ae, 0x00af,
  0x00b0, 0x00b1, 0x00b2, 0x00b3, 0x00b4, 0x00b5, 0x00b6, 0x00b7,
  0x00b8, 0x00b9, 0x061b, 0x00bb, 0x00bc, 0x00bd, 0x00be, 0x061f,
  0x06c1, 0x0621, 0x0622, 0x0623, 0x0624, 0x0625, 0x0626, 0x0627,
  0x0628, 0x0629, 0x062a, 0x062b, 0x062c, 0x062d, 0x062e, 0x062f,
  0x0630, 0x0631, 0x0632, 0x0633, 0x0634, 0x0635, 0x0636, 0x00d7,
  0x0637, 0x0638, 0x0639, 0x063a, 0x0640, 0x0641, 0x0642, 0x0643,
  0x00e0, 0x0644, 0x00e2, 0x0645, 0x0646, 0x0647, 0x0648, 0x00e7,
  0x00e8, 0x00e9, 0x00ea, 0x00eb, 0x0649, 0x064a, 0x00ee, 0x00ef,
  0x064b, 0x064c, 0x064d, 0x064e, 0x00f4, 0x064f, 0x0650, 0x00f7,
  0x0651, 0x00f9, 0x0652, 0x00fb, 0x00fc, 0x200e, 0x200f, 0x06d2,
];

function decodeWindows1256Fallback(bytes: Uint8Array): string {
  const chars: string[] = new Array(bytes.length);
  for (let i = 0; i < bytes.length; i += 1) {
    const b = bytes[i];
    if (b < 0x80) {
      chars[i] = String.fromCharCode(b);
    } else {
      chars[i] = String.fromCharCode(WINDOWS_1256_HIGH_MAP[b - 0x80] ?? 0xfffd);
    }
  }
  return chars.join('');
}

function decodeAsWindows1256(bytes: Uint8Array): string {
  try {
    return new TextDecoder('windows-1256', { fatal: false }).decode(bytes);
  } catch {
    return decodeWindows1256Fallback(bytes);
  }
}

/**
 * Normalizes a subtitle language code (supports standard codes plus safe custom BCP-47 codes like 'de', 'zh-cn').
 */
export function normalizeSubtitleLanguageCode(raw: string | null | undefined): string {
  if (!raw || typeof raw !== 'string') {
    return 'fa';
  }
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/_/g, '-')
    .replace(/[^a-z0-9-]/g, '');
  if (!cleaned) {
    return 'fa';
  }
  return cleaned.slice(0, 16);
}

/**
 * Returns default human-readable label for a subtitle language code.
 */
export function getDefaultSubtitleLabel(languageCode: string): string {
  const normalized = normalizeSubtitleLanguageCode(languageCode);
  const primary = normalized.split('-')[0] ?? normalized;
  const matched = STANDARD_SUBTITLE_LANGUAGES.find((item) => item.code === primary);
  return matched ? matched.nativeLabel : normalized.toUpperCase();
}

/**
 * Detects RTL vs LTR direction for a subtitle language code.
 */
export function getSubtitleDirection(languageCode: string): SubtitleDirection {
  const normalized = normalizeSubtitleLanguageCode(languageCode);
  const primary = normalized.split('-')[0] ?? normalized;
  return RTL_LANGUAGE_CODES.has(primary) ? 'rtl' : 'ltr';
}

/**
 * Isolates BiDi text per line so punctuation in Persian/Arabic subtitles
 * does not jump to the beginning of the line, while removing unsafe override chars.
 */
export function normalizeBidiCueText(text: string, direction: SubtitleDirection): string {
  if (!text) {
    return '';
  }
  const RLI = '\u2067';
  const PDI = '\u2069';

  return text
    .split('\n')
    .map((rawLine) => {
      // Strip stray BiDi embedding/override/isolate controls before re-applying safe isolation
      const cleaned = rawLine.replace(/[\u202A-\u202E\u2066-\u2069]/g, '').trim();
      if (!cleaned) {
        return '';
      }
      if (direction === 'rtl') {
        return `${RLI}${cleaned}${PDI}`;
      }
      return cleaned;
    })
    .filter((line) => line.length > 0)
    .join('\n');
}

/**
 * Smartly decodes a subtitle file buffer with UTF-8 fatal check and automatic
 * fallback to Windows-1256 for legacy Persian/Arabic `.srt` files.
 * Enforces the 5 MB safety limit.
 */
export function decodeSubtitleFileBuffer(buffer: ArrayBuffer): DecodedSubtitleFileResult {
  if (!buffer || !(buffer instanceof ArrayBuffer)) {
    return { text: '', detectedEncoding: 'utf-8' };
  }
  if (buffer.byteLength > MAX_SUBTITLE_FILE_SIZE_BYTES) {
    throw new Error('SUBTITLE_FILE_TOO_LARGE');
  }

  const bytes = new Uint8Array(buffer);
  if (bytes.byteLength === 0) {
    return { text: '', detectedEncoding: 'utf-8' };
  }

  try {
    const utf8Text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    if (!utf8Text.includes('\uFFFD')) {
      return {
        text: utf8Text.replace(/^\uFEFF/, ''),
        detectedEncoding: 'utf-8',
      };
    }
  } catch {
    // Fall through to Windows-1256
  }

  const win1256Text = decodeAsWindows1256(bytes);
  return {
    text: win1256Text.replace(/^\uFEFF/, ''),
    detectedEncoding: 'windows-1256',
  };
}

const TIMESTAMP_TOKEN_RE = /^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})(?:[,.](\d{1,3}))?$/;
const CUE_TIMING_LINE_RE =
  /^((?:\d{1,2}:)?\d{1,2}:\d{2}(?:[,.]\d{1,3})?)\s*-->\s*((?:\d{1,2}:)?\d{1,2}:\d{2}(?:[,.]\d{1,3})?)(.*)$/;

export function parseSubtitleTimestampToSeconds(token: string): number | null {
  const match = token.trim().match(TIMESTAMP_TOKEN_RE);
  if (!match) {
    return null;
  }
  const hasHours = match[1] !== undefined;
  const hours = hasHours ? Number(match[1]) : 0;
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  const msRaw = (match[4] ?? '0').padEnd(3, '0').slice(0, 3);
  const milliseconds = Number(msRaw);

  if (
    !Number.isFinite(hours) ||
    !Number.isFinite(minutes) ||
    !Number.isFinite(seconds) ||
    !Number.isFinite(milliseconds)
  ) {
    return null;
  }
  if (minutes >= 60 || seconds >= 60 || hours < 0 || minutes < 0 || seconds < 0) {
    return null;
  }

  return hours * 3600 + minutes * 60 + seconds + milliseconds / 1000;
}

export function formatSecondsToVttTimestamp(totalSeconds: number): string {
  const safeMs = Math.max(0, Math.round(totalSeconds * 1000));
  const hours = Math.floor(safeMs / 3_600_000);
  const remAfterHours = safeMs % 3_600_000;
  const minutes = Math.floor(remAfterHours / 60_000);
  const remAfterMinutes = remAfterHours % 60_000;
  const seconds = Math.floor(remAfterMinutes / 1000);
  const ms = remAfterMinutes % 1000;

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

function filterSafeCueSettings(rawSettings: string): string {
  if (!rawSettings || !rawSettings.trim()) {
    return '';
  }
  return rawSettings
    .trim()
    .split(/\s+/)
    .filter((token) => /^(?:align|line|position|size|vertical):[a-zA-Z0-9.%-]+$/.test(token))
    .join(' ');
}

/**
 * Strips XSS payloads (`<script>`, `<iframe>`, `on*=`, `javascript:`), ASS/SSA override blocks (`{\an8}`),
 * and unsafe HTML tags/attributes while keeping only clean text and bare `<b>`, `<i>`, `<u>` tags.
 */
export function sanitizeSubtitleTextStrict(rawText: string): string {
  if (!rawText) {
    return '';
  }

  let cleaned = rawText
    // Strip ASS/SSA style override tags like {\an8}, {\pos(10,20)}, {\c&H00FF00&}
    .replace(/\{\\[^}]*\}/g, '')
    // Strip dangerous container elements along with their inner payloads
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, '')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, '')
    .replace(/<object\b[^>]*>[\s\S]*?<\/object>/gi, '')
    .replace(/<embed\b[^>]*>[\s\S]*?<\/embed>/gi, '')
    .replace(/<math\b[^>]*>[\s\S]*?<\/math>/gi, '');

  // Strip event handler attributes even if malformed / unclosed
  cleaned = cleaned.replace(/\bon[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  // Keep only bare <b>, </b>, <i>, </i>, <u>, </u>; strip all other tags & attributes
  cleaned = cleaned.replace(/<\/?([a-zA-Z][a-zA-Z0-9-]*)(?:\s[^>]*)?\/?>/g, (match, rawTag: string) => {
    const tag = rawTag.toLowerCase();
    if (tag === 'b' || tag === 'i' || tag === 'u') {
      return match.startsWith('</') ? `</${tag}>` : `<${tag}>`;
    }
    return '';
  });

  // Neutralize javascript:/vbscript:/data: pseudo-protocols in plain text
  cleaned = cleaned.replace(/\b(?:javascript|vbscript|data)\s*:/gi, '');

  return cleaned;
}

/**
 * Converts SubRip (.srt) OR raw WebVTT text into standardized, XSS-sanitized WebVTT.
 * - Removes UTF-8 BOM
 * - Normalizes `\r\n` / `\r` -> `\n`
 * - Supports `H:MM:SS,mmm`, `HH:MM:SS,mmm`, and `MM:SS,mmm` (hourless) timings
 * - Converts decimal comma `,` to `.`
 * - Removes SRT numeric sequence lines, `STYLE`, and `NOTE` blocks
 * - Prepends `WEBVTT` header
 */
export function convertSrtToVtt(rawText: string): string {
  const normalized = (rawText ?? '')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');

  const lines = normalized.split('\n');
  let startIdx = 0;
  if (lines[0]?.trim().startsWith('WEBVTT')) {
    startIdx = 1;
  }

  const body = lines.slice(startIdx).join('\n');
  const blocks = body.split(/\n{2,}/);
  const outputCues: string[] = [];

  for (const rawBlock of blocks) {
    const blockLines = rawBlock
      .split('\n')
      .map((line) => line.trimEnd())
      .filter((line) => line.trim().length > 0);

    if (blockLines.length === 0) {
      continue;
    }

    const firstTrimmed = blockLines[0].trim();
    if (/^(?:STYLE|NOTE|REGION)\b/i.test(firstTrimmed)) {
      continue;
    }

    let timingLineIndex = -1;
    for (let i = 0; i < blockLines.length; i += 1) {
      if (CUE_TIMING_LINE_RE.test(blockLines[i].trim())) {
        timingLineIndex = i;
        break;
      }
    }

    if (timingLineIndex === -1) {
      continue;
    }

    const match = blockLines[timingLineIndex].trim().match(CUE_TIMING_LINE_RE);
    if (!match) {
      continue;
    }

    const startSec = parseSubtitleTimestampToSeconds(match[1]);
    const endSec = parseSubtitleTimestampToSeconds(match[2]);
    if (startSec === null || endSec === null) {
      continue;
    }

    const startFormatted = formatSecondsToVttTimestamp(startSec);
    const endFormatted = formatSecondsToVttTimestamp(endSec);
    const safeSettings = filterSafeCueSettings(match[3] ?? '');
    const timingLine = safeSettings
      ? `${startFormatted} --> ${endFormatted} ${safeSettings}`
      : `${startFormatted} --> ${endFormatted}`;

    const textLines = blockLines
      .slice(timingLineIndex + 1)
      .map((line) => sanitizeSubtitleTextStrict(line).trim())
      .filter((line) => line.length > 0);

    if (textLines.length === 0) {
      continue;
    }

    outputCues.push(`${timingLine}\n${textLines.join('\n')}`);
  }

  return outputCues.length > 0 ? `WEBVTT\n\n${outputCues.join('\n\n')}\n` : 'WEBVTT\n\n';
}

/**
 * Parses a WebVTT string into structured cues for preview or custom overlay rendering.
 */
export function parseVttCues(vttText: string): ParsedSubtitleCue[] {
  const normalized = (vttText ?? '')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');

  const lines = normalized.split('\n');
  let startIdx = 0;
  if (lines[0]?.trim().startsWith('WEBVTT')) {
    startIdx = 1;
  }

  const blocks = lines.slice(startIdx).join('\n').split(/\n{2,}/);
  const cues: ParsedSubtitleCue[] = [];

  for (const rawBlock of blocks) {
    const blockLines = rawBlock
      .split('\n')
      .map((l) => l.trimEnd())
      .filter((l) => l.trim().length > 0);
    if (blockLines.length === 0) {
      continue;
    }
    if (/^(?:STYLE|NOTE|REGION)\b/i.test(blockLines[0].trim())) {
      continue;
    }

    const timingIdx = blockLines.findIndex((l) => CUE_TIMING_LINE_RE.test(l.trim()));
    if (timingIdx === -1) {
      continue;
    }
    const match = blockLines[timingIdx].trim().match(CUE_TIMING_LINE_RE);
    if (!match) {
      continue;
    }
    const startSec = parseSubtitleTimestampToSeconds(match[1]);
    const endSec = parseSubtitleTimestampToSeconds(match[2]);
    if (startSec === null || endSec === null) {
      continue;
    }

    const text = blockLines
      .slice(timingIdx + 1)
      .map((l) => sanitizeSubtitleTextStrict(l).trim())
      .filter((l) => l.length > 0)
      .join('\n');

    cues.push({
      index: cues.length + 1,
      startSeconds: startSec,
      endSeconds: endSec,
      startTimestamp: formatSecondsToVttTimestamp(startSec),
      endTimestamp: formatSecondsToVttTimestamp(endSec),
      settings: filterSafeCueSettings(match[3] ?? ''),
      text,
    });
  }

  return cues;
}

/**
 * Validates WebVTT subtitle text and reports structural errors, start>=end errors,
 * overlapping cue warnings, and empty cue warnings.
 */
export function validateSubtitleCues(vttText: string): SubtitleValidationResult {
  const errors: SubtitleValidationIssue[] = [];
  const warnings: SubtitleValidationIssue[] = [];

  const normalized = (vttText ?? '')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');

  const lines = normalized.split('\n');
  const firstNonEmptyIdx = lines.findIndex((l) => l.trim().length > 0);
  if (firstNonEmptyIdx === -1) {
    errors.push({ code: 'MISSING_WEBVTT_HEADER', lineNumber: 1 });
    errors.push({ code: 'NO_VALID_CUES', lineNumber: 1 });
    return { isValid: false, cueCount: 0, totalDurationSeconds: 0, errors, warnings };
  }

  if (!lines[firstNonEmptyIdx].trim().startsWith('WEBVTT')) {
    errors.push({
      code: 'MISSING_WEBVTT_HEADER',
      lineNumber: firstNonEmptyIdx + 1,
    });
  }

  let cueCount = 0;
  let totalDurationSeconds = 0;
  let prevEndSeconds: number | null = null;

  let i = firstNonEmptyIdx + (lines[firstNonEmptyIdx].trim().startsWith('WEBVTT') ? 1 : 0);

  while (i < lines.length) {
    // Skip blank lines
    while (i < lines.length && lines[i].trim().length === 0) {
      i += 1;
    }
    if (i >= lines.length) {
      break;
    }

    const blockStartLine = i + 1;
    const blockLines: { text: string; lineNumber: number }[] = [];
    while (i < lines.length && lines[i].trim().length > 0) {
      blockLines.push({ text: lines[i], lineNumber: i + 1 });
      i += 1;
    }

    const firstTrimmed = blockLines[0].text.trim();
    if (/^(?:STYLE|NOTE|REGION)\b/i.test(firstTrimmed)) {
      continue;
    }

    const arrowIdx = blockLines.findIndex((entry) => entry.text.includes('-->'));
    if (arrowIdx === -1) {
      // Standalone block without timing arrow
      errors.push({
        code: 'INVALID_TIMESTAMP',
        lineNumber: blockStartLine,
        detail: firstTrimmed.slice(0, 60),
      });
      continue;
    }

    const timingEntry = blockLines[arrowIdx];
    const match = timingEntry.text.trim().match(CUE_TIMING_LINE_RE);
    if (!match) {
      errors.push({
        code: 'INVALID_TIMESTAMP',
        lineNumber: timingEntry.lineNumber,
        detail: timingEntry.text.trim().slice(0, 60),
      });
      continue;
    }

    const startSec = parseSubtitleTimestampToSeconds(match[1]);
    const endSec = parseSubtitleTimestampToSeconds(match[2]);
    if (startSec === null || endSec === null) {
      errors.push({
        code: 'INVALID_TIMESTAMP',
        lineNumber: timingEntry.lineNumber,
        detail: timingEntry.text.trim().slice(0, 60),
      });
      continue;
    }

    cueCount += 1;

    if (startSec >= endSec) {
      errors.push({
        code: 'START_AFTER_OR_EQUAL_END',
        lineNumber: timingEntry.lineNumber,
        cueIndex: cueCount,
        detail: `${match[1]} --> ${match[2]}`,
      });
    }

    if (prevEndSeconds !== null && startSec < prevEndSeconds - 0.001) {
      warnings.push({
        code: 'OVERLAPPING_CUES',
        lineNumber: timingEntry.lineNumber,
        cueIndex: cueCount,
      });
    }

    if (endSec > totalDurationSeconds) {
      totalDurationSeconds = endSec;
    }
    prevEndSeconds = Math.max(prevEndSeconds ?? 0, endSec);

    const payloadLines = blockLines
      .slice(arrowIdx + 1)
      .map((entry) => sanitizeSubtitleTextStrict(entry.text).trim())
      .filter((t) => t.length > 0);

    if (payloadLines.length === 0) {
      warnings.push({
        code: 'EMPTY_CUE_TEXT',
        lineNumber: timingEntry.lineNumber,
        cueIndex: cueCount,
      });
    }
  }

  if (cueCount === 0) {
    errors.push({ code: 'NO_VALID_CUES', lineNumber: 1 });
  }

  return {
    isValid: errors.length === 0 && cueCount > 0,
    cueCount,
    totalDurationSeconds: Math.round(totalDurationSeconds * 1000) / 1000,
    errors,
    warnings,
  };
}

/**
 * Shifts all cue timings in a WebVTT document by `deltaSeconds`.
 * - Enforces a zero floor (`00:00:00.000`).
 * - Guarantees at least `100ms` (0.1s) gap between `start` and `end` so no malformed cue is generated.
 */
export function shiftSubtitleTiming(vttText: string, deltaSeconds: number): string {
  const safeDelta = Number.isFinite(deltaSeconds) ? deltaSeconds : 0;
  const normalized = (vttText ?? '')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');

  const lines = normalized.split('\n');
  let hasHeader = false;
  let startIdx = 0;
  if (lines[0]?.trim().startsWith('WEBVTT')) {
    hasHeader = true;
    startIdx = 1;
  }

  const shiftedLines: string[] = hasHeader ? ['WEBVTT'] : ['WEBVTT', ''];

  for (let i = startIdx; i < lines.length; i += 1) {
    const line = lines[i];
    const match = line.trim().match(CUE_TIMING_LINE_RE);
    if (!match) {
      shiftedLines.push(line);
      continue;
    }

    const startSec = parseSubtitleTimestampToSeconds(match[1]);
    const endSec = parseSubtitleTimestampToSeconds(match[2]);
    if (startSec === null || endSec === null) {
      shiftedLines.push(line);
      continue;
    }

    const nextStart = Math.max(0, startSec + safeDelta);
    const rawNextEnd = Math.max(0, endSec + safeDelta);
    const nextEnd = Math.max(nextStart + 0.1, rawNextEnd);
    const safeSettings = filterSafeCueSettings(match[3] ?? '');

    const timingLine = safeSettings
      ? `${formatSecondsToVttTimestamp(nextStart)} --> ${formatSecondsToVttTimestamp(nextEnd)} ${safeSettings}`
      : `${formatSecondsToVttTimestamp(nextStart)} --> ${formatSecondsToVttTimestamp(nextEnd)}`;
    shiftedLines.push(timingLine);
  }

  const joined = shiftedLines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd();
  return `${joined}\n`;
}

/**
 * Applies BiDi isolation to every cue's text lines in a WebVTT document for safe player rendering.
 */
export function applyBidiToVttText(vttText: string, languageCode: string): string {
  const direction = getSubtitleDirection(languageCode);
  const cues = parseVttCues(vttText);
  if (cues.length === 0) {
    return vttText.startsWith('WEBVTT') ? vttText : `WEBVTT\n\n`;
  }

  const blocks = cues.map((cue) => {
    const header = cue.settings
      ? `${cue.startTimestamp} --> ${cue.endTimestamp} ${cue.settings}`
      : `${cue.startTimestamp} --> ${cue.endTimestamp}`;
    const bidiText = normalizeBidiCueText(cue.text, direction);
    return `${header}\n${bidiText}`;
  });

  return `WEBVTT\n\n${blocks.join('\n\n')}\n`;
}
