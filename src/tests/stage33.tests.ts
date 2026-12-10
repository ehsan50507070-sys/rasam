import type { IClock } from '../core/abstractions/IClock';
import type {
  DataStoreHealthProbe,
  DataStoreKey,
  DataStoreMetadata,
  IDataStore,
  MetaRecord,
} from '../core/abstractions/IDataStore';
import type { IAdminRepository } from '../core/abstractions/adminRepository';
import type { IContentRepository } from '../core/abstractions/contentRepository';
import type { FileReadRangeResult, IFileStorage } from '../core/abstractions/fileStorage';
import type { ITaxonomyRepository } from '../core/abstractions/taxonomyRepository';
import type { AppUser, UserRole } from '../core/domain/auth';
import {
  CONTENT_LANGUAGE_LABELS,
  ContentFileKind,
  ContentStatus,
  FileStorageType,
  type ContentFile,
  type ContentFormat,
  type ContentItem,
  type ContentLanguageCode,
  type ContentSource,
  type ContentTopic,
} from '../core/domain/content';
import type { PermissionKey, StaffPermission } from '../core/domain/permissions';
import type { FeatureFlag, SiteSetting } from '../core/domain/settings';
import type { FileSaveRequest, StoredFileMetadata } from '../core/domain/storage';
import type { AgeGroup, ImpactLevel, Person, Tag, Topic } from '../core/domain/taxonomy';
import { ContentManagementService } from '../core/services/contentManagementService';
import { validateForPublish } from '../core/services/contentPublishValidator';
import { ContentTranslationService } from '../core/services/contentTranslationService';
import { FileUploadService } from '../core/services/fileUploadService';
import { validateUploadedFile } from '../core/services/fileValidationService';
import { PermissionPolicyService } from '../core/services/permissionPolicyService';
import { SearchNormalizer } from '../core/services/searchNormalizer';
import {
  convertSrtToVtt,
  prepareSubtitleVttBlob,
  sanitizeSubtitleCueText,
} from '../core/services/subtitleService';
import { SystemClock } from '../infrastructure/clock/SystemClock';
import { envConfig } from '../infrastructure/config/envConfig';
import { IndexedDbContentTranslationRepository } from '../infrastructure/data/IndexedDbContentTranslationRepository';
import { IndexedDbDataStore } from '../infrastructure/data/IndexedDbDataStore';
import { STAGE33_OBJECT_STORES, STORE_NAMES } from '../infrastructure/data/migrations';
import { AppLogger } from '../infrastructure/logging/AppLogger';
import { assert, assertEqual, type UnitTestCase } from './testRunner';

class Stage33FakeClock implements IClock {
  private readonly inner = new SystemClock();
  private ms = Date.parse('2026-12-10T12:00:00.000Z');

  public now(): Date {
    return new Date(this.ms);
  }
  public nowUtcIso(): string {
    return new Date(this.ms).toISOString();
  }
  public nowJalali(): string {
    return this.inner.toJalali(this.now());
  }
  public toJalali(date: Date): string {
    return this.inner.toJalali(date);
  }
}

class MemoryStage33DataStore implements IDataStore {
  private readonly meta = new Map<string, MetaRecord>();
  private readonly tables = new Map<string, Map<string, Record<string, unknown>>>();
  private readonly autoIds = new Map<string, number>();

  private getTable(storeName: string): Map<string, Record<string, unknown>> {
    let table = this.tables.get(storeName);
    if (!table) {
      table = new Map<string, Record<string, unknown>>();
      this.tables.set(storeName, table);
    }
    return table;
  }

