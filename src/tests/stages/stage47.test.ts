import type { IAdminRepository } from '../../core/abstractions/adminRepository';
import type { IAuthRepository, ISessionTokenStore } from '../../core/abstractions/authRepository';
import type { IClock } from '../../core/abstractions/IClock';
import type { ContentAggregate, IContentRepository } from '../../core/abstractions/contentRepository';
import type { IContentSubtitleRepository } from '../../core/abstractions/subtitleRepository';
import type { IFileStorage } from '../../core/abstractions/fileStorage';
import type { ILogger } from '../../core/abstractions/ILogger';
import type { IPasswordHasher, PasswordHashResult } from '../../core/abstractions/passwordHasher';
import type { IPlaybackProgressRepository } from '../../core/abstractions/playbackProgressRepository';
import type { ITaxonomyRepository } from '../../core/abstractions/taxonomyRepository';
import type { AppUser, AuthToken, UserSession } from '../../core/domain/auth';
import type { OtpCode } from '../../core/domain/otp';
import type { StoredFileMetadata } from '../../core/domain/storage';
import type { BackupSnapshotFile } from '../../core/domain/backup';
import {
  ContentFileKind,
  ContentStatus,
  FileStorageType,
  type ContentFile,
  type ContentItem,
} from '../../core/domain/content';
import type { LogEntry, LogLevel } from '../../core/domain/LogEntry';
import {
  ALL_PERMISSION_KEYS,
  type PermissionKey,
  type StaffPermission,
} from '../../core/domain/permissions';
import type { PlaybackProgressRecord } from '../../core/domain/playbackProgress';
import { FEATURE_FLAG_KEYS, type SiteSetting } from '../../core/domain/settings';
import type { ContentSubtitle } from '../../core/domain/subtitles';
import type { AgeGroup, ImpactLevel, Tag } from '../../core/domain/taxonomy';
import type { IOtpChallengeStore, OtpChallengeRecord } from '../../core/ports/smsOtpAdapter';
import {
  clampSeekTargetSeconds,
  formatTimestampClock,
  parseTimestampFromUrl,
  parseTimestampValue,
  resolveEffectiveInitialSeekSeconds,
} from '../../core/services/mediaTimestampService';
import {
  OfflineBundleService,
  buildOfflineSpecCardHtml,
  encodeSrtWithUtf8Bom,
  vttToSrt,
} from '../../core/services/offlineBundleService';
import { OtpAuthService } from '../../core/services/otpAuthService';
import { PermissionPolicyService } from '../../core/services/permissionPolicyService';
import {
  isValidIranianMobile,
  maskIranianMobile,
  normalizeIranianMobile,
} from '../../core/services/phoneNormalizer';
import { PlaybackProgressService } from '../../core/services/playbackProgressService';
import { buildRedirectTargetHash } from '../../core/services/redirectService';
import { validateCspPolicy } from '../../core/services/securityAuditService';
import { envConfig } from '../../infrastructure/config/envConfig';
import {
  EXCLUDED_SNAPSHOT_STORES,
  IndexedDbBackupSnapshotProvider,
} from '../../infrastructure/data/IndexedDbBackupSnapshotProvider';
import type { IndexedDbDataStore } from '../../infrastructure/data/IndexedDbDataStore';
import {
  DATABASE_MIGRATIONS,
  STAGE47_OBJECT_STORES,
  STORE_NAMES,
} from '../../infrastructure/data/migrations';
import { MockLocalSmsOtpAdapter } from '../../infrastructure/sms/mockLocalSmsOtpAdapter';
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
      utcTimestamp: '2026-08-15T10:00:00.000Z',
      jalaliTimestamp: '1405/05/24 10:00',
      level,
      message,
      details,
    };
    this.entries.push(entry);
    return entry;
  }
  public debug(m: string, d?: Record<string, unknown>) { return this.log('DEBUG', m, d); }
  public info(m: string, d?: Record<string, unknown>) { return this.log('INFO', m, d); }
  public warn(m: string, d?: Record<string, unknown>) { return this.log('WARN', m, d); }
  public error(m: string, d?: Record<string, unknown>) { return this.log('ERROR', m, d); }
  public getLogs(): LogEntry[] { return [...this.entries]; }
  public clearLogs(): void { this.entries.length = 0; }
  public formatLogsForExport(): string { return ''; }
}

class MutableClock implements IClock {
  private currentMs: number;
  constructor(iso = '2026-08-15T10:00:00.000Z') {
    this.currentMs = Date.parse(iso);
  }
  public now(): Date { return new Date(this.currentMs); }
  public nowUtcIso(): string { return new Date(this.currentMs).toISOString(); }
  public nowJalali(): string { return '1405/05/24 10:00'; }
  public toJalali(_d: Date): string { return '1405/05/24'; }
  public advanceMs(ms: number): void { this.currentMs += ms; }
}

class InMemoryPlaybackProgressRepository implements IPlaybackProgressRepository {
  private readonly records = new Map<string, PlaybackProgressRecord>();
  public async getByIdAsync(id: string): Promise<PlaybackProgressRecord | null> {
    const rec = this.records.get(id);
    return rec ? { ...rec } : null;
  }
  public async getByViewerScopeAsync(viewerScope: string): Promise<PlaybackProgressRecord[]> {
    return Array.from(this.records.values())
      .filter((r) => r.viewerScope === viewerScope)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((r) => ({ ...r }));
  }
  public async getAllAsync(): Promise<PlaybackProgressRecord[]> {
    return Array.from(this.records.values()).map((r) => ({ ...r }));
  }
  public async saveAsync(record: PlaybackProgressRecord): Promise<PlaybackProgressRecord> {
    const copy = { ...record };
    this.records.set(record.id, copy);
    return copy;
  }
  public async deleteByIdAsync(id: string): Promise<void> {
    this.records.delete(id);
  }
  public async deleteByIdsAsync(ids: readonly string[]): Promise<void> {
    for (const id of ids) {
      this.records.delete(id);
    }
  }
}

