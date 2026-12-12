import type { IAdminRepository } from '../core/abstractions/adminRepository';
import type { IClock } from '../core/abstractions/IClock';
import type { ILogger } from '../core/abstractions/ILogger';
import type {
  ISearchSynonymRepository,
  IZeroResultRadarRepository,
} from '../core/abstractions/searchEnhancementsRepository';
import type { AppUser, UserRole } from '../core/domain/auth';
import {
  ContentStatus,
  type ContentAgeGroup,
  type ContentItem,
} from '../core/domain/content';
import type { LogEntry, LogLevel } from '../core/domain/LogEntry';
import { ALL_PERMISSION_KEYS, type PermissionKey, type StaffPermission } from '../core/domain/permissions';
import {
  DEFAULT_SEARCH_SYNONYM_GROUPS,
  MAX_ZERO_RESULT_RECORDS,
  type SearchSynonymGroup,
  type ZeroResultSearchRecord,
} from '../core/domain/searchEnhancements';
import {
  FEATURE_FLAG_KEYS,
  type FeatureFlag,
  type FeatureFlagKey,
  type SiteSetting,
} from '../core/domain/settings';
import {
  AGE_COOKIE_MAX_AGE_SECONDS,
  AGE_COOKIE_NAME,
  resolveEffectiveAgeGroup,
  selectAgeGroupAsync,
  shouldShowAgeGate,
} from '../core/services/ageContextService';
import {
  compareCanonicalAgePriority,
  evaluatePortalAgeMatch,
} from '../core/services/ageRuleService';
import { subscribeCatalogInvalidation } from '../core/services/catalogCacheInvalidation';
import {
  ContentCatalogService,
  queryPublicCatalog,
  type CatalogDataset,
} from '../core/services/contentCatalogService';
import { PermissionPolicyService } from '../core/services/permissionPolicyService';
import { SearchNormalizer } from '../core/services/searchNormalizer';
import {
  expandQueryWithSynonyms,
  SearchSynonymService,
} from '../core/services/searchSynonymService';
import { validateCspPolicy } from '../core/services/securityAuditService';
import { SettingsManagementService } from '../core/services/settingsManagementService';
import {
  buildSmartImportPrompt,
  parseSmartImportText,
} from '../core/services/smartImportParser';
import {
  buildSurvivalContentsCsv,
  buildSurvivalExcelXml,
  buildSurvivalSmartTemplateTxt,
  computeSurvivalCounts,
  formatCanonicalAgeLabelsForExport,
  type PortableSurvivalDataset,
  type PortableSurvivalExportMeta,
} from '../core/services/survivalExportSerializer';
import {
  buildZeroResultRadarCsv,
  resolveZeroResultAgeScope,
  ZeroResultRadarService,
} from '../core/services/zeroResultRadarService';
import { envConfig } from '../infrastructure/config/envConfig';
import { EXCLUDED_SNAPSHOT_STORES } from '../infrastructure/data/IndexedDbBackupSnapshotProvider';
import {
  applyMigrations,
  DATABASE_MIGRATIONS,
  STAGE43B_OBJECT_STORES,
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

const STAGE43B_CSP_POLICY =
  "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob: data: https:; font-src 'self' data:; connect-src 'self' blob: data: https:; frame-src 'self' blob: https://www.aparat.com https://aparat.com; object-src 'self' blob:; base-uri 'self'";

class MutableClock implements IClock {
  private currentMs: number;
  constructor(initialIso: string) {
    this.currentMs = new Date(initialIso).getTime();
  }
  public advanceMs(ms: number): void {
    this.currentMs += ms;
  }
  public now(): Date {
    return new Date(this.currentMs);
  }
  public nowUtcIso(): string {
    return new Date(this.currentMs).toISOString();
  }
  public nowJalali(): string {
    return '1405/01/01 12:00:00';
  }
  public toJalali(_date: Date): string {
    return '1405/01/01 12:00:00';
  }
}

class MemoryLogger implements ILogger {
  public entries: LogEntry[] = [];
  public log(level: LogLevel, message: string, details?: Record<string, unknown>): LogEntry {
    const entry: LogEntry = {
      id: `s43b-${this.entries.length + 1}`,
      level,
      message,
      utcTimestamp: new Date().toISOString(),
      jalaliTimestamp: '1405/01/01 12:00:00',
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

class InMemorySynonymRepo implements ISearchSynonymRepository {
  private nextId = 1;
  private groups: SearchSynonymGroup[] = [];

  public async getAllSynonymGroupsAsync(): Promise<SearchSynonymGroup[]> {
    return this.groups.map((g) => ({ ...g, terms: [...g.terms] }));
  }
  public async getSynonymGroupByIdAsync(id: number): Promise<SearchSynonymGroup | null> {
    const found = this.groups.find((g) => g.id === id);
    return found ? { ...found, terms: [...found.terms] } : null;
  }
  public async createSynonymGroupAsync(
    input: Omit<SearchSynonymGroup, 'id'>,
  ): Promise<SearchSynonymGroup> {
    const created: SearchSynonymGroup = { ...input, id: this.nextId++, terms: [...input.terms] };
    this.groups.push(created);
    return { ...created, terms: [...created.terms] };
  }
  public async updateSynonymGroupAsync(
    group: SearchSynonymGroup,
  ): Promise<SearchSynonymGroup> {
    this.groups = this.groups.map((g) =>
      g.id === group.id ? { ...group, terms: [...group.terms] } : g,
    );
    return { ...group, terms: [...group.terms] };
  }
  public async deleteSynonymGroupAsync(id: number): Promise<void> {
    this.groups = this.groups.filter((g) => g.id !== id);
  }
}

class InMemoryRadarRepo implements IZeroResultRadarRepository {
  private map = new Map<string, ZeroResultSearchRecord>();

  public async getAllZeroResultRecordsAsync(): Promise<ZeroResultSearchRecord[]> {
    return Array.from(this.map.values()).map((r) => ({ ...r }));
  }
  public async getZeroResultRecordByKeyAsync(
    key: string,
  ): Promise<ZeroResultSearchRecord | null> {
    const found = this.map.get(key);
    return found ? { ...found } : null;
  }
  public async upsertZeroResultRecordAsync(
    record: ZeroResultSearchRecord,
  ): Promise<ZeroResultSearchRecord> {
    this.map.set(record.key, { ...record });
    return { ...record };
  }
  public async deleteZeroResultRecordByKeyAsync(key: string): Promise<void> {
    this.map.delete(key);
  }
  public async clearZeroResultRecordsAsync(): Promise<void> {
    this.map.clear();
  }
}

function makeUser(
  id: number,
  role: UserRole,
  ageGroupId: number | null = 3,
): AppUser {
  return {
    id,
    displayName: `کاربر ${id}`,
    email: `u${id}@example.com`,
    normalizedEmail: `u${id}@example.com`,
    emailConfirmed: true,
    phoneNumber: null,
    normalizedPhoneNumber: null,
    phoneNumberConfirmed: false,
    passwordHash: 'hash',
    passwordSalt: 'salt',
    role,
    ageGroupId,
    personalizationEnabled: true,
    isActive: true,
    mustChangePassword: false,
    failedLoginCount: 0,
    lockoutEnd: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    lastLoginAt: null,
  };
}

function makePublishedContent(
  id: number,
  overrides: Partial<ContentItem> = {},
): ContentItem {
  const iso =
    overrides.publishedAt ??
    `2026-02-${String(Math.min(28, Math.max(1, id))).padStart(2, '0')}T10:00:00.000Z`;
  return {
    id,
    title: `محتوای نمونه ${id}`,
    slug: `sample-43b-${id}`,
    summary: `خلاصه نمونه ${id}`,
    body: '<p>متن آزمایشی مرحله ۴۳ب</p>',
    format: 'Article',
    status: ContentStatus.Published,
    thumbnailKey: null,
    readWatchMinutes: 4,
    impactLevelId: 1,
    impactTier: 'normal',
    isFeatured: false,
    viewCount: 0,
    likeCount: 0,
    downloadCount: 0,
    languageCode: 'fa',
    targetGender: 'all',
    audienceLevel: 'public',
    isInternational: false,
    publishedAt: iso,
    createdById: 1,
    createdAt: iso,
    updatedAt: iso,
    searchText: `محتوای نمونه ${id}`,
    ...overrides,
  };
}

function makePolicyService(
  grantedPermissionsByUser: Record<number, PermissionKey[]> = {},
): PermissionPolicyService {
  const logger = new MemoryLogger();
  const mockAdminRepo = {
    async getStaffPermissionsByUserId(userId: number): Promise<StaffPermission[]> {
      return (grantedPermissionsByUser[userId] ?? []).map((permissionKey, idx) => ({
        id: idx + 1,
        userId,
        permissionKey,
        grantedById: 1,
        grantedAt: '2026-01-01T00:00:00.000Z',
      }));
    },
  } as unknown as IAdminRepository;
  return new PermissionPolicyService(mockAdminRepo, logger);
}

function openTempIdb(name: string, version: number): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, version);
    req.onupgradeneeded = (event) => {
      const db = req.result;
      applyMigrations(db, event.oldVersion ?? 0, version, req.transaction);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open test IndexedDB'));
  });
}

function deleteTempIdb(name: string): Promise<void> {
  return new Promise((resolve) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
  });
}

