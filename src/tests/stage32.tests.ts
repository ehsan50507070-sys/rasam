import type { IClock } from '../core/abstractions/IClock';
import type { IAdminRepository } from '../core/abstractions/adminRepository';
import type { IContentRepository } from '../core/abstractions/contentRepository';
import type {
  DataStoreHealthProbe,
  DataStoreKey,
  DataStoreMetadata,
  IDataStore,
  MetaRecord,
} from '../core/abstractions/IDataStore';
import type { ITaxonomyRepository } from '../core/abstractions/taxonomyRepository';
import type { AppUser, UserRole } from '../core/domain/auth';
import {
  ContentStatus,
  type ContentFile,
  type ContentItem,
  type ContentPerson,
  type ContentSource,
  type ContentTag,
  type ContentTopic,
} from '../core/domain/content';
import type { PermissionKey, StaffPermission } from '../core/domain/permissions';
import type { FeatureFlag, SiteSetting } from '../core/domain/settings';
import type {
  AgeGroup,
  ImpactLevel,
  Person,
  Tag,
  Topic,
} from '../core/domain/taxonomy';
import { CollectionService } from '../core/services/collectionService';
import { PermissionPolicyService } from '../core/services/permissionPolicyService';
import { SearchNormalizer } from '../core/services/searchNormalizer';
import { SystemClock } from '../infrastructure/clock/SystemClock';
import { envConfig } from '../infrastructure/config/envConfig';
import { IndexedDbCollectionRepository } from '../infrastructure/data/IndexedDbCollectionRepository';
import { IndexedDbDataStore } from '../infrastructure/data/IndexedDbDataStore';
import {
  STAGE32_OBJECT_STORES,
  STORE_NAMES,
} from '../infrastructure/data/migrations';
import { AppLogger } from '../infrastructure/logging/AppLogger';
import { assert, assertEqual, type UnitTestCase } from './testRunner';

class Stage32FakeClock implements IClock {
  private iso: string;
  private readonly inner = new SystemClock();