  public getMetadata(): DataStoreMetadata {
    return {
      databaseName: 'MemoryStage33DB',
      databaseVersion: envConfig.databaseVersion,
      metaStoreName: STORE_NAMES.META,
    };
  }
  public async connect(): Promise<void> {}
  public close(): void {}
  public async getObjectStoreNames(): Promise<string[]> {
    return Object.values(STORE_NAMES);
  }
  public async verifyConnection(): Promise<DataStoreHealthProbe> {
    return {
      connected: true,
      readWriteVerified: true,
      latencyMs: 1,
      metadata: this.getMetadata(),
    };
  }
  public async getMeta(key: string): Promise<MetaRecord | null> {
    return this.meta.get(key) ?? null;
  }
  public async setMeta(record: MetaRecord): Promise<void> {
    this.meta.set(record.key, { ...record });
  }
  public async deleteMeta(key: string): Promise<void> {
    this.meta.delete(key);
  }
  public async getAll<T>(storeName: string): Promise<T[]> {
    return Array.from(this.getTable(storeName).values()).map((r) => ({ ...r }) as T);
  }
  public async getByKey<T>(storeName: string, key: DataStoreKey): Promise<T | null> {
    const rec = this.getTable(storeName).get(String(key));
    return rec ? ({ ...rec } as T) : null;
  }
  public async getByIndex<T>(
    storeName: string,
    indexName: string,
    indexValue: DataStoreKey,
  ): Promise<T | null> {
    const all = await this.getAllByIndex<T>(storeName, indexName, indexValue);
    return all[0] ?? null;
  }
  public async getAllByIndex<T>(
    storeName: string,
    indexName: string,
    indexValue: DataStoreKey,
  ): Promise<T[]> {
    const field = indexName.startsWith('by_') ? indexName.slice(3) : indexName;
    const rows = await this.getAll<Record<string, unknown>>(storeName);
    return rows.filter((r) => r[field] === indexValue) as T[];
  }
  public async putRecord<T>(storeName: string, record: T): Promise<void> {
    const rec = { ...(record as Record<string, unknown>) };
    this.getTable(storeName).set(String(rec.id), rec);
  }
  public async putIfAbsent<T>(
    storeName: string,
    key: DataStoreKey,
    record: T,
  ): Promise<boolean> {
    const table = this.getTable(storeName);
    if (table.has(String(key))) {
      return false;
    }
    await this.putRecord(storeName, record);
    return true;
  }
  public async updateAllAndPut<T>(
    storeName: string,
    transformExisting: (record: T) => T | null,
    newRecord: T,
  ): Promise<void> {
    const table = this.getTable(storeName);
    for (const [k, v] of table.entries()) {
      const updated = transformExisting(v as T);
      if (updated) {
        table.set(k, { ...(updated as Record<string, unknown>) });
      }
    }
    await this.putRecord(storeName, newRecord);
  }
  public async addRecordWithAutoId<T>(storeName: string, record: T): Promise<number> {
    const nextId = (this.autoIds.get(storeName) ?? 0) + 1;
    this.autoIds.set(storeName, nextId);
    const rec = { ...(record as Record<string, unknown>), id: nextId };
    this.getTable(storeName).set(String(nextId), rec);
    return nextId;
  }
  public async deleteByKey(storeName: string, key: DataStoreKey): Promise<void> {
    this.getTable(storeName).delete(String(key));
  }
  public async clearStore(storeName: string): Promise<void> {
    this.getTable(storeName).clear();
  }
}

class MemoryStage33AdminRepo implements IAdminRepository {
  private readonly perms = new Map<number, PermissionKey[]>();

  public setStaffPerms(userId: number, keys: PermissionKey[]): void {
    this.perms.set(userId, [...keys]);
  }

  public async getAllUsers(): Promise<AppUser[]> {
    return [];
  }
  public async getUserById(): Promise<AppUser | null> {
    return null;
  }
  public async getUserByNormalizedEmail(): Promise<AppUser | null> {
    return null;
  }
  public async getUserByNormalizedPhoneNumber(): Promise<AppUser | null> {
    return null;
  }
  public async createUser(user: Omit<AppUser, 'id'>): Promise<AppUser> {
    return { ...user, id: 1 };
  }
  public async updateUser(): Promise<void> {}
  public async deleteSessionsByUserId(): Promise<void> {}
  public async getStaffPermissionsByUserId(userId: number): Promise<StaffPermission[]> {
    const keys = this.perms.get(userId) ?? [];
    return keys.map((permissionKey, idx) => ({
      id: idx + 1,
      userId,
      permissionKey,
      grantedById: 1,
      grantedAt: '2026-12-10T00:00:00.000Z',
    }));
  }
  public async replaceStaffPermissions(
    userId: number,
    permissions: Omit<StaffPermission, 'id'>[],
  ): Promise<StaffPermission[]> {
    this.perms.set(
      userId,
      permissions.map((p) => p.permissionKey),
    );
    return permissions.map((p, idx) => ({ ...p, id: idx + 1 }));
  }
  public async getAllFeatureFlags(): Promise<FeatureFlag[]> {
    return [];
  }
  public async upsertFeatureFlag(): Promise<void> {}
  public async getAllSiteSettings(): Promise<SiteSetting[]> {
    return [];
  }
  public async getSiteSettingByKey(): Promise<SiteSetting | null> {
    return null;
  }
  public async upsertSiteSettings(): Promise<void> {}
  public async getActiveAgeGroups(): Promise<AgeGroup[]> {
    return [];
  }
}

class MemoryStage33TaxonomyRepo implements ITaxonomyRepository {
  public readonly ageGroups: AgeGroup[] = [
    {
      id: 1,
      key: 'child',
      name: 'کودک',
      minAge: 7,
      maxAge: 11,
      themeKey: 'playful',
      sortOrder: 1,
      isActive: true,
    },
    {
      id: 2,
      key: 'teen',
      name: 'نوجوان',
      minAge: 12,
      maxAge: 17,
      themeKey: 'modern',
      sortOrder: 2,
      isActive: true,
    },
    {
      id: 3,
      key: 'youth',
      name: 'جوان',
      minAge: 18,
      maxAge: 29,
      themeKey: 'editorial',
      sortOrder: 3,
      isActive: true,
    },
    {
      id: 4,
      key: 'adult',
      name: 'بزرگسال',
      minAge: 30,
      maxAge: 99,
      themeKey: 'editorial',
      sortOrder: 4,
      isActive: true,
    },
  ];

