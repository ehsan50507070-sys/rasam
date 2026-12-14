import type { IClock } from '../abstractions/IClock';
import type { IContentRepository } from '../abstractions/contentRepository';
import type { IFileStorage } from '../abstractions/fileStorage';
import type { ILogger } from '../abstractions/ILogger';
import type { IContentSubtitleRepository } from '../abstractions/subtitleRepository';
import type { ITaxonomyRepository } from '../abstractions/taxonomyRepository';
import {
  ContentFileKind,
  ContentStatus,
  FileStorageType,
  isContentSoftDeleted,
  type ContentFile,
  type ContentItem,
  type ContentSource,
} from '../domain/content';
import type { ContentSubtitle } from '../domain/subtitles';
import type { AgeGroup, Tag } from '../domain/taxonomy';
import {
  formatDurationSeconds,
  normalizeAudienceLevel,
  normalizeImpactTier,
} from './contentIdentityService';
import { parseVttCues } from './subtitleToolService';

export const OFFLINE_BUNDLE_SCHEMA_VERSION = 1;

const LOCAL_FILE_HEADER_SIG = 0x04034b50;
const CENTRAL_DIR_HEADER_SIG = 0x02014b50;
const EOCD_SIG = 0x06054b50;
const UTF8_GENERAL_FLAG = 0x0800;

const utf8Encoder = new TextEncoder();

const CRC32_TABLE: Uint32Array = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function computeCrc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export interface ZipStoreEntry {
  name: string;
  bytes: Uint8Array;
}

function toDosTimeDate(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, Math.min(2107, date.getUTCFullYear()));
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  const hours = date.getUTCHours();
  const minutes = date.getUTCMinutes();
  const seconds = Math.floor(date.getUTCSeconds() / 2);
  const dosTime = ((hours & 0x1f) << 11) | ((minutes & 0x3f) << 5) | (seconds & 0x1f);
  const dosDate = (((year - 1980) & 0x7f) << 9) | ((month & 0x0f) << 5) | (day & 0x1f);
  return { dosTime, dosDate };
}

/**
 * Pure-JS Store-mode (Method 0, uncompressed + CRC-32) ZIP builder.
 * Ideal for MP4/MP3 media bundles: avoids browser OOM / tab hangs caused by DEFLATE on large video files.
 */
export function buildStoreZip(entries: readonly ZipStoreEntry[], nowDate = new Date()): Uint8Array {
  const { dosTime, dosDate } = toDosTimeDate(nowDate);
  const prepared = entries.map((entry) => {
    const safeName = sanitizeZipEntryPath(entry.name);
    const nameBytes = utf8Encoder.encode(safeName);
    const crc = computeCrc32(entry.bytes);
    return {
      name: safeName,
      nameBytes,
      bytes: entry.bytes,
      crc,
      localHeaderOffset: 0,
    };
  });

  let localTotalSize = 0;
  let centralTotalSize = 0;
  for (const item of prepared) {
    item.localHeaderOffset = localTotalSize;
    localTotalSize += 30 + item.nameBytes.length + item.bytes.length;
    centralTotalSize += 46 + item.nameBytes.length;
  }

  const totalSize = localTotalSize + centralTotalSize + 22;
  const out = new Uint8Array(totalSize);
  const view = new DataView(out.buffer);
  let cursor = 0;

  // 1. Local file headers + file bytes
  for (const item of prepared) {
    view.setUint32(cursor, LOCAL_FILE_HEADER_SIG, true);
    view.setUint16(cursor + 4, 20, true); // version needed: 2.0
    view.setUint16(cursor + 6, UTF8_GENERAL_FLAG, true);
    view.setUint16(cursor + 8, 0, true); // compression method 0 = Store
    view.setUint16(cursor + 10, dosTime, true);
    view.setUint16(cursor + 12, dosDate, true);
    view.setUint32(cursor + 14, item.crc, true);
    view.setUint32(cursor + 18, item.bytes.length, true);
    view.setUint32(cursor + 22, item.bytes.length, true);
    view.setUint16(cursor + 26, item.nameBytes.length, true);
    view.setUint16(cursor + 28, 0, true); // extra field length
    cursor += 30;
    out.set(item.nameBytes, cursor);
    cursor += item.nameBytes.length;
    out.set(item.bytes, cursor);
    cursor += item.bytes.length;
  }

  const centralDirOffset = cursor;

  // 2. Central directory headers
  for (const item of prepared) {
    view.setUint32(cursor, CENTRAL_DIR_HEADER_SIG, true);
    view.setUint16(cursor + 4, 20, true); // version made by
    view.setUint16(cursor + 6, 20, true); // version needed
    view.setUint16(cursor + 8, UTF8_GENERAL_FLAG, true);
    view.setUint16(cursor + 10, 0, true); // Store
    view.setUint16(cursor + 12, dosTime, true);
    view.setUint16(cursor + 14, dosDate, true);
    view.setUint32(cursor + 16, item.crc, true);
    view.setUint32(cursor + 20, item.bytes.length, true);
    view.setUint32(cursor + 24, item.bytes.length, true);
    view.setUint16(cursor + 28, item.nameBytes.length, true);
    view.setUint16(cursor + 30, 0, true); // extra
    view.setUint16(cursor + 32, 0, true); // comment
    view.setUint16(cursor + 34, 0, true); // disk start
    view.setUint16(cursor + 36, 0, true); // internal attrs
    view.setUint32(cursor + 38, 0, true); // external attrs
    view.setUint32(cursor + 42, item.localHeaderOffset, true);
    cursor += 46;
    out.set(item.nameBytes, cursor);
    cursor += item.nameBytes.length;
  }

  // 3. End of Central Directory (EOCD)
  view.setUint32(cursor, EOCD_SIG, true);
  view.setUint16(cursor + 4, 0, true); // disk number
  view.setUint16(cursor + 6, 0, true); // disk where central dir starts
  view.setUint16(cursor + 8, prepared.length, true);
  view.setUint16(cursor + 10, prepared.length, true);
  view.setUint32(cursor + 12, centralTotalSize, true);
  view.setUint32(cursor + 16, centralDirOffset, true);
  view.setUint16(cursor + 20, 0, true); // comment length

  return out;
}

