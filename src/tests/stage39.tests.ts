import type { IClock } from '../core/abstractions/IClock';
import type {
  DataStoreHealthProbe,
  DataStoreKey,
  DataStoreMetadata,
  IDataStore,
  MetaRecord,
} from '../core/abstractions/IDataStore';
import type { ILogger } from '../core/abstractions/ILogger';
import type { IAdminRepository } from '../core/abstractions/adminRepository';
import type { IContentRepository } from '../core/abstractions/contentRepository';
import type { IFileStorage } from '../core/abstractions/fileStorage';
import type { ITaxonomyRepository } from '../core/abstractions/taxonomyRepository';
import {
  DownloadKind,
  type DailyStatRecord,
  type DownloadEvent,
  type ViewEvent,
} from '../core/domain/analytics';
import type { AppUser } from '../core/domain/auth';
import {
  ContentStatus,
  type ContentAgeGroup,
  type ContentFile,
  type ContentItem,
  type ContentPerson,
  type ContentSource,
  type ContentTag,
  type ContentTopic,
} from '../core/domain/content';
import type { LogEntry, LogLevel } from '../core/domain/LogEntry';
import type { PermissionKey, StaffPermission } from '../core/domain/permissions';
import { FEATURE_FLAG_KEYS, type FeatureFlag, type SiteSetting } from '../core/domain/settings';
import type { StoredFileMetadata } from '../core/domain/storage';
import type {
  AgeGroup,
  ImpactLevel,
  Person,
  Tag,
  Topic,
} from '../core/domain/taxonomy';
import {
  ContentCatalogService,
  decodeCatalogCursor,
  encodeCatalogCursor,
} from '../core/services/contentCatalogService';
import { ContentManagementService } from '../core/services/contentManagementService';
import {
  ANALYTICS_PRUNED_BEFORE_META_KEY,
  DailyStatAggregationService,
} from '../core/services/dailyStatAggregationService';
import { FileUploadService } from '../core/services/fileUploadService';
import { LocalInvertedSearchIndex } from '../core/services/invertedSearchIndex';
import { PermissionPolicyService } from '../core/services/permissionPolicyService';
import { SearchNormalizer } from '../core/services/searchNormalizer';
import { SystemClock } from '../infrastructure/clock/SystemClock';
import { envConfig } from '../infrastructure/config/envConfig';
import { STAGE_TEST_LOADERS, loadStageTestsAsync } from './stageTestRegistry';
import { assert, assertEqual, type UnitTestCase } from './testRunner';

class Stage39FakeClock implements IClock {
  private iso: string;
  private readonly inner = new SystemClock();

  constructor(initialIso = '2026-12-11T12:00:00.000Z') {
    this.iso = initialIso;
  }

  public advanceMs(deltaMs: number): void {
    this.iso = new Date(Date.parse(this.iso) + deltaMs).toISOString();
  }

  public now(): Date {
    return new Date(this.iso);
  }

  public nowUtcIso(): string {
    return this.iso;
  }

  public nowJalali(): string {
    return this.inner.toJalali(this.now());
  }

  public toJalali(date: Date): string {
    return this.inner.toJalali(date);
  }
}

class Stage39MemoryLogger implements ILogger {
  public readonly entries: LogEntry[] = [];
  private seq = 1;

  public log(level: LogLevel, message: string, details?: Record<string, unknown>): LogEntry {
    const now = new Date().toISOString();
    const entry: LogEntry = {
      id: `log-${this.seq++}`,
      level,
      message,
      utcTimestamp: now,
      jalaliTimestamp: now,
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
    return JSON.stringify(this.entries);
  }
}

class Stage39MemoryDataStore implements IDataStore {
  public readonly meta = new Map<string, MetaRecord>();
  public readonly stores = new Map<string, Map<string, unknown>>();

  private getStoreMap(storeName: string): Map<string, unknown> {
    let map = this.stores.get(storeName);
    if (!map) {
      map = new Map<string, unknown>();
      this.stores.set(storeName, map);
    }
    return map;
  }

  private encodeKey(storeName: string, record: Record<string, unknown>): string {
    if (storeName === 'dailyStats') {
      return JSON.stringify([record.date, record.ageGroupId, record.rootTopicId]);
    }
    return JSON.stringify(record.id ?? record.key);
  }

  private encodeLookupKey(key: DataStoreKey): string {
    return JSON.stringify(key);
  }

  public getMetadata(): DataStoreMetadata {
    return {
      databaseName: 'Stage39MemoryDB',
      databaseVersion: envConfig.databaseVersion,
      metaStoreName: '_meta',
    };
  }

  public async connect(): Promise<void> {}

  public async getMeta(key: string): Promise<MetaRecord | null> {
    return this.meta.get(key) ?? null;
  }

  public async setMeta(record: MetaRecord): Promise<void> {
    this.meta.set(record.key, record);
  }

  public async deleteMeta(key: string): Promise<void> {
    this.meta.delete(key);
  }

  public async getAll<T>(storeName: string): Promise<T[]> {
    return Array.from(this.getStoreMap(storeName).values()) as T[];
  }

  public async putRecord<T>(storeName: string, record: T): Promise<void> {
    const rec = record as Record<string, unknown>;
    this.getStoreMap(storeName).set(this.encodeKey(storeName, rec), record);
  }

  public async putRecords<T>(storeName: string, records: readonly T[]): Promise<void> {
    for (const r of records) {
      await this.putRecord(storeName, r);
    }
  }

  public async deleteByKey(storeName: string, key: DataStoreKey): Promise<void> {
    this.getStoreMap(storeName).delete(this.encodeLookupKey(key));
  }