export const stage43bTests: readonly UnitTestCase[] = [
  {
    id: 'stage43b.portalAgeHardeningAndZeroLeak',
    nameKey: 'tests.stage43b.portalAgeHardeningAndZeroLeak.name',
    descriptionKey: 'tests.stage43b.portalAgeHardeningAndZeroLeak.desc',
    run: async () => {
      const child = INITIAL_AGE_GROUPS.find((g) => g.key === 'child')!;
      const teen = INITIAL_AGE_GROUPS.find((g) => g.key === 'teen')!;
      const youth = INITIAL_AGE_GROUPS.find((g) => g.key === 'youth')!;
      const adult = INITIAL_AGE_GROUPS.find((g) => g.key === 'adult')!;

      // 1. Unified evaluatePortalAgeMatch + compareCanonicalAgePriority
      const exclusiveYouth = evaluatePortalAgeMatch([adult.id], youth, INITIAL_AGE_GROUPS, {
        strictAgeFilter: true,
      });
      assert(exclusiveYouth.allowed, 'محتوای دارای برچسب میراث adult باید برای جوان نمایش داده شود.');
      assertEqual(exclusiveYouth.priorityGroup, 1, 'میراث adult تنها باید در گروه اولویت ۱ باشد.');
      assert(exclusiveYouth.isExclusiveTarget, 'isExclusiveTarget باید برای adult-only در جوان true باشد.');

      const sharedTeenYouth = evaluatePortalAgeMatch(
        [teen.id, youth.id],
        youth,
        INITIAL_AGE_GROUPS,
        { strictAgeFilter: true },
      );
      assert(sharedTeenYouth.allowed, 'محتوای مشترک نوجوان+جوان باید برای جوان قابل مشاهده باشد.');
      assertEqual(sharedTeenYouth.priorityGroup, 1, 'محتوای مشترک هم‌رده باید اولویت ۱ داشته باشد.');
      assert(!sharedTeenYouth.isExclusiveTarget, 'محتوای مشترک نباید اختصاصی تلقی شود.');

      const wrongAgeChildInYouth = evaluatePortalAgeMatch(
        [child.id],
        youth,
        INITIAL_AGE_GROUPS,
        { strictAgeFilter: true },
      );
      assert(
        !wrongAgeChildInYouth.allowed,
        'در حالت strictAgeFilter (عدم نشت)، محتوای کودک نباید در رده جوان نشت کند.',
      );

      assert(
        compareCanonicalAgePriority(
          {
            priorityGroup: exclusiveYouth.priorityGroup,
            isExclusiveAgeMatch: exclusiveYouth.isExclusiveTarget,
          },
          {
            priorityGroup: sharedTeenYouth.priorityGroup,
            isExclusiveAgeMatch: sharedTeenYouth.isExclusiveTarget,
          },
        ) < 0,
        'اولویت اختصاصی باید اکیداً بالاتر از مشترک باشد.',
      );

      // 2. Hard age boundary in non-Persian UI mode (en):
      // Wrong-age item with isInternational=true & languageCode='en' MUST NEVER leak into child filter;
      // Within allowed pool & same international tier, exclusive child still ranks ahead of newer shared child+teen,
      // and when child pool has only Persian items, it falls back to child Persian without leaking youth EN!
      const exclusiveChildEn = makePublishedContent(1, {
        title: 'Exclusive Child English Story',
        languageCode: 'en',
        isInternational: true,
        publishedAt: '2026-01-05T10:00:00.000Z',
      });
      const sharedChildTeenEn = makePublishedContent(2, {
        title: 'Shared Child+Teen English Story',
        languageCode: 'en',
        isInternational: true,
        publishedAt: '2026-02-20T10:00:00.000Z',
      });
      const wrongAgeYouthEnIntl = makePublishedContent(3, {
        title: 'Youth International English Lecture',
        languageCode: 'en',
        isInternational: true,
        publishedAt: '2026-02-25T10:00:00.000Z',
      });

      const dataset: CatalogDataset = {
        items: [exclusiveChildEn, sharedChildTeenEn, wrongAgeYouthEnIntl],
        topics: [],
        tags: [],
        persons: [],
        impactLevels: INITIAL_IMPACT_LEVELS,
        ageGroups: INITIAL_AGE_GROUPS,
        contentTopics: [],
        contentTags: [],
        contentPersons: [],
        contentAgeGroups: [
          { contentId: 1, ageGroupId: child.id },
          { contentId: 2, ageGroupId: child.id },
          { contentId: 2, ageGroupId: teen.id },
          { contentId: 3, ageGroupId: youth.id },
        ],
        files: [],
      };

      const enCatalog = queryPublicCatalog(dataset, {
        activeAgeGroup: child,
        filterAgeGroupIds: [child.id],
        language: 'en',
      });

      assertEqual(
        enCatalog.totalCount,
        2,
        'در زبان انگلیسی با فیلتر کودک، محتوای بین‌المللی رده جوان هرگز نباید نشت کند.',
      );
      assert(
        !enCatalog.items.some((e) => e.item.id === 3),
        'آیتم رده جوان نباید در خروجی فیلتر کودک وجود داشته باشد.',
      );
      assertEqual(
        enCatalog.items[0].item.id,
        1,
        'در همان مجموعه مجاز سنی، محتوای اختصاصی کودک باید بالاتر از مشترک قرار بگیرد.',
      );

      // Even when child has ZERO en/international items (only fa), youth EN item MUST NOT leak!
      const onlyFaChild = makePublishedContent(4, {
        title: 'داستان فارسی کودک',
        languageCode: 'fa',
        isInternational: false,
      });
      const fallbackEnCatalog = queryPublicCatalog(
        {
          ...dataset,
          items: [onlyFaChild, wrongAgeYouthEnIntl],
          contentAgeGroups: [
            { contentId: 4, ageGroupId: child.id },
            { contentId: 3, ageGroupId: youth.id },
          ],
        },
        {
          activeAgeGroup: child,
          filterAgeGroupIds: [child.id],
          language: 'en',
        },
      );
      assertEqual(fallbackEnCatalog.totalCount, 1, 'فقط محتوای مجاز رده کودک باید نمایش داده شود.');
      assertEqual(fallbackEnCatalog.items[0].item.id, 4, 'محتوای انگلیسی رده جوان نباید در fallback کودک نشت کند.');

      // 3. Preserve all existing ageContextService exports
      assertEqual(AGE_COOKIE_NAME, 'ma_age', 'AGE_COOKIE_NAME باید حفظ شود.');
      assert(AGE_COOKIE_MAX_AGE_SECONDS > 0, 'AGE_COOKIE_MAX_AGE_SECONDS باید حفظ شود.');
      assertEqual(typeof resolveEffectiveAgeGroup, 'function', 'resolveEffectiveAgeGroup باید حفظ شود.');
      assertEqual(typeof shouldShowAgeGate, 'function', 'shouldShowAgeGate باید حفظ شود.');
      assertEqual(typeof selectAgeGroupAsync, 'function', 'selectAgeGroupAsync باید حفظ شود.');
    },
  },

  {
    id: 'stage43b.smartImportAndSurvivalExportCanonicalAges',
    nameKey: 'tests.stage43b.smartImportAndSurvivalExportCanonicalAges.name',
    descriptionKey: 'tests.stage43b.smartImportAndSurvivalExportCanonicalAges.desc',
    run: async () => {
      const normalizer = new SearchNormalizer();
      const child = INITIAL_AGE_GROUPS.find((g) => g.key === 'child')!;
      const youth = INITIAL_AGE_GROUPS.find((g) => g.key === 'youth')!;
      const adult = INITIAL_AGE_GROUPS.find((g) => g.key === 'adult')!;
      const lookup = {
        topics: [],
        tags: [],
        persons: [],
        impactLevels: INITIAL_IMPACT_LEVELS,
        ageGroups: INITIAL_AGE_GROUPS,
      };

      // 1. Smart Import maps بزرگسال / adult / جوان ۱۶+ cleanly to youth with zero warnings
      const template = [
        '[شروع قالب]',
        '[عنوان] راهنمای تفکر نقاد برای جوانان و بزرگسالان',
        '[خلاصه] چکیده‌ای دقیق برای تست نگاشت یکپارچه رده سنی در مرحله ۴۳ب.',
        '[قالب] مقاله',
        '[رده‌ی سنی] بزرگسال، adult، جوان ۱۶+',
        '[اثرگذاری] ناب',
        '[متن کامل]',
        'متن نمونه برای تأیید نگاشت بی‌هشدار بزرگسال به جوان.',
        '[پایان قالب]',
      ].join('\n');

      const parsed = parseSmartImportText(template, lookup, normalizer);

      assert(parsed.isValid, 'پارس قالب باید معتبر (isValid=true) باشد.');
      assertEqual(
        parsed.draft.ageGroupIds.length,
        1,
        'مقادیر بزرگسال، adult و جوان ۱۶+ باید به یک شناسه واحد deduplicate شوند.',
      );
      assertEqual(
        parsed.draft.ageGroupIds[0],
        youth.id,
        'شناسه نگاشت‌شده برای بزرگسال باید youth.id باشد.',
      );
      assertEqual(
        parsed.warnings.length,
        0,
        'نگاشت بزرگسال/adult به جوان نباید هیچ هشداری تولید کند.',
      );

      // Prompt helper mentions the 3 canonical groups
      const prompt = buildSmartImportPrompt(
        {
          header: 'راهنمای تولید قالب',
          templateBlock: '[شروع قالب]\n[پایان قالب]',
          rulesBlock: 'قوانین',
          siteListsHeading: 'فهرست سایت',
          siteTopicsLabel: 'موضوعات',
          siteAgeGroupsLabel: 'رده‌های سنی',
          siteImpactLevelsLabel: 'اثرگذاری',
          siteEmptyFallback: 'خالی',
        },
        {
          includeSiteLists: true,
          activeAgeGroups: INITIAL_AGE_GROUPS,
        },
      );
      assert(
        prompt.includes('کودک ۴ تا ۹') &&
          prompt.includes('نوجوان ۱۰ تا ۱۵') &&
          prompt.includes('جوان ۱۶+'),
        'پرامپت ورود هوشمند باید ۳ گروه سنی استاندارد را معرفی کند.',
      );

      // 2. Stage 40 Survival Export canonical 3-group age labels (Excel, CSV, Smart-Template + round-trip)
      const canonicalLabelText = formatCanonicalAgeLabelsForExport([child, adult, youth]);
      assertEqual(
        canonicalLabelText,
        'کودک ۴ تا ۹، جوان ۱۶+',
        'formatCanonicalAgeLabelsForExport باید میراث adult و youth را در «جوان ۱۶+» ادغام کند.',
      );

      const exportItem = makePublishedContent(77, {
        title: 'آرشیو آزمون بقای داده ۴۳ب',
        summary: 'خلاصه آرشیو بقای داده با رده سنی یکپارچه.',
        impactTier: 'nab',
      });
      const exportDataset: PortableSurvivalDataset = {
        contents: [exportItem],
        sources: [],
        files: [],
        contentTopics: [],
        contentTags: [],
        contentPersons: [],
        contentAgeGroups: [
          { contentId: 77, ageGroupId: adult.id },
          { contentId: 77, ageGroupId: youth.id },
        ],
        topics: [],
        tags: [],
        persons: [],
        ageGroups: [...INITIAL_AGE_GROUPS],
        impactLevels: [...INITIAL_IMPACT_LEVELS],
        filmInfos: [],
        bookInfos: [],
        collections: [],
        collectionItems: [],
        translations: [],
        games: [],
        gameAgeGroups: [{ gameId: 1, ageGroupId: adult.id }],
        comments: [],
        contentRequests: [],
        heroSlides: [],
        homeShelves: [],
        staticPages: [],
        announcements: [],
        publicSiteSettings: [{ key: 'Site.Title', value: 'رسام' }],
        featureFlags: INITIAL_FEATURE_FLAGS.map((f) => ({ ...f })),
        publicUsers: [],
      };
      const exportMeta: PortableSurvivalExportMeta = {
        exportedAtUtc: '2026-03-01T10:00:00.000Z',
        appName: 'رسام',
        stageNumber: envConfig.stageNumber,
        databaseVersion: envConfig.databaseVersion,
        trigger: 'Manual',
        counts: computeSurvivalCounts(exportDataset),
      };

      const csv = buildSurvivalContentsCsv(exportDataset);
      assert(csv.includes('جوان ۱۶+'), 'خروجی CSV بقای داده باید برچسب استاندارد «جوان ۱۶+» داشته باشد.');
      assert(!csv.includes('بزرگسال'), 'خروجی CSV نباید برچسب قدیمی «بزرگسال» را نمایش دهد.');

      const excel = buildSurvivalExcelXml(exportDataset, exportMeta);
      assert(excel.includes('جوان ۱۶+'), 'خروجی اکسل RTL باید برچسب استاندارد «جوان ۱۶+» داشته باشد.');

      const txt = buildSurvivalSmartTemplateTxt(exportDataset, exportMeta);
      assert(txt.includes('جوان ۱۶+'), 'خروجی .txt باید برچسب استاندارد «جوان ۱۶+» تولید کند.');

      const roundTripped = parseSmartImportText(txt, lookup, normalizer);
      assert(roundTripped.isValid, 'بازخوانی Round-Trip قالب .txt باید معتبر باشد.');
      assertEqual(
        roundTripped.draft.ageGroupIds[0],
        youth.id,
        'Round-Trip برچسب «جوان ۱۶+» باید دقیقاً به youth.id نگاشت شود.',
      );
      assertEqual(roundTripped.warnings.length, 0, 'Round-Trip نباید هشداری تولید کند.');
    },
  },

  {
    id: 'stage43b.searchSynonymsAndCacheInvalidation',
    nameKey: 'tests.stage43b.searchSynonymsAndCacheInvalidation.name',
    descriptionKey: 'tests.stage43b.searchSynonymsAndCacheInvalidation.desc',
    run: async () => {
      const clock = new MutableClock('2026-03-01T10:00:00.000Z');
      const logger = new MemoryLogger();
      const normalizer = new SearchNormalizer();
      const synonymRepo = new InMemorySynonymRepo();
      const policy = makePolicyService();
      const superAdmin = makeUser(1, 'SuperAdmin');
      const synonymService = new SearchSynonymService({
        repository: synonymRepo,
        policyService: policy,
        clock,
        logger,
      });

      const seededCount = await synonymService.ensureDefaultSynonymsSeededAsync();
      assertEqual(
        seededCount,
        DEFAULT_SEARCH_SYNONYM_GROUPS.length,
        'باید همه گروه‌های مترادف پیش‌فرض seed شوند.',
      );

      const activeGroups = await synonymService.getActiveSynonymGroupsAsync();

      // 1. Single-word & multi-word query-time expansion
      const cartoonExpanded = expandQueryWithSynonyms('کارتون', activeGroups);
      assertEqual(cartoonExpanded.length, 1, 'کارتون باید به ۱ گروه بسط یابد.');
      assert(
        cartoonExpanded[0].includes('انیمیشن') && cartoonExpanded[0].includes('پویانمایی'),
        'جستجوی «کارتون» باید شامل «انیمیشن» و «پویانمایی» شود.',
      );

      const aiExpanded = expandQueryWithSynonyms('هوش مصنوعی', activeGroups);
      assertEqual(aiExpanded.length, 1, 'عبارت چندکلمه‌ای «هوش مصنوعی» باید به‌عنوان یک گروه بسط یابد.');
      assert(
        aiExpanded[0].includes('ai'),
        'عبارت «هوش مصنوعی» باید به «ai» بسط یابد.',
      );

      // 2. End-to-end catalog search with synonyms
      const animationItem = makePublishedContent(10, {
        title: 'انیمیشن کوتاه ماجراجویی',
        summary: 'یک اثر جذاب برای کودکان',
        searchText: 'انیمیشن کوتاه ماجراجویی یک اثر جذاب برای کودکان',
      });
      const aiItem = makePublishedContent(11, {
        title: 'کارگاه آشنایی با AI در آموزش',
        summary: 'مروری بر ابزارهای مدرن',
        searchText: 'کارگاه آشنایی با AI در آموزش مروری بر ابزارهای مدرن',
      });

      const dataset: CatalogDataset = {
        items: [animationItem, aiItem],
        topics: [],
        tags: [],
        persons: [],
        impactLevels: INITIAL_IMPACT_LEVELS,
        ageGroups: INITIAL_AGE_GROUPS,
        contentTopics: [],
        contentTags: [],
        contentPersons: [],
        contentAgeGroups: [] as ContentAgeGroup[],
        files: [],
      };

      const resCartoon = queryPublicCatalog(
        { ...dataset, synonymGroups: activeGroups },
        { activeAgeGroup: null, query: 'کارتون' },
      );
      assertEqual(resCartoon.totalCount, 1, 'جستجوی «کارتون» باید محتوای «انیمیشن» را پیدا کند.');
      assertEqual(resCartoon.items[0].item.id, 10, 'آیتم یافت‌شده باید انیمیشن کوتاه باشد.');

      const resAi = queryPublicCatalog(
        { ...dataset, synonymGroups: activeGroups },
        { activeAgeGroup: null, query: 'هوش مصنوعی' },
      );
      assertEqual(resAi.totalCount, 1, 'جستجوی «هوش مصنوعی» باید محتوای «AI» را پیدا کند.');
      assertEqual(resAi.items[0].item.id, 11, 'آیتم یافت‌شده باید کارگاه AI باشد.');

      // 3. Disabled synonym group must NOT expand
      const disabledGroups = activeGroups.map((g) => ({ ...g, enabled: false }));
      const resDisabled = queryPublicCatalog(
        { ...dataset, synonymGroups: disabledGroups },
        { activeAgeGroup: null, query: 'کارتون' },
      );
      assertEqual(resDisabled.totalCount, 0, 'گروه مترادف غیرفعال نباید در جستجو اثر بگذارد.');

      // 4. Automatic Stage 39 ContentCatalogService cache invalidation on Synonym & Settings mutations
      const mockContentRepo = {
        getAllContentItems: async () => [animationItem, aiItem],
        getAllContentTopics: async () => [],
        getAllContentTags: async () => [],
        getAllContentPersons: async () => [],
        getAllContentAgeGroups: async () => [],
        getAllContentFiles: async () => [],
        getAllFiles: async () => [],
      };
      const mockTaxRepo = {
        getAllTopics: async () => [],
        getAllTags: async () => [],
        getAllPersons: async () => [],
        getAllImpactLevels: async () => INITIAL_IMPACT_LEVELS,
        getAllAgeGroups: async () => INITIAL_AGE_GROUPS,
      };
      const flagMap = new Map<FeatureFlagKey, FeatureFlag>(
        INITIAL_FEATURE_FLAGS.map((f) => [f.key, { ...f }]),
      );
      const settingsList: SiteSetting[] = INITIAL_SITE_SETTINGS.map((s) => ({ ...s }));
      const mockAdminRepo = {
        getAllFeatureFlags: async () => Array.from(flagMap.values()),
        upsertFeatureFlag: async (flag: FeatureFlag) => {
          flagMap.set(flag.key, { ...flag });
        },
        getAllSiteSettings: async () => [...settingsList],
        getSiteSettingByKey: async (key: string) =>
          settingsList.find((s) => s.key === key) ?? null,
        upsertSiteSettings: async (settings: SiteSetting[]) => {
          for (const s of settings) {
            const idx = settingsList.findIndex((x) => x.key === s.key);
            if (idx === -1) settingsList.push({ ...s });
            else settingsList[idx] = { ...s };
          }
        },
        getAllAgeGroups: async () => INITIAL_AGE_GROUPS,
      } as unknown as IAdminRepository;

      const catalogService = new ContentCatalogService(
        mockContentRepo as never,
        mockTaxRepo as never,
        mockAdminRepo,
        normalizer,
        {
          clock,
          searchSynonymRepository: synonymRepo,
        },
      );

      // Warm cache
      const beforeNewSyn = await catalogService.queryCatalogAsync({
        activeAgeGroup: null,
        query: 'رباتیک',
      });
      assertEqual(beforeNewSyn.result.totalCount, 0, 'پیش از ثبت مترادف، «رباتیک» نباید نتیجه‌ای بدهد.');
      await catalogService.queryCatalogAsync({ activeAgeGroup: null, query: 'رباتیک' });
      assertEqual(catalogService.getPerformanceStats().cacheHits, 1, 'پرس‌وجوی دوم باید از کش گرم باشد.');

      // Add synonym mapping رباتیک <-> AI -> must auto-invalidate catalog cache!
      const createdSyn = await synonymService.createSynonymGroupAsync(superAdmin, {
        terms: ['رباتیک', 'AI'],
        enabled: true,
      });
      assert(createdSyn.ok, 'ثبت گروه مترادف جدید توسط مدیرکل باید موفق باشد.');
      assert(
        !catalogService.getPerformanceStats().isCacheWarm,
        'ثبت مترادف باید کش کاتالوگ مرحله ۳۹ را به‌صورت خودکار باطل کند.',
      );

      const afterNewSyn = await catalogService.queryCatalogAsync({
        activeAgeGroup: null,
        query: 'رباتیک',
      });
      assertEqual(
        afterNewSyn.result.totalCount,
        1,
        'بلافاصله پس از ثبت مترادف جدید، جستجوی «رباتیک» باید محتوای AI را بیابد.',
      );

      // Settings mutation must also notify catalog invalidation
      let settingsInvalidated = false;
      const unsub = subscribeCatalogInvalidation(mockAdminRepo, () => {
        settingsInvalidated = true;
      });
      const settingsService = new SettingsManagementService(mockAdminRepo, logger, policy);
      const toggleRes = await settingsService.toggleFeatureFlag(
        superAdmin,
        FEATURE_FLAG_KEYS[0],
        true,
      );
      unsub();
      assert(toggleRes.ok, 'تغییر FeatureFlag باید موفق باشد.');
      assert(settingsInvalidated, 'تغییر تنظیمات/پرچم باید کش کاتالوگ را باطل کند.');

      // 5. v30 migration & .bak inclusion verification
      const v30 = DATABASE_MIGRATIONS.find((m) => m.version === 30);
      assert(Boolean(v30), 'مهاجرت نسخه ۳۰ (v30) باید در DATABASE_MIGRATIONS ثبت شده باشد.');
      assert(
        STAGE43B_OBJECT_STORES.includes(STORE_NAMES.SEARCH_SYNONYMS) &&
          STAGE43B_OBJECT_STORES.includes(STORE_NAMES.ZERO_RESULT_SEARCHES),
        'STAGE43B_OBJECT_STORES باید شامل searchSynonyms و zeroResultSearches باشد.',
      );
      assert(
        !EXCLUDED_SNAPSHOT_STORES.has(STORE_NAMES.SEARCH_SYNONYMS) &&
          !EXCLUDED_SNAPSHOT_STORES.has(STORE_NAMES.ZERO_RESULT_SEARCHES),
        'جداول searchSynonyms و zeroResultSearches نباید از پشتیبان .bak مستثنی باشند.',
      );

      // Real IndexedDB v29 -> v30 upgrade when running in browser
      if (typeof indexedDB !== 'undefined') {
        const dbName = `RassamStage43bV30Test_${Date.now()}`;
        try {
          const db29 = await openTempIdb(dbName, 29);
          db29.close();
          const db30 = await openTempIdb(dbName, 30);
          assert(
            db30.objectStoreNames.contains(STORE_NAMES.SEARCH_SYNONYMS),
            'جدول searchSynonyms باید در مهاجرت v30 ساخته شود.',
          );
          assert(
            db30.objectStoreNames.contains(STORE_NAMES.ZERO_RESULT_SEARCHES),
            'جدول zeroResultSearches باید در مهاجرت v30 ساخته شود.',
          );
          db30.close();
        } finally {
          await deleteTempIdb(dbName);
        }
      }
    },
  },

  {
    id: 'stage43b.zeroResultRadarAggregationAndCap',
    nameKey: 'tests.stage43b.zeroResultRadarAggregationAndCap.name',
    descriptionKey: 'tests.stage43b.zeroResultRadarAggregationAndCap.desc',
    run: async () => {
      const clock = new MutableClock('2026-03-01T10:00:00.000Z');
      const logger = new MemoryLogger();
      const radarRepo = new InMemoryRadarRepo();
      const staffNoPerm = makeUser(2, 'Staff');
      const staffAllowed = makeUser(3, 'Staff');
      const superAdmin = makeUser(1, 'SuperAdmin');
      const policy = makePolicyService({
        [staffAllowed.id]: ['dashboard.view'],
      });

      const radarService = new ZeroResultRadarService({
        repository: radarRepo,
        policyService: policy,
        clock,
        logger,
      });

      const child = INITIAL_AGE_GROUPS.find((g) => g.key === 'child')!;
      const teen = INITIAL_AGE_GROUPS.find((g) => g.key === 'teen')!;

      // 1. Age scope resolution
      assertEqual(
        resolveZeroResultAgeScope({
          filterAgeGroupIds: [child.id],
          allAgeGroups: INITIAL_AGE_GROUPS,
        }),
        'child',
        'فیلتر تک‌رده کودک باید ageScope=child برگرداند.',
      );
      assertEqual(
        resolveZeroResultAgeScope({
          filterAgeGroupIds: [child.id, teen.id],
          allAgeGroups: INITIAL_AGE_GROUPS,
        }),
        'all',
        'فیلتر چندرده باید ageScope=all برگرداند.',
      );

      // 2. Min query length (<2 chars rejected)
      const shortRes = await radarService.recordZeroResultSearchAsync({
        rawQuery: 'ا',
        ageScope: 'child',
      });
      assert(!shortRes.recorded && shortRes.reason === 'too_short', 'عبارت ۱ کاراکتری نباید ثبت شود.');

      // 3. Aggregation + short-window deduplication
      const firstHit = await radarService.recordZeroResultSearchAsync({
        rawQuery: 'نجوم کودکانه',
        ageScope: 'child',
      });
      assert(firstHit.recorded && firstHit.record?.count === 1, 'ثبت اول باید count=1 باشد.');

      // Immediate repeat within 10 min dedup window must be skipped
      const dupHit = await radarService.recordZeroResultSearchAsync({
        rawQuery: '  نجوم   كودكانه ',
        ageScope: 'child',
      });
      assert(!dupHit.recorded && dupHit.reason === 'deduplicated', 'تکرار فوری در پنجره ۱۰ دقیقه‌ای باید deduplicate شود.');

      // Advance 11 minutes -> should increment existing record count to 2
      clock.advanceMs(11 * 60 * 1000);
      const secondHit = await radarService.recordZeroResultSearchAsync({
        rawQuery: 'نجوم کودکانه',
        ageScope: 'child',
      });
      assert(secondHit.recorded && secondHit.record?.count === 2, 'پس از پنجره ضدتکرار باید count به ۲ برسد.');

      // Same query in a different ageScope stays separate
      const youthHit = await radarService.recordZeroResultSearchAsync({
        rawQuery: 'نجوم کودکانه',
        ageScope: 'youth',
      });
      assert(youthHit.recorded && youthHit.record?.count === 1, 'رده سنی متفاوت باید رکورد مجزا داشته باشد.');

      // 4. RBAC checks (Guest 404, unauthorized Staff 403, allowed Staff & SuperAdmin 200)
      const guestList = await radarService.listRadarRecordsAsync(null);
      assertEqual(guestList.statusCode, 404, 'مهمان در دسترسی به رادار باید ۴۰۴ بگیرد.');

      const deniedList = await radarService.listRadarRecordsAsync(staffNoPerm);
      assertEqual(deniedList.statusCode, 403, 'همکار بدون مجوز dashboard.view باید ۴۰۳ بگیرد.');

      const allowedList = await radarService.listRadarRecordsAsync(staffAllowed);
      assert(allowedList.ok && allowedList.data?.length === 2, 'همکار دارای dashboard.view باید ۲ رکورد ببیند.');
      assertEqual(allowedList.data![0].count, 2, 'مرتب‌سازی پیش‌فرض باید نزولی بر اساس تعداد تکرار باشد.');

      // 5. Addressed toggle + Formula-safe UTF-8 BOM CSV export
      const formulaHit = await radarService.recordZeroResultSearchAsync({
        rawQuery: '=CMD|calc',
        ageScope: 'all',
        bypassDedupWindow: true,
      });
      assert(formulaHit.recorded, 'عبارت آزمایشی فرمول باید ثبت شود.');

      const markRes = await radarService.setAddressedAsync(
        superAdmin,
        youthHit.record!.key,
        true,
      );
      assert(markRes.ok && markRes.data?.addressed === true, 'تغییر وضعیت به تأمین‌شده باید موفق باشد.');

      const allBeforeCap = (await radarService.listRadarRecordsAsync(superAdmin)).data!;
      const csv = buildZeroResultRadarCsv(allBeforeCap);
      assert(csv.startsWith('\uFEFF'), 'خروجی CSV رادار باید با UTF-8 BOM شروع شود.');
      assert(
        csv.includes("'=CMD|calc"),
        'فرمول تزریقی در CSV رادار باید با پیشوند آپاستروف خنثی شود.',
      );

      // 6. Strict 500-record cap pruning test
      for (let i = 0; i < MAX_ZERO_RESULT_RECORDS + 5; i += 1) {
        clock.advanceMs(1000);
        await radarService.recordZeroResultSearchAsync({
          rawQuery: `عبارت تست سقف ${i}`,
          ageScope: 'teen',
          bypassDedupWindow: true,
        });
      }
      const afterCapAll = await radarRepo.getAllZeroResultRecordsAsync();
      assertEqual(
        afterCapAll.length,
        MAX_ZERO_RESULT_RECORDS,
        'تعداد رکوردهای رادار هرگز نباید از سقف اکید ۵۰۰ عبور کند.',
      );
      assert(
        !afterCapAll.some((r) => r.key === youthHit.record!.key),
        'رکوردهای «تأمین‌شده» باید در اولویت اول هرس شدن هنگام عبور از سقف ۵۰۰ باشند.',
      );
      assert(
        afterCapAll.some((r) => r.key === firstHit.record!.key),
        'رکورد پرتکرار (count=2) و بررسی‌نشده باید پس از هرس شدن حفظ شود.',
      );
    },
  },

  {
    id: 'stage43b.guardrailsAndRegistry',
    nameKey: 'tests.stage43b.guardrailsAndRegistry.name',
    descriptionKey: 'tests.stage43b.guardrailsAndRegistry.desc',
    run: async () => {
      assert(envConfig.stageNumber >= 43, 'stageNumber باید حداقل ۴۳ باشد.');
      assert(envConfig.databaseVersion >= 30, 'databaseVersion باید حداقل ۳۰ (v30) باشد.');
      assertEqual(FEATURE_FLAG_KEYS.length, 7, 'FEATURE_FLAG_KEYS باید دقیقاً ۷ کلید داشته باشد.');
      assertEqual(ALL_PERMISSION_KEYS.length, 10, 'ALL_PERMISSION_KEYS باید دقیقاً ۱۰ کلید داشته باشد.');

      const statusValues = Object.values(ContentStatus).filter((v) => typeof v === 'number');
      assertEqual(statusValues.length, 3, 'وضعیت محتوا باید دقیقاً سه‌حالته (Draft/Published/Archived) بماند.');

      const csp = validateCspPolicy(STAGE43B_CSP_POLICY);
      assert(csp.isValid, 'سیاست CSP پروژه باید معتبر بماند.');

      assert(
        !Object.prototype.hasOwnProperty.call(enResources, 'health.card.logs.title'),
        'کلید health.card.logs.title باید همچنان به‌صورت عمدی در en.ts حذف‌شده بماند.',
      );

      // Zero duplicate keys across the 3 Persian namespaces
      const pubKeys = Object.keys(faPublicResources);
      const adminKeys = Object.keys(faAdminResources);
      const healthKeys = Object.keys(faHealthTestsResources);
      const pubSet = new Set(pubKeys);
      const adminSet = new Set(adminKeys);

      for (const k of adminKeys) {
        assert(!pubSet.has(k), `کلید تکراری بین fa/public و fa/admin یافت شد: ${k}`);
      }
      for (const k of healthKeys) {
        assert(!pubSet.has(k), `کلید تکراری بین fa/public و fa/healthTests یافت شد: ${k}`);
        assert(!adminSet.has(k), `کلید تکراری بین fa/admin و fa/healthTests یافت شد: ${k}`);
      }

      // Stage 43b registered in STAGE_TEST_LOADERS with labelKey
      const stage43bEntry = STAGE_TEST_LOADERS.find(
        (entry) => entry.labelKey === 'health.card.tests.stage43bOption',
      );
      assert(
        Boolean(stage43bEntry),
        'مرحله ۴۳ب باید با labelKey اختصاصی در STAGE_TEST_LOADERS ثبت شده باشد.',
      );
    },
  },
];