class InMemoryOtpChallengeStore implements IOtpChallengeStore {
  public readonly store = new Map<string, OtpChallengeRecord>();
  public async getAsync(phoneNormalized: string): Promise<OtpChallengeRecord | null> {
    const rec = this.store.get(phoneNormalized);
    return rec ? { ...rec, requestTimestamps: [...rec.requestTimestamps] } : null;
  }
  public async saveAsync(record: OtpChallengeRecord): Promise<void> {
    this.store.set(record.phoneNormalized, {
      ...record,
      requestTimestamps: [...record.requestTimestamps],
    });
  }
  public async deleteAsync(phoneNormalized: string): Promise<void> {
    this.store.delete(phoneNormalized);
  }
}

class InMemoryAuthRepository implements IAuthRepository {
  public users: AppUser[] = [];
  public sessions: UserSession[] = [];
  private nextUserId = 100;
  private nextSessionId = 1;

  public async getAllUsers(): Promise<AppUser[]> { return [...this.users]; }
  public async countUsers(): Promise<number> { return this.users.length; }
  public async getUserById(id: number): Promise<AppUser | null> {
    return this.users.find((u) => u.id === id) ?? null;
  }
  public async getUserByNormalizedEmail(normalizedEmail: string): Promise<AppUser | null> {
    return this.users.find((u) => u.normalizedEmail === normalizedEmail) ?? null;
  }
  public async getUserByNormalizedPhoneNumber(normalizedPhoneNumber: string): Promise<AppUser | null> {
    return this.users.find((u) => u.normalizedPhoneNumber === normalizedPhoneNumber) ?? null;
  }
  public async hasAnySuperAdmin(): Promise<boolean> {
    return this.users.some((u) => u.role === 'SuperAdmin');
  }
  public async createUser(user: Omit<AppUser, 'id'>): Promise<AppUser> {
    const created: AppUser = { ...user, id: this.nextUserId++ };
    this.users.push(created);
    return created;
  }
  public async updateUser(user: AppUser): Promise<void> {
    const idx = this.users.findIndex((u) => u.id === user.id);
    if (idx >= 0) this.users[idx] = { ...user };
  }
  public async createOtpCode(otp: Omit<OtpCode, 'id'>): Promise<OtpCode> {
    return { ...otp, id: 1 };
  }
  public async getOtpCodesByPhoneNumber(): Promise<OtpCode[]> { return []; }
  public async updateOtpCode(): Promise<void> {}
  public async createAuthToken(token: Omit<AuthToken, 'id'>): Promise<AuthToken> {
    return { ...token, id: 1 };
  }
  public async getAuthTokenByHash(): Promise<AuthToken | null> { return null; }
  public async updateAuthToken(): Promise<void> {}
  public async createSession(session: Omit<UserSession, 'id'>): Promise<UserSession> {
    const created: UserSession = { ...session, id: this.nextSessionId++ };
    this.sessions.push(created);
    return created;
  }
  public async getSessionByTokenHash(tokenHash: string): Promise<UserSession | null> {
    return this.sessions.find((s) => s.tokenHash === tokenHash) ?? null;
  }
  public async deleteSessionByTokenHash(tokenHash: string): Promise<void> {
    this.sessions = this.sessions.filter((s) => s.tokenHash !== tokenHash);
  }
  public async getActiveAgeGroups(): Promise<AgeGroup[]> {
    return [
      { id: 1, key: 'child', name: 'کودک', minAge: 4, maxAge: 9, themeKey: 'playful', sortOrder: 1, isActive: true },
      { id: 2, key: 'teen', name: 'نوجوان', minAge: 10, maxAge: 15, themeKey: 'modern', sortOrder: 2, isActive: true },
      { id: 3, key: 'youth', name: 'جوان', minAge: 16, maxAge: null, themeKey: 'editorial', sortOrder: 3, isActive: true },
    ];
  }
  public async ageGroupExists(ageGroupId: number): Promise<boolean> {
    return (await this.getActiveAgeGroups()).some((a) => a.id === ageGroupId);
  }
  public async userExists(userId: number): Promise<boolean> {
    return this.users.some((u) => u.id === userId);
  }
  public async createContentItem(item: Omit<ContentItem, 'id'>): Promise<ContentItem> {
    return { ...item, id: 999 };
  }
}

function makeFakePasswordHasher(): IPasswordHasher {
  return {
    hashPassword: async (plain: string): Promise<PasswordHashResult> => ({
      hash: `hash:${plain}`,
      salt: 'test-salt',
    }),
    verifyPassword: async (plain: string, hashed: string, _salt: string) =>
      hashed === `hash:${plain}`,
    hashToken: async (token: string) => `thash:${token}`,
    generateSecureRandomToken: (_length?: number) =>
      'tok_' + Math.random().toString(36).slice(2, 14),
  };
}

function makeFakeAdminRepository(
  permissionsByUser: Record<number, PermissionKey[]> = {},
): {
  repo: IAdminRepository;
  settings: Map<string, SiteSetting>;
} {
  const settings = new Map<string, SiteSetting>();
  const repo = {
    getPermissionsForUser: async (userId: number): Promise<StaffPermission[]> =>
      (permissionsByUser[userId] ?? []).map((p) => ({
        userId,
        permissionKey: p,
        grantedById: 1,
        grantedAt: '2026-08-15T10:00:00.000Z',
      })),
    getAllSiteSettings: async (): Promise<SiteSetting[]> => Array.from(settings.values()),
    upsertSiteSettings: async (items: SiteSetting[]): Promise<void> => {
      for (const item of items) {
        settings.set(item.key, { ...item });
      }
    },
  } as unknown as IAdminRepository;
  return { repo, settings };
}

