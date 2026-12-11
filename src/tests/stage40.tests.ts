import type { IAdminRepository } from '../core/abstractions/adminRepository';
import type { IClock } from '../core/abstractions/IClock';
import type { DataStoreKey, IDataStore, MetaRecord } from '../core/abstractions/IDataStore';
import type { ILogger } from '../core/abstractions/ILogger';
import type { ISurvivalExportRepository } from '../core/abstractions/survivalExportRepository';
import type { AppUser } from '../core/domain/auth';
import {
  ContentStatus,
  type ContentItem,
  type ContentSource,
} from '../core/domain/content';
import type { LogEntry, LogLevel } from '../core/domain/LogEntry';
import type { StaffPermission } from '../core/domain/permissions';
import { FEATURE_FLAG_KEYS, type FeatureFlag, type SiteSetting } from '../core/domain/settings';
import {
  SURVIVAL_EXPORT_IDLE_TTL_MS,
  type SurvivalExportRecord,
} from '../core/domain/survivalExport';
import type { AgeGroup, ImpactLevel, Person, Tag, Topic } from '../core/domain/taxonomy';
import { PermissionPolicyService } from '../core/services/permissionPolicyService';
import { SearchNormalizer } from '../core/services/searchNormalizer';
import { parseSmartImportText } from '../core/services/smartImportParser';
import {
  buildSurvivalContentsCsv,
  buildSurvivalExcelXml,
  buildSurvivalSmartTemplateTxt,
  computeSurvivalCounts,
  type PortableSurvivalDataset,
} from '../core/services/survivalExportSerializer';
import { SurvivalExportService } from '../core/services/survivalExportService';
import { SystemClock } from '../infrastructure/clock/SystemClock';
import { envConfig } from '../infrastructure/config/envConfig';
import { IndexedDbBackupSnapshotProvider } from '../infrastructure/data/IndexedDbBackupSnapshotProvider';
import type { IndexedDbDataStore } from '../infrastructure/data/IndexedDbDataStore';
import {
  DATABASE_MIGRATIONS,
  STAGE40_OBJECT_STORES,
  STORE_NAMES,
} from '../infrastructure/data/migrations';
import {
  INITIAL_AGE_GROUPS,
  INITIAL_FEATURE_FLAGS,
  INITIAL_SITE_SETTINGS,
} from '../infrastructure/data/seed';
import { SurvivalExportScheduler } from '../infrastructure/jobs/SurvivalExportScheduler';
import { STAGE_TEST_LOADERS, loadStageTestsAsync } from './stageTestRegistry';
import { assert, assertEqual, type UnitTestCase } from './testRunner';

const DAY_MS = 24 * 60 * 60 * 1000;

class Stage40FakeClock implements IClock {
  private readonly inner = new SystemClock();
  private ms: number;

  constructor(initialIso = '2026-12-01T08:00:00.000Z') {
    this.ms = Date.parse(initialIso);
  }

  public advanceMs(deltaMs: number): void {
    this.ms += deltaMs;
  }

