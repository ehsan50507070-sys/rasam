import type { Collection, CollectionItem } from '../domain/collections';
import type { CommentItem } from '../domain/comments';
import {
  ContentFileKind,
  ContentStatus,
  FileStorageType,
  type ContentAgeGroup,
  type ContentFile,
  type ContentFormat,
  type ContentItem,
  type ContentPerson,
  type ContentSource,
  type ContentTag,
  type ContentTopic,
  type ContentTranslationLink,
} from '../domain/content';
import type { GameAgeGroup, GameItem } from '../domain/games';
import type { AnnouncementItem, HeroSlide, HomeShelf, StaticPage } from '../domain/layout';
import type { BookInfo, FilmInfo } from '../domain/portals';
import type { AdvisoryPoll, PollResponse } from '../domain/polls';
import type { ContentRedirect } from '../domain/redirects';
import { ContentRequestStatus, type ContentRequestItem } from '../domain/requests';
import type { FeatureFlag, SiteSetting } from '../domain/settings';
import type { ContentSubtitle } from '../domain/subtitles';
import {
  EXCEL_SAFE_CELL_MAX_CHARS,
  EXCEL_SUBTITLE_CHUNK_MAX_CHARS,
  type SurvivalExportCounts,
  type SurvivalExportTrigger,
} from '../domain/survivalExport';
import {
  normalizeToCanonicalAgeKey,
  type AgeGroup,
  type CanonicalAgeGroupKey,
  type ImpactLevel,
  type Person,
  type Tag,
  type Topic,
} from '../domain/taxonomy';
import { UTF8_BOM, escapeCsvCell } from './analyticsCsvService';
import {
  formatDurationSeconds,
  normalizeAudienceLevel,
  normalizeImpactTier,
  normalizeTargetGender,
} from './contentIdentityService';

export interface SafePublicUserRef {
  id: number;
  displayName: string;
  role: string;
  isActive: boolean;
}

export interface PortableSurvivalDataset {
  contents: ContentItem[];
  sources: ContentSource[];
  files: ContentFile[];
  contentTopics: ContentTopic[];
  contentTags: ContentTag[];
  contentPersons: ContentPerson[];
  contentAgeGroups: ContentAgeGroup[];
  topics: Topic[];
  tags: Tag[];
  persons: Person[];
  ageGroups: AgeGroup[];
  impactLevels: ImpactLevel[];
  filmInfos: FilmInfo[];
  bookInfos: BookInfo[];
  collections: Collection[];
  collectionItems: CollectionItem[];
  translations: ContentTranslationLink[];
  games: GameItem[];
  gameAgeGroups: GameAgeGroup[];
  comments: CommentItem[];
  contentRequests: ContentRequestItem[];
  heroSlides: HeroSlide[];
  homeShelves: HomeShelf[];
  staticPages: StaticPage[];
  announcements: AnnouncementItem[];
  publicSiteSettings: SiteSetting[];
  featureFlags: FeatureFlag[];
  publicUsers: SafePublicUserRef[];
  /** Stage 44: Full UTF-8 WebVTT multilingual subtitles */
  subtitles?: ContentSubtitle[];
  /** Stage 45: Safe HTTP 301 redirect rules for deleted/duplicate contents */
  redirects?: ContentRedirect[];
  /** Stage 46: Admin-configurable advisory polls */
  polls?: AdvisoryPoll[];
  /** Stage 46: Advisory poll responses (strictly advisory, zero PII) */
  pollResponses?: PollResponse[];
}

export interface PortableSurvivalExportMeta {
  exportedAtUtc: string;
  appName: string;
  stageNumber: number;
  databaseVersion: number;
  trigger: SurvivalExportTrigger;
  counts: SurvivalExportCounts;
}

interface OverflowChunkRow {
  entityType: string;
  recordId: number;
  fieldName: string;
  partIndex: number;
  totalParts: number;
  chunkText: string;
}

type CellValue = string | number | boolean | null | undefined;

interface SheetColumn {
  header: string;
  width: number;
}

interface WorksheetDefinition {
  name: string;
  columns: readonly SheetColumn[];
  rows: CellValue[][];
}

const EXCEL_MAIN_CELL_PREVIEW_CHARS = 31900;
const EXCEL_OVERFLOW_CHUNK_CHARS = 30000;

const ILLEGAL_XML_CHAR_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;
const FORMULA_PREFIX_REGEX = /^[\s]*[=+\-@\t\r]/;
const INVALID_SHEET_NAME_CHARS = /[:\\/?*[\]]/g;

const PERSIAN_FORMAT_LABELS: Readonly<Record<ContentFormat, string>> = {
  Video: 'ویدیو',
  Audio: 'صوت',
  Article: 'مقاله',
  Image: 'اینفوگرافیک',
  Pdf: 'PDF',
  Presentation: 'پاورپوینت',
  Book: 'کتاب',
  Film: 'فیلم',
};

const PERSIAN_STATUS_LABELS: Readonly<Record<ContentStatus, string>> = {
  [ContentStatus.Draft]: 'پیش‌نویس',
  [ContentStatus.Published]: 'منتشرشده',
  [ContentStatus.Archived]: 'بایگانی',
};

const FILE_KIND_LABELS: Readonly<Record<ContentFileKind, string>> = {
  [ContentFileKind.Main]: 'اصلی',
  [ContentFileKind.Preview]: 'پیش‌نمایش',
  [ContentFileKind.Attachment]: 'پیوست',
  [ContentFileKind.Subtitle]: 'زیرنویس',
  [ContentFileKind.StreamManifest]: 'مانیفست استریم',
};

const STORAGE_TYPE_LABELS: Readonly<Record<FileStorageType, string>> = {
  [FileStorageType.Local]: 'محلی',
  [FileStorageType.S3]: 'ابری S3',
  [FileStorageType.External]: 'لینک خارجی',
};

const COMMENT_STATUS_LABELS: Readonly<Record<number, string>> = {
  1: 'در انتظار تایید',
  2: 'منتشرشده',
  3: 'مخفی',
};

const REQUEST_STATUS_LABELS: Readonly<Record<ContentRequestStatus, string>> = {
  [ContentRequestStatus.Submitted]: 'ثبت‌شده',
  [ContentRequestStatus.InProgress]: 'در حال بررسی',
  [ContentRequestStatus.Done]: 'انجام‌شده',
  [ContentRequestStatus.Rejected]: 'ردشده',
};

const CANONICAL_EXPORT_AGE_LABELS: Readonly<Record<CanonicalAgeGroupKey, string>> = {
  child: 'کودک ۴ تا ۹',
  teen: 'نوجوان ۱۰ تا ۱۵',
  youth: 'جوان ۱۶+',
};

/**
 * Stage 43b: Projects any array of AgeGroup records (including legacy 'adult')
 * into clean, deduplicated 3-group Persian labels ('کودک ۴ تا ۹', 'نوجوان ۱۰ تا ۱۵', 'جوان ۱۶+').
 */
export function formatCanonicalAgeLabelsForExport(ages: readonly AgeGroup[]): string {
  if (ages.length === 0) {
    return '';
  }
  const seen = new Set<string>();
  const labels: string[] = [];
  for (const age of ages) {
    const canonical = normalizeToCanonicalAgeKey(age.key);
    const label = canonical ? CANONICAL_EXPORT_AGE_LABELS[canonical] : age.name;
    if (label && !seen.has(label)) {
      seen.add(label);
      labels.push(label);
    }
  }
  return labels.join('، ');
}

export function stripIllegalXmlChars(text: string): string {
  if (!text) {
    return '';
  }
  return text.replace(ILLEGAL_XML_CHAR_REGEX, '');
}

export function escapeXml(text: string): string {
  const clean = stripIllegalXmlChars(text);
  return clean
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function neutralizeSpreadsheetFormula(text: string): string {
  if (!text) {
    return '';
  }
  if (FORMULA_PREFIX_REGEX.test(text)) {
    return `'${text}`;
  }
  return text;
}

export function sanitizeExcelSheetName(raw: string): string {
  const cleaned = stripIllegalXmlChars(raw)
    .replace(INVALID_SHEET_NAME_CHARS, '_')
    .trim();
  if (!cleaned) {
    return 'Sheet';
  }
  return cleaned.slice(0, 31);
}

export function stripHtmlToReadablePlainText(html: string | null | undefined): string {
  if (!html) {
    return '';
  }
  let text = String(html);
  text = text.replace(/<\s*br\s*\/?>/gi, '\n');
  text = text.replace(/<\/\s*(?:p|div|h1|h2|h3|h4|h5|h6|li|blockquote|pre|tr)\s*>/gi, '\n');
  text = text.replace(/<\s*li\b[^>]*>/gi, '- ');
  text = text.replace(/<[^>]+>/g, '');
  text = text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&zwnj;/gi, '\u200C')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
  text = text.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n');
  return stripIllegalXmlChars(text).trim();
}

