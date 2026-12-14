import type { IClock } from '../abstractions/IClock';
import type { IDataStore } from '../abstractions/IDataStore';
import type { ILogger } from '../abstractions/ILogger';
import type {
  ISurvivalExportRepository,
  ISurvivalHostMirror,
} from '../abstractions/survivalExportRepository';
import type { AppUser } from '../domain/auth';
import type { Collection, CollectionItem } from '../domain/collections';
import type { CommentItem } from '../domain/comments';
import {
  isContentSoftDeleted,
  type ContentAgeGroup,
  type ContentFile,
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
import type { ContentRequestItem } from '../domain/requests';
import type { FeatureFlag, SiteSetting } from '../domain/settings';
import type { ContentSubtitle } from '../domain/subtitles';
import {
  SURVIVAL_EXPORT_IDLE_TTL_MS,
  type SurvivalExportFormat,
  type SurvivalExportRecord,
  type SurvivalExportStorageTarget,
  type SurvivalExportTrigger,
  type SurvivalPurgeReport,
} from '../domain/survivalExport';
import type { AgeGroup, ImpactLevel, Person, Tag, Topic } from '../domain/taxonomy';
import { PermissionPolicyService } from './permissionPolicyService';
import type {
  PortableSurvivalDataset,
  SafePublicUserRef,
} from './survivalExportSerializer';

export const SURVIVAL_ADMIN_ROUTE_PATH = '#/admin/backup' as const;

const SAFE_READ_STORES = {
  CONTENT_ITEMS: 'contentItems',
  CONTENT_SOURCES: 'contentSources',
  CONTENT_FILES: 'contentFiles',
  CONTENT_SUBTITLES: 'contentSubtitles',
  CONTENT_REDIRECTS: 'contentRedirects',
  CONTENT_TOPICS: 'contentTopics',
  CONTENT_TAGS: 'contentTags',
  CONTENT_PERSONS: 'contentPersons',
  CONTENT_AGE_GROUPS: 'contentAgeGroups',
  TOPICS: 'topics',
  TAGS: 'tags',
  PERSONS: 'persons',
  AGE_GROUPS: 'ageGroups',
  IMPACT_LEVELS: 'impactLevels',
  FILM_INFOS: 'filmInfos',
  BOOK_INFOS: 'bookInfos',
  COLLECTIONS: 'collections',
  COLLECTION_ITEMS: 'collectionItems',
  CONTENT_TRANSLATIONS: 'contentTranslations',
  GAMES: 'games',
  GAME_AGE_GROUPS: 'gameAgeGroups',
  COMMENTS: 'comments',
  CONTENT_REQUESTS: 'contentRequests',
  HERO_SLIDES: 'heroSlides',
  HOME_SHELVES: 'homeShelves',
  STATIC_PAGES: 'staticPages',
  ANNOUNCEMENTS: 'announcements',
  SITE_SETTINGS: 'siteSettings',
  FEATURE_FLAGS: 'featureFlags',
  USERS: 'users',
  POLLS: 'polls',
  POLL_RESPONSES: 'pollResponses',
} as const;

/**
 * Stage 44, 45 & 46: Editorial, retention & advisory poll stores strictly exempt from the 14-day idle survival-export cleanup.
 * Active subtitles, redirects, advisory polls/responses, and media/covers/subtitles belonging to soft-deleted items inside the
 * 30-day trash MUST NEVER be purged by survival-export TTL cleanup.
 */
export const SURVIVAL_CLEANUP_EXEMPT_STORES = [
  'contentSubtitles',
  'contentFiles',
  'contentItems',
  'contentRedirects',
  'polls',
  'pollResponses',
] as const;

export function isAssetExemptFromSurvivalCleanup(
  storeOrStorageKey: string,
  referencedSubtitleKeys?: ReadonlySet<string>,
): boolean {
  if ((SURVIVAL_CLEANUP_EXEMPT_STORES as readonly string[]).includes(storeOrStorageKey)) {
    return true;
  }
  if (referencedSubtitleKeys && referencedSubtitleKeys.has(storeOrStorageKey)) {
    return true;
  }
  return false;
}

const SECRET_SETTING_KEY_PATTERN =
  /secret|password|token|accesskey|apikey|signing|s3\.|credential|private|otp|salt/i;

const FORMAT_METADATA: Readonly<
  Record<SurvivalExportFormat, { ext: string; mimeType: string; slugPart: string }>
> = {
  excel_xls: {
    ext: 'xls',
    mimeType: 'application/vnd.ms-excel;charset=utf-8',
    slugPart: 'workbook',
  },
  csv_flat: {
    ext: 'csv',
    mimeType: 'text/csv;charset=utf-8',
    slugPart: 'contents',
  },
  smart_template_txt: {
    ext: 'txt',
    mimeType: 'text/plain;charset=utf-8',
    slugPart: 'smart-import',
  },
};

export interface SurvivalExportListItem {
  record: SurvivalExportRecord;
  remainingDays: number;
}

export interface ListSurvivalExportsResult {
  ok: boolean;
  statusCode: 200 | 403 | 404;
  items: SurvivalExportListItem[];
  totalSizeBytes: number;
  purgeReport: SurvivalPurgeReport | null;
}

export interface GenerateSurvivalExportResult {
  ok: boolean;
  statusCode: 200 | 403 | 404 | 500;
  record: SurvivalExportRecord | null;
  bytes: Uint8Array | null;
  errorCode?: string;
}

export interface DownloadSurvivalExportResult {
  ok: boolean;
  statusCode: 200 | 403 | 404 | 422;
  record: SurvivalExportRecord | null;
  bytes: Uint8Array | null;
  integrityVerified: boolean;
  errorCode?: 'NOT_FOUND' | 'BLOB_MISSING' | 'CHECKSUM_MISMATCH' | 'UNAUTHORIZED';
}

export interface UpdateSurvivalPinResult {
  ok: boolean;
  statusCode: 200 | 403 | 404;
  record: SurvivalExportRecord | null;
}

export interface DeleteSurvivalExportResult {
  ok: boolean;
  statusCode: 200 | 403 | 404;
  deletedId: number | null;
}

export interface AdminPurgeSurvivalResult {
  ok: boolean;
  statusCode: 200 | 403 | 404;
  report: SurvivalPurgeReport | null;
}

export interface SurvivalExportServiceOptions {
  dataStore: IDataStore;
  repository: ISurvivalExportRepository;
  permissionPolicyService: PermissionPolicyService;
  clock: IClock;
  logger: ILogger;
  hostMirror?: ISurvivalHostMirror;
  appName?: string;
  stageNumber?: number;
  databaseVersion?: number;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function timingSafeEqualStrings(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function sha256Pure(messageBytes: Uint8Array): string {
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

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  for (let i = 0; i < 8; i += 1) {
    outView.setUint32(i * 4, H[i], false);
  }
  return bytesToHex(out);
}

export async function computeSurvivalSha256HexAsync(bytes: Uint8Array): Promise<string> {
  try {
    const subtle = globalThis.crypto?.subtle;
    if (subtle && typeof subtle.digest === 'function') {
      const cleanCopy = new Uint8Array(bytes.byteLength);
      cleanCopy.set(bytes);
      const digest = await subtle.digest('SHA-256', cleanCopy.buffer);
      return bytesToHex(new Uint8Array(digest));
    }
  } catch {
    // Fallback to pure-TS SHA-256 below
  }
  return sha256Pure(bytes);
}

function encodeUtf8(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

function formatUtcFileStamp(date: Date): { stamp: string; year: string; month: string } {
  const year = String(date.getUTCFullYear());
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return {
    stamp: `${year}${month}${day}-${hh}${mm}${ss}`,
    year,
    month,
  };
}

function computeRemainingDays(expiresAtIso: string, nowMs: number): number {
  const expiresMs = Date.parse(expiresAtIso);
  if (!Number.isFinite(expiresMs)) {
    return 0;
  }
  const diff = expiresMs - nowMs;
  if (diff <= 0) {
    return 0;
  }
  return Math.ceil(diff / (24 * 60 * 60 * 1000));
}

export class SurvivalExportService {
  private readonly dataStore: IDataStore;
  private readonly repository: ISurvivalExportRepository;
  private readonly permissionPolicyService: PermissionPolicyService;
  private readonly clock: IClock;
  private readonly logger: ILogger;
  private readonly hostMirror?: ISurvivalHostMirror;
  private readonly appName: string;
  private readonly stageNumber: number;
  private readonly databaseVersion: number;

  constructor(options: SurvivalExportServiceOptions) {
    this.dataStore = options.dataStore;
    this.repository = options.repository;
    this.permissionPolicyService = options.permissionPolicyService;
    this.clock = options.clock;
    this.logger = options.logger;
    this.hostMirror = options.hostMirror;
    this.appName = options.appName ?? 'معراج اندیشه';
    this.stageNumber = options.stageNumber ?? 40;
    this.databaseVersion = options.databaseVersion ?? 27;
  }

  private async safeReadStoreAsync<T>(storeName: string): Promise<T[]> {
    try {
      return await this.dataStore.getAll<T>(storeName);
    } catch {
      return [];
    }
  }

  /**
   * Collects only editorial & public metadata.
   * NEVER reads sessions, authTokens, otpCodes, S3 credentials, password hashes, or member emails/phones.
   * Stage 45: By default exports only active (non-trashed) content items to keep Excel/CSV/TXT clean,
   * while always including `contentRedirects` for HTTP 301 migration readiness.
   */
  public async collectSafePortableDatasetAsync(options?: {
    includeTrashed?: boolean;
  }): Promise<PortableSurvivalDataset> {
    const [
      allContents,
      allSources,
      allFiles,
      allSubtitles,
      redirects,
      allContentTopics,
      allContentTags,
      allContentPersons,
      allContentAgeGroups,
      topics,
      tags,
      persons,
      ageGroups,
      impactLevels,
      allFilmInfos,
      allBookInfos,
      collections,
      collectionItems,
      allTranslations,
      games,
      gameAgeGroups,
      comments,
      contentRequests,
      heroSlides,
      homeShelves,
      staticPages,
      announcements,
      rawSiteSettings,
      featureFlags,
      rawUsers,
      polls,
      pollResponses,
    ] = await Promise.all([
      this.safeReadStoreAsync<ContentItem>(SAFE_READ_STORES.CONTENT_ITEMS),
      this.safeReadStoreAsync<ContentSource>(SAFE_READ_STORES.CONTENT_SOURCES),
      this.safeReadStoreAsync<ContentFile>(SAFE_READ_STORES.CONTENT_FILES),
      this.safeReadStoreAsync<ContentSubtitle>(SAFE_READ_STORES.CONTENT_SUBTITLES),
      this.safeReadStoreAsync<ContentRedirect>(SAFE_READ_STORES.CONTENT_REDIRECTS),
      this.safeReadStoreAsync<ContentTopic>(SAFE_READ_STORES.CONTENT_TOPICS),
      this.safeReadStoreAsync<ContentTag>(SAFE_READ_STORES.CONTENT_TAGS),
      this.safeReadStoreAsync<ContentPerson>(SAFE_READ_STORES.CONTENT_PERSONS),
      this.safeReadStoreAsync<ContentAgeGroup>(SAFE_READ_STORES.CONTENT_AGE_GROUPS),
      this.safeReadStoreAsync<Topic>(SAFE_READ_STORES.TOPICS),
      this.safeReadStoreAsync<Tag>(SAFE_READ_STORES.TAGS),
      this.safeReadStoreAsync<Person>(SAFE_READ_STORES.PERSONS),
      this.safeReadStoreAsync<AgeGroup>(SAFE_READ_STORES.AGE_GROUPS),
      this.safeReadStoreAsync<ImpactLevel>(SAFE_READ_STORES.IMPACT_LEVELS),
      this.safeReadStoreAsync<FilmInfo>(SAFE_READ_STORES.FILM_INFOS),
      this.safeReadStoreAsync<BookInfo>(SAFE_READ_STORES.BOOK_INFOS),
      this.safeReadStoreAsync<Collection>(SAFE_READ_STORES.COLLECTIONS),
      this.safeReadStoreAsync<CollectionItem>(SAFE_READ_STORES.COLLECTION_ITEMS),
      this.safeReadStoreAsync<ContentTranslationLink>(SAFE_READ_STORES.CONTENT_TRANSLATIONS),
      this.safeReadStoreAsync<GameItem>(SAFE_READ_STORES.GAMES),
      this.safeReadStoreAsync<GameAgeGroup>(SAFE_READ_STORES.GAME_AGE_GROUPS),
      this.safeReadStoreAsync<CommentItem>(SAFE_READ_STORES.COMMENTS),
      this.safeReadStoreAsync<ContentRequestItem>(SAFE_READ_STORES.CONTENT_REQUESTS),
      this.safeReadStoreAsync<HeroSlide>(SAFE_READ_STORES.HERO_SLIDES),
      this.safeReadStoreAsync<HomeShelf>(SAFE_READ_STORES.HOME_SHELVES),
      this.safeReadStoreAsync<StaticPage>(SAFE_READ_STORES.STATIC_PAGES),
      this.safeReadStoreAsync<AnnouncementItem>(SAFE_READ_STORES.ANNOUNCEMENTS),
      this.safeReadStoreAsync<SiteSetting>(SAFE_READ_STORES.SITE_SETTINGS),
      this.safeReadStoreAsync<FeatureFlag>(SAFE_READ_STORES.FEATURE_FLAGS),
      this.safeReadStoreAsync<AppUser>(SAFE_READ_STORES.USERS),
      this.safeReadStoreAsync<AdvisoryPoll>(SAFE_READ_STORES.POLLS),
      this.safeReadStoreAsync<PollResponse>(SAFE_READ_STORES.POLL_RESPONSES),
    ]);

    const includeTrashed = Boolean(options?.includeTrashed);
    const contents = includeTrashed
      ? allContents
      : allContents.filter((c) => !isContentSoftDeleted(c));
    const includedContentIds = new Set(contents.map((c) => c.id));
    const filterByIncluded = <T extends { contentId: number }>(rows: T[]): T[] =>
      includeTrashed ? rows : rows.filter((r) => includedContentIds.has(r.contentId));

    const publicSiteSettings: SiteSetting[] = rawSiteSettings
      .filter((setting) => setting && typeof setting.key === 'string')
      .filter((setting) => !SECRET_SETTING_KEY_PATTERN.test(setting.key))
      .map((setting) => ({
        key: setting.key,
        value: String(setting.value ?? ''),
      }));

    // Strict PII & secret redaction: ONLY id, displayName, role, isActive
    const publicUsers: SafePublicUserRef[] = rawUsers
      .filter((u) => u && typeof u.id === 'number')
      .map((u) => ({
        id: u.id,
        displayName: u.displayName || `#${u.id}`,
        role: u.role,
        isActive: Boolean(u.isActive),
      }));

    return {
      contents,
      sources: filterByIncluded(allSources),
      files: filterByIncluded(allFiles),
      subtitles: filterByIncluded(allSubtitles),
      redirects,
      contentTopics: filterByIncluded(allContentTopics),
      contentTags: filterByIncluded(allContentTags),
      contentPersons: filterByIncluded(allContentPersons),
      contentAgeGroups: filterByIncluded(allContentAgeGroups),
      topics,
      tags,
      persons,
      ageGroups,
      impactLevels,
      filmInfos: filterByIncluded(allFilmInfos),
      bookInfos: filterByIncluded(allBookInfos),
      collections,
      collectionItems,
      translations: filterByIncluded(allTranslations),
      games,
      gameAgeGroups,
      comments,
      contentRequests,
      heroSlides,
      homeShelves,
      staticPages,
      announcements,
      publicSiteSettings,
      featureFlags,
      publicUsers,
      polls,
      pollResponses,
    };
  }

  /**
   * Stage 44: Lists all active subtitle storage keys & managed subtitle IDs currently referenced
   * by existing contents so cleanup tasks treat them as strictly protected/exempt assets.
   */
  public async collectProtectedSubtitleAssetsAsync(): Promise<{
    managedSubtitleIds: number[];
    legacySubtitleStorageKeys: string[];
  }> {
    const [contents, managedSubtitles, files] = await Promise.all([
      this.safeReadStoreAsync<ContentItem>(SAFE_READ_STORES.CONTENT_ITEMS),
      this.safeReadStoreAsync<ContentSubtitle>(SAFE_READ_STORES.CONTENT_SUBTITLES),
      this.safeReadStoreAsync<ContentFile>(SAFE_READ_STORES.CONTENT_FILES),
    ]);
    const existingContentIds = new Set(contents.map((c) => c.id));
    const managedSubtitleIds = managedSubtitles
      .filter((sub) => existingContentIds.has(sub.contentId))
      .map((sub) => sub.id);
    const legacySubtitleStorageKeys = files
      .filter((f) => f.kind === 4 && existingContentIds.has(f.contentId) && Boolean(f.storageKey))
      .map((f) => f.storageKey as string);
    return { managedSubtitleIds, legacySubtitleStorageKeys };
  }

  /**
   * Stage 45: Lists all media files, thumbnails, and managed subtitles belonging to soft-deleted
   * items inside the 30-day trash so Stage 40's 14-day idle cleanup NEVER touches them.
   */
  public async collectProtectedTrashAssetsAsync(): Promise<{
    trashedContentIds: number[];
    protectedStorageKeys: string[];
    protectedSubtitleIds: number[];
  }> {
    const [contents, files, managedSubtitles] = await Promise.all([
      this.safeReadStoreAsync<ContentItem>(SAFE_READ_STORES.CONTENT_ITEMS),
      this.safeReadStoreAsync<ContentFile>(SAFE_READ_STORES.CONTENT_FILES),
      this.safeReadStoreAsync<ContentSubtitle>(SAFE_READ_STORES.CONTENT_SUBTITLES),
    ]);

    const trashedItems = contents.filter((c) => isContentSoftDeleted(c));
    const trashedIds = new Set(trashedItems.map((c) => c.id));
    const keys = new Set<string>();

    for (const item of trashedItems) {
      if (item.thumbnailKey) {
        keys.add(item.thumbnailKey);
      }
    }
    for (const file of files) {
      if (trashedIds.has(file.contentId) && file.storageKey) {
        keys.add(file.storageKey);
      }
    }
    const protectedSubtitleIds = managedSubtitles
      .filter((sub) => trashedIds.has(sub.contentId))
      .map((sub) => sub.id);

    return {
      trashedContentIds: Array.from(trashedIds),
      protectedStorageKeys: Array.from(keys),
      protectedSubtitleIds,
    };
  }

  public async purgeExpiredUnusedExportsAsync(): Promise<SurvivalPurgeReport> {
    const nowDate = this.clock.now();
    const nowMs = nowDate.getTime();
    const checkedAt = nowDate.toISOString();

    const allRecords = await this.repository.listRecordsAsync();
    const purgedIds: number[] = [];
    let freedBytes = 0;

    const [protectedAssets, protectedTrashAssets] = await Promise.all([
      this.collectProtectedSubtitleAssetsAsync(),
      this.collectProtectedTrashAssetsAsync(),
    ]);
    const protectedKeySet = new Set([
      ...protectedAssets.legacySubtitleStorageKeys,
      ...protectedTrashAssets.protectedStorageKeys,
    ]);

    for (const record of allRecords) {
      if (record.isPinned) {
        continue;
      }
      if (
        record.hostStorageKey &&
        isAssetExemptFromSurvivalCleanup(record.hostStorageKey, protectedKeySet)
      ) {
        continue;
      }
      const expiresMs = Date.parse(record.expiresAt);
      if (Number.isFinite(expiresMs) && expiresMs <= nowMs) {
        if (record.hostStorageKey && this.hostMirror) {
          try {
            await this.hostMirror.deleteMirroredKeyAsync(record.hostStorageKey);
          } catch {
            // Never block local cleanup if external mirror delete fails
          }
        }
        await this.repository.deleteRecordAndBytesAsync(record.id);
        purgedIds.push(record.id);
        freedBytes += record.sizeBytes;
      }
    }

    if (purgedIds.length > 0) {
      this.logger.info('SURVIVAL_EXPORTS_PURGED', {
        purgedCount: purgedIds.length,
        freedBytes,
        purgedIds,
        checkedAt,
      });
    }

    return {
      purgedCount: purgedIds.length,
      freedBytes,
      purgedIds,
      checkedAt,
    };
  }

  public async purgeExpiredAsAdminAsync(
    actor: AppUser | null,
  ): Promise<AdminPurgeSurvivalResult> {
    const auth = await this.permissionPolicyService.authorizePermission(
      actor,
      'backup.manage',
      SURVIVAL_ADMIN_ROUTE_PATH,
    );
    if (!auth.allowed) {
      return { ok: false, statusCode: auth.statusCode, report: null };
    }
    const report = await this.purgeExpiredUnusedExportsAsync();
    return { ok: true, statusCode: 200, report };
  }

  public async listExportsAsync(actor: AppUser | null): Promise<ListSurvivalExportsResult> {
    const auth = await this.permissionPolicyService.authorizePermission(
      actor,
      'backup.manage',
      SURVIVAL_ADMIN_ROUTE_PATH,
    );
    if (!auth.allowed) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        items: [],
        totalSizeBytes: 0,
        purgeReport: null,
      };
    }

    const purgeReport = await this.purgeExpiredUnusedExportsAsync();
    const records = await this.repository.listRecordsAsync();
    const nowMs = this.clock.now().getTime();
    let totalSizeBytes = 0;

    const items: SurvivalExportListItem[] = records.map((record) => {
      totalSizeBytes += record.sizeBytes;
      return {
        record,
        remainingDays: record.isPinned
          ? -1
          : computeRemainingDays(record.expiresAt, nowMs),
      };
    });

    return {
      ok: true,
      statusCode: 200,
      items,
      totalSizeBytes,
      purgeReport,
    };
  }

  public async generateAndStoreExportAsync(
    actor: AppUser | null | 'SYSTEM',
    format: SurvivalExportFormat,
    trigger: SurvivalExportTrigger,
  ): Promise<GenerateSurvivalExportResult> {
    if (actor !== 'SYSTEM') {
      const auth = await this.permissionPolicyService.authorizePermission(
        actor,
        'backup.manage',
        SURVIVAL_ADMIN_ROUTE_PATH,
      );
      if (!auth.allowed) {
        return {
          ok: false,
          statusCode: auth.statusCode,
          record: null,
          bytes: null,
          errorCode: 'UNAUTHORIZED',
        };
      }
    }

    await this.purgeExpiredUnusedExportsAsync();

    const nowDate = this.clock.now();
    const nowIso = nowDate.toISOString();
    const expiresAtIso = new Date(
      nowDate.getTime() + SURVIVAL_EXPORT_IDLE_TTL_MS,
    ).toISOString();

    const dataset = await this.collectSafePortableDatasetAsync();
    const {
      buildSurvivalContentsCsv,
      buildSurvivalExcelXml,
      buildSurvivalSmartTemplateTxt,
      computeSurvivalCounts,
    } = await import('./survivalExportSerializer');
    const counts = computeSurvivalCounts(dataset);
    const meta = {
      exportedAtUtc: nowIso,
      appName: this.appName,
      stageNumber: this.stageNumber,
      databaseVersion: this.databaseVersion,
      trigger,
      counts,
    };

    let textOutput = '';
    if (format === 'excel_xls') {
      textOutput = buildSurvivalExcelXml(dataset, meta);
    } else if (format === 'csv_flat') {
      textOutput = buildSurvivalContentsCsv(dataset);
    } else {
      textOutput = buildSurvivalSmartTemplateTxt(dataset, meta);
    }

    const bytes = encodeUtf8(textOutput);
    const sha256 = await computeSurvivalSha256HexAsync(bytes);

    const fmtInfo = FORMAT_METADATA[format];
    const { stamp, year, month } = formatUtcFileStamp(nowDate);
    const triggerSlug = trigger === 'Scheduled' ? 'auto' : 'manual';
    const fileName = `meraj-survival-${fmtInfo.slugPart}-${triggerSlug}-${stamp}.${fmtInfo.ext}`;

    let storageTarget: SurvivalExportStorageTarget = 'local_db';
    let hostStorageKey: string | null = null;

    if (this.hostMirror) {
      try {
        const isActive = await this.hostMirror.isMirrorActiveAsync();
        if (isActive) {
          const candidateKey = `private/survival-exports/${year}/${month}/${fileName}`;
          const mirrored = await this.hostMirror.saveMirroredBytesAsync({
            storageKey: candidateKey,
            bytes,
            mimeType: fmtInfo.mimeType,
            fileName,
          });
          if (mirrored) {
            storageTarget = 'host_storage';
            hostStorageKey = candidateKey;
          }
        }
      } catch {
        storageTarget = 'local_db';
        hostStorageKey = null;
      }
    }

    const createdRecord = await this.repository.createRecordWithBytesAsync(
      {
        fileName,
        format,
        mimeType: fmtInfo.mimeType,
        trigger,
        storageTarget,
        hostStorageKey,
        sizeBytes: bytes.byteLength,
        sha256,
        counts,
        createdAt: nowIso,
        lastAccessedAt: null,
        accessCount: 0,
        expiresAt: expiresAtIso,
        isPinned: false,
        createdByUserId: actor === 'SYSTEM' ? null : actor?.id ?? null,
      },
      bytes,
    );

    this.logger.info('SURVIVAL_EXPORT_CREATED', {
      exportId: createdRecord.id,
      fileName: createdRecord.fileName,
      format: createdRecord.format,
      trigger: createdRecord.trigger,
      storageTarget: createdRecord.storageTarget,
      sizeBytes: createdRecord.sizeBytes,
      contentsCount: createdRecord.counts.contents,
      expiresAt: createdRecord.expiresAt,
    });

    return {
      ok: true,
      statusCode: 200,
      record: createdRecord,
      bytes,
    };
  }

  public async downloadExportAsync(
    actor: AppUser | null,
    exportId: number,
  ): Promise<DownloadSurvivalExportResult> {
    const auth = await this.permissionPolicyService.authorizePermission(
      actor,
      'backup.manage',
      SURVIVAL_ADMIN_ROUTE_PATH,
    );
    if (!auth.allowed) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        record: null,
        bytes: null,
        integrityVerified: false,
        errorCode: 'UNAUTHORIZED',
      };
    }

    const record = await this.repository.getRecordByIdAsync(exportId);
    if (!record) {
      return {
        ok: false,
        statusCode: 404,
        record: null,
        bytes: null,
        integrityVerified: false,
        errorCode: 'NOT_FOUND',
      };
    }

    const bytes = await this.repository.getBytesByExportIdAsync(exportId);
    if (!bytes) {
      return {
        ok: false,
        statusCode: 404,
        record,
        bytes: null,
        integrityVerified: false,
        errorCode: 'BLOB_MISSING',
      };
    }

    const actualSha = await computeSurvivalSha256HexAsync(bytes);
    if (!timingSafeEqualStrings(actualSha, record.sha256)) {
      this.logger.warn('SURVIVAL_EXPORT_CHECKSUM_MISMATCH', {
        exportId: record.id,
        fileName: record.fileName,
      });
      return {
        ok: false,
        statusCode: 422,
        record,
        bytes: null,
        integrityVerified: false,
        errorCode: 'CHECKSUM_MISMATCH',
      };
    }

    const nowDate = this.clock.now();
    const nowIso = nowDate.toISOString();
    const extendedExpiresAt = new Date(
      nowDate.getTime() + SURVIVAL_EXPORT_IDLE_TTL_MS,
    ).toISOString();

    const updatedRecord = await this.repository.updateRecordAsync({
      ...record,
      accessCount: record.accessCount + 1,
      lastAccessedAt: nowIso,
      expiresAt: extendedExpiresAt,
    });

    return {
      ok: true,
      statusCode: 200,
      record: updatedRecord,
      bytes,
      integrityVerified: true,
    };
  }

  public async setPinStateAsync(
    actor: AppUser | null,
    exportId: number,
    isPinned: boolean,
  ): Promise<UpdateSurvivalPinResult> {
    const auth = await this.permissionPolicyService.authorizePermission(
      actor,
      'backup.manage',
      SURVIVAL_ADMIN_ROUTE_PATH,
    );
    if (!auth.allowed) {
      return { ok: false, statusCode: auth.statusCode, record: null };
    }

    const existing = await this.repository.getRecordByIdAsync(exportId);
    if (!existing) {
      return { ok: false, statusCode: 404, record: null };
    }

    let nextExpiresAt = existing.expiresAt;
    if (!isPinned) {
      const baseMs = Date.parse(existing.lastAccessedAt ?? existing.createdAt);
      const validBaseMs = Number.isFinite(baseMs) ? baseMs : this.clock.now().getTime();
      nextExpiresAt = new Date(validBaseMs + SURVIVAL_EXPORT_IDLE_TTL_MS).toISOString();
    }

    const updated = await this.repository.updateRecordAsync({
      ...existing,
      isPinned,
      expiresAt: nextExpiresAt,
    });

    return {
      ok: true,
      statusCode: 200,
      record: updated,
    };
  }

  public async deleteExportAsync(
    actor: AppUser | null,
    exportId: number,
  ): Promise<DeleteSurvivalExportResult> {
    const auth = await this.permissionPolicyService.authorizePermission(
      actor,
      'backup.manage',
      SURVIVAL_ADMIN_ROUTE_PATH,
    );
    if (!auth.allowed) {
      return { ok: false, statusCode: auth.statusCode, deletedId: null };
    }

    const existing = await this.repository.getRecordByIdAsync(exportId);
    if (!existing) {
      return { ok: false, statusCode: 404, deletedId: null };
    }

    if (existing.hostStorageKey && this.hostMirror) {
      try {
        await this.hostMirror.deleteMirroredKeyAsync(existing.hostStorageKey);
      } catch {
        // Ignore mirror deletion failure so local vault deletion still succeeds
      }
    }

    await this.repository.deleteRecordAndBytesAsync(exportId);
    this.logger.info('SURVIVAL_EXPORT_DELETED', {
      exportId,
      fileName: existing.fileName,
    });

    return {
      ok: true,
      statusCode: 200,
      deletedId: exportId,
    };
  }
}