function makeContentItem(overrides: Partial<ContentItem> = {}): ContentItem {
  return {
    id: 101,
    title: 'کلیپ آموزشی سواد رسانه‌ای',
    slug: 'media-literacy-101',
    summary: 'خلاصه آموزشی مناسب مربیان',
    body: '<p>متن آموزشی</p>',
    format: 'Video',
    status: ContentStatus.Published,
    languageCode: 'fa',
    impactLevelId: 3,
    impactTier: 'nab',
    targetGender: 'all',
    audienceLevel: 'public',
    isInternational: false,
    isFeatured: false,
    viewCount: 10,
    downloadCount: 2,
    likeCount: 3,
    readWatchMinutes: 12,
    durationSeconds: 720,
    thumbnailKey: null,
    createdById: 1,
    publishedAt: '2026-08-01T10:00:00.000Z',
    createdAt: '2026-08-01T10:00:00.000Z',
    updatedAt: '2026-08-01T10:00:00.000Z',
    searchText: 'کلیپ آموزشی سواد رسانه‌ای',
    ...overrides,
  };
}

function makeMockContentRepo(aggregates: Map<number, ContentAggregate>): IContentRepository {
  return {
    getContentItemById: async (id: number) => aggregates.get(id)?.item ?? null,
    getFilesByContentId: async (id: number) => aggregates.get(id)?.files ?? [],
    getSourcesByContentId: async (id: number) => aggregates.get(id)?.sources ?? [],
    getAgeGroupIdsByContentId: async (id: number) => aggregates.get(id)?.ageGroupIds ?? [2, 3],
    getTagIdsByContentId: async (id: number) => aggregates.get(id)?.tagIds ?? [10],
    getAllContentItems: async () => Array.from(aggregates.values()).map((a) => a.item),
  } as unknown as IContentRepository;
}

function makeMockTaxonomyRepo(): ITaxonomyRepository {
  const ageGroups: AgeGroup[] = [
    { id: 1, key: 'child', name: 'کودک', minAge: 4, maxAge: 9, themeKey: 'playful', sortOrder: 1, isActive: true },
    { id: 2, key: 'teen', name: 'نوجوان', minAge: 10, maxAge: 15, themeKey: 'modern', sortOrder: 2, isActive: true },
    { id: 3, key: 'youth', name: 'جوان', minAge: 16, maxAge: null, themeKey: 'editorial', sortOrder: 3, isActive: true },
  ];
  const tags: Tag[] = [{ id: 10, name: 'سواد رسانه‌ای', slug: 'media-literacy' }];
  const impacts: ImpactLevel[] = [
    { id: 1, name: 'معمولی', sortOrder: 1 },
    { id: 3, name: 'ناب', sortOrder: 2 },
  ];
  return {
    getAllAgeGroups: async () => ageGroups,
    getAllTags: async () => tags,
    getAllImpactLevels: async () => impacts,
  } as unknown as ITaxonomyRepository;
}

function makeMockSubtitleRepo(subtitlesByContent: Map<number, ContentSubtitle[]>): IContentSubtitleRepository {
  return {
    getSubtitlesByContentIdAsync: async (contentId: number) => subtitlesByContent.get(contentId) ?? [],
  } as unknown as IContentSubtitleRepository;
}

function makeMockFileStorage(files: Map<string, { meta: StoredFileMetadata; bytes: Uint8Array }>): IFileStorage {
  return {
    getMetadataAsync: async (key: string) => files.get(key)?.meta ?? null,
    openReadAsync: async (key: string) => {
      const found = files.get(key);
      return found ? { metadata: found.meta, bytes: found.bytes } : null;
    },
  } as unknown as IFileStorage;
}

function extractZipFileNames(zipBytes: Uint8Array): string[] {
  const names: string[] = [];
  const decoder = new TextDecoder('utf-8');
  let offset = 0;
  while (offset + 30 <= zipBytes.length) {
    // Local file header signature 0x04034b50
    if (
      zipBytes[offset] === 0x50 &&
      zipBytes[offset + 1] === 0x4b &&
      zipBytes[offset + 2] === 0x03 &&
      zipBytes[offset + 3] === 0x04
    ) {
      const view = new DataView(zipBytes.buffer, zipBytes.byteOffset + offset, 30);
      const compSize = view.getUint32(18, true);
      const nameLen = view.getUint16(26, true);
      const extraLen = view.getUint16(28, true);
      const nameStart = offset + 30;
      names.push(decoder.decode(zipBytes.subarray(nameStart, nameStart + nameLen)));
      offset = nameStart + nameLen + extraLen + compSize;
    } else {
      break;
    }
  }
  return names;
}

function readZipEntryUtf8(zipBytes: Uint8Array, targetName: string): Uint8Array | null {
  const decoder = new TextDecoder('utf-8');
  let offset = 0;
  while (offset + 30 <= zipBytes.length) {
    if (
      zipBytes[offset] === 0x50 &&
      zipBytes[offset + 1] === 0x4b &&
      zipBytes[offset + 2] === 0x03 &&
      zipBytes[offset + 3] === 0x04
    ) {
      const view = new DataView(zipBytes.buffer, zipBytes.byteOffset + offset, 30);
      const compSize = view.getUint32(18, true);
      const nameLen = view.getUint16(26, true);
      const extraLen = view.getUint16(28, true);
      const nameStart = offset + 30;
      const name = decoder.decode(zipBytes.subarray(nameStart, nameStart + nameLen));
      const dataStart = nameStart + nameLen + extraLen;
      if (name === targetName) {
        return zipBytes.subarray(dataStart, dataStart + compSize);
      }
      offset = dataStart + compSize;
    } else {
      break;
    }
  }
  return null;
}

