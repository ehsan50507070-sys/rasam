import type { IAdminRepository } from '../core/abstractions/adminRepository';
import type { IClock } from '../core/abstractions/IClock';
import type { IContentRepository } from '../core/abstractions/contentRepository';
import type { IContentRevisionRepository } from '../core/abstractions/contentRevisionRepository';
import type { FileReadRangeResult, IFileStorage } from '../core/abstractions/fileStorage';
import type { ITaxonomyRepository } from '../core/abstractions/taxonomyRepository';
import type { AppUser } from '../core/domain/auth';
import {
  ContentFileKind,
  ContentStatus,
  FileStorageType,
  type ContentFile,
  type ContentItem,
  type ContentPerson,
  type ContentSource,
  type ContentTag,
  type ContentTopic,
} from '../core/domain/content';
import type { StaffPermission } from '../core/domain/permissions';
import type { ContentRevision } from '../core/domain/revisions';
import { FEATURE_FLAG_KEYS, type FeatureFlag, type SiteSetting } from '../core/domain/settings';
import type { FileSaveRequest, StoredFileMetadata } from '../core/domain/storage';
import type {
  AgeGroup,
  ImpactLevel,
  Person,
  Tag,
  Topic,
} from '../core/domain/taxonomy';
import { ContentManagementService } from '../core/services/contentManagementService';
import {
  ContentRevisionService,
  MAX_REVISIONS_PER_CONTENT,
} from '../core/services/contentRevisionService';
import { FileUploadService } from '../core/services/fileUploadService';
import { PermissionPolicyService } from '../core/services/permissionPolicyService';
import { SearchNormalizer } from '../core/services/searchNormalizer';
import {
  compareContentRevisions,
  computeTextDiff,
  htmlToReadableLines,
} from '../core/services/textDiffService';
import { SystemClock } from '../infrastructure/clock/SystemClock';
import { envConfig } from '../infrastructure/config/envConfig';
import { IndexedDbBackupSnapshotProvider } from '../infrastructure/data/IndexedDbBackupSnapshotProvider';
import type { IndexedDbDataStore } from '../infrastructure/data/IndexedDbDataStore';
import {
  DATABASE_MIGRATIONS,
  STAGE36_OBJECT_STORES,
  STORE_NAMES,
} from '../infrastructure/data/migrations';
import {
  INITIAL_AGE_GROUPS,
  INITIAL_FEATURE_FLAGS,
  INITIAL_IMPACT_LEVELS,
  INITIAL_SITE_SETTINGS,
  INITIAL_TOPICS,
} from '../infrastructure/data/seed';
import { AppLogger } from '../infrastructure/logging/AppLogger';
import { assert, assertEqual, type UnitTestCase } from './testRunner';

class Stage36FakeClock implements IClock {
  private readonly inner = new SystemClock();
  private ms = Date.parse('2026-12-10T16:00:00.000Z');

  public tick(deltaMs: number): void {
    this.ms += deltaMs;
  }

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

class Stage36MemoryAdminRepository implements IAdminRepository {
  public users: AppUser[] = [];
  public staffPermissions: StaffPermission[] = [];
  public featureFlags: FeatureFlag[] = INITIAL_FEATURE_FLAGS.map((f) => ({ ...f }));
  public siteSettings: SiteSetting[] = INITIAL_SITE_SETTINGS.map((s) => ({ ...s }));
  private nextUserId = 100;
  private nextPermId = 100;

  public async getUserById(id: number): Promise<AppUser | null> {
    return this.users.find((u) => u.id === id) ?? null;
  }
  public async getUserByNormalizedEmail(email: string): Promise<AppUser | null> {
    return this.users.find((u) => u.normalizedEmail === email) ?? null;
  }
  public async getUserByNormalizedPhoneNumber(phone: string): Promise<AppUser | null> {
    return this.users.find((u) => u.normalizedPhoneNumber === phone) ?? null;
  }
  public async getAllUsers(): Promise<AppUser[]> {
    return [...this.users];
  }
  public async createUser(user: Omit<AppUser, 'id'>): Promise<AppUser> {
    const created: AppUser = { ...user, id: this.nextUserId++ };
    this.users.push(created);
    return created;
  }
  public async updateUser(user: AppUser): Promise<void> {
    const idx = this.users.findIndex((u) => u.id === user.id);
    if (idx !== -1) this.users[idx] = { ...user };
  }
  public async deleteSessionsByUserId(): Promise<void> {}
  public async getStaffPermissionsByUserId(userId: number): Promise<StaffPermission[]> {
    return this.staffPermissions.filter((p) => p.userId === userId);
  }
  public async replaceStaffPermissions(
    userId: number,
    permissions: Omit<StaffPermission, 'id'>[],
  ): Promise<StaffPermission[]> {
    this.staffPermissions = this.staffPermissions.filter((p) => p.userId !== userId);
    const created = permissions.map((p) => ({ ...p, id: this.nextPermId++ }));
    this.staffPermissions.push(...created);
    return created;
  }
  public async getAllFeatureFlags(): Promise<FeatureFlag[]> {
    return [...this.featureFlags];
  }
  public async upsertFeatureFlag(flag: FeatureFlag): Promise<void> {
    const idx = this.featureFlags.findIndex((f) => f.key === flag.key);
    if (idx === -1) this.featureFlags.push({ ...flag });
    else this.featureFlags[idx] = { ...flag };
  }
  public async getAllSiteSettings(): Promise<SiteSetting[]> {
    return [...this.siteSettings];
  }
  public async getSiteSettingByKey(key: string): Promise<SiteSetting | null> {
    return this.siteSettings.find((s) => s.key === key) ?? null;
  }
  public async upsertSiteSettings(settings: SiteSetting[]): Promise<void> {
    for (const s of settings) {
      const idx = this.siteSettings.findIndex((item) => item.key === s.key);
      if (idx === -1) this.siteSettings.push({ ...s });
      else this.siteSettings[idx] = { ...s };
    }
  }
  public async getActiveAgeGroups(): Promise<AgeGroup[]> {
    return INITIAL_AGE_GROUPS.filter((g) => g.isActive).map((g) => ({ ...g }));
  }
}

class Stage36MemoryTaxonomyRepository implements ITaxonomyRepository {
  public topics: Topic[] = INITIAL_TOPICS.map((t) => ({ ...t }));
  public tags: Tag[] = [
    { id: 1, name: 'اندیشه', slug: 'andisheh' },
    { id: 2, name: 'تاریخ', slug: 'tarikh' },
  ];
  public persons: Person[] = [
    {
      id: 1,
      name: 'دکتر سروش',
      slug: 'dr-soroush',
      bio: '',
      photoKey: null,
    },
  ];
  public impactLevels: ImpactLevel[] = INITIAL_IMPACT_LEVELS.map((l) => ({ ...l }));
  public ageGroups: AgeGroup[] = INITIAL_AGE_GROUPS.map((g) => ({ ...g }));

