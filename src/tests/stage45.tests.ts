import type { IClock } from '../core/abstractions/IClock';
import type { IContentRepository } from '../core/abstractions/contentRepository';
import type { IDataStore } from '../core/abstractions/IDataStore';
import type { IFileStorage } from '../core/abstractions/fileStorage';
import type { ILogger } from '../core/abstractions/ILogger';
import type { IContentRedirectRepository } from '../core/abstractions/redirectRepository';
import type { IContentSubtitleRepository } from '../core/abstractions/subtitleRepository';
import type { ISurvivalExportRepository } from '../core/abstractions/survivalExportRepository';
import type { ITaxonomyRepository } from '../core/abstractions/taxonomyRepository';
import type { AppUser } from '../core/domain/auth';
import {
  ContentFileKind,
  ContentStatus,
  FileStorageType,
  isContentSoftDeleted,
  type ContentFile,
  type ContentItem,
  type ContentPerson,
  type ContentSource,
  type ContentTag,
  type ContentTopic,
} from '../core/domain/content';
import type { LogEntry, LogLevel } from '../core/domain/LogEntry';
import { ALL_PERMISSION_KEYS, type PermissionKey, type StaffPermission } from '../core/domain/permissions';
import type { ContentRedirect } from '../core/domain/redirects';
import { FEATURE_FLAG_KEYS } from '../core/domain/settings';
import type { ContentSubtitle } from '../core/domain/subtitles';
import type { SurvivalExportRecord } from '../core/domain/survivalExport';
import { queryPublicCatalog, type CatalogDataset } from '../core/services/contentCatalogService';
import {
  canActorOverrideDuplicate,
  ContentManagementService,
} from '../core/services/contentManagementService';
import {
  canonicalizeUrl,
  checkBatchDuplicates,
  computeFastFileFingerprint,
  detectDuplicateContent,
  type DuplicateCorpusEntry,
} from '../core/services/duplicateDetectionService';
import { FileUploadService } from '../core/services/fileUploadService';
import { PermissionPolicyService } from '../core/services/permissionPolicyService';
import { buildRedirectTargetHash, RedirectService } from '../core/services/redirectService';
import { SearchNormalizer } from '../core/services/searchNormalizer';
import { validateCspPolicy } from '../core/services/securityAuditService';
import { splitSmartImportBlocks } from '../core/services/smartImportService';
import {
  buildSurvivalExcelXml,
  computeSurvivalCounts,
} from '../core/services/survivalExportSerializer';
import {
  isAssetExemptFromSurvivalCleanup,
  SURVIVAL_CLEANUP_EXEMPT_STORES,
  SurvivalExportService,
} from '../core/services/survivalExportService';
import { getRemainingTrashDays, TRASH_RETENTION_DAYS, TrashService } from '../core/services/trashService';
import { envConfig } from '../infrastructure/config/envConfig';
import { EXCLUDED_SNAPSHOT_STORES } from '../infrastructure/data/IndexedDbBackupSnapshotProvider';
import {
  DATABASE_MIGRATIONS,
  STAGE45_OBJECT_STORES,
  STORE_NAMES,
} from '../infrastructure/data/migrations';
import { enResources } from '../web/resources/en';
import { faAdminResources } from '../web/resources/fa/admin';
import { faHealthTestsResources } from '../web/resources/fa/healthTests';
import { faPublicResources } from '../web/resources/fa/public';
import { STAGE_TEST_LOADERS } from './stageTestRegistry';
import type { UnitTestCase } from './testRunner';

function assert(condition: unknown, message: string): void {
  if (!condition) {
    throw new Error(message);
  }
}

class MemoryLogger implements ILogger {
  public readonly entries: LogEntry[] = [];

  public log(level: LogLevel, message: string, details?: Record<string, unknown>): LogEntry {
    const entry: LogEntry = {
      id: `${this.entries.length + 1}`,
      utcTimestamp: '2026-07-01T10:00:00.000Z',
      jalaliTimestamp: '1405/04/10 10:00',
      level,
      message,
      details,
    };
    this.entries.push(entry);
    return entry;
  }

  public debug(message: string, details?: Record<string, unknown>): LogEntry {
    return this.log('DEBUG', message, details);
  }
  public info(message: string, details?: Record<string, unknown>): LogEntry {
    return this.log('INFO', message, details);
  }
  public warn(message: string, details?: Record<string, unknown>): LogEntry {
    return this.log('WARN', message, details);
  }
  public error(message: string, details?: Record<string, unknown>): LogEntry {
    return this.log('ERROR', message, details);
  }
  public getLogs(): LogEntry[] {
    return [...this.entries];
  }
  public clearLogs(): void {
    this.entries.length = 0;
  }
  public formatLogsForExport(): string {
    return this.entries.map((e) => `${e.level}:${e.message}`).join('\n');
  }
}

class MutableClock implements IClock {
  private currentMs: number;
  constructor(iso = '2026-07-01T10:00:00.000Z') {
    this.currentMs = Date.parse(iso);
  }
  public advanceDays(days: number): void {
    this.currentMs += days * 24 * 60 * 60 * 1000;
  }
  public now(): Date {
    return new Date(this.currentMs);
  }
  public nowUtcIso(): string {
    return new Date(this.currentMs).toISOString();
  }
  public nowJalali(): string {
    return '1405/04/10';
  }
  public toJalali(): string {
    return '1405/04/10';
  }
}

class InMemoryContentRepository implements IContentRepository {
  public items: ContentItem[] = [];
  public sources: ContentSource[] = [];
  public files: ContentFile[] = [];
  public topics: ContentTopic[] = [];
  public tags: ContentTag[] = [];
  public persons: ContentPerson[] = [];
  public ageGroups: Array<{ contentId: number; ageGroupId: number }> = [];
  private nextId = 1;
  private nextSourceId = 1;
  private nextFileId = 1;