  private readonly topics: Topic[] = [
    {
      id: 10,
      name: 'علم و دانش',
      slug: 'science',
      parentId: null,
      icon: null,
      sortOrder: 1,
      isActive: true,
    },
  ];

  public async getAllTopics(): Promise<Topic[]> {
    return [...this.topics];
  }
  public async getTopicById(id: number): Promise<Topic | null> {
    return this.topics.find((t) => t.id === id) ?? null;
  }
  public async createTopic(topic: Omit<Topic, 'id'>): Promise<Topic> {
    const created = { ...topic, id: this.topics.length + 100 };
    this.topics.push(created);
    return created;
  }
  public async updateTopic(): Promise<void> {}
  public async deleteTopic(): Promise<void> {}
  public async getAllTags(): Promise<Tag[]> {
    return [];
  }
  public async getTagById(): Promise<Tag | null> {
    return null;
  }
  public async createTag(tag: Omit<Tag, 'id'>): Promise<Tag> {
    return { ...tag, id: 1 };
  }
  public async updateTag(): Promise<void> {}
  public async deleteTag(): Promise<void> {}
  public async getAllPersons(): Promise<Person[]> {
    return [];
  }
  public async getPersonById(): Promise<Person | null> {
    return null;
  }
  public async createPerson(person: Omit<Person, 'id'>): Promise<Person> {
    return { ...person, id: 1 };
  }
  public async updatePerson(): Promise<void> {}
  public async deletePerson(): Promise<void> {}
  public async getAllImpactLevels(): Promise<ImpactLevel[]> {
    return [];
  }
  public async getImpactLevelById(): Promise<ImpactLevel | null> {
    return null;
  }
  public async createImpactLevel(level: Omit<ImpactLevel, 'id'>): Promise<ImpactLevel> {
    return { ...level, id: 1 };
  }
  public async updateImpactLevel(): Promise<void> {}
  public async deleteImpactLevel(): Promise<void> {}
  public async getAllAgeGroups(): Promise<AgeGroup[]> {
    return [...this.ageGroups];
  }
  public async getActiveAgeGroups(): Promise<AgeGroup[]> {
    return [...this.ageGroups];
  }
  public async getAgeGroupById(id: number): Promise<AgeGroup | null> {
    return this.ageGroups.find((g) => g.id === id) ?? null;
  }
  public async getAgeGroupByKey(key: string): Promise<AgeGroup | null> {
    return this.ageGroups.find((g) => g.key === key) ?? null;
  }
  public async updateAgeGroup(): Promise<void> {}
  public async getContentTopicLinks(): Promise<ContentTopic[]> {
    return [];
  }
  public async countContentTagsByTagId(): Promise<number> {
    return 0;
  }
  public async countContentPersonsByPersonId(): Promise<number> {
    return 0;
  }
  public async countContentItemsByImpactLevelId(): Promise<number> {
    return 0;
  }
  public async createContentItem(item: Omit<ContentItem, 'id'>): Promise<ContentItem> {
    return { ...item, id: 1 };
  }
  public async linkContentTopic(): Promise<void> {}
}

class MemoryStage33ContentRepo implements IContentRepository {
  private nextId = 1;
  private nextSourceId = 1;
  private nextFileId = 1;
  private readonly items: ContentItem[] = [];
  private readonly sources: ContentSource[] = [];
  private readonly files: ContentFile[] = [];
  private readonly topicLinks: Array<{ contentId: number; topicId: number }> = [];
  private readonly ageLinks: Array<{ contentId: number; ageGroupId: number }> = [];