export function computeSurvivalCounts(dataset: PortableSurvivalDataset): SurvivalExportCounts {
  return {
    contents: dataset.contents.length,
    sources: dataset.sources.length,
    files: dataset.files.length,
    subtitles: (dataset.subtitles ?? []).length,
    redirects: (dataset.redirects ?? []).length,
    films: dataset.filmInfos.length,
    books: dataset.bookInfos.length,
    collections: dataset.collections.length,
    translations: dataset.translations.length,
    topics: dataset.topics.length,
    tags: dataset.tags.length,
    persons: dataset.persons.length,
    games: dataset.games.length,
    comments: dataset.comments.length,
    requests: dataset.contentRequests.length,
    polls: (dataset.polls ?? []).length,
    pollResponses: (dataset.pollResponses ?? []).length,
  };
}

export interface SubtitleExcelChunkRecord {
  subtitleId: number;
  contentId: number;
  contentTitle: string;
  languageCode: string;
  label: string;
  direction: 'rtl' | 'ltr';
  isDefault: boolean;
  cueCount: number;
  originalFormat: string;
  partIndex: number;
  totalParts: number;
  vttChunk: string;
  updatedAt: string;
}

/**
 * Stage 44: Splits long WebVTT subtitles into deterministic chunks strictly <= maxChunkChars
 * (default 30,000 chars, safely below Excel's 32,767-char hard cell limit) with partIndex / totalParts.
 */
export function buildSubtitleExcelChunks(
  subtitles: readonly ContentSubtitle[],
  contentById: ReadonlyMap<number, ContentItem>,
  maxChunkChars: number = EXCEL_SUBTITLE_CHUNK_MAX_CHARS,
): SubtitleExcelChunkRecord[] {
  const safeLimit = Math.max(1000, Math.min(maxChunkChars, EXCEL_SUBTITLE_CHUNK_MAX_CHARS));
  const sorted = [...subtitles].sort(
    (a, b) =>
      a.contentId - b.contentId ||
      (a.isDefault === b.isDefault ? 0 : a.isDefault ? -1 : 1) ||
      a.languageCode.localeCompare(b.languageCode) ||
      a.id - b.id,
  );

  const rows: SubtitleExcelChunkRecord[] = [];
  for (const sub of sorted) {
    const cleanVtt = stripIllegalXmlChars(sub.vttContent ?? '');
    const chunks: string[] = [];
    if (cleanVtt.length === 0) {
      chunks.push('');
    } else {
      for (let offset = 0; offset < cleanVtt.length; offset += safeLimit) {
        chunks.push(cleanVtt.slice(offset, offset + safeLimit));
      }
    }
    const totalParts = chunks.length;
    const contentTitle = contentById.get(sub.contentId)?.title ?? '';

    for (let i = 0; i < totalParts; i += 1) {
      rows.push({
        subtitleId: sub.id,
        contentId: sub.contentId,
        contentTitle,
        languageCode: sub.languageCode,
        label: sub.label,
        direction: sub.direction,
        isDefault: Boolean(sub.isDefault),
        cueCount: sub.cueCount,
        originalFormat: sub.originalFormat,
        partIndex: i + 1,
        totalParts,
        vttChunk: chunks[i],
        updatedAt: sub.updatedAt,
      });
    }
  }
  return rows;
}

/**
 * Stage 44: Deterministically reconstructs a full WebVTT subtitle from Excel chunk rows.
 */
export function reconstructSubtitleFromExcelChunks(
  chunks: readonly Pick<SubtitleExcelChunkRecord, 'partIndex' | 'vttChunk'>[],
): string {
  return [...chunks]
    .sort((a, b) => a.partIndex - b.partIndex)
    .map((chunk) => chunk.vttChunk)
    .join('');
}

function formatTopicPath(topicId: number, topicById: ReadonlyMap<number, Topic>): string {
  const chain: string[] = [];
  const visited = new Set<number>();
  let current = topicById.get(topicId);
  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    chain.unshift(current.name);
    current = current.parentId !== null ? topicById.get(current.parentId) : undefined;
  }
  return chain.join(' > ');
}

function buildLookupMaps(dataset: PortableSurvivalDataset) {
  const topicById = new Map<number, Topic>();
  for (const topic of dataset.topics) {
    topicById.set(topic.id, topic);
  }
  const tagById = new Map<number, Tag>();
  for (const tag of dataset.tags) {
    tagById.set(tag.id, tag);
  }
  const personById = new Map<number, Person>();
  for (const person of dataset.persons) {
    personById.set(person.id, person);
  }
  const ageGroupById = new Map<number, AgeGroup>();
  for (const age of dataset.ageGroups) {
    ageGroupById.set(age.id, age);
  }
  const impactById = new Map<number, ImpactLevel>();
  for (const level of dataset.impactLevels) {
    impactById.set(level.id, level);
  }
  const userById = new Map<number, SafePublicUserRef>();
  for (const user of dataset.publicUsers) {
    userById.set(user.id, user);
  }
  const contentById = new Map<number, ContentItem>();
  for (const content of dataset.contents) {
    contentById.set(content.id, content);
  }

  const topicsByContentId = new Map<number, Topic[]>();
  for (const link of dataset.contentTopics) {
    const topic = topicById.get(link.topicId);
    if (!topic) continue;
    const arr = topicsByContentId.get(link.contentId) ?? [];
    arr.push(topic);
    topicsByContentId.set(link.contentId, arr);
  }

  const tagsByContentId = new Map<number, Tag[]>();
  for (const link of dataset.contentTags) {
    const tag = tagById.get(link.tagId);
    if (!tag) continue;
    const arr = tagsByContentId.get(link.contentId) ?? [];
    arr.push(tag);
    tagsByContentId.set(link.contentId, arr);
  }

  const personsByContentId = new Map<number, Person[]>();
  for (const link of dataset.contentPersons) {
    const person = personById.get(link.personId);
    if (!person) continue;
    const arr = personsByContentId.get(link.contentId) ?? [];
    arr.push(person);
    personsByContentId.set(link.contentId, arr);
  }

  const agesByContentId = new Map<number, AgeGroup[]>();
  for (const link of dataset.contentAgeGroups) {
    const age = ageGroupById.get(link.ageGroupId);
    if (!age) continue;
    const arr = agesByContentId.get(link.contentId) ?? [];
    arr.push(age);
    agesByContentId.set(link.contentId, arr);
  }

  const sourcesByContentId = new Map<number, ContentSource[]>();
  for (const source of dataset.sources) {
    const arr = sourcesByContentId.get(source.contentId) ?? [];
    arr.push(source);
    sourcesByContentId.set(source.contentId, arr);
  }
  for (const arr of sourcesByContentId.values()) {
    arr.sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  }

  const agesByGameId = new Map<number, AgeGroup[]>();
  for (const link of dataset.gameAgeGroups) {
    const age = ageGroupById.get(link.ageGroupId);
    if (!age) continue;
    const arr = agesByGameId.get(link.gameId) ?? [];
    arr.push(age);
    agesByGameId.set(link.gameId, arr);
  }

  const subtitlesByContentId = new Map<number, ContentSubtitle[]>();
  for (const sub of dataset.subtitles ?? []) {
    const arr = subtitlesByContentId.get(sub.contentId) ?? [];
    arr.push(sub);
    subtitlesByContentId.set(sub.contentId, arr);
  }
  for (const arr of subtitlesByContentId.values()) {
    arr.sort(
      (a, b) =>
        (a.isDefault === b.isDefault ? 0 : a.isDefault ? -1 : 1) ||
        a.languageCode.localeCompare(b.languageCode) ||
        a.id - b.id,
    );
  }

  return {
    topicById,
    tagById,
    personById,
    ageGroupById,
    impactById,
    userById,
    contentById,
    topicsByContentId,
    tagsByContentId,
    personsByContentId,
    agesByContentId,
    sourcesByContentId,
    agesByGameId,
    subtitlesByContentId,
  };
}