  public async verifyConnection(): Promise<DataStoreHealthProbe> {
    return {
      connected: true,
      readWriteVerified: true,
      latencyMs: 1,
      metadata: this.getMetadata(),
    };
  }
}

class Stage39MemoryAdminRepo implements IAdminRepository {
  public readonly settings = new Map<string, SiteSetting>();
  public readonly permissionsByUser = new Map<number, StaffPermission[]>();
  private permSeq = 1;

  public grantPermission(userId: number, permissionKey: PermissionKey): void {
    const list = this.permissionsByUser.get(userId) ?? [];
    list.push({
      id: this.permSeq++,
      userId,
      permissionKey,
      grantedAt: '2026-01-01T00:00:00.000Z',
      grantedById: 1,
    });
    this.permissionsByUser.set(userId, list);
  }

  public async getUserById(_id: number): Promise<AppUser | null> {
    return null;
  }
  public async getUserByNormalizedEmail(_normalizedEmail: string): Promise<AppUser | null> {
    return null;
  }
  public async getUserByNormalizedPhoneNumber(
    _normalizedPhoneNumber: string,
  ): Promise<AppUser | null> {
    return null;
  }
  public async getAllUsers(): Promise<AppUser[]> {
    return [];
  }
  public async createUser(user: Omit<AppUser, 'id'>): Promise<AppUser> {
    return { ...user, id: 1 };
  }
  public async updateUser(_user: AppUser): Promise<void> {}
  public async deleteSessionsByUserId(_userId: number): Promise<void> {}

  public async getStaffPermissionsByUserId(userId: number): Promise<StaffPermission[]> {
    return this.permissionsByUser.get(userId) ?? [];
  }
  public async replaceStaffPermissions(
    userId: number,
    permissions: Omit<StaffPermission, 'id'>[],
  ): Promise<StaffPermission[]> {
    const rows: StaffPermission[] = permissions.map((perm) => ({
      ...perm,
      id: this.permSeq++,
    }));
    this.permissionsByUser.set(userId, rows);
    return rows;
  }

  public async getAllFeatureFlags(): Promise<FeatureFlag[]> {
    return [];
  }
  public async upsertFeatureFlag(_flag: FeatureFlag): Promise<void> {}

  public async getAllSiteSettings(): Promise<SiteSetting[]> {
    return Array.from(this.settings.values());
  }
  public async getSiteSettingByKey(key: string): Promise<SiteSetting | null> {
    return this.settings.get(key) ?? null;
  }
  public async upsertSiteSettings(settings: SiteSetting[]): Promise<void> {
    for (const s of settings) {
      this.settings.set(s.key, s);
    }
  }
  public async getActiveAgeGroups(): Promise<AgeGroup[]> {
    return [];
  }
}

class Stage39MemoryTaxonomyRepo implements ITaxonomyRepository {
  public topics: Topic[] = [
    {
      id: 1,
      name: 'اندیشه و تاریخ',
      slug: 'history-thought',
      parentId: null,
      icon: null,
      sortOrder: 1,
      isActive: true,
    },
  ];
  public tags: Tag[] = [];
  public persons: Person[] = [];
  public impactLevels: ImpactLevel[] = [];
  public ageGroups: AgeGroup[] = [];

  public async getAllTopics(): Promise<Topic[]> {
    return [...this.topics];
  }
  public async getTopicById(id: number): Promise<Topic | null> {
    return this.topics.find((t) => t.id === id) ?? null;
  }
  public async createTopic(input: Omit<Topic, 'id'>): Promise<Topic> {
    const row = { ...input, id: this.topics.length + 1 };
    this.topics.push(row);
    return row;
  }
  public async updateTopic(topic: Topic): Promise<void> {
    this.topics = this.topics.map((t) => (t.id === topic.id ? topic : t));
  }
  public async deleteTopic(id: number): Promise<void> {
    this.topics = this.topics.filter((t) => t.id !== id);
  }
  public async getAllTags(): Promise<Tag[]> {
    return [...this.tags];
  }
  public async getTagById(id: number): Promise<Tag | null> {
    return this.tags.find((t) => t.id === id) ?? null;
  }
  public async createTag(input: Omit<Tag, 'id'>): Promise<Tag> {
    const row = { ...input, id: this.tags.length + 1 };
    this.tags.push(row);
    return row;
  }
  public async updateTag(tag: Tag): Promise<void> {
    this.tags = this.tags.map((t) => (t.id === tag.id ? tag : t));
  }
  public async deleteTag(id: number): Promise<void> {
    this.tags = this.tags.filter((t) => t.id !== id);
  }
  public async getAllPersons(): Promise<Person[]> {
    return [...this.persons];
  }
  public async getPersonById(id: number): Promise<Person | null> {
    return this.persons.find((p) => p.id === id) ?? null;
  }
  public async createPerson(input: Omit<Person, 'id'>): Promise<Person> {
    const row = { ...input, id: this.persons.length + 1 };
    this.persons.push(row);
    return row;
  }
  public async updatePerson(person: Person): Promise<void> {
    this.persons = this.persons.map((p) => (p.id === person.id ? person : p));
  }
  public async deletePerson(id: number): Promise<void> {
    this.persons = this.persons.filter((p) => p.id !== id);
  }
  public async getAllImpactLevels(): Promise<ImpactLevel[]> {
    return [...this.impactLevels];
  }
  public async getImpactLevelById(id: number): Promise<ImpactLevel | null> {
    return this.impactLevels.find((l) => l.id === id) ?? null;
  }
  public async createImpactLevel(input: Omit<ImpactLevel, 'id'>): Promise<ImpactLevel> {
    const row = { ...input, id: this.impactLevels.length + 1 };
    this.impactLevels.push(row);
    return row;
  }
  public async updateImpactLevel(level: ImpactLevel): Promise<void> {
    this.impactLevels = this.impactLevels.map((l) => (l.id === level.id ? level : l));
  }
  public async deleteImpactLevel(id: number): Promise<void> {
    this.impactLevels = this.impactLevels.filter((l) => l.id !== id);
  }
  public async getAllAgeGroups(): Promise<AgeGroup[]> {
    return [...this.ageGroups];
  }
  public async getAgeGroupById(id: number): Promise<AgeGroup | null> {
    return this.ageGroups.find((g) => g.id === id) ?? null;
  }
  public async updateAgeGroup(ageGroup: AgeGroup): Promise<void> {
    this.ageGroups = this.ageGroups.map((g) => (g.id === ageGroup.id ? ageGroup : g));
  }
  public async getContentTopicLinks(): Promise<ContentTopic[]> {
    return [];
  }
  public async countContentTagsByTagId(_tagId: number): Promise<number> {
    return 0;
  }
  public async countContentPersonsByPersonId(_personId: number): Promise<number> {
    return 0;
  }
  public async countContentItemsByImpactLevelId(_impactLevelId: number): Promise<number> {
    return 0;
  }
  public async createContentItem(item: Omit<ContentItem, 'id'>): Promise<ContentItem> {
    return { ...item, id: 1 };
  }
  public async linkContentTopic(_contentId: number, _topicId: number): Promise<void> {}
}

class Stage39MemoryContentRepo implements IContentRepository {
  public items: ContentItem[] = [];
  public sources: ContentSource[] = [];
  public files: ContentFile[] = [];
  public contentTopics: ContentTopic[] = [];
  public contentTags: ContentTag[] = [];
  public contentPersons: ContentPerson[] = [];
  public contentAgeGroups: ContentAgeGroup[] = [];
  public getAllContentItemsCalls = 0;