  constructor(initialIso = '2026-12-10T10:00:00.000Z') {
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

class MemoryStage32DataStore implements IDataStore {
  private readonly meta = new Map<string, MetaRecord>();
  private readonly tables = new Map<string, Map<string, unknown>>();
  private readonly autoIds = new Map<string, number>();

  private getTable(storeName: string): Map<string, unknown> {
    let table = this.tables.get(storeName);
    if (!table) {
      table = new Map<string, unknown>();
      this.tables.set(storeName, table);
    }
    return table;
  }

  private resolveKeyPath(storeName: string): string {
    if (storeName === STORE_NAMES.COLLECTION_PROGRESS) {
      return 'key';
    }
    return 'id';
  }

  private stringifyKey(key: DataStoreKey): string {
    return Array.isArray(key) ? key.join('|') : String(key);
  }

  public getMetadata(): DataStoreMetadata {
    return {
      databaseName: 'MemoryStage32DB',
      databaseVersion: envConfig.databaseVersion,
      metaStoreName: STORE_NAMES.META,
    };
  }

  public async connect(): Promise<void> {}
  public close(): void {}
  public async getObjectStoreNames(): Promise<string[]> {
    return [STORE_NAMES.META, ...STAGE32_OBJECT_STORES];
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
    return Array.from(this.getTable(storeName).values()) as T[];
  }
  public async getByKey<T>(
    storeName: string,
    key: DataStoreKey,
  ): Promise<T | null> {
    return (this.getTable(storeName).get(this.stringifyKey(key)) as T) ?? null;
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
    return rows.filter((row) => row[field] === indexValue) as unknown as T[];
  }
  public async putRecord<T>(storeName: string, record: T): Promise<void> {
    const rec = record as Record<string, unknown>;
    const kp = this.resolveKeyPath(storeName);
    this.getTable(storeName).set(String(rec[kp]), record);
  }
  public async addRecordWithAutoId<T extends object>(
    storeName: string,
    record: T,
  ): Promise<number> {
    const nextId = (this.autoIds.get(storeName) ?? 0) + 1;
    this.autoIds.set(storeName, nextId);
    const withId = { ...record, id: nextId };
    this.getTable(storeName).set(String(nextId), withId);
    return nextId;
  }
  public async deleteByKey(storeName: string, key: DataStoreKey): Promise<void> {
    this.getTable(storeName).delete(this.stringifyKey(key));
  }
  public async count(storeName: string): Promise<number> {
    return this.getTable(storeName).size;
  }
  public async clearStore(storeName: string): Promise<void> {
    this.getTable(storeName).clear();
  }
}

class MemoryStage32AdminRepo implements IAdminRepository {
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
  public async getStaffPermissionsByUserId(
    userId: number,
  ): Promise<StaffPermission[]> {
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
  public async deleteSessionsByUserId(): Promise<void> {}
  public async getAllSiteSettings(): Promise<SiteSetting[]> {
    return [];
  }
  public async getSiteSettingByKey(): Promise<SiteSetting | null> {
    return null;
  }
  public async upsertSiteSettings(): Promise<void> {}
  public async getAllFeatureFlags(): Promise<FeatureFlag[]> {
    return [];
  }
  public async upsertFeatureFlag(): Promise<void> {}
  public async getActiveAgeGroups(): Promise<AgeGroup[]> {
    return [];
  }
}

class MemoryStage32TaxonomyRepo implements ITaxonomyRepository {
  private readonly ageGroups: AgeGroup[] = [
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

  public async getAllTopics(): Promise<Topic[]> {
    return [];
  }
  public async getTopicById(): Promise<Topic | null> {
    return null;
  }
  public async createTopic(topic: Omit<Topic, 'id'>): Promise<Topic> {
    return { ...topic, id: 1 };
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
  public async createImpactLevel(
    level: Omit<ImpactLevel, 'id'>,
  ): Promise<ImpactLevel> {
    return { ...level, id: 1 };
  }
  public async updateImpactLevel(): Promise<void> {}
  public async deleteImpactLevel(): Promise<void> {}
  public async getAllAgeGroups(): Promise<AgeGroup[]> {
    return [...this.ageGroups];
  }
  public async getAgeGroupById(id: number): Promise<AgeGroup | null> {
    return this.ageGroups.find((g) => g.id === id) ?? null;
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
  public async createContentItem(
    item: Omit<ContentItem, 'id'>,
  ): Promise<ContentItem> {
    return { ...item, id: 1 };
  }
  public async linkContentTopic(): Promise<void> {}
}

class MemoryStage32ContentRepo implements IContentRepository {
  private readonly items: ContentItem[] = [];
  private readonly ageLinks: Array<{ contentId: number; ageGroupId: number }> = [];
  private nextId = 100;

  public seedContent(
    partial: Partial<ContentItem> & { title: string; slug: string },
    ageGroupIds: number[] = [],
  ): ContentItem {
    const id = partial.id ?? ++this.nextId;
    const item: ContentItem = {
      id,
      title: partial.title,
      slug: partial.slug,
      summary: partial.summary ?? 'خلاصه تست',
      body: partial.body ?? '<p>متن نمونه</p>',
      format: partial.format ?? 'Article',
      impactLevelId: null,
      status: partial.status ?? ContentStatus.Published,
      publishedAt: partial.publishedAt ?? '2026-12-01T10:00:00.000Z',
      readWatchMinutes: partial.readWatchMinutes ?? 10,
      thumbnailKey: null,
      isFeatured: false,
      languageCode: 'fa',
      searchText: partial.title,
      viewCount: 0,
      downloadCount: 0,
      likeCount: 0,
      createdById: 1,
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    };
    this.items.push(item);
    for (const agId of ageGroupIds) {
      this.ageLinks.push({ contentId: id, ageGroupId: agId });
    }
    return item;
  }

  public async getAllContentItems(): Promise<ContentItem[]> {
    return [...this.items];
  }
  public async getContentItemById(id: number): Promise<ContentItem | null> {
    return this.items.find((i) => i.id === id) ?? null;
  }
  public async getContentItemBySlug(slug: string): Promise<ContentItem | null> {
    return this.items.find((i) => i.slug === slug) ?? null;
  }
  public async createContentItem(
    item: Omit<ContentItem, 'id'>,
  ): Promise<ContentItem> {
    const created = { ...item, id: ++this.nextId };
    this.items.push(created);
    return created;
  }
  public async updateContentItem(item: ContentItem): Promise<void> {
    const idx = this.items.findIndex((i) => i.id === item.id);
    if (idx !== -1) {
      this.items[idx] = item;
    }
  }
  public async getSourcesByContentId(): Promise<ContentSource[]> {
    return [];
  }
  public async getAllSources(): Promise<ContentSource[]> {
    return [];
  }
  public async replaceSources(): Promise<ContentSource[]> {
    return [];
  }
  public async getFilesByContentId(): Promise<ContentFile[]> {
    return [];
  }
  public async getAllFiles(): Promise<ContentFile[]> {
    return [];
  }
  public async replaceFiles(): Promise<ContentFile[]> {
    return [];
  }
  public async getTopicIdsByContentId(): Promise<number[]> {
    return [];
  }
  public async getAllContentTopics(): Promise<ContentTopic[]> {
    return [];
  }
  public async replaceContentTopics(): Promise<void> {}
  public async getTagIdsByContentId(): Promise<number[]> {
    return [];
  }
  public async getAllContentTags(): Promise<ContentTag[]> {
    return [];
  }
  public async replaceContentTags(): Promise<void> {}
  public async getPersonIdsByContentId(): Promise<number[]> {
    return [];
  }
  public async getAllContentPersons(): Promise<ContentPerson[]> {
    return [];
  }
  public async replaceContentPersons(): Promise<void> {}
  public async getAgeGroupIdsByContentId(contentId: number): Promise<number[]> {
    return this.ageLinks
      .filter((l) => l.contentId === contentId)
      .map((l) => l.ageGroupId);
  }
  public async getAllContentAgeGroups(): Promise<
    Array<{ contentId: number; ageGroupId: number }>
  > {
    return [...this.ageLinks];
  }
  public async replaceContentAgeGroups(): Promise<void> {}
  public async userExists(): Promise<boolean> {
    return true;
  }
}

function makeUser(id: number, role: UserRole, displayName: string): AppUser {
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

function createHarness() {
  const clock = new Stage32FakeClock();
  const storageKey = `meraj_test_s32_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const logger = new AppLogger(clock, storageKey, 100);
  const dataStore = new MemoryStage32DataStore();
  const collectionRepo = new IndexedDbCollectionRepository(dataStore);
  const contentRepo = new MemoryStage32ContentRepo();
  const taxonomyRepo = new MemoryStage32TaxonomyRepo();
  const adminRepo = new MemoryStage32AdminRepo();
  const policyService = new PermissionPolicyService(adminRepo, logger);
  const searchNormalizer = new SearchNormalizer();

  const superAdmin = makeUser(1, 'SuperAdmin', 'مدیرکل تست');
  const staffWithContent = makeUser(2, 'Staff', 'همکار محتوا');
  const staffWithoutContent = makeUser(3, 'Staff', 'همکار بدون مجوز');
  const member = makeUser(4, 'Member', 'عضو عادی');

  adminRepo.setStaffPerms(staffWithContent.id, ['content.manage']);
  adminRepo.setStaffPerms(staffWithoutContent.id, ['dashboard.view']);

  const collectionService = new CollectionService({
    collectionRepository: collectionRepo,
    contentRepository: contentRepo,
    taxonomyRepository: taxonomyRepo,
    policyService,
    searchNormalizer,
    clock,
    logger,
  });

  return {
    clock,
    logger,
    dataStore,
    collectionRepo,
    contentRepo,
    taxonomyRepo,
    adminRepo,
    collectionService,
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

export const stage32Tests: readonly UnitTestCase[] = [
  {
    id: 'stage32-idb-v22-migration-and-config',
    nameKey: 'tests.stage32.idbV22MigrationAndStageConfig.name',
    descriptionKey: 'tests.stage32.idbV22MigrationAndStageConfig.desc',
    run: async () => {
      assert(
        envConfig.stageNumber >= 32,
        'envConfig.stageNumber must be >= 32',
      );
      assert(
        envConfig.databaseVersion >= 22,
        'envConfig.databaseVersion must be >= 22',
      );
      assertEqual(
        STAGE32_OBJECT_STORES.length,
        3,
        'STAGE32_OBJECT_STORES must contain exactly 3 stores',
      );

      if (typeof window !== 'undefined' && window.indexedDB) {
        const testDbName = `MerajStage32MigrationTest_${Date.now()}`;
        const store = new IndexedDbDataStore(
          testDbName,
          envConfig.databaseVersion,
          STORE_NAMES.META,
        );
        try {
          await store.connect();
          const names = await store.getObjectStoreNames();
          assert(
            names.includes(STORE_NAMES.COLLECTIONS),
            'IndexedDB v22 must include collections store',
          );
          assert(
            names.includes(STORE_NAMES.COLLECTION_ITEMS),
            'IndexedDB v22 must include collectionItems store',
          );
          assert(
            names.includes(STORE_NAMES.COLLECTION_PROGRESS),
            'IndexedDB v22 must include collectionProgress store',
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
    id: 'stage32-admin-rbac-and-content-reuse',
    nameKey: 'tests.stage32.adminRbacAndContentReuse.name',
    descriptionKey: 'tests.stage32.adminRbacAndContentReuse.desc',
    run: async () => {
      const h = createHarness();
      try {
        const item1 = h.contentRepo.seedContent({
          title: 'مقدمه تفکر نقاد',
          slug: 'intro-critical-thinking',
          readWatchMinutes: 12,
        });
        const item2 = h.contentRepo.seedContent({
          title: 'تحلیل پیام رسانه‌ای',
          slug: 'media-message-analysis',
          readWatchMinutes: 15,
        });

        // 404 for Guest and Member
        const guestRes = await h.collectionService.listAdminCollectionsAsync(null);
        assertEqual(guestRes.statusCode, 404, 'Guest must receive 404');

        const memberRes = await h.collectionService.saveCollectionAsync(h.member, {
          title: 'تست عضو',
          summary: 'خلاصه',
          kind: 'Dossier',
          status: ContentStatus.Draft,
        });
        assertEqual(memberRes.statusCode, 404, 'Member must receive 404');

        // 403 + WARN log for unauthorized Staff
        const deniedRes = await h.collectionService.saveCollectionAsync(
          h.staffWithoutContent,
          {
            title: 'تست همکار بدون مجوز',
            summary: 'خلاصه',
            kind: 'Course',
            status: ContentStatus.Draft,
          },
        );
        assertEqual(
          deniedRes.statusCode,
          403,
          'Staff without content.manage must receive 403',
        );
        assert(
          h.logger.getLogs().some((entry) => entry.level === 'WARN'),
          '403 denial must write a WARN log',
        );

        // Publish validation rejects publishing with 0 published items
        const emptyPublish = await h.collectionService.saveCollectionAsync(
          h.staffWithContent,
          {
            title: 'دوره بدون محتوا',
            summary: 'خلاصه',
            kind: 'Course',
            status: ContentStatus.Published,
            items: [],
          },
        );
        assertEqual(
          emptyPublish.statusCode,
          400,
          'Publishing without items must fail with 400',
        );
        assertEqual(
          emptyPublish.ok ? '' : emptyPublish.errorCode,
          'PUBLISH_REQUIRES_ITEM',
          'Error code must be PUBLISH_REQUIRES_ITEM',
        );

        // Create two collections sharing item1 cleanly without duplicating content
        const colA = await h.collectionService.saveCollectionAsync(
          h.staffWithContent,
          {
            title: 'دوره اول تفکر',
            summary: 'مسیر یادگیری اول',
            editorialIntro: '<p>مقدمه امن</p><script>alert(1)</script>',
            kind: 'Course',
            status: ContentStatus.Published,
            items: [
              {
                contentId: item2.id,
                sectionTitle: 'فصل اول',
                stepNote: 'گام اول',
              },
              {
                contentId: item1.id,
                sectionTitle: 'فصل دوم',
                stepNote: 'گام دوم',
              },
              // Duplicate contentId must be deduplicated cleanly
              {
                contentId: item2.id,
                sectionTitle: 'تکراری',
              },
            ],
          },
        );
        assert(colA.ok, 'Staff with content.manage must create Course A');
        assertEqual(
          colA.items.length,
          2,
          'Duplicate contentId within same collection must be deduplicated',
        );
        assertEqual(
          colA.items[0].contentId,
          item2.id,
          'Step 1 must preserve exact sortOrder',
        );
        assertEqual(
          colA.items[1].sortOrder,
          2,
          'Step 2 must receive sequential sortOrder 2',
        );
        assert(
          !(colA.collection.editorialIntro ?? '').includes('<script'),
          'editorialIntro must sanitize dangerous script tags',
        );

        const colB = await h.collectionService.saveCollectionAsync(h.superAdmin, {
          title: 'پرونده دوم رسانه',
          summary: 'پرونده تحریریه مشترک',
          kind: 'Dossier',
          status: ContentStatus.Published,
          items: [{ contentId: item1.id, stepNote: 'استفاده مجدد در پرونده دوم' }],
        });
        assert(colB.ok, 'SuperAdmin must create Dossier B reusing item1');

        const memberships =
          await h.collectionService.getCollectionsContainingContentAsync(
            item1.id,
            null,
          );
        assertEqual(
          memberships.length,
          2,
          'Shared ContentItem must appear in both collections without duplicating content',
        );
      } finally {
        h.cleanup();
      }
    },
  },
  {
    id: 'stage32-child-safety-collection-and-inner-items',
    nameKey: 'tests.stage32.childSafetyCollectionAndInnerItems.name',
    descriptionKey: 'tests.stage32.childSafetyCollectionAndInnerItems.desc',
    run: async () => {
      const h = createHarness();
      try {
        const childAge = await h.taxonomyRepo.getAgeGroupById(1);
        const adultAge = await h.taxonomyRepo.getAgeGroupById(4);
        assert(childAge !== null && adultAge !== null, 'Age groups must exist');

        const childFriendlyItem = h.contentRepo.seedContent(
          {
            title: 'قصه علمی برای کودک',
            slug: 'child-science-story',
            readWatchMinutes: 8,
          },
          [childAge.id],
        );
        const adultOnlyItem = h.contentRepo.seedContent(
          {
            title: 'پژوهش تخصصی بزرگسال',
            slug: 'adult-research-paper',
            readWatchMinutes: 25,
          },
          [adultAge.id],
        );

        // 1. Adult-only collection
        const adultCol = await h.collectionService.saveCollectionAsync(
          h.superAdmin,
          {
            title: 'پرونده ویژه بزرگسالان',
            slug: 'adult-only-dossier',
            summary: 'ویژه پژوهشگران بزرگسال',
            kind: 'Dossier',
            status: ContentStatus.Published,
            ageGroupIds: [adultAge.id],
            items: [{ contentId: adultOnlyItem.id }],
          },
        );
        assert(adultCol.ok, 'Adult-only dossier must save');

        // 2. Universal collection containing 1 child-friendly item + 1 adult-only item
        const universalCol = await h.collectionService.saveCollectionAsync(
          h.superAdmin,
          {
            title: 'مجموعه عمومی علم و دانش',
            slug: 'universal-science-series',
            summary: 'مجموعه‌ای برای همه گروه‌ها',
            kind: 'Series',
            status: ContentStatus.Published,
            ageGroupIds: [],
            items: [
              { contentId: childFriendlyItem.id },
              { contentId: adultOnlyItem.id },
            ],
          },
        );
        assert(universalCol.ok, 'Universal series must save');

        // Child view: adult-only collection hidden; direct slug returns not_found
        const childList =
          await h.collectionService.listPublicCollectionsAsync({
            activeAgeGroup: childAge,
          });
        assertEqual(
          childList.items.length,
          1,
          'Child list must hide non-child collection',
        );
        assertEqual(
          childList.items[0].collection.slug,
          'universal-science-series',
          'Only universal collection must appear for child',
        );
        assertEqual(
          childList.items[0].visibleItemCount,
          1,
          'Universal collection must count only child-allowed inner items for child',
        );

        const blockedDirect =
          await h.collectionService.getPublicCollectionBySlugAsync(
            'adult-only-dossier',
            childAge,
          );
        assertEqual(
          blockedDirect.status,
          'not_found',
          'Direct route to non-child collection must return not_found for child',
        );

        const universalForChild =
          await h.collectionService.getPublicCollectionBySlugAsync(
            'universal-science-series',
            childAge,
          );
        assert(
          universalForChild.status === 'ok',
          'Universal collection must open for child',
        );
        assertEqual(
          universalForChild.data.steps.length,
          1,
          'Adult-only inner item must be strictly hidden inside universal collection for child',
        );
        assertEqual(
          universalForChild.data.steps[0].content.id,
          childFriendlyItem.id,
          'Only child-allowed step must remain visible',
        );

        // Adult view: both collections and both inner items are visible
        const adultList =
          await h.collectionService.listPublicCollectionsAsync({
            activeAgeGroup: adultAge,
          });
        assertEqual(
          adultList.items.length,
          2,
          'Adult must see both collections',
        );

        const universalForAdult =
          await h.collectionService.getPublicCollectionBySlugAsync(
            'universal-science-series',
            adultAge,
          );
        assert(
          universalForAdult.status === 'ok',
          'Universal collection must open for adult',
        );
        assertEqual(
          universalForAdult.data.steps.length,
          2,
          'Adult must see both items inside universal collection',
        );
      } finally {
        h.cleanup();
      }
    },
  },
  {
    id: 'stage32-progress-tracking-and-content-banner-nav',
    nameKey: 'tests.stage32.progressTrackingAndContentBannerNav.name',
    descriptionKey: 'tests.stage32.progressTrackingAndContentBannerNav.desc',
    run: async () => {
      const h = createHarness();
      try {
        const s1 = h.contentRepo.seedContent({
          title: 'گام اول',
          slug: 'step-1',
          readWatchMinutes: 5,
        });
        const s2 = h.contentRepo.seedContent({
          title: 'گام دوم',
          slug: 'step-2',
          readWatchMinutes: 10,
        });
        const s3 = h.contentRepo.seedContent({
          title: 'گام سوم',
          slug: 'step-3',
          readWatchMinutes: 15,
        });

        const saved = await h.collectionService.saveCollectionAsync(h.superAdmin, {
          title: 'مسیر سه‌گام یادگیری',
          slug: 'three-step-course',
          summary: 'تست پیشرفت و ناوبری',
          kind: 'Course',
          status: ContentStatus.Published,
          items: [
            { contentId: s1.id, sectionTitle: 'فصل اول' },
            { contentId: s2.id, sectionTitle: 'فصل اول' },
            { contentId: s3.id, sectionTitle: 'فصل دوم' },
          ],
        });
        assert(saved.ok, 'Course must save');

        const guestActor = 'guest:visitor-abc';
        const userActor = 'user:4';

        // Toggle step 1 complete for guest
        const toggle1 = await h.collectionService.toggleStepCompletedAsync(
          saved.collection.id,
          s1.id,
          guestActor,
        );
        assert(toggle1.ok && toggle1.isCompleted, 'Step 1 must become completed');

        const detailAfter1 =
          await h.collectionService.getPublicCollectionBySlugAsync(
            'three-step-course',
            null,
            guestActor,
          );
        assert(detailAfter1.status === 'ok', 'Detail must load');
        assertEqual(detailAfter1.data.progress.completedCount, 1, '1 step done');
        assertEqual(detailAfter1.data.progress.totalCount, 3, '3 total steps');
        assertEqual(detailAfter1.data.progress.percent, 33, 'Percent must be 33');
        assertEqual(
          detailAfter1.data.progress.nextRecommendedContentId,
          s2.id,
          'Next recommended step must be step 2',
        );
        assertEqual(
          detailAfter1.data.sections.length,
          2,
          'Steps must group into 2 sections',
        );

        // Toggle step 2 for signed-in user (isolated from guest)
        await h.collectionService.toggleStepCompletedAsync(
          saved.collection.id,
          s2.id,
          userActor,
        );

        const bannerOnStep2 =
          await h.collectionService.getCollectionsContainingContentAsync(
            s2.id,
            null,
            userActor,
          );
        assertEqual(
          bannerOnStep2.length,
          1,
          'Step 2 must report 1 parent collection',
        );
        assertEqual(bannerOnStep2[0].currentIndex, 1, 'Zero-based index must be 1');
        assertEqual(bannerOnStep2[0].stepNumber, 2, 'Step number must be 2');
        assertEqual(bannerOnStep2[0].totalSteps, 3, 'Total steps must be 3');
        assertEqual(
          bannerOnStep2[0].prevItem?.contentId,
          s1.id,
          'Prev step must be step 1',
        );
        assertEqual(
          bannerOnStep2[0].nextItem?.contentId,
          s3.id,
          'Next step must be step 3',
        );
        assert(
          bannerOnStep2[0].isCompleted,
          'Banner must reflect user completion state for step 2',
        );

        // Unmark step 1 for guest
        const untoggle1 = await h.collectionService.toggleStepCompletedAsync(
          saved.collection.id,
          s1.id,
          guestActor,
        );
        assert(untoggle1.ok && !untoggle1.isCompleted, 'Step 1 must unmark cleanly');
      } finally {
        h.cleanup();
      }
    },
  },
];