function splitLongCellIfNeeded(
  rawText: string,
  entityType: string,
  recordId: number,
  fieldName: string,
  overflowRows: OverflowChunkRow[],
): string {
  const clean = stripIllegalXmlChars(rawText);
  if (clean.length <= EXCEL_SAFE_CELL_MAX_CHARS) {
    return clean;
  }

  const chunks: string[] = [];
  for (let offset = 0; offset < clean.length; offset += EXCEL_OVERFLOW_CHUNK_CHARS) {
    chunks.push(clean.slice(offset, offset + EXCEL_OVERFLOW_CHUNK_CHARS));
  }

  const totalParts = chunks.length;
  for (let i = 0; i < totalParts; i += 1) {
    overflowRows.push({
      entityType,
      recordId,
      fieldName,
      partIndex: i + 1,
      totalParts,
      chunkText: chunks[i],
    });
  }

  const notice = `\n[ادامه کامل در شیت ادامه_متن_طولانی — شناسه ${recordId}، فیلد ${fieldName}، ${totalParts} بخش]`;
  const previewLimit = Math.max(
    1000,
    Math.min(EXCEL_MAIN_CELL_PREVIEW_CHARS, EXCEL_SAFE_CELL_MAX_CHARS - notice.length),
  );
  return `${clean.slice(0, previewLimit)}${notice}`;
}

function renderCellXml(value: CellValue, styleId?: string): string {
  const styleAttr = styleId ? ` ss:StyleID="${styleId}"` : '';
  if (value === null || value === undefined || value === '') {
    return `<Cell${styleAttr}><Data ss:Type="String"></Data></Cell>`;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return `<Cell${styleAttr}><Data ss:Type="Number">${value}</Data></Cell>`;
  }
  if (typeof value === 'boolean') {
    return `<Cell${styleAttr}><Data ss:Type="String">${value ? 'بله' : 'خیر'}</Data></Cell>`;
  }
  const safeText = neutralizeSpreadsheetFormula(stripIllegalXmlChars(String(value)));
  return `<Cell${styleAttr}><Data ss:Type="String">${escapeXml(safeText)}</Data></Cell>`;
}

function renderWorksheetXml(sheet: WorksheetDefinition): string {
  const safeName = escapeXml(sanitizeExcelSheetName(sheet.name));
  const colsXml = sheet.columns
    .map((col) => `<Column ss:AutoFitWidth="0" ss:Width="${col.width}"/>`)
    .join('');

  const headerCells = sheet.columns
    .map((col) => renderCellXml(col.header, 'Header'))
    .join('');
  const headerRowXml = `<Row ss:Height="24">${headerCells}</Row>`;

  const dataRowsXml = sheet.rows
    .map((row, rowIndex) => {
      const styleId = rowIndex % 2 === 1 ? 'RowAlt' : 'Default';
      const cells = sheet.columns
        .map((_, colIdx) => renderCellXml(row[colIdx], styleId))
        .join('');
      return `<Row>${cells}</Row>`;
    })
    .join('');

  return [
    `<Worksheet ss:Name="${safeName}">`,
    `<Table ss:ExpandedColumnCount="${sheet.columns.length}" ss:ExpandedRowCount="${sheet.rows.length + 1}">`,
    colsXml,
    headerRowXml,
    dataRowsXml,
    '</Table>',
    '<x:WorksheetOptions>',
    '<x:DisplayRightToLeft/>',
    '<x:FreezePanes/>',
    '<x:FrozenNoSplit/>',
    '<x:SplitHorizontal>1</x:SplitHorizontal>',
    '<x:TopRowBottomPane>1</x:TopRowBottomPane>',
    '<x:ActivePane>2</x:ActivePane>',
    '</x:WorksheetOptions>',
    '</Worksheet>',
  ].join('\n');
}

