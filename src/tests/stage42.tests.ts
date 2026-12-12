import type { IAdminRepository } from '../core/abstractions/adminRepository';
import type { IContentRepository } from '../core/abstractions/contentRepository';
import type { IFileStorage } from '../core/abstractions/fileStorage';
import type { ILogger } from '../core/abstractions/ILogger';
import type { ITaxonomyRepository } from '../core/abstractions/taxonomyRepository';
import type { AppUser } from '../core/domain/auth';
import {
  ContentStatus,
  type ContentFile,
  type ContentItem,
  type ContentPerson,
  type ContentSource,
  type ContentTag,
  type ContentTopic,
} from '../core/domain/content';
import type { LogEntry, LogLevel } from '../core/domain/LogEntry';
import { ALL_PERMISSION_KEYS, type StaffPermission } from '../core/domain/permissions';
import { FEATURE_FLAG_KEYS, type FeatureFlag, type SiteSetting } from '../core/domain/settings';
import type { FileSaveRequest, StoredFileMetadata } from '../core/domain/storage';
import type { AgeGroup, ImpactLevel, Person, Tag, Topic } from '../core/domain/taxonomy';
import { ContentCatalogService } from '../core/services/contentCatalogService';
import {
  formatDurationSeconds,
  normalizeImpactTier,
  parseDurationToSeconds,
  resolveImpactLevelIdForTier,
} from '../core/services/contentIdentityService';
import { ContentManagementService } from '../core/services/contentManagementService';
import { FileUploadService } from '../core/services/fileUploadService';
import { PermissionPolicyService } from '../core/services/permissionPolicyService';
import { SearchNormalizer } from '../core/services/searchNormalizer';
import { validateCspPolicy } from '../core/services/securityAuditService';
import { parseSmartImportText } from '../core/services/smartImportParser';
import {
  buildSurvivalContentsCsv,
  buildSurvivalExcelXml,
  buildSurvivalSmartTemplateTxt,
  computeSurvivalCounts,
  type PortableSurvivalDataset,
  type PortableSurvivalExportMeta,
} from '../core/services/survivalExportSerializer';
import { SystemClock } from '../infrastructure/clock/SystemClock';
import { envConfig } from '../infrastructure/config/envConfig';
import { IndexedDbBackupSnapshotProvider } from '../infrastructure/data/IndexedDbBackupSnapshotProvider';
import type { IndexedDbDataStore } from '../infrastructure/data/IndexedDbDataStore';
import {
  DATABASE_MIGRATIONS,
  STAGE42_CONTENT_INDEXES,
  STORE_NAMES,
} from '../infrastructure/data/migrations';
import {
  INITIAL_AGE_GROUPS,
  INITIAL_FEATURE_FLAGS,
  INITIAL_IMPACT_LEVELS,
  INITIAL_SITE_SETTINGS,
} from '../infrastructure/data/seed';
import { enResources } from '../web/resources/en';
import { faAdminResources } from '../web/resources/fa/admin';
import { faHealthTestsResources } from '../web/resources/fa/healthTests';
import { faPublicResources } from '../web/resources/fa/public';
import { STAGE_TEST_LOADERS } from './stageTestRegistry';
import { assert, assertEqual, type UnitTestCase } from './testRunner';

const STAGE42_CSP_POLICY =
  "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob: data: https:; font-src 'self' data:; connect-src 'self' blob: data: https:; frame-src 'self' blob: https://www.aparat.com https://aparat.com; object-src 'self' blob:; base-uri 'self'";

class Stage42MemoryLogger implements ILogger {
  public entries: LogEntry[] = [];
  public log(level: LogLevel, message: string, details?: Record<string, unknown>): LogEntry {
    const entry: LogEntry = {
      id: `s42-${this.entries.length + 1}`,
      level,
      message,
      utcTimestamp: new Date().toISOString(),
      jalaliTimestamp: '',
      details,
    };
    this.entries.push(entry);
    return entry;
  }
  public debug(m: string, d?: Record<string, unknown>) {
    return this.log('DEBUG', m, d);
  }
  public info(m: string, d?: Record<string, unknown>) {
    return this.log('INFO', m, d);
  }
  public warn(m: string, d?: Record<string, unknown>) {
    return this.log('WARN', m, d);
  }
  public error(m: string, d?: Record<string, unknown>) {
    return this.log('ERROR', m, d);
  }
  public getLogs() {
    return [...this.entries];
  }
  public clearLogs() {
    this.entries = [];
  }
  public formatLogsForExport() {
    return this.entries.map((e) => `${e.level}: ${e.message}`).join('\n');
  }
}

class Stage42MemoryFileStorage implements IFileStorage {
  private readonly files = new Map<string, { bytes: Uint8Array; metadata: StoredFileMetadata }>();
  public async saveAsync(request: FileSaveRequest): Promise<StoredFileMetadata> {
    const key = `${request.visibility}/${this.files.size + 1}.png`;
    const metadata: StoredFileMetadata = {
      storageKey: key,
      originalFileName: request.originalFileName,
      extension: '.png',
      mimeType: request.contentType,
      sizeBytes: request.bytes.byteLength,
      visibility: request.visibility,
      category: 'image',
      uploadedById: request.uploadedById ?? null,
      createdAt: new Date().toISOString(),
    };
    this.files.set(key, { bytes: new Uint8Array(request.bytes), metadata });
    return metadata;
  }
  public async openReadAsync(storageKey: string) {
    return this.files.get(storageKey) ?? null;
  }
  public async openReadRangeAsync() {
    return null;
  }
  public async getMetadataAsync(storageKey: string) {
    return this.files.get(storageKey)?.metadata ?? null;
  }
  public async deleteAsync(storageKey: string) {
    this.files.delete(storageKey);
  }
  public async existsAsync(storageKey: string) {
    return this.files.has(storageKey);
  }
  public async listAllMetadataAsync() {
    return [...this.files.values()].map((entry) => entry.metadata);
  }
}

class Stage42MemoryAdminRepository implements IAdminRepository {
  public users: AppUser[] = [];
  public staffPermissions: StaffPermission[] = [];
  public featureFlags: FeatureFlag[] = INITIAL_FEATURE_FLAGS.map((f) => ({ ...f }));
  public siteSettings: SiteSetting[] = INITIAL_SITE_SETTINGS.map((s) => ({ ...s }));
  public ageGroups: AgeGroup[] = INITIAL_AGE_GROUPS.map((g, i) => ({ ...g, id: i + 1 }));
  private nextUserId = 10;
  private nextPermId = 10;

