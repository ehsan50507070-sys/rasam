import type { IAdminRepository } from '../core/abstractions/adminRepository';
import type { IClock } from '../core/abstractions/IClock';
import type { IContentRepository } from '../core/abstractions/contentRepository';
import type {
  ILinkHealthRepository,
  ILinkProbe,
  LinkProbeOptions,
  LinkProbeResult,
} from '../core/abstractions/linkHealthRepository';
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
import type { LinkCheckEntry } from '../core/domain/linkHealth';
import type { StaffPermission } from '../core/domain/permissions';
import { FEATURE_FLAG_KEYS, type FeatureFlag, type SiteSetting } from '../core/domain/settings';
import type { AgeGroup } from '../core/domain/taxonomy';
import { UTF8_BOM } from '../core/services/analyticsCsvService';
import {
  DEFAULT_MAX_CONCURRENCY,
  LinkHealthService,
  extractLinksFromContents,
  type LinkHealthCsvLabels,
} from '../core/services/linkHealthService';
import { PermissionPolicyService } from '../core/services/permissionPolicyService';
import { SystemClock } from '../infrastructure/clock/SystemClock';
import { envConfig } from '../infrastructure/config/envConfig';
import { IndexedDbBackupSnapshotProvider } from '../infrastructure/data/IndexedDbBackupSnapshotProvider';
import type { IndexedDbDataStore } from '../infrastructure/data/IndexedDbDataStore';
import {
  DATABASE_MIGRATIONS,
  STAGE37_OBJECT_STORES,
  STORE_NAMES,
} from '../infrastructure/data/migrations';
import {
  INITIAL_AGE_GROUPS,
  INITIAL_FEATURE_FLAGS,
  INITIAL_SITE_SETTINGS,
} from '../infrastructure/data/seed';
import { AppLogger } from '../infrastructure/logging/AppLogger';
import { assert, assertEqual, type UnitTestCase } from './testRunner';

class Stage37FakeClock implements IClock {
  private readonly inner = new SystemClock();
  private ms = Date.parse('2026-12-10T18:00:00.000Z');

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

class Stage37MemoryAdminRepository implements IAdminRepository {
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

class Stage37MemoryContentRepository implements IContentRepository {
  public items: ContentItem[] = [];
  public sources: ContentSource[] = [];
  public files: ContentFile[] = [];
  public contentTopics: ContentTopic[] = [];
  public contentTags: ContentTag[] = [];
  public contentPersons: ContentPerson[] = [];
  public contentAgeGroups: Array<{ contentId: number; ageGroupId: number }> = [];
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
  public async userExists(): Promise<boolean> {
    return true;
  }
}

class Stage37MemoryLinkHealthRepository implements ILinkHealthRepository {
  public reports: LinkCheckEntry[] = [];
  private nextId = 1;

  public async getAllReports(): Promise<LinkCheckEntry[]> {
    return this.reports.map((r) => ({ ...r }));
  }

  public async getReportById(id: number): Promise<LinkCheckEntry | null> {
    const found = this.reports.find((r) => r.id === id);
    return found ? { ...found } : null;
  }

  public async replaceAllReports(
    entries: Array<Omit<LinkCheckEntry, 'id'>>,
  ): Promise<LinkCheckEntry[]> {
    this.reports = entries.map((entry) => ({
      ...entry,
      id: this.nextId++,
    }));
    return this.reports.map((r) => ({ ...r }));
  }

  public async upsertReport(entry: LinkCheckEntry): Promise<LinkCheckEntry> {
    const idx = this.reports.findIndex((r) => r.id === entry.id);
    if (idx === -1) {
      const created: LinkCheckEntry = {
        ...entry,
        id: entry.id > 0 ? entry.id : this.nextId++,
      };
      this.reports.push(created);
      return { ...created };
    }
    this.reports[idx] = { ...entry };
    return { ...entry };
  }

  public async deleteReportsByContentId(contentId: number): Promise<void> {
    this.reports = this.reports.filter((r) => r.contentId !== contentId);
  }

