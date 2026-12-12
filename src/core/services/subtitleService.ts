import {
  CONTENT_LANGUAGE_CODES,
  CONTENT_LANGUAGE_LABELS,
  type ContentLanguageCode,
} from '../domain/content';

export const DEFAULT_CONTENT_LANGUAGE: ContentLanguageCode = 'fa';

const SRT_TIMESTAMP_LINE_RE =
  /^(\d{1,2}):(\d{2}):(\d{2})[,.](\d{3})\s*-->\s*(\d{1,2}):(\d{2}):(\d{2})[,.](\d{3})(.*)$/;

const VTT_TIMESTAMP_LINE_RE =
  /^(?:\d{1,2}:)?\d{2}:\d{2}\.\d{3}\s*-->\s*(?:\d{1,2}:)?\d{2}:\d{2}\.\d{3}/;

export function normalizeContentLanguageCode(
  code?: string | null,
): ContentLanguageCode {
  if (!code || typeof code !== 'string') {
    return DEFAULT_CONTENT_LANGUAGE;
  }
  const normalized = code.trim().toLowerCase().split(/[-_]/)[0] ?? '';
  if ((CONTENT_LANGUAGE_CODES as readonly string[]).includes(normalized)) {
    return normalized as ContentLanguageCode;
  }
  return DEFAULT_CONTENT_LANGUAGE;
}

export function getContentLanguageLabel(code?: string | null): string {
  const normalized = normalizeContentLanguageCode(code);
  return CONTENT_LANGUAGE_LABELS[normalized];
}

/**
 * Sanitizes subtitle cue text by removing unsafe HTML/script/style blocks and tags
 * while preserving safe WebVTT inline formatting tags (`<i>`, `<b>`, `<u>`).
 */
export function sanitizeSubtitleCueText(text: string): string {
  if (!text) {
    return '';
  }

  let cleaned = text
    // Strip dangerous container elements along with their inner payloads
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, '')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, '')
    .replace(/<object\b[^>]*>[\s\S]*?<\/object>/gi, '')
    .replace(/<embed\b[^>]*>/gi, '');

  // Keep only bare <i>, </i>, <b>, </b>, <u>, </u>; strip all other tags/attributes
  cleaned = cleaned.replace(/<\/?([a-zA-Z0-9-]+)(?:\s[^>]*)?>/g, (match, rawTag: string) => {
    const tag = rawTag.toLowerCase();
    if (tag === 'i' || tag === 'b' || tag === 'u') {
      const isClosing = match.startsWith('</');
      return isClosing ? `</${tag}>` : `<${tag}>`;
    }
    return '';
  });

  // Neutralize any inline javascript:/vbscript: schemes that might remain as plain text
  cleaned = cleaned.replace(/\b(?:javascript|vbscript):/gi, '');

  return cleaned;
}

function padTwoDigits(value: string): string {
  return value.length === 1 ? `0${value}` : value;
}

/**
 * Converts SubRip (.srt) text into clean, sanitized WebVTT (`WEBVTT\n\n...`).
 */
export function convertSrtToVtt(srtText: string): string {
  const normalized = (srtText ?? '')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');

  const blocks = normalized.split(/\n{2,}/);
  const outputCues: string[] = [];

  for (const rawBlock of blocks) {
    const lines = rawBlock
      .split('\n')
      .map((line) => line.trimEnd())
      .filter((line) => line.trim().length > 0);

    if (lines.length === 0) {
      continue;
    }

    let timeLineIndex = -1;
    for (let i = 0; i < lines.length; i += 1) {
      if (SRT_TIMESTAMP_LINE_RE.test(lines[i].trim())) {
        timeLineIndex = i;
        break;
      }
    }

    if (timeLineIndex === -1) {
      continue;
    }

    const timeMatch = lines[timeLineIndex].trim().match(SRT_TIMESTAMP_LINE_RE);
    if (!timeMatch) {
      continue;
    }

    const startTime = `${padTwoDigits(timeMatch[1])}:${timeMatch[2]}:${timeMatch[3]}.${timeMatch[4]}`;
    const endTime = `${padTwoDigits(timeMatch[5])}:${timeMatch[6]}:${timeMatch[7]}.${timeMatch[8]}`;
    const rawSettings = (timeMatch[9] ?? '').trim();
    // Preserve only safe WebVTT cue settings (align/line/position/size/vertical)
    const safeSettings = rawSettings
      .split(/\s+/)
      .filter((token) => /^(?:align|line|position|size|vertical):[a-zA-Z0-9.%-]+$/.test(token))
      .join(' ');
    const timeLine = safeSettings
      ? `${startTime} --> ${endTime} ${safeSettings}`
      : `${startTime} --> ${endTime}`;

    const cueTextLines = lines
      .slice(timeLineIndex + 1)
      .map((line) => sanitizeSubtitleCueText(line))
      .filter((line) => line.trim().length > 0);

    if (cueTextLines.length === 0) {
      continue;
    }

    outputCues.push(`${timeLine}\n${cueTextLines.join('\n')}`);
  }

  return outputCues.length > 0 ? `WEBVTT\n\n${outputCues.join('\n\n')}\n` : 'WEBVTT\n\n';
}

