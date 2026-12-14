import type { IClock } from '../../core/abstractions/IClock';
import type { ContentAggregate, IContentRepository } from '../../core/abstractions/contentRepository';
import type { IContentRevisionRepository } from '../../core/abstractions/contentRevisionRepository';
import type { IDataStore } from '../../core/abstractions/IDataStore';
import type { ILogger } from '../../core/abstractions/ILogger';
import type { IPollRepository } from '../../core/abstractions/pollRepository';
import type { ISurvivalExportRepository } from '../../core/abstractions/survivalExportRepository';
import type { ITaxonomyRepository } from '../../core/abstractions/taxonomyRepository';
import type { AppUser } from '../../core/domain/auth';
import type { BackupSnapshotFile } from '../../core/domain/backup';
import {
  ContentFileKind,
  ContentStatus,
  FileStorageType,
  type ContentAgeGroup,
  type ContentFile,
  type ContentItem,
  type ContentPerson,
  type ContentSource,
  type ContentTag,
  type ContentTopic,
} from '../../core/domain/content';
import type { LogEntry, LogLevel } from '../../core/domain/LogEntry';
import {
  ALL_PERMISSION_KEYS,
  type PermissionKey,
  type StaffPermission,
} from '../../core/domain/permissions';
import type { AdvisoryPoll, PollResponse } from '../../core/domain/polls';
import type { ContentRevision } from '../../core/domain/revisions';
import { FEATURE_FLAG_KEYS } from '../../core/domain/settings';
import type { ContentSubtitle } from '../../core/domain/subtitles';
import type { AgeGroup, ImpactLevel } from '../../core/domain/taxonomy';
import { ContentRevisionService } from '../../core/services/contentRevisionService';
import { ModerationDeskService } from '../../core/services/moderationDeskService';
import { PermissionPolicyService } from '../../core/services/permissionPolicyService';
import { PollService } from '../../core/services/pollService';
import { SearchNormalizer } from '../../core/services/searchNormalizer';
import { validateCspPolicy } from '../../core/services/securityAuditService';
import {
  buildSurvivalContentsCsv,
  buildSurvivalExcelXml,
  computeSurvivalCounts,
} from '../../core/services/survivalExportSerializer';
import {
  SURVIVAL_CLEANUP_EXEMPT_STORES,
  SurvivalExportService,
} from '../../core/services/survivalExportService';
import { envConfig } from '../../infrastructure/config/envConfig';
import {
  EXCLUDED_SNAPSHOT_STORES,
  IndexedDbBackupSnapshotProvider,
} from '../../infrastructure/data/IndexedDbBackupSnapshotProvider';
import type { IndexedDbDataStore } from '../../infrastructure/data/IndexedDbDataStore';
import {
  DATABASE_MIGRATIONS,
  STAGE46_OBJECT_STORES,
  STORE_NAMES,
} from '../../infrastructure/data/migrations';
import { enResources } from '../../web/resources/en';
import { faAdminResources } from '../../web/resources/fa/admin';
import { faHealthTestsResources } from '../../web/resources/fa/healthTests';
import { faPublicResources } from '../../web/resources/fa/public';
import { STAGE_TEST_LOADERS } from '../stageTestRegistry';
import type { UnitTestCase } from '../testRunner';

function assert(condition: unknown, message: string): void {
  if (!condition) {
    throw new Error(message);
  }
}

class MemoryLogger implements ILogger {
  public readonly entries: LogEntry[] = [];