export const stage47Tests: readonly UnitTestCase[] = [
  {
    id: 'stage47.timestampDeepLinkAndRedirect',
    nameKey: 'tests.stage47.timestampDeepLinkAndRedirect.name',
    descriptionKey: 'tests.stage47.timestampDeepLinkAndRedirect.desc',
    run: async () => {
      // 1. Parse raw formats: integer seconds, Persian digits, 2m5s, 1h2m5s, HH:MM:SS
      assert(parseTimestampValue('125') === 125, '125 must parse to 125s');
      assert(parseTimestampValue('۱۲۵') === 125, 'Persian ۱۲۵ must parse to 125s');
      assert(parseTimestampValue('2m5s') === 125, '2m5s must parse to 125s');
      assert(parseTimestampValue('1h2m5s') === 3725, '1h2m5s must parse to 3725s');
      assert(parseTimestampValue('01:02:05') === 3725, '01:02:05 must parse to 3725s');
      assert(parseTimestampValue('02:05') === 125, '02:05 must parse to 125s');

      // 2. Reject invalid inputs safely
      assert(parseTimestampValue('-5') === null, '-5 must be rejected');
      assert(parseTimestampValue('abc') === null, 'abc must be rejected');
      assert(parseTimestampValue('NaN') === null, 'NaN must be rejected');
      assert(parseTimestampValue('') === null, 'empty string must be rejected');

      // 3. Parse from hash route AND window.location.search fallback
      assert(
        parseTimestampFromUrl('/content/sample-slug?t=2m5s', '') === 125,
        'Hash ?t=2m5s must parse to 125s',
      );
      assert(
        parseTimestampFromUrl('/content/sample-slug', '?t=01:02:05') === 3725,
        'Window query ?t=01:02:05 must parse to 3725s',
      );
      assert(
        parseTimestampFromUrl('/content/sample-slug?t=90', '?t=300') === 90,
        'Hash ?t= must take precedence over outer query ?t=',
      );

      // 4. Clamping & formatting
      assert(clampSeekTargetSeconds(500, 120) === 118, 'Clamp must guard past-duration targets');
      assert(formatTimestampClock(125) === '02:05', '125s must format as 02:05');
      assert(formatTimestampClock(3725) === '01:02:05', '3725s must format as 01:02:05');

      // 5. Stage 45 redirect query preservation (?t= from hash or windowSearch)
      const targetItem = makeContentItem({ slug: 'new-slug', format: 'Video' });
      const hashFromHashQuery = buildRedirectTargetHash(
        targetItem,
        '/content/old-slug?t=2m5s',
        undefined,
        '',
      );
      assert(
        hashFromHashQuery.includes('t=2m5s') && hashFromHashQuery.includes('redirected=1'),
        `Redirect target must preserve hash ?t=2m5s; got ${hashFromHashQuery}`,
      );

      const hashFromWindowSearch = buildRedirectTargetHash(
        targetItem,
        '/content/old-slug',
        undefined,
        '?t=125',
      );
      assert(
        hashFromWindowSearch.includes('t=125') && hashFromWindowSearch.includes('redirected=1'),
        `Redirect target must preserve window.location.search ?t=125; got ${hashFromWindowSearch}`,
      );
    },
  },
  {
    id: 'stage47.resumePlaybackLifecycle',
    nameKey: 'tests.stage47.resumePlaybackLifecycle.name',
    descriptionKey: 'tests.stage47.resumePlaybackLifecycle.desc',
    run: async () => {
      const clock = new MutableClock('2026-08-15T10:00:00.000Z');
      const logger = new MemoryLogger();
      const repo = new InMemoryPlaybackProgressRepository();
      const published = makeContentItem({ id: 101, slug: 'vid-101', status: ContentStatus.Published });
      const trashed = makeContentItem({
        id: 102,
        slug: 'vid-102',
        status: ContentStatus.Published,
        deletedAt: '2026-08-10T10:00:00.000Z',
        purgeAt: '2026-09-09T10:00:00.000Z',
      });
      const aggs = new Map<number, ContentAggregate>([
        [101, { item: published, files: [], sources: [], topicIds: [], tagIds: [], personIds: [], ageGroupIds: [2] }],
        [102, { item: trashed, files: [], sources: [], topicIds: [], tagIds: [], personIds: [], ageGroupIds: [2] }],
      ]);
      const service = new PlaybackProgressService({
        repository: repo,
        contentRepository: makeMockContentRepo(aggs),
        clock,
        logger,
      });

      const scope = 'user:42';

      // 1. <5s ignored
      const rShort = await service.saveProgressAsync({
        viewerScope: scope,
        contentId: 101,
        positionSeconds: 3,
        durationSeconds: 300,
      });
      assert(!rShort.saved && rShort.reason === 'below_min_threshold', '<5s must not persist');

      // 2. Mid-position saves & appears in Continue Watching
      const rMid = await service.saveProgressAsync({
        viewerScope: scope,
        contentId: 101,
        positionSeconds: 120,
        durationSeconds: 300,
      });
      assert(rMid.saved && rMid.record?.positionSeconds === 120, 'Mid-position must persist');

      // Also save on trashed item -> must be excluded from Continue Watching
      await service.saveProgressAsync({
        viewerScope: scope,
        contentId: 102,
        positionSeconds: 60,
        durationSeconds: 300,
      });

      const list = await service.getContinueWatchingList(scope, 10);
      assert(
        list.length === 1 && list[0].item.id === 101 && list[0].progress.positionSeconds === 120,
        'Continue Watching must return active published item and filter out soft-deleted trash item',
      );

      // 3. Priority rule: ?t= always overrides resume position
      const seekWithUrl = resolveEffectiveInitialSeekSeconds(45, 120);
      assert(
        seekWithUrl.source === 'url' && seekWithUrl.seconds === 45,
        '?t= must strictly take precedence over saved resume position',
      );
      const seekWithoutUrl = resolveEffectiveInitialSeekSeconds(null, 120);
      assert(
        seekWithoutUrl.source === 'resume' && seekWithoutUrl.seconds === 120,
        'Saved resume position must apply when ?t= is absent',
      );

      // 4. >=95% marks completed & removes from Continue Watching
      const rDone = await service.saveProgressAsync({
        viewerScope: scope,
        contentId: 101,
        positionSeconds: 290,
        durationSeconds: 300,
        forceFlush: true,
      });
      assert(
        rDone.saved && rDone.reason === 'completed' && rDone.record?.completed === true && rDone.record?.positionSeconds === 0,
        '>=95% playback must mark completed=true and reset position to 0',
      );
      const listAfterDone = await service.getContinueWatchingList(scope, 10);
      assert(listAfterDone.length === 0, 'Completed items must disappear from Continue Watching');
    },
  },
  {
    id: 'stage47.offlineEducatorBundleZip',
    nameKey: 'tests.stage47.offlineEducatorBundleZip.name',
    descriptionKey: 'tests.stage47.offlineEducatorBundleZip.desc',
    run: async () => {
      const clock = new MutableClock('2026-08-15T10:00:00.000Z');
      const logger = new MemoryLogger();

      const xssItem = makeContentItem({
        id: 201,
        title: 'کلیپ <script>alert(1)</script> مربی',
        slug: 'educator-clip-201',
        summary: 'چکیده <img src=x onerror=alert(2)> امن',
        format: 'Video',
        status: ContentStatus.Published,
      });
      const localVideoFile: ContentFile = {
        id: 1,
        contentId: 201,
        kind: ContentFileKind.Main,
        storageType: FileStorageType.Local,
        storageKey: 'videos/clip-201.mp4',
        externalUrl: null,
        originalFileName: 'clip-201.mp4',
        mimeType: 'video/mp4',
        sizeBytes: 16,
        isDownloadable: true,
        sortOrder: 0,
      };
      const externalItem = makeContentItem({
        id: 202,
        title: 'فیلم استریم آنلاین',
        slug: 'stream-clip-202',
        format: 'Video',
        status: ContentStatus.Published,
      });
      const externalFile: ContentFile = {
        id: 2,
        contentId: 202,
        kind: ContentFileKind.StreamManifest,
        storageType: FileStorageType.External,
        storageKey: null,
        externalUrl: 'https://cdn.example.ir/stream/master.m3u8',
        originalFileName: 'master.m3u8',
        mimeType: 'application/vnd.apple.mpegurl',
        sizeBytes: 0,
        isDownloadable: false,
        sortOrder: 0,
      };
      const draftItem = makeContentItem({ id: 203, slug: 'draft-203', status: ContentStatus.Draft });
      const trashedItem = makeContentItem({
        id: 204,
        slug: 'trash-204',
        status: ContentStatus.Published,
        deletedAt: '2026-08-10T00:00:00.000Z',
        purgeAt: '2026-09-09T00:00:00.000Z',
      });

      const aggs = new Map<number, ContentAggregate>([
        [201, { item: xssItem, files: [localVideoFile], sources: [], topicIds: [], tagIds: [10], personIds: [], ageGroupIds: [2] }],
        [202, { item: externalItem, files: [externalFile], sources: [], topicIds: [], tagIds: [10], personIds: [], ageGroupIds: [3] }],
        [203, { item: draftItem, files: [], sources: [], topicIds: [], tagIds: [], personIds: [], ageGroupIds: [2] }],
        [204, { item: trashedItem, files: [], sources: [], topicIds: [], tagIds: [], personIds: [], ageGroupIds: [2] }],
      ]);

      const subtitles = new Map<number, ContentSubtitle[]>([
        [
          201,
          [
            {
              id: 1,
              contentId: 201,
              languageCode: 'fa',
              label: 'فارسی',
              direction: 'rtl',
              isDefault: true,
              vttContent: 'WEBVTT\n\n00:00:01.000 --> 00:00:03.500\nسلام مربی عزیز\n',
              cueCount: 1,
              originalFormat: 'vtt',
              updatedAt: '2026-08-10T10:00:00.000Z',
            },
          ],
        ],
      ]);

      const storedFiles = new Map<string, { meta: StoredFileMetadata; bytes: Uint8Array }>([
        [
          'videos/clip-201.mp4',
          {
            meta: {
              storageKey: 'videos/clip-201.mp4',
              originalFileName: 'clip-201.mp4',
              extension: 'mp4',
              mimeType: 'video/mp4',
              sizeBytes: 16,
              visibility: 'public',
              category: 'video',
              uploadedById: 1,
              createdAt: '2026-08-01T10:00:00.000Z',
            },
            bytes: new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112, 109, 112, 52, 50, 0, 0, 0, 0]),
          },
        ],
      ]);

      const bundleService = new OfflineBundleService({
        contentRepository: makeMockContentRepo(aggs),
        taxonomyRepository: makeMockTaxonomyRepo(),
        subtitleRepository: makeMockSubtitleRepo(subtitles),
        fileStorage: makeMockFileStorage(storedFiles),
        clock,
        logger,
      });

      // 1. VTT -> SRT UTF-8 BOM conversion
      const srtBytes = encodeSrtWithUtf8Bom(
        vttToSrt('WEBVTT\n\n00:00:01.250 --> 00:00:04.500\nخط فارسی\n'),
      );
      assert(
        srtBytes[0] === 0xef && srtBytes[1] === 0xbb && srtBytes[2] === 0xbf,
        'SRT output must begin with UTF-8 BOM (EF BB BF)',
      );
      const srtText = new TextDecoder('utf-8').decode(srtBytes.subarray(3));
      assert(srtText.includes('00:00:01,250 --> 00:00:04,500'), 'SRT timestamps must use commas');

      // 2. Full local media bundle build
      const built = await bundleService.buildOfflineBundleAsync(201);
      assert(built.ok && built.zipBytes && built.zipFileName, 'Local bundle build must succeed');
      assert(
        built.zipBytes![0] === 0x50 &&
          built.zipBytes![1] === 0x4b &&
          built.zipBytes![2] === 0x03 &&
          built.zipBytes![3] === 0x04,
        'ZIP bytes must start with PK\\x03\\x04 header',
      );
      const entryNames = extractZipFileNames(built.zipBytes!);
      assert(
        entryNames.includes('media.mp4') &&
          entryNames.includes('media.fa.vtt') &&
          entryNames.includes('media.fa.srt') &&
          entryNames.includes('spec-card.html') &&
          entryNames.includes('metadata.json'),
        `ZIP must include matching media, .vtt, .srt, spec-card.html, metadata.json; got: ${entryNames.join(', ')}`,
      );

      // 3. XSS safety & zero <script> in spec-card.html
      const specRaw = readZipEntryUtf8(built.zipBytes!, 'spec-card.html');
      assert(specRaw !== null, 'spec-card.html must exist in ZIP');
      const specHtml = new TextDecoder('utf-8').decode(specRaw!);
      assert(
        !specHtml.includes('<script') &&
          !specHtml.includes('<img') &&
          specHtml.includes('&lt;script&gt;') &&
          specHtml.includes('&lt;img'),
        'spec-card.html must escape HTML/XSS payloads and contain zero <script> tags',
      );
      const standaloneSpec = buildOfflineSpecCardHtml({
        item: xssItem,
        ageGroupNames: ['نوجوان'],
        tagNames: ['سواد رسانه‌ای'],
        impactLabelFa: 'ناب',
        sources: [],
        subtitleFileNames: ['media.fa.vtt', 'media.fa.srt'],
        mediaFileName: 'media.mp4',
        externalPlayUrl: null,
        generatedAtIso: clock.nowUtcIso(),
      });
      assert(!standaloneSpec.includes('<script'), 'Standalone spec-card HTML must have no scripts');

      // 4. External/stream graceful fallback (no crash, mediaIncluded=false, still has spec-card + metadata)
      const extBuilt = await bundleService.buildOfflineBundleAsync(202);
      assert(
        extBuilt.ok && extBuilt.mediaIncluded === false && extBuilt.zipBytes,
        'External/stream bundle must succeed with graceful fallback',
      );
      const extNames = extractZipFileNames(extBuilt.zipBytes!);
      assert(
        extNames.includes('spec-card.html') && extNames.includes('metadata.json'),
        'External fallback ZIP must still contain spec-card.html and metadata.json',
      );

      // 5. Draft & Trashed blocked with 403 BUNDLE_NOT_ALLOWED
      const draftRes = await bundleService.buildOfflineBundleAsync(203);
      const trashRes = await bundleService.buildOfflineBundleAsync(204);
      assert(!draftRes.ok && draftRes.statusCode === 403, 'Draft content must be blocked from offline bundle');
      assert(!trashRes.ok && trashRes.statusCode === 403, 'Trashed content must be blocked from offline bundle');
    },
  },
  {
    id: 'stage47.iranianMobileNormalizer',
    nameKey: 'tests.stage47.iranianMobileNormalizer.name',
    descriptionKey: 'tests.stage47.iranianMobileNormalizer.desc',
    run: async () => {
      assert(normalizeIranianMobile('۰۹۱۲۳۴۵۶۷۸۹') === '09123456789', 'Persian digits must normalize');
      assert(normalizeIranianMobile('+989123456789') === '09123456789', '+98 prefix must normalize');
      assert(normalizeIranianMobile('00989123456789') === '09123456789', '0098 prefix must normalize');
      assert(normalizeIranianMobile('989123456789') === '09123456789', '98 prefix must normalize');
      assert(normalizeIranianMobile('9123456789') === '09123456789', '10-digit 9xx must normalize');
      assert(normalizeIranianMobile('0912-345 6789') === '09123456789', 'Separators must be stripped');
      assert(isValidIranianMobile('+98 935 111 2233') === true, 'Valid formatted mobile must return true');
      assert(normalizeIranianMobile('08123456789') === null, 'Landline/non-09 must be rejected');
      assert(normalizeIranianMobile('0912345') === null, 'Short number must be rejected');
      assert(normalizeIranianMobile('abc') === null, 'Non-numeric input must be rejected');
      assert(maskIranianMobile('09123456789') === '0912***6789', 'Masking must protect middle digits');
    },
  },
  {
    id: 'stage47.mockSmsAdapterSecurityAndAntiBombing',
    nameKey: 'tests.stage47.mockSmsAdapterSecurityAndAntiBombing.name',
    descriptionKey: 'tests.stage47.mockSmsAdapterSecurityAndAntiBombing.desc',
    run: async () => {
      const clock = new MutableClock('2026-08-15T10:00:00.000Z');
      const logger = new MemoryLogger();
      const challengeStore = new InMemoryOtpChallengeStore();
      const adapter = new MockLocalSmsOtpAdapter({
        challengeStore,
        clock,
        logger,
      });

      const phone = '09123456789';

      // 1. Request OTP -> devPreviewCode returned, plain text NEVER persisted in otpChallenges
      const req1 = await adapter.requestOtp({ phone, locale: 'fa', purpose: 'login' });
      assert(req1.ok && typeof req1.devPreviewCode === 'string' && /^\d{6}$/.test(req1.devPreviewCode), 'Mock adapter must issue a 6-digit devPreviewCode');
      const storedRec = await challengeStore.getAsync(phone);
      assert(storedRec !== null, 'Challenge record must exist');
      assert(
        storedRec!.codeHash !== req1.devPreviewCode &&
          !JSON.stringify(storedRec).includes(req1.devPreviewCode!),
        'Plain-text OTP code must NEVER appear anywhere in stored challenge record',
      );

      // 2. Cooldown blocks immediate re-request
      const reqCooldown = await adapter.requestOtp({ phone, locale: 'fa', purpose: 'login' });
      assert(!reqCooldown.ok && reqCooldown.errorCode === 'COOLDOWN_ACTIVE', 'Immediate resend must fail with COOLDOWN_ACTIVE');

      // 3. 5 wrong attempts trigger MAX_ATTEMPTS_EXCEEDED lockout
      const wrongCode = req1.devPreviewCode === '000000' ? '111111' : '000000';
      for (let i = 1; i <= 4; i += 1) {
        const bad = await adapter.verifyOtp({ phone, code: wrongCode });
        assert(!bad.ok && bad.errorCode === 'INVALID_CODE', `Wrong attempt #${i} must return INVALID_CODE`);
      }
      const fifth = await adapter.verifyOtp({ phone, code: wrongCode });
      assert(!fifth.ok && fifth.errorCode === 'MAX_ATTEMPTS_EXCEEDED', '5th failed attempt must lock out');

      // Even correct code must fail while locked out
      const duringLock = await adapter.verifyOtp({ phone, code: req1.devPreviewCode! });
      assert(!duringLock.ok && duringLock.errorCode === 'MAX_ATTEMPTS_EXCEEDED', 'Locked phone must reject valid code');

      // 4. Rolling 15-minute rate limit (max 3 requests per 15m) on a fresh phone
      const phone2 = '09351112233';
      const rA = await adapter.requestOtp({ phone: phone2, locale: 'fa', purpose: 'login' });
      assert(rA.ok, 'Request #1 must succeed');
      clock.advanceMs(65_000);
      const rB = await adapter.requestOtp({ phone: phone2, locale: 'fa', purpose: 'login' });
      assert(rB.ok, 'Request #2 after cooldown must succeed');
      clock.advanceMs(65_000);
      const rC = await adapter.requestOtp({ phone: phone2, locale: 'fa', purpose: 'login' });
      assert(rC.ok && rC.devPreviewCode, 'Request #3 after cooldown must succeed');
      clock.advanceMs(65_000);
      const rD = await adapter.requestOtp({ phone: phone2, locale: 'fa', purpose: 'login' });
      assert(!rD.ok && rD.errorCode === 'RATE_LIMITED', '4th request within 15 minutes must return RATE_LIMITED');

      // 5. Single-use verification (replay rejected)
      const okVerify = await adapter.verifyOtp({ phone: phone2, code: rC.devPreviewCode! });
      assert(okVerify.ok, 'Valid unexpired OTP must verify');
      const replay = await adapter.verifyOtp({ phone: phone2, code: rC.devPreviewCode! });
      assert(!replay.ok, 'Consumed OTP must never be reusable (single-use)');
    },
  },
  {
    id: 'stage47.otpAuthFlowAndLeastPrivilege',
    nameKey: 'tests.stage47.otpAuthFlowAndLeastPrivilege.name',
    descriptionKey: 'tests.stage47.otpAuthFlowAndLeastPrivilege.desc',
    run: async () => {
      const clock = new MutableClock('2026-08-15T10:00:00.000Z');
      const logger = new MemoryLogger();
      const authRepo = new InMemoryAuthRepository();
      const { repo: adminRepo } = makeFakeAdminRepository();
      const challengeStore = new InMemoryOtpChallengeStore();
      let storedToken: string | null = null;
      const sessionTokenStore: ISessionTokenStore = {
        getRawToken: () => storedToken,
        setRawToken: (tok: string) => { storedToken = tok; },
        clearRawToken: () => { storedToken = null; },
      };
      const policy = new PermissionPolicyService(adminRepo, logger);

      const otpAuth = new OtpAuthService({
        authRepository: authRepo,
        adminRepository: adminRepo,
        challengeStore,
        passwordHasher: makeFakePasswordHasher(),
        sessionTokenStore,
        policyService: policy,
        clock,
        logger,
      });

      // 1. New mobile number -> auto-creates strictly Member (Least Privilege)
      const newPhone = '۰۹۱۲۹۹۹۸۸۷۷';
      const reqNew = await otpAuth.requestLoginOtpAsync(newPhone);
      assert(reqNew.ok && reqNew.devPreviewCode, 'Request OTP for new phone must succeed');

      const loginNew = await otpAuth.verifyAndLoginWithOtpAsync(newPhone, reqNew.devPreviewCode!);
      assert(
        loginNew.ok &&
          loginNew.isNewUser === true &&
          loginNew.user?.role === 'Member' &&
          loginNew.user?.phoneNumber === '09129998877' &&
          Boolean(storedToken),
        'Auto-registered OTP user must strictly receive role=Member and a valid session token',
      );

      // 2. Existing user with matching mobile -> logs into existing account without duplicating
      const existingCountBefore = authRepo.users.length;
      clock.advanceMs(65_000);
      const reqExisting = await otpAuth.requestLoginOtpAsync('09129998877');
      assert(reqExisting.ok && reqExisting.devPreviewCode, 'Request OTP for existing phone must succeed');
      const loginExisting = await otpAuth.verifyAndLoginWithOtpAsync(
        '09129998877',
        reqExisting.devPreviewCode!,
      );
      assert(
        loginExisting.ok &&
          loginExisting.isNewUser === false &&
          loginExisting.user?.id === loginNew.user?.id &&
          authRepo.users.length === existingCountBefore,
        'Existing mobile user must log into their existing account without creating duplicate user rows',
      );
    },
  },
  {
    id: 'stage47.backupIsolationAndBackwardRestore',
    nameKey: 'tests.stage47.backupIsolationAndBackwardRestore.name',
    descriptionKey: 'tests.stage47.backupIsolationAndBackwardRestore.desc',
    run: async () => {
      // 1. Static policy check: playbackProgress INCLUDED, otpChallenges EXCLUDED
      assert(
        !EXCLUDED_SNAPSHOT_STORES.has(STORE_NAMES.PLAYBACK_PROGRESS),
        'playbackProgress must be included in .bak backups',
      );
      assert(
        EXCLUDED_SNAPSHOT_STORES.has(STORE_NAMES.OTP_CHALLENGES),
        'otpChallenges must be STRICTLY excluded from .bak backups',
      );

      const sampleProgress: PlaybackProgressRecord = {
        id: 'user:42:101',
        viewerScope: 'user:42',
        contentId: '101',
        positionSeconds: 185,
        durationSeconds: 600,
        completed: false,
        updatedAt: '2026-08-15T10:00:00.000Z',
      };
      const ephemeralOtp: OtpChallengeRecord = {
        phoneNormalized: '09123456789',
        codeHash: 'deadbeef',
        salt: 'salt123',
        expiresAt: Date.now() + 120_000,
        resendAvailableAt: Date.now() + 60_000,
        attempts: 0,
        maxAttempts: 5,
        requestTimestamps: [Date.now()],
      };

      const backingTables = new Map<string, unknown[]>([
        [STORE_NAMES.PLAYBACK_PROGRESS, [sampleProgress]],
        [STORE_NAMES.OTP_CHALLENGES, [ephemeralOtp]],
        [STORE_NAMES.USERS, []],
      ]);

      const mockStore = {
        getMetadata: () => ({
          databaseName: 'MockStage47DB',
          databaseVersion: 34,
          metaStoreName: 'meta',
        }),
        getObjectStoreNames: async () => [
          'meta',
          STORE_NAMES.PLAYBACK_PROGRESS,
          STORE_NAMES.OTP_CHALLENGES,
          STORE_NAMES.USERS,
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
        Array.isArray(exported.tables[STORE_NAMES.PLAYBACK_PROGRESS]) &&
          exported.tables[STORE_NAMES.PLAYBACK_PROGRESS].length === 1,
        'exportFullSnapshotAsync must include playbackProgress records',
      );
      assert(
        !Object.prototype.hasOwnProperty.call(exported.tables, STORE_NAMES.OTP_CHALLENGES),
        'exportFullSnapshotAsync must NEVER export otpChallenges into .bak',
      );

      // 2. Round-trip restore
      backingTables.set(STORE_NAMES.PLAYBACK_PROGRESS, []);
      const stage47Snapshot: BackupSnapshotFile = {
        formatVersion: 1,
        appName: 'MerajAndisheh',
        databaseVersion: 34,
        createdAt: '2026-08-15T10:00:00.000Z',
        kind: 'Manual',
        tables: exported.tables,
        storedFiles: [],
        counts: {
          tablesCount: Object.keys(exported.tables).length,
          totalRecords: Object.values(exported.tables).reduce((s, arr) => s + arr.length, 0),
          storedFilesCount: 0,
          byTable: {},
        },
        checksumSha256: 'stage47-test-checksum',
      };
      const restoreReport = await snapshotProvider.restoreIntoPrimaryDatabaseAsync(stage47Snapshot);
      assert(
        restoreReport.ok && (backingTables.get(STORE_NAMES.PLAYBACK_PROGRESS)?.length ?? 0) === 1,
        'Restoring Stage 47 .bak must recover playbackProgress records',
      );

      // 3. Backward-compatible restore for pre-Stage-47 .bak (missing playbackProgress key)
      const legacyTables = { ...exported.tables };
      delete legacyTables[STORE_NAMES.PLAYBACK_PROGRESS];
      const legacySnapshot: BackupSnapshotFile = {
        formatVersion: 1,
        appName: 'MerajAndisheh',
        databaseVersion: 33,
        createdAt: '2026-08-01T10:00:00.000Z',
        kind: 'Manual',
        tables: legacyTables,
        storedFiles: [],
        counts: {
          tablesCount: Object.keys(legacyTables).length,
          totalRecords: Object.values(legacyTables).reduce((s, arr) => s + arr.length, 0),
          storedFilesCount: 0,
          byTable: {},
        },
        checksumSha256: 'stage46-legacy-checksum',
      };
      const legacyReport = await snapshotProvider.restoreIntoPrimaryDatabaseAsync(legacySnapshot);
      assert(
        legacyReport.ok &&
          legacyReport.errors.length === 0 &&
          (backingTables.get(STORE_NAMES.PLAYBACK_PROGRESS)?.length ?? -1) === 0,
        'Pre-Stage-47 .bak without playbackProgress must restore cleanly with empty playbackProgress',
      );
    },
  },
  {
    id: 'stage47.guardrailsV34AndRegistry',
    nameKey: 'tests.stage47.guardrailsV34AndRegistry.name',
    descriptionKey: 'tests.stage47.guardrailsV34AndRegistry.desc',
    run: async () => {
      assert(envConfig.stageNumber >= 47, `stageNumber must be >= 47, got ${envConfig.stageNumber}`);
      assert(envConfig.totalStages >= 47, `totalStages must be >= 47, got ${envConfig.totalStages}`);
      assert(
        envConfig.databaseVersion >= 34,
        `databaseVersion must be >= 34, got ${envConfig.databaseVersion}`,
      );
      const v34Migration = DATABASE_MIGRATIONS.find((m) => m.version === 34);
      assert(
        Boolean(v34Migration) &&
          STAGE47_OBJECT_STORES.includes(STORE_NAMES.PLAYBACK_PROGRESS) &&
          STAGE47_OBJECT_STORES.includes(STORE_NAMES.OTP_CHALLENGES),
        'DATABASE_MIGRATIONS must include version 34 with playbackProgress & otpChallenges',
      );

      assert(FEATURE_FLAG_KEYS.length === 7, 'FEATURE_FLAG_KEYS must remain length 7');
      assert(ALL_PERMISSION_KEYS.length === 10, 'ALL_PERMISSION_KEYS must remain length 10');
      assert(
        ContentStatus.Draft === 1 && ContentStatus.Published === 2 && ContentStatus.Archived === 3,
        'ContentStatus must remain strictly 3-state',
      );

      const cspCheck = validateCspPolicy(
        "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob: data: https:; font-src 'self' data:; connect-src 'self' blob: data: https:; frame-src 'self' blob: https://www.aparat.com https://aparat.com; object-src 'self' blob:; base-uri 'self'",
      );
      assert(cspCheck.isValid, 'CSP policy must pass validateCspPolicy');

      assert(
        !Object.prototype.hasOwnProperty.call(enResources, 'health.card.logs.title'),
        'health.card.logs.title must remain intentionally omitted in en.ts',
      );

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

      const stage47FaKeys = [
        ...Object.keys(faPublicResources).filter(
          (k) => k.startsWith('educator47.') || k.startsWith('auth47.'),
        ),
        ...Object.keys(faAdminResources).filter((k) => k.startsWith('admin.settings.smsOtp.')),
        'health.card.tests.stage47Option',
        ...Object.keys(faHealthTestsResources).filter((k) => k.startsWith('tests.stage47.')),
      ];
      assert(stage47FaKeys.length > 60, 'Stage 47 translation keys must be populated');
      for (const k of stage47FaKeys) {
        assert(
          Object.prototype.hasOwnProperty.call(enResources, k),
          `Missing English translation in en.ts for Stage 47 key: ${k}`,
        );
      }

      const stage47Entry = STAGE_TEST_LOADERS.find(
        (entry) => entry.stage === 48 && entry.labelKey === 'health.card.tests.stage47Option',
      );
      assert(Boolean(stage47Entry), 'Stage 47 must be registered lazily in STAGE_TEST_LOADERS');
    },
  },
];