  public async getUserById(id: number) {
    return this.users.find((u) => u.id === id) ?? null;
  }
  public async getUserByNormalizedEmail(email: string) {
    return this.users.find((u) => u.normalizedEmail === email) ?? null;
  }
  public async getUserByNormalizedPhoneNumber(phone: string) {
    return this.users.find((u) => u.normalizedPhoneNumber === phone) ?? null;
  }
  public async getAllUsers() {
    return [...this.users];
  }
  public async createUser(user: Omit<AppUser, 'id'>) {
    const created: AppUser = { ...user, id: this.nextUserId++ };
    this.users.push(created);
    return created;
  }
  public async updateUser(user: AppUser) {
    const idx = this.users.findIndex((u) => u.id === user.id);
    if (idx !== -1) this.users[idx] = { ...user };
  }
  public async deleteSessionsByUserId() {}
  public async getStaffPermissionsByUserId(userId: number) {
    return this.staffPermissions.filter((p) => p.userId === userId);
  }
  public async replaceStaffPermissions(userId: number, permissions: Omit<StaffPermission, 'id'>[]) {
    this.staffPermissions = this.staffPermissions.filter((p) => p.userId !== userId);
    const created = permissions.map((p) => ({ ...p, id: this.nextPermId++ }));
    this.staffPermissions.push(...created);
    return created;
  }
  public async getAllFeatureFlags() {
    return [...this.featureFlags];
  }
  public async upsertFeatureFlag(flag: FeatureFlag) {
    const idx = this.featureFlags.findIndex((f) => f.key === flag.key);
    if (idx === -1) this.featureFlags.push({ ...flag });
    else this.featureFlags[idx] = { ...flag };
  }
  public async getAllSiteSettings() {
    return [...this.siteSettings];
  }
  public async getSiteSettingByKey(key: string) {
    return this.siteSettings.find((s) => s.key === key) ?? null;
  }
  public async upsertSiteSettings(settings: SiteSetting[]) {
    for (const s of settings) {
      const idx = this.siteSettings.findIndex((x) => x.key === s.key);
      if (idx === -1) this.siteSettings.push({ ...s });
      else this.siteSettings[idx] = { ...s };
    }
  }
  public async getActiveAgeGroups() {
    return this.ageGroups.filter((g) => g.isActive);
  }
}

class Stage42MemoryTaxonomyRepository implements ITaxonomyRepository {
  public topics: Topic[] = [
    { id: 1, name: 'تاریخ', slug: 'تاریخ', parentId: null, sortOrder: 1, isActive: true, icon: null },
    { id: 2, name: 'ایران معاصر', slug: 'ایران-معاصر', parentId: 1, sortOrder: 2, isActive: true, icon: null },
  ];
  public tags: Tag[] = [
    { id: 1, name: 'سواد رسانه‌ای', slug: 'سواد-رسانه-ای' },
    { id: 2, name: 'تمدن', slug: 'تمدن' },
  ];
  public persons: Person[] = [
    { id: 1, name: 'استاد رحیم‌پور', slug: 'استاد-رحیم-پور', bio: '', photoKey: null },
    { id: 2, name: 'دکتر احمدی', slug: 'دکتر-احمدی', bio: '', photoKey: null },
  ];
  public impactLevels: ImpactLevel[] = INITIAL_IMPACT_LEVELS.map((l, i) => ({ ...l, id: i + 1 }));
  public ageGroups: AgeGroup[] = INITIAL_AGE_GROUPS.map((g, i) => ({ ...g, id: i + 1 }));
  public contentTopics: ContentTopic[] = [];
  private nextId = 100;

  public async getAllTopics() {
    return [...this.topics];
  }
  public async getTopicById(id: number) {
    return this.topics.find((t) => t.id === id) ?? null;
  }
  public async createTopic(t: Omit<Topic, 'id'>) {
    const created = { ...t, id: this.nextId++ };
    this.topics.push(created);
    return created;
  }
  public async updateTopic(t: Topic) {
    const idx = this.topics.findIndex((x) => x.id === t.id);
    if (idx !== -1) this.topics[idx] = { ...t };
  }
  public async deleteTopic(id: number) {
    this.topics = this.topics.filter((t) => t.id !== id);
  }
  public async getAllTags() {
    return [...this.tags];
  }
  public async getTagById(id: number) {
    return this.tags.find((t) => t.id === id) ?? null;
  }
  public async createTag(t: Omit<Tag, 'id'>) {
    const created = { ...t, id: this.nextId++ };
    this.tags.push(created);
    return created;
  }
  public async updateTag(t: Tag) {
    const idx = this.tags.findIndex((x) => x.id === t.id);
    if (idx !== -1) this.tags[idx] = { ...t };
  }
  public async deleteTag(id: number) {
    this.tags = this.tags.filter((t) => t.id !== id);
  }
  public async getAllPersons() {
    return [...this.persons];
  }
  public async getPersonById(id: number) {
    return this.persons.find((p) => p.id === id) ?? null;
  }
  public async createPerson(p: Omit<Person, 'id'>) {
    const created = { ...p, id: this.nextId++ };
    this.persons.push(created);
    return created;
  }
  public async updatePerson(p: Person) {
    const idx = this.persons.findIndex((x) => x.id === p.id);
    if (idx !== -1) this.persons[idx] = { ...p };
  }
  public async deletePerson(id: number) {
    this.persons = this.persons.filter((p) => p.id !== id);
  }
  public async getAllImpactLevels() {
    return [...this.impactLevels];
  }
  public async getImpactLevelById(id: number) {
    return this.impactLevels.find((l) => l.id === id) ?? null;
  }
  public async createImpactLevel(l: Omit<ImpactLevel, 'id'>) {
    const created = { ...l, id: this.nextId++ };
    this.impactLevels.push(created);
    return created;
  }
  public async updateImpactLevel(l: ImpactLevel) {
    const idx = this.impactLevels.findIndex((x) => x.id === l.id);
    if (idx !== -1) this.impactLevels[idx] = { ...l };
  }
  public async deleteImpactLevel(id: number) {
    this.impactLevels = this.impactLevels.filter((l) => l.id !== id);
  }
  public async getAllAgeGroups() {
    return [...this.ageGroups];
  }
  public async getAgeGroupById(id: number) {
    return this.ageGroups.find((g) => g.id === id) ?? null;
  }
  public async updateAgeGroup(g: AgeGroup) {
    const idx = this.ageGroups.findIndex((x) => x.id === g.id);
    if (idx !== -1) this.ageGroups[idx] = { ...g };
  }
  public async getContentTopicLinks() {
    return [...this.contentTopics];
  }
  public async countContentTagsByTagId() {
    return 0;
  }
  public async countContentPersonsByPersonId() {
    return 0;
  }
  public async countContentItemsByImpactLevelId() {
    return 0;
  }
  public async createContentItem(item: Omit<ContentItem, 'id'>) {
    return { ...item, id: this.nextId++ };
  }
  public async linkContentTopic(contentId: number, topicId: number) {
    this.contentTopics.push({ contentId, topicId });
  }
}