export function buildSurvivalExcelXml(
  dataset: PortableSurvivalDataset,
  meta: PortableSurvivalExportMeta,
): string {
  const maps = buildLookupMaps(dataset);
  const overflowRows: OverflowChunkRow[] = [];

  // Sheet 1: خلاصه_آرشیو
  const summarySheet: WorksheetDefinition = {
    name: 'خلاصه_آرشیو',
    columns: [
      { header: 'شاخص', width: 220 },
      { header: 'مقدار', width: 280 },
      { header: 'توضیح', width: 320 },
    ],
    rows: [
      ['نام سامانه', meta.appName, 'آرشیو بقای داده مستقل از پایگاه داده'],
      ['تاریخ و زمان خروجی (UTC)', meta.exportedAtUtc, 'ISO 8601'],
      ['نوع ایجاد', meta.trigger === 'Scheduled' ? 'خودکار (هر ۳ روز)' : 'دستی', meta.trigger],
      ['نسخه سامانه / مرحله', `Stage ${meta.stageNumber}`, `IndexedDB v${meta.databaseVersion}`],
      ['تعداد کل محتواها', meta.counts.contents, 'مقاله، ویدیو، صوت، تصویر، PDF، ارائه، کتاب، فیلم'],
      ['تعداد منابع معتبر', meta.counts.sources, 'منابع و ارجاعات علمی'],
      ['تعداد فایل‌ها و زیرنویس‌ها', meta.counts.files, 'فایل اصلی، پیوست، زیرنویس و مانیفست استریم'],
      [
        'تعداد زیرنویس‌های چندزبانه',
        meta.counts.subtitles ?? (dataset.subtitles ?? []).length,
        'زیرنویس‌های کامل UTF-8 WebVTT (شیت زیرنویس‌ها با قطعه‌بندی امن ۳۰٬۰۰۰ کاراکتری)',
      ],
      [
        'تعداد قوانین ریدایرکت (۳۰۱)',
        meta.counts.redirects ?? (dataset.redirects ?? []).length,
        'قوانین هدایت لینک محتواهای تکراری حذف‌شده (شیت ریدایرکت‌ها — آماده انتقال HTTP 301)',
      ],
      ['تعداد شناسنامه فیلم', meta.counts.films, 'اطلاعات تخصصی تالار فیلم'],
      ['تعداد شناسنامه کتاب', meta.counts.books, 'اطلاعات تخصصی تالار کتاب'],
      ['تعداد مجموعه‌ها و پرونده‌ها', meta.counts.collections, 'پرونده‌ها، دوره‌ها و سلسله‌مطالب'],
      ['تعداد پیوندهای ترجمه', meta.counts.translations, 'نسخه‌های چندزبانه مرتبط'],
      ['تعداد موضوعات', meta.counts.topics, 'ساختار درختی موضوعات'],
      ['تعداد برچسب‌ها', meta.counts.tags, 'برچسب‌های جستجو'],
      ['تعداد شخصیت‌ها و نویسندگان', meta.counts.persons, 'معرفی پدیدآورندگان'],
      ['تعداد بازی‌های آموزشی', meta.counts.games, 'بازی‌های منتشرشده و پیش‌نویس'],
      ['تعداد دیدگاه‌ها', meta.counts.comments, 'دیدگاه‌های کاربران (بدون اطلاعات محرمانه)'],
      ['تعداد درخواست‌های محتوا', meta.counts.requests, 'پیشنهادها و درخواست‌های مخاطبان'],
      [
        'تعداد نظرسنجی‌های مشورتی',
        meta.counts.polls ?? (dataset.polls ?? []).length,
        'نظرسنجی‌های مشورتی ادمین (شیت نظرسنجی‌ها)',
      ],
      [
        'تعداد پاسخ‌های نظرسنجی',
        meta.counts.pollResponses ?? (dataset.pollResponses ?? []).length,
        'بازخوردهای مشورتی کاربران (شیت پاسخ‌های_نظرسنجی با محافظت فرمول)',
      ],
      [
        'سیاست امنیت داده',
        'بدون اطلاعات محرمانه و PII',
        'گذرواژه‌ها، نشست‌ها، کلیدهای S3، ایمیل و تلفن کاربران در این فایل ذخیره نشده‌اند.',
      ],
    ],
  };

  // Sheet 2: محتواها
  const sortedContents = [...dataset.contents].sort((a, b) => a.id - b.id);
  const formatGenderPersian = (raw?: string | null): string => {
    const g = normalizeTargetGender(raw);
    if (g === 'male') return 'مخصوص پسر';
    if (g === 'female') return 'مخصوص دختر';
    return 'عمومی';
  };
  const formatAudienceLevelPersian = (raw?: string | null): string =>
    normalizeAudienceLevel(raw) === 'elite' ? 'نخبگانی' : 'عمومی';
  const formatImpactTierPersian = (item: ContentItem): string =>
    normalizeImpactTier(item, dataset.impactLevels) === 'nab' ? 'ناب' : 'معمولی';

  const contentsSheet: WorksheetDefinition = {
    name: 'محتواها',
    columns: [
      { header: 'شناسه', width: 65 },
      { header: 'عنوان', width: 220 },
      { header: 'نامک (Slug)', width: 170 },
      { header: 'قالب', width: 95 },
      { header: 'وضعیت', width: 95 },
      { header: 'زبان', width: 65 },
      { header: 'خلاصه', width: 260 },
      { header: 'متن خوانا (Plain)', width: 320 },
      { header: 'متن کامل HTML', width: 320 },
      { header: 'موضوعات', width: 200 },
      { header: 'برچسب‌ها', width: 180 },
      { header: 'شخصیت‌ها', width: 180 },
      { header: 'رده‌های سنی', width: 160 },
      { header: 'سطح اثرگذاری', width: 130 },
      { header: 'سطح اثرگذاری (ناب/معمولی)', width: 140 },
      { header: 'جنسیت مخاطب', width: 115 },
      { header: 'سطح مخاطب', width: 105 },
      { header: 'مناسب بین‌الملل', width: 95 },
      { header: 'تاریخ نشر اثر', width: 120 },
      { header: 'مدت زمان (دقیقه)', width: 100 },
      { header: 'مدت زمان (ثانیه)', width: 100 },
      { header: 'مدت زمان (فرمت)', width: 105 },
      { header: 'سال ساخت', width: 85 },
      { header: 'گوینده', width: 150 },
      { header: 'تاریخ بازبینی', width: 120 },
      { header: 'آخرین بررسی ناظر', width: 150 },
      { header: 'بررسی‌کننده', width: 140 },
      { header: 'ویژه', width: 60 },
      { header: 'کلید تصویر شاخص', width: 180 },
      { header: 'بازدید', width: 75 },
      { header: 'دانلود', width: 75 },
      { header: 'پسند', width: 75 },
      { header: 'ثبت‌کننده', width: 140 },
      { header: 'تاریخ انتشار', width: 150 },
      { header: 'تاریخ ایجاد', width: 150 },
      { header: 'آخرین ویرایش', width: 150 },
    ],
    rows: sortedContents.map((item) => {
      const topicsText = (maps.topicsByContentId.get(item.id) ?? [])
        .map((topic) => formatTopicPath(topic.id, maps.topicById))
        .join(' ; ');
      const tagsText = (maps.tagsByContentId.get(item.id) ?? [])
        .map((tag) => tag.name)
        .join('، ');
      const personsText = (maps.personsByContentId.get(item.id) ?? [])
        .map((person) => person.name)
        .join(' ; ');
      const agesText = formatCanonicalAgeLabelsForExport(
        maps.agesByContentId.get(item.id) ?? [],
      );
      const impactName =
        item.impactLevelId !== null ? (maps.impactById.get(item.impactLevelId)?.name ?? '') : '';
      const impactTierLabel = formatImpactTierPersian(item);
      const durationFormatted =
        typeof item.durationSeconds === 'number' && item.durationSeconds > 0
          ? formatDurationSeconds(item.durationSeconds, false)
          : '';
      const author = maps.userById.get(item.createdById);
      const authorLabel = author ? `${author.displayName} (#${author.id})` : `#${item.createdById}`;

      const rawBodyHtml = item.body ?? '';
      const plainBody = stripHtmlToReadablePlainText(rawBodyHtml);

      const safePlainBody = splitLongCellIfNeeded(
        plainBody,
        'content',
        item.id,
        'bodyPlain',
        overflowRows,
      );
      const safeRawHtml = splitLongCellIfNeeded(
        rawBodyHtml,
        'content',
        item.id,
        'bodyHtml',
        overflowRows,
      );

      return [
        item.id,
        item.title,
        item.slug,
        PERSIAN_FORMAT_LABELS[item.format] ?? item.format,
        PERSIAN_STATUS_LABELS[item.status] ?? String(item.status),
        item.languageCode || 'fa',
        item.summary,
        safePlainBody,
        safeRawHtml,
        topicsText,
        tagsText,
        personsText,
        agesText,
        impactName,
        impactTierLabel,
        formatGenderPersian(item.targetGender),
        formatAudienceLevelPersian(item.audienceLevel),
        Boolean(item.isInternational),
        item.publishedDate ?? '',
        item.readWatchMinutes,
        item.durationSeconds ?? null,
        durationFormatted,
        item.productionYear ?? null,
        item.speakerName ?? '',
        item.reviewDueDate ?? '',
        item.lastReviewedAt ?? '',
        item.lastReviewedBy ?? '',
        item.isFeatured,
        item.thumbnailKey ?? '',
        item.viewCount,
        item.downloadCount,
        item.likeCount,
        authorLabel,
        item.publishedAt ?? '',
        item.createdAt,
        item.updatedAt,
      ];
    }),
  };

  // Sheet 3: منابع_معتبر
  const sortedSources = [...dataset.sources].sort(
    (a, b) => a.contentId - b.contentId || a.sortOrder - b.sortOrder || a.id - b.id,
  );
  const sourcesSheet: WorksheetDefinition = {
    name: 'منابع_معتبر',
    columns: [
      { header: 'شناسه منبع', width: 75 },
      { header: 'شناسه محتوا', width: 80 },
      { header: 'عنوان محتوا', width: 200 },
      { header: 'عنوان منبع', width: 240 },
      { header: 'نشانی (URL)', width: 240 },
      { header: 'یادداشت', width: 240 },
      { header: 'ترتیب', width: 65 },
    ],
    rows: sortedSources.map((src) => [
      src.id,
      src.contentId,
      maps.contentById.get(src.contentId)?.title ?? '',
      src.title,
      src.url ?? '',
      src.note ?? '',
      src.sortOrder,
    ]),
  };

  // Sheet 4: فایل‌ها_و_زیرنویس
  const sortedFiles = [...dataset.files].sort(
    (a, b) => a.contentId - b.contentId || a.sortOrder - b.sortOrder || a.id - b.id,
  );
  const filesSheet: WorksheetDefinition = {
    name: 'فایل‌ها_و_زیرنویس',
    columns: [
      { header: 'شناسه فایل', width: 75 },
      { header: 'شناسه محتوا', width: 80 },
      { header: 'عنوان محتوا', width: 190 },
      { header: 'نوع فایل', width: 105 },
      { header: 'محل ذخیره', width: 95 },
      { header: 'نام فایل اصلی', width: 190 },
      { header: 'MIME', width: 130 },
      { header: 'حجم (بایت)', width: 95 },
      { header: 'قابل دانلود', width: 75 },
      { header: 'کلید ذخیره (StorageKey)', width: 220 },
      { header: 'لینک خارجی', width: 220 },
      { header: 'زبان زیرنویس', width: 90 },
      { header: 'برچسب زیرنویس', width: 120 },
      { header: 'پیش‌فرض', width: 70 },
      { header: 'کیفیت ویدیو', width: 90 },
      { header: 'بیت‌ریت (Kbps)', width: 95 },
      { header: 'پروتکل استریم', width: 100 },
      { header: 'ترتیب', width: 60 },
    ],
    rows: sortedFiles.map((file) => [
      file.id,
      file.contentId,
      maps.contentById.get(file.contentId)?.title ?? '',
      FILE_KIND_LABELS[file.kind] ?? String(file.kind),
      STORAGE_TYPE_LABELS[file.storageType] ?? String(file.storageType),
      file.originalFileName,
      file.mimeType,
      file.sizeBytes,
      file.isDownloadable,
      file.storageKey ?? '',
      file.externalUrl ?? '',
      file.subtitleLang ?? '',
      file.subtitleLabel ?? '',
      Boolean(file.isDefaultTrack),
      file.qualityLabel ?? '',
      file.bandwidthKbps ?? null,
      file.streamProtocol ?? '',
      file.sortOrder,
    ]),
  };

  // Sheet 5: فیلم_و_کتاب
  const filmAndBookRows: CellValue[][] = [];
  for (const film of [...dataset.filmInfos].sort((a, b) => a.contentId - b.contentId)) {
    filmAndBookRows.push([
      'فیلم',
      film.contentId,
      maps.contentById.get(film.contentId)?.title ?? '',
      film.kind,
      '',
      '',
      film.releaseYear,
      film.runtimeMinutes,
      null,
      film.isWeeklyPick,
      film.ageRatingNote ?? '',
      '',
      '',
    ]);
  }
  for (const book of [...dataset.bookInfos].sort((a, b) => a.contentId - b.contentId)) {
    filmAndBookRows.push([
      'کتاب',
      book.contentId,
      maps.contentById.get(book.contentId)?.title ?? '',
      'Book',
      book.author,
      book.publisher ?? '',
      book.publishYear,
      null,
      book.pages,
      false,
      '',
      splitLongCellIfNeeded(
        book.keyExcerpts ?? '',
        'bookInfo',
        book.contentId,
        'keyExcerpts',
        overflowRows,
      ),
      splitLongCellIfNeeded(
        book.studioNote ?? '',
        'bookInfo',
        book.contentId,
        'studioNote',
        overflowRows,
      ),
    ]);
  }
  const filmBookSheet: WorksheetDefinition = {
    name: 'فیلم_و_کتاب',
    columns: [
      { header: 'نوع رکورد', width: 75 },
      { header: 'شناسه محتوا', width: 80 },
      { header: 'عنوان محتوا', width: 200 },
      { header: 'گونه / نوع', width: 105 },
      { header: 'نویسنده (کتاب)', width: 160 },
      { header: 'ناشر (کتاب)', width: 140 },
      { header: 'سال انتشار', width: 80 },
      { header: 'زمان فیلم (دقیقه)', width: 105 },
      { header: 'تعداد صفحات (کتاب)', width: 110 },
      { header: 'برگزیده هفته', width: 85 },
      { header: 'یادداشت رده سنی', width: 180 },
      { header: 'گزیده‌های کلیدی', width: 260 },
      { header: 'یادداشت تحریریه', width: 260 },
    ],
    rows: filmAndBookRows,
  };

  // Sheet 6: مجموعه‌ها_و_ترجمه‌ها
  const collectionAndTransRows: CellValue[][] = [];
  const collectionItemsByCollection = new Map<number, CollectionItem[]>();
  for (const ci of dataset.collectionItems) {
    const arr = collectionItemsByCollection.get(ci.collectionId) ?? [];
    arr.push(ci);
    collectionItemsByCollection.set(ci.collectionId, arr);
  }
  for (const col of [...dataset.collections].sort((a, b) => a.id - b.id)) {
    const items = (collectionItemsByCollection.get(col.id) ?? []).sort(
      (a, b) => a.sortOrder - b.sortOrder || a.id - b.id,
    );
    const itemsSummary = items
      .map((ci) => {
        const title = maps.contentById.get(ci.contentId)?.title ?? `#${ci.contentId}`;
        return `${ci.sortOrder}. ${title} (#${ci.contentId})${ci.sectionTitle ? ` [${ci.sectionTitle}]` : ''}`;
      })
      .join('\n');
    collectionAndTransRows.push([
      'مجموعه',
      col.id,
      col.slug,
      col.title,
      col.kind,
      PERSIAN_STATUS_LABELS[col.status] ?? String(col.status),
      col.languageCode || 'fa',
      col.summary,
      splitLongCellIfNeeded(
        itemsSummary,
        'collection',
        col.id,
        'itemsSummary',
        overflowRows,
      ),
      col.updatedAt,
    ]);
  }
  for (const tr of [...dataset.translations].sort(
    (a, b) => a.groupKey.localeCompare(b.groupKey) || a.contentId - b.contentId,
  )) {
    collectionAndTransRows.push([
      'ترجمه',
      tr.id,
      tr.groupKey,
      maps.contentById.get(tr.contentId)?.title ?? `#${tr.contentId}`,
      'TranslationLink',
      'فعال',
      tr.languageCode,
      `شناسه محتوا: ${tr.contentId}`,
      `گروه ترجمه: ${tr.groupKey}`,
      tr.createdAt,
    ]);
  }
  const collectionsSheet: WorksheetDefinition = {
    name: 'مجموعه‌ها_و_ترجمه‌ها',
    columns: [
      { header: 'نوع رکورد', width: 85 },
      { header: 'شناسه', width: 70 },
      { header: 'نامک / کلید گروه', width: 170 },
      { header: 'عنوان', width: 220 },
      { header: 'نوع مجموعه', width: 110 },
      { header: 'وضعیت', width: 90 },
      { header: 'زبان', width: 65 },
      { header: 'خلاصه / ارجاع', width: 240 },
      { header: 'فهرست محتواها / جزئیات', width: 320 },
      { header: 'تاریخ', width: 150 },
    ],
    rows: collectionAndTransRows,
  };

  // Sheet 7: دسته‌بندی‌ها
  const taxonomyRows: CellValue[][] = [];
  for (const topic of [...dataset.topics].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)) {
    taxonomyRows.push([
      'موضوع',
      topic.id,
      topic.name,
      topic.slug,
      topic.parentId !== null ? formatTopicPath(topic.id, maps.topicById) : topic.name,
      topic.isActive,
      topic.sortOrder,
      topic.icon ?? '',
    ]);
  }
  for (const tag of [...dataset.tags].sort((a, b) => a.id - b.id)) {
    taxonomyRows.push(['برچسب', tag.id, tag.name, tag.slug, '', true, 0, '']);
  }
  for (const person of [...dataset.persons].sort((a, b) => a.id - b.id)) {
    taxonomyRows.push([
      'شخصیت',
      person.id,
      person.name,
      person.slug,
      person.bio,
      true,
      0,
      person.photoKey ?? '',
    ]);
  }
  for (const age of [...dataset.ageGroups].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)) {
    taxonomyRows.push([
      'رده سنی',
      age.id,
      age.name,
      age.key,
      `${age.minAge} تا ${age.maxAge ?? 'بالاتر'} سال (تم: ${age.themeKey})`,
      age.isActive,
      age.sortOrder,
      '',
    ]);
  }
  for (const impact of [...dataset.impactLevels].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)) {
    taxonomyRows.push(['سطح اثرگذاری', impact.id, impact.name, '', '', true, impact.sortOrder, '']);
  }
  const taxonomySheet: WorksheetDefinition = {
    name: 'دسته‌بندی‌ها',
    columns: [
      { header: 'نوع', width: 95 },
      { header: 'شناسه', width: 65 },
      { header: 'نام', width: 180 },
      { header: 'نامک / کلید', width: 150 },
      { header: 'مسیر / توضیح / بیوگرافی', width: 280 },
      { header: 'فعال', width: 60 },
      { header: 'ترتیب', width: 65 },
      { header: 'آیکون / تصویر', width: 160 },
    ],
    rows: taxonomyRows,
  };

  // Sheet 8: بازی‌ها_نظرات_درخواست‌ها
  const communityRows: CellValue[][] = [];
  for (const game of [...dataset.games].sort((a, b) => a.id - b.id)) {
    const ageNames = formatCanonicalAgeLabelsForExport(maps.agesByGameId.get(game.id) ?? []);
    communityRows.push([
      'بازی آموزشی',
      game.id,
      game.title,
      game.slug,
      game.isPublished ? 'منتشرشده' : 'پیش‌نویس',
      game.description,
      `حداکثر امتیاز: ${game.maxScore}${ageNames ? ` | رده‌ها: ${ageNames}` : ''}`,
      game.updatedAt,
    ]);
  }
  for (const comment of [...dataset.comments].sort((a, b) => a.id - b.id)) {
    const author = maps.userById.get(comment.userId);
    communityRows.push([
      'دیدگاه',
      comment.id,
      maps.contentById.get(comment.contentId)?.title ?? `محتوا #${comment.contentId}`,
      author ? author.displayName : `کاربر #${comment.userId}`,
      COMMENT_STATUS_LABELS[comment.status] ?? String(comment.status),
      comment.body,
      `شناسه محتوا: ${comment.contentId}`,
      comment.createdAt,
    ]);
  }
  for (const req of [...dataset.contentRequests].sort((a, b) => a.id - b.id)) {
    const author = maps.userById.get(req.userId);
    communityRows.push([
      'درخواست محتوا',
      req.id,
      req.title,
      author ? author.displayName : `کاربر #${req.userId}`,
      REQUEST_STATUS_LABELS[req.status] ?? String(req.status),
      req.description,
      req.adminNote ?? (req.link ?? ''),
      req.updatedAt,
    ]);
  }
  for (const page of [...dataset.staticPages].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)) {
    communityRows.push([
      'صفحه ایستا',
      page.id,
      page.title,
      page.slug,
      page.showInFooter ? 'نمایش در پاورقی' : 'معمولی',
      splitLongCellIfNeeded(
        stripHtmlToReadablePlainText(page.body),
        'staticPage',
        page.id,
        'body',
        overflowRows,
      ),
      `ترتیب: ${page.sortOrder}`,
      '',
    ]);
  }
  for (const slide of [...dataset.heroSlides].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)) {
    communityRows.push([
      'اسلاید صفحه اصلی',
      slide.id,
      slide.title,
      slide.linkUrl,
      slide.isActive ? 'فعال' : 'غیرفعال',
      slide.subtitle,
      slide.imageKey ?? '',
      '',
    ]);
  }
  for (const shelf of [...dataset.homeShelves].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)) {
    communityRows.push([
      'قفسه صفحه اصلی',
      shelf.id,
      shelf.title,
      shelf.type,
      shelf.isVisible ? 'نمایش' : 'مخفی',
      shelf.topicId !== null ? `موضوع #${shelf.topicId}` : '',
      `ترتیب: ${shelf.sortOrder}`,
      '',
    ]);
  }
  for (const ann of [...dataset.announcements].sort((a, b) => a.id - b.id)) {
    communityRows.push([
      'اطلاعیه',
      ann.id,
      ann.text,
      ann.linkUrl ?? '',
      ann.isActive ? 'فعال' : 'غیرفعال',
      `${ann.startsAt} تا ${ann.endsAt}`,
      `اولویت: ${ann.priority}`,
      ann.updatedAt,
    ]);
  }
  for (const setting of [...dataset.publicSiteSettings].sort((a, b) => a.key.localeCompare(b.key))) {
    communityRows.push([
      'تنظیمات عمومی',
      0,
      setting.key,
      '',
      'عمومی',
      setting.value,
      '',
      '',
    ]);
  }
  for (const flag of [...dataset.featureFlags].sort((a, b) => a.key.localeCompare(b.key))) {
    communityRows.push([
      'پرچم ویژگی',
      0,
      flag.key,
      '',
      flag.isEnabled ? 'فعال' : 'غیرفعال',
      '',
      '',
      '',
    ]);
  }

  const communitySheet: WorksheetDefinition = {
    name: 'بازی‌ها_نظرات_درخواست‌ها',
    columns: [
      { header: 'بخش', width: 115 },
      { header: 'شناسه', width: 65 },
      { header: 'عنوان / کلید', width: 200 },
      { header: 'نامک / نویسنده / نوع', width: 150 },
      { header: 'وضعیت', width: 100 },
      { header: 'متن / مقدار', width: 320 },
      { header: 'یادداشت / جزئیات', width: 220 },
      { header: 'تاریخ', width: 150 },
    ],
    rows: communityRows,
  };

  // Stage 44 dedicated RTL worksheet: زیرنویس‌ها (with 30,000-char safe chunking)
  const subtitleChunkRows = buildSubtitleExcelChunks(
    dataset.subtitles ?? [],
    maps.contentById,
    EXCEL_SUBTITLE_CHUNK_MAX_CHARS,
  );
  const subtitlesSheet: WorksheetDefinition = {
    name: 'زیرنویس‌ها',
    columns: [
      { header: 'شناسه زیرنویس', width: 75 },
      { header: 'شناسه محتوا', width: 80 },
      { header: 'عنوان محتوا', width: 200 },
      { header: 'کد زبان', width: 70 },
      { header: 'عنوان نمایشی', width: 140 },
      { header: 'جهت', width: 65 },
      { header: 'پیش‌فرض', width: 65 },
      { header: 'تعداد خطوط', width: 75 },
      { header: 'فرمت اولیه', width: 80 },
      { header: 'شماره بخش (partIndex)', width: 95 },
      { header: 'کل بخش‌ها (totalParts)', width: 95 },
      { header: 'متن زیرنویس (WebVTT)', width: 420 },
      { header: 'آخرین ویرایش', width: 150 },
    ],
    rows: subtitleChunkRows.map((row) => [
      row.subtitleId,
      row.contentId,
      row.contentTitle,
      row.languageCode,
      row.label,
      row.direction,
      row.isDefault,
      row.cueCount,
      row.originalFormat,
      row.partIndex,
      row.totalParts,
      row.vttChunk,
      row.updatedAt,
    ]),
  };

  // Stage 45 dedicated RTL worksheet: ریدایرکت‌ها (HTTP 301 migration ready)
  const sortedRedirects = [...(dataset.redirects ?? [])].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
  );
  const redirectsSheet: WorksheetDefinition = {
    name: 'ریدایرکت‌ها',
    columns: [
      { header: 'شناسه ریدایرکت', width: 150 },
      { header: 'شناسه مبدأ', width: 85 },
      { header: 'نامک مبدأ', width: 170 },
      { header: 'شناسه مقصد', width: 85 },
      { header: 'عنوان مقصد', width: 220 },
      { header: 'نامک مقصد', width: 170 },
      { header: 'کد HTTP', width: 70 },
      { header: 'دلیل', width: 200 },
      { header: 'تعداد هدایت', width: 80 },
      { header: 'آخرین هدایت', width: 150 },
      { header: 'ایجادکننده', width: 130 },
      { header: 'تاریخ ایجاد', width: 150 },
    ],
    rows: sortedRedirects.map((rule) => {
      const targetNumId = Number.parseInt(rule.targetContentId, 10);
      const targetContent = Number.isFinite(targetNumId)
        ? maps.contentById.get(targetNumId)
        : undefined;
      return [
        rule.id,
        rule.sourceContentId,
        rule.sourceSlug ?? '',
        rule.targetContentId,
        targetContent?.title ?? '',
        targetContent?.slug ?? '',
        301,
        rule.reason ?? '',
        rule.hitCount ?? 0,
        rule.lastHitAt ?? '',
        rule.createdBy,
        rule.createdAt,
      ];
    }),
  };

  // Stage 46 dedicated RTL worksheets: نظرسنجی‌ها و پاسخ‌های_نظرسنجی
  const sortedPolls = [...(dataset.polls ?? [])].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt),
  );
  const sortedPollResponses = [...(dataset.pollResponses ?? [])].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
  );
  const pollById = new Map<string, AdvisoryPoll>();
  for (const poll of sortedPolls) {
    pollById.set(poll.id, poll);
  }
  const pollStatsById = new Map<
    string,
    { total: number; yes: number; no: number; descriptive: number; unreviewed: number }
  >();
  for (const resp of sortedPollResponses) {
    const bucket = pollStatsById.get(resp.pollId) ?? {
      total: 0,
      yes: 0,
      no: 0,
      descriptive: 0,
      unreviewed: 0,
    };
    bucket.total += 1;
    if (resp.choice === 'yes') bucket.yes += 1;
    else if (resp.choice === 'no') bucket.no += 1;
    if (typeof resp.text === 'string' && resp.text.trim().length > 0) bucket.descriptive += 1;
    if (!resp.isReviewedByAdmin) bucket.unreviewed += 1;
    pollStatsById.set(resp.pollId, bucket);
  }

  const pollsSheet: WorksheetDefinition = {
    name: 'نظرسنجی‌ها',
    columns: [
      { header: 'شناسه نظرسنجی', width: 150 },
      { header: 'عنوان', width: 180 },
      { header: 'پرسش', width: 280 },
      { header: 'نوع', width: 95 },
      { header: 'فعال', width: 65 },
      { header: 'دامنه نمایش', width: 120 },
      { header: 'قالب هدف', width: 100 },
      { header: 'محتوای هدف', width: 180 },
      { header: 'کل پاسخ‌ها', width: 85 },
      { header: 'تعداد بله', width: 80 },
      { header: 'تعداد خیر', width: 80 },
      { header: 'تعداد تشریحی', width: 90 },
      { header: 'بررسی‌نشده', width: 85 },
      { header: 'ترتیب', width: 65 },
      { header: 'تاریخ ایجاد', width: 150 },
    ],
    rows: sortedPolls.map((poll) => {
      const st = pollStatsById.get(poll.id) ?? {
        total: 0,
        yes: 0,
        no: 0,
        descriptive: 0,
        unreviewed: 0,
      };
      const targetNumId = poll.targetContentId
        ? Number.parseInt(poll.targetContentId, 10)
        : NaN;
      const targetContent = Number.isFinite(targetNumId)
        ? maps.contentById.get(targetNumId)
        : undefined;
      return [
        poll.id,
        poll.title,
        poll.question,
        poll.type === 'yes_no' ? 'بله/خیر' : 'تشریحی',
        Boolean(poll.isActive),
        poll.scope === 'all' ? 'همه محتواها' : poll.scope === 'format' ? 'قالب خاص' : 'محتوای خاص',
        poll.targetFormat ? (PERSIAN_FORMAT_LABELS[poll.targetFormat] ?? poll.targetFormat) : '',
        targetContent ? `${targetContent.title} (#${targetContent.id})` : (poll.targetContentId ?? ''),
        st.total,
        st.yes,
        st.no,
        st.descriptive,
        st.unreviewed,
        poll.sortOrder,
        poll.createdAt,
      ];
    }),
  };

  const pollResponsesSheet: WorksheetDefinition = {
    name: 'پاسخ‌های_نظرسنجی',
    columns: [
      { header: 'شناسه پاسخ', width: 150 },
      { header: 'شناسه نظرسنجی', width: 150 },
      { header: 'عنوان نظرسنجی', width: 180 },
      { header: 'شناسه محتوا', width: 85 },
      { header: 'عنوان محتوا', width: 200 },
      { header: 'گزینه', width: 80 },
      { header: 'پاسخ تشریحی', width: 340 },
      { header: 'بررسی‌شده توسط ناظر', width: 110 },
      { header: 'تاریخ ثبت', width: 150 },
    ],
    rows: sortedPollResponses.map((resp, idx) => {
      const poll = pollById.get(resp.pollId);
      const cidNum = Number.parseInt(resp.contentId, 10);
      const content = Number.isFinite(cidNum) ? maps.contentById.get(cidNum) : undefined;
      const safeText = splitLongCellIfNeeded(
        resp.text ?? '',
        'pollResponse',
        idx + 1,
        'text',
        overflowRows,
      );
      return [
        resp.id,
        resp.pollId,
        poll?.title ?? '',
        resp.contentId,
        content?.title ?? '',
        resp.choice === 'yes' ? 'بله' : resp.choice === 'no' ? 'خیر' : '',
        safeText,
        Boolean(resp.isReviewedByAdmin),
        resp.createdAt,
      ];
    }),
  };

  const sheets: WorksheetDefinition[] = [
    summarySheet,
    contentsSheet,
    sourcesSheet,
    filesSheet,
    subtitlesSheet,
    redirectsSheet,
    pollsSheet,
    pollResponsesSheet,
    filmBookSheet,
    collectionsSheet,
    taxonomySheet,
    communitySheet,
  ];

  // Sheet 9 (Conditional): ادامه_متن_طولانی
  if (overflowRows.length > 0) {
    sheets.push({
      name: 'ادامه_متن_طولانی',
      columns: [
        { header: 'موجودیت', width: 95 },
        { header: 'شناسه رکورد', width: 85 },
        { header: 'نام فیلد', width: 115 },
        { header: 'شماره بخش', width: 75 },
        { header: 'کل بخش‌ها', width: 75 },
        { header: 'متن کامل بخش', width: 420 },
      ],
      rows: overflowRows.map((row) => [
        row.entityType,
        row.recordId,
        row.fieldName,
        row.partIndex,
        row.totalParts,
        row.chunkText,
      ]),
    });
  }

  const stylesXml = [
    '<Styles>',
    '<Style ss:ID="Default" ss:Name="Normal">',
    '<Alignment ss:Horizontal="Right" ss:Vertical="Top" ss:WrapText="1"/>',
    '<Font ss:FontName="Tahoma" ss:Size="10" ss:Color="#0F172A"/>',
    '</Style>',
    '<Style ss:ID="Header">',
    '<Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>',
    '<Font ss:FontName="Tahoma" ss:Size="10" ss:Bold="1" ss:Color="#FFFFFF"/>',
    '<Interior ss:Color="#1E3A5F" ss:Pattern="Solid"/>',
    '<Borders>',
    '<Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#0F172A"/>',
    '</Borders>',
    '</Style>',
    '<Style ss:ID="RowAlt">',
    '<Alignment ss:Horizontal="Right" ss:Vertical="Top" ss:WrapText="1"/>',
    '<Font ss:FontName="Tahoma" ss:Size="10" ss:Color="#0F172A"/>',
    '<Interior ss:Color="#F8FAFC" ss:Pattern="Solid"/>',
    '</Style>',
    '</Styles>',
  ].join('\n');

  const worksheetsXml = sheets.map(renderWorksheetXml).join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<?mso-application progid="Excel.Sheet"?>',
    '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"',
    ' xmlns:o="urn:schemas-microsoft-com:office:office"',
    ' xmlns:x="urn:schemas-microsoft-com:office:excel"',
    ' xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"',
    ' xmlns:html="http://www.w3.org/TR/REC-html40">',
    '<DocumentProperties xmlns="urn:schemas-microsoft-com:office:office">',
    `<Title>${escapeXml(`${meta.appName} — Portable Survival Archive`)}</Title>`,
    `<Author>${escapeXml(meta.appName)}</Author>`,
    `<Created>${escapeXml(meta.exportedAtUtc)}</Created>`,
    '</DocumentProperties>',
    stylesXml,
    worksheetsXml,
    '</Workbook>',
  ].join('\n');
}