  public advanceDays(days: number): void {
    this.ms += days * DAY_MS;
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

class Stage40MemoryLogger implements ILogger {
  public entries: LogEntry[] = [];

  public log(level: LogLevel, message: string, details?: Record<string, unknown>): LogEntry {
    const entry: LogEntry = {
      id: `log-${this.entries.length + 1}`,
      level,
      message,
      utcTimestamp: new Date().toISOString(),
      jalaliTimestamp: '',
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
    this.entries = [];
  }
  public formatLogsForExport(): string {
    return this.entries.map((e) => `${e.level}: ${e.message}`).join('\n');
  }
}

class Stage40MemoryDataStore implements IDataStore {
  public readonly stores = new Map<string, unknown[]>();
  public readonly meta = new Map<string, MetaRecord>();

  public setStoreRows(storeName: string, rows: unknown[]): void {
    this.stores.set(storeName, [...rows]);
  }

  public async connect(): Promise<void> {}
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
    return [...((this.stores.get(storeName) ?? []) as T[])];
  }
  public async putRecord<T>(storeName: string, record: T): Promise<void> {
    const arr = this.stores.get(storeName) ?? [];
    arr.push(record);
    this.stores.set(storeName, arr);
  }
  public async deleteByKey(_storeName: string, _key: DataStoreKey): Promise<void> {}
  public async verifyConnection() {
    return {
      connected: true,
      readWriteVerified: true,
      latencyMs: 0,
      metadata: this.getMetadata(),
    };
  }
  public getMetadata() {
    return {
      databaseName: 'Stage40TestDB',
      databaseVersion: envConfig.databaseVersion,
      metaStoreName: '_meta',
    };
  }
}

class Stage40MemorySurvivalRepository implements ISurvivalExportRepository {
  public readonly records = new Map<number, SurvivalExportRecord>();
  public readonly blobs = new Map<number, Uint8Array>();
  private nextId = 1;

  public async listRecordsAsync(): Promise<SurvivalExportRecord[]> {
    return [...this.records.values()]
      .map((r) => ({ ...r, counts: { ...r.counts } }))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id - a.id);
  }

  public async getRecordByIdAsync(exportId: number): Promise<SurvivalExportRecord | null> {
    const found = this.records.get(exportId);
    return found ? { ...found, counts: { ...found.counts } } : null;
  }

  public async createRecordWithBytesAsync(
    record: Omit<SurvivalExportRecord, 'id'>,
    bytes: Uint8Array,
  ): Promise<SurvivalExportRecord> {
    const id = this.nextId++;
    const saved: SurvivalExportRecord = {
      ...record,
      id,
      counts: { ...record.counts },
    };
    this.records.set(id, saved);
    this.blobs.set(id, new Uint8Array(bytes));
    return { ...saved, counts: { ...saved.counts } };
  }

  public async updateRecordAsync(
    record: SurvivalExportRecord,
  ): Promise<SurvivalExportRecord> {
    const saved = { ...record, counts: { ...record.counts } };
    this.records.set(record.id, saved);
    return { ...saved, counts: { ...saved.counts } };
  }

  public async getBytesByExportIdAsync(exportId: number): Promise<Uint8Array | null> {
    const blob = this.blobs.get(exportId);
    return blob ? new Uint8Array(blob) : null;
  }

  public async deleteRecordAndBytesAsync(exportId: number): Promise<void> {
    this.records.delete(exportId);
    this.blobs.delete(exportId);
  }
}

class Stage40MemoryAdminRepository implements IAdminRepository {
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
    if (idx >= 0) this.featureFlags[idx] = { ...flag };
    else this.featureFlags.push({ ...flag });
  }
  public async getAllSiteSettings(): Promise<SiteSetting[]> {
    return [...this.siteSettings];
  }
  public async getSiteSettingByKey(key: string): Promise<SiteSetting | null> {
    return this.siteSettings.find((s) => s.key === key) ?? null;
  }
  public async upsertSiteSettings(settings: SiteSetting[]): Promise<void> {
    for (const setting of settings) {
      const idx = this.siteSettings.findIndex((s) => s.key === setting.key);
      if (idx >= 0) this.siteSettings[idx] = { ...setting };
      else this.siteSettings.push({ ...setting });
    }
  }
  public async getActiveAgeGroups(): Promise<AgeGroup[]> {
    return INITIAL_AGE_GROUPS.map((g, i) => ({ ...g, id: i + 1 })).filter((g) => g.isActive);
  }
}

function makeUser(
  id: number,
  role: AppUser['role'],
  displayName: string,
  extra?: Partial<AppUser>,
): AppUser {
  return {
    id,
    email: `user${id}@private-secret-domain.local`,
    normalizedEmail: `user${id}@private-secret-domain.local`,
    emailConfirmed: true,
    phoneNumber: `091200000${id}`,
    normalizedPhoneNumber: `091200000${id}`,
    phoneNumberConfirmed: true,
    displayName,
    passwordHash: 'SUPER_SECRET_PASSWORD_HASH_DO_NOT_LEAK_998877',
    passwordSalt: 'SUPER_SECRET_SALT_DO_NOT_LEAK_112233',
    role,
    ageGroupId: 2,
    personalizationEnabled: true,
    isActive: true,
    mustChangePassword: false,
    failedLoginCount: 0,
    lockoutEnd: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    lastLoginAt: null,
    ...extra,
  };
}

function createEmptyDataset(): PortableSurvivalDataset {
  return {
    contents: [],
    sources: [],
    files: [],
    contentTopics: [],
    contentTags: [],
    contentPersons: [],
    contentAgeGroups: [],
    topics: [],
    tags: [],
    persons: [],
    ageGroups: [],
    impactLevels: [],
    filmInfos: [],
    bookInfos: [],
    collections: [],
    collectionItems: [],
    translations: [],
    games: [],
    gameAgeGroups: [],
    comments: [],
    contentRequests: [],
    heroSlides: [],
    homeShelves: [],
    staticPages: [],
    announcements: [],
    publicSiteSettings: [],
    featureFlags: [],
    publicUsers: [],
  };
}