/**
 * Lightweight reader for verifying Store-mode ZIP archives (used in tests and self-checks).
 */
export function extractStoreZipEntries(zipBytes: Uint8Array): Map<string, Uint8Array> {
  const result = new Map<string, Uint8Array>();
  const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength);
  const decoder = new TextDecoder('utf-8');
  let offset = 0;

  while (offset + 30 <= zipBytes.byteLength) {
    const sig = view.getUint32(offset, true);
    if (sig !== LOCAL_FILE_HEADER_SIG) {
      break;
    }
    const compSize = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const nameStart = offset + 30;
    const dataStart = nameStart + nameLen + extraLen;
    const dataEnd = dataStart + compSize;
    if (dataEnd > zipBytes.byteLength) {
      break;
    }
    const name = decoder.decode(zipBytes.subarray(nameStart, nameStart + nameLen));
    result.set(name, zipBytes.subarray(dataStart, dataEnd));
    offset = dataEnd;
  }

  return result;
}

/**
 * Sanitizes filenames against OS-forbidden chars (`/\:*?"<>|`), control chars, and path traversal (`..`).
 */
export function sanitizeBundleFileName(raw: string, fallback = 'content'): string {
  const cleaned = String(raw || '')
    .replace(/\.\.+/g, '-')
    .replace(/[/\\:*?"<>|\x00-\x1f]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[.-]+|[.-]+$/g, '')
    .slice(0, 80);
  return cleaned || fallback;
}

function sanitizeZipEntryPath(raw: string): string {
  const parts = String(raw || '')
    .replace(/\\/g, '/')
    .split('/')
    .map((seg) => sanitizeBundleFileName(seg, ''))
    .filter((seg) => seg.length > 0 && seg !== '.' && seg !== '..');
  return parts.length > 0 ? parts.join('/') : 'file.bin';
}

function formatSrtTimestamp(seconds: number): string {
  const safeMs = Math.max(0, Math.round(seconds * 1000));
  const h = Math.floor(safeMs / 3_600_000);
  const m = Math.floor((safeMs % 3_600_000) / 60_000);
  const s = Math.floor((safeMs % 60_000) / 1000);
  const ms = safeMs % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

/**
 * Converts WebVTT subtitle content into standard SubRip (.srt) format for TVs, VLC, and offline players.
 */
export function vttToSrt(vttContent: string): string {
  const cues = parseVttCues(vttContent);
  if (cues.length === 0) {
    return '';
  }
  const blocks: string[] = [];
  for (let i = 0; i < cues.length; i += 1) {
    const cue = cues[i];
    const start = formatSrtTimestamp(cue.startSeconds);
    const end = formatSrtTimestamp(cue.endSeconds);
    const text = cue.text.replace(/\r?\n/g, '\r\n');
    blocks.push(`${i + 1}\r\n${start} --> ${end}\r\n${text}`);
  }
  return `${blocks.join('\r\n\r\n')}\r\n`;
}

export function encodeSrtWithUtf8Bom(srtText: string): Uint8Array {
  const withBom = srtText.startsWith('\uFEFF') ? srtText : `\uFEFF${srtText}`;
  return utf8Encoder.encode(withBom);
}

/**
 * Strictly escapes untrusted strings for safe inclusion in offline `spec-card.html`.
 */
export function escapeHtml(raw: string | null | undefined): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/`/g, '&#96;');
}

function stripHtmlToPlainText(html: string | null | undefined): string {
  if (!html) return '';
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export interface OfflineSpecCardInput {
  item: ContentItem;
  ageGroupNames: string[];
  tagNames: string[];
  sources: ContentSource[];
  subtitleFileNames: string[];
  mediaFileName: string | null;
  externalPlayUrl: string | null;
  impactLabelFa: string;
  generatedAtIso: string;
}

/**
 * Builds a completely offline, printable RTL Persian `spec-card.html`:
 * - Zero `<script>` tags
 * - Zero external CDN links (fonts, images, stylesheets)
 * - Complete HTML escaping of every user/editorial field against XSS
 */
export function buildOfflineSpecCardHtml(input: OfflineSpecCardInput): string {
  const { item } = input;
  const genderFa =
    item.targetGender === 'male'
      ? 'پسران'
      : item.targetGender === 'female'
        ? 'دختران'
        : 'عمومی (پسران و دختران)';
  const audienceFa = normalizeAudienceLevel(item.audienceLevel) === 'elite' ? 'نخبگانی' : 'عمومی';
  const durationFa =
    typeof item.durationSeconds === 'number' && item.durationSeconds > 0
      ? formatDurationSeconds(item.durationSeconds)
      : item.readWatchMinutes
        ? `${item.readWatchMinutes} دقیقه`
        : 'ثبت نشده';
  const plainNotes = stripHtmlToPlainText(item.body);

  const safeExternalUrl =
    input.externalPlayUrl && /^https?:\/\//i.test(input.externalPlayUrl.trim())
      ? input.externalPlayUrl.trim()
      : null;

  const sourcesHtml =
    input.sources.length > 0
      ? `<ul>${input.sources
          .map((src) => {
            const safeUrl = src.url && /^https?:\/\//i.test(src.url.trim()) ? src.url.trim() : null;
            return `<li><strong>${escapeHtml(src.title)}</strong>${
              safeUrl ? ` — <span dir="ltr">${escapeHtml(safeUrl)}</span>` : ''
            }${src.note ? `<div class="muted">${escapeHtml(src.note)}</div>` : ''}</li>`;
          })
          .join('')}</ul>`
      : '<p class="muted">منبعی ثبت نشده است.</p>';

  const subtitlesHtml =
    input.subtitleFileNames.length > 0
      ? `<ul>${input.subtitleFileNames
          .map((name) => `<li dir="ltr" class="mono">${escapeHtml(name)}</li>`)
          .join('')}</ul>`
      : '<p class="muted">زیرنویسی همراه این محتوا وجود ندارد.</p>';

  const tagsHtml =
    input.tagNames.length > 0
      ? `<div class="chips">${input.tagNames
          .map((tag) => `<span class="chip">${escapeHtml(tag)}</span>`)
          .join('')}</div>`
      : '<p class="muted">برچسبی ثبت نشده است.</p>';

  return `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>کارت مشخصات مربی — ${escapeHtml(item.title)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px;
      font-family: Tahoma, "Segoe UI", Arial, sans-serif;
      color: #1e293b;
      background: #f8fafc;
      line-height: 1.75;
    }
    .sheet {
      max-width: 820px;
      margin: 0 auto;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 12px;
      padding: 24px 28px;
    }
    .header {
      border-bottom: 2px solid #0f766e;
      padding-bottom: 14px;
      margin-bottom: 18px;
    }
    .brand { font-size: 12px; color: #0f766e; font-weight: bold; }
    h1 { margin: 6px 0 8px; font-size: 22px; color: #0f172a; }
    h2 { margin: 18px 0 8px; font-size: 15px; color: #0f766e; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
    .summary { font-size: 14px; color: #334155; margin: 0; }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
      gap: 10px;
      margin: 16px 0;
    }
    .meta-box {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 8px 12px;
    }
    .meta-label { font-size: 11px; color: #64748b; display: block; }
    .meta-value { font-size: 13px; font-weight: bold; color: #0f172a; }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .chip {
      display: inline-block;
      padding: 2px 10px;
      border-radius: 999px;
      font-size: 12px;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
    }
    .notice {
      background: #fffbeb;
      border: 1px solid #fcd34d;
      border-radius: 8px;
      padding: 10px 14px;
      font-size: 13px;
      margin: 12px 0;
    }
    .guide {
      background: #f0fdfa;
      border: 1px solid #99f6e4;
      border-radius: 8px;
      padding: 12px 16px;
      font-size: 13px;
      margin-top: 14px;
    }
    .mono { font-family: ui-monospace, Consolas, monospace; font-size: 12px; }
    .muted { color: #64748b; font-size: 13px; }
    .notes { white-space: pre-wrap; font-size: 13px; background: #f8fafc; padding: 12px; border-radius: 8px; border: 1px solid #e2e8f0; }
    footer { margin-top: 20px; padding-top: 10px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #64748b; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
    @media print {
      body { background: #ffffff; padding: 0; }
      .sheet { border: none; padding: 0; max-width: none; }
    }
  </style>
</head>
<body>
  <article class="sheet">
    <header class="header">
      <div class="brand">بانک محتوای رسام — کارت مشخصات پخش آفلاین مربیان</div>
      <h1>${escapeHtml(item.title)}</h1>
      <p class="summary">${escapeHtml(item.summary)}</p>
    </header>

    <section class="grid">
      <div class="meta-box"><span class="meta-label">گروه سنی</span><span class="meta-value">${escapeHtml(input.ageGroupNames.join('، ') || 'همه سنین')}</span></div>
      <div class="meta-box"><span class="meta-label">جنسیت مخاطب</span><span class="meta-value">${escapeHtml(genderFa)}</span></div>
      <div class="meta-box"><span class="meta-label">سطح مخاطب</span><span class="meta-value">${escapeHtml(audienceFa)}</span></div>
      <div class="meta-box"><span class="meta-label">اثرگذاری</span><span class="meta-value">${escapeHtml(input.impactLabelFa)}</span></div>
      <div class="meta-box"><span class="meta-label">مدت زمان</span><span class="meta-value">${escapeHtml(durationFa)}</span></div>
      <div class="meta-box"><span class="meta-label">سال ساخت</span><span class="meta-value">${escapeHtml(item.productionYear ? String(item.productionYear) : 'ثبت نشده')}</span></div>
      <div class="meta-box"><span class="meta-label">گوینده / ارائه‌دهنده</span><span class="meta-value">${escapeHtml(item.speakerName || 'ثبت نشده')}</span></div>
      <div class="meta-box"><span class="meta-label">قالب محتوا</span><span class="meta-value">${escapeHtml(item.format)}</span></div>
    </section>

    ${
      input.mediaFileName
        ? `<div class="notice"><strong>فایل رسانه همراه بسته:</strong> <span dir="ltr" class="mono">${escapeHtml(input.mediaFileName)}</span></div>`
        : `<div class="notice"><strong>بسته بدون فایل ویدئو/صوت (لینک خارجی یا استریم):</strong> این اثر در میزبان خارجی یا به‌صورت استریم آنلاین قرار دارد.${
            safeExternalUrl
              ? ` نشانی پخش آنلاین: <span dir="ltr" class="mono">${escapeHtml(safeExternalUrl)}</span>`
              : ''
          }</div>`
    }

    <h2>برچسب‌ها</h2>
    ${tagsHtml}

    <h2>منابع معتبر</h2>
    ${sourcesHtml}

    ${
      plainNotes
        ? `<h2>متن و یادداشت مربی</h2><div class="notes">${escapeHtml(plainNotes.slice(0, 6000))}</div>`
        : ''
    }

    <h2>فایل‌های زیرنویس همراه</h2>
    ${subtitlesHtml}

    <section class="guide">
      <strong>راهنمای سریع فعال‌سازی زیرنویس در VLC، PotPlayer و تلویزیون:</strong>
      <ol>
        <li>تمام فایل‌های داخل این فایل ZIP را در یک پوشه واحد از حالت فشرده خارج (Extract) کنید.</li>
        <li>فایل رسانه (<span dir="ltr" class="mono">${escapeHtml(input.mediaFileName || 'media.mp4')}</span>) را با VLC یا پلیر تلویزیون باز کنید؛ زیرنویس هم‌نام (<code>.srt</code> / <code>.vtt</code>) به‌صورت خودکار بارگذاری می‌شود.</li>
        <li>در صورت نیاز به تغییر زبان، در VLC از منوی <strong>Subtitle → Sub Track</strong> زبان دلخواه را انتخاب کنید.</li>
      </ol>
    </section>

    <footer>
      <span>شناسه محتوا: ${escapeHtml(String(item.id))} (${escapeHtml(item.slug)})</span>
      <span dir="ltr">Generated UTC: ${escapeHtml(input.generatedAtIso)}</span>
    </footer>
  </article>
</body>
</html>`;
}

export interface OfflineBundleInspection {
  ok: boolean;
  statusCode: 200 | 403 | 404;
  errorCode?: 'NOT_FOUND' | 'BUNDLE_NOT_ALLOWED';
  messageKey?: string;
  contentId?: number;
  title?: string;
  zipFileName?: string;
  mediaIncluded?: boolean;
  mediaFileName?: string | null;
  externalPlayUrl?: string | null;
  mediaUnavailableReason?: 'external_or_stream' | 'no_media_file' | null;
  subtitleCount?: number;
  estimatedBytes?: number;
  includedFiles?: string[];
}

export interface OfflineBundleBuildResult {
  ok: boolean;
  statusCode: 200 | 403 | 404;
  errorCode?: 'NOT_FOUND' | 'BUNDLE_NOT_ALLOWED';
  messageKey?: string;
  zipFileName?: string;
  zipBytes?: Uint8Array;
  mediaIncluded?: boolean;
  externalPlayUrl?: string | null;
  includedFiles?: string[];
  subtitleCount?: number;
}

function guessMediaExtension(file: ContentFile | null, format: ContentItem['format']): string {
  if (file?.originalFileName) {
    const dot = file.originalFileName.lastIndexOf('.');
    if (dot > 0 && dot < file.originalFileName.length - 1) {
      const ext = file.originalFileName
        .slice(dot + 1)
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');
      if (ext && ext.length <= 6) {
        return ext;
      }
    }
  }
  const mime = (file?.mimeType ?? '').toLowerCase();
  if (mime.includes('mp4')) return 'mp4';
  if (mime.includes('webm')) return 'webm';
  if (mime.includes('mpeg') || mime.includes('mp3')) return 'mp3';
  if (mime.includes('ogg')) return 'ogg';
  if (mime.includes('wav')) return 'wav';
  if (mime.includes('pdf')) return 'pdf';
  if (format === 'Audio') return 'mp3';
  if (format === 'Pdf' || format === 'Book') return 'pdf';
  return 'mp4';
}

function isAdaptiveStreamFile(file: ContentFile | null): boolean {
  if (!file) return false;
  if (file.kind === ContentFileKind.StreamManifest) return true;
  if (file.streamProtocol === 'hls' || file.streamProtocol === 'dash') return true;
  const target = `${file.externalUrl ?? ''} ${file.originalFileName ?? ''}`.toLowerCase();
  return target.includes('.m3u8') || target.includes('.mpd');
}

export class OfflineBundleService {
  private readonly contentRepository: IContentRepository;
  private readonly taxonomyRepository: ITaxonomyRepository;
  private readonly subtitleRepository: IContentSubtitleRepository;
  private readonly fileStorage: IFileStorage;
  private readonly clock: IClock;
  private readonly logger: ILogger;

  constructor(deps: {
    contentRepository: IContentRepository;
    taxonomyRepository: ITaxonomyRepository;
    subtitleRepository: IContentSubtitleRepository;
    fileStorage: IFileStorage;
    clock: IClock;
    logger: ILogger;
  }) {
    this.contentRepository = deps.contentRepository;
    this.taxonomyRepository = deps.taxonomyRepository;
    this.subtitleRepository = deps.subtitleRepository;
    this.fileStorage = deps.fileStorage;
    this.clock = deps.clock;
    this.logger = deps.logger;
  }

  private pickPrimaryMediaFile(files: readonly ContentFile[]): {
    localFile: ContentFile | null;
    externalUrl: string | null;
    isExternalOrStream: boolean;
  } {
    const mainCandidates = files.filter((f) => f.kind === ContentFileKind.Main);
    const localMain =
      mainCandidates.find(
        (f) =>
          f.storageType === FileStorageType.Local &&
          Boolean(f.storageKey) &&
          !isAdaptiveStreamFile(f),
      ) ?? null;

    if (localMain) {
      return { localFile: localMain, externalUrl: localMain.externalUrl ?? null, isExternalOrStream: false };
    }

    const externalMain =
      mainCandidates.find((f) => Boolean(f.externalUrl)) ??
      files.find((f) => f.kind === ContentFileKind.StreamManifest && Boolean(f.externalUrl)) ??
      null;

    if (externalMain) {
      return {
        localFile: null,
        externalUrl: externalMain.externalUrl ?? null,
        isExternalOrStream: true,
      };
    }

    return { localFile: null, externalUrl: null, isExternalOrStream: false };
  }

  private validatePublicBundleEligibility(
    item: ContentItem | null,
    allowUnpublished = false,
  ): { ok: true; item: ContentItem } | { ok: false; statusCode: 403 | 404; errorCode: 'NOT_FOUND' | 'BUNDLE_NOT_ALLOWED'; messageKey: string } {
    if (!item) {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'NOT_FOUND',
        messageKey: 'notFound.title',
      };
    }
    if (isContentSoftDeleted(item)) {
      return {
        ok: false,
        statusCode: 403,
        errorCode: 'BUNDLE_NOT_ALLOWED',
        messageKey: 'educator47.bundle.error.notAllowed',
      };
    }
    if (!allowUnpublished && item.status !== ContentStatus.Published) {
      return {
        ok: false,
        statusCode: 403,
        errorCode: 'BUNDLE_NOT_ALLOWED',
        messageKey: 'educator47.bundle.error.notAllowed',
      };
    }
    return { ok: true, item };
  }

  public async inspectBundleAsync(
    contentId: number,
    options?: { allowUnpublished?: boolean },
  ): Promise<OfflineBundleInspection> {
    const item = await this.contentRepository.getContentItemById(contentId);
    const check = this.validatePublicBundleEligibility(item, options?.allowUnpublished);
    if (!check.ok) {
      return check;
    }

    const [files, subtitles] = await Promise.all([
      this.contentRepository.getFilesByContentId(contentId),
      this.subtitleRepository.getSubtitlesByContentIdAsync(contentId),
    ]);

    const usableSubtitles = subtitles.filter(
      (s: ContentSubtitle) => typeof s.vttContent === 'string' && s.vttContent.trim().length > 0,
    );
    const picked = this.pickPrimaryMediaFile(files);
    const safeSlug = sanitizeBundleFileName(check.item.slug || String(check.item.id), `item-${check.item.id}`);
    const zipFileName = `rassam-${safeSlug}-offline.zip`;

    const includedFiles: string[] = [];
    let estimatedBytes = 12_000; // spec-card.html + metadata.json overhead
    let mediaFileName: string | null = null;
    let mediaIncluded = false;

    if (picked.localFile && picked.localFile.storageKey) {
      const ext = guessMediaExtension(picked.localFile, check.item.format);
      mediaFileName = `media.${ext}`;
      mediaIncluded = true;
      includedFiles.push(mediaFileName);
      estimatedBytes += Math.max(0, picked.localFile.sizeBytes ?? 0);
    }

    for (const sub of usableSubtitles) {
      const safeLang = sanitizeBundleFileName(sub.languageCode, 'fa');
      includedFiles.push(`media.${safeLang}.vtt`);
      includedFiles.push(`media.${safeLang}.srt`);
      estimatedBytes += sub.vttContent.length * 4;
    }

    if (!mediaIncluded && picked.externalUrl) {
      includedFiles.push('online-link.txt');
    }

    includedFiles.push('spec-card.html');
    includedFiles.push('metadata.json');

    return {
      ok: true,
      statusCode: 200,
      contentId: check.item.id,
      title: check.item.title,
      zipFileName,
      mediaIncluded,
      mediaFileName,
      externalPlayUrl: picked.externalUrl,
      mediaUnavailableReason: mediaIncluded
        ? null
        : picked.isExternalOrStream
          ? 'external_or_stream'
          : 'no_media_file',
      subtitleCount: usableSubtitles.length,
      estimatedBytes,
      includedFiles,
    };
  }

  public async buildOfflineBundleAsync(
    contentId: number,
    options?: {
      allowUnpublished?: boolean;
      onProgress?: (percent: number, stageKey: string) => void;
    },
  ): Promise<OfflineBundleBuildResult> {
    const item = await this.contentRepository.getContentItemById(contentId);
    const check = this.validatePublicBundleEligibility(item, options?.allowUnpublished);
    if (!check.ok) {
      return check;
    }

    options?.onProgress?.(10, 'educator47.bundle.progress.collecting');

    const [
      files,
      sources,
      subtitles,
      ageGroupIds,
      tagIds,
      allAgeGroups,
      allTags,
      allImpactLevels,
    ] = await Promise.all([
      this.contentRepository.getFilesByContentId(contentId),
      this.contentRepository.getSourcesByContentId(contentId),
      this.subtitleRepository.getSubtitlesByContentIdAsync(contentId),
      this.contentRepository.getAgeGroupIdsByContentId(contentId),
      this.contentRepository.getTagIdsByContentId(contentId),
      this.taxonomyRepository.getAllAgeGroups(),
      this.taxonomyRepository.getAllTags(),
      this.taxonomyRepository.getAllImpactLevels(),
    ]);

    const entries: ZipStoreEntry[] = [];
    const picked = this.pickPrimaryMediaFile(files);
    let mediaFileName: string | null = null;
    let mediaIncluded = false;

    options?.onProgress?.(35, 'educator47.bundle.progress.media');

    if (picked.localFile && picked.localFile.storageKey) {
      try {
        const stored = await this.fileStorage.openReadAsync(picked.localFile.storageKey);
        if (stored && stored.bytes && stored.bytes.byteLength > 0) {
          const ext = guessMediaExtension(picked.localFile, check.item.format);
          mediaFileName = `media.${ext}`;
          entries.push({
            name: mediaFileName,
            bytes: stored.bytes,
          });
          mediaIncluded = true;
        }
      } catch {
        // Non-fatal fallback: continue building package without media blob
        mediaIncluded = false;
      }
    }

    options?.onProgress?.(60, 'educator47.bundle.progress.subtitles');

    const subtitleFileNames: string[] = [];
    const subtitleManifest: Array<{
      languageCode: string;
      label: string;
      direction: string;
      isDefault: boolean;
      vttFile: string;
      srtFile: string;
    }> = [];

    const usedLangs = new Set<string>();
    for (const sub of subtitles as ContentSubtitle[]) {
      if (!sub.vttContent || !sub.vttContent.trim()) {
        continue;
      }
      let safeLang = sanitizeBundleFileName(sub.languageCode, 'fa');
      if (usedLangs.has(safeLang)) {
        safeLang = `${safeLang}-${sub.id}`;
      }
      usedLangs.add(safeLang);

      const vttFile = `media.${safeLang}.vtt`;
      const srtFile = `media.${safeLang}.srt`;

      entries.push({
        name: vttFile,
        bytes: utf8Encoder.encode(sub.vttContent),
      });

      const srtText = vttToSrt(sub.vttContent);
      entries.push({
        name: srtFile,
        bytes: encodeSrtWithUtf8Bom(srtText),
      });

      subtitleFileNames.push(vttFile, srtFile);
      subtitleManifest.push({
        languageCode: sub.languageCode,
        label: sub.label,
        direction: sub.direction,
        isDefault: Boolean(sub.isDefault),
        vttFile,
        srtFile,
      });
    }

    if (!mediaIncluded && picked.externalUrl) {
      const guideText = [
        `عنوان: ${check.item.title}`,
        'توجه: این محتوا به‌صورت لینک خارجی یا استریم آنلاین ثبت شده و فایل ویدئو داخل این بسته نیست.',
        `نشانی پخش آنلاین: ${picked.externalUrl}`,
        'کارت مشخصات چاپی (spec-card.html) و تمام زیرنویس‌های همراه داخل این بسته ذخیره شده‌اند.',
      ].join('\r\n');
      entries.push({
        name: 'online-link.txt',
        bytes: encodeSrtWithUtf8Bom(guideText),
      });
    }

    options?.onProgress?.(80, 'educator47.bundle.progress.specCard');

    const ageGroupNames = allAgeGroups
      .filter((g: AgeGroup) => ageGroupIds.includes(g.id))
      .map((g: AgeGroup) => g.name);
    const tagNames = allTags.filter((t: Tag) => tagIds.includes(t.id)).map((t: Tag) => t.name);
    const impactTier = normalizeImpactTier(check.item, allImpactLevels);
    const impactLabelFa = impactTier === 'nab' ? 'ناب' : 'معمولی';
    const generatedAtIso = this.clock.nowUtcIso();

    const specCardHtml = buildOfflineSpecCardHtml({
      item: check.item,
      ageGroupNames,
      tagNames,
      sources,
      subtitleFileNames,
      mediaFileName,
      externalPlayUrl: picked.externalUrl,
      impactLabelFa,
      generatedAtIso,
    });
    entries.push({
      name: 'spec-card.html',
      bytes: utf8Encoder.encode(specCardHtml),
    });

    const metadata = {
      bundleSchemaVersion: OFFLINE_BUNDLE_SCHEMA_VERSION,
      generatedAt: generatedAtIso,
      platform: 'Rassam',
      content: {
        id: check.item.id,
        slug: check.item.slug,
        title: check.item.title,
        summary: check.item.summary,
        format: check.item.format,
        languageCode: check.item.languageCode,
        ageGroups: ageGroupNames,
        targetGender: check.item.targetGender ?? 'all',
        audienceLevel: normalizeAudienceLevel(check.item.audienceLevel),
        impactTier,
        isInternational: Boolean(check.item.isInternational),
        durationSeconds: check.item.durationSeconds ?? null,
        productionYear: check.item.productionYear ?? null,
        speakerName: check.item.speakerName ?? null,
        tags: tagNames,
        sources: sources.map((s: ContentSource) => ({ title: s.title, url: s.url, note: s.note })),
      },
      media: {
        included: mediaIncluded,
        fileName: mediaFileName,
        externalPlayUrl: picked.externalUrl,
      },
      subtitles: subtitleManifest,
    };

    entries.push({
      name: 'metadata.json',
      bytes: utf8Encoder.encode(JSON.stringify(metadata, null, 2)),
    });

    options?.onProgress?.(92, 'educator47.bundle.progress.packaging');

    const zipBytes = buildStoreZip(entries, this.clock.now());
    const safeSlug = sanitizeBundleFileName(
      check.item.slug || String(check.item.id),
      `item-${check.item.id}`,
    );
    const zipFileName = `rassam-${safeSlug}-offline.zip`;

    this.logger.info('EDUCATOR_OFFLINE_BUNDLE_BUILT', {
      contentId: check.item.id,
      zipFileName,
      mediaIncluded,
      subtitleCount: subtitleManifest.length,
      byteLength: zipBytes.byteLength,
    });

    options?.onProgress?.(100, 'educator47.bundle.progress.done');

    return {
      ok: true,
      statusCode: 200,
      zipFileName,
      zipBytes,
      mediaIncluded,
      externalPlayUrl: picked.externalUrl,
      includedFiles: entries.map((e) => e.name),
      subtitleCount: subtitleManifest.length,
    };
  }
}

/**
 * Triggers a browser ZIP download and revokes the ObjectURL safely to prevent memory leaks.
 */
export function triggerZipDownloadWithCleanup(zipBytes: Uint8Array, fileName: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }
  const safeBytes = new Uint8Array(zipBytes.byteLength);
  safeBytes.set(zipBytes);
  const blob = new Blob([safeBytes], { type: 'application/zip' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 5000);
}