  public seedContent(params: {
    title: string;
    slug: string;
    languageCode: ContentLanguageCode;
    format?: ContentFormat;
    status?: ContentStatus;
    ageGroupIds?: number[];
  }): ContentItem {
    const id = this.nextId++;
    const item: ContentItem = {
      id,
      title: params.title,
      slug: params.slug,
      summary: `Summary for ${params.title}`,
      body: `<p>${params.title}</p>`,
      format: params.format ?? 'Video',
      impactLevelId: null,
      status: params.status ?? ContentStatus.Published,
      publishedAt:
        (params.status ?? ContentStatus.Published) === ContentStatus.Published
          ? '2026-12-10T10:00:00.000Z'
          : null,
      readWatchMinutes: 10,
      thumbnailKey: 'public/thumb.png',
      isFeatured: false,
      languageCode: params.languageCode,
      searchText: `${params.title} ${params.slug}`.toLowerCase(),
      viewCount: 0,
      downloadCount: 0,
      likeCount: 0,
      createdById: 1,
      createdAt: '2026-12-10T10:00:00.000Z',
      updatedAt: '2026-12-10T10:00:00.000Z',
    };
    this.items.push(item);
    for (const ageGroupId of params.ageGroupIds ?? []) {
      this.ageLinks.push({ contentId: id, ageGroupId });
    }
    return item;
  }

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
    if (idx !== -1) {
      this.items[idx] = { ...item };
    }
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
    for (let i = this.sources.length - 1; i >= 0; i -= 1) {
      if (this.sources[i].contentId === contentId) {
        this.sources.splice(i, 1);
      }
    }
    const inserted = sources.map((s) => ({
      ...s,
      contentId,
      id: this.nextSourceId++,
    }));
    this.sources.push(...inserted);
    return inserted.map((s) => ({ ...s }));
  }
  public async getFilesByContentId(contentId: number): Promise<ContentFile[]> {
    return this.files
      .filter((f) => f.contentId === contentId)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
      .map((f) => ({ ...f }));
  }
  public async getAllFiles(): Promise<ContentFile[]> {
    return this.files.map((f) => ({ ...f }));
  }
  public async replaceFiles(
    contentId: number,
    files: Omit<ContentFile, 'id'>[],
  ): Promise<ContentFile[]> {
    for (let i = this.files.length - 1; i >= 0; i -= 1) {
      if (this.files[i].contentId === contentId) {
        this.files.splice(i, 1);
      }
    }
    const inserted = files.map((f) => ({
      ...f,
      contentId,
      id: this.nextFileId++,
    }));
    this.files.push(...inserted);
    return inserted.map((f) => ({ ...f }));
  }
  public async updateFile(file: ContentFile): Promise<void> {
    const idx = this.files.findIndex((f) => f.id === file.id);
    if (idx !== -1) {
      this.files[idx] = { ...file };
    }
  }
  public async getTopicIdsByContentId(contentId: number): Promise<number[]> {
    return this.topicLinks.filter((l) => l.contentId === contentId).map((l) => l.topicId);
  }
  public async getAllContentTopics(): Promise<Array<{ contentId: number; topicId: number }>> {
    return [...this.topicLinks];
  }
  public async replaceContentTopics(contentId: number, topicIds: number[]): Promise<void> {
    for (let i = this.topicLinks.length - 1; i >= 0; i -= 1) {
      if (this.topicLinks[i].contentId === contentId) {
        this.topicLinks.splice(i, 1);
      }
    }
    for (const topicId of topicIds) {
      this.topicLinks.push({ contentId, topicId });
    }
  }
  public async getTagIdsByContentId(): Promise<number[]> {
    return [];
  }
  public async getAllContentTags(): Promise<Array<{ contentId: number; tagId: number }>> {
    return [];
  }
  public async replaceContentTags(): Promise<void> {}
  public async getPersonIdsByContentId(): Promise<number[]> {
    return [];
  }
  public async getAllContentPersons(): Promise<Array<{ contentId: number; personId: number }>> {
    return [];
  }
  public async replaceContentPersons(): Promise<void> {}
  public async getAgeGroupIdsByContentId(contentId: number): Promise<number[]> {
    return this.ageLinks.filter((l) => l.contentId === contentId).map((l) => l.ageGroupId);
  }
  public async getAllContentAgeGroups(): Promise<Array<{ contentId: number; ageGroupId: number }>> {
    return [...this.ageLinks];
  }
  public async replaceContentAgeGroups(contentId: number, ageGroupIds: number[]): Promise<void> {
    for (let i = this.ageLinks.length - 1; i >= 0; i -= 1) {
      if (this.ageLinks[i].contentId === contentId) {
        this.ageLinks.splice(i, 1);
      }
    }
    for (const ageGroupId of ageGroupIds) {
      this.ageLinks.push({ contentId, ageGroupId });
    }
  }
  public async userExists(): Promise<boolean> {
    return true;
  }
}

class MemoryStage33FileStorage implements IFileStorage {
  private readonly files = new Map<
    string,
    { bytes: Uint8Array; metadata: StoredFileMetadata }
  >();

  public async saveAsync(request: FileSaveRequest): Promise<StoredFileMetadata> {
    const storageKey = `${request.visibility}/${Date.now()}_${request.originalFileName}`;
    const ext = request.originalFileName.split('.').pop()?.toLowerCase() ?? 'bin';
    const metadata: StoredFileMetadata = {
      storageKey,
      originalFileName: request.originalFileName,
      extension: ext,
      mimeType: request.contentType,
      sizeBytes: request.bytes.byteLength,
      visibility: request.visibility,
      category: ext === 'vtt' || ext === 'srt' ? 'subtitle' : 'video',
      uploadedById: request.uploadedById ?? null,
      createdAt: '2026-12-10T12:00:00.000Z',
    };
    this.files.set(storageKey, { bytes: request.bytes, metadata });
    return metadata;
  }
  public async openReadAsync(
    storageKey: string,
  ): Promise<{ bytes: Uint8Array; metadata: StoredFileMetadata } | null> {
    return this.files.get(storageKey) ?? null;
  }
  public async openReadRangeAsync(
    storageKey: string,
    startByte: number,
    endByte: number,
  ): Promise<FileReadRangeResult | null> {
    const entry = this.files.get(storageKey);
    if (!entry) {
      return null;
    }
    const clampedEnd = Math.min(endByte, entry.bytes.byteLength - 1);
    return {
      chunk: entry.bytes.slice(startByte, clampedEnd + 1),
      totalBytes: entry.bytes.byteLength,
      startByte,
      endByte: clampedEnd,
      mimeType: entry.metadata.mimeType,
    };
  }
  public async getMetadataAsync(storageKey: string): Promise<StoredFileMetadata | null> {
    return this.files.get(storageKey)?.metadata ?? null;
  }
  public async deleteAsync(storageKey: string): Promise<void> {
    this.files.delete(storageKey);
  }
  public async existsAsync(storageKey: string): Promise<boolean> {
    return this.files.has(storageKey);
  }
  public async listAllMetadataAsync(): Promise<StoredFileMetadata[]> {
    return Array.from(this.files.values()).map((entry) => entry.metadata);
  }
}