  public async getAllContentItems(): Promise<ContentItem[]> {
    return this.items.map((i) => ({ ...i }));
  }
  public async getContentItemById(id: number): Promise<ContentItem | null> {
    const found = this.items.find((i) => i.id === id);
    return found ? { ...found } : null;
  }
  public async getContentItemBySlug(slug: string): Promise<ContentItem | null> {
    const found = this.items.find((i) => i.slug === slug);
    return found ? { ...found } : null;
  }
  public async createContentItem(item: Omit<ContentItem, 'id'>): Promise<ContentItem> {
    const created: ContentItem = { ...item, id: this.nextId++ };
    this.items.push(created);
    return { ...created };
  }
  public async updateContentItem(item: ContentItem): Promise<void> {
    const idx = this.items.findIndex((i) => i.id === item.id);
    if (idx >= 0) {
      this.items[idx] = { ...item };
    } else {
      this.items.push({ ...item });
    }
  }
  public async deleteContentItem(id: number): Promise<void> {
    this.items = this.items.filter((i) => i.id !== id);
    this.sources = this.sources.filter((s) => s.contentId !== id);
    this.files = this.files.filter((f) => f.contentId !== id);
    this.topics = this.topics.filter((t) => t.contentId !== id);
    this.tags = this.tags.filter((t) => t.contentId !== id);
    this.persons = this.persons.filter((p) => p.contentId !== id);
    this.ageGroups = this.ageGroups.filter((a) => a.contentId !== id);
  }
  public async getSourcesByContentId(contentId: number): Promise<ContentSource[]> {
    return this.sources.filter((s) => s.contentId === contentId).map((s) => ({ ...s }));
  }
  public async getAllSources(): Promise<ContentSource[]> {
    return this.sources.map((s) => ({ ...s }));
  }
  public async replaceSources(
    contentId: number,
    sources: Omit<ContentSource, 'id'>[],
  ): Promise<ContentSource[]> {
    this.sources = this.sources.filter((s) => s.contentId !== contentId);
    const created = sources.map((s) => ({ ...s, contentId, id: this.nextSourceId++ }));
    this.sources.push(...created);
    return created.map((s) => ({ ...s }));
  }
  public async getFilesByContentId(contentId: number): Promise<ContentFile[]> {
    return this.files.filter((f) => f.contentId === contentId).map((f) => ({ ...f }));
  }
  public async getAllFiles(): Promise<ContentFile[]> {
    return this.files.map((f) => ({ ...f }));
  }
  public async replaceFiles(
    contentId: number,
    files: Omit<ContentFile, 'id'>[],
  ): Promise<ContentFile[]> {
    this.files = this.files.filter((f) => f.contentId !== contentId);
    const created = files.map((f) => ({ ...f, contentId, id: this.nextFileId++ }));
    this.files.push(...created);
    return created.map((f) => ({ ...f }));
  }
  public async getTopicIdsByContentId(contentId: number): Promise<number[]> {
    return this.topics.filter((t) => t.contentId === contentId).map((t) => t.topicId);
  }
  public async getAllContentTopics(): Promise<ContentTopic[]> {
    return [...this.topics];
  }
  public async replaceContentTopics(contentId: number, topicIds: number[]): Promise<void> {
    this.topics = this.topics.filter((t) => t.contentId !== contentId);
    for (const topicId of topicIds) {
      this.topics.push({ contentId, topicId });
    }
  }
  public async getTagIdsByContentId(contentId: number): Promise<number[]> {
    return this.tags.filter((t) => t.contentId === contentId).map((t) => t.tagId);
  }
  public async getAllContentTags(): Promise<ContentTag[]> {
    return [...this.tags];
  }
  public async replaceContentTags(contentId: number, tagIds: number[]): Promise<void> {
    this.tags = this.tags.filter((t) => t.contentId !== contentId);
    for (const tagId of tagIds) {
      this.tags.push({ contentId, tagId });
    }
  }
  public async getPersonIdsByContentId(contentId: number): Promise<number[]> {
    return this.persons.filter((p) => p.contentId === contentId).map((p) => p.personId);
  }
  public async getAllContentPersons(): Promise<ContentPerson[]> {
    return [...this.persons];
  }
  public async replaceContentPersons(contentId: number, personIds: number[]): Promise<void> {
    this.persons = this.persons.filter((p) => p.contentId !== contentId);
    for (const personId of personIds) {
      this.persons.push({ contentId, personId });
    }
  }
  public async getAgeGroupIdsByContentId(contentId: number): Promise<number[]> {
    return this.ageGroups.filter((a) => a.contentId === contentId).map((a) => a.ageGroupId);
  }
  public async getAllContentAgeGroups(): Promise<Array<{ contentId: number; ageGroupId: number }>> {
    return [...this.ageGroups];
  }
  public async replaceContentAgeGroups(contentId: number, ageGroupIds: number[]): Promise<void> {
    this.ageGroups = this.ageGroups.filter((a) => a.contentId !== contentId);
    for (const ageGroupId of ageGroupIds) {
      this.ageGroups.push({ contentId, ageGroupId });
    }
  }
  public async userExists(userId: number): Promise<boolean> {
    return userId > 0;
  }
}

class InMemoryRedirectRepository implements IContentRedirectRepository {
  public redirects: ContentRedirect[] = [];

  public async getAllRedirectsAsync(): Promise<ContentRedirect[]> {
    return this.redirects.map((r) => ({ ...r }));
  }
  public async getRedirectByIdAsync(id: string): Promise<ContentRedirect | null> {
    const found = this.redirects.find((r) => r.id === id);
    return found ? { ...found } : null;
  }
  public async getRedirectBySourceContentIdAsync(
    sourceContentId: string,
  ): Promise<ContentRedirect | null> {
    const found = this.redirects.find((r) => r.sourceContentId === sourceContentId);
    return found ? { ...found } : null;
  }
  public async getRedirectBySourceSlugAsync(sourceSlug: string): Promise<ContentRedirect | null> {
    const norm = sourceSlug.trim().toLowerCase();
    const found = this.redirects.find(
      (r) => (r.sourceSlug ?? '').trim().toLowerCase() === norm,
    );
    return found ? { ...found } : null;
  }
  public async getRedirectsByTargetContentIdAsync(
    targetContentId: string,
  ): Promise<ContentRedirect[]> {
    return this.redirects
      .filter((r) => r.targetContentId === targetContentId)
      .map((r) => ({ ...r }));
  }
  public async saveRedirectAsync(redirect: ContentRedirect): Promise<ContentRedirect> {
    const idx = this.redirects.findIndex((r) => r.id === redirect.id);
    if (idx >= 0) {
      this.redirects[idx] = { ...redirect };
    } else {
      this.redirects.push({ ...redirect });
    }
    return { ...redirect };
  }
  public async deleteRedirectAsync(id: string): Promise<void> {
    this.redirects = this.redirects.filter((r) => r.id !== id);
  }
  public async deleteRedirectsBySourceContentIdAsync(sourceContentId: string): Promise<number> {
    const before = this.redirects.length;
    this.redirects = this.redirects.filter((r) => r.sourceContentId !== sourceContentId);
    return before - this.redirects.length;
  }
}

class InMemorySubtitleRepository implements IContentSubtitleRepository {
  public items: ContentSubtitle[] = [];
  private nextId = 1;

  public async getAllSubtitlesAsync(): Promise<ContentSubtitle[]> {
    return this.items.map((s) => ({ ...s }));
  }
  public async getSubtitlesByContentIdAsync(contentId: number): Promise<ContentSubtitle[]> {
    return this.items.filter((s) => s.contentId === contentId).map((s) => ({ ...s }));
  }
  public async getSubtitleByIdAsync(id: number): Promise<ContentSubtitle | null> {
    const found = this.items.find((s) => s.id === id);
    return found ? { ...found } : null;
  }
  public async getSubtitleByContentAndLangAsync(
    contentId: number,
    languageCode: string,
  ): Promise<ContentSubtitle | null> {
    const norm = languageCode.trim().toLowerCase();
    const found = this.items.find(
      (s) => s.contentId === contentId && s.languageCode.trim().toLowerCase() === norm,
    );
    return found ? { ...found } : null;
  }
  public async createSubtitleAsync(input: Omit<ContentSubtitle, 'id'>): Promise<ContentSubtitle> {
    const created: ContentSubtitle = { ...input, id: this.nextId++ };
    this.items.push(created);
    return { ...created };
  }
  public async updateSubtitleAsync(subtitle: ContentSubtitle): Promise<ContentSubtitle> {
    const idx = this.items.findIndex((s) => s.id === subtitle.id);
    const updated: ContentSubtitle = { ...subtitle };
    if (idx >= 0) this.items[idx] = updated;
    else this.items.push(updated);
    return { ...updated };
  }
  public async deleteSubtitleAsync(id: number): Promise<void> {
    this.items = this.items.filter((s) => s.id !== id);
  }
  public async deleteSubtitlesByContentIdAsync(contentId: number): Promise<void> {
    this.items = this.items.filter((s) => s.contentId !== contentId);
  }
}

