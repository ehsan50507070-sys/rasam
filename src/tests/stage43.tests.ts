import {
  ContentFileKind,
  ContentStatus,
  FileStorageType,
  type ContentAgeGroup,
  type ContentFile,
  type ContentItem,
  type ContentTopic,
} from '../core/domain/content';
import { ALL_PERMISSION_KEYS } from '../core/domain/permissions';
import { FEATURE_FLAG_KEYS } from '../core/domain/settings';
import {
  CANONICAL_AGE_GROUP_DEFS,
  expandAgeGroupIdsWithLegacyAlias,
  getCanonicalDisplayAgeGroups,
  normalizeAgeGroupIdsToCanonical,
  normalizeToCanonicalAgeKey,
  resolveCanonicalAgeGroup,
  type AgeGroup,
  type Topic,
} from '../core/domain/taxonomy';
import {
  applyStrictAgeFilterAndPrioritize,
  isExclusiveAgeGroupTarget,
} from '../core/services/ageRuleService';
import {
  queryPublicCatalog,
  type CatalogDataset,
} from '../core/services/contentCatalogService';
import { validateCspPolicy } from '../core/services/securityAuditService';
import { envConfig } from '../infrastructure/config/envConfig';
import {
  applyMigrations,
  DATABASE_MIGRATIONS,
  STAGE43_MIGRATED_STORES,
  STORE_NAMES,
} from '../infrastructure/data/migrations';
import {
  INITIAL_AGE_GROUPS,
  INITIAL_IMPACT_LEVELS,
} from '../infrastructure/data/seed';
import {
  buildCatalogHash,
  EMPTY_CATALOG_FILTER_STATE,
  parseCatalogHashState,
} from '../web/content/catalogHashParams';
import { enResources } from '../web/resources/en';
import { faAdminResources } from '../web/resources/fa/admin';
import { faHealthTestsResources } from '../web/resources/fa/healthTests';
import { faPublicResources } from '../web/resources/fa/public';
import { STAGE_TEST_LOADERS } from './stageTestRegistry';
import { assert, assertEqual, type UnitTestCase } from './testRunner';

const STAGE43_CSP_POLICY =
  "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob: data: https:; font-src 'self' data:; connect-src 'self' blob: data: https:; frame-src 'self' blob: https://www.aparat.com https://aparat.com; object-src 'self' blob:; base-uri 'self'";

function makePublishedContent(
  id: number,
  overrides: Partial<ContentItem> = {},
): ContentItem {
  const iso = overrides.publishedAt ?? `2026-01-${String(Math.min(28, id)).padStart(2, '0')}T10:00:00.000Z`;
  return {
    id,
    title: `محتوای نمونه ${id}`,
    slug: `sample-content-${id}`,
    summary: `خلاصه محتوای نمونه ${id}`,
    body: '<p>متن نمونه مرحله ۴۳</p>',
    format: 'Article',
    status: ContentStatus.Published,
    thumbnailKey: null,
    readWatchMinutes: 5,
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

function makeBaseDataset(params: {
  items: ContentItem[];
  contentAgeGroups: ContentAgeGroup[];
  topics?: Topic[];
  contentTopics?: ContentTopic[];
  files?: ContentFile[];
  ageGroups?: AgeGroup[];
}): CatalogDataset {
  return {
    items: params.items,
    topics: params.topics ?? [],
    tags: [],
    persons: [],
    impactLevels: INITIAL_IMPACT_LEVELS,
    ageGroups: params.ageGroups ?? INITIAL_AGE_GROUPS,
    contentTopics: params.contentTopics ?? [],
    contentTags: [],
    contentPersons: [],
    contentAgeGroups: params.contentAgeGroups,
    files: params.files ?? [],
  };
}

function openTempIdb(
  name: string,
  version: number,
): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, version);
    req.onupgradeneeded = (event) => {
      const db = req.result;
      const oldVer = event.oldVersion ?? 0;
      applyMigrations(db, oldVer, version, req.transaction);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open test IndexedDB'));
  });
}

function txPut(db: IDBDatabase, storeName: string, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(`txPut failed on ${storeName}`));
  });
}

function txGetAll<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error ?? new Error(`txGetAll failed on ${storeName}`));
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