function safeCsvValue(value: CellValue): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (typeof value === 'boolean') {
    return escapeCsvCell(value ? 'بله' : 'خیر');
  }
  if (typeof value === 'number') {
    return escapeCsvCell(value);
  }
  return escapeCsvCell(neutralizeSpreadsheetFormula(stripIllegalXmlChars(String(value))));
}

export function buildSurvivalContentsCsv(dataset: PortableSurvivalDataset): string {
  const maps = buildLookupMaps(dataset);
  const headers = [
    'شناسه',
    'عنوان',
    'نامک',
    'قالب',
    'وضعیت',
    'زبان',
    'خلاصه',
    'متن خوانا',
    'موضوعات',
    'برچسب‌ها',
    'شخصیت‌ها',
    'رده‌های سنی',
    'سطح اثرگذاری',
    'سطح اثرگذاری (ناب/معمولی)',
    'جنسیت مخاطب',
    'سطح مخاطب',
    'مناسب بین‌الملل',
    'تاریخ نشر اثر',
    'مدت زمان (دقیقه)',
    'مدت زمان (ثانیه)',
    'مدت زمان (فرمت)',
    'سال ساخت',
    'گوینده',
    'تاریخ بازبینی',
    'آخرین بررسی ناظر',
    'بررسی‌کننده',
    'منابع',
    'ویژه',
    'بازدید',
    'دانلود',
    'پسند',
    'ثبت‌کننده',
    'تاریخ انتشار',
    'تاریخ ایجاد',
    'آخرین ویرایش',
  ];

  const lines: string[] = [headers.map((h) => safeCsvValue(h)).join(',')];
  const sortedContents = [...dataset.contents].sort((a, b) => a.id - b.id);

  for (const item of sortedContents) {
    const topicsText = (maps.topicsByContentId.get(item.id) ?? [])
      .map((topic) => formatTopicPath(topic.id, maps.topicById))
      .join(' ; ');
    const tagsText = (maps.tagsByContentId.get(item.id) ?? [])
      .map((tag) => tag.name)
      .join('، ');
    const personsText = (maps.personsByContentId.get(item.id) ?? [])
      .map((person) => person.name)
      .join(' ; ');
    const agesText = formatCanonicalAgeLabelsForExport(
      maps.agesByContentId.get(item.id) ?? [],
    );
    const impactName =
      item.impactLevelId !== null ? (maps.impactById.get(item.impactLevelId)?.name ?? '') : '';
    const impactTierLabel =
      normalizeImpactTier(item, dataset.impactLevels) === 'nab' ? 'ناب' : 'معمولی';
    const genderNorm = normalizeTargetGender(item.targetGender);
    const genderLabel =
      genderNorm === 'male' ? 'مخصوص پسر' : genderNorm === 'female' ? 'مخصوص دختر' : 'عمومی';
    const audienceLevelLabel =
      normalizeAudienceLevel(item.audienceLevel) === 'elite' ? 'نخبگانی' : 'عمومی';
    const durationFormatted =
      typeof item.durationSeconds === 'number' && item.durationSeconds > 0
        ? formatDurationSeconds(item.durationSeconds, false)
        : '';
    const sourcesText = (maps.sourcesByContentId.get(item.id) ?? [])
      .map((src) => [src.title, src.url ?? '', src.note ?? ''].filter(Boolean).join(' | '))
      .join(' ; ');
    const author = maps.userById.get(item.createdById);
    const authorLabel = author ? author.displayName : `#${item.createdById}`;

    const rowValues: CellValue[] = [
      item.id,
      item.title,
      item.slug,
      PERSIAN_FORMAT_LABELS[item.format] ?? item.format,
      PERSIAN_STATUS_LABELS[item.status] ?? String(item.status),
      item.languageCode || 'fa',
      item.summary,
      stripHtmlToReadablePlainText(item.body),
      topicsText,
      tagsText,
      personsText,
      agesText,
      impactName,
      impactTierLabel,
      genderLabel,
      audienceLevelLabel,
      Boolean(item.isInternational),
      item.publishedDate ?? '',
      item.readWatchMinutes,
      item.durationSeconds ?? null,
      durationFormatted,
      item.productionYear ?? null,
      item.speakerName ?? '',
      item.reviewDueDate ?? '',
      item.lastReviewedAt ?? '',
      item.lastReviewedBy ?? '',
      sourcesText,
      item.isFeatured,
      item.viewCount,
      item.downloadCount,
      item.likeCount,
      authorLabel,
      item.publishedAt ?? '',
      item.createdAt,
      item.updatedAt,
    ];

    lines.push(rowValues.map((v) => safeCsvValue(v)).join(','));
  }

  return `${UTF8_BOM}${lines.join('\r\n')}`;
}