function makeUser(role: AppUser['role'], id: number): AppUser {
  const email = `${role.toLowerCase()}_${id}@rassam.local`;
  return {
    id,
    displayName: `${role} ${id}`,
    email,
    normalizedEmail: email.toLowerCase(),
    emailConfirmed: true,
    phoneNumber: null,
    normalizedPhoneNumber: null,
    phoneNumberConfirmed: false,
    passwordHash: 'hashed',
    passwordSalt: 'salt',
    ageGroupId: null,
    personalizationEnabled: true,
    mustChangePassword: false,
    role,
    isActive: true,
    failedLoginCount: 0,
    lockoutEnd: null,
    lastLoginAt: null,
    createdAt: '2026-07-01T10:00:00.000Z',
  };
}

function makeAdminRepoStub(
  staffPermissionsByUserId: Record<number, PermissionKey[]>,
): ConstructorParameters<typeof PermissionPolicyService>[0] {
  return {
    getStaffPermissionsByUserId: async (userId: number): Promise<StaffPermission[]> =>
      (staffPermissionsByUserId[userId] ?? []).map((permissionKey, idx) => ({
        id: idx + 1,
        userId,
        permissionKey,
        grantedById: 1,
        grantedAt: '2026-07-01T10:00:00.000Z',
      })),
    setPermissionsForUserAsync: async () => {},
    listStaffUsersAsync: async () => [],
    listAuditLogsAsync: async () => [],
    appendAuditLogAsync: async () => {},
  } as unknown as ConstructorParameters<typeof PermissionPolicyService>[0];
}

function makePermissionPolicyService(
  staffPermissionsByUserId: Record<number, PermissionKey[]>,
  logger: ILogger,
): PermissionPolicyService {
  return new PermissionPolicyService(makeAdminRepoStub(staffPermissionsByUserId), logger);
}

function makeMockFileStorage(deletedKeys: string[] = []): IFileStorage {
  return {
    saveAsync: async (req) => ({
      storageKey: `private/test/${req.originalFileName}`,
      originalFileName: req.originalFileName,
      extension: 'bin',
      mimeType: req.contentType,
      sizeBytes: req.bytes.byteLength,
      visibility: req.visibility,
      category: 'document',
      uploadedById: req.uploadedById ?? null,
      createdAt: '2026-07-01T10:00:00.000Z',
    }),
    openReadAsync: async () => null,
    openReadRangeAsync: async () => null,
    getMetadataAsync: async () => null,
    deleteAsync: async (key) => {
      deletedKeys.push(key);
    },
    existsAsync: async () => false,
    listAllMetadataAsync: async () => [],
  };
}

function makeMinimalTaxonomyRepo(): ITaxonomyRepository {
  return {
    getAllTopics: async () => [],
    getAllTags: async () => [],
    getAllPersons: async () => [],
    getAllImpactLevels: async () => [],
    getAllAgeGroups: async () => [],
    getTopicById: async () => null,
    getTagById: async () => null,
    getPersonById: async () => null,
    getImpactLevelById: async () => null,
    getAgeGroupById: async () => null,
  } as unknown as ITaxonomyRepository;
}

function makeSampleContent(overrides: Partial<ContentItem>): ContentItem {
  return {
    id: 101,
    title: 'داستان صبر و استقامت در زندگی نوجوانان',
    slug: 'dastan-sabr-va-esteghamat',
    summary:
      'این روایت آموزشی درباره نقش صبر، پشتکار و امید در عبور از چالش‌های روزمره نوجوانان و جوانان است.',
    body: 'در این برنامه با چند مثال واقعی از زندگی روزمره نوجوانان بررسی می‌کنیم چگونه صبر و برنامه‌ریزی دقیق باعث آرامش و موفقیت پایدار می‌شود.',
    format: 'Article',
    status: ContentStatus.Published,
    impactLevelId: null,
    readWatchMinutes: 5,
    thumbnailKey: null,
    isFeatured: false,
    languageCode: 'fa',
    searchText: 'داستان صبر استقامت زندگی نوجوانان',
    viewCount: 0,
    downloadCount: 0,
    likeCount: 0,
    createdById: 1,
    createdAt: '2026-06-20T10:00:00.000Z',
    updatedAt: '2026-06-20T10:00:00.000Z',
    publishedAt: '2026-06-20T10:00:00.000Z',
    ...overrides,
  };
}

