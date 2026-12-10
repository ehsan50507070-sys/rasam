import type { IClock } from '../core/abstractions/IClock';
import type { IContentRepository } from '../core/abstractions/contentRepository';
import type { IStudyRepository } from '../core/abstractions/studyRepository';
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
import { FEATURE_FLAG_KEYS } from '../core/domain/settings';
import type { OfflineContentPack, StudyEntry } from '../core/domain/study';
import type { AgeGroup } from '../core/domain/taxonomy';
import { OfflineReadingService } from '../core/services/offlineReadingService';
import { validateCspPolicy } from '../core/services/securityAuditService';
import {
  StudyToolsService,
  exportStudyEntriesAsMarkdown,
  exportStudyEntriesAsPlainText,
  formatStudyTimestamp,
  resolveStudyActorKey,
  sanitizeStudyPlainText,
} from '../core/services/studyToolsService';
import { SystemClock } from '../infrastructure/clock/SystemClock';
import { envConfig } from '../infrastructure/config/envConfig';
import { IndexedDbBackupSnapshotProvider } from '../infrastructure/data/IndexedDbBackupSnapshotProvider';
import type { IndexedDbDataStore } from '../infrastructure/data/IndexedDbDataStore';
import {
  DATABASE_MIGRATIONS,
  STAGE35_OBJECT_STORES,
  STORE_NAMES,
} from '../infrastructure/data/migrations';
import { registerPwaServiceWorkerAsync } from '../web/services/pwaOfflineService';
import { assert, assertEqual, type UnitTestCase } from './testRunner';

const STAGE35_CSP_POLICY =
  "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob: data: https:; font-src 'self' data:; connect-src 'self' blob: data: https:; frame-src 'self' blob: https://www.aparat.com https://aparat.com; object-src 'self' blob:; base-uri 'self'";

class Stage35FakeClock implements IClock {
  private readonly inner = new SystemClock();
  private ms = Date.parse('2026-12-10T14:00:00.000Z');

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

class InMemoryStudyRepository implements IStudyRepository {
  private nextId = 1;
  private readonly entries = new Map<number, StudyEntry>();
  private readonly packs = new Map<number, OfflineContentPack>();

  public async createEntry(entry: Omit<StudyEntry, 'id'>): Promise<StudyEntry> {
    const record: StudyEntry = { ...entry, id: this.nextId++ };
    this.entries.set(record.id, record);
    return { ...record };
  }

  public async updateEntry(entry: StudyEntry): Promise<StudyEntry> {
    this.entries.set(entry.id, { ...entry });
    return { ...entry };
  }

  public async deleteEntry(id: number): Promise<boolean> {
    return this.entries.delete(id);
  }

  public async getEntryById(id: number): Promise<StudyEntry | null> {
    const found = this.entries.get(id);
    return found ? { ...found } : null;
  }

  public async getEntriesByActorAndContent(
    actorKey: string,
    contentId: number,
  ): Promise<StudyEntry[]> {
    return Array.from(this.entries.values())
      .filter((e) => e.actorKey === actorKey && e.contentId === contentId)
      .map((e) => ({ ...e }));
  }

  public async getEntriesByActor(actorKey: string): Promise<StudyEntry[]> {
    return Array.from(this.entries.values())
      .filter((e) => e.actorKey === actorKey)
      .map((e) => ({ ...e }));
  }

  public async deleteEntriesByActor(actorKey: string): Promise<number> {
    let deleted = 0;
    for (const [id, entry] of this.entries.entries()) {
      if (entry.actorKey === actorKey) {
        this.entries.delete(id);
        deleted += 1;
      }
    }
    return deleted;
  }

  public async putOfflinePack(pack: OfflineContentPack): Promise<OfflineContentPack> {
    this.packs.set(pack.contentId, {
      ...pack,
      sources: [...pack.sources],
      ageGroupIds: [...pack.ageGroupIds],
    });
    return { ...pack };
  }

  public async getOfflinePackByContentId(contentId: number): Promise<OfflineContentPack | null> {
    const found = this.packs.get(contentId);
    return found ? { ...found } : null;
  }