function sanitizeSourceFieldForPipeDelimiter(value: string): string {
  return stripIllegalXmlChars(value)
    .replace(/\|/g, '—')
    .replace(/\r?\n+/g, ' ')
    .trim();
}

function sanitizeTemplateBodyForRoundTrip(rawBodyHtmlOrText: string): string {
  const clean = stripIllegalXmlChars(rawBodyHtmlOrText).trim();
  if (!clean) {
    return '';
  }
  // Prevent accidental top-level Smart-Import boundary or tag lines inside body from breaking parser blocks
  return clean
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => {
      const trimmed = line.trim();
      if (/^\[[^\]]{1,40}\]\s*$/.test(trimmed)) {
        return `(${trimmed.slice(1, -1)})`;
      }
      return line;
    })
    .join('\n');
}

export function buildSurvivalSmartTemplateTxt(
  dataset: PortableSurvivalDataset,
  meta: PortableSurvivalExportMeta,
): string {
  const maps = buildLookupMaps(dataset);
  const sortedContents = [...dataset.contents].sort((a, b) => a.id - b.id);

  const headerLines = [
    `# آرشیو متنی بقای داده — ${meta.appName}`,
    `# تاریخ ایجاد (UTC): ${meta.exportedAtUtc} | مرحله: ${meta.stageNumber} | تعداد محتواها: ${sortedContents.length}`,
    '# هر بلوک این فایل مستقیماً با ابزار «درج هوشمند» قابل بازیابی است.',
    '',
  ];

  const blocks: string[] = [];

  for (const item of sortedContents) {
    const topicsText = (maps.topicsByContentId.get(item.id) ?? [])
      .map((topic) => formatTopicPath(topic.id, maps.topicById))
      .join(' ; ');
    const tagsText = (maps.tagsByContentId.get(item.id) ?? [])
      .map((tag) => tag.name)
      .join('، ');
    const personsText = (maps.personsByContentId.get(item.id) ?? [])
      .map((person) => person.name)
      .join(' ; ');
    const agesText = formatCanonicalAgeLabelsForExport(
      maps.agesByContentId.get(item.id) ?? [],
    );
    const impactName =
      item.impactLevelId !== null ? (maps.impactById.get(item.impactLevelId)?.name ?? '') : '';
    const sources = maps.sourcesByContentId.get(item.id) ?? [];
    const formatLabel = PERSIAN_FORMAT_LABELS[item.format] ?? item.format;

    const lines: string[] = [
      '[شروع قالب]',
      `[عنوان] ${stripIllegalXmlChars(item.title).replace(/\r?\n+/g, ' ').trim()}`,
      `[خلاصه] ${stripIllegalXmlChars(item.summary).replace(/\r?\n+/g, ' ').trim()}`,
      `[قالب] ${formatLabel}`,
    ];

    if (topicsText) {
      lines.push(`[موضوعات] ${topicsText}`);
    }
    if (tagsText) {
      lines.push(`[برچسب‌ها] ${tagsText}`);
    }
    if (personsText) {
      lines.push(`[شخصیت‌ها] ${personsText}`);
    }
    if (agesText) {
      lines.push(`[رده‌ی سنی] ${agesText}`);
    }
    if (item.targetGender) {
      const genderNorm = normalizeTargetGender(item.targetGender);
      const genderText =
        genderNorm === 'male' ? 'پسر' : genderNorm === 'female' ? 'دختر' : 'عمومی';
      lines.push(`[جنسیت مخاطب] ${genderText}`);
    }
    if (item.audienceLevel) {
      const levelText =
        normalizeAudienceLevel(item.audienceLevel) === 'elite' ? 'نخبگانی' : 'عمومی';
      lines.push(`[سطح مخاطب] ${levelText}`);
    }
    if (typeof item.isInternational === 'boolean') {
      lines.push(`[بین‌المللی] ${item.isInternational ? 'بله' : 'خیر'}`);
    }
    if (item.impactTier) {
      lines.push(`[اثرگذاری] ${item.impactTier === 'nab' ? 'ناب' : 'معمولی'}`);
    } else if (impactName) {
      lines.push(`[سطح اثرگذاری] ${impactName}`);
    }
    if (typeof item.durationSeconds === 'number' && item.durationSeconds > 0) {
      lines.push(`[مدت] ${formatDurationSeconds(item.durationSeconds, false)}`);
    } else if (item.readWatchMinutes !== null && item.readWatchMinutes > 0) {
      lines.push(`[مدت زمان] ${item.readWatchMinutes} دقیقه`);
    }
    if (item.publishedDate && item.publishedDate.trim().length > 0) {
      lines.push(`[تاریخ نشر] ${stripIllegalXmlChars(item.publishedDate).trim()}`);
    }
    if (typeof item.productionYear === 'number' && Number.isFinite(item.productionYear)) {
      lines.push(`[سال ساخت] ${item.productionYear}`);
    }
    if (item.speakerName && item.speakerName.trim().length > 0) {
      lines.push(
        `[گوینده] ${stripIllegalXmlChars(item.speakerName).replace(/\r?\n+/g, ' ').trim()}`,
      );
    }
    if (item.reviewDueDate && item.reviewDueDate.trim().length > 0) {
      lines.push(`[تاریخ بازبینی] ${stripIllegalXmlChars(item.reviewDueDate).trim()}`);
    }
    if (sources.length > 0) {
      lines.push('[منابع]');
      for (const src of sources) {
        const safeTitle = sanitizeSourceFieldForPipeDelimiter(src.title);
        if (!safeTitle) continue;
        const safeUrl = (src.url ?? '').trim();
        const safeNote = src.note ? sanitizeSourceFieldForPipeDelimiter(src.note) : '';
        if (safeUrl && safeNote) {
          lines.push(`- ${safeTitle} | ${safeUrl} | ${safeNote}`);
        } else if (safeUrl) {
          lines.push(`- ${safeTitle} | ${safeUrl}`);
        } else if (safeNote) {
          lines.push(`- ${safeTitle} | | ${safeNote}`);
        } else {
          lines.push(`- ${safeTitle}`);
        }
      }
    }

    const bodyText = sanitizeTemplateBodyForRoundTrip(
      stripHtmlToReadablePlainText(item.body),
    );
    lines.push('[متن کامل]');
    if (bodyText) {
      lines.push(bodyText);
    }

    // Stage 44: Append clean [زیرنویس] blocks per language right before [پایان قالب]
    const contentSubtitles = maps.subtitlesByContentId.get(item.id) ?? [];
    for (const sub of contentSubtitles) {
      const safeLabel = sanitizeSourceFieldForPipeDelimiter(sub.label);
      const defaultTag = sub.isDefault ? 'پیش‌فرض' : 'عادی';
      lines.push(`[زیرنویس] ${sub.languageCode} | ${safeLabel} | ${sub.direction} | ${defaultTag}`);
      const safeVtt = sanitizeTemplateBodyForRoundTrip(sub.vttContent ?? '');
      if (safeVtt) {
        lines.push(safeVtt);
      }
    }

    lines.push('[پایان قالب]');

    blocks.push(lines.join('\n'));
  }

  return `${UTF8_BOM}${headerLines.join('\n')}${blocks.join('\n\n')}\n`;
}