  public async clearReports(): Promise<void> {
    this.reports = [];
  }
}

function makeUser(
  id: number,
  role: AppUser['role'],
  displayName: string,
): AppUser {
  const now = '2026-12-10T10:00:00.000Z';
  return {
    id,
    displayName,
    email: `${role.toLowerCase()}${id}@meraj.local`,
    normalizedEmail: `${role.toLowerCase()}${id}@meraj.local`,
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
    createdAt: now,
    lastLoginAt: now,
  };
}

function makeContentItem(
  id: number,
  overrides?: Partial<ContentItem>,
): ContentItem {
  const now = '2026-12-10T10:00:00.000Z';
  return {
    id,
    slug: `stage37-content-${id}`,
    title: `محتوای آزمایشی ${id}`,
    summary: 'خلاصه محتوای آموزشی',
    body: '<p>متن نمونه</p>',
    format: 'Article',
    impactLevelId: 1,
    status: ContentStatus.Published,
    publishedAt: now,
    readWatchMinutes: 5,
    thumbnailKey: 'public/thumb.png',
    isFeatured: false,
    languageCode: 'fa',
    searchText: `محتوای آزمایشی ${id}`,
    viewCount: 0,
    downloadCount: 0,
    likeCount: 0,
    createdById: 1,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeSource(
  id: number,
  contentId: number,
  title: string,
  url: string | null,
): ContentSource {
  return {
    id,
    contentId,
    title,
    url,
    note: null,
    sortOrder: id,
  };
}

function makeFile(
  id: number,
  contentId: number,
  storageType: FileStorageType,
  externalUrl: string | null,
  originalFileName = `file-${id}.pdf`,
): ContentFile {
  return {
    id,
    contentId,
    kind: ContentFileKind.Main,
    storageType,
    storageKey: storageType === FileStorageType.Local ? `local-key-${id}` : null,
    externalUrl,
    originalFileName,
    mimeType: 'application/pdf',
    sizeBytes: 1024,
    isDownloadable: true,
    sortOrder: id,
  };
}

export const stage37Tests: UnitTestCase[] = [
  {
    id: 'stage37-idb-v26-and-config',
    nameKey: 'tests.stage37.idbV26AndConfig.name',
    descriptionKey: 'tests.stage37.idbV26AndConfig.desc',
    run: async () => {
      assert(
        envConfig.stageNumber >= 37,
        `envConfig.stageNumber باید >= 37 باشد (مقدار فعلی: ${envConfig.stageNumber}).`,
      );
      assert(
        envConfig.totalStages >= 37,
        `envConfig.totalStages باید >= 37 باشد (مقدار فعلی: ${envConfig.totalStages}).`,
      );
      assert(
        envConfig.databaseVersion >= 26,
        `envConfig.databaseVersion باید >= 26 باشد (مقدار فعلی: ${envConfig.databaseVersion}).`,
      );
      assertEqual(
        FEATURE_FLAG_KEYS.length,
        7,
        'FEATURE_FLAG_KEYS باید دقیقاً ۷ کلید بدون تغییر باقی بماند.',
      );

      assertEqual(
        STORE_NAMES.LINK_CHECK_REPORTS,
        'linkCheckReports',
        'STORE_NAMES.LINK_CHECK_REPORTS باید برابر linkCheckReports باشد.',
      );
      assert(
        STAGE37_OBJECT_STORES.includes(STORE_NAMES.LINK_CHECK_REPORTS),
        'STAGE37_OBJECT_STORES باید شامل linkCheckReports باشد.',
      );

      const migration26 = DATABASE_MIGRATIONS.find((m) => m.version === 26);
      assert(Boolean(migration26), 'مهاجرت نسخه ۲۶ در DATABASE_MIGRATIONS یافت نشد.');

      // Run migration v26 against a lightweight mock IDBDatabase to verify store & 4 indexes
      const createdStores = new Map<string, { keyPath: unknown; autoIncrement: unknown; indexes: string[] }>();
      const fakeDb = {
        objectStoreNames: {
          contains: (name: string) => createdStores.has(name),
        },
        createObjectStore: (name: string, options?: IDBObjectStoreParameters) => {
          const entry = {
            keyPath: options?.keyPath,
            autoIncrement: options?.autoIncrement,
            indexes: [] as string[],
          };
          createdStores.set(name, entry);
          return {
            indexNames: {
              contains: (idxName: string) => entry.indexes.includes(idxName),
            },
            createIndex: (idxName: string) => {
              entry.indexes.push(idxName);
            },
          };
        },
      } as unknown as IDBDatabase;

      migration26!.up(fakeDb, null, 25);

      const reportStore = createdStores.get(STORE_NAMES.LINK_CHECK_REPORTS);
      assert(Boolean(reportStore), 'مهاجرت نسخه ۲۶ باید جدول linkCheckReports را ایجاد کند.');
      assertEqual(reportStore!.keyPath, 'id', 'keyPath جدول linkCheckReports باید id باشد.');
      assertEqual(
        reportStore!.autoIncrement,
        true,
        'autoIncrement جدول linkCheckReports باید true باشد.',
      );
      for (const expectedIdx of ['by_contentId', 'by_status', 'by_origin', 'by_checkedAt']) {
        assert(
          reportStore!.indexes.includes(expectedIdx),
          `ایندکس ${expectedIdx} باید روی linkCheckReports ساخته شود.`,
        );
      }

      // Verify linkCheckReports is excluded from .bak full snapshot export
      const requestedStores: string[] = [];
      const mockDataStore = {
        getMetadata: () => ({ databaseName: 'TestDB', databaseVersion: 26 }),
        getObjectStoreNames: async () => [
          STORE_NAMES.CONTENT_ITEMS,
          STORE_NAMES.LINK_CHECK_REPORTS,
          STORE_NAMES.OFFLINE_PACKS,
        ],
        getAll: async (storeName: string) => {
          requestedStores.push(storeName);
          return [];
        },
      } as unknown as IndexedDbDataStore;

      const snapshotProvider = new IndexedDbBackupSnapshotProvider(mockDataStore);
      const snapshot = await snapshotProvider.exportFullSnapshotAsync();
      assert(
        !requestedStores.includes(STORE_NAMES.LINK_CHECK_REPORTS),
        'linkCheckReports نباید هنگام خروجی پشتیبان .bak خوانده شود.',
      );
      assert(
        !(STORE_NAMES.LINK_CHECK_REPORTS in snapshot.tables),
        'linkCheckReports نباید در snapshot.tables فایل پشتیبان .bak وجود داشته باشد.',
      );
    },
  },
  {
    id: 'stage37-link-extraction-and-filtering',
    nameKey: 'tests.stage37.linkExtractionAndFiltering.name',
    descriptionKey: 'tests.stage37.linkExtractionAndFiltering.desc',
    run: async () => {
      const publishedItem = makeContentItem(10, {
        title: 'مقاله منتشرشده درباره تاریخ علم',
        status: ContentStatus.Published,
        body: [
          '<p>لینک معتبر اول: <a href="https://example.org/science">مرجع علم</a></p>',
          '<p>لینک تکراری در متن: <a href="https://example.org/science">تکرار</a></p>',
          '<p>لینک‌های داخلی و غیر وب که باید نادیده گرفته شوند:',
          '<a href="#/content/sample">داخلی هش</a>',
          '<a href="/about">نسبی اسلش</a>',
          '<a href="./guide">نسبی نقطه</a>',
          '<a href="../parent">نسبی والد</a>',
          '<a href="mailto:info@example.org">ایمیل</a>',
          '<a href="tel:+9821000000">تلفن</a>',
          '<a href="javascript:alert(1)">لینک نامعتبر</a>',
          '</p>',
        ].join('\n'),
      });

      const draftItem = makeContentItem(11, {
        title: 'مقاله پیش‌نویس',
        status: ContentStatus.Draft,
        body: '<p><a href="https://draft.example.org/doc">پیش‌نویس</a></p>',
      });

      const sources: ContentSource[] = [
        makeSource(1, 10, 'منبع اصلی', 'https://source.example.org/book'),
        makeSource(2, 10, 'منبع تکراری', 'https://source.example.org/book'),
        makeSource(3, 10, 'منبع بدون لینک', null),
        makeSource(4, 11, 'منبع پیش‌نویس', 'https://draft.example.org/source'),
      ];

      const files: ContentFile[] = [
        makeFile(
          1,
          10,
          FileStorageType.External,
          'https://cdn.example.org/report.pdf',
          'report.pdf',
        ),
        makeFile(2, 10, FileStorageType.Local, null, 'local-only.pdf'),
        makeFile(
          3,
          11,
          FileStorageType.External,
          'https://draft.example.org/file.mp4',
          'draft.mp4',
        ),
      ];

      const publishedOnlyLinks = extractLinksFromContents(
        [publishedItem, draftItem],
        sources,
        files,
        { publishedOnly: true },
      );

      // Should only include item 10: 1 source + 1 external file + 2 body anchors (https + javascript:)
      assertEqual(
        publishedOnlyLinks.length,
        4,
        'در حالت publishedOnly باید دقیقاً ۴ لینک یکتا از محتوای منتشرشده استخراج شود.',
      );
      assert(
        publishedOnlyLinks.every((l) => l.contentId === 10),
        'در حالت publishedOnly نباید لینکی از محتوای پیش‌نویس استخراج شود.',
      );
      assert(
        publishedOnlyLinks.some(
          (l) => l.origin === 'source' && l.rawUrl === 'https://source.example.org/book',
        ),
        'لینک منبع (source) باید استخراج شده باشد.',
      );
      assert(
        publishedOnlyLinks.some(
          (l) => l.origin === 'external_file' && l.rawUrl === 'https://cdn.example.org/report.pdf',
        ),
        'لینک فایل خارجی (external_file) باید استخراج شده باشد.',
      );
      assert(
        publishedOnlyLinks.some(
          (l) => l.origin === 'body_anchor' && l.rawUrl === 'https://example.org/science',
        ),
        'لینک معتبر داخل متن باید استخراج شده باشد.',
      );
      assert(
        publishedOnlyLinks.some(
          (l) => l.origin === 'body_anchor' && l.rawUrl === 'javascript:alert(1)',
        ),
        'لینک غیر-http مانند javascript: باید برای علامت‌گذاری به عنوان invalid استخراج شود.',
      );
      assert(
        !publishedOnlyLinks.some(
          (l) =>
            l.rawUrl.startsWith('#') ||
            l.rawUrl.startsWith('/') ||
            l.rawUrl.startsWith('./') ||
            l.rawUrl.startsWith('../') ||
            l.rawUrl.startsWith('mailto:') ||
            l.rawUrl.startsWith('tel:'),
        ),
        'لینک‌های داخلی (#، /، ./، ../) و mailto/tel باید نادیده گرفته شوند.',
      );

      // All-contents scope should include draft item links as well (4 + 3 = 7)
      const allLinks = extractLinksFromContents([publishedItem, draftItem], sources, files, {
        publishedOnly: false,
      });
      assertEqual(
        allLinks.length,
        7,
        'در حالت همه محتواها باید ۷ لینک یکتا از محتوای منتشرشده و پیش‌نویس استخراج شود.',
      );
    },
  },
  {
    id: 'stage37-scan-concurrency-recheck-and-csv',
    nameKey: 'tests.stage37.scanConcurrencyRecheckAndCsv.name',
    descriptionKey: 'tests.stage37.scanConcurrencyRecheckAndCsv.desc',
    run: async () => {
      const clock = new Stage37FakeClock();
      const logger = new AppLogger(clock, `stage37_scan_test_${Math.random()}`);
      const adminRepo = new Stage37MemoryAdminRepository();
      const contentRepo = new Stage37MemoryContentRepository();
      const linkHealthRepo = new Stage37MemoryLinkHealthRepository();
      const policyService = new PermissionPolicyService(adminRepo, logger);

      const superAdmin = makeUser(1, 'SuperAdmin', 'مدیر ارشد');
      adminRepo.users.push(superAdmin);

      // Create 9 links across 2 items, including a duplicate URL and a formula-injection title
      contentRepo.items.push(
        makeContentItem(1, {
          title: '=HYPERLINK("https://evil.example","کلیک")',
          body: [
            '<a href="https://ok1.example.org">OK 1</a>',
            '<a href="https://ok2.example.org">OK 2</a>',
            '<a href="https://shared.example.org/doc">Shared 1</a>',
            '<a href="https://broken.example.org/404">Broken 404</a>',
            '<a href="https://timeout.example.org/slow">Slow</a>',
            '<a href="https://opaque.example.org/cors">Opaque</a>',
            '<a href="ftp://invalid.example.org/file">Invalid Protocol</a>',
          ].join(' '),
        }),
        makeContentItem(2, {
          title: 'محتوای دوم با لینک مشترک',
          body: '<a href="https://shared.example.org/doc">Shared 2</a>',
        }),
      );
      contentRepo.sources.push(makeSource(1, 2, 'منبع سوم', 'https://ok3.example.org/ref'));

      let activeCount = 0;
      let peakActive = 0;
      const probeCounts = new Map<string, number>();
      let brokenNowFixed = false;

      const mockProbe: ILinkProbe = {
        probeUrlAsync: async (
          url: string,
          _options?: LinkProbeOptions,
        ): Promise<LinkProbeResult> => {
          activeCount += 1;
          if (activeCount > peakActive) {
            peakActive = activeCount;
          }
          probeCounts.set(url, (probeCounts.get(url) ?? 0) + 1);

          // Short async yield so multiple workers genuinely overlap
          await new Promise((resolve) => setTimeout(resolve, 15));
          activeCount -= 1;

          if (url.includes('broken.example.org')) {
            if (brokenNowFixed) {
              return { status: 'ok', httpStatus: 200, latencyMs: 42, errorMessage: null };
            }
            return { status: 'broken', httpStatus: 404, latencyMs: 55, errorMessage: 'HTTP_404' };
          }
          if (url.includes('timeout.example.org')) {
            return { status: 'timeout', httpStatus: null, latencyMs: 8000, errorMessage: 'TIMEOUT' };
          }
          if (url.includes('opaque.example.org')) {
            return {
              status: 'cors_opaque',
              httpStatus: null,
              latencyMs: 90,
              errorMessage: 'CORS_OPAQUE',
            };
          }
          return { status: 'ok', httpStatus: 200, latencyMs: 30, errorMessage: null };
        },
      };

      const service = new LinkHealthService(
        contentRepo,
        linkHealthRepo,
        mockProbe,
        policyService,
        clock,
        logger,
      );

      const scanRes = await service.runFullLinkScanAsync(superAdmin, {
        publishedOnly: true,
        maxConcurrency: 10, // Should still be clamped to DEFAULT_MAX_CONCURRENCY (4)
      });

      assert(scanRes.ok && Boolean(scanRes.data), 'پایش لینک‌ها باید با موفقیت کامل شود.');
      assertEqual(scanRes.data!.cancelled, false, 'پایش نباید لغو شده باشد.');
      assertEqual(scanRes.data!.entries.length, 9, 'باید ۹ رکورد لینک ذخیره شود.');

      // Bounded concurrency <= 4
      assert(
        peakActive >= 1 && peakActive <= DEFAULT_MAX_CONCURRENCY,
        `سقف همزمانی باید حداکثر ${DEFAULT_MAX_CONCURRENCY} باشد (مقدار مشاهده‌شده: ${peakActive}).`,
      );

      // Per-scan URL dedup cache: shared.example.org/doc appears in 2 contents, probed once
      assertEqual(
        probeCounts.get('https://shared.example.org/doc') ?? 0,
        1,
        'نشانی تکراری بین دو محتوا باید فقط یک بار در هر اسکن بررسی شود.',
      );

      // All 5 statuses represented in summary
      const summary = scanRes.data!.summary;
      assertEqual(summary.totalChecked, 9, 'جمع کل لینک‌ها باید ۹ باشد.');
      assertEqual(summary.okCount, 5, 'تعداد لینک سالم باید ۵ باشد.');
      assertEqual(summary.brokenCount, 1, 'تعداد لینک شکسته باید ۱ باشد.');
      assertEqual(summary.timeoutCount, 1, 'تعداد لینک timeout باید ۱ باشد.');
      assertEqual(summary.corsOpaqueCount, 1, 'تعداد لینک cors_opaque باید ۱ باشد.');
      assertEqual(summary.invalidCount, 1, 'تعداد لینک invalid باید ۱ باشد.');
      assertEqual(summary.isStale, false, 'بلافاصله پس از اسکن، isStale باید false باشد.');

      // Default severity sort: broken -> invalid -> timeout -> cors_opaque -> ok
      assertEqual(scanRes.data!.entries[0].status, 'broken', 'اولین ردیف باید broken باشد.');
      assertEqual(scanRes.data!.entries[1].status, 'invalid', 'دومین ردیف باید invalid باشد.');
      assertEqual(scanRes.data!.entries[2].status, 'timeout', 'سومین ردیف باید timeout باشد.');
      assertEqual(
        scanRes.data!.entries[3].status,
        'cors_opaque',
        'چهارمین ردیف باید cors_opaque باشد.',
      );

      // Recheck single link: fix broken -> ok and confirm persistence + refreshed summary
      const brokenEntry = scanRes.data!.entries[0];
      brokenNowFixed = true;
      clock.tick(5000);

      const recheckRes = await service.recheckSingleLinkAsync(superAdmin, brokenEntry.id);
      assert(recheckRes.ok && Boolean(recheckRes.data), 'بررسی مجدد لینک تکی باید موفق باشد.');
      assertEqual(recheckRes.data!.entry.status, 'ok', 'وضعیت لینک پس از بررسی مجدد باید ok شود.');
      assertEqual(recheckRes.data!.summary.brokenCount, 0, 'تعداد لینک‌های شکسته باید به ۰ برسد.');
      assertEqual(recheckRes.data!.summary.okCount, 6, 'تعداد لینک‌های سالم باید به ۶ برسد.');

      const persistedAfterRecheck = await linkHealthRepo.getReportById(brokenEntry.id);
      assertEqual(
        persistedAfterRecheck?.status,
        'ok',
        'وضعیت به‌روزرسانی‌شده باید در مخزن ذخیره شده باشد.',
      );

      // Verify formula-safe UTF-8 BOM CSV export
      const csvLabels: LinkHealthCsvLabels = {
        colStatus: 'Status',
        colHttpStatus: 'HTTP Status',
        colLatencyMs: 'Latency',
        colContentTitle: 'Content',
        colOrigin: 'Origin',
        colLabel: 'Label',
        colUrl: 'URL',
        colError: 'Error',
        colCheckedAt: 'Checked At',
        statusLabels: {
          ok: 'Healthy',
          broken: 'Broken',
          timeout: 'Timeout',
          cors_opaque: 'CORS',
          invalid: 'Invalid',
        },
        originLabels: {
          source: 'Source',
          external_file: 'External File',
          body_anchor: 'Body Link',
        },
      };

      const latestRes = await service.getLatestReportAsync(superAdmin);
      assert(latestRes.ok && Boolean(latestRes.data), 'خواندن آخرین گزارش باید موفق باشد.');
      const csv = service.buildReportCsv(latestRes.data!.entries, csvLabels);
      assert(csv.startsWith(UTF8_BOM), 'خروجی CSV باید با UTF8_BOM شروع شود.');
      assert(
        csv.includes(`"'=HYPERLINK(""https://evil.example"",""کلیک"")"`),
        'سلول شروع‌شده با = در خروجی CSV باید با آپاستروف خنثی (Formula Injection Safe) شود.',
      );
    },
  },
  {
    id: 'stage37-rbac-enforcement',
    nameKey: 'tests.stage37.rbacEnforcement.name',
    descriptionKey: 'tests.stage37.rbacEnforcement.desc',
    run: async () => {
      const clock = new Stage37FakeClock();
      const logger = new AppLogger(clock, `stage37_rbac_test_${Math.random()}`);
      const adminRepo = new Stage37MemoryAdminRepository();
      const contentRepo = new Stage37MemoryContentRepository();
      const linkHealthRepo = new Stage37MemoryLinkHealthRepository();
      const policyService = new PermissionPolicyService(adminRepo, logger);

      const superAdmin = makeUser(1, 'SuperAdmin', 'مدیر ارشد');
      const authorizedStaff = makeUser(2, 'Staff', 'همکار مجاز');
      const unauthorizedStaff = makeUser(3, 'Staff', 'همکار بدون مجوز');
      const member = makeUser(4, 'Member', 'کاربر عادی');

      adminRepo.users.push(superAdmin, authorizedStaff, unauthorizedStaff, member);
      await adminRepo.replaceStaffPermissions(authorizedStaff.id, [
        {
          userId: authorizedStaff.id,
          permissionKey: 'content.manage',
          grantedById: superAdmin.id,
          grantedAt: clock.nowUtcIso(),
        },
      ]);

      contentRepo.items.push(
        makeContentItem(1, {
          body: '<a href="https://valid.example.org">Valid</a>',
        }),
      );

      const okProbe: ILinkProbe = {
        probeUrlAsync: async () => ({
          status: 'ok',
          httpStatus: 200,
          latencyMs: 25,
          errorMessage: null,
        }),
      };

      const service = new LinkHealthService(
        contentRepo,
        linkHealthRepo,
        okProbe,
        policyService,
        clock,
        logger,
      );

      // Guest (null) -> 404
      const guestLatest = await service.getLatestReportAsync(null);
      assertEqual(guestLatest.statusCode, 404, 'کاربر مهمان باید کد ۴۰۴ دریافت کند.');
      const guestScan = await service.runFullLinkScanAsync(null);
      assertEqual(guestScan.statusCode, 404, 'شروع اسکن توسط مهمان باید ۴۰۴ بدهد.');

      // Member -> 404
      const memberLatest = await service.getLatestReportAsync(member);
      assertEqual(memberLatest.statusCode, 404, 'کاربر عضو باید کد ۴۰۴ دریافت کند.');
      const memberRecheck = await service.recheckSingleLinkAsync(member, 1);
      assertEqual(memberRecheck.statusCode, 404, 'بررسی مجدد توسط عضو باید ۴۰۴ بدهد.');

      // Unauthorized Staff -> 403 + WARN log
      const logsBefore = logger.getLogs().filter((l) => l.level === 'WARN').length;
      const unauthLatest = await service.getLatestReportAsync(unauthorizedStaff);
      assertEqual(unauthLatest.statusCode, 403, 'همکار فاقد content.manage باید کد ۴۰۳ بگیرد.');
      const unauthScan = await service.runFullLinkScanAsync(unauthorizedStaff);
      assertEqual(unauthScan.statusCode, 403, 'شروع اسکن توسط همکار فاقد مجوز باید ۴۰۳ بدهد.');
      const unauthRecheck = await service.recheckSingleLinkAsync(unauthorizedStaff, 1);
      assertEqual(unauthRecheck.statusCode, 403, 'بررسی مجدد توسط همکار فاقد مجوز باید ۴۰۳ بدهد.');

      const logsAfter = logger.getLogs().filter((l) => l.level === 'WARN').length;
      assert(
        logsAfter >= logsBefore + 3,
        'رد دسترسی همکار فاقد content.manage باید لاگ WARN ثبت کند.',
      );

      // Authorized Staff -> 200
      const staffScan = await service.runFullLinkScanAsync(authorizedStaff);
      assertEqual(staffScan.statusCode, 200, 'همکار دارای content.manage باید بتواند اسکن اجرا کند.');
      assert(staffScan.ok && staffScan.data!.entries.length === 1, 'اسکن همکار مجاز باید ۱ لینک بیابد.');

      const reportId = staffScan.data!.entries[0].id;
      const staffRecheck = await service.recheckSingleLinkAsync(authorizedStaff, reportId);
      assertEqual(staffRecheck.statusCode, 200, 'همکار مجاز باید بتواند بررسی مجدد انجام دهد.');

      // SuperAdmin -> 200
      const adminLatest = await service.getLatestReportAsync(superAdmin);
      assertEqual(adminLatest.statusCode, 200, 'مدیر ارشد باید کد ۲۰۰ دریافت کند.');
      assertEqual(adminLatest.data!.entries.length, 1, 'گزارش برای مدیر ارشد باید ۱ رکورد داشته باشد.');
    },
  },
];