  public async getOfflinePackBySlug(slug: string): Promise<OfflineContentPack | null> {
    const clean = slug.trim().toLowerCase();
    for (const pack of this.packs.values()) {
      if (pack.slug.trim().toLowerCase() === clean) {
        return { ...pack };
      }
    }
    return null;
  }

  public async getAllOfflinePacks(): Promise<OfflineContentPack[]> {
    return Array.from(this.packs.values()).map((p) => ({ ...p }));
  }

  public async deleteOfflinePack(contentId: number): Promise<boolean> {
    return this.packs.delete(contentId);
  }
}

function createStubContentRepository(
  items: ContentItem[],
  ageLinks: ContentAgeGroup[],
  sources: ContentSource[],
): IContentRepository {
  return {
    getAllContentItems: async () => items,
    getContentItemById: async (id: number) => items.find((i) => i.id === id) ?? null,
    getContentItemBySlug: async (slug: string) => items.find((i) => i.slug === slug) ?? null,
    createContentItem: async () => {
      throw new Error('Not implemented in Stage 35 unit stub');
    },
    updateContentItem: async () => {
      throw new Error('Not implemented in Stage 35 unit stub');
    },
    getSourcesByContentId: async (contentId: number) =>
      sources.filter((s) => s.contentId === contentId),
    getAllSources: async () => sources,
    replaceSources: async () => [],
    getFilesByContentId: async (): Promise<ContentFile[]> => [],
    getAllFiles: async (): Promise<ContentFile[]> => [],
    replaceFiles: async () => [],
    getTopicIdsByContentId: async (): Promise<number[]> => [],
    getAllContentTopics: async (): Promise<ContentTopic[]> => [],
    replaceContentTopics: async () => {},
    getTagIdsByContentId: async (): Promise<number[]> => [],
    getAllContentTags: async (): Promise<ContentTag[]> => [],
    replaceContentTags: async () => {},
    getPersonIdsByContentId: async (): Promise<number[]> => [],
    getAllContentPersons: async (): Promise<ContentPerson[]> => [],
    replaceContentPersons: async () => {},
    getAgeGroupIdsByContentId: async (contentId: number) =>
      ageLinks.filter((l) => l.contentId === contentId).map((l) => l.ageGroupId),
    getAllContentAgeGroups: async () => ageLinks,
    replaceContentAgeGroups: async () => {},
    userExists: async () => true,
  };
}

function makeSampleContent(
  overrides: Partial<ContentItem> & { id: number; slug: string; title: string },
): ContentItem {
  const now = '2026-12-10T10:00:00.000Z';
  return {
    id: overrides.id,
    slug: overrides.slug,
    title: overrides.title,
    summary: overrides.summary ?? 'خلاصه نمونه برای مطالعه عمیق و آفلاین',
    body: overrides.body ?? '<p>متن مقاله نمونه <script>alert("xss")</script> با محتوای سالم.</p>',
    format: overrides.format ?? 'Article',
    status: overrides.status ?? ContentStatus.Published,
    languageCode: overrides.languageCode ?? 'fa',
    impactLevelId: 1,
    thumbnailKey: null,
    readWatchMinutes: 5,
    publishedAt: now,
    createdAt: now,
    updatedAt: now,
    createdById: 1,
    viewCount: 0,
    downloadCount: 0,
    likeCount: 0,
    isFeatured: false,
    searchText: overrides.title,
  };
}

export const stage35Tests: UnitTestCase[] = [
  {
    id: 'stage35-idb-v24-and-config',
    nameKey: 'tests.stage35.idbV24AndConfig.name',
    descriptionKey: 'tests.stage35.idbV24AndConfig.desc',
    run: async () => {
      assert(envConfig.stageNumber >= 35, 'envConfig.stageNumber must be >= 35');
      assert(envConfig.totalStages >= 35, 'envConfig.totalStages must be >= 35');
      assert(envConfig.databaseVersion >= 24, 'envConfig.databaseVersion must be >= 24');
      assertEqual(
        FEATURE_FLAG_KEYS.length,
        7,
        'FEATURE_FLAG_KEYS must stay at 7 keys for Stage 1–34 compatibility',
      );
      assert(
        STAGE35_OBJECT_STORES.includes(STORE_NAMES.STUDY_NOTES),
        'STAGE35_OBJECT_STORES must include studyNotes',
      );
      assert(
        STAGE35_OBJECT_STORES.includes(STORE_NAMES.OFFLINE_PACKS),
        'STAGE35_OBJECT_STORES must include offlinePacks',
      );
      const v24Migration = DATABASE_MIGRATIONS.find((m) => m.version === 24);
      assert(v24Migration !== undefined, 'IndexedDB migration v24 must be registered');
    },
  },
  {
    id: 'stage35-study-crud-isolation-and-export',
    nameKey: 'tests.stage35.studyCrudIsolationAndExport.name',
    descriptionKey: 'tests.stage35.studyCrudIsolationAndExport.desc',
    run: async () => {
      const clock = new Stage35FakeClock();
      const studyRepo = new InMemoryStudyRepository();
      const article = makeSampleContent({
        id: 101,
        slug: 'ethics-of-dialogue',
        title: 'آداب گفت‌وگو در اندیشه اسلامی',
      });
      const contentRepo = createStubContentRepository(
        [article],
        [{ contentId: 101, ageGroupId: 2 }],
        [],
      );
      const service = new StudyToolsService({
        studyRepository: studyRepo,
        contentRepository: contentRepo,
        clock,
      });

      assertEqual(
        resolveStudyActorKey(null, 'visitor-abc'),
        'guest:visitor-abc',
        'Guest visitor should resolve to guest:<id> actor key',
      );
      assertEqual(
        formatStudyTimestamp(125),
        '02:05',
        'formatStudyTimestamp must format 125 seconds as 02:05',
      );
      assertEqual(
        sanitizeStudyPlainText('<script>alert(1)</script>سلام <b>دنیا</b>', 200),
        'سلام دنیا',
        'sanitizeStudyPlainText must strip script blocks and HTML tags',
      );

      const actorA = 'user:10';
      const actorB = 'user:20';

      const createdHighlight = await service.createHighlightAsync(actorA, {
        contentId: 101,
        quoteText: '<script>evil()</script>اصل مدارا در گفت‌وگو',
        noteText: 'نکته کلیدی فصل اول',
        highlightColor: 'green',
      });
      assert(createdHighlight.ok, 'Actor A highlight creation must succeed');
      if (!createdHighlight.ok) return;

      assert(
        !createdHighlight.entry.quoteText?.includes('<script>'),
        'Saved highlight quote must not contain <script>',
      );
      assertEqual(createdHighlight.entry.highlightColor, 'green', 'Highlight color must be green');

      clock.tick(1000);
      const createdTimestamp = await service.createTimestampBookmarkAsync(actorA, {
        contentId: 101,
        timestampSeconds: 95.8,
        noteText: 'جمع‌بندی استاد در دقیقه اول',
      });
      assert(createdTimestamp.ok, 'Actor A timestamp creation must succeed');
      if (!createdTimestamp.ok) return;
      assertEqual(
        createdTimestamp.entry.timestampSeconds,
        95,
        'Timestamp seconds must be floored to integer',
      );

      clock.tick(1000);
      const createdNote = await service.createNoteAsync(actorA, {
        contentId: 101,
        noteText: 'خلاصه شخصی برای مرور بعدی',
      });
      assert(createdNote.ok, 'Actor A note creation must succeed');

      // Cross-actor update and delete MUST return 403 FORBIDDEN
      const forbiddenUpdate = await service.updateEntryAsync(actorB, createdHighlight.entry.id, {
        noteText: 'تلاش غیرمجاز برای ویرایش',
      });
      assert(!forbiddenUpdate.ok, 'Actor B update must be rejected');
      if (!forbiddenUpdate.ok) {
        assertEqual(forbiddenUpdate.statusCode, 403, 'Cross-actor update must return 403');
        assertEqual(forbiddenUpdate.errorCode, 'FORBIDDEN', 'Cross-actor update error must be FORBIDDEN');
      }

      const forbiddenDelete = await service.deleteEntryAsync(actorB, createdHighlight.entry.id);
      assert(!forbiddenDelete.ok, 'Actor B delete must be rejected');
      if (!forbiddenDelete.ok) {
        assertEqual(forbiddenDelete.statusCode, 403, 'Cross-actor delete must return 403');
      }

      // Actor A update and export
      clock.tick(1000);
      const updated = await service.updateEntryAsync(actorA, createdHighlight.entry.id, {
        noteText: 'یادداشت به‌روزرسانی‌شده',
        highlightColor: 'blue',
      });
      assert(updated.ok, 'Actor A own update must succeed');
      if (updated.ok) {
        assertEqual(updated.entry.highlightColor, 'blue', 'Updated color must be blue');
      }

      const entries = await service.listEntriesForContentAsync(actorA, 101);
      assertEqual(entries.length, 3, 'Actor A must see all three saved entries');

      const md = exportStudyEntriesAsMarkdown(entries, {
        documentTitle: 'خلاصه مطالعه',
        language: 'fa',
      });
      assert(md.includes('# خلاصه مطالعه'), 'Markdown export must include document title');
      assert(md.includes('> اصل مدارا در گفت‌وگو'), 'Markdown export must blockquote highlight');
      assert(md.includes('[01:35]'), 'Markdown export must include formatted timestamp');

      const txt = service.exportEntriesAsText(entries, { language: 'en' });
      assert(txt.includes('[01:35]'), 'Plain-text export must include formatted timestamp');
      assertEqual(
        txt,
        exportStudyEntriesAsPlainText(entries, { language: 'en' }),
        'exportEntriesAsText must match exportStudyEntriesAsPlainText',
      );

      const deleted = await service.deleteEntryAsync(actorA, createdTimestamp.entry.id);
      assert(deleted.ok, 'Actor A own delete must succeed');
      const remaining = await service.listEntriesForContentAsync(actorA, 101);
      assertEqual(remaining.length, 2, 'Deleted entry must no longer appear');
    },
  },
  {
    id: 'stage35-offline-pack-and-child-safety',
    nameKey: 'tests.stage35.offlinePackAndChildSafety.name',
    descriptionKey: 'tests.stage35.offlinePackAndChildSafety.desc',
    run: async () => {
      const clock = new Stage35FakeClock();
      const studyRepo = new InMemoryStudyRepository();

      const childAgeGroup: AgeGroup = {
        id: 1,
        key: 'child',
        name: 'کودک',
        minAge: 6,
        maxAge: 11,
        themeKey: 'playful',
        sortOrder: 1,
        isActive: true,
      };
      const adultAgeGroup: AgeGroup = {
        id: 4,
        key: 'adult',
        name: 'بزرگسال',
        minAge: 18,
        maxAge: null,
        themeKey: 'editorial',
        sortOrder: 4,
        isActive: true,
      };

      const childStory = makeSampleContent({
        id: 201,
        slug: 'kindness-story',
        title: 'داستان مهربانی برای کودکان',
        body: '<p>داستان زیبا <script>alert(9)</script> برای کودکان.</p>',
      });
      const adultEssay = makeSampleContent({
        id: 202,
        slug: 'advanced-philosophy',
        title: 'تحلیل فلسفی ویژه بزرگسالان',
        body: '<p>مقاله تخصصی ویژه بزرگسالان.</p>',
      });

      const contentRepo = createStubContentRepository(
        [childStory, adultEssay],
        [
          { contentId: 201, ageGroupId: childAgeGroup.id },
          { contentId: 202, ageGroupId: adultAgeGroup.id },
        ],
        [
          {
            id: 1,
            contentId: 201,
            title: 'منبع معتبر کودک',
            url: 'https://example.org/ref',
            note: 'چاپ اول',
            sortOrder: 1,
          },
        ],
      );

      const offlineService = new OfflineReadingService({
        studyRepository: studyRepo,
        contentRepository: contentRepo,
        clock,
      });
      const studyService = new StudyToolsService({
        studyRepository: studyRepo,
        contentRepository: contentRepo,
        clock,
      });

      const saveChild = await offlineService.saveContentForOfflineAsync(201, null);
      assert(saveChild.ok, 'Saving child-safe content offline must succeed');
      if (saveChild.ok) {
        assert(
          !saveChild.pack.bodyHtml?.includes('<script>'),
          'Saved offline pack bodyHtml must be sanitized',
        );
        assertEqual(saveChild.pack.sources.length, 1, 'Saved offline pack must preserve sources');
      }

      const saveAdultAsChild = await offlineService.saveContentForOfflineAsync(202, childAgeGroup);
      assert(!saveAdultAsChild.ok, 'Child mode must not be allowed to save adult-only content offline');
      if (!saveAdultAsChild.ok) {
        assertEqual(saveAdultAsChild.statusCode, 403, 'Adult content save in child mode must return 403');
      }

      const saveAdultAsAdult = await offlineService.saveContentForOfflineAsync(202, adultAgeGroup);
      assert(saveAdultAsAdult.ok, 'Adult mode must save adult content offline');

      const adultList = await offlineService.listOfflinePacksAsync(adultAgeGroup);
      assertEqual(adultList.packs.length, 2, 'Adult mode sees both offline packs');

      const childList = await offlineService.listOfflinePacksAsync(childAgeGroup);
      assertEqual(childList.packs.length, 1, 'Child mode must only see child-allowed offline packs');
      assertEqual(childList.packs[0].contentId, 201, 'Child offline library must contain only content 201');

      const adultPackInChildMode = await offlineService.getOfflinePackBySlugAsync(
        'advanced-philosophy',
        childAgeGroup,
      );
      assertEqual(
        adultPackInChildMode,
        null,
        'getOfflinePackBySlugAsync must return null for adult content in child mode',
      );

      // Study notes cross-content list must also enforce child safety
      await studyService.createEntryAsync('user:5', {
        contentId: 201,
        kind: 'note',
        noteText: 'یادداشت داستان کودک',
      });
      await studyService.createEntryAsync('user:5', {
        contentId: 202,
        kind: 'note',
        noteText: 'یادداشت مقاله بزرگسال',
      });

      const childNotes = await studyService.listAllEntriesForActorAsync('user:5', childAgeGroup);
      assertEqual(childNotes.length, 1, 'Child mode must hide adult study notes');
      assertEqual(childNotes[0].contentId, 201, 'Only child-allowed study note must be visible');
    },
  },
  {
    id: 'stage35-pwa-csp-and-backup-exclusion',
    nameKey: 'tests.stage35.pwaCspAndBackupExclusion.name',
    descriptionKey: 'tests.stage35.pwaCspAndBackupExclusion.desc',
    run: async () => {
      const cspResult = validateCspPolicy(STAGE35_CSP_POLICY);
      assert(
        cspResult.isValid && cspResult.issues.length === 0,
        `Stage 35 CSP policy must pass with 0 issues: ${cspResult.issues.join('; ')}`,
      );

      // Verify offlinePacks is excluded from backup snapshots while studyNotes is included
      const stubStore = {
        getMetadata: () => ({
          databaseName: 'Stage35TestDB',
          databaseVersion: envConfig.databaseVersion,
          metaStoreName: STORE_NAMES.META,
        }),
        getObjectStoreNames: async () => [
          STORE_NAMES.META,
          STORE_NAMES.STUDY_NOTES,
          STORE_NAMES.OFFLINE_PACKS,
        ],
        getAll: async (storeName: string) => {
          if (storeName === STORE_NAMES.STUDY_NOTES) {
            return [{ id: 1, actorKey: 'user:1', noteText: 'ok' }];
          }
          if (storeName === STORE_NAMES.OFFLINE_PACKS) {
            return [{ contentId: 10, slug: 'offline-only' }];
          }
          return [];
        },
      } as unknown as IndexedDbDataStore;

      const snapshotProvider = new IndexedDbBackupSnapshotProvider(stubStore);
      const exported = await snapshotProvider.exportFullSnapshotAsync();
      assert(
        !(STORE_NAMES.OFFLINE_PACKS in exported.tables),
        'offlinePacks must be excluded from .bak database snapshots',
      );
      assert(
        STORE_NAMES.STUDY_NOTES in exported.tables,
        'studyNotes should be preserved in database snapshots',
      );

      // registerPwaServiceWorkerAsync must never throw in non-SW or sandboxed environments
      const outcome = await registerPwaServiceWorkerAsync();
      assert(
        typeof outcome.registered === 'boolean',
        'registerPwaServiceWorkerAsync must return a structured outcome without throwing',
      );
    },
  },
];