  private nextItemId = 1;
  private nextSourceId = 1;
  private nextFileId = 1;

  public seedItems(items: ContentItem[], topics: ContentTopic[]): void {
    this.items = [...items];
    this.contentTopics = [...topics];
    this.nextItemId = items.reduce((max, item) => Math.max(max, item.id), 0) + 1;
  }

  public async getAllContentItems(): Promise<ContentItem[]> {
    this.getAllContentItemsCalls += 1;
    return [...this.items];
  }
  public async getContentItemById(id: number): Promise<ContentItem | null> {
    return this.items.find((i) => i.id === id) ?? null;
  }
  public async getContentItemBySlug(slug: string): Promise<ContentItem | null> {
    return this.items.find((i) => i.slug === slug) ?? null;
  }
  public async createContentItem(item: Omit<ContentItem, 'id'>): Promise<ContentItem> {
    const created: ContentItem = { ...item, id: this.nextItemId++ };
    this.items.push(created);
    return created;
  }
  public async updateContentItem(item: ContentItem): Promise<void> {
    this.items = this.items.map((existing) => (existing.id === item.id ? item : existing));
  }
  public async getSourcesByContentId(contentId: number): Promise<ContentSource[]> {
    return this.sources.filter((s) => s.contentId === contentId);
  }
  public async getAllSources(): Promise<ContentSource[]> {
    return [...this.sources];
  }
  public async replaceSources(
    contentId: number,
    sources: Omit<ContentSource, 'id'>[],
  ): Promise<ContentSource[]> {
    this.sources = this.sources.filter((s) => s.contentId !== contentId);
    const created = sources.map((s) => ({ ...s, id: this.nextSourceId++ }));
    this.sources.push(...created);
    return created;
  }
  public async getFilesByContentId(contentId: number): Promise<ContentFile[]> {
    return this.files.filter((f) => f.contentId === contentId);
  }
  public async getAllFiles(): Promise<ContentFile[]> {
    return [...this.files];
  }
  public async replaceFiles(
    contentId: number,
    files: Omit<ContentFile, 'id'>[],
  ): Promise<ContentFile[]> {
    this.files = this.files.filter((f) => f.contentId !== contentId);
    const created = files.map((f) => ({ ...f, id: this.nextFileId++ }));
    this.files.push(...created);
    return created;
  }
  public async getAllContentTopics(): Promise<ContentTopic[]> {
    return [...this.contentTopics];
  }
  public async getAllContentTags(): Promise<ContentTag[]> {
    return [...this.contentTags];
  }
  public async getAllContentPersons(): Promise<ContentPerson[]> {
    return [...this.contentPersons];
  }
  public async getAllContentAgeGroups(): Promise<Array<{ contentId: number; ageGroupId: number }>> {
    return [...this.contentAgeGroups];
  }
  public async getTopicIdsByContentId(contentId: number): Promise<number[]> {
    return this.contentTopics.filter((l) => l.contentId === contentId).map((l) => l.topicId);
  }
  public async replaceContentTopics(contentId: number, topicIds: number[]): Promise<void> {
    this.contentTopics = this.contentTopics.filter((l) => l.contentId !== contentId);
    for (const topicId of topicIds) {
      this.contentTopics.push({ contentId, topicId });
    }
  }
  public async getTagIdsByContentId(contentId: number): Promise<number[]> {
    return this.contentTags.filter((l) => l.contentId === contentId).map((l) => l.tagId);
  }
  public async replaceContentTags(contentId: number, tagIds: number[]): Promise<void> {
    this.contentTags = this.contentTags.filter((l) => l.contentId !== contentId);
    for (const tagId of tagIds) {
      this.contentTags.push({ contentId, tagId });
    }
  }
  public async getPersonIdsByContentId(contentId: number): Promise<number[]> {
    return this.contentPersons.filter((l) => l.contentId === contentId).map((l) => l.personId);
  }
  public async replaceContentPersons(contentId: number, personIds: number[]): Promise<void> {
    this.contentPersons = this.contentPersons.filter((l) => l.contentId !== contentId);
    for (const personId of personIds) {
      this.contentPersons.push({ contentId, personId });
    }
  }
  public async getAgeGroupIdsByContentId(contentId: number): Promise<number[]> {
    return this.contentAgeGroups.filter((l) => l.contentId === contentId).map((l) => l.ageGroupId);
  }
  public async replaceContentAgeGroups(contentId: number, ageGroupIds: number[]): Promise<void> {
    this.contentAgeGroups = this.contentAgeGroups.filter((l) => l.contentId !== contentId);
    for (const ageGroupId of ageGroupIds) {
      this.contentAgeGroups.push({ contentId, ageGroupId });
    }
  }
  public async userExists(_userId: number): Promise<boolean> {
    return true;
  }
}

class Stage39NoopFileStorage implements IFileStorage {
  public async saveAsync(): Promise<StoredFileMetadata> {
    throw new Error('Not used in Stage 39 tests');
  }
  public async openReadAsync(): Promise<null> {
    return null;
  }
  public async openReadRangeAsync(): Promise<null> {
    return null;
  }
  public async getMetadataAsync(): Promise<null> {
    return null;
  }
  public async deleteAsync(): Promise<void> {}
  public async existsAsync(): Promise<boolean> {
    return false;
  }
  public async listAllMetadataAsync(): Promise<StoredFileMetadata[]> {
    return [];
  }
}

function makeUser(id: number, role: AppUser['role'], displayName: string): AppUser {
  const email = `${role.toLowerCase()}${id}@example.com`;
  return {
    id,
    email,
    normalizedEmail: email.toLowerCase(),
    emailConfirmed: true,
    phoneNumber: null,
    normalizedPhoneNumber: null,
    phoneNumberConfirmed: false,
    passwordHash: 'hash',
    passwordSalt: 'salt',
    displayName,
    ageGroupId: null,
    personalizationEnabled: true,
    mustChangePassword: false,
    isActive: true,
    isDeleted: false,
    role,
    failedLoginCount: 0,
    lockoutEnd: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    lastLoginAt: null,
  };
}

export const stage39Tests: UnitTestCase[] = [
  {
    id: 'stage39-inverted-index-and-cursor-pagination',
    nameKey: 'tests.stage39.invertedIndexAndCursorPagination.name',
    descriptionKey: 'tests.stage39.invertedIndexAndCursorPagination.desc',
    run: async () => {
      const normalizer = new SearchNormalizer();
      const contentRepo = new Stage39MemoryContentRepo();
      const taxonomyRepo = new Stage39MemoryTaxonomyRepo();
      const adminRepo = new Stage39MemoryAdminRepo();
      const clock = new Stage39FakeClock('2026-12-11T12:00:00.000Z');

      // Generate 5,000 synthetic Persian & English published content items
      const totalSynthetic = 5000;
      const baseEpochMs = Date.parse('2026-01-01T00:00:00.000Z');
      const syntheticItems: ContentItem[] = [];
      const syntheticTopics: ContentTopic[] = [];

      const expectedHistoryTargetIds = new Set<number>();
      const expectedAstronomyTargetIds = new Set<number>();

      for (let i = 1; i <= totalSynthetic; i += 1) {
        const isHistoryTarget = i <= 55;
        const isAstronomyTarget = i > 55 && i <= 70;
        const title = isHistoryTarget
          ? `تاریخ انقلاب اسلامی جلد ${i}`
          : isAstronomyTarget
            ? `پژوهش کیهان‌شناسی سال ۱۴۰۵ astronomy quantum ${i}`
            : `محتوای آموزشی شماره ${i} درباره فلسفه و اخلاق`;
        const summary = isHistoryTarget
          ? `بررسی مستند تاریخ معاصر و تحولات انقلاب در بخش ${i}`
          : isAstronomyTarget
            ? `مقاله علمی کیهان و فیزیک کوانتوم ۱۴۰۵`
            : `خلاصه درس شماره ${i}`;

        if (isHistoryTarget) {
          expectedHistoryTargetIds.add(i);
        }
        if (isAstronomyTarget) {
          expectedAstronomyTargetIds.add(i);
        }

        const iso = new Date(baseEpochMs + i * 60_000).toISOString();
        syntheticItems.push({
          id: i,
          title,
          slug: `synthetic-item-${i}`,
          summary,
          body: `<p>${summary}</p>`,
          format: 'Article',
          languageCode: 'fa',
          status: ContentStatus.Published,
          publishedAt: iso,
          createdAt: iso,
          updatedAt: iso,
          createdById: 1,
          impactLevelId: null,
          readWatchMinutes: 5,
          thumbnailKey: null,
          isFeatured: false,
          viewCount: i % 200,
          downloadCount: 0,
          likeCount: i % 50,
          searchText: normalizer.normalize(`${title} ${summary}`),
        });
        syntheticTopics.push({ contentId: i, topicId: 1 });
      }

      contentRepo.seedItems(syntheticItems, syntheticTopics);

      const index = new LocalInvertedSearchIndex(normalizer, clock);
      const catalogService = new ContentCatalogService(
        contentRepo,
        taxonomyRepo,
        adminRepo,
        normalizer,
        { cacheTtlMs: 60_000, searchEngine: index, clock },
      );

      // Warm cache & build inverted index once
      await catalogService.loadCatalogDataset();
      const stats = catalogService.getPerformanceStats();
      assertEqual(
        stats.engineKind,
        'local_inverted_index',
        'نوع موتور جستجو باید local_inverted_index باشد.',
      );
      assertEqual(
        stats.indexStats.documentCount,
        totalSynthetic,
        'تعداد اسناد ایندکس‌شده باید دقیقاً ۵٬۰۰۰ باشد.',
      );
      assert(
        stats.indexStats.tokenCount > 100,
        'تعداد واژگان یکتای ایندکس باید بزرگ‌تر از ۱۰۰ باشد.',
      );

      // Multi-token + prefix Persian search on 5,000 items
      const searchStartMs = Date.now();
      const prefixSearch = await catalogService.queryCatalogAsync({
        query: 'تار انق',
        pageSize: 100,
        activeAgeGroup: null,
        language: 'fa',
      });
      const searchElapsedMs = Date.now() - searchStartMs;

      assertEqual(
        prefixSearch.result.totalCount,
        expectedHistoryTargetIds.size,
        'جستجوی پیشوندی و چندکلمه‌ای «تار انق» باید دقیقاً ۵۵ محتوای هدف را پیدا کند.',
      );
      assert(
        searchElapsedMs < 500,
        `جستجو روی ۵٬۰۰۰ محتوا باید زیر ۵۰۰ میلی‌ثانیه باشد (زمان فعلی: ${searchElapsedMs}ms).`,
      );

      // Arabic Kaf/Yeh + Latin vs Persian digits parity
      const arabicAndLatinDigitSearch = await catalogService.queryCatalogAsync({
        query: 'كيهان 1405',
        pageSize: 50,
        activeAgeGroup: null,
        language: 'fa',
      });
      const persianDigitSearch = await catalogService.queryCatalogAsync({
        query: 'کیهان ۱۴۰۵',
        pageSize: 50,
        activeAgeGroup: null,
        language: 'fa',
      });
      assertEqual(
        arabicAndLatinDigitSearch.result.totalCount,
        expectedAstronomyTargetIds.size,
        'جستجو با ک/ی عربی و رقم لاتین باید دقیقاً ۱۵ محتوای کیهان‌شناسی را بیابد.',
      );
      assertEqual(
        persianDigitSearch.result.totalCount,
        expectedAstronomyTargetIds.size,
        'جستجو با ک/ی فارسی و رقم فارسی باید نتیجه یکسانی برگرداند.',
      );

      // English prefix multi-token search
      const englishPrefixSearch = await catalogService.queryCatalogAsync({
        query: 'astro quan',
        pageSize: 50,
        activeAgeGroup: null,
        language: 'fa',
      });
      assertEqual(
        englishPrefixSearch.result.totalCount,
        expectedAstronomyTargetIds.size,
        'جستجوی پیشوندی انگلیسی روی ۵٬۰۰۰ محتوا باید دقیقاً ۱۵ مورد برگرداند.',
      );

      // Cursor encode/decode round-trip + malformed rejection
      const encoded = encodeCatalogCursor({
        sort: 'latest',
        lastPriorityGroup: 2,
        lastSortValue: 1735689600000,
        lastId: 42,
      });
      const decoded = decodeCatalogCursor(encoded);
      assert(decoded !== null, 'decodeCatalogCursor باید cursor معتبر را رمزگشایی کند.');
      assertEqual(decoded!.lastId, 42, 'lastId رمزگشایی‌شده باید برابر ۴۲ باشد.');
      assertEqual(
        decodeCatalogCursor('!!!not-valid-base64!!!'),
        null,
        'cursor خراب باید null برگرداند.',
      );

      // Full cursor pagination traversal over all 55 history targets (pageSize = 12)
      const traversedIds: number[] = [];
      let cursor: string | null = null;
      let pageGuard = 0;

      while (pageGuard < 20) {
        pageGuard += 1;
        const pageRes = await catalogService.queryCatalogAsync({
          query: 'تاریخ انقلاب',
          sort: 'latest',
          pageSize: 12,
          cursor,
          activeAgeGroup: null,
          language: 'fa',
        });

        for (const card of pageRes.result.items) {
          traversedIds.push(card.item.id);
        }

        if (!pageRes.result.hasMore) {
          assertEqual(
            pageRes.result.nextCursor,
            null,
            'در آخرین صفحه Cursor باید nextCursor برابر null باشد.',
          );
          break;
        }
        assert(
          typeof pageRes.result.nextCursor === 'string' && pageRes.result.nextCursor.length > 0,
          'وقتی hasMore=true است باید nextCursor معتبر تولید شود.',
        );
        cursor = pageRes.result.nextCursor;
      }

      const uniqueTraversed = new Set(traversedIds);
      assertEqual(
        traversedIds.length,
        expectedHistoryTargetIds.size,
        'پیمایش Cursor باید دقیقاً ۵۵ مورد را بدون جاافتادگی یا تکرار پیمایش کند.',
      );
      assertEqual(
        uniqueTraversed.size,
        expectedHistoryTargetIds.size,
        'هیچ شناسه تکراری نباید در پیمایش Cursor وجود داشته باشد.',
      );
      for (const expectedId of expectedHistoryTargetIds) {
        assert(
          uniqueTraversed.has(expectedId),
          `محتوای شماره ${expectedId} در پیمایش Cursor جا افتاده است.`,
        );
      }

      // Incremental upsert & remove on LocalInvertedSearchIndex
      index.upsertDocument({
        contentId: 99999,
        searchText: 'واژه اختصاصی مرحله ۳۹',
      });
      const afterUpsert = index.searchIds('واژه اختصاصی');
      assert(
        Boolean(afterUpsert && afterUpsert.has(99999)),
        'upsertDocument باید سند جدید را بلافاصله قابل جستجو کند.',
      );
      index.removeDocument(99999);
      const afterRemove = index.searchIds('واژه اختصاصی');
      assert(
        Boolean(afterRemove && !afterRemove.has(99999)),
        'removeDocument باید سند حذف‌شده را از ایندکس پاک کند.',
      );
    },
  },
  {
    id: 'stage39-smart-cache-and-write-invalidation',
    nameKey: 'tests.stage39.smartCacheAndWriteInvalidation.name',
    descriptionKey: 'tests.stage39.smartCacheAndWriteInvalidation.desc',
    run: async () => {
      const clock = new Stage39FakeClock('2026-12-11T12:00:00.000Z');
      const logger = new Stage39MemoryLogger();
      const normalizer = new SearchNormalizer();
      const contentRepo = new Stage39MemoryContentRepo();
      const taxonomyRepo = new Stage39MemoryTaxonomyRepo();
      const adminRepo = new Stage39MemoryAdminRepo();
      const policyService = new PermissionPolicyService(adminRepo, logger);
      const fileUploadService = new FileUploadService(
        new Stage39NoopFileStorage(),
        adminRepo,
        policyService,
        logger,
      );
      const contentManagementService = new ContentManagementService(
        contentRepo,
        taxonomyRepo,
        policyService,
        fileUploadService,
        normalizer,
        clock,
        logger,
      );
      const catalogService = new ContentCatalogService(
        contentRepo,
        taxonomyRepo,
        adminRepo,
        normalizer,
        { cacheTtlMs: 60_000, clock },
      );

      const superAdmin = makeUser(1, 'SuperAdmin', 'مدیر ارشد');

      // Publish initial content item
      const firstDraft = await contentManagementService.saveDraft(superAdmin, {
        title: 'مقاله اولیه کش کاتالوگ',
        summary: 'خلاصه مقاله اولیه برای تست کش',
        body: '<p>متن کامل مقاله اولیه</p>',
        format: 'Article',
        languageCode: 'fa',
        isFeatured: false,
        thumbnailKey: 'thumb-1.png',
        sources: [{ title: 'منبع اول' }],
        files: [],
        topicIds: [1],
        tagIds: [],
        personIds: [],
        ageGroupIds: [],
      });
      assert(firstDraft.ok && firstDraft.data, 'ذخیره پیش‌نویس اول باید موفق باشد.');
      const firstPub = await contentManagementService.publishContent(
        superAdmin,
        firstDraft.data.item.id,
      );
      assert(firstPub.ok, 'انتشار محتوای اول باید موفق باشد.');

      // 3 consecutive queries -> 1 DB read (miss) + 2 cache hits
      const repoCallsBeforeQueries = contentRepo.getAllContentItemsCalls;
      await catalogService.queryCatalogAsync({ activeAgeGroup: null, language: 'fa' });
      await catalogService.queryCatalogAsync({ activeAgeGroup: null, language: 'fa' });
      await catalogService.queryCatalogAsync({ activeAgeGroup: null, language: 'fa' });

      const warmStats = catalogService.getPerformanceStats();
      assertEqual(warmStats.cacheMisses, 1, 'بارگذاری اول باید دقیقاً یک cacheMiss ثبت کند.');
      assertEqual(warmStats.cacheHits, 2, 'دو درخواست بعدی باید از کش گرم (cacheHits=2) پاسخ گیرند.');
      assertEqual(
        contentRepo.getAllContentItemsCalls - repoCallsBeforeQueries,
        1,
        'درخواست‌های کش‌شده نباید دوباره به مخزن دیتابیس مراجعه کنند.',
      );
      assertEqual(warmStats.isCacheWarm, true, 'کش باید در وضعیت گرم باشد.');

      // Publish a second item -> must automatically invalidate catalog cache!
      const secondDraft = await contentManagementService.saveDraft(superAdmin, {
        title: 'پژوهش نجوم رصدی ۱۴۰۶',
        summary: 'مقاله جدید برای بررسی ابطال خودکار کش پس از انتشار',
        body: '<p>متن مقاله جدید</p>',
        format: 'Article',
        languageCode: 'fa',
        isFeatured: false,
        thumbnailKey: 'thumb-2.png',
        sources: [{ title: 'منبع دوم' }],
        files: [],
        topicIds: [1],
        tagIds: [],
        personIds: [],
        ageGroupIds: [],
      });
      assert(secondDraft.ok && secondDraft.data, 'ذخیره پیش‌نویس دوم باید موفق باشد.');
      const secondPub = await contentManagementService.publishContent(
        superAdmin,
        secondDraft.data.item.id,
      );
      assert(secondPub.ok, 'انتشار محتوای دوم باید موفق باشد.');

      assertEqual(
        catalogService.getPerformanceStats().isCacheWarm,
        false,
        'پس از انتشار محتوای جدید، کش کاتالوگ باید به‌صورت خودکار باطل شده باشد.',
      );

      const freshSearch = await catalogService.queryCatalogAsync({
        query: 'نجوم رصدی 1406',
        activeAgeGroup: null,
        language: 'fa',
      });
      assertEqual(
        freshSearch.result.totalCount,
        1,
        'محتوای تازه‌منتشرشده باید بلافاصله در کاتالوگ و ایندکس جستجو ظاهر شود.',
      );
      assertEqual(
        freshSearch.result.items[0].item.id,
        secondDraft.data.item.id,
        'شناسه محتوای یافت‌شده باید برابر محتوای جدید باشد.',
      );
      assertEqual(
        catalogService.getPerformanceStats().cacheMisses,
        2,
        'پس از ابطال کش، بارگذاری مجدد باید cacheMisses را به ۲ برساند.',
      );

      // Manual invalidateCache() also clears warm state cleanly
      catalogService.invalidateCache();
      assertEqual(
        catalogService.getPerformanceStats().isCacheWarm,
        false,
        'فراخوانی دستی invalidateCache باید وضعیت کش را سرد کند.',
      );
    },
  },
  {
    id: 'stage39-analytics-compaction-and-watermark-safety',
    nameKey: 'tests.stage39.analyticsCompactionAndWatermarkSafety.name',
    descriptionKey: 'tests.stage39.analyticsCompactionAndWatermarkSafety.desc',
    run: async () => {
      // Fixed "today" = 2026-12-11 UTC
      const clock = new Stage39FakeClock('2026-12-11T12:00:00.000Z');
      const logger = new Stage39MemoryLogger();
      const dataStore = new Stage39MemoryDataStore();

      const oldIso = new Date(Date.parse('2026-12-11T12:00:00.000Z') - 120 * 86_400_000).toISOString();
      const oldDateKey = oldIso.slice(0, 10);
      const recentIso = new Date(Date.parse('2026-12-11T12:00:00.000Z') - 5 * 86_400_000).toISOString();
      const recentDateKey = recentIso.slice(0, 10);

      await dataStore.putRecord<Topic>('topics', {
        id: 10,
        name: 'تاریخ',
        slug: 'history',
        parentId: null,
        icon: null,
        sortOrder: 1,
        isActive: true,
      });
      await dataStore.putRecord<ContentTopic>('contentTopics', {
        contentId: 101,
        topicId: 10,
      });

      // Seed 3 counted views + 2 downloads from 120 days ago
      const oldViews: ViewEvent[] = [1, 2, 3].map((id) => ({
        id,
        contentId: 101,
        userId: null,
        visitorId: `v-old-${id}`,
        ageGroupId: 2,
        primaryTopicId: 10,
        occurredAt: oldIso,
        isCounted: true,
      }));
      const oldDownloads: DownloadEvent[] = [1, 2].map((id) => ({
        id,
        kind: DownloadKind.File,
        contentId: 101,
        fileId: 1,
        userId: 5,
        ageGroupId: 2,
        occurredAt: oldIso,
      }));

      // Seed 2 counted views + 1 download from 5 days ago
      const recentViews: ViewEvent[] = [4, 5].map((id) => ({
        id,
        contentId: 101,
        userId: null,
        visitorId: `v-rec-${id}`,
        ageGroupId: 2,
        primaryTopicId: 10,
        occurredAt: recentIso,
        isCounted: true,
      }));
      const recentDownloads: DownloadEvent[] = [
        {
          id: 3,
          kind: DownloadKind.File,
          contentId: 101,
          fileId: 1,
          userId: 6,
          ageGroupId: 2,
          occurredAt: recentIso,
        },
      ];

      await dataStore.putRecords('viewEvents', [...oldViews, ...recentViews]);
      await dataStore.putRecords('downloadEvents', [...oldDownloads, ...recentDownloads]);

      const service = new DailyStatAggregationService(dataStore, clock, logger);

      // Compact with 90-day retention
      const compaction = await service.pruneAggregatedRawEventsAsync({ retentionDays: 90 });
      assertEqual(compaction.effectiveRetentionDays, 90, 'بازه نگهداری موثر باید ۹۰ روز باشد.');
      assertEqual(
        compaction.deletedViewEventsCount,
        3,
        'باید دقیقاً ۳ رویداد بازدید قدیمی (۱۲۰ روزه) حذف شوند.',
      );
      assertEqual(
        compaction.deletedDownloadEventsCount,
        2,
        'باید دقیقاً ۲ رویداد دانلود قدیمی (۱۲۰ روزه) حذف شوند.',
      );

      // Verify raw recent rows remain, watermark is persisted, and old dailyStats is preserved
      const statsAfterPrune = await service.getAnalyticsStorageStatsAsync();
      assertEqual(
        statsAfterPrune.rawViewEventsCount,
        2,
        'باید ۲ رویداد بازدید اخیر (۵ روزه) دست‌نخورده باقی بمانند.',
      );
      assertEqual(
        statsAfterPrune.rawDownloadEventsCount,
        1,
        'باید ۱ رویداد دانلود اخیر (۵ روزه) دست‌نخورده باقی بماند.',
      );
      assertEqual(
        statsAfterPrune.prunedBeforeDateKey,
        compaction.cutoffDateKey,
        'مرز فشرده‌سازی باید در _meta ثبت شده باشد.',
      );

      const metaWatermark = await dataStore.getMeta(ANALYTICS_PRUNED_BEFORE_META_KEY);
      assert(
        Boolean(metaWatermark && metaWatermark.value === compaction.cutoffDateKey),
        'کلید متادیتای ANALYTICS_PRUNED_BEFORE_META_KEY باید مقدار cutoffDateKey داشته باشد.',
      );

      // CRITICAL SAFETY TEST: Run a full aggregateDailyStatsAsync() AFTER pruning!
      await service.aggregateDailyStatsAsync();

      const allDailyStats = await dataStore.getAll<DailyStatRecord>('dailyStats');
      const oldDailyRow = allDailyStats.find(
        (row) => row.date === oldDateKey && row.ageGroupId === 2 && row.rootTopicId === 10,
      );
      const recentDailyRow = allDailyStats.find(
        (row) => row.date === recentDateKey && row.ageGroupId === 2 && row.rootTopicId === 10,
      );

      assert(
        oldDailyRow !== undefined,
        'رکورد خلاصه روزانه ۱۲۰ روز پیش نباید پس از اجرای مجدد aggregateDailyStatsAsync حذف شود!',
      );
      assertEqual(oldDailyRow!.views, 3, 'مجموع بازدید تاریخ قدیمی باید دقیقاً ۳ بماند.');
      assertEqual(oldDailyRow!.downloads, 2, 'مجموع دانلود تاریخ قدیمی باید دقیقاً ۲ بماند.');

      assert(
        recentDailyRow !== undefined,
        'رکورد خلاصه روزانه ۵ روز پیش باید پس از تجمیع وجود داشته باشد.',
      );
      assertEqual(recentDailyRow!.views, 2, 'مجموع بازدید تاریخ اخیر باید دقیقاً ۲ باشد.');
      assertEqual(recentDailyRow!.downloads, 1, 'مجموع دانلود تاریخ اخیر باید دقیقاً ۱ باشد.');

      // Minimum 7-day safety floor enforcement
      const clampedCompaction = await service.pruneAggregatedRawEventsAsync({ retentionDays: 1 });
      assertEqual(
        clampedCompaction.effectiveRetentionDays,
        7,
        'کف ایمنی بازه نگهداری نباید اجازه مقدار کمتر از ۷ روز را بدهد.',
      );
    },
  },
  {
    id: 'stage39-rbac-and-config',
    nameKey: 'tests.stage39.rbacAndConfig.name',
    descriptionKey: 'tests.stage39.rbacAndConfig.desc',
    run: async () => {
      // 1. Config & non-migration checks
      assert(
        envConfig.stageNumber >= 39,
        `envConfig.stageNumber باید >= 39 باشد (مقدار فعلی: ${envConfig.stageNumber}).`,
      );
      assert(
        envConfig.totalStages >= 39,
        `envConfig.totalStages باید >= 39 باشد (مقدار فعلی: ${envConfig.totalStages}).`,
      );
      assert(
        envConfig.databaseVersion >= 26,
        `databaseVersion باید >= 26 باشد (مقدار فعلی: ${envConfig.databaseVersion}).`,
      );
      assertEqual(
        FEATURE_FLAG_KEYS.length,
        7,
        'FEATURE_FLAG_KEYS باید دقیقاً ۷ کلید بماند.',
      );

      const loaded39 = await loadStageTestsAsync(39);
      assert(
        STAGE_TEST_LOADERS.some((entry) => entry.stage === 39) && loaded39.length >= 4,
        'stageTestRegistry باید لودر مرحله ۳۹ را با حداقل ۴ تست ثبت کرده باشد.',
      );

      // 2. RBAC enforcement on compactOldRawEventsAsAdminAsync
      const clock = new Stage39FakeClock('2026-12-11T12:00:00.000Z');
      const logger = new Stage39MemoryLogger();
      const dataStore = new Stage39MemoryDataStore();
      const adminRepo = new Stage39MemoryAdminRepo();
      const policyService = new PermissionPolicyService(adminRepo, logger);

      const memberUser = makeUser(10, 'Member', 'کاربر عادی');
      const unauthorizedStaff = makeUser(11, 'Staff', 'همکار بدون مجوز');
      const backupStaff = makeUser(12, 'Staff', 'همکار پشتیبان');
      const settingsStaff = makeUser(13, 'Staff', 'همکار تنظیمات');
      const superAdmin = makeUser(14, 'SuperAdmin', 'مدیر ارشد');

      adminRepo.grantPermission(backupStaff.id, 'backup.manage');
      adminRepo.grantPermission(settingsStaff.id, 'settings.manage');

      const service = new DailyStatAggregationService(
        dataStore,
        clock,
        logger,
        undefined,
        policyService,
      );

      const guestRes = await service.compactOldRawEventsAsAdminAsync(null, 90);
      assertEqual(guestRes.ok, false, 'کاربر مهمان نباید مجاز باشد.');
      assertEqual(guestRes.statusCode, 404, 'کاربر مهمان باید کد ۴۰۴ دریافت کند.');

      const memberRes = await service.compactOldRawEventsAsAdminAsync(memberUser, 90);
      assertEqual(memberRes.ok, false, 'کاربر عضو نباید مجاز باشد.');
      assertEqual(memberRes.statusCode, 404, 'کاربر عضو باید کد ۴۰۴ دریافت کند.');

      const warnCountBefore = logger.entries.filter((e) => e.level === 'WARN').length;
      const unauthStaffRes = await service.compactOldRawEventsAsAdminAsync(unauthorizedStaff, 90);
      const warnCountAfter = logger.entries.filter((e) => e.level === 'WARN').length;
      assertEqual(unauthStaffRes.ok, false, 'همکار فاقد مجوز نباید مجاز باشد.');
      assertEqual(unauthStaffRes.statusCode, 403, 'همکار فاقد مجوز باید کد ۴۰۳ دریافت کند.');
      assert(
        warnCountAfter > warnCountBefore,
        'رد دسترسی همکار فاقد مجوز باید لاگ WARN ثبت کند.',
      );

      const backupStaffRes = await service.compactOldRawEventsAsAdminAsync(backupStaff, 90);
      assertEqual(backupStaffRes.ok, true, 'همکار دارای backup.manage باید مجاز باشد.');
      assertEqual(backupStaffRes.statusCode, 200, 'همکار دارای backup.manage باید کد ۲۰۰ بگیرد.');

      const settingsStaffRes = await service.compactOldRawEventsAsAdminAsync(settingsStaff, 90);
      assertEqual(settingsStaffRes.ok, true, 'همکار دارای settings.manage باید مجاز باشد.');
      assertEqual(settingsStaffRes.statusCode, 200, 'همکار دارای settings.manage باید کد ۲۰۰ بگیرد.');

      const superAdminRes = await service.compactOldRawEventsAsAdminAsync(superAdmin, 90);
      assertEqual(superAdminRes.ok, true, 'مدیر ارشد باید مجاز باشد.');
      assertEqual(superAdminRes.statusCode, 200, 'مدیر ارشد باید کد ۲۰۰ بگیرد.');
    },
  },
];