export const stage40Tests: UnitTestCase[] = [
  {
    id: 'stage40-migration-v27-and-backup-exclusion',
    nameKey: 'tests.stage40.migrationV27AndBackupExclusion.name',
    descriptionKey: 'tests.stage40.migrationV27AndBackupExclusion.desc',
    run: async () => {
      assert(
        envConfig.stageNumber >= 40,
        `envConfig.stageNumber باید >= 40 باشد (مقدار فعلی: ${envConfig.stageNumber}).`,
      );
      assert(
        envConfig.totalStages >= 40,
        `envConfig.totalStages باید >= 40 باشد (مقدار فعلی: ${envConfig.totalStages}).`,
      );
      assert(
        envConfig.databaseVersion >= 27,
        `envConfig.databaseVersion باید >= 27 باشد (مقدار فعلی: ${envConfig.databaseVersion}).`,
      );
      assertEqual(
        FEATURE_FLAG_KEYS.length,
        7,
        'FEATURE_FLAG_KEYS باید دقیقاً ۷ کلید بدون تغییر باقی بماند.',
      );

      assertEqual(STORE_NAMES.SURVIVAL_EXPORTS, 'survivalExports', 'نام جدول survivalExports باید دقیق باشد.');
      assertEqual(
        STORE_NAMES.SURVIVAL_EXPORT_BLOBS,
        'survivalExportBlobs',
        'نام جدول survivalExportBlobs باید دقیق باشد.',
      );
      assert(
        STAGE40_OBJECT_STORES.includes(STORE_NAMES.SURVIVAL_EXPORTS) &&
          STAGE40_OBJECT_STORES.includes(STORE_NAMES.SURVIVAL_EXPORT_BLOBS),
        'STAGE40_OBJECT_STORES باید هر دو جدول مرحله ۴۰ را شامل شود.',
      );

      const migration27 = DATABASE_MIGRATIONS.find((m) => m.version === 27);
      assert(Boolean(migration27), 'مهاجرت نسخه ۲۷ در DATABASE_MIGRATIONS یافت نشد.');

      const createdStores = new Map<
        string,
        { keyPath: unknown; autoIncrement: unknown; indexes: string[] }
      >();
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

      migration27!.up(fakeDb, null, 26);

      const metaStore = createdStores.get(STORE_NAMES.SURVIVAL_EXPORTS);
      const blobStore = createdStores.get(STORE_NAMES.SURVIVAL_EXPORT_BLOBS);
      assert(Boolean(metaStore), 'مهاجرت نسخه ۲۷ باید جدول survivalExports را بسازد.');
      assert(Boolean(blobStore), 'مهاجرت نسخه ۲۷ باید جدول survivalExportBlobs را بسازد.');
      assertEqual(metaStore!.keyPath, 'id', 'keyPath جدول survivalExports باید id باشد.');
      assertEqual(metaStore!.autoIncrement, true, 'autoIncrement جدول survivalExports باید true باشد.');
      assertEqual(blobStore!.keyPath, 'exportId', 'keyPath جدول survivalExportBlobs باید exportId باشد.');

      for (const idxName of ['by_createdAt', 'by_expiresAt', 'by_trigger', 'by_format']) {
        assert(
          metaStore!.indexes.includes(idxName),
          `ایندکس ${idxName} باید روی survivalExports ایجاد شود.`,
        );
      }

      // Verify exclusion from IndexedDbBackupSnapshotProvider (.bak)
      const requestedStores: string[] = [];
      const mockDataStore = {
        getMetadata: () => ({ databaseName: 'Stage40TestDB', databaseVersion: 27 }),
        getObjectStoreNames: async () => [
          STORE_NAMES.CONTENT_ITEMS,
          STORE_NAMES.SURVIVAL_EXPORTS,
          STORE_NAMES.SURVIVAL_EXPORT_BLOBS,
        ],
        getAll: async (storeName: string) => {
          requestedStores.push(storeName);
          return [];
        },
      } as unknown as IndexedDbDataStore;

      const snapshotProvider = new IndexedDbBackupSnapshotProvider(mockDataStore);
      const snapshot = await snapshotProvider.exportFullSnapshotAsync();
      assert(
        !requestedStores.includes(STORE_NAMES.SURVIVAL_EXPORTS) &&
          !requestedStores.includes(STORE_NAMES.SURVIVAL_EXPORT_BLOBS),
        'جداول survivalExports و survivalExportBlobs نباید هنگام خروجی پشتیبان .bak خوانده شوند.',
      );
      assert(
        !(STORE_NAMES.SURVIVAL_EXPORTS in snapshot.tables) &&
          !(STORE_NAMES.SURVIVAL_EXPORT_BLOBS in snapshot.tables),
        'جداول بقای داده نباید داخل snapshot.tables فایل .bak قرار بگیرند.',
      );

      // Verify stageTestRegistry includes stage 40
      const loaded40 = await loadStageTestsAsync(40);
      assert(
        STAGE_TEST_LOADERS.some((e) => e.stage === 40) && loaded40.length >= 5,
        'stageTestRegistry باید مرحله ۴۰ را با حداقل ۵ تست ثبت کرده باشد.',
      );
    },
  },
  {
    id: 'stage40-excel-xml-hardening-and-redaction',
    nameKey: 'tests.stage40.excelXmlHardeningAndRedaction.name',
    descriptionKey: 'tests.stage40.excelXmlHardeningAndRedaction.desc',
    run: async () => {
      const clock = new Stage40FakeClock('2026-12-01T10:00:00.000Z');
      const logger = new Stage40MemoryLogger();
      const dataStore = new Stage40MemoryDataStore();
      const repo = new Stage40MemorySurvivalRepository();
      const adminRepo = new Stage40MemoryAdminRepository();
      const policy = new PermissionPolicyService(adminRepo, logger);

      const superAdmin = makeUser(1, 'SuperAdmin', 'مدیر سامانه');
      const member = makeUser(2, 'Member', 'عضو نمونه');
      dataStore.setStoreRows(STORE_NAMES.USERS, [superAdmin, member]);
      dataStore.setStoreRows(STORE_NAMES.SITE_SETTINGS, [
        { key: 'Site.Title', value: 'معراج اندیشه' },
        { key: 'S3.SecretAccessKey', value: 'TOP_SECRET_S3_KEY_XYZ_999' },
        { key: 'Download.SigningSecret', value: 'SIGNING_SECRET_ABC_123' },
      ]);

      const longBodyChunk = 'متن پژوهشی بسیار طولانی برای آزمایش تقسیم بدون افت در اکسل. ';
      const veryLongPlainBody = longBodyChunk.repeat(650); // > 35,000 chars
      assert(veryLongPlainBody.length > 35000, 'بدنه آزمایشی باید بیش از ۳۵٬۰۰۰ کاراکتر باشد.');

      const dangerousContent: ContentItem = {
        id: 77,
        title: "=CMD|' /C calc'!A0\u000Bعنوان\u001Fآزمایشی",
        slug: 'hardening-test-77',
        summary: '+1+2 خلاصه آزمایشی',
        body: `<p>${veryLongPlainBody}</p>`,
        format: 'Article',
        impactLevelId: null,
        status: ContentStatus.Published,
        publishedAt: '2026-12-01T09:00:00.000Z',
        readWatchMinutes: 15,
        thumbnailKey: null,
        isFeatured: true,
        languageCode: 'fa',
        searchText: 'test',
        viewCount: 12,
        downloadCount: 3,
        likeCount: 5,
        createdById: 1,
        createdAt: '2026-12-01T08:00:00.000Z',
        updatedAt: '2026-12-01T09:00:00.000Z',
      };
      dataStore.setStoreRows(STORE_NAMES.CONTENT_ITEMS, [dangerousContent]);

      const service = new SurvivalExportService({
        dataStore,
        repository: repo,
        permissionPolicyService: policy,
        clock,
        logger,
      });

      const dataset = await service.collectSafePortableDatasetAsync();
      const xml = buildSurvivalExcelXml(dataset, {
        exportedAtUtc: clock.nowUtcIso(),
        appName: 'معراج اندیشه',
        stageNumber: 40,
        databaseVersion: 27,
        trigger: 'Manual',
        counts: computeSurvivalCounts(dataset),
      });

      // 1. RTL directive present
      assert(
        xml.includes('<x:DisplayRightToLeft/>'),
        'خروجی اکسل باید شامل دستور راست‌به‌چپ <x:DisplayRightToLeft/> باشد.',
      );

      // 2. Illegal XML control chars (\x0B, \x1F) completely stripped
      assert(
        !xml.includes('\u000B') && !xml.includes('\u001F'),
        'کاراکترهای کنترلی غیرمجاز XML (0x0B و 0x1F) باید کاملاً حذف شده باشند.',
      );

      // 3. Formula injection neutralized with leading apostrophe
      assert(
        xml.includes("&apos;=CMD|&apos; /C calc&apos;!A0عنوانآزمایشی") ||
          xml.includes("'=CMD|"),
        'فرمول تزریقی =CMD باید با آپاستروف ابتدایی خنثی شود.',
      );
      assert(
        !xml.includes('<Data ss:Type="String">=CMD'),
        'هیچ سلول اکسل نباید مستقیماً با =CMD شروع شود.',
      );

      // 4. 35,000+ char body split into overflow sheet ادامه_متن_طولانی
      assert(
        xml.includes('<Worksheet ss:Name="ادامه_متن_طولانی">'),
        'متن بالای ۳۲٬۰۰۰ کاراکتر باید شیت ادامه_متن_طولانی را ایجاد کند.',
      );
      assert(
        xml.includes('bodyPlain') && xml.includes('bodyHtml'),
        'شیت ادامه_متن_طولانی باید هر دو فیلد طولانی bodyPlain و bodyHtml را با شناسه رکورد ذخیره کند.',
      );

      // 5. Strict secret & PII redaction in XML and CSV
      const csv = buildSurvivalContentsCsv(dataset);
      for (const forbidden of [
        'SUPER_SECRET_PASSWORD_HASH_DO_NOT_LEAK_998877',
        'SUPER_SECRET_SALT_DO_NOT_LEAK_112233',
        'TOP_SECRET_S3_KEY_XYZ_999',
        'SIGNING_SECRET_ABC_123',
        'user2@private-secret-domain.local',
        '0912000002',
      ]) {
        assert(
          !xml.includes(forbidden) && !csv.includes(forbidden),
          `اطلاعات محرمانه یا PII (${forbidden}) نباید در خروجی اکسل یا CSV وجود داشته باشد!`,
        );
      }
      assert(
        xml.includes('Site.Title'),
        'تنظیمات عمومی بی‌خطر (مانند Site.Title) باید حفظ شوند.',
      );
    },
  },
  {
    id: 'stage40-smart-import-txt-roundtrip',
    nameKey: 'tests.stage40.smartImportTxtRoundTrip.name',
    descriptionKey: 'tests.stage40.smartImportTxtRoundTrip.desc',
    run: async () => {
      const normalizer = new SearchNormalizer();
      const dataset = createEmptyDataset();

      const topics: Topic[] = [
        { id: 1, parentId: null, name: 'تاریخ', slug: 'history', icon: null, sortOrder: 1, isActive: true },
        { id: 2, parentId: 1, name: 'ایران معاصر', slug: 'modern-iran', icon: null, sortOrder: 2, isActive: true },
      ];
      const tags: Tag[] = [
        { id: 10, name: 'پژوهش', slug: 'research' },
        { id: 11, name: 'تاریخ علم', slug: 'science-history' },
      ];
      const persons: Person[] = [
        { id: 20, name: 'دکتر امیری', slug: 'dr-amiri', bio: 'پژوهشگر', photoKey: null },
      ];
      const ageGroups: AgeGroup[] = INITIAL_AGE_GROUPS.map((g, idx) => ({ ...g, id: idx + 1 }));
      const impactLevels: ImpactLevel[] = [
        { id: 1, name: 'عمومی', sortOrder: 1 },
        { id: 2, name: 'تحلیلی', sortOrder: 2 },
      ];

      const item: ContentItem = {
        id: 501,
        title: 'تاریخچه رصدخانه مراغه و میراث علمی آن',
        slug: 'maragheh-observatory-history',
        summary: 'مروری کوتاه و مستند بر شکل‌گیری و دستاوردهای رصدخانه مراغه.',
        body: '<p>رصدخانه مراغه یکی از مهم‌ترین مراکز پژوهشی جهان اسلام بود.</p><p>این مرکز کتابخانه‌ای غنی داشت.</p>',
        format: 'Article',
        impactLevelId: 2,
        status: ContentStatus.Published,
        publishedAt: '2026-12-01T08:00:00.000Z',
        readWatchMinutes: 14,
        thumbnailKey: null,
        isFeatured: false,
        languageCode: 'fa',
        searchText: '',
        viewCount: 0,
        downloadCount: 0,
        likeCount: 0,
        createdById: 1,
        createdAt: '2026-12-01T08:00:00.000Z',
        updatedAt: '2026-12-01T08:00:00.000Z',
      };

      const sources: ContentSource[] = [
        {
          id: 1,
          contentId: 501,
          title: 'تاریخ علم در ایران | جلد دوم',
          url: 'https://example.org/maragheh-book',
          note: 'فصل سوم | صفحه ۴۵',
          sortOrder: 1,
        },
      ];

      dataset.topics = topics;
      dataset.tags = tags;
      dataset.persons = persons;
      dataset.ageGroups = ageGroups;
      dataset.impactLevels = impactLevels;
      dataset.contents = [item];
      dataset.sources = sources;
      dataset.contentTopics = [{ contentId: 501, topicId: 2 }];
      dataset.contentTags = [
        { contentId: 501, tagId: 10 },
        { contentId: 501, tagId: 11 },
      ];
      dataset.contentPersons = [{ contentId: 501, personId: 20 }];
      dataset.contentAgeGroups = [{ contentId: 501, ageGroupId: 2 }];

      const txt = buildSurvivalSmartTemplateTxt(dataset, {
        exportedAtUtc: '2026-12-01T08:00:00.000Z',
        appName: 'معراج اندیشه',
        stageNumber: 40,
        databaseVersion: 27,
        trigger: 'Manual',
        counts: computeSurvivalCounts(dataset),
      });

      const startIdx = txt.indexOf('[شروع قالب]');
      const endIdx = txt.indexOf('[پایان قالب]');
      assert(startIdx >= 0 && endIdx > startIdx, 'فایل متنی باید شامل بلوک [شروع قالب] تا [پایان قالب] باشد.');

      const block = txt.slice(startIdx, endIdx + '[پایان قالب]'.length);
      const parsed = parseSmartImportText(
        block,
        { topics, tags, persons, ageGroups, impactLevels },
        normalizer,
      );

      assertEqual(parsed.isValid, true, 'خروجی آرشیو متنی باید بدون خطا توسط parseSmartImportText پارس شود.');
      assertEqual(parsed.draft.title, item.title, 'عنوان بازخوانی‌شده باید دقیقاً برابر عنوان اصلی باشد.');
      assertEqual(parsed.draft.summary, item.summary, 'خلاصه بازخوانی‌شده باید دقیقاً برابر خلاصه اصلی باشد.');
      assertEqual(parsed.draft.format, 'Article', 'قالب محتوا باید Article بازخوانی شود.');
      assertEqual(parsed.draft.readWatchMinutes, 14, 'مدت مطالعه باید ۱۴ دقیقه بازخوانی شود.');
      assert(parsed.draft.topicIds.includes(2), 'زیرموضوع «تاریخ > ایران معاصر» باید تطبیق یابد.');
      assertEqual(parsed.draft.tagIds.length, 2, 'هر دو برچسب باید بازخوانی شوند.');
      assert(parsed.draft.personIds.includes(20), 'شخصیت باید بازخوانی شود.');
      assert(parsed.draft.ageGroupIds.includes(2), 'رده سنی باید بازخوانی شود.');
      assertEqual(parsed.draft.impactLevelId, 2, 'سطح اثرگذاری باید بازخوانی شود.');
      assertEqual(parsed.draft.sources.length, 1, 'منبع دارای کاراکتر | باید بدون شکستن ستون‌ها بازخوانی شود.');
      assertEqual(
        parsed.draft.sources[0].url,
        'https://example.org/maragheh-book',
        'نشانی URL منبع باید پس از جایگزینی | داخلی در عنوان کاملاً سالم بماند.',
      );
      assert(
        parsed.draft.sources[0].title.includes('—') && !parsed.draft.sources[0].title.includes('|'),
        'کاراکتر | داخل عنوان منبع باید به — تبدیل شده باشد.',
      );
      assert(
        parsed.draft.bodyHtml.includes('رصدخانه مراغه'),
        'متن کامل باید بدون افت در bodyHtml بازخوانی شود.',
      );
    },
  },
  {
    id: 'stage40-scheduler-and-idle-auto-purge',
    nameKey: 'tests.stage40.schedulerAndIdleAutoPurge.name',
    descriptionKey: 'tests.stage40.schedulerAndIdleAutoPurge.desc',
    run: async () => {
      const clock = new Stage40FakeClock('2026-12-01T00:00:00.000Z');
      const logger = new Stage40MemoryLogger();
      const dataStore = new Stage40MemoryDataStore();
      const repo = new Stage40MemorySurvivalRepository();
      const adminRepo = new Stage40MemoryAdminRepository();
      const policy = new PermissionPolicyService(adminRepo, logger);

      const superAdmin = makeUser(1, 'SuperAdmin', 'مدیرکل');

      const service = new SurvivalExportService({
        dataStore,
        repository: repo,
        permissionPolicyService: policy,
        clock,
        logger,
      });

      const scheduler = new SurvivalExportScheduler({
        survivalExportService: service,
        repository: repo,
        dataStore,
        clock,
        logger,
      });

      // Day 0: first tick creates Scheduled archive #1
      const tickDay0 = await scheduler.tickAsync();
      assert(Boolean(tickDay0.createdRecord), 'روز ۰: باید آرشیو خودکار شماره ۱ ساخته شود.');
      assertEqual(tickDay0.createdRecord!.trigger, 'Scheduled', 'نوع آرشیو باید Scheduled باشد.');
      assertEqual(tickDay0.createdRecord!.format, 'excel_xls', 'قالب آرشیو خودکار باید excel_xls باشد.');
      const archive1Id = tickDay0.createdRecord!.id;

      // Also create a manual archive #3 at Day 0 and pin it
      const manualRes = await service.generateAndStoreExportAsync(
        superAdmin,
        'csv_flat',
        'Manual',
      );
      assert(manualRes.ok && manualRes.record !== null, 'ایجاد آرشیو دستی باید موفق باشد.');
      const pinnedId = manualRes.record!.id;
      const pinRes = await service.setPinStateAsync(superAdmin, pinnedId, true);
      assert(pinRes.ok && pinRes.record?.isPinned === true, 'سنجاق کردن آرشیو باید موفق باشد.');

      // Day 2: tick must NOT create duplicate Scheduled export
      clock.advanceDays(2);
      const tickDay2 = await scheduler.tickAsync();
      assertEqual(tickDay2.createdRecord, null, 'روز ۲: نباید آرشیو خودکار تکراری ایجاد شود.');
      assertEqual(tickDay2.skippedReason, 'NOT_DUE', 'علت رد در روز ۲ باید NOT_DUE باشد.');

      // Day 3 (+1 more day): tick creates Scheduled archive #2
      clock.advanceDays(1);
      const tickDay3 = await scheduler.tickAsync();
      assert(Boolean(tickDay3.createdRecord), 'روز ۳: باید آرشیو خودکار شماره ۲ ساخته شود.');
      const archive2Id = tickDay3.createdRecord!.id;

      // Day 10 (+7 more days): download archive #2 -> SHA-256 verified, accessCount=1, TTL extended to Day 24
      clock.advanceDays(7);
      const expectedExtendedExpiryIso = new Date(
        clock.now().getTime() + SURVIVAL_EXPORT_IDLE_TTL_MS,
      ).toISOString();
      const dlRes = await service.downloadExportAsync(superAdmin, archive2Id);
      assert(dlRes.ok && dlRes.integrityVerified, 'دانلود آرشیو #۲ در روز ۱۰ باید با تایید SHA-256 موفق باشد.');
      assertEqual(dlRes.record!.accessCount, 1, 'تعداد دانلود باید به ۱ افزایش یابد.');
      assertEqual(
        dlRes.record!.lastAccessedAt,
        clock.nowUtcIso(),
        'lastAccessedAt باید به زمان دانلود روز ۱۰ به‌روزرسانی شود.',
      );
      assertEqual(
        dlRes.record!.expiresAt,
        expectedExtendedExpiryIso,
        'expiresAt پس از دانلود باید دقیقاً به ۱۴ روز بعد (روز ۲۴) تمدید شود.',
      );

      // Verify tamper detection (corrupted blob -> CHECKSUM_MISMATCH)
      const originalBlob = repo.blobs.get(pinnedId)!;
      const tampered = new Uint8Array(originalBlob);
      tampered[0] = tampered[0] ^ 0xff;
      repo.blobs.set(pinnedId, tampered);
      const tamperDl = await service.downloadExportAsync(superAdmin, pinnedId);
      assertEqual(tamperDl.ok, false, 'فایل دستکاری‌شده نباید اجازه دانلود بگیرد.');
      assertEqual(tamperDl.errorCode, 'CHECKSUM_MISMATCH', 'کد خطای دستکاری باید CHECKSUM_MISMATCH باشد.');
      repo.blobs.set(pinnedId, originalBlob);

      // Day 15 (+5 more days): archive #1 (created Day 0, never downloaded, expires Day 14) MUST be purged!
      // Archive #2 (extended to Day 24) and pinned archive MUST remain intact!
      clock.advanceDays(5);
      const purgeReport = await service.purgeExpiredUnusedExportsAsync();
      assert(
        purgeReport.purgedIds.includes(archive1Id),
        'آرشیو شماره ۱ که ۱۵ روز بدون استفاده مانده باید پاک‌سازی شود.',
      );
      assertEqual(
        await repo.getRecordByIdAsync(archive1Id),
        null,
        'رکورد متادیتای آرشیو شماره ۱ باید پس از پاک‌سازی حذف شده باشد.',
      );
      assertEqual(
        await repo.getBytesByExportIdAsync(archive1Id),
        null,
        'بایت‌های آرشیو شماره ۱ باید پس از پاک‌سازی حذف شده باشند.',
      );
      assert(
        (await repo.getRecordByIdAsync(archive2Id)) !== null,
        'آرشیو شماره ۲ که در روز ۱۰ دانلود شده باید حفظ شود.',
      );
      assert(
        (await repo.getRecordByIdAsync(pinnedId)) !== null,
        'آرشیو سنجاق‌شده باید حتی پس از ۱۵ روز حفظ شود.',
      );
    },
  },
  {
    id: 'stage40-rbac-backup-manage',
    nameKey: 'tests.stage40.rbacBackupManage.name',
    descriptionKey: 'tests.stage40.rbacBackupManage.desc',
    run: async () => {
      const clock = new Stage40FakeClock('2026-12-01T12:00:00.000Z');
      const logger = new Stage40MemoryLogger();
      const dataStore = new Stage40MemoryDataStore();
      const repo = new Stage40MemorySurvivalRepository();
      const adminRepo = new Stage40MemoryAdminRepository();
      const policy = new PermissionPolicyService(adminRepo, logger);

      const member = makeUser(10, 'Member', 'عضو عادی');
      const unauthStaff = makeUser(11, 'Staff', 'همکار بدون مجوز');
      const authStaff = makeUser(12, 'Staff', 'همکار پشتیبان');
      const superAdmin = makeUser(13, 'SuperAdmin', 'مدیر ارشد');

      await adminRepo.replaceStaffPermissions(authStaff.id, [
        {
          userId: authStaff.id,
          permissionKey: 'backup.manage',
          grantedAt: clock.nowUtcIso(),
          grantedById: superAdmin.id,
        },
      ]);

      const service = new SurvivalExportService({
        dataStore,
        repository: repo,
        permissionPolicyService: policy,
        clock,
        logger,
      });

      // Guest & Member -> 404
      const guestList = await service.listExportsAsync(null);
      assertEqual(guestList.statusCode, 404, 'کاربر مهمان باید کد ۴۰۴ دریافت کند.');
      const memberGen = await service.generateAndStoreExportAsync(member, 'excel_xls', 'Manual');
      assertEqual(memberGen.statusCode, 404, 'کاربر عادی باید کد ۴۰۴ دریافت کند.');

      // Unauthorized Staff -> 403 + WARN log
      const warnBefore = logger.entries.filter((e) => e.level === 'WARN').length;
      const staffGen = await service.generateAndStoreExportAsync(
        unauthStaff,
        'excel_xls',
        'Manual',
      );
      const warnAfter = logger.entries.filter((e) => e.level === 'WARN').length;
      assertEqual(staffGen.statusCode, 403, 'همکار بدون backup.manage باید کد ۴۰۳ دریافت کند.');
      assert(warnAfter > warnBefore, 'رد دسترسی همکار باید لاگ WARN ثبت کند.');

      // Authorized Staff (backup.manage) -> 200
      const okStaffGen = await service.generateAndStoreExportAsync(
        authStaff,
        'csv_flat',
        'Manual',
      );
      assertEqual(okStaffGen.statusCode, 200, 'همکار دارای backup.manage باید کد ۲۰۰ دریافت کند.');
      assert(okStaffGen.ok && okStaffGen.record !== null, 'آرشیو همکار مجاز باید ساخته شود.');

      // SuperAdmin -> 200 across list, download, pin, purge, delete
      const saList = await service.listExportsAsync(superAdmin);
      assertEqual(saList.statusCode, 200, 'مدیر ارشد باید کد ۲۰۰ در listExportsAsync دریافت کند.');
      const saDl = await service.downloadExportAsync(superAdmin, okStaffGen.record!.id);
      assertEqual(saDl.statusCode, 200, 'مدیر ارشد باید کد ۲۰۰ در downloadExportAsync دریافت کند.');
      const saDel = await service.deleteExportAsync(superAdmin, okStaffGen.record!.id);
      assertEqual(saDel.statusCode, 200, 'مدیر ارشد باید کد ۲۰۰ در deleteExportAsync دریافت کند.');
    },
  },
];