class Stage42MemoryContentRepository implements IContentRepository {
  public items: ContentItem[] = [];
  public sources: ContentSource[] = [];
  public files: ContentFile[] = [];
  public contentTopics: ContentTopic[] = [];
  public contentTags: ContentTag[] = [];
  public contentPersons: ContentPerson[] = [];
  public contentAgeGroups: Array<{ contentId: number; ageGroupId: number }> = [];
  public validUserIds = new Set<number>([1]);
  private nextId = 1;
  private nextSubId = 1;

  public async getAllContentItems() {
    return this.items.map((x) => ({ ...x }));
  }
  public async getContentItemById(id: number) {
    const found = this.items.find((x) => x.id === id);
    return found ? { ...found } : null;
  }
  public async getContentItemBySlug(slug: string) {
    const found = this.items.find((x) => x.slug === slug);
    return found ? { ...found } : null;
  }
  public async createContentItem(item: Omit<ContentItem, 'id'>) {
    const created: ContentItem = { ...item, id: this.nextId++ };
    this.items.push(created);
    return { ...created };
  }
  public async updateContentItem(item: ContentItem) {
    const idx = this.items.findIndex((x) => x.id === item.id);
    if (idx !== -1) this.items[idx] = { ...item };
  }
  public async getSourcesByContentId(contentId: number) {
    return this.sources.filter((s) => s.contentId === contentId);
  }
  public async getAllSources() {
    return [...this.sources];
  }
  public async replaceSources(contentId: number, sources: Omit<ContentSource, 'id'>[]) {
    this.sources = this.sources.filter((s) => s.contentId !== contentId);
    const created = sources.map((s) => ({ ...s, id: this.nextSubId++ }));
    this.sources.push(...created);
    return created;
  }
  public async getFilesByContentId(contentId: number) {
    return this.files.filter((f) => f.contentId === contentId);
  }
  public async getAllFiles() {
    return [...this.files];
  }
  public async replaceFiles(contentId: number, files: Omit<ContentFile, 'id'>[]) {
    this.files = this.files.filter((f) => f.contentId !== contentId);
    const created = files.map((f) => ({ ...f, id: this.nextSubId++ }));
    this.files.push(...created);
    return created;
  }
  public async getTopicIdsByContentId(contentId: number) {
    return this.contentTopics.filter((x) => x.contentId === contentId).map((x) => x.topicId);
  }
  public async getAllContentTopics() {
    return [...this.contentTopics];
  }
  public async replaceContentTopics(contentId: number, topicIds: number[]) {
    this.contentTopics = this.contentTopics.filter((x) => x.contentId !== contentId);
    for (const topicId of topicIds) this.contentTopics.push({ contentId, topicId });
  }
  public async getTagIdsByContentId(contentId: number) {
    return this.contentTags.filter((x) => x.contentId === contentId).map((x) => x.tagId);
  }
  public async getAllContentTags() {
    return [...this.contentTags];
  }
  public async replaceContentTags(contentId: number, tagIds: number[]) {
    this.contentTags = this.contentTags.filter((x) => x.contentId !== contentId);
    for (const tagId of tagIds) this.contentTags.push({ contentId, tagId });
  }
  public async getPersonIdsByContentId(contentId: number) {
    return this.contentPersons.filter((x) => x.contentId === contentId).map((x) => x.personId);
  }
  public async getAllContentPersons() {
    return [...this.contentPersons];
  }
  public async replaceContentPersons(contentId: number, personIds: number[]) {
    this.contentPersons = this.contentPersons.filter((x) => x.contentId !== contentId);
    for (const personId of personIds) this.contentPersons.push({ contentId, personId });
  }
  public async getAgeGroupIdsByContentId(contentId: number) {
    return this.contentAgeGroups.filter((x) => x.contentId === contentId).map((x) => x.ageGroupId);
  }
  public async getAllContentAgeGroups() {
    return [...this.contentAgeGroups];
  }
  public async replaceContentAgeGroups(contentId: number, ageGroupIds: number[]) {
    this.contentAgeGroups = this.contentAgeGroups.filter((x) => x.contentId !== contentId);
    for (const ageGroupId of ageGroupIds) this.contentAgeGroups.push({ contentId, ageGroupId });
  }
  public async userExists(userId: number) {
    return this.validUserIds.has(userId);
  }
}

function makeSuperAdmin(): AppUser {
  return {
    id: 1,
    email: 'admin@rassam.local',
    normalizedEmail: 'admin@rassam.local',
    emailConfirmed: true,
    phoneNumber: null,
    normalizedPhoneNumber: null,
    phoneNumberConfirmed: false,
    passwordHash: 'SECRET_HASH_SHOULD_NEVER_LEAK',
    passwordSalt: 'SECRET_SALT_SHOULD_NEVER_LEAK',
    displayName: 'مدیر کل رسام',
    role: 'SuperAdmin',
    ageGroupId: 4,
    isActive: true,
    mustChangePassword: false,
    personalizationEnabled: true,
    failedLoginCount: 0,
    lockoutEnd: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    lastLoginAt: null,
  };
}