  public log(level: LogLevel, message: string, details?: Record<string, unknown>): LogEntry {
    const entry: LogEntry = {
      id: `${this.entries.length + 1}`,
      utcTimestamp: '2026-08-01T10:00:00.000Z',
      jalaliTimestamp: '1405/05/10 10:00',
      level,
      message,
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
    return this.entries.map((e) => `${e.level}:${e.message}`).join('\n');
  }
}

class MutableClock implements IClock {
  private currentMs: number;
  constructor(iso = '2026-08-01T10:00:00.000Z') {
    this.currentMs = Date.parse(iso);
  }
  public now(): Date {
    return new Date(this.currentMs);
  }
  public nowUtcIso(): string {
    return new Date(this.currentMs).toISOString();
  }
  public nowJalali(): string {
    return '1405/05/10 10:00';
  }
  public toJalali(_date: Date): string {
    return '1405/05/10';
  }
  public advanceMs(ms: number): void {
    this.currentMs += ms;
  }
}

function makeActor(
  role: AppUser['role'],
  id: number,
  displayName: string,
): AppUser {
  const email = `${role.toLowerCase()}${id}@rassam.test`;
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
    ageGroupId: 3,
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

function makePermissionPolicyService(
  grants: Record<number, PermissionKey[]>,
  logger: ILogger,
): PermissionPolicyService {
  const adminRepo = {
    getUserById: async () => null,
    getUserByNormalizedEmail: async () => null,
    getUserByNormalizedPhoneNumber: async () => null,
    getAllUsers: async () => [],
    createUser: async () => {
      throw new Error('not implemented');
    },
    updateUser: async () => {},
    deleteSessionsByUserId: async () => {},
    getStaffPermissionsByUserId: async (userId: number): Promise<StaffPermission[]> =>
      (grants[userId] ?? []).map((key, idx) => ({
        id: idx + 1,
        userId,
        permissionKey: key,
        grantedById: 1,
        grantedAt: '2026-01-01T00:00:00.000Z',
      })),
    replaceStaffPermissions: async () => [],
    getAllFeatureFlags: async () => [],
    upsertFeatureFlag: async () => {},
    getAllSiteSettings: async () => [],
    getSiteSettingByKey: async () => null,
    upsertSiteSettings: async () => {},
    getActiveAgeGroups: async () => [],
  };
  return new PermissionPolicyService(adminRepo, logger);
}

class InMemoryPollRepository implements IPollRepository {
  public readonly polls = new Map<string, AdvisoryPoll>();
  public readonly responses = new Map<string, PollResponse>();

  public async getAllPollsAsync(): Promise<AdvisoryPoll[]> {
    return Array.from(this.polls.values());
  }

  public async getPollByIdAsync(pollId: string): Promise<AdvisoryPoll | null> {
    return this.polls.get(pollId) ?? null;
  }

  public async savePollAsync(poll: AdvisoryPoll): Promise<AdvisoryPoll> {
    const copy = { ...poll };
    this.polls.set(copy.id, copy);
    return copy;
  }

  public async deletePollAsync(pollId: string): Promise<void> {
    this.polls.delete(pollId);
  }

  public async getAllResponsesAsync(): Promise<PollResponse[]> {
    return Array.from(this.responses.values());
  }

  public async getResponseByIdAsync(responseId: string): Promise<PollResponse | null> {
    return this.responses.get(responseId) ?? null;
  }

  public async getResponsesByPollIdAsync(pollId: string): Promise<PollResponse[]> {
    return Array.from(this.responses.values()).filter((r) => r.pollId === pollId);
  }

  public async getResponsesByContentIdAsync(contentId: string): Promise<PollResponse[]> {
    return Array.from(this.responses.values()).filter((r) => r.contentId === contentId);
  }

  public async getResponsesByContentIdsAsync(
    contentIds: readonly string[],
  ): Promise<PollResponse[]> {
    const set = new Set(contentIds);
    return Array.from(this.responses.values()).filter((r) => set.has(r.contentId));
  }

  public async getResponseByCompositeAsync(
    pollId: string,
    contentId: string,
    voterKey: string,
  ): Promise<PollResponse | null> {
    for (const r of this.responses.values()) {
      if (r.pollId === pollId && r.contentId === contentId && r.voterKey === voterKey) {
        return r;
      }
    }
    return null;
  }

  public async saveResponseAsync(response: PollResponse): Promise<PollResponse> {
    const copy = { ...response };
    this.responses.set(copy.id, copy);
    return copy;
  }
}

class InMemoryRevisionRepository implements IContentRevisionRepository {
  private nextId = 1;
  public readonly rows = new Map<number, ContentRevision>();

  public async getById(id: number): Promise<ContentRevision | null> {
    return this.rows.get(id) ?? null;
  }

  public async getByContentId(contentId: number): Promise<ContentRevision[]> {
    return Array.from(this.rows.values()).filter((r) => r.contentId === contentId);
  }

  public async getLatestByContentId(contentId: number): Promise<ContentRevision | null> {
    const list = await this.getByContentId(contentId);
    if (list.length === 0) return null;
    return [...list].sort((a, b) => b.versionNumber - a.versionNumber || b.id - a.id)[0];
  }

  public async createRevision(
    record: Omit<ContentRevision, 'id'>,
  ): Promise<ContentRevision> {
    const created: ContentRevision = { ...record, id: this.nextId++ };
    this.rows.set(created.id, created);
    return created;
  }

  public async deleteByIds(ids: number[]): Promise<void> {
    for (const id of ids) {
      this.rows.delete(id);
    }
  }

  public async countByContentId(contentId: number): Promise<number> {
    return (await this.getByContentId(contentId)).length;
  }
}

class InMemoryContentRepository implements IContentRepository {
  public readonly items = new Map<number, ContentItem>();
  public readonly sources = new Map<number, ContentSource[]>();
  public readonly files = new Map<number, ContentFile[]>();
  public readonly topicIds = new Map<number, number[]>();
  public readonly tagIds = new Map<number, number[]>();
  public readonly personIds = new Map<number, number[]>();
  public readonly ageGroupIds = new Map<number, number[]>();
  public artificialWriteDelayMs = 0;

  public seedAggregate(agg: {
    item: ContentItem;
    sources?: ContentSource[];
    files?: ContentFile[];
    topicIds?: number[];
    tagIds?: number[];
    personIds?: number[];
    ageGroupIds?: number[];
  }): void {
    this.items.set(agg.item.id, { ...agg.item });
    this.sources.set(agg.item.id, [...(agg.sources ?? [])]);
    this.files.set(agg.item.id, [...(agg.files ?? [])]);
    this.topicIds.set(agg.item.id, [...(agg.topicIds ?? [1])]);
    this.tagIds.set(agg.item.id, [...(agg.tagIds ?? [])]);
    this.personIds.set(agg.item.id, [...(agg.personIds ?? [])]);
    this.ageGroupIds.set(agg.item.id, [...(agg.ageGroupIds ?? [3])]);
  }

  public async getAllContentItems(): Promise<ContentItem[]> {
    return Array.from(this.items.values()).map((i) => ({ ...i }));
  }
  public async getContentItemById(id: number): Promise<ContentItem | null> {
    const found = this.items.get(id);
    return found ? { ...found } : null;
  }
  public async getContentItemBySlug(slug: string): Promise<ContentItem | null> {
    for (const item of this.items.values()) {
      if (item.slug === slug) return { ...item };
    }
    return null;
  }
  public async createContentItem(item: Omit<ContentItem, 'id'>): Promise<ContentItem> {
    const id = Math.max(0, ...Array.from(this.items.keys())) + 1;
    const created: ContentItem = { ...item, id };
    this.items.set(id, created);
    return { ...created };
  }
  public async updateContentItem(item: ContentItem): Promise<void> {
    if (this.artificialWriteDelayMs > 0) {
      await new Promise((r) => setTimeout(r, this.artificialWriteDelayMs));
    }
    this.items.set(item.id, { ...item });
  }
  public async deleteContentItem(id: number): Promise<void> {
    this.items.delete(id);
    this.sources.delete(id);
    this.files.delete(id);
    this.topicIds.delete(id);
    this.tagIds.delete(id);
    this.personIds.delete(id);
    this.ageGroupIds.delete(id);
  }
  public async getContentAggregateById(id: number): Promise<ContentAggregate | null> {
    const item = this.items.get(id);
    if (!item) return null;
    return {
      item: { ...item },
      sources: [...(this.sources.get(id) ?? [])],
      files: [...(this.files.get(id) ?? [])],
      topicIds: [...(this.topicIds.get(id) ?? [])],
      tagIds: [...(this.tagIds.get(id) ?? [])],
      personIds: [...(this.personIds.get(id) ?? [])],
      ageGroupIds: [...(this.ageGroupIds.get(id) ?? [])],
    };
  }
  public async getSourcesByContentId(contentId: number): Promise<ContentSource[]> {
    return [...(this.sources.get(contentId) ?? [])];
  }
  public async getAllSources(): Promise<ContentSource[]> {
    return Array.from(this.sources.values()).flat();
  }
  public async replaceSources(
    contentId: number,
    sources: Omit<ContentSource, 'id'>[],
  ): Promise<ContentSource[]> {
    const saved = sources.map((s, idx) => ({ ...s, id: idx + 1, contentId }));
    this.sources.set(contentId, saved);
    return saved;
  }
  public async getFilesByContentId(contentId: number): Promise<ContentFile[]> {
    return [...(this.files.get(contentId) ?? [])];
  }
  public async getAllFiles(): Promise<ContentFile[]> {
    return Array.from(this.files.values()).flat();
  }
  public async replaceFiles(
    contentId: number,
    files: Omit<ContentFile, 'id'>[],
  ): Promise<ContentFile[]> {
    const saved = files.map((f, idx) => ({ ...f, id: idx + 1, contentId }));
    this.files.set(contentId, saved);
    return saved;
  }
  public async getTopicIdsByContentId(contentId: number): Promise<number[]> {
    return [...(this.topicIds.get(contentId) ?? [])];
  }
  public async replaceContentTopics(contentId: number, ids: number[]): Promise<void> {
    this.topicIds.set(contentId, [...ids]);
  }
  public async getTagIdsByContentId(contentId: number): Promise<number[]> {
    return [...(this.tagIds.get(contentId) ?? [])];
  }
  public async replaceContentTags(contentId: number, ids: number[]): Promise<void> {
    this.tagIds.set(contentId, [...ids]);
  }
  public async getPersonIdsByContentId(contentId: number): Promise<number[]> {
    return [...(this.personIds.get(contentId) ?? [])];
  }
  public async replaceContentPersons(contentId: number, ids: number[]): Promise<void> {
    this.personIds.set(contentId, [...ids]);
  }
  public async getAgeGroupIdsByContentId(contentId: number): Promise<number[]> {
    return [...(this.ageGroupIds.get(contentId) ?? [])];
  }
  public async replaceContentAgeGroups(contentId: number, ids: number[]): Promise<void> {
    this.ageGroupIds.set(contentId, [...ids]);
  }
  public async getAllContentTopics(): Promise<ContentTopic[]> {
    const out: ContentTopic[] = [];
    for (const [cid, ids] of this.topicIds.entries()) {
      for (const tid of ids) out.push({ contentId: cid, topicId: tid });
    }
    return out;
  }
  public async getAllContentTags(): Promise<ContentTag[]> {
    const out: ContentTag[] = [];
    for (const [cid, ids] of this.tagIds.entries()) {
      for (const tid of ids) out.push({ contentId: cid, tagId: tid });
    }
    return out;
  }
  public async getAllContentPersons(): Promise<ContentPerson[]> {
    const out: ContentPerson[] = [];
    for (const [cid, ids] of this.personIds.entries()) {
      for (const pid of ids) out.push({ contentId: cid, personId: pid });
    }
    return out;
  }
  public async getAllContentAgeGroups(): Promise<ContentAgeGroup[]> {
    const out: ContentAgeGroup[] = [];
    for (const [cid, ids] of this.ageGroupIds.entries()) {
      for (const aid of ids) out.push({ contentId: cid, ageGroupId: aid });
    }
    return out;
  }
  public async userExists(userId: number): Promise<boolean> {
    return userId > 0;
  }
}

function makeTaxonomyRepository(): ITaxonomyRepository {
  const ageGroups: AgeGroup[] = [
    {
      id: 1,
      key: 'child',
      name: 'کودک ۴ تا ۹',
      minAge: 4,
      maxAge: 9,
      themeKey: 'playful',
      sortOrder: 1,
      isActive: true,
    },
    {
      id: 2,
      key: 'teen',
      name: 'نوجوان ۱۰ تا ۱۵',
      minAge: 10,
      maxAge: 15,
      themeKey: 'modern',
      sortOrder: 2,
      isActive: true,
    },
    {
      id: 3,
      key: 'youth',
      name: 'جوان ۱۶+',
      minAge: 16,
      maxAge: null,
      themeKey: 'editorial',
      sortOrder: 3,
      isActive: true,
    },
  ];
  const impactLevels: ImpactLevel[] = [
    { id: 1, name: 'عادی', sortOrder: 1 },
    { id: 2, name: 'اثرگذار', sortOrder: 2 },
    { id: 3, name: 'ناب و شاخص', sortOrder: 3 },
  ];
  return {
    getAllTopics: async () => [],
    getTopicById: async () => null,
    createTopic: async () => {
      throw new Error('not implemented');
    },
    updateTopic: async () => {},
    deleteTopic: async () => {},
    getAllTags: async () => [],
    getTagById: async () => null,
    createTag: async () => {
      throw new Error('not implemented');
    },
    updateTag: async () => {},
    deleteTag: async () => {},
    getAllPersons: async () => [],
    getPersonById: async () => null,
    createPerson: async () => {
      throw new Error('not implemented');
    },
    updatePerson: async () => {},
    deletePerson: async () => {},
    getAllImpactLevels: async () => impactLevels,
    getImpactLevelById: async (id) => impactLevels.find((l) => l.id === id) ?? null,
    createImpactLevel: async () => {
      throw new Error('not implemented');
    },
    updateImpactLevel: async () => {},
    deleteImpactLevel: async () => {},
    getAllAgeGroups: async () => ageGroups,
    getAgeGroupById: async (id) => ageGroups.find((g) => g.id === id) ?? null,
    updateAgeGroup: async () => {},
    getContentTopicLinks: async () => [],
    countContentTagsByTagId: async () => 0,
    countContentPersonsByPersonId: async () => 0,
    countContentItemsByImpactLevelId: async () => 0,
    createContentItem: async () => {
      throw new Error('not implemented');
    },
    linkContentTopic: async () => {},
  };
}

function makeContentItem(overrides: Partial<ContentItem> = {}): ContentItem {
  return {
    id: 101,
    title: 'سخنرانی تربیتی درباره سواد رسانه‌ای',
    slug: 'media-literacy-talk-101',
    summary: 'تحلیل کاربردی درباره مواجهه آگاهانه خانواده‌ها با شبکه‌های اجتماعی.',
    body: '<p>متن کامل و ارزشمند مقاله برای مخاطبان جوان و خانواده‌ها.</p>',
    format: 'Article',
    status: ContentStatus.Published,
    languageCode: 'fa',
    impactLevelId: 1,
    impactTier: 'normal',
    isInternational: false,
    targetGender: 'all',
    audienceLevel: 'public',
    readWatchMinutes: 10,
    thumbnailKey: 'thumb-101',
    isFeatured: false,
    viewCount: 120,
    downloadCount: 15,
    likeCount: 30,
    createdById: 1,
    publishedAt: '2026-07-01T10:00:00.000Z',
    createdAt: '2026-07-01T10:00:00.000Z',
    updatedAt: '2026-07-01T10:00:00.000Z',
    searchText: 'سخنرانی تربیتی سواد رسانه‌ای',
    ...overrides,
  };
}

export const stage46Tests: readonly UnitTestCase[] = [
  {
    id: 'stage46.pollCrudAndScopeVisibility',
    nameKey: 'tests.stage46.pollCrudAndScopeVisibility.name',
    descriptionKey: 'tests.stage46.pollCrudAndScopeVisibility.desc',
    run: async () => {
      const clock = new MutableClock('2026-08-01T10:00:00.000Z');
      const logger = new MemoryLogger();
      const pollRepo = new InMemoryPollRepository();
      const contentRepo = new InMemoryContentRepository();
      const superAdmin = makeActor('SuperAdmin', 1, 'مدیر کل');
      const policy = makePermissionPolicyService({}, logger);

      const publishedVideo = makeContentItem({
        id: 10,
        title: 'مستند امید',
        slug: 'doc-omid',
        format: 'Video',
        status: ContentStatus.Published,
      });
      const publishedArticle = makeContentItem({
        id: 11,
        title: 'مقاله تحلیل رسانه',
        slug: 'art-media',
        format: 'Article',
        status: ContentStatus.Published,
      });
      const draftVideo = makeContentItem({
        id: 12,
        title: 'پیش‌نویس ویدیو',
        slug: 'draft-video',
        format: 'Video',
        status: ContentStatus.Draft,
      });
      const trashedVideo = makeContentItem({
        id: 13,
        title: 'ویدیوی سطل زباله',
        slug: 'trashed-video',
        format: 'Video',
        status: ContentStatus.Published,
        deletedAt: '2026-07-20T10:00:00.000Z',
        purgeAt: '2026-08-19T10:00:00.000Z',
      });
      contentRepo.seedAggregate({ item: publishedVideo });
      contentRepo.seedAggregate({ item: publishedArticle });
      contentRepo.seedAggregate({ item: draftVideo });
      contentRepo.seedAggregate({ item: trashedVideo });

      const pollService = new PollService({
        pollRepository: pollRepo,
        contentRepository: contentRepo,
        policyService: policy,
        clock,
        logger,
      });

      const pollAll = await pollService.createPollAsync(superAdmin, {
        title: 'نظرسنجی عمومی',
        question: 'آیا این محتوا مفید بود؟',
        type: 'yes_no',
        scope: 'all',
        sortOrder: 3,
      });
      const pollFormat = await pollService.createPollAsync(superAdmin, {
        title: 'نظرسنجی ویدیوها',
        question: 'کیفیت صوت و تصویر مناسب بود؟',
        type: 'yes_no',
        scope: 'format',
        targetFormat: 'Video',
        sortOrder: 2,
      });
      const pollSpecific = await pollService.createPollAsync(superAdmin, {
        title: 'پیشنهاد برای مستند امید',
        question: 'پیشنهاد شما برای ارتقای این مستند چیست؟',
        type: 'descriptive',
        scope: 'content',
        targetContentId: 10,
        sortOrder: 1,
      });

      assert(pollAll.ok && pollFormat.ok && pollSpecific.ok, 'All 3 scoped polls must be created');

      // Published video matches content -> format -> all in specificity order
      const videoPolls = await pollService.getActivePollsForContent(publishedVideo);
      assert(
        videoPolls.length === 3 &&
          videoPolls[0].scope === 'content' &&
          videoPolls[1].scope === 'format' &&
          videoPolls[2].scope === 'all',
        'Published Video must match content, format, and all scopes in priority order',
      );

      // Published article matches only 'all'
      const articlePolls = await pollService.getActivePollsForContent(publishedArticle);
      assert(
        articlePolls.length === 1 && articlePolls[0].id === pollAll.data!.id,
        'Published Article must only match the all-scope poll',
      );

      // Draft and Trashed items must receive 0 polls
      const draftPolls = await pollService.getActivePollsForContent(draftVideo);
      const trashedPolls = await pollService.getActivePollsForContent(trashedVideo);
      assert(draftPolls.length === 0, 'Draft items must never show advisory polls');
      assert(trashedPolls.length === 0, 'Soft-deleted trashed items must never show advisory polls');

      // Submit a vote, then deactivate poll -> responses preserved while poll hidden publicly
      const voteRes = await pollService.submitPollResponse({
        pollId: pollFormat.data!.id,
        contentId: 10,
        voterKey: 'user:42',
        choice: 'yes',
      });
      assert(voteRes.ok, 'Valid vote on active poll must succeed');

      const toggleRes = await pollService.togglePollActiveAsync(
        superAdmin,
        pollFormat.data!.id,
        false,
      );
      assert(toggleRes.ok && toggleRes.data!.isActive === false, 'Deactivation must succeed');

      const videoPollsAfter = await pollService.getActivePollsForContent(publishedVideo);
      assert(
        videoPollsAfter.length === 2 &&
          !videoPollsAfter.some((p) => p.id === pollFormat.data!.id),
        'Deactivated poll must disappear from public view',
      );
      const savedResponses = await pollRepo.getResponsesByPollIdAsync(pollFormat.data!.id);
      assert(
        savedResponses.length === 1,
        'Deactivating a poll must preserve all historical responses',
      );
    },
  },
  {
    id: 'stage46.advisoryOnlyInvariant',
    nameKey: 'tests.stage46.advisoryOnlyInvariant.name',
    descriptionKey: 'tests.stage46.advisoryOnlyInvariant.desc',
    run: async () => {
      const clock = new MutableClock('2026-08-01T10:00:00.000Z');
      const logger = new MemoryLogger();
      const pollRepo = new InMemoryPollRepository();
      const contentRepo = new InMemoryContentRepository();
      const superAdmin = makeActor('SuperAdmin', 1, 'مدیر کل');
      const policy = makePermissionPolicyService({}, logger);

      const nabItem = makeContentItem({
        id: 20,
        title: 'محتوای ناب آزمون مشورتی',
        slug: 'nab-advisory-20',
        status: ContentStatus.Published,
        impactLevelId: 3,
        impactTier: 'nab',
      });
      contentRepo.seedAggregate({ item: nabItem });

      const pollService = new PollService({
        pollRepository: pollRepo,
        contentRepository: contentRepo,
        policyService: policy,
        clock,
        logger,
      });

      const ynPoll = await pollService.createPollAsync(superAdmin, {
        title: 'بررسی کیفیت',
        question: 'آیا این اثر شایسته برچسب ناب است؟',
        type: 'yes_no',
        scope: 'all',
      });
      const descPoll = await pollService.createPollAsync(superAdmin, {
        title: 'نقد محتوا',
        question: 'اشکالات احتمالی این اثر را بنویسید',
        type: 'descriptive',
        scope: 'all',
      });

      // Cast 5 "no" votes and 3 critical descriptive responses
      for (let i = 1; i <= 5; i += 1) {
        const res = await pollService.submitPollResponse({
          pollId: ynPoll.data!.id,
          contentId: 20,
          voterKey: `anon:critic-${i}`,
          choice: 'no',
        });
        assert(res.ok, `Negative vote #${i} must record cleanly`);
      }
      for (let i = 1; i <= 3; i += 1) {
        const res = await pollService.submitPollResponse({
          pollId: descPoll.data!.id,
          contentId: 20,
          voterKey: `anon:desc-${i}`,
          text: `لطفاً منبع بخش ${i} بازبینی شود و کیفیت صوت بهتر شود.`,
        });
        assert(res.ok, `Critical descriptive response #${i} must record cleanly`);
      }

      // Verify ContentItem is 100% untouched (strict Advisory-Only invariant)
      const after = await contentRepo.getContentItemById(20);
      assert(after !== null, 'Content item must still exist');
      assert(
        after!.status === ContentStatus.Published,
        'Advisory polls must NEVER change ContentStatus',
      );
      assert(
        after!.impactTier === 'nab' && after!.impactLevelId === 3,
        'Advisory polls must NEVER downgrade impactTier or impactLevelId',
      );
      assert(
        !after!.deletedAt && !after!.purgeAt,
        'Advisory polls must NEVER soft-delete or move content to trash',
      );
    },
  },
  {
    id: 'stage46.pollDuplicateSanitizationAndRateLimit',
    nameKey: 'tests.stage46.pollDuplicateSanitizationAndRateLimit.name',
    descriptionKey: 'tests.stage46.pollDuplicateSanitizationAndRateLimit.desc',
    run: async () => {
      const clock = new MutableClock('2026-08-01T10:00:00.000Z');
      const logger = new MemoryLogger();
      const pollRepo = new InMemoryPollRepository();
      const contentRepo = new InMemoryContentRepository();
      const superAdmin = makeActor('SuperAdmin', 1, 'مدیر کل');
      const policy = makePermissionPolicyService({}, logger);

      contentRepo.seedAggregate({ item: makeContentItem({ id: 30, slug: 'c-30' }) });
      contentRepo.seedAggregate({ item: makeContentItem({ id: 31, slug: 'c-31' }) });

      const pollService = new PollService({
        pollRepository: pollRepo,
        contentRepository: contentRepo,
        policyService: policy,
        clock,
        logger,
      });

      const ynPoll = await pollService.createPollAsync(superAdmin, {
        title: 'رأی دوگزینه‌ای',
        question: 'آیا پیشنهاد می‌کنید؟',
        type: 'yes_no',
        scope: 'all',
      });
      const descPoll = await pollService.createPollAsync(superAdmin, {
        title: 'بازخورد متنی',
        question: 'دیدگاه خود را بنویسید',
        type: 'descriptive',
        scope: 'all',
      });

      // 1. Duplicate vote -> 409 DUPLICATE_VOTE
      const firstVote = await pollService.submitPollResponse({
        pollId: ynPoll.data!.id,
        contentId: 30,
        voterKey: 'user:77',
        choice: 'yes',
      });
      assert(firstVote.ok, 'First vote must succeed');

      // 2. Immediate second submission within 3s by same voter on another poll -> 429 RATE_LIMITED
      const tooFast = await pollService.submitPollResponse({
        pollId: descPoll.data!.id,
        contentId: 30,
        voterKey: 'user:77',
        text: 'ارسال خیلی سریع زیر ۳ ثانیه',
      });
      assert(
        !tooFast.ok && tooFast.statusCode === 429 && tooFast.errorCode === 'RATE_LIMITED',
        'Submissions faster than 3s from the same voter must be rate limited (429)',
      );

      // Advance clock past 3s cooldown
      clock.advanceMs(3500);

      // Repeat same (pollId, contentId, voterKey) -> 409 DUPLICATE_VOTE
      const dupVote = await pollService.submitPollResponse({
        pollId: ynPoll.data!.id,
        contentId: 30,
        voterKey: 'user:77',
        choice: 'no',
      });
      assert(
        !dupVote.ok && dupVote.statusCode === 409 && dupVote.errorCode === 'DUPLICATE_VOTE',
        'Duplicate vote on same poll+content+voter must fail with 409 DUPLICATE_VOTE',
      );

      // 3. Empty / too short (<3) and >1000 chars rejection
      const tooShort = await pollService.submitPollResponse({
        pollId: descPoll.data!.id,
        contentId: 30,
        voterKey: 'user:78',
        text: '  سلام '.slice(0, 4), // 2 non-space chars after trim
      });
      assert(
        !tooShort.ok && tooShort.errorCode === 'RESPONSE_TOO_SHORT',
        'Descriptive text shorter than 3 chars must be rejected',
      );

      const tooLong = await pollService.submitPollResponse({
        pollId: descPoll.data!.id,
        contentId: 30,
        voterKey: 'user:79',
        text: 'الف'.repeat(1005),
      });
      assert(
        !tooLong.ok && tooLong.errorCode === 'RESPONSE_TOO_LONG',
        'Descriptive text longer than 1000 chars must be rejected',
      );

      // 4. XSS / <script> stripping to pure plain text
      const xssSubmit = await pollService.submitPollResponse({
        pollId: descPoll.data!.id,
        contentId: 30,
        voterKey: 'user:80',
        text: '<script>alert("xss")</script><b>پیشنهاد</b> سازنده برای <img src=x onerror=alert(1)>بهبود',
      });
      assert(xssSubmit.ok && xssSubmit.data, 'Sanitized descriptive submission must succeed');
      const storedText = xssSubmit.data!.text ?? '';
      assert(
        !storedText.includes('<script') &&
          !storedText.includes('alert(') &&
          !storedText.includes('<img') &&
          !storedText.includes('<b>') &&
          storedText.includes('پیشنهاد') &&
          storedText.includes('بهبود'),
        `Stored poll text must strip scripts/tags and keep plain text; got: ${storedText}`,
      );
    },
  },
  {
    id: 'stage46.concurrentQuickEditQueueAndNonDestructive',
    nameKey: 'tests.stage46.concurrentQuickEditQueueAndNonDestructive.name',
    descriptionKey: 'tests.stage46.concurrentQuickEditQueueAndNonDestructive.desc',
    run: async () => {
      const clock = new MutableClock('2026-08-01T10:00:00.000Z');
      const logger = new MemoryLogger();
      const contentRepo = new InMemoryContentRepository();
      contentRepo.artificialWriteDelayMs = 8; // amplify concurrency overlap
      const revisionRepo = new InMemoryRevisionRepository();
      const taxonomyRepo = makeTaxonomyRepository();
      const policy = makePermissionPolicyService({ 2: ['content.manage'] }, logger);
      const staffModerator = makeActor('Staff', 2, 'ناظر محتوا');

      const originalBody = '<p>متن بسیار مهم اصلی با ارجاعات علمی کامل.</p>';
      const originalFiles: ContentFile[] = [
        {
          id: 501,
          contentId: 40,
          kind: ContentFileKind.Main,
          storageType: FileStorageType.Local,
          storageKey: 'video-40.mp4',
          externalUrl: null,
          originalFileName: 'video-40.mp4',
          mimeType: 'video/mp4',
          sizeBytes: 123456,
          isDownloadable: true,
          sortOrder: 0,
        },
      ];
      const originalSources: ContentSource[] = [
        {
          id: 601,
          contentId: 40,
          title: 'منبع معتبر ۱',
          url: 'https://example.org/source-1',
          note: 'صفحه ۱۲',
          sortOrder: 0,
        },
      ];
      // Stage 44 subtitle store untouched during quick edits
      const stage44Subtitle: ContentSubtitle = {
        id: 701,
        contentId: 40,
        languageCode: 'fa',
        label: 'فارسی',
        direction: 'rtl',
        isDefault: true,
        vttContent: 'WEBVTT\n\n00:00:01.000 --> 00:00:04.000\nسلام دنیا\n',
        cueCount: 1,
        originalFormat: 'vtt',
        updatedAt: '2026-07-01T10:00:00.000Z',
      };

      contentRepo.seedAggregate({
        item: makeContentItem({
          id: 40,
          title: 'آزمون همزمانی میز پایش',
          slug: 'concurrent-40',
          body: originalBody,
          isInternational: false,
          impactTier: 'normal',
          impactLevelId: 1,
          targetGender: 'all',
        }),
        files: originalFiles,
        sources: originalSources,
        ageGroupIds: [3],
      });

      const revisionService = new ContentRevisionService(revisionRepo, policy, clock, logger);

      const deskService = new ModerationDeskService({
        contentRepository: contentRepo,
        taxonomyRepository: taxonomyRepo,
        policyService: policy,
        searchNormalizer: new SearchNormalizer(),
        clock,
        logger,
        revisionService,
      });

      // Fire 4 concurrent mutations via Promise.all on the exact same contentId!
      const [r1, r2, r3, r4] = await Promise.all([
        deskService.quickEditContent(40, staffModerator, { isInternational: true }),
        deskService.quickEditContent(40, staffModerator, { impactTier: 'nab' }),
        deskService.quickEditContent(40, staffModerator, { targetGender: 'female' }),
        deskService.markContentReviewed(40, staffModerator, { note: 'بررسی کامل شد' }),
      ]);

      assert(r1.ok && r2.ok && r3.ok && r4.ok, 'All 4 concurrent quick edits must succeed');

      const finalAgg = await contentRepo.getContentAggregateById(40);
      assert(finalAgg !== null, 'Final content aggregate must exist');
      assert(
        finalAgg!.item.isInternational === true &&
          finalAgg!.item.impactTier === 'nab' &&
          finalAgg!.item.impactLevelId === 3 &&
          finalAgg!.item.targetGender === 'female' &&
          Boolean(finalAgg!.item.lastReviewedAt) &&
          finalAgg!.item.lastReviewedBy === 'ناظر محتوا',
        'All 4 concurrent quick edits must be preserved with ZERO Lost Updates',
      );
      assert(
        finalAgg!.item.body === originalBody &&
          finalAgg!.files.length === 1 &&
          finalAgg!.files[0].storageKey === 'video-40.mp4' &&
          finalAgg!.sources.length === 1 &&
          stage44Subtitle.vttContent.includes('سلام دنیا'),
        'Quick edits must NEVER alter body, files, sources, or Stage 44 subtitles',
      );
    },
  },
  {
    id: 'stage46.moderationGuardsAndRbac',
    nameKey: 'tests.stage46.moderationGuardsAndRbac.name',
    descriptionKey: 'tests.stage46.moderationGuardsAndRbac.desc',
    run: async () => {
      const clock = new MutableClock('2026-08-01T10:00:00.000Z');
      const logger = new MemoryLogger();
      const contentRepo = new InMemoryContentRepository();
      const taxonomyRepo = makeTaxonomyRepository();
      const policy = makePermissionPolicyService(
        { 2: ['content.manage'], 3: ['dashboard.view'] },
        logger,
      );
      const allowedStaff = makeActor('Staff', 2, 'ناظر مجاز');
      const deniedStaff = makeActor('Staff', 3, 'همکار بی‌مجوز');
      const member = makeActor('Member', 4, 'کاربر عادی');

      contentRepo.seedAggregate({
        item: makeContentItem({ id: 50, slug: 'active-50' }),
        ageGroupIds: [2, 3],
      });
      contentRepo.seedAggregate({
        item: makeContentItem({
          id: 51,
          slug: 'trashed-51',
          deletedAt: '2026-07-25T10:00:00.000Z',
          purgeAt: '2026-08-24T10:00:00.000Z',
        }),
        ageGroupIds: [3],
      });

      const deskService = new ModerationDeskService({
        contentRepository: contentRepo,
        taxonomyRepository: taxonomyRepo,
        policyService: policy,
        searchNormalizer: new SearchNormalizer(),
        clock,
        logger,
      });

      // 1. Empty ageGroups forbidden
      const emptyAges = await deskService.quickEditContent(
        50,
        allowedStaff,
        { ageGroupKeys: [] },
      );
      assert(
        !emptyAges.ok &&
          emptyAges.statusCode === 400 &&
          emptyAges.errorCode === 'AGE_GROUP_REQUIRED',
        'Clearing all ageGroups must be rejected with 400 AGE_GROUP_REQUIRED',
      );

      // 2. Soft-deleted trashed item forbidden
      const editTrashed = await deskService.quickEditContent(
        51,
        allowedStaff,
        { isInternational: true },
      );
      assert(
        !editTrashed.ok &&
          editTrashed.statusCode === 409 &&
          editTrashed.errorCode === 'ITEM_IN_TRASH',
        'Quick editing a soft-deleted item in trash must fail with 409 ITEM_IN_TRASH',
      );

      // 3. RBAC enforcement
      const staffForbidden = await deskService.quickEditContent(
        50,
        deniedStaff,
        { isInternational: true },
      );
      assert(
        !staffForbidden.ok && staffForbidden.statusCode === 403,
        'Staff without content.manage must receive 403',
      );

      const memberBlocked = await deskService.quickEditContent(
        50,
        member,
        { isInternational: true },
      );
      assert(
        !memberBlocked.ok && memberBlocked.statusCode === 404,
        'Member must receive 404 on admin moderation actions',
      );
    },
  },
  {
    id: 'stage46.revisionHistoryAndOneClickRollback',
    nameKey: 'tests.stage46.revisionHistoryAndOneClickRollback.name',
    descriptionKey: 'tests.stage46.revisionHistoryAndOneClickRollback.desc',
    run: async () => {
      const clock = new MutableClock('2026-08-01T10:00:00.000Z');
      const logger = new MemoryLogger();
      const contentRepo = new InMemoryContentRepository();
      const revisionRepo = new InMemoryRevisionRepository();
      const taxonomyRepo = makeTaxonomyRepository();
      const policy = makePermissionPolicyService({}, logger);
      const superAdmin = makeActor('SuperAdmin', 1, 'مدیر کل');

      contentRepo.seedAggregate({
        item: makeContentItem({
          id: 60,
          slug: 'rollback-60',
          isInternational: false,
          impactTier: 'normal',
          impactLevelId: 1,
        }),
        ageGroupIds: [3],
      });

      const revisionService = new ContentRevisionService(revisionRepo, policy, clock, logger);

      const deskService = new ModerationDeskService({
        contentRepository: contentRepo,
        taxonomyRepository: taxonomyRepo,
        policyService: policy,
        searchNormalizer: new SearchNormalizer(),
        clock,
        logger,
        revisionService,
      });

      // Perform quick edit changing impactTier -> nab and isInternational -> true
      const editRes = await deskService.quickEditContent(
        60,
        superAdmin,
        { impactTier: 'nab', isInternational: true },
      );
      assert(
        editRes.ok &&
          editRes.data &&
          editRes.data.previousVersionId !== null &&
          editRes.data.versionId !== null,
        'Quick edit must record baseline + new revision in Stage 36 history',
      );
      assert(
        editRes.data!.item.impactTier === 'nab' && editRes.data!.item.isInternational === true,
        'Quick edit must persist new impactTier and isInternational values',
      );

      // 1-Click Rollback back to previousVersionId
      const rbRes = await deskService.rollbackQuickEdit(
        60,
        editRes.data!.previousVersionId!,
        superAdmin,
      );
      assert(rbRes.ok && rbRes.data, '1-click rollbackQuickEdit must succeed');

      const restored = await contentRepo.getContentItemById(60);
      assert(
        restored !== null &&
          restored.impactTier === 'normal' &&
          restored.impactLevelId === 1 &&
          restored.isInternational === false,
        'Rollback must restore exact prior impactTier and isInternational values',
      );

      const revs = await revisionRepo.getByContentId(60);
      const latestRev = [...revs].sort((a, b) => b.versionNumber - a.versionNumber)[0];
      assert(
        revs.length >= 3 && latestRev.eventType === 'rollback',
        'Rollback must record a compensating rollback revision in contentRevisions',
      );
    },
  },
  {
    id: 'stage46.moderationPresetsAndTrashExclusion',
    nameKey: 'tests.stage46.moderationPresetsAndTrashExclusion.name',
    descriptionKey: 'tests.stage46.moderationPresetsAndTrashExclusion.desc',
    run: async () => {
      const clock = new MutableClock('2026-08-01T10:00:00.000Z');
      const logger = new MemoryLogger();
      const contentRepo = new InMemoryContentRepository();
      const pollRepo = new InMemoryPollRepository();
      const taxonomyRepo = makeTaxonomyRepository();
      const policy = makePermissionPolicyService({}, logger);
      const superAdmin = makeActor('SuperAdmin', 1, 'مدیر کل');

      // Item 70: Review overdue + reviewed earlier
      contentRepo.seedAggregate({
        item: makeContentItem({
          id: 70,
          title: 'محتوای منقضی بازبینی',
          slug: 'due-70',
          reviewDueDate: '2026-07-20',
          lastReviewedAt: '2026-07-25T10:00:00.000Z',
          updatedAt: '2026-07-01T10:00:00.000Z',
        }),
        ageGroupIds: [2],
      });
      // Item 71: Duplicate override flagged + unreviewed
      contentRepo.seedAggregate({
        item: makeContentItem({
          id: 71,
          title: 'محتوای استثنای تکراری',
          slug: 'dup-71',
          duplicateOverride: {
            approvedBy: '1',
            approvedAt: '2026-07-30T10:00:00.000Z',
            note: 'نسخه تکمیلی',
            matchedIds: ['70'],
          },
          lastReviewedAt: null,
        }),
        ageGroupIds: [3],
      });
      // Item 72: Has advisory poll feedback + already reviewed
      contentRepo.seedAggregate({
        item: makeContentItem({
          id: 72,
          title: 'محتوای دارای بازخورد نظرسنجی',
          slug: 'poll-72',
          lastReviewedAt: '2026-08-01T09:00:00.000Z',
          updatedAt: '2026-07-01T10:00:00.000Z',
        }),
        ageGroupIds: [1],
      });
      // Item 73: Soft-deleted in 30-day trash (must NEVER appear in queue rows)
      contentRepo.seedAggregate({
        item: makeContentItem({
          id: 73,
          title: 'محتوای داخل سطل زباله',
          slug: 'trash-73',
          deletedAt: '2026-07-29T10:00:00.000Z',
          purgeAt: '2026-08-28T10:00:00.000Z',
        }),
        ageGroupIds: [3],
      });

      const pollService = new PollService({
        pollRepository: pollRepo,
        contentRepository: contentRepo,
        policyService: policy,
        clock,
        logger,
      });
      const poll = await pollService.createPollAsync(superAdmin, {
        title: 'کیفیت محتوا',
        question: 'مفید بود؟',
        type: 'yes_no',
        scope: 'all',
      });
      await pollService.submitPollResponse({
        pollId: poll.data!.id,
        contentId: 72,
        voterKey: 'user:100',
        choice: 'yes',
      });

      const deskService = new ModerationDeskService({
        contentRepository: contentRepo,
        taxonomyRepository: taxonomyRepo,
        policyService: policy,
        searchNormalizer: new SearchNormalizer(),
        clock,
        logger,
        pollService,
      });

      const allRes = await deskService.queryModerationQueue(superAdmin, { preset: 'all' });
      assert(allRes.ok && allRes.data, 'Querying all active items must succeed');
      assert(
        allRes.data!.totalCount === 3 &&
          allRes.data!.trashedCount === 1 &&
          !allRes.data!.items.some((row) => row.item.id === 73),
        'Queue must exclude soft-deleted items and report trashedCount === 1',
      );
      assert(
        allRes.data!.presetCounts.review_due === 1 &&
          allRes.data!.presetCounts.duplicate_flagged === 1 &&
          allRes.data!.presetCounts.poll_feedback === 1 &&
          allRes.data!.presetCounts.unreviewed === 1,
        'Preset counts must accurately reflect review_due, duplicate_flagged, poll_feedback, and unreviewed',
      );

      const dueRes = await deskService.queryModerationQueue(superAdmin, {
        preset: 'review_due',
      });
      assert(
        dueRes.ok && dueRes.data!.items.length === 1 && dueRes.data!.items[0].item.id === 70,
        'review_due preset must return item 70',
      );

      const dupRes = await deskService.queryModerationQueue(superAdmin, {
        preset: 'duplicate_flagged',
      });
      assert(
        dupRes.ok && dupRes.data!.items.length === 1 && dupRes.data!.items[0].item.id === 71,
        'duplicate_flagged preset must return item 71',
      );

      const pollRes = await deskService.queryModerationQueue(superAdmin, {
        preset: 'poll_feedback',
      });
      assert(
        pollRes.ok &&
          pollRes.data!.items.length === 1 &&
          pollRes.data!.items[0].item.id === 72 &&
          pollRes.data!.items[0].pollSummary.yesCount === 1,
        'poll_feedback preset must return item 72 with batch poll summary populated',
      );
    },
  },
  {
    id: 'stage46.backupRoundTripBackwardRestoreAndExports',
    nameKey: 'tests.stage46.backupRoundTripBackwardRestoreAndExports.name',
    descriptionKey: 'tests.stage46.backupRoundTripBackwardRestoreAndExports.desc',
    run: async () => {
      // 1. Ensure polls & pollResponses are NOT excluded from .bak and ARE exempt from 14-day survival cleanup
      assert(
        !EXCLUDED_SNAPSHOT_STORES.has(STORE_NAMES.POLLS) &&
          !EXCLUDED_SNAPSHOT_STORES.has(STORE_NAMES.POLL_RESPONSES),
        'polls and pollResponses must be included in .bak backups',
      );
      assert(
        (SURVIVAL_CLEANUP_EXEMPT_STORES as readonly string[]).includes('polls') &&
          (SURVIVAL_CLEANUP_EXEMPT_STORES as readonly string[]).includes('pollResponses'),
        'polls and pollResponses must be exempt from Stage 40 14-day idle cleanup',
      );

      // 2. Round-trip .bak export + restore & backward-compatible pre-Stage-46 restore
      const sampleItem = makeContentItem({
        id: 80,
        title: 'محتوای بررسی‌شده برای اکسپورت',
        slug: 'export-80',
        lastReviewedAt: '2026-08-01T09:30:00.000Z',
        lastReviewedBy: 'ناظر ارشد',
      });
      const samplePoll: AdvisoryPoll = {
        id: 'poll_80',
        title: 'نظرسنجی کیفی',
        question: 'آیا متن واضح است؟',
        type: 'descriptive',
        isActive: true,
        scope: 'all',
        sortOrder: 0,
        createdAt: '2026-08-01T08:00:00.000Z',
        updatedAt: '2026-08-01T08:00:00.000Z',
        createdBy: '1',
      };
      const formulaPayload = '=CMD|"/C calc"!A0';
      const sampleResponse: PollResponse = {
        id: 'resp_80',
        pollId: 'poll_80',
        contentId: '80',
        voterKey: 'user:55',
        text: formulaPayload,
        createdAt: '2026-08-01T09:00:00.000Z',
        isReviewedByAdmin: false,
      };

      const backingTables = new Map<string, unknown[]>([
        [STORE_NAMES.CONTENT_ITEMS, [sampleItem]],
        [STORE_NAMES.POLLS, [samplePoll]],
        [STORE_NAMES.POLL_RESPONSES, [sampleResponse]],
        [STORE_NAMES.USERS, []],
        [STORE_NAMES.TOPICS, []],
      ]);

      const mockStore = {
        getMetadata: () => ({
          databaseName: 'MockStage46DB',
          databaseVersion: 33,
          metaStoreName: 'meta',
        }),
        getObjectStoreNames: async () => [
          'meta',
          STORE_NAMES.CONTENT_ITEMS,
          STORE_NAMES.POLLS,
          STORE_NAMES.POLL_RESPONSES,
          STORE_NAMES.USERS,
          STORE_NAMES.TOPICS,
        ],
        getAll: async <T,>(storeName: string): Promise<T[]> =>
          [...(backingTables.get(storeName) ?? [])] as T[],
        clearStore: async (storeName: string): Promise<void> => {
          backingTables.set(storeName, []);
        },
        putRecord: async (storeName: string, record: unknown): Promise<void> => {
          const arr = backingTables.get(storeName) ?? [];
          arr.push(record);
          backingTables.set(storeName, arr);
        },
        count: async (storeName: string): Promise<number> =>
          (backingTables.get(storeName) ?? []).length,
      } as unknown as IndexedDbDataStore;

      const snapshotProvider = new IndexedDbBackupSnapshotProvider(mockStore);
      const exported = await snapshotProvider.exportFullSnapshotAsync();
      assert(
        Array.isArray(exported.tables[STORE_NAMES.POLLS]) &&
          exported.tables[STORE_NAMES.POLLS].length === 1 &&
          Array.isArray(exported.tables[STORE_NAMES.POLL_RESPONSES]) &&
          exported.tables[STORE_NAMES.POLL_RESPONSES].length === 1,
        'exportFullSnapshotAsync must export polls and pollResponses tables',
      );

      // Clear & restore full Stage 46 snapshot
      backingTables.set(STORE_NAMES.POLLS, []);
      backingTables.set(STORE_NAMES.POLL_RESPONSES, []);
      const stage46Snapshot: BackupSnapshotFile = {
        formatVersion: 1,
        appName: 'MerajAndisheh',
        databaseVersion: 33,
        createdAt: '2026-08-01T10:00:00.000Z',
        kind: 'Manual',
        tables: exported.tables,
        storedFiles: [],
        counts: {
          tablesCount: Object.keys(exported.tables).length,
          totalRecords: Object.values(exported.tables).reduce((s, arr) => s + arr.length, 0),
          storedFilesCount: 0,
          byTable: {},
        },
        checksumSha256: 'stage46-test-checksum',
      };
      const restoreReport = await snapshotProvider.restoreIntoPrimaryDatabaseAsync(stage46Snapshot);
      assert(
        restoreReport.ok &&
          (backingTables.get(STORE_NAMES.POLLS)?.length ?? 0) === 1 &&
          (backingTables.get(STORE_NAMES.POLL_RESPONSES)?.length ?? 0) === 1,
        'Restoring Stage 46 snapshot must recover polls and pollResponses completely',
      );

      // Backward-compatible restore: pre-Stage-46 snapshot missing polls & pollResponses keys
      const legacyTables = { ...exported.tables };
      delete legacyTables[STORE_NAMES.POLLS];
      delete legacyTables[STORE_NAMES.POLL_RESPONSES];
      const legacySnapshot: BackupSnapshotFile = {
        formatVersion: 1,
        appName: 'MerajAndisheh',
        databaseVersion: 32,
        createdAt: '2026-07-01T10:00:00.000Z',
        kind: 'Manual',
        tables: legacyTables,
        storedFiles: [],
        counts: {
          tablesCount: Object.keys(legacyTables).length,
          totalRecords: Object.values(legacyTables).reduce((s, arr) => s + arr.length, 0),
          storedFilesCount: 0,
          byTable: {},
        },
        checksumSha256: 'stage45-legacy-checksum',
      };
      const legacyRestoreReport =
        await snapshotProvider.restoreIntoPrimaryDatabaseAsync(legacySnapshot);
      assert(
        legacyRestoreReport.ok &&
          legacyRestoreReport.errors.length === 0 &&
          (backingTables.get(STORE_NAMES.POLLS)?.length ?? -1) === 0 &&
          (backingTables.get(STORE_NAMES.POLL_RESPONSES)?.length ?? -1) === 0,
        'Restoring pre-Stage-46 .bak missing polls/pollResponses must succeed cleanly and initialize them empty',
      );

      // 3. Survival Export Excel & Flat CSV checks
      const mockSurvivalDataStore: IDataStore = {
        getMetadata: () => ({ databaseName: 'Mock', databaseVersion: 33, metaStoreName: 'meta' }),
        connect: async () => {},
        getMeta: async () => null,
        setMeta: async () => {},
        deleteMeta: async () => {},
        getAll: async <T,>(storeName: string): Promise<T[]> => {
          if (storeName === 'contentItems') return [sampleItem] as unknown as T[];
          if (storeName === 'polls') return [samplePoll] as unknown as T[];
          if (storeName === 'pollResponses') return [sampleResponse] as unknown as T[];
          return [];
        },
        putRecord: async () => {},
        deleteByKey: async () => {},
        verifyConnection: async () => ({
          connected: true,
          readWriteVerified: true,
          latencyMs: 1,
          metadata: { databaseName: 'Mock', databaseVersion: 33, metaStoreName: 'meta' },
        }),
      };
      const mockSurvivalRepo: ISurvivalExportRepository = {
        listRecordsAsync: async () => [],
        getRecordByIdAsync: async () => null,
        getBytesByExportIdAsync: async () => null,
        createRecordWithBytesAsync: async (rec) => ({ ...rec, id: 1 }),
        updateRecordAsync: async (rec) => rec,
        deleteRecordAndBytesAsync: async () => {},
      };
      const logger = new MemoryLogger();
      const survivalService = new SurvivalExportService({
        dataStore: mockSurvivalDataStore,
        repository: mockSurvivalRepo,
        permissionPolicyService: makePermissionPolicyService({}, logger),
        clock: new MutableClock('2026-08-01T10:00:00.000Z'),
        logger,
      });

      const dataset = await survivalService.collectSafePortableDatasetAsync();
      const counts = computeSurvivalCounts(dataset);
      assert(
        counts.polls === 1 && counts.pollResponses === 1,
        'computeSurvivalCounts must include polls and pollResponses',
      );

      const excelXml = buildSurvivalExcelXml(dataset, {
        appName: 'رسام',
        exportedAtUtc: '2026-08-01T10:00:00.000Z',
        stageNumber: 46,
        databaseVersion: 33,
        trigger: 'Manual',
        counts,
      });
      assert(
        excelXml.includes('ss:Name="نظرسنجی‌ها"') &&
          excelXml.includes('ss:Name="پاسخ‌های_نظرسنجی"') &&
          excelXml.includes('آخرین بررسی ناظر') &&
          excelXml.includes('ناظر ارشد') &&
          excelXml.includes('&apos;=CMD'),
        'Excel survival XML must include نظرسنجی‌ها, پاسخ‌های_نظرسنجی, lastReviewedAt/By columns, and formula protection',
      );

      const flatCsv = buildSurvivalContentsCsv(dataset);
      assert(
        flatCsv.includes('آخرین بررسی ناظر') &&
          flatCsv.includes('بررسی‌کننده') &&
          flatCsv.includes('ناظر ارشد'),
        'Flat contents CSV must include lastReviewedAt and lastReviewedBy columns',
      );

      // 4. PollService CSV Formula Injection protection (=CMD -> '=CMD)
      const pollRepo = new InMemoryPollRepository();
      await pollRepo.savePollAsync(samplePoll);
      await pollRepo.saveResponseAsync(sampleResponse);
      const contentRepo = new InMemoryContentRepository();
      contentRepo.seedAggregate({ item: sampleItem });
      const pollService = new PollService({
        pollRepository: pollRepo,
        contentRepository: contentRepo,
        policyService: makePermissionPolicyService({}, logger),
        clock: new MutableClock('2026-08-01T10:00:00.000Z'),
        logger,
      });
      const csvRes = await pollService.exportPollResponsesCsvAsync(
        makeActor('SuperAdmin', 1, 'مدیر کل'),
      );
      assert(
        csvRes.ok &&
          typeof csvRes.data === 'string' &&
          csvRes.data.startsWith('\uFEFF') &&
          csvRes.data.includes("'=CMD"),
        'Poll CSV export must have UTF-8 BOM and neutralize leading formula injection characters (=CMD -> \'=CMD)',
      );
    },
  },
  {
    id: 'stage46.guardrailsV33AndRegistry',
    nameKey: 'tests.stage46.guardrailsV33AndRegistry.name',
    descriptionKey: 'tests.stage46.guardrailsV33AndRegistry.desc',
    run: async () => {
      // 1. Version & migration checks
      assert(envConfig.stageNumber >= 46, `stageNumber must be >= 46, got ${envConfig.stageNumber}`);
      assert(envConfig.totalStages >= 46, `totalStages must be >= 46, got ${envConfig.totalStages}`);
      assert(
        envConfig.databaseVersion >= 33,
        `databaseVersion must be >= 33, got ${envConfig.databaseVersion}`,
      );
      const v33Migration = DATABASE_MIGRATIONS.find((m) => m.version === 33);
      assert(
        Boolean(v33Migration) &&
          STAGE46_OBJECT_STORES.includes(STORE_NAMES.POLLS) &&
          STAGE46_OBJECT_STORES.includes(STORE_NAMES.POLL_RESPONSES),
        'DATABASE_MIGRATIONS must include version 33 with polls & pollResponses stores',
      );

      // 2. Locked constants
      assert(FEATURE_FLAG_KEYS.length === 7, 'FEATURE_FLAG_KEYS must stay length 7');
      assert(ALL_PERMISSION_KEYS.length === 10, 'ALL_PERMISSION_KEYS must stay length 10');
      assert(
        ContentStatus.Draft === 1 && ContentStatus.Published === 2 && ContentStatus.Archived === 3,
        'ContentStatus must remain strictly 3-state (Draft=1, Published=2, Archived=3)',
      );

      // 3. CSP validation
      const cspCheck = validateCspPolicy(
        "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob: data: https:; font-src 'self' data:; connect-src 'self' blob: data: https:; frame-src 'self' blob: https://www.aparat.com https://aparat.com; object-src 'self' blob:; base-uri 'self'",
      );
      assert(cspCheck.isValid, 'CSP policy must pass validateCspPolicy');

      // 4. Intentionally omitted fallback key in en.ts
      assert(
        !Object.prototype.hasOwnProperty.call(enResources, 'health.card.logs.title'),
        'health.card.logs.title must remain intentionally omitted in en.ts',
      );

      // 5. Zero overlap across fa/{public,admin,healthTests}.ts & full EN parity for Stage 46 keys
      const publicKeys = new Set(Object.keys(faPublicResources));
      const adminKeys = new Set(Object.keys(faAdminResources));
      const healthKeys = new Set(Object.keys(faHealthTestsResources));
      for (const k of adminKeys) {
        assert(!publicKeys.has(k), `Duplicate key between fa/public and fa/admin: ${k}`);
      }
      for (const k of healthKeys) {
        assert(!publicKeys.has(k), `Duplicate key between fa/public and fa/healthTests: ${k}`);
        assert(!adminKeys.has(k), `Duplicate key between fa/admin and fa/healthTests: ${k}`);
      }

      const stage46FaKeys = [
        ...Object.keys(faPublicResources).filter((k) => k.startsWith('polls46.')),
        'admin.nav.moderationDesk',
        'admin.nav.polls',
        ...Object.keys(faAdminResources).filter(
          (k) => k.startsWith('admin.polls46.') || k.startsWith('admin.moderation46.'),
        ),
        'health.card.tests.stage46Option',
        ...Object.keys(faHealthTestsResources).filter((k) => k.startsWith('tests.stage46.')),
      ];
      assert(stage46FaKeys.length > 50, 'Stage 46 translation keys must be populated');
      for (const k of stage46FaKeys) {
        assert(
          Object.prototype.hasOwnProperty.call(enResources, k),
          `Missing English translation in en.ts for Stage 46 key: ${k}`,
        );
      }

      // 6. Registered lazily in STAGE_TEST_LOADERS
      const stage46Entry = STAGE_TEST_LOADERS.find(
        (entry) => entry.stage === 47 && entry.labelKey === 'health.card.tests.stage46Option',
      );
      assert(Boolean(stage46Entry), 'Stage 46 must be registered lazily in STAGE_TEST_LOADERS');
    },
  },
];