function makeStage33User(id: number, role: UserRole, displayName: string): AppUser {
  return {
    id,
    displayName,
    email: `s33_user${id}@meraj.local`,
    normalizedEmail: `s33_user${id}@meraj.local`,
    emailConfirmed: true,
    phoneNumber: null,
    normalizedPhoneNumber: null,
    phoneNumberConfirmed: false,
    passwordHash: 'hash',
    passwordSalt: 'salt',
    role,
    ageGroupId: 4,
    isActive: true,
    mustChangePassword: false,
    personalizationEnabled: true,
    failedLoginCount: 0,
    lockoutEnd: null,
    createdAt: '2026-12-10T00:00:00.000Z',
    lastLoginAt: null,
  };
}

function createStage33Harness() {
  const clock = new Stage33FakeClock();
  const storageKey = `meraj_test_s33_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const logger = new AppLogger(clock, storageKey, 100);
  const dataStore = new MemoryStage33DataStore();
  const translationRepo = new IndexedDbContentTranslationRepository(dataStore);
  const contentRepo = new MemoryStage33ContentRepo();
  const taxonomyRepo = new MemoryStage33TaxonomyRepo();
  const adminRepo = new MemoryStage33AdminRepo();
  const fileStorage = new MemoryStage33FileStorage();
  const policyService = new PermissionPolicyService(adminRepo, logger);
  const searchNormalizer = new SearchNormalizer();
  const fileUploadService = new FileUploadService(
    fileStorage,
    adminRepo,
    policyService,
    logger,
  );

  const superAdmin = makeStage33User(1, 'SuperAdmin', 'مدیرکل مرحله ۳۳');
  const staffWithContent = makeStage33User(2, 'Staff', 'همکار محتوا');
  const staffWithoutContent = makeStage33User(3, 'Staff', 'همکار بدون مجوز');
  const member = makeStage33User(4, 'Member', 'کاربر عضو');

  adminRepo.setStaffPerms(staffWithContent.id, ['content.manage']);
  adminRepo.setStaffPerms(staffWithoutContent.id, ['dashboard.view']);

  const contentManagementService = new ContentManagementService(
    contentRepo,
    taxonomyRepo,
    policyService,
    fileUploadService,
    searchNormalizer,
    clock,
    logger,
  );

  const translationService = new ContentTranslationService({
    translationRepository: translationRepo,
    contentRepository: contentRepo,
    policyService,
    searchNormalizer,
    clock,
    logger,
  });

  return {
    clock,
    logger,
    dataStore,
    translationRepo,
    contentRepo,
    taxonomyRepo,
    adminRepo,
    contentManagementService,
    translationService,
    superAdmin,
    staffWithContent,
    staffWithoutContent,
    member,
    cleanup: () => {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(storageKey);
      }
    },
  };
}

export const stage33Tests: readonly UnitTestCase[] = [
  {
    id: 'stage33-idb-v23-migration-and-config',
    nameKey: 'tests.stage33.idbV23MigrationAndConfig.name',
    descriptionKey: 'tests.stage33.idbV23MigrationAndConfig.desc',
    run: async () => {
      assert(envConfig.stageNumber >= 33, 'envConfig.stageNumber must be >= 33');
      assert(envConfig.databaseVersion >= 23, 'envConfig.databaseVersion must be >= 23');
      assert(
        STAGE33_OBJECT_STORES.includes(STORE_NAMES.CONTENT_TRANSLATIONS),
        'STAGE33_OBJECT_STORES must contain contentTranslations',
      );

      if (typeof window !== 'undefined' && window.indexedDB) {
        const testDbName = `MerajStage33MigrationTest_${Date.now()}`;
        const store = new IndexedDbDataStore(
          testDbName,
          envConfig.databaseVersion,
          STORE_NAMES.META,
        );
        try {
          await store.connect();
          const names = await store.getObjectStoreNames();
          assert(
            names.includes(STORE_NAMES.CONTENT_TRANSLATIONS),
            'IndexedDB v23 must create contentTranslations object store',
          );
        } finally {
          store.close();
          await new Promise<void>((resolve) => {
            const req = window.indexedDB.deleteDatabase(testDbName);
            req.onsuccess = () => resolve();
            req.onerror = () => resolve();
            req.onblocked = () => resolve();
          });
        }
      }
    },
  },
  {
    id: 'stage33-subtitle-validation-and-srt-conversion',
    nameKey: 'tests.stage33.subtitleValidationAndSrtConversion.name',
    descriptionKey: 'tests.stage33.subtitleValidationAndSrtConversion.desc',
    run: async () => {
      const encoder = new TextEncoder();

      const validVtt = '\uFEFFWEBVTT\n\n00:00:01.000 --> 00:00:04.500\nسلام به <i>معراج اندیشه</i>\n';
      const vttResult = validateUploadedFile({
        originalFileName: 'lesson-fa.vtt',
        bytes: encoder.encode(validVtt),
        visibility: 'private',
      });
      assert(vttResult.isValid, 'Valid .vtt file must pass validateUploadedFile');
      assertEqual(vttResult.category, 'subtitle', '.vtt category must be subtitle');
      assertEqual(vttResult.detectedMimeType, 'text/vtt', '.vtt mimeType must be text/vtt');

      const validSrt =
        '1\r\n00:01:02,500 --> 00:01:05,750\r\n<b>Hello</b> <img src=x onerror=alert(1)> world!\r\n\r\n' +
        '2\r\n00:01:06,000 --> 00:01:09,250\r\n<i>Second</i> line\r\n';
      const srtResult = validateUploadedFile({
        originalFileName: 'lesson-en.srt',
        bytes: encoder.encode(validSrt),
        visibility: 'private',
      });
      assert(srtResult.isValid, 'Valid .srt file must pass validateUploadedFile');
      assertEqual(srtResult.category, 'subtitle', '.srt category must be subtitle');

      const maliciousVtt =
        'WEBVTT\n\n00:00:01.000 --> 00:00:03.000\n<script>alert(1)</script>\n';
      const badVttRes = validateUploadedFile({
        originalFileName: 'evil.vtt',
        bytes: encoder.encode(maliciousVtt),
        visibility: 'private',
      });
      assert(!badVttRes.isValid, 'Malicious .vtt with <script> must fail');
      assertEqual(
        badVttRes.errorCode,
        'FILE_SIGNATURE_MISMATCH',
        'Malicious .vtt must fail with FILE_SIGNATURE_MISMATCH',
      );

      const maliciousSrt =
        '1\n00:00:01,000 --> 00:00:03,000\nClick javascript:alert(1) now\n';
      const badSrtRes = validateUploadedFile({
        originalFileName: 'evil.srt',
        bytes: encoder.encode(maliciousSrt),
        visibility: 'private',
      });
      assert(!badSrtRes.isValid, 'Malicious .srt with javascript: must fail');
      assertEqual(
        badSrtRes.errorCode,
        'FILE_SIGNATURE_MISMATCH',
        'Malicious .srt must fail with FILE_SIGNATURE_MISMATCH',
      );

      const convertedVtt = convertSrtToVtt(validSrt);
      assert(convertedVtt.startsWith('WEBVTT\n\n'), 'convertSrtToVtt must start with WEBVTT');
      assert(
        convertedVtt.includes('00:01:02.500 --> 00:01:05.750'),
        'convertSrtToVtt must replace comma milliseconds with dots',
      );
      assert(
        convertedVtt.includes('<b>Hello</b>') && convertedVtt.includes('<i>Second</i>'),
        'Safe <b>/<i> inline tags must be preserved',
      );
      assert(
        !convertedVtt.includes('<img') && !convertedVtt.includes('onerror'),
        'Unsafe HTML tags must be stripped from cues',
      );

      const sanitized = sanitizeSubtitleCueText(
        '<u>Title</u> <svg onload=alert(1)></svg> <a href="javascript:x">link</a>',
      );
      assert(sanitized.includes('<u>Title</u>'), '<u> tag must remain preserved');
      assert(!sanitized.includes('<svg') && !sanitized.includes('javascript:'), 'Unsafe tags/schemes stripped');

      const prepared = prepareSubtitleVttBlob(
        encoder.encode(validSrt),
        'lesson-en.srt',
        'application/x-subrip',
      );
      assertEqual(prepared.mimeType, 'text/vtt', 'prepareSubtitleVttBlob always returns text/vtt');
      assert(prepared.vttText.startsWith('WEBVTT'), 'Prepared blob text starts with WEBVTT');
    },
  },
  {
    id: 'stage33-multi-subtitle-persistence-and-publish-rule',
    nameKey: 'tests.stage33.multiSubtitlePersistenceAndPublishRule.name',
    descriptionKey: 'tests.stage33.multiSubtitlePersistenceAndPublishRule.desc',
    run: async () => {
      const h = createStage33Harness();
      try {
        const draftRes = await h.contentManagementService.saveDraft(h.superAdmin, {
          title: 'مستند آسمان شب',
          slug: 'night-sky-doc',
          summary: 'مستند علمی درباره صورت‌های فلکی',
          format: 'Video',
          languageCode: 'fa',
          thumbnailKey: 'public/night-sky.png',
          isFeatured: false,
          sources: [{ title: 'رصدخانه ملی', url: 'https://example.org/obs' }],
          topicIds: [10],
          tagIds: [],
          personIds: [],
          ageGroupIds: [],
          files: [
            {
              kind: ContentFileKind.Subtitle,
              storageType: FileStorageType.Local,
              storageKey: 'private/sub-fa.vtt',
              originalFileName: 'fa.vtt',
              mimeType: 'text/vtt',
              sizeBytes: 512,
              isDownloadable: false,
              subtitleLang: 'fa',
              subtitleLabel: 'فارسی',
              isDefaultTrack: true,
            },
            {
              kind: ContentFileKind.Subtitle,
              storageType: FileStorageType.Local,
              storageKey: 'private/sub-en.srt',
              originalFileName: 'en.srt',
              mimeType: 'application/x-subrip',
              sizeBytes: 640,
              isDownloadable: false,
              subtitleLang: 'en',
              subtitleLabel: 'English',
              // Deliberately also set true to verify single-default enforcement
              isDefaultTrack: true,
            },
            {
              kind: ContentFileKind.Subtitle,
              storageType: FileStorageType.External,
              externalUrl: 'https://cdn.example.org/sub-ar.vtt',
              originalFileName: 'ar.vtt',
              mimeType: 'text/vtt',
              isDownloadable: false,
              subtitleLang: 'ar',
              subtitleLabel: '',
              isDefaultTrack: false,
            },
          ],
        });

        assert(draftRes.ok && draftRes.data, 'Draft with 3 subtitle tracks must save cleanly');
        const savedSubtitles = draftRes.data.files.filter(
          (f) => f.kind === ContentFileKind.Subtitle,
        );
        assertEqual(savedSubtitles.length, 3, 'All 3 subtitle files must be persisted');
        assertEqual(savedSubtitles[0].subtitleLang, 'fa', 'Track 1 lang must be fa');
        assertEqual(savedSubtitles[1].subtitleLang, 'en', 'Track 2 lang must be en');
        assertEqual(savedSubtitles[2].subtitleLang, 'ar', 'Track 3 lang must be ar');
        assertEqual(
          savedSubtitles[2].subtitleLabel,
          CONTENT_LANGUAGE_LABELS.ar,
          'Blank subtitleLabel must fallback to native label (العربية)',
        );

        const defaultTracks = savedSubtitles.filter((f) => f.isDefaultTrack === true);
        assertEqual(
          defaultTracks.length,
          1,
          'At most one subtitle track per content item may have isDefaultTrack = true',
        );

        // validateForPublish must NOT treat ContentFileKind.Subtitle as a Main file
        const pubCheckWithoutMain = validateForPublish({
          item: draftRes.data.item,
          topicIds: draftRes.data.topicIds,
          sources: draftRes.data.sources,
          files: draftRes.data.files,
        });
        assert(
          !pubCheckWithoutMain.isValid,
          'Video with only Subtitle files must fail validateForPublish',
        );
        assert(
          pubCheckWithoutMain.errors.some((e) => e.code === 'MAIN_FILE_REQUIRED'),
          'Publish validator must emit MAIN_FILE_REQUIRED when only subtitles exist',
        );

        // Once a Main video file is present, publish validation succeeds
        const pubCheckWithMain = validateForPublish({
          item: draftRes.data.item,
          topicIds: draftRes.data.topicIds,
          sources: draftRes.data.sources,
          files: [
            ...draftRes.data.files,
            {
              kind: ContentFileKind.Main,
              storageType: FileStorageType.Local,
              storageKey: 'private/night-sky.mp4',
              externalUrl: null,
            },
          ],
        });
        assert(
          pubCheckWithMain.isValid,
          'Video with Main file + Subtitle files must pass validateForPublish',
        );
      } finally {
        h.cleanup();
      }
    },
  },
  {
    id: 'stage33-translation-linking-child-safety-and-rbac',
    nameKey: 'tests.stage33.translationLinkingChildSafetyAndRbac.name',
    descriptionKey: 'tests.stage33.translationLinkingChildSafetyAndRbac.desc',
    run: async () => {
      const h = createStage33Harness();
      try {
        const childAge = h.taxonomyRepo.ageGroups.find((g) => g.key === 'child')!;
        const adultAge = h.taxonomyRepo.ageGroups.find((g) => g.key === 'adult')!;

        const faItem = h.contentRepo.seedContent({
          title: 'سفر به ستارگان',
          slug: 'journey-stars-fa',
          languageCode: 'fa',
          ageGroupIds: [childAge.id, adultAge.id],
        });
        const enItem = h.contentRepo.seedContent({
          title: 'Journey to the Stars',
          slug: 'journey-stars-en',
          languageCode: 'en',
          ageGroupIds: [], // universal
        });
        const arAdultOnlyItem = h.contentRepo.seedContent({
          title: 'رحلة إلى النجوم',
          slug: 'journey-stars-ar',
          languageCode: 'ar',
          ageGroupIds: [adultAge.id], // adult only
        });
        const trDraftItem = h.contentRepo.seedContent({
          title: 'Yıldızlara Yolculuk',
          slug: 'journey-stars-tr',
          languageCode: 'tr',
          status: ContentStatus.Draft,
          ageGroupIds: [],
        });
        const duplicateEnItem = h.contentRepo.seedContent({
          title: 'Duplicate English Version',
          slug: 'journey-stars-en-2',
          languageCode: 'en',
          ageGroupIds: [],
        });

        // RBAC checks
        const guestRes = await h.translationService.linkContentTranslationsAsync(
          null,
          faItem.id,
          enItem.id,
        );
        assertEqual(guestRes.statusCode, 404, 'Guest must receive 404');

        const memberRes = await h.translationService.linkContentTranslationsAsync(
          h.member,
          faItem.id,
          enItem.id,
        );
        assertEqual(memberRes.statusCode, 404, 'Member must receive 404');

        const warnBefore = h.logger
          .getLogs()
          .filter((entry) => entry.level === 'WARN').length;
        const unauthStaffRes = await h.translationService.linkContentTranslationsAsync(
          h.staffWithoutContent,
          faItem.id,
          enItem.id,
        );
        const warnAfter = h.logger
          .getLogs()
          .filter((entry) => entry.level === 'WARN').length;
        assertEqual(unauthStaffRes.statusCode, 403, 'Unauthorized Staff must receive 403');
        assert(
          warnAfter > warnBefore,
          'Unauthorized Staff access attempt must record a WARN log entry',
        );

        // Self-linking rejection
        const selfRes = await h.translationService.linkContentTranslationsAsync(
          h.staffWithContent,
          faItem.id,
          faItem.id,
        );
        assertEqual(selfRes.statusCode, 400, 'Self-linking must be rejected with 400');

        // Link fa <-> en, then add ar (adult-only) and tr (Draft)
        const link1 = await h.translationService.linkContentTranslationsAsync(
          h.staffWithContent,
          faItem.id,
          enItem.id,
        );
        assert(link1.ok && link1.statusCode === 200, 'Linking fa and en must succeed');

        const link2 = await h.translationService.linkContentTranslationsAsync(
          h.superAdmin,
          faItem.id,
          arAdultOnlyItem.id,
        );
        assert(link2.ok, 'Linking ar into existing group must succeed');

        const link3 = await h.translationService.linkContentTranslationsAsync(
          h.superAdmin,
          enItem.id,
          trDraftItem.id,
        );
        assert(link3.ok, 'Linking Draft tr item into group must succeed for admins');

        // Duplicate language conflict must be rejected with 400
        const dupRes = await h.translationService.linkContentTranslationsAsync(
          h.superAdmin,
          faItem.id,
          duplicateEnItem.id,
        );
        assert(!dupRes.ok, 'Linking duplicate English item must fail');
        assertEqual(dupRes.statusCode, 400, 'Duplicate language conflict must return 400');
        assertEqual(
          dupRes.errorCode,
          'DUPLICATE_LANGUAGE_CONFLICT',
          'Error code must be DUPLICATE_LANGUAGE_CONFLICT',
        );

        // Admin sees all 3 siblings (including Draft tr)
        const adminSiblings = await h.translationService.getAdminTranslationsForContentAsync(
          h.staffWithContent,
          faItem.id,
        );
        assert(adminSiblings.ok && adminSiblings.data, 'Admin sibling lookup must succeed');
        assertEqual(adminSiblings.data.length, 3, 'Admin must see en, ar, and Draft tr');

        // Public Adult user sees Published en & ar (ordered en, ar), excluding Draft tr
        const adultPublic = await h.translationService.getPublicTranslationsForContentAsync(
          faItem.id,
          adultAge,
        );
        assertEqual(adultPublic.length, 2, 'Adult user must see 2 Published siblings (en, ar)');
        assertEqual(adultPublic[0].languageCode, 'en', 'First public sibling must be en');
        assertEqual(adultPublic[1].languageCode, 'ar', 'Second public sibling must be ar');

        // Public Child user MUST NOT see adult-only ar translation or Draft tr
        const childPublic = await h.translationService.getPublicTranslationsForContentAsync(
          faItem.id,
          childAge,
        );
        assertEqual(childPublic.length, 1, 'Child user must only see universal Published en');
        assertEqual(childPublic[0].languageCode, 'en', 'Child visible sibling must be en');

        // Unlinking items down to 1 remaining cleans up the orphan link automatically
        await h.translationService.unlinkContentTranslationAsync(h.superAdmin, trDraftItem.id);
        await h.translationService.unlinkContentTranslationAsync(h.superAdmin, arAdultOnlyItem.id);
        await h.translationService.unlinkContentTranslationAsync(h.superAdmin, enItem.id);

        const remainingLinks = await h.translationRepo.getAllLinks();
        assertEqual(
          remainingLinks.length,
          0,
          'Unlinking until 1 item remains must automatically clean up orphan group link',
        );
      } finally {
        h.cleanup();
      }
    },
  },
];