/**
 * Sanitizes an existing WebVTT document while preserving headers and valid cue timings.
 */
export function sanitizeVttText(vttText: string): string {
  const normalized = (vttText ?? '')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trimStart();

  const lines = normalized.split('\n');
  const firstLine = lines[0]?.trim() ?? '';
  const headerLine = firstLine.startsWith('WEBVTT') ? 'WEBVTT' : 'WEBVTT';
  const bodyLines = firstLine.startsWith('WEBVTT') ? lines.slice(1) : lines;

  const blocks = bodyLines.join('\n').split(/\n{2,}/);
  const safeBlocks: string[] = [];

  for (const rawBlock of blocks) {
    const trimmedBlock = rawBlock.trim();
    if (!trimmedBlock) {
      continue;
    }
    // Drop STYLE blocks to prevent CSS injection via WebVTT
    if (/^STYLE\b/i.test(trimmedBlock)) {
      continue;
    }
    if (/^NOTE\b/i.test(trimmedBlock)) {
      continue;
    }

    const blockLines = trimmedBlock.split('\n');
    const timeIdx = blockLines.findIndex((line) => VTT_TIMESTAMP_LINE_RE.test(line.trim()));
    if (timeIdx === -1) {
      continue;
    }

    const cueHeader = blockLines[timeIdx].trim();
    const textLines = blockLines
      .slice(timeIdx + 1)
      .map((line) => sanitizeSubtitleCueText(line))
      .filter((line) => line.trim().length > 0);

    if (textLines.length === 0) {
      continue;
    }

    safeBlocks.push(`${cueHeader}\n${textLines.join('\n')}`);
  }

  return safeBlocks.length > 0
    ? `${headerLine}\n\n${safeBlocks.join('\n\n')}\n`
    : `${headerLine}\n\n`;
}

export interface PreparedSubtitleVtt {
  vttText: string;
  mimeType: 'text/vtt';
  detectedEncoding?: 'utf-8' | 'windows-1256';
}

/**
 * Decodes raw subtitle bytes (.srt or .vtt) with UTF-8 / Windows-1256 auto-detection
 * and returns sanitized WebVTT text ready for Blob creation.
 */
export function prepareSubtitleVttBlob(
  bytes: Uint8Array,
  originalFileName: string,
  mimeType?: string,
): PreparedSubtitleVtt {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  let decoded = '';
  let detectedEncoding: 'utf-8' | 'windows-1256' = 'utf-8';

  try {
    const utf8 = new TextDecoder('utf-8', { fatal: true }).decode(copy);
    if (!utf8.includes('\uFFFD')) {
      decoded = utf8.replace(/^\uFEFF/, '');
    } else {
      throw new Error('UTF8_REPLACEMENT');
    }
  } catch {
    detectedEncoding = 'windows-1256';
    try {
      decoded = new TextDecoder('windows-1256', { fatal: false })
        .decode(copy)
        .replace(/^\uFEFF/, '');
    } catch {
      decoded = new TextDecoder('utf-8', { fatal: false })
        .decode(copy)
        .replace(/^\uFEFF/, '');
    }
  }

  const lowerName = (originalFileName ?? '').trim().toLowerCase();
  const lowerMime = (mimeType ?? '').trim().toLowerCase();
  const trimmedStart = decoded.trimStart();

  const looksLikeSrt =
    lowerName.endsWith('.srt') ||
    lowerMime.includes('subrip') ||
    lowerMime.includes('srt') ||
    !trimmedStart.startsWith('WEBVTT');

  const vttText = looksLikeSrt ? convertSrtToVtt(decoded) : sanitizeVttText(decoded);
  return {
    vttText,
    mimeType: 'text/vtt',
    detectedEncoding,
  };
}