  public async getAllTopics(): Promise<Topic[]> {
    return [...this.topics];
  }
  public async getTopicById(id: number): Promise<Topic | null> {
    return this.topics.find((t) => t.id === id) ?? null;
  }
  public async createTopic(topic: Omit<Topic, 'id'>): Promise<Topic> {
    const created: Topic = { ...topic, id: this.topics.length + 100 };
    this.topics.push(created);
    return created;
  }
  public async updateTopic(topic: Topic): Promise<void> {
    const idx = this.topics.findIndex((t) => t.id === topic.id);
    if (idx !== -1) this.topics[idx] = { ...topic };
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
  public async createTag(tag: Omit<Tag, 'id'>): Promise<Tag> {
    const created: Tag = { ...tag, id: this.tags.length + 100 };
    this.tags.push(created);
    return created;
  }
  public async updateTag(tag: Tag): Promise<void> {
    const idx = this.tags.findIndex((t) => t.id === tag.id);
    if (idx !== -1) this.tags[idx] = { ...tag };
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
  public async createPerson(person: Omit<Person, 'id'>): Promise<Person> {
    const created: Person = { ...person, id: this.persons.length + 100 };
    this.persons.push(created);
    return created;
  }
  public async updatePerson(person: Person): Promise<void> {
    const idx = this.persons.findIndex((p) => p.id === person.id);
    if (idx !== -1) this.persons[idx] = { ...person };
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
  public async createImpactLevel(level: Omit<ImpactLevel, 'id'>): Promise<ImpactLevel> {
    const created: ImpactLevel = { ...level, id: this.impactLevels.length + 100 };
    this.impactLevels.push(created);
    return created;
  }
  public async updateImpactLevel(level: ImpactLevel): Promise<void> {
    const idx = this.impactLevels.findIndex((l) => l.id === level.id);
    if (idx !== -1) this.impactLevels[idx] = { ...level };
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
  public async updateAgeGroup(group: AgeGroup): Promise<void> {
    const idx = this.ageGroups.findIndex((g) => g.id === group.id);
    if (idx !== -1) this.ageGroups[idx] = { ...group };
  }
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
    return { ...item, id: 999 };
  }
  public async linkContentTopic(): Promise<void> {}
}

class Stage36MemoryContentRepository implements IContentRepository {
  public items: ContentItem[] = [];
  public sources: ContentSource[] = [];
  public files: ContentFile[] = [];
  public contentTopics: ContentTopic[] = [];
  public contentTags: ContentTag[] = [];
  public contentPersons: ContentPerson[] = [];
  public contentAgeGroups: Array<{ contentId: number; ageGroupId: number }> = [];
  public existingUserIds = new Set<number>([1, 2, 3, 4]);
  private nextItemId = 1;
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
    const created: ContentItem = { ...item, id: this.nextItemId++ };
    this.items.push(created);
    return { ...created };
  }
  public async updateContentItem(item: ContentItem): Promise<void> {
    const idx = this.items.findIndex((i) => i.id === item.id);
    if (idx !== -1) this.items[idx] = { ...item };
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
    const created = sources.map((s) => ({ ...s, id: this.nextSourceId++ }));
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
    const created = files.map((f) => ({ ...f, id: this.nextFileId++ }));
    this.files.push(...created);
    return created.map((f) => ({ ...f }));
  }
  public async getTopicIdsByContentId(contentId: number): Promise<number[]> {
    return this.contentTopics.filter((x) => x.contentId === contentId).map((x) => x.topicId);
  }
  public async getAllContentTopics(): Promise<ContentTopic[]> {
    return [...this.contentTopics];
  }
  public async replaceContentTopics(contentId: number, topicIds: number[]): Promise<void> {
    this.contentTopics = this.contentTopics.filter((x) => x.contentId !== contentId);
    for (const topicId of topicIds) {
      this.contentTopics.push({ contentId, topicId });
    }
  }
  public async getTagIdsByContentId(contentId: number): Promise<number[]> {
    return this.contentTags.filter((x) => x.contentId === contentId).map((x) => x.tagId);
  }
  public async getAllContentTags(): Promise<ContentTag[]> {
    return [...this.contentTags];
  }
  public async replaceContentTags(contentId: number, tagIds: number[]): Promise<void> {
    this.contentTags = this.contentTags.filter((x) => x.contentId !== contentId);
    for (const tagId of tagIds) {
      this.contentTags.push({ contentId, tagId });
    }
  }
  public async getPersonIdsByContentId(contentId: number): Promise<number[]> {
    return this.contentPersons.filter((x) => x.contentId === contentId).map((x) => x.personId);
  }
  public async getAllContentPersons(): Promise<ContentPerson[]> {
    return [...this.contentPersons];
  }
  public async replaceContentPersons(contentId: number, personIds: number[]): Promise<void> {
    this.contentPersons = this.contentPersons.filter((x) => x.contentId !== contentId);
    for (const personId of personIds) {
      this.contentPersons.push({ contentId, personId });
    }
  }
  public async getAgeGroupIdsByContentId(contentId: number): Promise<number[]> {
    return this.contentAgeGroups.filter((x) => x.contentId === contentId).map((x) => x.ageGroupId);
  }
  public async getAllContentAgeGroups(): Promise<Array<{ contentId: number; ageGroupId: number }>> {
    return [...this.contentAgeGroups];
  }
  public async replaceContentAgeGroups(contentId: number, ageGroupIds: number[]): Promise<void> {
    this.contentAgeGroups = this.contentAgeGroups.filter((x) => x.contentId !== contentId);
    for (const ageGroupId of ageGroupIds) {
      this.contentAgeGroups.push({ contentId, ageGroupId });
    }
  }
  public async userExists(userId: number): Promise<boolean> {
    return this.existingUserIds.has(userId);
  }
}

class Stage36MemoryRevisionRepository implements IContentRevisionRepository {
  private nextId = 1;
  private readonly rows = new Map<number, ContentRevision>();

  public async createRevision(revision: Omit<ContentRevision, 'id'>): Promise<ContentRevision> {
    const created: ContentRevision = {
      ...revision,
      topicIds: [...revision.topicIds],
      tagIds: [...revision.tagIds],
      personIds: [...revision.personIds],
      ageGroupIds: [...revision.ageGroupIds],
      id: this.nextId++,
    };
    this.rows.set(created.id, created);
    return { ...created };
  }

  public async getById(id: number): Promise<ContentRevision | null> {
    const found = this.rows.get(id);
    return found ? { ...found } : null;
  }

  public async getByContentId(contentId: number): Promise<ContentRevision[]> {
    return Array.from(this.rows.values())
      .filter((r) => r.contentId === contentId)
      .sort((a, b) => b.versionNumber - a.versionNumber || b.id - a.id)
      .map((r) => ({ ...r }));
  }

  public async getLatestByContentId(contentId: number): Promise<ContentRevision | null> {
    const list = await this.getByContentId(contentId);
    return list[0] ?? null;
  }

  public async countByContentId(contentId: number): Promise<number> {
    let count = 0;
    for (const r of this.rows.values()) {
      if (r.contentId === contentId) count += 1;
    }
    return count;
  }

  public async deleteByIds(ids: number[]): Promise<void> {
    for (const id of ids) {
      this.rows.delete(id);
    }
  }
}

class Stage36MemoryFileStorage implements IFileStorage {
  private readonly files = new Map<string, { meta: StoredFileMetadata; bytes: Uint8Array }>();

  public async saveAsync(request: FileSaveRequest): Promise<StoredFileMetadata> {
    const key = `${request.visibility}/${request.originalFileName}`;
    const ext = request.originalFileName.split('.').pop()?.toLowerCase() ?? 'bin';
    const meta: StoredFileMetadata = {
      storageKey: key,
      originalFileName: request.originalFileName,
      extension: ext,
      mimeType: request.contentType,
      sizeBytes: request.bytes.byteLength,
      visibility: request.visibility,
      category: 'document',
      uploadedById: request.uploadedById ?? null,
      createdAt: '2026-12-10T16:00:00.000Z',
    };
    this.files.set(key, { meta, bytes: new Uint8Array(request.bytes) });
    return meta;
  }

  public async openReadAsync(
    storageKey: string,
  ): Promise<{ metadata: StoredFileMetadata; bytes: Uint8Array } | null> {
    const entry = this.files.get(storageKey);
    return entry ? { metadata: entry.meta, bytes: entry.bytes } : null;
  }

  public async openReadRangeAsync(
    storageKey: string,
    startByte: number,
    endByte: number,
  ): Promise<FileReadRangeResult | null> {
    const entry = this.files.get(storageKey);
    if (!entry) return null;
    const chunk = entry.bytes.subarray(startByte, endByte + 1);
    return {
      chunk,
      totalBytes: entry.bytes.byteLength,
      startByte,
      endByte: Math.min(endByte, entry.bytes.byteLength - 1),
      mimeType: entry.meta.mimeType,
    };
  }

  public async deleteAsync(storageKey: string): Promise<void> {
    this.files.delete(storageKey);
  }

  public async existsAsync(storageKey: string): Promise<boolean> {
    return this.files.has(storageKey);
  }

  public async getMetadataAsync(storageKey: string): Promise<StoredFileMetadata | null> {
    return this.files.get(storageKey)?.meta ?? null;
  }

  public async listAllMetadataAsync(): Promise<StoredFileMetadata[]> {
    return Array.from(this.files.values()).map((v) => v.meta);
  }
}

function makeActor(
  id: number,
  role: 'SuperAdmin' | 'Staff' | 'Member',
  displayName: string,
): AppUser {
  return {
    id,
    displayName,
    email: `user${id}@meraj.local`,
    normalizedEmail: `user${id}@meraj.local`,
    emailConfirmed: true,
    phoneNumber: null,
    normalizedPhoneNumber: null,
    phoneNumberConfirmed: false,
    passwordHash: 'hash',
    passwordSalt: 'salt',
    ageGroupId: 4,
    personalizationEnabled: true,
    mustChangePassword: false,
    isActive: true,
    role,
    failedLoginCount: 0,
    lockoutEnd: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    lastLoginAt: null,
  };
}

function createStage36Harness() {
  const clock = new Stage36FakeClock();
  const logger = new AppLogger(clock, `stage36_test_logs_${Math.random()}`);
  const adminRepo = new Stage36MemoryAdminRepository();
  const taxonomyRepo = new Stage36MemoryTaxonomyRepository();
  const contentRepo = new Stage36MemoryContentRepository();
  const revisionRepo = new Stage36MemoryRevisionRepository();
  const fileStorage = new Stage36MemoryFileStorage();
  const policyService = new PermissionPolicyService(adminRepo, logger);
  const fileUploadService = new FileUploadService(fileStorage, adminRepo, policyService, logger);
  const searchNormalizer = new SearchNormalizer();

  const revisionService = new ContentRevisionService(
    revisionRepo,
    policyService,
    clock,
    logger,
  );
  const contentService = new ContentManagementService(
    contentRepo,
    taxonomyRepo,
    policyService,
    fileUploadService,
    searchNormalizer,
    clock,
    logger,
    revisionService,
  );

  const superAdmin = makeActor(1, 'SuperAdmin', 'مدیر کل سامانه');
  const authorizedStaff = makeActor(2, 'Staff', 'همکار محتوا');
  const unauthorizedStaff = makeActor(3, 'Staff', 'همکار آمار');
  const member = makeActor(4, 'Member', 'کاربر عادی');

  adminRepo.users = [superAdmin, authorizedStaff, unauthorizedStaff, member];
  adminRepo.staffPermissions = [
    {
      id: 1,
      userId: authorizedStaff.id,
      permissionKey: 'content.manage',
      grantedById: superAdmin.id,
      grantedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 2,
      userId: unauthorizedStaff.id,
      permissionKey: 'dashboard.view',
      grantedById: superAdmin.id,
      grantedAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  return {
    clock,
    logger,
    adminRepo,
    taxonomyRepo,
    contentRepo,
    revisionRepo,
    revisionService,
    contentService,
    superAdmin,
    authorizedStaff,
    unauthorizedStaff,
    member,
  };
}

export const stage36Tests: UnitTestCase[] = [
  {
    id: 'stage36-schema-config-and-backup',
    nameKey: 'tests.stage36.schemaConfigAndBackup.name',
    descriptionKey: 'tests.stage36.schemaConfigAndBackup.desc',
    run: async () => {
      assert(
        envConfig.stageNumber >= 36 && envConfig.totalStages >= 36,
        `Expected stageNumber/totalStages >= 36, got ${envConfig.stageNumber}/${envConfig.totalStages}`,
      );
      assert(
        envConfig.databaseVersion >= 25,
        `Expected databaseVersion >= 25, got ${envConfig.databaseVersion}`,
      );
      assertEqual(FEATURE_FLAG_KEYS.length, 7, 'FEATURE_FLAG_KEYS must stay at 7 keys');
      assertEqual(
        MAX_REVISIONS_PER_CONTENT,
        50,
        'MAX_REVISIONS_PER_CONTENT default must be 50',
      );

      // ContentStatus must remain strictly 3-state (NO editorial workflow statuses)
      const numericStatuses = Object.values(ContentStatus).filter(
        (v): v is number => typeof v === 'number',
      );
      assertEqual(numericStatuses.length, 3, 'ContentStatus must strictly have 3 states');
      assertEqual(ContentStatus.Draft, 1, 'Draft must be 1');
      assertEqual(ContentStatus.Published, 2, 'Published must be 2');
      assertEqual(ContentStatus.Archived, 3, 'Archived must be 3');

      // Migration v25 includes contentRevisions store + required indexes
      const v25 = DATABASE_MIGRATIONS.find((m) => m.version === 25);
      assert(Boolean(v25), 'Migration version 25 must exist');
      assert(
        STAGE36_OBJECT_STORES.includes(STORE_NAMES.CONTENT_REVISIONS),
        'STAGE36_OBJECT_STORES must contain contentRevisions',
      );

      // Verify IndexedDbBackupSnapshotProvider includes contentRevisions in .bak snapshots
      const fakeDbStore = {
        getMetadata: () => ({ databaseName: 'TestDB', databaseVersion: 25 }),
        getObjectStoreNames: async () => [
          STORE_NAMES.CONTENT_ITEMS,
          STORE_NAMES.CONTENT_REVISIONS,
          STORE_NAMES.OFFLINE_PACKS,
        ],
        getAll: async (storeName: string) =>
          storeName === STORE_NAMES.CONTENT_REVISIONS
            ? [{ id: 1, contentId: 10, versionNumber: 1, title: 'نسخه ۱' }]
            : [],
      } as unknown as IndexedDbDataStore;
      const snapshotProvider = new IndexedDbBackupSnapshotProvider(fakeDbStore);
      const snapshot = await snapshotProvider.exportFullSnapshotAsync();
      assert(
        Array.isArray(snapshot.tables[STORE_NAMES.CONTENT_REVISIONS]) &&
          snapshot.tables[STORE_NAMES.CONTENT_REVISIONS].length === 1,
        'Backup snapshot must include contentRevisions table',
      );
      assert(
        !(STORE_NAMES.OFFLINE_PACKS in snapshot.tables),
        'offlinePacks must remain excluded from backup snapshots',
      );
    },
  },

  {
    id: 'stage36-auto-revision-lifecycle-and-dedup',
    nameKey: 'tests.stage36.autoRevisionLifecycleAndDedup.name',
    descriptionKey: 'tests.stage36.autoRevisionLifecycleAndDedup.desc',
    run: async () => {
      const h = createStage36Harness();

      // 1. Create Draft -> v1 (created)
      const createRes = await h.contentService.saveDraft(h.superAdmin, {
        title: 'مبانی اخلاق علمی',
        summary: 'خلاصه اولیه برای بررسی مبانی اخلاق پژوهش.',
        body: '<p>متن اولیه مقاله علمی.</p>',
        format: 'Article',
        thumbnailKey: 'public/thumb-ethics.png',
        isFeatured: false,
        files: [],
        topicIds: [1],
        tagIds: [],
        personIds: [],
        ageGroupIds: [],
        sources: [{ title: 'منبع اول', url: 'https://example.org/ref1' }],
      });
      assert(createRes.ok && createRes.data, 'Initial saveDraft should succeed');
      const contentId = createRes.data!.item.id;

      // 2. Identical no-op update -> should NOT create v2
      h.clock.tick(60_000);
      const noopRes = await h.contentService.saveDraft(h.superAdmin, {
        id: contentId,
        title: 'مبانی اخلاق علمی',
        summary: 'خلاصه اولیه برای بررسی مبانی اخلاق پژوهش.',
        body: '<p>متن اولیه مقاله علمی.</p>',
        format: 'Article',
        thumbnailKey: 'public/thumb-ethics.png',
        isFeatured: false,
        files: [],
        topicIds: [1],
        tagIds: [],
        personIds: [],
        ageGroupIds: [],
        sources: [{ title: 'منبع اول', url: 'https://example.org/ref1' }],
      });
      assert(noopRes.ok, 'No-op update should succeed');
      let listRes = await h.revisionService.listRevisionsForContentAsync(h.superAdmin, contentId);
      assert(listRes.ok && listRes.data, 'List revisions should succeed');
      assertEqual(listRes.data!.length, 1, 'No-op update must not create a duplicate revision');

      // 3. Meaningful update with changeNote -> v2 (updated)
      h.clock.tick(60_000);
      const updateRes = await h.contentService.saveDraft(h.authorizedStaff, {
        id: contentId,
        title: 'مبانی اخلاق علمی و پژوهشی',
        summary: 'خلاصه ویرایش‌شده با نکات تازه درباره اخلاق پژوهش.',
        body: '<p>متن ویرایش‌شده مقاله علمی با جزئیات جدید.</p>',
        format: 'Article',
        thumbnailKey: 'public/thumb-ethics.png',
        isFeatured: false,
        files: [],
        topicIds: [1],
        tagIds: [],
        personIds: [],
        ageGroupIds: [],
        sources: [{ title: 'منبع اول', url: 'https://example.org/ref1' }],
        changeNote: 'اصلاح عنوان و تکمیل بدنه',
      });
      assert(updateRes.ok, 'Updated saveDraft should succeed');

      // 4. Publish -> v3 (published)
      h.clock.tick(60_000);
      const pubRes = await h.contentService.publishContent(
        h.superAdmin,
        contentId,
        'انتشار نسخه نهایی',
      );
      assert(pubRes.ok, 'publishContent should succeed');

      // 5. Archive -> v4 (archived)
      h.clock.tick(60_000);
      const archRes = await h.contentService.archiveContent(h.superAdmin, contentId);
      assert(archRes.ok, 'archiveContent should succeed');

      // 6. Restore to Draft -> v5 (restored_to_draft)
      h.clock.tick(60_000);
      const restoreRes = await h.contentService.restoreToDraft(h.superAdmin, contentId);
      assert(restoreRes.ok, 'restoreToDraft should succeed');

      listRes = await h.revisionService.listRevisionsForContentAsync(h.superAdmin, contentId);
      assert(listRes.ok && listRes.data, 'Final list revisions should succeed');
      const summaries = listRes.data!;
      assertEqual(summaries.length, 5, 'Should have exactly 5 revisions');
      assertEqual(summaries[0].versionNumber, 5, 'Newest revision first (v5)');
      assertEqual(summaries[0].eventType, 'restored_to_draft', 'v5 event type');
      assertEqual(summaries[1].eventType, 'archived', 'v4 event type');
      assertEqual(summaries[2].eventType, 'published', 'v3 event type');
      assertEqual(summaries[2].changeNote, 'انتشار نسخه نهایی', 'v3 changeNote preserved');
      assertEqual(summaries[3].eventType, 'updated', 'v2 event type');
      assertEqual(summaries[3].changeNote, 'اصلاح عنوان و تکمیل بدنه', 'v2 changeNote preserved');
      assertEqual(summaries[4].versionNumber, 1, 'Oldest revision last (v1)');
      assertEqual(summaries[4].eventType, 'created', 'v1 event type');
    },
  },

  {
    id: 'stage36-text-diff-and-metadata-comparison',
    nameKey: 'tests.stage36.textDiffAndMetadataComparison.name',
    descriptionKey: 'tests.stage36.textDiffAndMetadataComparison.desc',
    run: async () => {
      // Persian + English word-mode diff
      const wordDiff = computeTextDiff(
        'سلام دنیا این متن قدیمی است',
        'سلام جهان این متن جدید و کامل است',
      );
      assertEqual(wordDiff.mode, 'word', 'Short text uses word mode');
      assert(wordDiff.hasChanges, 'Word diff should detect changes');
      assert(wordDiff.addedCount >= 2, 'Should count added words');
      assert(wordDiff.removedCount >= 2, 'Should count removed words');

      // Long text (> 1200 tokens) automatically falls back to line mode
      const longA = Array.from({ length: 700 }, (_, i) => `خط ${i} متن آزمایشی`).join('\n');
      const longB = `${longA}\nخط جدید اضافه شده در انتها`;
      const lineDiff = computeTextDiff(longA, longB);
      assertEqual(lineDiff.mode, 'line', 'Long text must fall back to line mode');
      assert(lineDiff.hasChanges && lineDiff.addedCount >= 1, 'Line diff must detect added line');

      // XSS-safe HTML stripping in htmlToReadableLines
      const safeLines = htmlToReadableLines(
        '<h2>تیتر</h2><p>پاراگراف ایمن</p><script>alert("xss")</script><style>body{display:none}</style>',
      );
      assert(!safeLines.includes('<script'), 'No script tag in readable lines');
      assert(!safeLines.includes('alert'), 'Script payload stripped');
      assert(!safeLines.includes('display:none'), 'Style payload stripped');
      assert(
        safeLines.includes('تیتر') && safeLines.includes('پاراگراف ایمن'),
        'Clean text preserved',
      );

      // Metadata + taxonomy + sources comparison
      const revBase: ContentRevision = {
        id: 1,
        contentId: 10,
        versionNumber: 1,
        eventType: 'created',
        restoredFromVersion: null,
        statusAtSnapshot: ContentStatus.Draft,
        title: 'عنوان قدیم',
        slug: 'old-slug',
        summary: 'خلاصه قدیم',
        body: '<p>متن نسخه یک</p>',
        format: 'Article',
        languageCode: 'fa',
        impactLevelId: 1,
        readWatchMinutes: 5,
        thumbnailKey: null,
        isFeatured: false,
        sourcesSnapshotJson: JSON.stringify([
          { title: 'منبع ۱', url: null, note: null, sortOrder: 1 },
        ]),
        topicIds: [1],
        tagIds: [1],
        personIds: [],
        ageGroupIds: [4],
        actorId: 1,
        actorDisplayName: 'مدیر کل',
        changeNote: null,
        createdAt: '2026-12-10T16:00:00.000Z',
      };
      const revNext: ContentRevision = {
        ...revBase,
        id: 2,
        versionNumber: 2,
        eventType: 'updated',
        title: 'عنوان جدید',
        isFeatured: true,
        readWatchMinutes: 12,
        topicIds: [1, 2],
        sourcesSnapshotJson: JSON.stringify([
          { title: 'منبع ۱', url: null, note: null, sortOrder: 1 },
          { title: 'منبع ۲', url: 'https://example.org', note: null, sortOrder: 2 },
        ]),
      };

      const cmp = compareContentRevisions(revBase, revNext);
      assert(cmp.titleDiff.hasChanges, 'Title diff detected');
      const changedFields = cmp.metadataChanges.map((c) => c.field);
      assert(changedFields.includes('isFeatured'), 'isFeatured change detected');
      assert(changedFields.includes('readWatchMinutes'), 'readWatchMinutes change detected');
      assert(changedFields.includes('topicIds'), 'topicIds change detected');
      assert(changedFields.includes('sources'), 'sources change detected');
    },
  },

  {
    id: 'stage36-rollback-immutability-and-publish-guard',
    nameKey: 'tests.stage36.rollbackImmutabilityAndPublishGuard.name',
    descriptionKey: 'tests.stage36.rollbackImmutabilityAndPublishGuard.desc',
    run: async () => {
      const h = createStage36Harness();
      const attachedFiles = [
        {
          kind: ContentFileKind.Attachment,
          storageType: FileStorageType.External,
          externalUrl: 'https://example.org/guide.pdf',
          originalFileName: 'guide.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 1024,
          isDownloadable: true,
          sortOrder: 1,
        },
      ];

      // Create incomplete draft (v1: missing topicIds and summary -> cannot be Published)
      const v1Res = await h.contentService.saveDraft(h.superAdmin, {
        title: 'پیش‌نویس ناقص اولیه',
        summary: '',
        body: '<p>متن اولیه پیش از تکمیل</p>',
        format: 'Article',
        isFeatured: false,
        topicIds: [],
        tagIds: [],
        personIds: [],
        ageGroupIds: [],
        sources: [],
        files: attachedFiles,
      });
      assert(v1Res.ok && v1Res.data, 'v1 draft created');
      const contentId = v1Res.data!.item.id;
      const originalSlug = v1Res.data!.item.slug;

      // Update to complete publishable version (v2)
      h.clock.tick(60_000);
      const v2Res = await h.contentService.saveDraft(h.superAdmin, {
        id: contentId,
        title: 'مقاله کامل با کلمه کلیدی اخترشناسی',
        summary: 'خلاصه کامل مقاله برای انتشار عمومی در بانک محتوا.',
        body: '<p>بدنه کامل مقاله اخترشناسی برای انتشار.</p>',
        format: 'Article',
        thumbnailKey: 'public/thumb-astro.png',
        isFeatured: false,
        topicIds: [1],
        tagIds: [],
        personIds: [],
        ageGroupIds: [],
        sources: [{ title: 'مرجع معتبر', url: 'https://example.org/astro' }],
        files: attachedFiles,
      });
      assert(v2Res.ok, 'v2 saved');

      // Publish (v3)
      h.clock.tick(60_000);
      const pubRes = await h.contentService.publishContent(h.superAdmin, contentId);
      assert(pubRes.ok, 'Published v3');

      // Simulate analytics counters accrued while live
      const liveItem = await h.contentRepo.getContentItemById(contentId);
      assert(liveItem !== null, 'Live item exists');
      await h.contentRepo.updateContentItem({
        ...liveItem!,
        viewCount: 42,
        downloadCount: 7,
        likeCount: 15,
      });

      // Edit while published (v4) with a distinct live canonical slug
      h.clock.tick(60_000);
      const liveCanonicalSlug = 'live-canonical-astro-slug';
      const v4Res = await h.contentService.saveDraft(h.superAdmin, {
        id: contentId,
        title: 'عنوان موقت تغییریافته',
        slug: liveCanonicalSlug,
        summary: 'خلاصه کامل مقاله برای انتشار عمومی در بانک محتوا.',
        body: '<p>بدنه ویرایش‌شده جدید.</p>',
        format: 'Article',
        thumbnailKey: 'public/thumb-astro.png',
        isFeatured: false,
        topicIds: [1],
        tagIds: [],
        personIds: [],
        ageGroupIds: [],
        sources: [{ title: 'مرجع معتبر', url: 'https://example.org/astro' }],
        files: attachedFiles,
      });
      assert(v4Res.ok && v4Res.data, 'v4 saved');
      assert(
        v4Res.data!.item.slug === liveCanonicalSlug && liveCanonicalSlug !== originalSlug,
        'Live slug differs from earlier revision snapshot slug',
      );

      const allRevsBefore = (
        await h.revisionService.listRevisionsForContentAsync(h.superAdmin, contentId)
      ).data!;
      const rev1 = allRevsBefore.find((r) => r.versionNumber === 1)!;
      const rev2 = allRevsBefore.find((r) => r.versionNumber === 2)!;

      // Rollback Published item to valid v2 -> succeeds, keeps Published, live slug, files, counters, rebuilds searchText
      h.clock.tick(60_000);
      const rbValid = await h.contentService.rollbackToRevisionAsync(
        h.superAdmin,
        contentId,
        rev2.id,
        { changeNote: 'بازگشت به نسخه تاییدشده' },
      );
      assert(rbValid.ok && rbValid.data, 'Rollback to valid v2 should succeed');
      assertEqual(rbValid.data!.item.status, ContentStatus.Published, 'Stays Published');
      assertEqual(rbValid.data!.item.slug, liveCanonicalSlug, 'Live slug preserved');
      assertEqual(rbValid.data!.item.viewCount, 42, 'viewCount preserved');
      assertEqual(rbValid.data!.item.downloadCount, 7, 'downloadCount preserved');
      assertEqual(rbValid.data!.item.likeCount, 15, 'likeCount preserved');
      assertEqual(rbValid.data!.files.length, 1, 'Existing files preserved untouched');
      assert(
        rbValid.data!.item.searchText.includes('اخترشناسی'),
        'searchText recomputed for rolled-back title/body',
      );

      // Append-only history check (now v5 rollback from v2)
      const afterValid = (
        await h.revisionService.listRevisionsForContentAsync(h.superAdmin, contentId)
      ).data!;
      assertEqual(afterValid.length, 5, 'History is append-only (5 revisions)');
      assertEqual(afterValid[0].versionNumber, 5, 'New rollback revision is v5');
      assertEqual(afterValid[0].eventType, 'rollback', 'Event type is rollback');
      assertEqual(afterValid[0].restoredFromVersion, 2, 'restoredFromVersion is 2');

      // Rollback Published item to incomplete v1 WITHOUT downgrade -> blocked with PUBLISH_VALIDATION_FAILED
      h.clock.tick(60_000);
      const rbBlocked = await h.contentService.rollbackToRevisionAsync(
        h.superAdmin,
        contentId,
        rev1.id,
      );
      assert(!rbBlocked.ok, 'Rollback to incomplete revision on Published item must block');
      assertEqual(rbBlocked.statusCode, 400, 'Blocked rollback returns 400');
      assertEqual(
        rbBlocked.errorCode,
        'PUBLISH_VALIDATION_FAILED',
        'Error code is PUBLISH_VALIDATION_FAILED',
      );
      assert(
        (rbBlocked.validationErrors?.length ?? 0) > 0,
        'Validation errors list is returned',
      );

      // Rollback to incomplete v1 WITH downgradeToDraftIfInvalid: true -> succeeds and downgrades to Draft
      h.clock.tick(60_000);
      const rbDowngraded = await h.contentService.rollbackToRevisionAsync(
        h.superAdmin,
        contentId,
        rev1.id,
        { downgradeToDraftIfInvalid: true },
      );
      assert(rbDowngraded.ok && rbDowngraded.data, 'Rollback with downgrade should succeed');
      assertEqual(rbDowngraded.data!.item.status, ContentStatus.Draft, 'Downgraded to Draft');
      assertEqual(rbDowngraded.data!.item.viewCount, 42, 'Counters still preserved');
    },
  },

  {
    id: 'stage36-retention-pruning-and-rbac',
    nameKey: 'tests.stage36.retentionPruningAndRbac.name',
    descriptionKey: 'tests.stage36.retentionPruningAndRbac.desc',
    run: async () => {
      const h = createStage36Harness();

      // Create content item
      const created = await h.contentService.saveDraft(h.superAdmin, {
        title: 'آزمون سقف نگهداری نسخه‌ها',
        summary: 'خلاصه نسخه اولیه',
        body: '<p>متن نسخه ۱</p>',
        format: 'Article',
        isFeatured: false,
        sources: [],
        files: [],
        topicIds: [1],
        tagIds: [],
        personIds: [],
        ageGroupIds: [],
      });
      assert(created.ok && created.data, 'Content created');
      const agg = created.data!;
      const contentId = agg.item.id;

      // Record 5 more snapshots with maxRevisions = 3 -> total 6 created, oldest 3 pruned, versions [6, 5, 4] retained
      for (let step = 2; step <= 6; step += 1) {
        h.clock.tick(60_000);
        await h.revisionService.recordSnapshotInternalAsync({
          aggregate: {
            ...agg,
            item: {
              ...agg.item,
              title: `آزمون سقف نگهداری نسخه ${step}`,
              body: `<p>متن نسخه ${step}</p>`,
            },
          },
          actor: h.superAdmin,
          eventType: 'updated',
          maxRevisions: 3,
        });
      }

      const retainedRes = await h.revisionService.listRevisionsForContentAsync(
        h.superAdmin,
        contentId,
      );
      assert(retainedRes.ok && retainedRes.data, 'List retained revisions succeeded');
      assertEqual(retainedRes.data!.length, 3, 'Only 3 newest revisions retained');
      assertEqual(retainedRes.data![0].versionNumber, 6, 'Highest versionNumber is strictly 6');
      assertEqual(retainedRes.data![1].versionNumber, 5, 'Second retained versionNumber is 5');
      assertEqual(retainedRes.data![2].versionNumber, 4, 'Oldest retained versionNumber is 4');

      const latestRevId = retainedRes.data![0].id;
      const olderRevId = retainedRes.data![1].id;

      // RBAC: Guest & Member -> 404 NOT_FOUND on list, compare, rollback
      const guestList = await h.revisionService.listRevisionsForContentAsync(null, contentId);
      assertEqual(guestList.statusCode, 404, 'Guest gets 404 on listRevisions');

      const memberCompare = await h.revisionService.compareRevisionsAsync(
        h.member,
        contentId,
        olderRevId,
        latestRevId,
      );
      assertEqual(memberCompare.statusCode, 404, 'Member gets 404 on compareRevisions');

      const memberRollback = await h.contentService.rollbackToRevisionAsync(
        h.member,
        contentId,
        olderRevId,
      );
      assertEqual(memberRollback.statusCode, 404, 'Member gets 404 on rollback');

      // RBAC: Staff without content.manage -> 403 FORBIDDEN + WARN log
      const warnsBefore = h.logger.getLogs().filter((e) => e.level === 'WARN').length;
      const staffList = await h.revisionService.listRevisionsForContentAsync(
        h.unauthorizedStaff,
        contentId,
      );
      assertEqual(staffList.statusCode, 403, 'Unauthorized Staff gets 403 on listRevisions');
      const staffRollback = await h.contentService.rollbackToRevisionAsync(
        h.unauthorizedStaff,
        contentId,
        olderRevId,
      );
      assertEqual(staffRollback.statusCode, 403, 'Unauthorized Staff gets 403 on rollback');
      const warnsAfter = h.logger.getLogs().filter((e) => e.level === 'WARN').length;
      assert(
        warnsAfter >= warnsBefore + 2,
        'Unauthorized Staff attempts must emit WARN security logs',
      );

      // RBAC: Authorized Staff with content.manage -> 200 OK
      const authStaffList = await h.revisionService.listRevisionsForContentAsync(
        h.authorizedStaff,
        contentId,
      );
      assert(authStaffList.ok && authStaffList.statusCode === 200, 'Authorized Staff gets 200');
    },
  },
];