export const stage43Tests: readonly UnitTestCase[] = [
  {
    id: 'stage43.canonicalAgeGroupsAndV29Migration',
    nameKey: 'tests.stage43.canonicalAgeGroupsAndV29Migration.name',
    descriptionKey: 'tests.stage43.canonicalAgeGroupsAndV29Migration.desc',
    run: async () => {
      // 1. Canonical 3-group definitions (4–9, 10–15, 16+)
      assertEqual(CANONICAL_AGE_GROUP_DEFS.length, 3, 'باید دقیقاً ۳ گروه سنی استاندارد تعریف شده باشد.');
      assertEqual(CANONICAL_AGE_GROUP_DEFS[0].key, 'child', 'گروه اول باید child باشد.');
      assertEqual(CANONICAL_AGE_GROUP_DEFS[0].minAge, 4, 'حداقل سن کودک باید ۴ باشد.');
      assertEqual(CANONICAL_AGE_GROUP_DEFS[0].maxAge, 9, 'حداکثر سن کودک باید ۹ باشد.');
      assertEqual(CANONICAL_AGE_GROUP_DEFS[1].key, 'teen', 'گروه دوم باید teen باشد.');
      assertEqual(CANONICAL_AGE_GROUP_DEFS[1].minAge, 10, 'حداقل سن نوجوان باید ۱۰ باشد.');
      assertEqual(CANONICAL_AGE_GROUP_DEFS[1].maxAge, 15, 'حداکثر سن نوجوان باید ۱۵ باشد.');
      assertEqual(CANONICAL_AGE_GROUP_DEFS[2].key, 'youth', 'گروه سوم باید youth باشد.');
      assertEqual(CANONICAL_AGE_GROUP_DEFS[2].minAge, 16, 'حداقل سن جوان باید ۱۶ باشد.');
      assertEqual(CANONICAL_AGE_GROUP_DEFS[2].maxAge, null, 'حداکثر سن جوان باید بدون سقف (null) باشد.');

      // 2. Projecting legacy 4 seeded rows into 3 canonical UI age groups
      const canonical = getCanonicalDisplayAgeGroups(INITIAL_AGE_GROUPS);
      assertEqual(canonical.length, 3, 'getCanonicalDisplayAgeGroups باید دقیقاً ۳ رده نمایشی برگرداند.');
      assert(
        canonical.every((g) => g.key !== 'adult'),
        'رده میراث adult نباید در فهرست نمایشی ۳تایی وجود داشته باشد.',
      );
      assertEqual(canonical[0].minAge, 4, 'کودک نمایشی باید بازه ۴ تا ۹ داشته باشد.');
      assertEqual(canonical[0].maxAge, 9, 'کودک نمایشی باید maxAge=9 داشته باشد.');
      assertEqual(canonical[1].minAge, 10, 'نوجوان نمایشی باید minAge=10 داشته باشد.');
      assertEqual(canonical[1].maxAge, 15, 'نوجوان نمایشی باید maxAge=15 داشته باشد.');
      assertEqual(canonical[2].minAge, 16, 'جوان نمایشی باید minAge=16 داشته باشد.');
      assertEqual(canonical[2].maxAge, null, 'جوان نمایشی باید maxAge=null داشته باشد.');

      // 3. Legacy adult -> youth normalization & expansion
      const youth = INITIAL_AGE_GROUPS.find((g) => g.key === 'youth')!;
      const adult = INITIAL_AGE_GROUPS.find((g) => g.key === 'adult')!;
      assertEqual(normalizeToCanonicalAgeKey('adult'), 'youth', 'adult باید به youth نگاشت شود.');
      assertEqual(
        resolveCanonicalAgeGroup(adult, INITIAL_AGE_GROUPS)?.id,
        youth.id,
        'resolveCanonicalAgeGroup برای adult باید به youth اشاره کند.',
      );
      const expandedYouth = expandAgeGroupIdsWithLegacyAlias([youth.id], INITIAL_AGE_GROUPS);
      assert(
        expandedYouth.includes(youth.id) && expandedYouth.includes(adult.id),
        'انتخاب youth باید هم youth و هم میراث adult را پوشش دهد.',
      );
      const normalizedDup = normalizeAgeGroupIdsToCanonical(
        [youth.id, adult.id],
        INITIAL_AGE_GROUPS,
      );
      assertEqual(normalizedDup.length, 1, 'ترکیب [youth, adult] باید به یک رده واحد deduplicate شود.');
      assertEqual(normalizedDup[0], youth.id, 'شناسه نرمال‌شده باید youth.id باشد.');

      // 4. Migration v29 registration
      const v29 = DATABASE_MIGRATIONS.find((m) => m.version === 29);
      assert(Boolean(v29), 'مهاجرت نسخه ۲۹ (v29) باید در DATABASE_MIGRATIONS ثبت شده باشد.');
      assert(
        STAGE43_MIGRATED_STORES.includes(STORE_NAMES.USERS) &&
          STAGE43_MIGRATED_STORES.includes(STORE_NAMES.CONTENT_AGE_GROUPS) &&
          STAGE43_MIGRATED_STORES.includes(STORE_NAMES.GAME_AGE_GROUPS) &&
          STAGE43_MIGRATED_STORES.includes(STORE_NAMES.HERO_SLIDES) &&
          STAGE43_MIGRATED_STORES.includes(STORE_NAMES.HOME_SHELVES) &&
          STAGE43_MIGRATED_STORES.includes(STORE_NAMES.COLLECTIONS),
        'STAGE43_MIGRATED_STORES باید همه جدول‌های دارای ارجاع رده سنی را پوشش دهد.',
      );

      // 5. Real IndexedDB v28 -> v29 non-destructive upgrade test (when browser indexedDB is present)
      if (typeof indexedDB !== 'undefined') {
        const dbName = `RassamStage43MigTest_${Date.now()}`;
        try {
          const db28 = await openTempIdb(dbName, 28);
          for (const ag of INITIAL_AGE_GROUPS) {
            await txPut(db28, STORE_NAMES.AGE_GROUPS, ag);
          }
          await txPut(db28, STORE_NAMES.USERS, {
            id: 101,
            displayName: 'کاربر میراث بزرگسال',
            normalizedEmail: 'legacy.adult@example.com',
            role: 'Member',
            ageGroupId: adult.id,
          });
          await txPut(db28, STORE_NAMES.CONTENT_AGE_GROUPS, {
            contentId: 501,
            ageGroupId: adult.id,
          });
          // Content 502 already has BOTH youth and adult -> must deduplicate cleanly
          await txPut(db28, STORE_NAMES.CONTENT_AGE_GROUPS, {
            contentId: 502,
            ageGroupId: youth.id,
          });
          await txPut(db28, STORE_NAMES.CONTENT_AGE_GROUPS, {
            contentId: 502,
            ageGroupId: adult.id,
          });
          await txPut(db28, STORE_NAMES.GAME_AGE_GROUPS, {
            gameId: 701,
            ageGroupId: adult.id,
          });
          await txPut(db28, STORE_NAMES.HERO_SLIDES, {
            id: 1,
            title: 'اسلاید میراث',
            targetAgeGroupId: adult.id,
            sortOrder: 1,
            isActive: true,
          });
          await txPut(db28, STORE_NAMES.COLLECTIONS, {
            id: 1,
            title: 'مجموعه میراث',
            slug: 'legacy-col-43',
            ageGroupIds: [youth.id, adult.id],
          });
          db28.close();

          const db29 = await openTempIdb(dbName, 29);
          const users = await txGetAll<{ id: number; ageGroupId: number }>(db29, STORE_NAMES.USERS);
          const contentLinks = await txGetAll<{ contentId: number; ageGroupId: number }>(
            db29,
            STORE_NAMES.CONTENT_AGE_GROUPS,
          );
          const gameLinks = await txGetAll<{ gameId: number; ageGroupId: number }>(
            db29,
            STORE_NAMES.GAME_AGE_GROUPS,
          );
          const slides = await txGetAll<{ id: number; targetAgeGroupId: number }>(
            db29,
            STORE_NAMES.HERO_SLIDES,
          );
          const cols = await txGetAll<{ id: number; ageGroupIds: number[] }>(
            db29,
            STORE_NAMES.COLLECTIONS,
          );
          const ageRows = await txGetAll<AgeGroup>(db29, STORE_NAMES.AGE_GROUPS);
          db29.close();

          assertEqual(ageRows.length, 4, 'مهاجرت غیرمخرب v29 نباید ردیف‌های جدول ageGroups را حذف کند.');
          assertEqual(users[0]?.ageGroupId, youth.id, 'کاربر adult باید به youth نگاشت شود.');
          assertEqual(
            contentLinks.filter((l) => l.ageGroupId === adult.id).length,
            0,
            'نباید لینک محتوای adult باقی بماند.',
          );
          assertEqual(
            contentLinks.filter((l) => l.contentId === 501 && l.ageGroupId === youth.id).length,
            1,
            'محتوای ۵۰۱ باید به youth منتقل شده باشد.',
          );
          assertEqual(
            contentLinks.filter((l) => l.contentId === 502).length,
            1,
            'محتوای ۵۰۲ (دارای هر دو youth و adult) باید بدون تکرار ۱ لینک youth داشته باشد.',
          );
          assertEqual(gameLinks[0]?.ageGroupId, youth.id, 'لینک بازی adult باید به youth منتقل شود.');
          assertEqual(slides[0]?.targetAgeGroupId, youth.id, 'اسلاید adult باید به youth منتقل شود.');
          assertEqual(cols[0]?.ageGroupIds.length, 1, 'آرایه ageGroupIds مجموعه باید یکتا شود.');
          assertEqual(cols[0]?.ageGroupIds[0], youth.id, 'مجموعه باید به youth اشاره کند.');
        } finally {
          await deleteTempIdb(dbName);
        }
      }
    },
  },
  {
    id: 'stage43.exclusiveOverSharedPriority',
    nameKey: 'tests.stage43.exclusiveOverSharedPriority.name',
    descriptionKey: 'tests.stage43.exclusiveOverSharedPriority.desc',
    run: async () => {
      const child = INITIAL_AGE_GROUPS.find((g) => g.key === 'child')!;
      const teen = INITIAL_AGE_GROUPS.find((g) => g.key === 'teen')!;
      const youth = INITIAL_AGE_GROUPS.find((g) => g.key === 'youth')!;
      const adult = INITIAL_AGE_GROUPS.find((g) => g.key === 'adult')!;

      const olderExclusiveChild = makePublishedContent(1, {
        title: 'قصه اختصاصی کودک',
        publishedAt: '2026-01-05T10:00:00.000Z',
      });
      const newerSharedChildTeen = makePublishedContent(2, {
        title: 'قصه مشترک کودک و نوجوان',
        publishedAt: '2026-05-20T10:00:00.000Z',
      });
      const olderLegacyAdultOnly = makePublishedContent(3, {
        title: 'تحلیل اختصاصی بزرگسال قدیم',
        publishedAt: '2026-01-10T10:00:00.000Z',
      });
      const newerSharedYouthTeen = makePublishedContent(4, {
        title: 'گفت‌وگوی مشترک نوجوان و جوان',
        publishedAt: '2026-05-25T10:00:00.000Z',
      });

      // Pure helper verification
      assertEqual(
        isExclusiveAgeGroupTarget([child.id], [child.id], INITIAL_AGE_GROUPS),
        true,
        'تک‌رده کودک باید اختصاصی تشخیص داده شود.',
      );
      assertEqual(
        isExclusiveAgeGroupTarget([child.id, teen.id], [child.id], INITIAL_AGE_GROUPS),
        false,
        'محتوای مشترک کودک و نوجوان نباید اختصاصی باشد.',
      );
      assertEqual(
        isExclusiveAgeGroupTarget([youth.id, adult.id], [youth.id], INITIAL_AGE_GROUPS),
        true,
        'ترکیب [youth, adult] پس از یکپارچه‌سازی یک رده استاندارد (youth) و اختصاصی محسوب می‌شود.',
      );

      const strictList = applyStrictAgeFilterAndPrioritize(
        [
          {
            item: newerSharedChildTeen,
            ageGroupIds: [child.id, teen.id],
            publishedAt: newerSharedChildTeen.publishedAt,
            id: newerSharedChildTeen.id,
          },
          {
            item: olderExclusiveChild,
            ageGroupIds: [child.id],
            publishedAt: olderExclusiveChild.publishedAt,
            id: olderExclusiveChild.id,
          },
        ],
        [child.id],
        INITIAL_AGE_GROUPS,
      );
      assertEqual(strictList.length, 2, 'هر دو محتوای مرتبط با کودک باید برگردانده شوند.');
      assertEqual(
        strictList[0].item.id,
        olderExclusiveChild.id,
        'محتوای اختصاصی کودک حتی با تاریخ قدیمی‌تر باید بالاتر از مشترک باشد.',
      );
      assertEqual(strictList[0].isExclusiveTarget, true, 'نشان اختصاصی برای مورد اول باید true باشد.');
      assertEqual(strictList[1].isExclusiveTarget, false, 'نشان اختصاصی برای مورد مشترک باید false باشد.');

      // Full catalog query verification
      const dataset = makeBaseDataset({
        items: [
          olderExclusiveChild,
          newerSharedChildTeen,
          olderLegacyAdultOnly,
          newerSharedYouthTeen,
        ],
        contentAgeGroups: [
          { contentId: olderExclusiveChild.id, ageGroupId: child.id },
          { contentId: newerSharedChildTeen.id, ageGroupId: child.id },
          { contentId: newerSharedChildTeen.id, ageGroupId: teen.id },
          { contentId: olderLegacyAdultOnly.id, ageGroupId: adult.id },
          { contentId: newerSharedYouthTeen.id, ageGroupId: youth.id },
          { contentId: newerSharedYouthTeen.id, ageGroupId: teen.id },
        ],
      });

      const childCatalog = queryPublicCatalog(dataset, {
        activeAgeGroup: child,
        filterAgeGroupIds: [child.id],
        sort: 'latest',
      });
      assertEqual(childCatalog.totalCount, 2, 'فیلتر کودک باید دقیقاً ۲ مورد برگرداند.');
      assertEqual(
        childCatalog.items[0].item.id,
        olderExclusiveChild.id,
        'در کاتالوگ، محتوای اختصاصی کودک باید اکیداً بالاتر از محتوای مشترک قرار گیرد.',
      );
      assertEqual(childCatalog.items[0].isExclusiveAgeMatch, true, 'isExclusiveAgeMatch مورد اول باید true باشد.');
      assertEqual(childCatalog.items[1].isExclusiveAgeMatch, false, 'isExclusiveAgeMatch مورد دوم باید false باشد.');

      const youthCatalog = queryPublicCatalog(dataset, {
        activeAgeGroup: youth,
        filterAgeGroupIds: [youth.id],
        sort: 'latest',
      });
      assertEqual(youthCatalog.totalCount, 2, 'فیلتر جوان باید هم میراث بزرگسال و هم مشترک جوان را بیابد.');
      assertEqual(
        youthCatalog.items[0].item.id,
        olderLegacyAdultOnly.id,
        'محتوای میراث بزرگسال تک‌رده باید به‌عنوان اختصاصی جوان بالاتر از مشترک نوجوان+جوان باشد.',
      );
      assertEqual(
        youthCatalog.facetsCounts.ageGroups[youth.id],
        2,
        'تعداد فاست جوان باید شامل رکورد میراث بزرگسال (بدون تکرار) باشد.',
      );
    },
  },
  {
    id: 'stage43.zeroLeakOnScarceOrEmptyAge',
    nameKey: 'tests.stage43.zeroLeakOnScarceOrEmptyAge.name',
    descriptionKey: 'tests.stage43.zeroLeakOnScarceOrEmptyAge.desc',
    run: async () => {
      const child = INITIAL_AGE_GROUPS.find((g) => g.key === 'child')!;
      const teen = INITIAL_AGE_GROUPS.find((g) => g.key === 'teen')!;
      const youth = INITIAL_AGE_GROUPS.find((g) => g.key === 'youth')!;

      const topicA: Topic = {
        id: 10,
        parentId: null,
        name: 'داستان',
        slug: 'stories',
        icon: null,
        sortOrder: 1,
        isActive: true,
      };
      const topicB: Topic = {
        id: 20,
        parentId: null,
        name: 'فلسفه',
        slug: 'philosophy',
        icon: null,
        sortOrder: 2,
        isActive: true,
      };

      const teenSingle = makePublishedContent(11, { title: 'تک‌محتوای نوجوان' });
      const youth1 = makePublishedContent(12, { title: 'محتوای جوان ۱' });
      const youth2 = makePublishedContent(13, { title: 'محتوای جوان ۲' });
      const universal = makePublishedContent(14, { title: 'محتوای بدون رده سنی' });

      const dataset = makeBaseDataset({
        items: [teenSingle, youth1, youth2, universal],
        topics: [topicA, topicB],
        contentTopics: [
          { contentId: teenSingle.id, topicId: topicA.id },
          { contentId: youth1.id, topicId: topicB.id },
          { contentId: youth2.id, topicId: topicB.id },
        ],
        contentAgeGroups: [
          { contentId: teenSingle.id, ageGroupId: teen.id },
          { contentId: youth1.id, ageGroupId: youth.id },
          { contentId: youth2.id, ageGroupId: youth.id },
        ],
      });

      // Case A: Empty age group (child has 0 items) -> MUST return 0 (zero leak!)
      const emptyChildRes = queryPublicCatalog(dataset, {
        activeAgeGroup: null,
        filterAgeGroupIds: [child.id],
        bypassChildHardFilter: true,
        pageSize: 12,
      });
      assertEqual(
        emptyChildRes.totalCount,
        0,
        'وقتی رده کودک محتوایی ندارد، قانون عدم نشت باید دقیقاً ۰ نتیجه برگرداند.',
      );

      // Case B: Scarce age group (teen has only 1 item) -> MUST return ONLY 1 (no backfill from youth/universal!)
      const scarceTeenRes = queryPublicCatalog(dataset, {
        activeAgeGroup: teen,
        filterAgeGroupIds: [teen.id],
        pageSize: 12,
      });
      assertEqual(
        scarceTeenRes.totalCount,
        1,
        'در کمبود محتوای نوجوان (فقط ۱ مورد)، هرگز نباید از رده جوان یا عمومی پر شود.',
      );
      assertEqual(scarceTeenRes.items[0].item.id, teenSingle.id, 'تنها مورد برگشتی باید محتوای نوجوان باشد.');

      // Case C: Topic + Age intersection empty (teen + philosophy) -> MUST return 0
      const emptyIntersection = queryPublicCatalog(dataset, {
        activeAgeGroup: teen,
        filterAgeGroupIds: [teen.id],
        topicIds: [topicB.id],
      });
      assertEqual(
        emptyIntersection.totalCount,
        0,
        'تقاطع خالی موضوع و رده سنی نباید از محتوای جوان نشت داشته باشد.',
      );

      // Case D: Unchecking age checkbox (ages=all) -> opens ALL public content (even for child account!)
      const allOpenRes = queryPublicCatalog(dataset, {
        activeAgeGroup: null,
        filterAgeGroupIds: [],
        bypassChildHardFilter: true,
      });
      assertEqual(
        allOpenRes.totalCount,
        4,
        'با برداشتن تیک رده سنی (ages=all)، همه ۴ محتوای منتشرشده باید در دسترس باشند.',
      );
    },
  },
  {
    id: 'stage43.smartInternationalPriorityWithZeroLeak',
    nameKey: 'tests.stage43.smartInternationalPriorityWithZeroLeak.name',
    descriptionKey: 'tests.stage43.smartInternationalPriorityWithZeroLeak.desc',
    run: async () => {
      const child = INITIAL_AGE_GROUPS.find((g) => g.key === 'child')!;
      const teen = INITIAL_AGE_GROUPS.find((g) => g.key === 'teen')!;
      const youth = INITIAL_AGE_GROUPS.find((g) => g.key === 'youth')!;

      const enYouth = makePublishedContent(21, {
        title: 'English Youth Guide',
        languageCode: 'en',
        isInternational: false,
        publishedAt: '2026-01-01T10:00:00.000Z',
      });
      const subEnYouth = makePublishedContent(22, {
        title: 'مستند فارسی با زیرنویس انگلیسی',
        languageCode: 'fa',
        isInternational: false,
        publishedAt: '2026-01-02T10:00:00.000Z',
      });
      const intlFaYouth = makePublishedContent(23, {
        title: 'محتوای فارسی مناسب بین‌المللی',
        languageCode: 'fa',
        isInternational: true,
        publishedAt: '2026-06-01T10:00:00.000Z',
      });
      const plainFaYouth = makePublishedContent(24, {
        title: 'محتوای فارسی داخلی معمولی',
        languageCode: 'fa',
        isInternational: false,
        publishedAt: '2026-06-15T10:00:00.000Z',
      });
      const childPlainFa = makePublishedContent(25, {
        title: 'داستان فارسی کودک',
        languageCode: 'fa',
        isInternational: false,
        publishedAt: '2026-06-10T10:00:00.000Z',
      });

      const enSubtitleFile: ContentFile = {
        id: 1,
        contentId: subEnYouth.id,
        kind: ContentFileKind.Subtitle,
        storageType: FileStorageType.Local,
        storageKey: 'sub-en-22.vtt',
        externalUrl: null,
        originalFileName: 'sub-en-22.vtt',
        mimeType: 'text/vtt',
        sizeBytes: 128,
        isDownloadable: false,
        sortOrder: 1,
        subtitleLang: 'en',
        subtitleLabel: 'English',
        isDefaultTrack: true,
      };

      const dataset = makeBaseDataset({
        items: [enYouth, subEnYouth, intlFaYouth, plainFaYouth, childPlainFa],
        contentAgeGroups: [
          { contentId: enYouth.id, ageGroupId: youth.id },
          { contentId: subEnYouth.id, ageGroupId: youth.id },
          { contentId: intlFaYouth.id, ageGroupId: youth.id },
          { contentId: plainFaYouth.id, ageGroupId: youth.id },
          { contentId: childPlainFa.id, ageGroupId: child.id },
        ],
        files: [enSubtitleFile],
      });

      // 1. In English UI mode for youth: Tier 2 (en + en subtitle) > Tier 1 (isInternational) and plainFa excluded
      const enYouthRes = queryPublicCatalog(dataset, {
        activeAgeGroup: youth,
        filterAgeGroupIds: [youth.id],
        language: 'en',
        sort: 'latest',
      });
      assertEqual(
        enYouthRes.totalCount,
        3,
        'در حالت انگلیسی، باید ۳ محتوای هم‌زبان/دارای زیرنویس/بین‌المللی اولویت یابند.',
      );
      assertEqual(enYouthRes.items[0].internationalPriorityTier, 2, 'مورد اول باید سطح ۲ (هم‌زبان یا زیرنویس) باشد.');
      assertEqual(enYouthRes.items[1].internationalPriorityTier, 2, 'مورد دوم باید سطح ۲ (هم‌زبان یا زیرنویس) باشد.');
      assertEqual(enYouthRes.items[2].item.id, intlFaYouth.id, 'مورد سوم باید محتوای بین‌المللی (سطح ۱) باشد.');
      assertEqual(enYouthRes.items[2].internationalPriorityTier, 1, 'سطح محتوای بین‌المللی باید ۱ باشد.');
      assert(
        !enYouthRes.items.some((e) => e.item.id === plainFaYouth.id),
        'محتوای فارسی غیربین‌المللی نباید کنار محتواهای بین‌المللی/انگلیسی بیاید.',
      );

      // 2. Zero-Leak preserved in English UI mode: child only has childPlainFa -> fallback strictly inside child!
      const enChildRes = queryPublicCatalog(dataset, {
        activeAgeGroup: child,
        filterAgeGroupIds: [child.id],
        language: 'en',
      });
      assertEqual(
        enChildRes.totalCount,
        1,
        'در رده کودک در زبان انگلیسی، باید فقط محتوای کودک (بازگشت ایمن داخل همان رده) برگردد.',
      );
      assertEqual(
        enChildRes.items[0].item.id,
        childPlainFa.id,
        'محتوای انگلیسی جوان هرگز نباید به رده کودک نشت کند.',
      );

      // 3. Zero-Leak on empty teen in English mode -> strictly 0
      const enTeenRes = queryPublicCatalog(dataset, {
        activeAgeGroup: null,
        filterAgeGroupIds: [teen.id],
        bypassChildHardFilter: true,
        language: 'en',
      });
      assertEqual(enTeenRes.totalCount, 0, 'رده خالی نوجوان در زبان انگلیسی هم باید دقیقاً ۰ نتیجه داشته باشد.');

      // 4. Persian UI mode keeps normal Persian catalog
      const faYouthRes = queryPublicCatalog(dataset, {
        activeAgeGroup: youth,
        filterAgeGroupIds: [youth.id],
        language: 'fa',
      });
      assertEqual(faYouthRes.totalCount, 3, 'در حالت فارسی، باید ۳ محتوای فارسی رده جوان نمایش داده شود.');
    },
  },
  {
    id: 'stage43.hashParamsAndGuardrails',
    nameKey: 'tests.stage43.hashParamsAndGuardrails.name',
    descriptionKey: 'tests.stage43.hashParamsAndGuardrails.desc',
    run: async () => {
      // 1. ages=all hash param round-trip
      const parsedAll = parseCatalogHashState('#/content?ages=all');
      assertEqual(parsedAll.ageFilterCleared, true, 'ages=all باید ageFilterCleared=true برگرداند.');
      assertEqual(parsedAll.filterAgeGroupIds.length, 0, 'ages=all نباید filterAgeGroupIds داشته باشد.');
      const builtAll = buildCatalogHash('/content', {
        ...EMPTY_CATALOG_FILTER_STATE,
        ageFilterCleared: true,
      });
      assertEqual(builtAll, '#/content?ages=all', 'buildCatalogHash باید ages=all تولید کند.');

      const parsedSpecific = parseCatalogHashState('#/content?ages=1,2');
      assertEqual(parsedSpecific.ageFilterCleared, false, 'ages=1,2 نباید ageFilterCleared=true باشد.');
      assertEqual(parsedSpecific.filterAgeGroupIds.join(','), '1,2', 'ages=1,2 باید شناسه‌ها را دقیق بخواند.');

      // 2. Stage 43 config & locked guardrails
      assert(envConfig.stageNumber >= 43, 'stageNumber باید دست‌کم ۴۳ باشد.');
      assert(envConfig.totalStages >= 43, 'totalStages باید دست‌کم ۴۳ باشد.');
      assert(envConfig.databaseVersion >= 29, 'databaseVersion باید دست‌کم ۲۹ باشد.');
      assertEqual(FEATURE_FLAG_KEYS.length, 7, 'تعداد FEATURE_FLAG_KEYS باید دقیقاً ۷ باقی بماند.');
      assertEqual(ALL_PERMISSION_KEYS.length, 10, 'تعداد ALL_PERMISSION_KEYS باید دقیقاً ۱۰ باقی بماند.');
      const statusNumericValues = Object.values(ContentStatus).filter(
        (v): v is number => typeof v === 'number',
      );
      assertEqual(
        statusNumericValues.length,
        3,
        'ContentStatus باید دقیقاً سه‌حالته (Draft/Published/Archived) باقی بماند.',
      );

      // 3. CSP compliance
      const cspResult = validateCspPolicy(STAGE43_CSP_POLICY);
      assert(cspResult.isValid, 'سیاست CSP پروژه باید معتبر باشد.');

      // 4. Intentional en.ts omission & zero overlap across Persian resource namespaces
      assert(
        !('health.card.logs.title' in enResources),
        'کلید health.card.logs.title باید عمداً در en.ts حذف باقی بماند (سازگاری تست مرحله ۳۰).',
      );
      const pubKeys = new Set(Object.keys(faPublicResources));
      const adminKeys = new Set(Object.keys(faAdminResources));
      const healthKeys = new Set(Object.keys(faHealthTestsResources));
      for (const k of adminKeys) {
        assert(!pubKeys.has(k), `هم‌پوشانی کلید بین public و admin: ${k}`);
      }
      for (const k of healthKeys) {
        assert(!pubKeys.has(k), `هم‌پوشانی کلید بین public و healthTests: ${k}`);
        assert(!adminKeys.has(k), `هم‌پوشانی کلید بین admin و healthTests: ${k}`);
      }

      // 5. Stage registry 1..43 completeness
      assert(
        STAGE_TEST_LOADERS.some((e) => e.stage === 43),
        'مرحله ۴۳ باید در STAGE_TEST_LOADERS ثبت شده باشد.',
      );
      for (let s = 1; s <= 43; s += 1) {
        assert(
          STAGE_TEST_LOADERS.some((e) => e.stage === s),
          `مرحله ${s} باید در STAGE_TEST_LOADERS موجود باشد.`,
        );
      }
    },
  },
];