export const stage45Tests: readonly UnitTestCase[] = [
  {
    id: 'stage45.duplicateEngineAndBatch',
    nameKey: 'tests.stage45.duplicateEngineAndBatch.name',
    descriptionKey: 'tests.stage45.duplicateEngineAndBatch.desc',
    run: async () => {
      // 1. Canonical URL normalization (YouTube, Aparat, UTM stripping)
      const yt1 = canonicalizeUrl('https://youtu.be/dQw4w9WgXcQ?si=abc123&t=42');
      const yt2 = canonicalizeUrl(
        'https://www.youtube.com/watch?v=dQw4w9WgXcQ&utm_source=instagram&utm_medium=story',
      );
      assert(yt1 !== null && yt1 === yt2, `YouTube URLs must canonicalize identically (${yt1} vs ${yt2})`);

      const ap1 = canonicalizeUrl('https://aparat.com/v/xYz987/?utm_campaign=test');
      const ap2 = canonicalizeUrl('https://www.aparat.com/v/xYz987');
      assert(ap1 !== null && ap1 === ap2, `Aparat URLs must canonicalize identically (${ap1} vs ${ap2})`);

      // 2. Fast file fingerprinting (small & >256 KiB sampled blobs)
      const smallBlobA = new Blob(['rassam-video-header-bytes-12345'], { type: 'video/mp4' });
      const smallBlobB = new Blob(['rassam-video-header-bytes-12345'], { type: 'video/mp4' });
      const smallBlobDiff = new Blob(['rassam-video-header-bytes-99999'], { type: 'video/mp4' });
      const fpSmallA = await computeFastFileFingerprint(smallBlobA);
      const fpSmallB = await computeFastFileFingerprint(smallBlobB);
      const fpSmallDiff = await computeFastFileFingerprint(smallBlobDiff);
      assert(fpSmallA === fpSmallB, 'Identical small files must yield identical fingerprint');
      assert(fpSmallA !== fpSmallDiff, 'Different small files must yield different fingerprint');

      const largeBytesA = new Uint8Array(300 * 1024);
      largeBytesA.fill(7);
      largeBytesA[0] = 42;
      largeBytesA[largeBytesA.length - 1] = 99;
      const largeBytesB = new Uint8Array(largeBytesA);
      const largeBytesDiff = new Uint8Array(largeBytesA);
      largeBytesDiff[largeBytesDiff.length - 1] = 100;
      const fpLargeA = await computeFastFileFingerprint(new Blob([largeBytesA]));
      const fpLargeB = await computeFastFileFingerprint(new Blob([largeBytesB]));
      const fpLargeDiff = await computeFastFileFingerprint(new Blob([largeBytesDiff]));
      assert(fpLargeA === fpLargeB, 'Identical >256 KiB sampled files must match');
      assert(fpLargeA !== fpLargeDiff, 'Changed tail byte in >256 KiB file must change fingerprint');

      // 3. Corpus duplicate detection checks
      const existingActive = makeSampleContent({
        id: 10,
        title: 'فیلم کوتاه: آموزش مدیریت زمان برای نوجوانان',
        slug: 'time-management-teens',
        summary:
          'در این برنامه روش‌های کاربردی برنامه‌ریزی روزانه، اولویت‌بندی درس‌ها و دوری از حواس‌پرتی در فضای مجازی برای نوجوانان آموزش داده می‌شود.',
        body: 'گام اول نوشتن فهرست کارهای مهم روزانه است. گام دوم تعیین زمان مشخص برای مطالعه و استراحت کوتاه میان درس‌هاست تا تمرکز حفظ شود.',
        mediaFingerprints: [fpSmallA],
      });
      const existingEpisode1 = makeSampleContent({
        id: 11,
        title: 'مجموعه مهارت‌های زندگی قسمت ۱',
        slug: 'life-skills-ep1',
        summary: 'قسمت اول درباره شناخت هیجان‌ها.',
        body: 'محتوای اختصاصی قسمت اول.',
      });
      const existingTrashed = makeSampleContent({
        id: 12,
        title: 'مستند تاریخ علم در ایران',
        slug: 'history-of-science-iran',
        deletedAt: '2026-07-01T08:00:00.000Z',
        purgeAt: '2026-07-31T08:00:00.000Z',
      });

      const corpus: DuplicateCorpusEntry[] = [
        {
          item: existingActive,
          sourceUrls: ['https://www.youtube.com/watch?v=dQw4w9WgXcQ'],
          mediaFingerprints: [fpSmallA],
        },
        { item: existingEpisode1 },
        { item: existingTrashed },
      ];

      // 3a. Canonical URL match
      const urlRes = detectDuplicateContent(
        {
          title: 'عنوان کاملاً متفاوت',
          sourceUrls: ['https://youtu.be/dQw4w9WgXcQ?utm_source=telegram'],
        },
        corpus,
      );
      assert(
        urlRes.isBlocked && urlRes.matches[0]?.primaryReason === 'canonical_url',
        'Canonical URL match must block with primaryReason canonical_url',
      );

      // 3b. File fingerprint match
      const fpRes = detectDuplicateContent(
        {
          title: 'یک عنوان دیگر',
          mediaFingerprints: [fpSmallB],
        },
        corpus,
      );
      assert(
        fpRes.isBlocked && fpRes.matches[0]?.primaryReason === 'file_fingerprint',
        'File fingerprint match must block with primaryReason file_fingerprint',
      );

      // 3c. Persian normalized title match (Arabic ي/ك + stripped prefix)
      const titleRes = detectDuplicateContent(
        {
          title: 'آموزش مديريت زمان براي نوجوانان',
        },
        corpus,
      );
      assert(
        titleRes.isBlocked && titleRes.matches[0]?.primaryReason === 'title_similarity',
        'Normalized Persian title similarity must block',
      );

      // 3d. Series episode guard: Episode 2 must NOT be blocked by Episode 1
      const ep2Res = detectDuplicateContent(
        {
          title: 'مجموعه مهارت‌های زندگی قسمت ۲',
          summary: 'قسمت دوم درباره مهارت گوش دادن فعال.',
          body: 'توضیحات متفاوت قسمت دوم.',
        },
        corpus,
      );
      assert(
        !ep2Res.isBlocked,
        'Different series episodes (قسمت ۱ vs قسمت ۲) must NOT be blocked as duplicates',
      );

      // 3e. Summary/body similarity match
      const bodyRes = detectDuplicateContent(
        {
          title: 'برنامه ویژه پیشرفت تحصیلی',
          summary:
            'در این برنامه روش‌های کاربردی برنامه‌ریزی روزانه، اولویت‌بندی درس‌ها و دوری از حواس‌پرتی در فضای مجازی برای نوجوانان آموزش داده می‌شود.',
          body: 'گام اول نوشتن فهرست کارهای مهم روزانه است. گام دوم تعیین زمان مشخص برای مطالعه و استراحت کوتاه میان درس‌هاست تا تمرکز حفظ شود.',
        },
        corpus,
      );
      assert(
        bodyRes.isBlocked && bodyRes.matches[0]?.reasons.includes('summary_body'),
        'High summary/body similarity must block with summary_body reason',
      );

      // 3f. Self-edit exclusion
      const selfEditRes = detectDuplicateContent(
        {
          title: existingActive.title,
          summary: existingActive.summary,
          excludeContentId: existingActive.id,
        },
        corpus,
      );
      assert(!selfEditRes.isBlocked, 'Editing the same contentId must be excluded from duplicates');

      // 3g. Match inside 30-day trash sets inTrash: true
      const trashMatchRes = detectDuplicateContent(
        { title: 'مستند تاریخ علم در ایران' },
        corpus,
      );
      assert(
        trashMatchRes.isBlocked && trashMatchRes.matches[0]?.inTrash === true,
        'Matching trashed item must be flagged with inTrash: true',
      );

      // 4. Smart Import multi-block split & intra-batch duplicate detection
      const rawBatch = [
        '[شروع قالب]',
        'عنوان: راهنمای مطالعه عمیق در ایام امتحانات',
        '[پایان قالب]',
        '[شروع قالب]',
        'عنوان: راهنمای مطالعه عمیق در ایام امتحانات',
        '[پایان قالب]',
      ].join('\n');
      const blocks = splitSmartImportBlocks(rawBatch);
      assert(blocks.length === 2, `Expected 2 Smart Import blocks, got ${blocks.length}`);

      const batchCheck = checkBatchDuplicates(
        [
          { title: 'راهنمای مطالعه عمیق در ایام امتحانات' },
          { title: 'راهنمای مطالعه عمیق در ایام امتحانات' },
        ],
        [],
      );
      assert(
        batchCheck.hasAnyBlocked &&
          batchCheck.blockedCount === 1 &&
          batchCheck.items[1].result.matches[0]?.batchBlockIndex === 0,
        'Intra-batch duplicate must flag second block with batchBlockIndex 0',
      );
    },
  },
  {
    id: 'stage45.serviceBlockingAndSuperAdminOverride',
    nameKey: 'tests.stage45.serviceBlockingAndSuperAdminOverride.name',
    descriptionKey: 'tests.stage45.serviceBlockingAndSuperAdminOverride.desc',
    run: async () => {
      const logger = new MemoryLogger();
      const clock = new MutableClock('2026-07-01T10:00:00.000Z');
      const contentRepo = new InMemoryContentRepository();
      const staffUser = makeUser('Staff', 2);
      const superAdmin = makeUser('SuperAdmin', 1);
      const adminRepoStub = makeAdminRepoStub({ 2: ['content.manage'] });
      const policyService = new PermissionPolicyService(adminRepoStub, logger);
      const fileUploadService = new FileUploadService(
        makeMockFileStorage(),
        adminRepoStub,
        policyService,
        logger,
      );

      const cms = new ContentManagementService(
        contentRepo,
        makeMinimalTaxonomyRepo(),
        policyService,
        fileUploadService,
        new SearchNormalizer(),
        clock,
        logger,
      );

      assert(!canActorOverrideDuplicate(staffUser), 'Staff must NOT be allowed to override duplicates');
      assert(canActorOverrideDuplicate(superAdmin), 'SuperAdmin must be allowed to override duplicates');

      const baseDraftDefaults = {
        isFeatured: false,
        files: [],
        topicIds: [],
        tagIds: [],
        personIds: [],
        ageGroupIds: [],
      };

      // 1. Save initial content
      const firstSave = await cms.saveDraft(staffUser, {
        ...baseDraftDefaults,
        title: 'آشنایی با اصول تفکر انتقادی',
        summary: 'آموزش گام‌به‌گام تحلیل خبر و تشخیص منابع معتبر برای نوجوانان.',
        body: 'در دنیای امروز توانایی ارزیابی منابع خبری یکی از کلیدی‌ترین مهارت‌هاست.',
        format: 'Article',
        sources: [{ title: 'منبع اصلی', url: 'https://www.aparat.com/v/crit101' }],
      });
      assert(firstSave.ok && firstSave.statusCode === 200, 'Baseline content save must succeed');

      // 2. Staff attempting duplicate save — blocked with 409 even if override flag is injected
      const staffDup = await cms.saveDraft(staffUser, {
        ...baseDraftDefaults,
        sources: [],
        title: 'آشنایی با اصول تفکر انتقادی',
        summary: 'توضیح کوتاه دیگر',
        format: 'Article',
        duplicateOverrideConfirmed: true,
        duplicateOverrideNote: 'تلاش همکار برای دور زدن',
      });
      assert(
        !staffDup.ok &&
          staffDup.statusCode === 409 &&
          staffDup.errorCode === 'DUPLICATE_CONTENT_BLOCKED',
        'Staff duplicate save must be blocked with 409 DUPLICATE_CONTENT_BLOCKED even with override flag',
      );

      // 3. SuperAdmin WITHOUT override checkbox — also blocked with 409
      const adminNoOverride = await cms.saveDraft(superAdmin, {
        ...baseDraftDefaults,
        sources: [],
        title: 'آشنایی با اصول تفکر انتقادی',
        summary: 'توضیح کوتاه دیگر',
        format: 'Article',
      });
      assert(
        !adminNoOverride.ok &&
          adminNoOverride.statusCode === 409 &&
          adminNoOverride.errorCode === 'DUPLICATE_CONTENT_BLOCKED',
        'SuperAdmin without override checkbox must also receive 409 DUPLICATE_CONTENT_BLOCKED',
      );

      // 4. SuperAdmin WITH override checkbox + note — succeeds with metadata & audit log
      const adminOverride = await cms.saveDraft(superAdmin, {
        ...baseDraftDefaults,
        sources: [],
        title: 'آشنایی با اصول تفکر انتقادی',
        summary: 'نسخه تکمیلی و تدوین‌شده',
        format: 'Article',
        duplicateOverrideConfirmed: true,
        duplicateOverrideNote: 'نسخه دوبله و ویرایش جدید',
      });
      assert(
        adminOverride.ok && adminOverride.statusCode === 200 && Boolean(adminOverride.data),
        'SuperAdmin with override confirmation must succeed with 200',
      );
      const savedOverride = adminOverride.data!.item.duplicateOverride;
      assert(
        Boolean(savedOverride) &&
          savedOverride!.approvedBy === superAdmin.displayName &&
          savedOverride!.note === 'نسخه دوبله و ویرایش جدید' &&
          savedOverride!.matchedIds.length >= 1,
        'Saved item must persist duplicateOverride metadata accurately',
      );
      const auditEntry = logger.entries.find(
        (e) => e.message === 'ADMIN_DUPLICATE_OVERRIDE_APPROVED',
      );
      assert(Boolean(auditEntry), 'SuperAdmin duplicate override must record audit log entry');
    },
  },
  {
    id: 'stage45.trashLifecycleIsolationAndExemption',
    nameKey: 'tests.stage45.trashLifecycleIsolationAndExemption.name',
    descriptionKey: 'tests.stage45.trashLifecycleIsolationAndExemption.desc',
    run: async () => {
      const logger = new MemoryLogger();
      const clock = new MutableClock('2026-07-01T10:00:00.000Z');
      const contentRepo = new InMemoryContentRepository();
      const redirectRepo = new InMemoryRedirectRepository();
      const subtitleRepo = new InMemorySubtitleRepository();
      const deletedStorageKeys: string[] = [];
      const mockFileStorage = makeMockFileStorage(deletedStorageKeys);

      const superAdmin = makeUser('SuperAdmin', 1);
      const adminRepoStub = makeAdminRepoStub({});
      const policyService = new PermissionPolicyService(adminRepoStub, logger);
      const redirectService = new RedirectService({
        redirectRepository: redirectRepo,
        contentRepository: contentRepo,
        policyService,
        clock,
        logger,
      });
      const trashService = new TrashService({
        contentRepository: contentRepo,
        redirectService,
        policyService,
        clock,
        logger,
        subtitleRepository: subtitleRepo,
        fileStorage: mockFileStorage,
      });
      const cms = new ContentManagementService(
        contentRepo,
        makeMinimalTaxonomyRepo(),
        policyService,
        new FileUploadService(mockFileStorage, adminRepoStub, policyService, logger),
        new SearchNormalizer(),
        clock,
        logger,
      );

      // Seed two published contents + exclusive file + exclusive subtitle
      const { id: _idA, ...itemADraft } = makeSampleContent({
        title: 'محتوای اصلی تکراری برای حذف نرم',
        slug: 'dup-trash-item-a',
        summary: 'خلاصه محتوای A',
        body: 'متن محتوای A',
        format: 'Video',
        thumbnailKey: 'private/covers/item-a-thumb.jpg',
        createdAt: '2026-06-25T10:00:00.000Z',
        updatedAt: '2026-06-25T10:00:00.000Z',
        publishedAt: '2026-06-25T10:00:00.000Z',
      });
      void _idA;
      const itemA = await contentRepo.createContentItem(itemADraft);
      const { id: _idB, ...itemBDraft } = makeSampleContent({
        title: 'نسخه مرجع و اصلی ویدیو',
        slug: 'canonical-item-b',
        summary: 'خلاصه محتوای B',
        body: 'متن محتوای B',
        format: 'Video',
        createdAt: '2026-06-20T10:00:00.000Z',
        updatedAt: '2026-06-20T10:00:00.000Z',
        publishedAt: '2026-06-20T10:00:00.000Z',
      });
      void _idB;
      const itemB = await contentRepo.createContentItem(itemBDraft);
      await contentRepo.replaceFiles(itemA.id, [
        {
          contentId: itemA.id,
          kind: ContentFileKind.Main,
          storageType: FileStorageType.Local,
          storageKey: 'private/media/item-a-video.mp4',
          externalUrl: null,
          originalFileName: 'video-a.mp4',
          mimeType: 'video/mp4',
          sizeBytes: 5120,
          isDownloadable: true,
          sortOrder: 1,
        },
      ]);
      const subA = await subtitleRepo.createSubtitleAsync({
        contentId: itemA.id,
        languageCode: 'fa',
        label: 'فارسی',
        direction: 'rtl',
        vttContent: 'WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nسلام',
        cueCount: 1,
        originalFormat: 'vtt',
        isDefault: true,
        updatedAt: '2026-06-25T10:00:00.000Z',
      });

      // 1. Soft delete itemA with redirect to itemB
      const delRes = await trashService.softDeleteContent(itemA.id, superAdmin, {
        reason: 'نسخه تکراری',
        redirectToContentId: itemB.id,
      });
      assert(delRes.ok && delRes.statusCode === 200 && Boolean(delRes.data), 'Soft delete must succeed');
      const trashedA = delRes.data!.item;
      assert(
        trashedA.status === ContentStatus.Published && isContentSoftDeleted(trashedA),
        'Soft delete must preserve 3-state ContentStatus while setting deletedAt/purgeAt',
      );
      assert(
        getRemainingTrashDays(trashedA, clock.now()) === TRASH_RETENTION_DAYS,
        'Freshly trashed item must have 30 remaining days',
      );
      assert(
        Boolean(delRes.data!.redirect) && delRes.data!.redirect!.targetContentId === String(itemB.id),
        'Soft delete with redirectToContentId must create redirect to itemB',
      );

      // 2. Public catalog & admin active list isolation
      const catalogDataset: CatalogDataset = {
        items: await contentRepo.getAllContentItems(),
        topics: [],
        contentTopics: [],
        tags: [],
        contentTags: [],
        persons: [],
        contentPersons: [],
        impactLevels: [],
        ageGroups: [],
        contentAgeGroups: [],
        subtitles: await subtitleRepo.getAllSubtitlesAsync(),
      };
      const publicCatalog = queryPublicCatalog(catalogDataset, {
        activeAgeGroup: null,
        page: 1,
        pageSize: 20,
      });
      assert(
        publicCatalog.items.every((c) => c.item.id !== itemA.id) &&
          publicCatalog.items.some((c) => c.item.id === itemB.id),
        'Soft-deleted content must be excluded from public catalog queries',
      );
      const adminList = await cms.listAdminContents(superAdmin, { page: 1, pageSize: 20 });
      assert(
        adminList.ok &&
          adminList.data!.items.every((c) => c.item.id !== itemA.id) &&
          adminList.data!.items.some((c) => c.item.id === itemB.id),
        'Soft-deleted content must be excluded from default active admin list',
      );

      // 3. Stage 40 14-day idle cleanup exemption for trashed assets
      const expiredExport: SurvivalExportRecord = {
        id: 1,
        format: 'excel_xls',
        trigger: 'Scheduled',
        storageTarget: 'local_db',
        hostStorageKey: null,
        fileName: 'old-export.xls',
        mimeType: 'application/vnd.ms-excel',
        sizeBytes: 2048,
        sha256: 'abc',
        createdAt: '2026-06-01T10:00:00.000Z',
        lastAccessedAt: '2026-06-01T10:00:00.000Z',
        accessCount: 0,
        expiresAt: '2026-06-15T10:00:00.000Z',
        isPinned: false,
        createdByUserId: 1,
        counts: {
          contents: 1,
          sources: 0,
          files: 0,
          subtitles: 0,
          redirects: 0,
          films: 0,
          books: 0,
          collections: 0,
          translations: 0,
          topics: 0,
          tags: 0,
          persons: 0,
          games: 0,
          comments: 0,
          requests: 0,
        },
      };
      const exportStore = [expiredExport];
      const mockDataStore: IDataStore = {
        getMetadata: () => ({ databaseName: 'Mock', databaseVersion: 32, metaStoreName: 'meta' }),
        connect: async () => {},
        getMeta: async () => null,
        setMeta: async () => {},
        deleteMeta: async () => {},
        getAll: async <T,>(storeName: string): Promise<T[]> => {
          if (storeName === 'contentItems') return (await contentRepo.getAllContentItems()) as unknown as T[];
          if (storeName === 'contentFiles') return (await contentRepo.getAllFiles()) as unknown as T[];
          if (storeName === 'contentSubtitles') return (await subtitleRepo.getAllSubtitlesAsync()) as unknown as T[];
          if (storeName === 'contentRedirects') return (await redirectRepo.getAllRedirectsAsync()) as unknown as T[];
          return [];
        },
        putRecord: async () => {},
        deleteByKey: async () => {},
        verifyConnection: async () => ({
          connected: true,
          readWriteVerified: true,
          latencyMs: 1,
          metadata: { databaseName: 'Mock', databaseVersion: 32, metaStoreName: 'meta' },
        }),
      };
      const mockSurvivalRepo: ISurvivalExportRepository = {
        listRecordsAsync: async () => [...exportStore],
        getRecordByIdAsync: async (id) => exportStore.find((r) => r.id === id) ?? null,
        getBytesByExportIdAsync: async () => null,
        createRecordWithBytesAsync: async (rec) => ({ ...rec, id: 2 }),
        updateRecordAsync: async (rec) => rec,
        deleteRecordAndBytesAsync: async (id) => {
          const idx = exportStore.findIndex((r) => r.id === id);
          if (idx >= 0) exportStore.splice(idx, 1);
        },
      };
      const survivalService = new SurvivalExportService({
        dataStore: mockDataStore,
        repository: mockSurvivalRepo,
        permissionPolicyService: policyService,
        clock,
        logger,
      });

      const protectedTrash = await survivalService.collectProtectedTrashAssetsAsync();
      assert(
        protectedTrash.trashedContentIds.includes(itemA.id) &&
          protectedTrash.protectedStorageKeys.includes('private/covers/item-a-thumb.jpg') &&
          protectedTrash.protectedStorageKeys.includes('private/media/item-a-video.mp4') &&
          protectedTrash.protectedSubtitleIds.includes(subA.id),
        'collectProtectedTrashAssetsAsync must protect trashed cover, media files, and subtitles',
      );
      assert(
        isAssetExemptFromSurvivalCleanup(
          'private/media/item-a-video.mp4',
          new Set(protectedTrash.protectedStorageKeys),
        ) && SURVIVAL_CLEANUP_EXEMPT_STORES.includes('contentRedirects'),
        'Trashed storage keys and contentRedirects store must be exempt from 14-day cleanup',
      );
      const cleanupReport = await survivalService.purgeExpiredUnusedExportsAsync();
      assert(
        cleanupReport.purgedCount === 1 &&
          (await subtitleRepo.getSubtitleByIdAsync(subA.id)) !== null &&
          deletedStorageKeys.length === 0,
        '14-day cleanup must purge only expired survival exports and NEVER touch trashed assets',
      );

      // 4. Restore itemA -> active again & outgoing redirect auto-removed
      const restoreRes = await trashService.restoreContent(itemA.id, superAdmin);
      assert(
        restoreRes.ok &&
          !isContentSoftDeleted(restoreRes.data!.item) &&
          restoreRes.data!.removedOutgoingRedirectsCount === 1,
        'Restore must clear soft-delete fields and remove outgoing redirect',
      );
      assert(
        (await redirectRepo.getAllRedirectsAsync()).length === 0,
        'Outgoing redirect must be deleted when source content is restored',
      );

      // 5. Re-delete and advance 31 days -> purgeExpiredTrash physically deletes item, subtitle & storage keys
      await trashService.softDeleteContent(itemA.id, superAdmin, { reason: 'حذف نهایی' });
      clock.advanceDays(31);
      const purgeReport = await trashService.purgeExpiredTrash();
      assert(
        purgeReport.purgedCount === 1 && purgeReport.purgedIds.includes(itemA.id),
        'purgeExpiredTrash must physically purge items past 30-day retention',
      );
      assert(
        (await contentRepo.getContentItemById(itemA.id)) === null &&
          (await subtitleRepo.getSubtitlesByContentIdAsync(itemA.id)).length === 0 &&
          deletedStorageKeys.includes('private/covers/item-a-thumb.jpg') &&
          deletedStorageKeys.includes('private/media/item-a-video.mp4'),
        'Expired purge must remove content row, exclusive subtitles, and unreferenced storage keys',
      );
    },
  },
  {
    id: 'stage45.safeRedirectsFlatteningAndExport',
    nameKey: 'tests.stage45.safeRedirectsFlatteningAndExport.name',
    descriptionKey: 'tests.stage45.safeRedirectsFlatteningAndExport.desc',
    run: async () => {
      const logger = new MemoryLogger();
      const clock = new MutableClock('2026-07-01T10:00:00.000Z');
      const contentRepo = new InMemoryContentRepository();
      const redirectRepo = new InMemoryRedirectRepository();
      const superAdmin = makeUser('SuperAdmin', 1);
      const policyService = makePermissionPolicyService({}, logger);
      const redirectService = new RedirectService({
        redirectRepository: redirectRepo,
        contentRepository: contentRepo,
        policyService,
        clock,
        logger,
      });

      const a = await contentRepo.createContentItem(
        makeSampleContent({ id: 0, title: 'محتوای A', slug: 'slug-a', format: 'Article' }),
      );
      const b = await contentRepo.createContentItem(
        makeSampleContent({ id: 0, title: 'محتوای B', slug: 'slug-b', format: 'Video' }),
      );
      const c = await contentRepo.createContentItem(
        makeSampleContent({ id: 0, title: 'فیلم مرجع C', slug: 'slug-c', format: 'Film' }),
      );
      const trashed = await contentRepo.createContentItem(
        makeSampleContent({
          id: 0,
          title: 'محتوای داخل سطل زباله',
          slug: 'slug-trashed',
          deletedAt: '2026-07-01T09:00:00.000Z',
          purgeAt: '2026-07-31T09:00:00.000Z',
        }),
      );

      // 1. Self-redirect rejected
      const selfRes = await redirectService.createRedirectAsync(superAdmin, {
        sourceContentId: a.id,
        sourceSlug: a.slug,
        targetContentId: a.id,
      });
      assert(
        !selfRes.ok && selfRes.errorCode === 'SELF_REDIRECT_FORBIDDEN',
        'Self-redirect must be rejected with SELF_REDIRECT_FORBIDDEN',
      );

      // 2. Trashed target rejected
      const trashedRes = await redirectService.createRedirectAsync(superAdmin, {
        sourceContentId: a.id,
        sourceSlug: a.slug,
        targetContentId: trashed.id,
      });
      assert(
        !trashedRes.ok && trashedRes.errorCode === 'TARGET_IN_TRASH',
        'Redirecting to a trashed target must be rejected with TARGET_IN_TRASH',
      );

      // 3. Chain flattening: A -> B, then B -> C automatically flattens A -> C
      const abRes = await redirectService.createRedirectAsync(superAdmin, {
        sourceContentId: a.id,
        sourceSlug: a.slug,
        targetContentId: b.id,
        reason: 'ادغام مرحله اول',
      });
      assert(abRes.ok, 'A -> B redirect must succeed');

      const bcRes = await redirectService.createRedirectAsync(superAdmin, {
        sourceContentId: b.id,
        sourceSlug: b.slug,
        targetContentId: c.id,
        reason: 'ادغام مرحله دوم',
      });
      assert(
        bcRes.ok && bcRes.data!.flattenedCount >= 1,
        'Creating B -> C must automatically flatten incoming A -> B into A -> C',
      );
      const flattenedA = await redirectRepo.getRedirectBySourceContentIdAsync(String(a.id));
      assert(
        flattenedA?.targetContentId === String(c.id),
        `Expected A to flatten directly to C (${c.id}), got ${flattenedA?.targetContentId}`,
      );

      // 4. Cycle prevention: attempting C -> A must fail with REDIRECT_CYCLE_DETECTED
      const cycleRes = await redirectService.createRedirectAsync(superAdmin, {
        sourceContentId: c.id,
        sourceSlug: c.slug,
        targetContentId: a.id,
      });
      assert(
        !cycleRes.ok && cycleRes.errorCode === 'REDIRECT_CYCLE_DETECTED',
        'Cycle C -> A must be rejected with REDIRECT_CYCLE_DETECTED',
      );

      // 5. Resolution + hit counter tracking
      const resolved = await redirectService.resolveRedirectAsync(a.slug);
      assert(
        resolved !== null &&
          resolved.targetContentId === String(c.id) &&
          resolved.targetSlug === c.slug,
        'resolveRedirectAsync must resolve slug-a to target C',
      );
      const afterHit = await redirectRepo.getRedirectBySourceContentIdAsync(String(a.id));
      assert(
        afterHit?.hitCount === 1 && Boolean(afterHit.lastHitAt),
        'resolveRedirectAsync must increment hitCount and set lastHitAt',
      );

      // 6. Hash builder preserves query params (?t=125) and appends redirected=1
      const targetHash = buildRedirectTargetHash(c, '#/content/slug-a?t=125&lang=fa');
      assert(
        targetHash === '#/films/slug-c?t=125&lang=fa&redirected=1',
        `Unexpected redirect target hash: ${targetHash}`,
      );

      // 7. JSON & CSV 301 exports
      const rowsRes = await redirectService.listRedirectsAsync(superAdmin);
      assert(rowsRes.ok && rowsRes.data!.length === 2, 'Should list 2 active redirect rules');
      const jsonText = redirectService.exportRedirectsAsJson(rowsRes.data!);
      const parsedJson = JSON.parse(jsonText) as { httpStatus: number; rules: Array<{ httpStatus: number }> };
      assert(
        parsedJson.httpStatus === 301 &&
          parsedJson.rules.length === 2 &&
          parsedJson.rules.every((r) => r.httpStatus === 301),
        'JSON export must emit valid HTTP 301 redirect map',
      );
      const csvText = redirectService.exportRedirectsAsCsv(rowsRes.data!);
      assert(
        csvText.startsWith('\uFEFF') && csvText.includes(',301,') && csvText.includes('slug-a'),
        'CSV export must start with UTF-8 BOM and include HTTP 301 rows',
      );
    },
  },
  {
    id: 'stage45.backupSurvivalExportV32AndGuardrails',
    nameKey: 'tests.stage45.backupSurvivalExportV32AndGuardrails.name',
    descriptionKey: 'tests.stage45.backupSurvivalExportV32AndGuardrails.desc',
    run: async () => {
      // 1. Backup .bak inclusion (contentRedirects & contentItems must NOT be excluded)
      assert(
        !EXCLUDED_SNAPSHOT_STORES.has(STORE_NAMES.CONTENT_REDIRECTS) &&
          !EXCLUDED_SNAPSHOT_STORES.has(STORE_NAMES.CONTENT_ITEMS),
        'contentRedirects and contentItems must be 100% included in .bak backups',
      );

      // 2. IndexedDB v32 migration spec
      const v32Migration = DATABASE_MIGRATIONS.find((m) => m.version === 32);
      assert(
        Boolean(v32Migration) &&
          STAGE45_OBJECT_STORES.includes(STORE_NAMES.CONTENT_REDIRECTS),
        'DATABASE_MIGRATIONS must include version 32 with contentRedirects store',
      );

      // 3. Survival Export excludes soft-deleted contents by default & renders Redirects sheet
      const activeItem = makeSampleContent({ id: 501, title: 'محتوای فعال', slug: 'active-501' });
      const trashedItem = makeSampleContent({
        id: 502,
        title: 'محتوای حذف‌شده',
        slug: 'trashed-502',
        deletedAt: '2026-07-01T08:00:00.000Z',
        purgeAt: '2026-07-31T08:00:00.000Z',
      });
      const sampleRedirect: ContentRedirect = {
        id: 'redir_502_1',
        sourceContentId: '502',
        sourceSlug: 'trashed-502',
        targetContentId: '501',
        reason: 'نسخه تکراری',
        createdBy: '1',
        createdAt: '2026-07-01T08:00:00.000Z',
        hitCount: 7,
        lastHitAt: '2026-07-01T09:00:00.000Z',
      };

      const mockDataStore: IDataStore = {
        getMetadata: () => ({ databaseName: 'Mock', databaseVersion: 32, metaStoreName: 'meta' }),
        connect: async () => {},
        getMeta: async () => null,
        setMeta: async () => {},
        deleteMeta: async () => {},
        getAll: async <T,>(storeName: string): Promise<T[]> => {
          if (storeName === 'contentItems') return [activeItem, trashedItem] as unknown as T[];
          if (storeName === 'contentRedirects') return [sampleRedirect] as unknown as T[];
          return [];
        },
        putRecord: async () => {},
        deleteByKey: async () => {},
        verifyConnection: async () => ({
          connected: true,
          readWriteVerified: true,
          latencyMs: 1,
          metadata: { databaseName: 'Mock', databaseVersion: 32, metaStoreName: 'meta' },
        }),
      };
      const mockSurvivalRepo: ISurvivalExportRepository = {
        listRecordsAsync: async () => [],
        getRecordByIdAsync: async () => null,
        getBytesByExportIdAsync: async () => null,
        createRecordWithBytesAsync: async (rec) => ({ ...rec, id: 1 }),
        updateRecordAsync: async (rec) => rec,
        deleteRecordAndBytesAsync: async () => {},
      };
      const logger = new MemoryLogger();
      const survivalService = new SurvivalExportService({
        dataStore: mockDataStore,
        repository: mockSurvivalRepo,
        permissionPolicyService: makePermissionPolicyService({}, logger),
        clock: new MutableClock('2026-07-01T10:00:00.000Z'),
        logger,
      });

      const defaultDataset = await survivalService.collectSafePortableDatasetAsync();
      assert(
        defaultDataset.contents.length === 1 &&
          defaultDataset.contents[0].id === activeItem.id &&
          (defaultDataset.redirects?.length ?? 0) === 1,
        'Default survival export must exclude trashed contents and include contentRedirects',
      );
      const withTrashDataset = await survivalService.collectSafePortableDatasetAsync({
        includeTrashed: true,
      });
      assert(
        withTrashDataset.contents.length === 2,
        'Survival export with includeTrashed: true must include trashed items',
      );

      const counts = computeSurvivalCounts(defaultDataset);
      assert(counts.redirects === 1, 'computeSurvivalCounts must report redirects count');
      const excelXml = buildSurvivalExcelXml(defaultDataset, {
        appName: 'رسام',
        exportedAtUtc: '2026-07-01T10:00:00.000Z',
        stageNumber: 45,
        databaseVersion: 32,
        trigger: 'Manual',
        counts,
      });
      assert(
        excelXml.includes('ss:Name="ریدایرکت‌ها"') && excelXml.includes('trashed-502'),
        'Survival Excel XML must include the RTL ریدایرکت‌ها worksheet with redirect rows',
      );

      // 4. Immutable Stage 45 Guardrails
      assert(envConfig.stageNumber >= 45, `stageNumber must be >= 45, got ${envConfig.stageNumber}`);
      assert(envConfig.totalStages >= 45, `totalStages must be >= 45, got ${envConfig.totalStages}`);
      assert(
        envConfig.databaseVersion >= 32,
        `databaseVersion must be >= 32, got ${envConfig.databaseVersion}`,
      );
      assert(FEATURE_FLAG_KEYS.length === 7, 'FEATURE_FLAG_KEYS must stay length 7');
      assert(ALL_PERMISSION_KEYS.length === 10, 'ALL_PERMISSION_KEYS must stay length 10');
      assert(
        ContentStatus.Draft === 1 && ContentStatus.Published === 2 && ContentStatus.Archived === 3,
        'ContentStatus must remain strictly 3-state (Draft=1, Published=2, Archived=3)',
      );

      const cspCheck = validateCspPolicy(
        "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob: data: https:; font-src 'self' data:; connect-src 'self' blob: data: https:; frame-src 'self' blob: https://www.aparat.com https://aparat.com; object-src 'self' blob:; base-uri 'self'",
      );
      assert(cspCheck.isValid, 'CSP policy must pass validateCspPolicy');

      // Intentionally omitted fallback key in en.ts
      assert(
        !Object.prototype.hasOwnProperty.call(enResources, 'health.card.logs.title'),
        'health.card.logs.title must remain intentionally omitted in en.ts',
      );

      // Zero overlap across fa/{public,admin,healthTests}.ts & full EN parity for Stage 45 keys
      const publicKeys = new Set(Object.keys(faPublicResources));
      const adminKeys = new Set(Object.keys(faAdminResources));
      const healthKeys = new Set(Object.keys(faHealthTestsResources));
      for (const k of adminKeys) {
        assert(!publicKeys.has(k), `Duplicate key between fa/public and fa/admin: ${k}`);
      }
      for (const k of healthKeys) {
        assert(!publicKeys.has(k), `Duplicate key between fa/public and fa/healthTests: ${k}`);
        assert(!adminKeys.has(k), `Duplicate key between fa/admin and fa/healthTests: ${k}`);
      }

      const stage45FaKeys = [
        'contentDetail.redirectedNotice',
        ...Object.keys(faAdminResources).filter(
          (k) =>
            k.startsWith('admin.duplicates45.') ||
            k.startsWith('admin.trash45.') ||
            k.startsWith('admin.redirects45.'),
        ),
        'health.card.tests.stage45Option',
        ...Object.keys(faHealthTestsResources).filter((k) => k.startsWith('tests.stage45.')),
      ];
      for (const k of stage45FaKeys) {
        assert(
          Object.prototype.hasOwnProperty.call(enResources, k),
          `Missing English translation in en.ts for Stage 45 key: ${k}`,
        );
      }

      // Stage 45 registered lazily in STAGE_TEST_LOADERS
      const stage45Entry = STAGE_TEST_LOADERS.find(
        (entry) => entry.stage === 46 && entry.labelKey === 'health.card.tests.stage45Option',
      );
      assert(Boolean(stage45Entry), 'Stage 45 must be registered lazily in STAGE_TEST_LOADERS');
    },
  },
];