export const stage42Tests: UnitTestCase[] = [
  {
    id: 'stage42-migration-v28-and-persistence',
    nameKey: 'tests.stage42.migrationV28AndPersistence.name',
    descriptionKey: 'tests.stage42.migrationV28AndPersistence.desc',
    run: async () => {
      // 1. Verify non-destructive IDB v28 migration definition, indexes & default backfill
      const v28Step = DATABASE_MIGRATIONS.find((m) => m.version === 28);
      assert(Boolean(v28Step), 'مهاجرت نسخه ۲۸ باید در DATABASE_MIGRATIONS ثبت شده باشد.');
      assertEqual(
        STAGE42_CONTENT_INDEXES.length,
        5,
        'مرحله ۴۲ باید دقیقاً ۵ ایندکس جدید روی جدول contentItems تعریف کند.',
      );

      const createdIndexes: string[] = [];
      const legacyRows: Array<Record<string, unknown>> = [
        { id: 101, title: 'محتوای قدیمی ۱', impactLevelId: 3 },
        { id: 102, title: 'محتوای قدیمی ۲', impactLevelId: 1 },
      ];
      const fakeContentsStore = {
        indexNames: {
          contains: (name: string) => createdIndexes.includes(name),
        },
        createIndex: (name: string) => {
          createdIndexes.push(name);
        },
        openCursor: () => {
          const req: { onsuccess?: () => void; result: unknown } = { result: null };
          let idx = 0;
          const step = () => {
            if (idx >= legacyRows.length) {
              req.result = null;
              req.onsuccess?.();
              return;
            }
            const currentIdx = idx;
            req.result = {
              value: legacyRows[currentIdx],
              update: (patched: Record<string, unknown>) => {
                legacyRows[currentIdx] = patched;
              },
              continue: () => {
                idx += 1;
                step();
              },
            };
            req.onsuccess?.();
          };
          queueMicrotask(step);
          return req;
        },
      };
      const fakeDb = {
        objectStoreNames: {
          contains: (name: string) => name === STORE_NAMES.CONTENT_ITEMS,
        },
      } as unknown as IDBDatabase;
      const fakeTx = {
        objectStore: (name: string) => {
          assertEqual(name, STORE_NAMES.CONTENT_ITEMS, 'مهاجرت v28 فقط باید جدول contentItems را لمس کند.');
          return fakeContentsStore;
        },
      } as unknown as IDBTransaction;

      v28Step!.up(fakeDb, fakeTx, 27);
      await Promise.resolve();
      await Promise.resolve();
      // Idempotent second run must not throw or lose records
      v28Step!.up(fakeDb, fakeTx, 27);
      await Promise.resolve();
      await Promise.resolve();

      for (const expectedIdx of STAGE42_CONTENT_INDEXES) {
        assert(
          createdIndexes.includes(expectedIdx),
          `ایندکس ${expectedIdx} باید در مهاجرت نسخه ۲۸ ساخته شده باشد.`,
        );
      }
      assertEqual(legacyRows.length, 2, 'مهاجرت غیرمخرب v28 نباید هیچ رکوردی را حذف کند.');
      assertEqual(legacyRows[0].impactTier, 'nab', 'محتوای قدیمی با impactLevelId=3 باید پیش‌فرض nab بگیرد.');
      assertEqual(legacyRows[1].impactTier, 'normal', 'محتوای قدیمی با impactLevelId=1 باید پیش‌فرض normal بگیرد.');
      assertEqual(legacyRows[0].targetGender, 'all', 'پیش‌فرض targetGender باید all باشد.');
      assertEqual(legacyRows[0].audienceLevel, 'public', 'پیش‌فرض audienceLevel باید public باشد.');
      assertEqual(legacyRows[0].isInternational, false, 'پیش‌فرض isInternational باید false باشد.');

      // 2. Verify ContentManagementService saves & retrieves all 9 Stage 42 fields + validates errors
      const clock = new SystemClock();
      const logger = new Stage42MemoryLogger();
      const adminRepo = new Stage42MemoryAdminRepository();
      const taxonomyRepo = new Stage42MemoryTaxonomyRepository();
      const contentRepo = new Stage42MemoryContentRepository();
      const fileStorage = new Stage42MemoryFileStorage();
      const policyService = new PermissionPolicyService(adminRepo, logger);
      const fileUploadService = new FileUploadService(fileStorage, adminRepo, policyService, logger);
      const normalizer = new SearchNormalizer();
      const superAdmin = makeSuperAdmin();
      adminRepo.users = [superAdmin];

      const contentService = new ContentManagementService(
        contentRepo,
        taxonomyRepo,
        policyService,
        fileUploadService,
        normalizer,
        clock,
        logger,
      );

      const baseDraftInput = {
        isFeatured: false,
        sources: [],
        files: [],
        topicIds: [2],
        tagIds: [1],
        personIds: [1],
        ageGroupIds: [3, 4],
      };

      // Invalid duration rejected
      const badDurationRes = await contentService.saveDraft(superAdmin, {
        ...baseDraftInput,
        title: 'آزمون مدت نامعتبر',
        summary: 'خلاصه آزمایشی',
        format: 'Video',
        durationSeconds: -50,
      });
      assertEqual(badDurationRes.statusCode, 400, 'مدت منفی باید با خطای ۴۰۰ رد شود.');
      assertEqual(
        badDurationRes.messageKey,
        'admin.content.error.invalidDuration',
        'کلید خطای admin.content.error.invalidDuration باید بازگردانده شود.',
      );

      // Invalid productionYear rejected
      const badYearRes = await contentService.saveDraft(superAdmin, {
        ...baseDraftInput,
        title: 'آزمون سال ساخت نامعتبر',
        summary: 'خلاصه آزمایشی',
        format: 'Video',
        productionYear: 999,
      });
      assertEqual(badYearRes.statusCode, 400, 'سال ساخت نامعتبر باید با خطای ۴۰۰ رد شود.');
      assertEqual(
        badYearRes.messageKey,
        'admin.content.error.invalidProductionYear',
        'کلید خطای admin.content.error.invalidProductionYear باید بازگردانده شود.',
      );

      // Valid full Stage 42 draft persistence
      const saveRes = await contentService.saveDraft(superAdmin, {
        ...baseDraftInput,
        title: 'مستند تمدن نوین',
        summary: 'بررسی جامع با شناسنامه کامل مرحله ۴۲',
        body: '<p>متن مستند علمی</p>',
        format: 'Video',
        targetGender: 'female',
        publishedDate: '1404/09/10',
        durationSeconds: 750, // 12:30 -> 13 min
        isInternational: true,
        audienceLevel: 'elite',
        productionYear: 1404,
        impactTier: 'nab',
        reviewDueDate: '1405/09/10',
        speakerName: 'استاد رحیم‌پور',
      });
      assertEqual(saveRes.statusCode, 200, 'ذخیره پیش‌نویس کامل مرحله ۴۲ باید موفق (۲۰۰) باشد.');
      const saved = saveRes.data!.item;
      assertEqual(saved.targetGender, 'female', 'targetGender باید دقیقاً ذخیره شود.');
      assertEqual(saved.publishedDate, '1404/09/10', 'publishedDate باید دقیقاً ذخیره شود.');
      assertEqual(saved.durationSeconds, 750, 'durationSeconds باید ۷۵۰ ثانیه باشد.');
      assertEqual(saved.readWatchMinutes, 13, 'readWatchMinutes باید از durationSeconds همگام شود.');
      assertEqual(saved.isInternational, true, 'isInternational باید true باشد.');
      assertEqual(saved.audienceLevel, 'elite', 'audienceLevel باید elite باشد.');
      assertEqual(saved.productionYear, 1404, 'productionYear باید ۱۴۰۴ باشد.');
      assertEqual(saved.impactTier, 'nab', 'impactTier باید nab باشد.');
      assertEqual(saved.impactLevelId, 3, 'impactLevelId باید با سطح بالا/ناب همگام شود.');
      assertEqual(saved.reviewDueDate, '1405/09/10', 'reviewDueDate باید دقیقاً ذخیره شود.');
      assertEqual(saved.speakerName, 'استاد رحیم‌پور', 'speakerName باید دقیقاً ذخیره شود.');
      assert(
        saved.searchText.includes(normalizer.normalize('استاد رحیم‌پور')),
        'نام گوینده باید در searchText ایندکس شود.',
      );

      // 3. Verify .bak snapshot preserves all Stage 42 fields on contentItems
      const fakeDataStore = {
        getMetadata: () => ({
          databaseName: 'Stage42TestDB',
          databaseVersion: envConfig.databaseVersion,
          metaStoreName: STORE_NAMES.META,
        }),
        getObjectStoreNames: async () => [STORE_NAMES.CONTENT_ITEMS],
        getAll: async (storeName: string) =>
          storeName === STORE_NAMES.CONTENT_ITEMS ? contentRepo.items : [],
      } as unknown as IndexedDbDataStore;
      const snapshotProvider = new IndexedDbBackupSnapshotProvider(fakeDataStore);
      const snapshot = await snapshotProvider.exportFullSnapshotAsync();
      const backedUpContents = (snapshot.tables[STORE_NAMES.CONTENT_ITEMS] ?? []) as ContentItem[];
      assertEqual(backedUpContents.length, 1, 'اسنپ‌شات .bak باید رکورد contentItems را شامل شود.');
      assertEqual(backedUpContents[0].impactTier, 'nab', 'impactTier باید در پشتیبان .bak حفظ شود.');
      assertEqual(backedUpContents[0].durationSeconds, 750, 'durationSeconds باید در پشتیبان .bak حفظ شود.');
      assertEqual(backedUpContents[0].speakerName, 'استاد رحیم‌پور', 'speakerName باید در پشتیبان .bak حفظ شود.');
    },
  },
  {
    id: 'stage42-impact-tier-and-catalog-filters',
    nameKey: 'tests.stage42.impactTierAndCatalogFilters.name',
    descriptionKey: 'tests.stage42.impactTierAndCatalogFilters.desc',
    run: async () => {
      const levels: ImpactLevel[] = INITIAL_IMPACT_LEVELS.map((l, i) => ({ ...l, id: i + 1 }));

      // 1. 2-tier impact normalization & legacy compatibility
      assertEqual(normalizeImpactTier({ impactTier: 'nab' }, levels), 'nab', 'nab -> nab');
      assertEqual(normalizeImpactTier({ impactTier: 'normal' }, levels), 'normal', 'normal -> normal');
      assertEqual(normalizeImpactTier({ impactLevelName: 'ناب' }, levels), 'nab', 'ناب -> nab');
      assertEqual(normalizeImpactTier({ impactLevelName: 'معمولی' }, levels), 'normal', 'معمولی -> normal');
      assertEqual(normalizeImpactTier({ impactLevelId: 3 }, levels), 'nab', 'زیاد (id=3) -> nab');
      assertEqual(normalizeImpactTier({ impactLevelId: 2 }, levels), 'normal', 'متوسط (id=2) -> normal');
      assertEqual(normalizeImpactTier({ impactLevelId: 1 }, levels), 'normal', 'کم (id=1) -> normal');
      assertEqual(resolveImpactLevelIdForTier('nab', levels, null), 3, 'resolve nab -> id=3');
      assertEqual(resolveImpactLevelIdForTier('normal', levels, null), 2, 'resolve normal -> id=2');

      // Duration formatting helper supports both boolean & object options
      assertEqual(formatDurationSeconds(270, false), '04:30', '270s -> 04:30');
      assertEqual(formatDurationSeconds(270, { persianDigits: true }), '۰۴:۳۰', '270s Persian -> ۰۴:۳۰');
      assertEqual(formatDurationSeconds(3665, false), '01:01:05', '3665s -> 01:01:05');

      // 2. Public Catalog filtering by onlyNab, isInternationalOnly, targetGender, audienceLevel
      const adminRepo = new Stage42MemoryAdminRepository();
      const taxonomyRepo = new Stage42MemoryTaxonomyRepository();
      const contentRepo = new Stage42MemoryContentRepository();
      const normalizer = new SearchNormalizer();

      const baseItem = (id: number, overrides: Partial<ContentItem>): ContentItem => ({
        id,
        title: `اثر ${id}`,
        slug: `item-${id}`,
        summary: `خلاصه ${id}`,
        body: '<p>متن</p>',
        format: 'Video',
        thumbnailKey: 'public/thumb.png',
        impactLevelId: 2,
        readWatchMinutes: 10,
        status: ContentStatus.Published,
        createdById: 1,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        publishedAt: '2026-01-02T00:00:00.000Z',
        isFeatured: false,
        viewCount: 10,
        downloadCount: 0,
        likeCount: 0,
        languageCode: 'fa',
        searchText: normalizer.normalize(`اثر ${id}`),
        ...overrides,
      });

      contentRepo.items = [
        baseItem(1, {
          impactTier: 'nab',
          impactLevelId: 3,
          isInternational: true,
          targetGender: 'female',
          audienceLevel: 'elite',
        }),
        baseItem(2, {
          impactTier: 'normal',
          impactLevelId: 2,
          isInternational: false,
          targetGender: 'male',
          audienceLevel: 'public',
        }),
        baseItem(3, {
          // Legacy item without impactTier -> impactLevelId=3 must map to 'nab'
          impactLevelId: 3,
          isInternational: false,
          targetGender: 'all',
          audienceLevel: 'public',
        }),
      ];

      const catalog = new ContentCatalogService(contentRepo, taxonomyRepo, adminRepo, normalizer);

      const { result: allRes } = await catalog.queryCatalogAsync({
        activeAgeGroup: null,
        page: 1,
        pageSize: 10,
      });
      assertEqual(allRes.totalCount, 3, 'هر ۳ محتوای منتشرشده باید بازگردانده شوند.');
      assertEqual(allRes.facetsCounts.nabCount, 2, 'تعداد محتواهای ناب (جدید + میراث زیاد) باید ۲ باشد.');
      assertEqual(allRes.facetsCounts.internationalCount, 1, 'تعداد محتوای بین‌المللی باید ۱ باشد.');

      const { result: nabRes } = await catalog.queryCatalogAsync({
        activeAgeGroup: null,
        onlyNab: true,
      });
      assertEqual(nabRes.totalCount, 2, 'فیلتر onlyNab باید ۲ محتوا (شامل legacy زیاد) برگرداند.');

      const { result: intlRes } = await catalog.queryCatalogAsync({
        activeAgeGroup: null,
        isInternationalOnly: true,
      });
      assertEqual(intlRes.totalCount, 1, 'فیلتر isInternationalOnly باید ۱ محتوا برگرداند.');
      assertEqual(intlRes.items[0].item.id, 1, 'محتوای بین‌المللی باید شناسه ۱ باشد.');

      const { result: eliteRes } = await catalog.queryCatalogAsync({
        activeAgeGroup: null,
        audienceLevel: 'elite',
      });
      assertEqual(eliteRes.totalCount, 1, 'فیلتر audienceLevel=elite باید ۱ محتوا برگرداند.');

      const { result: maleRes } = await catalog.queryCatalogAsync({
        activeAgeGroup: null,
        targetGender: 'male',
      });
      assertEqual(maleRes.totalCount, 1, 'فیلتر targetGender=male باید ۱ محتوا برگرداند.');
      assertEqual(maleRes.items[0].item.id, 2, 'محتوای پسرانه باید شناسه ۲ باشد.');
    },
  },
  {
    id: 'stage42-smart-import-all-tags-and-legacy-compat',
    nameKey: 'tests.stage42.smartImportAllTagsAndLegacyCompat.name',
    descriptionKey: 'tests.stage42.smartImportAllTagsAndLegacyCompat.desc',
    run: async () => {
      const taxonomy = new Stage42MemoryTaxonomyRepository();
      const normalizer = new SearchNormalizer();
      const lookup = {
        topics: taxonomy.topics,
        tags: taxonomy.tags,
        persons: taxonomy.persons,
        ageGroups: taxonomy.ageGroups,
        impactLevels: taxonomy.impactLevels,
      };

      // 1. Duration parser checks
      assertEqual(parseDurationToSeconds('04:30').seconds, 270, '04:30 -> 270s');
      assertEqual(parseDurationToSeconds('۰۱:۰۵:۲۰').seconds, 3920, '۰۱:۰۵:۲۰ -> 3920s');
      assertEqual(parseDurationToSeconds('12 دقیقه').seconds, 720, '12 دقیقه -> 720s');
      assertEqual(parseDurationToSeconds('90 ثانیه').seconds, 90, '90 ثانیه -> 90s');

      // 2. Full Stage 42 template with all 9 new tags + existing speaker + pipe-safe source
      const fullTemplate = `[شروع قالب]
[عنوان]
تحلیل گفتمان تمدنی معاصر
[خلاصه]
خلاصه دقیق و استاندارد برای آزمون مرحله ۴۲
[قالب]
ویدیو
[موضوعات]
تاریخ > ایران معاصر
[برچسب‌ها]
سواد رسانه‌ای، تمدن
[شخصیت‌ها]
دکتر احمدی
[گوینده]
استاد رحیم‌پور
[رده سنی]
نوجوان، بزرگسال
[جنسیت مخاطب]
دختر
[سطح مخاطب]
نخبگانی
[بین‌المللی]
بله
[اثرگذاری]
ناب
[مدت]
04:30
[تاریخ نشر]
۱۴۰۴/۰۸/۲۰
[سال ساخت]
۱۴۰۴
[تاریخ بازبینی]
۱۴۰۵/۰۸/۲۰
[منابع]
- کتاب تاریخ | https://example.com/history | صفحه ۴۰
[متن]
<p>متن سالم و ساختاریافته</p>
[پایان قالب]`;

      const parsed = parseSmartImportText(fullTemplate, lookup, normalizer);
      assert(parsed.isValid, 'قالب کامل مرحله ۴۲ باید معتبر (isValid=true) باشد.');
      assertEqual(parsed.draft.targetGender, 'female', '[جنسیت مخاطب] دختر -> female');
      assertEqual(parsed.draft.audienceLevel, 'elite', '[سطح مخاطب] نخبگانی -> elite');
      assertEqual(parsed.draft.isInternational, true, '[بین‌المللی] بله -> true');
      assertEqual(parsed.draft.impactTier, 'nab', '[اثرگذاری] ناب -> nab');
      assertEqual(parsed.draft.durationSeconds, 270, '[مدت] 04:30 -> 270s');
      assertEqual(parsed.draft.readWatchMinutes, 5, '[مدت] 04:30 -> ~5 min');
      assertEqual(parsed.draft.publishedDate, '1404/08/20', '[تاریخ نشر] باید نرمال شود.');
      assertEqual(parsed.draft.productionYear, 1404, '[سال ساخت] ۱۴۰۴ -> 1404');
      assertEqual(parsed.draft.reviewDueDate, '1405/08/20', '[تاریخ بازبینی] باید نرمال شود.');
      assertEqual(parsed.draft.speakerName, 'استاد رحیم‌پور', '[گوینده] باید ذخیره شود.');
      assert(
        parsed.draft.matchedPersons.some((p) => p.id === 1),
        'گوینده موجود در جدول شخصیت‌ها باید خودکار در matchedPersons متصل شود.',
      );
      assertEqual(parsed.draft.sources.length, 1, 'منبع باید استخراج شود.');
      assertEqual(
        parsed.draft.sources[0].url,
        'https://example.com/history',
        'لینک منبع در قالب سه‌بخشی | باید دقیقاً استخراج شود.',
      );

      // 3. Unknown speaker must NOT auto-create Person
      const personsCountBefore = taxonomy.persons.length;
      const missingSpeakerParsed = parseSmartImportText(
        `[شروع قالب]\n[عنوان]\nتست گوینده جدید\n[گوینده]\nسخنران ثبت‌نشده\n[پایان قالب]`,
        lookup,
        normalizer,
      );
      assert(missingSpeakerParsed.isValid, 'گوینده ثبت‌نشده نباید خطا ایجاد کند.');
      assertEqual(missingSpeakerParsed.draft.speakerName, 'سخنران ثبت‌نشده', 'نام گوینده متنی حفظ می‌شود.');
      assertEqual(taxonomy.persons.length, personsCountBefore, 'شخصیت ناموجود هرگز نباید خودکار ساخته شود.');

      // 4. Legacy template omitting all 9 Stage 42 tags must remain 100% compatible
      const legacyTemplate = `[شروع قالب]
[عنوان]
مقاله میراث قدیمی
[خلاصه]
خلاصه قدیمی بدون تگ‌های جدید
[قالب]
مقاله
[اثرگذاری]
زیاد
[مدت]
15 دقیقه
[متن]
<p>متن قدیمی</p>
[پایان قالب]`;

      const legacyParsed = parseSmartImportText(legacyTemplate, lookup, normalizer);
      assert(legacyParsed.isValid, 'قالب قدیمی بدون تگ‌های جدید باید کاملاً معتبر باشد.');
      assertEqual(legacyParsed.draft.targetGender, 'all', 'پیش‌فرض جنسیت مخاطب باید all باشد.');
      assertEqual(legacyParsed.draft.audienceLevel, 'public', 'پیش‌فرض سطح مخاطب باید public باشد.');
      assertEqual(legacyParsed.draft.isInternational, false, 'پیش‌فرض بین‌المللی باید false باشد.');
      assertEqual(legacyParsed.draft.impactTier, 'nab', 'مقدار میراث «زیاد» باید به nab نگاشت شود.');
      assertEqual(legacyParsed.draft.readWatchMinutes, 15, 'مدت ۱۵ دقیقه باید حفظ شود.');
    },
  },
  {
    id: 'stage42-survival-export-and-backup-sync',
    nameKey: 'tests.stage42.survivalExportAndBackupSync.name',
    descriptionKey: 'tests.stage42.survivalExportAndBackupSync.desc',
    run: async () => {
      const taxonomy = new Stage42MemoryTaxonomyRepository();
      const normalizer = new SearchNormalizer();
      const admin = makeSuperAdmin();

      const item: ContentItem = {
        id: 42,
        title: 'کارگاه اندیشه ناب',
        slug: 'کارگاه-اندیشه-ناب',
        summary: 'آزمون کامل همگام‌سازی خروجی بقای داده مرحله ۴۰ و ۴۲',
        body: '<p>متن آموزشی قابل بازخوانی</p>',
        format: 'Video',
        thumbnailKey: 'public/thumb42.png',
        impactLevelId: 3,
        readWatchMinutes: 5,
        status: ContentStatus.Published,
        createdById: admin.id,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-02T00:00:00.000Z',
        publishedAt: '2026-01-02T00:00:00.000Z',
        isFeatured: true,
        viewCount: 120,
        downloadCount: 15,
        likeCount: 22,
        languageCode: 'fa',
        searchText: 'کارگاه اندیشه ناب',
        targetGender: 'female',
        publishedDate: '1404/10/01',
        durationSeconds: 305, // 05:05
        isInternational: true,
        audienceLevel: 'elite',
        productionYear: 1404,
        impactTier: 'nab',
        reviewDueDate: '1405/10/01',
        speakerName: 'استاد رحیم‌پور',
      };

      const dataset: PortableSurvivalDataset = {
        contents: [item],
        sources: [
          {
            id: 1,
            contentId: 42,
            title: 'منبع اصلی | جلد ۱',
            url: 'https://example.com/src42',
            note: 'فصل اول',
            sortOrder: 0,
          },
        ],
        files: [],
        contentTopics: [{ contentId: 42, topicId: 2 }],
        contentTags: [{ contentId: 42, tagId: 1 }],
        contentPersons: [{ contentId: 42, personId: 1 }],
        contentAgeGroups: [{ contentId: 42, ageGroupId: 3 }],
        topics: taxonomy.topics,
        tags: taxonomy.tags,
        persons: taxonomy.persons,
        ageGroups: taxonomy.ageGroups,
        impactLevels: taxonomy.impactLevels,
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
        publicSiteSettings: [{ key: 'Site.Title', value: 'رسام' }],
        featureFlags: INITIAL_FEATURE_FLAGS.map((f) => ({ ...f })),
        publicUsers: [
          {
            id: admin.id,
            displayName: admin.displayName,
            role: admin.role,
            isActive: admin.isActive,
          },
        ],
      };

      const meta: PortableSurvivalExportMeta = {
        exportedAtUtc: '2026-12-12T10:00:00.000Z',
        appName: 'رسام',
        stageNumber: envConfig.stageNumber,
        databaseVersion: envConfig.databaseVersion,
        trigger: 'Manual',
        counts: computeSurvivalCounts(dataset),
      };

      // 1. RTL Excel XML
      const excelXml = buildSurvivalExcelXml(dataset, meta);
      assert(excelXml.includes('DisplayRightToLeft'), 'اکسل باید دارای پرچم RTL باشد.');
      assert(excelXml.includes('05:05'), 'مدت دقیق 05:05 باید در اکسل باشد.');
      assert(excelXml.includes('نخبگانی'), 'سطح مخاطب نخبگانی باید در اکسل باشد.');
      assert(excelXml.includes('استاد رحیم‌پور'), 'نام گوینده باید در اکسل باشد.');
      assert(excelXml.includes('1404/10/01'), 'تاریخ نشر باید در اکسل باشد.');
      assert(excelXml.includes('1405/10/01'), 'تاریخ بازبینی باید در اکسل باشد.');
      assert(!excelXml.includes('SECRET_HASH'), 'اکسل هرگز نباید هش رمز را نشت دهد.');
      assert(!excelXml.includes('admin@rassam.local'), 'اکسل نباید ایمیل خام کاربر را نشت دهد.');

      // 2. Flat CSV
      const csv = buildSurvivalContentsCsv(dataset);
      assert(csv.includes('جنسیت مخاطب'), 'ستون جنسیت مخاطب باید در سرستون CSV باشد.');
      assert(csv.includes('سطح مخاطب'), 'ستون سطح مخاطب باید در سرستون CSV باشد.');
      assert(csv.includes('مناسب بین‌الملل'), 'ستون مناسب بین‌الملل باید در سرستون CSV باشد.');
      assert(csv.includes('05:05'), 'مدت 05:05 باید در ردیف CSV باشد.');
      assert(csv.includes('استاد رحیم‌پور'), 'نام گوینده باید در ردیف CSV باشد.');

      // 3. Smart-Import TXT + Round-Trip parse
      const txt = buildSurvivalSmartTemplateTxt(dataset, meta);
      assert(txt.includes('[جنسیت مخاطب]'), 'خروجی متنی باید تگ [جنسیت مخاطب] را شامل شود.');
      assert(txt.includes('[سطح مخاطب]'), 'خروجی متنی باید تگ [سطح مخاطب] را شامل شود.');
      assert(txt.includes('[بین‌المللی]'), 'خروجی متنی باید تگ [بین‌المللی] را شامل شود.');
      assert(txt.includes('[تاریخ نشر]'), 'خروجی متنی باید تگ [تاریخ نشر] را شامل شود.');
      assert(txt.includes('[سال ساخت]'), 'خروجی متنی باید تگ [سال ساخت] را شامل شود.');
      assert(txt.includes('[گوینده]'), 'خروجی متنی باید تگ [گوینده] را شامل شود.');
      assert(txt.includes('[تاریخ بازبینی]'), 'خروجی متنی باید تگ [تاریخ بازبینی] را شامل شود.');

      const roundTripped = parseSmartImportText(
        txt,
        {
          topics: taxonomy.topics,
          tags: taxonomy.tags,
          persons: taxonomy.persons,
          ageGroups: taxonomy.ageGroups,
          impactLevels: taxonomy.impactLevels,
        },
        normalizer,
      );
      assert(roundTripped.isValid, 'خروجی متنی مرحله ۴۲ باید بدون خطا در parseSmartImportText بازخوانی شود.');
      assertEqual(roundTripped.draft.sources[0]?.url, 'https://example.com/src42', 'لینک منبع حتی با وجود | در عنوان باید سالم بازخوانی شود.');
      assertEqual(roundTripped.draft.impactTier, 'nab', 'impactTier در رفت‌وبرگشت باید nab بماند.');
      assertEqual(roundTripped.draft.targetGender, 'female', 'targetGender در رفت‌وبرگشت باید female بماند.');
      assertEqual(roundTripped.draft.audienceLevel, 'elite', 'audienceLevel در رفت‌وبرگشت باید elite بماند.');
      assertEqual(roundTripped.draft.isInternational, true, 'isInternational در رفت‌وبرگشت باید true بماند.');
      assertEqual(roundTripped.draft.durationSeconds, 305, 'durationSeconds در رفت‌وبرگشت باید ۳۰۵ ثانیه بماند.');
      assertEqual(roundTripped.draft.productionYear, 1404, 'productionYear در رفت‌وبرگشت باید ۱۴۰۴ بماند.');
      assertEqual(roundTripped.draft.speakerName, 'استاد رحیم‌پور', 'speakerName در رفت‌وبرگشت حفظ شود.');
      assertEqual(roundTripped.draft.publishedDate, '1404/10/01', 'publishedDate در رفت‌وبرگشت حفظ شود.');
      assertEqual(roundTripped.draft.reviewDueDate, '1405/10/01', 'reviewDueDate در رفت‌وبرگشت حفظ شود.');
    },
  },
  {
    id: 'stage42-guardrails-and-i18n-integrity',
    nameKey: 'tests.stage42.guardrailsAndI18nIntegrity.name',
    descriptionKey: 'tests.stage42.guardrailsAndI18nIntegrity.desc',
    run: async () => {
      // 1. Config & DB version
      assert(
        envConfig.stageNumber >= 42,
        `envConfig.stageNumber باید >= 42 باشد (فعلی: ${envConfig.stageNumber}).`,
      );
      assert(
        envConfig.totalStages >= 42,
        `envConfig.totalStages باید >= 42 باشد (فعلی: ${envConfig.totalStages}).`,
      );
      assert(
        envConfig.databaseVersion >= 28,
        `envConfig.databaseVersion باید >= 28 باشد (فعلی: ${envConfig.databaseVersion}).`,
      );

      // 2. Locked guardrails: FEATURE_FLAG_KEYS (7), ALL_PERMISSION_KEYS (10), 3-state ContentStatus
      assertEqual(FEATURE_FLAG_KEYS.length, 7, 'FEATURE_FLAG_KEYS باید دقیقاً ۷ کلید بماند.');
      assertEqual(ALL_PERMISSION_KEYS.length, 10, 'ALL_PERMISSION_KEYS باید دقیقاً ۱۰ کلید بماند.');
      assertEqual(ContentStatus.Draft, 1, 'ContentStatus.Draft باید ۱ باشد.');
      assertEqual(ContentStatus.Published, 2, 'ContentStatus.Published باید ۲ باشد.');
      assertEqual(ContentStatus.Archived, 3, 'ContentStatus.Archived باید ۳ باشد.');
      const numericStatuses = Object.values(ContentStatus).filter((v) => typeof v === 'number');
      assertEqual(numericStatuses.length, 3, 'ContentStatus باید دقیقاً ۳ وضعیت ساده (Draft/Published/Archived) داشته باشد.');

      // 3. CSP validation
      const cspResult = validateCspPolicy(STAGE42_CSP_POLICY);
      assert(
        cspResult.isValid,
        `سیاست CSP پروژه باید معتبر باشد: ${cspResult.issues.join(', ')}`,
      );

      // 4. Modular i18n zero-overlap & intentional en.ts omission of health.card.logs.title
      assert(
        !('health.card.logs.title' in enResources),
        'کلید health.card.logs.title باید عمداً در en.ts حذف‌شده بماند (سازگاری با تست مرحله ۳۰).',
      );

      const pubKeys = new Set(Object.keys(faPublicResources));
      const adminKeys = new Set(Object.keys(faAdminResources));
      const healthKeys = new Set(Object.keys(faHealthTestsResources));

      for (const k of pubKeys) {
        assert(!adminKeys.has(k), `کلید تکراری بین fa/public و fa/admin: ${k}`);
        assert(!healthKeys.has(k), `کلید تکراری بین fa/public و fa/healthTests: ${k}`);
      }
      for (const k of adminKeys) {
        assert(!healthKeys.has(k), `کلید تکراری بین fa/admin و fa/healthTests: ${k}`);
      }

      // 5. Lazy test registry covers stages 1..42
      assert(
        STAGE_TEST_LOADERS.length >= 42,
        `STAGE_TEST_LOADERS باید حداقل ۴۲ مرحله داشته باشد (فعلی: ${STAGE_TEST_LOADERS.length}).`,
      );
      for (let stage = 1; stage <= 42; stage += 1) {
        assert(
          STAGE_TEST_LOADERS.some((entry) => entry.stage === stage),
          `مرحله ${stage} باید در STAGE_TEST_LOADERS ثبت شده باشد.`,
        );
      }
    },
  },
];
