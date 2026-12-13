import type { IClock } from '../core/abstractions/IClock';
import type { IDataStore } from '../core/abstractions/IDataStore';
import type { ILogger } from '../core/abstractions/ILogger';
import type { IContentSubtitleRepository } from '../core/abstractions/subtitleRepository';
import type { ISurvivalExportRepository } from '../core/abstractions/survivalExportRepository';
import type { AppUser } from '../core/domain/auth';
import {
  ContentFileKind,
  ContentStatus,
  FileStorageType,
  type ContentAgeGroup,
  type ContentFile,
  type ContentItem,
} from '../core/domain/content';
import type { LogEntry, LogLevel } from '../core/domain/LogEntry';
import { ALL_PERMISSION_KEYS, type PermissionKey, type StaffPermission } from '../core/domain/permissions';
import { FEATURE_FLAG_KEYS } from '../core/domain/settings';
import {
  MAX_SUBTITLE_FILE_SIZE_BYTES,
  type ContentSubtitle,
} from '../core/domain/subtitles';
import {
  EXCEL_SUBTITLE_CHUNK_MAX_CHARS,
  type SurvivalExportRecord,
} from '../core/domain/survivalExport';
import { subscribeCatalogInvalidation } from '../core/services/catalogCacheInvalidation';
import { queryPublicCatalog, type CatalogDataset } from '../core/services/contentCatalogService';
import { ContentSubtitleService } from '../core/services/contentSubtitleService';
import { PermissionPolicyService } from '../core/services/permissionPolicyService';
import { SearchNormalizer } from '../core/services/searchNormalizer';
import { validateCspPolicy } from '../core/services/securityAuditService';
import { parseSmartImportText } from '../core/services/smartImportParser';
import {
  applyBidiToVttText,
  convertSrtToVtt,
  decodeSubtitleFileBuffer,
  getSubtitleDirection,
  normalizeBidiCueText,
  shiftSubtitleTiming,
  validateSubtitleCues,
} from '../core/services/subtitleToolService';
import {
  buildSubtitleExcelChunks,
  buildSurvivalExcelXml,
  buildSurvivalSmartTemplateTxt,
  computeSurvivalCounts,
  reconstructSubtitleFromExcelChunks,
  type PortableSurvivalDataset,
} from '../core/services/survivalExportSerializer';
import {
  isAssetExemptFromSurvivalCleanup,
  SURVIVAL_CLEANUP_EXEMPT_STORES,
  SurvivalExportService,
} from '../core/services/survivalExportService';
import { envConfig } from '../infrastructure/config/envConfig';
import { EXCLUDED_SNAPSHOT_STORES } from '../infrastructure/data/IndexedDbBackupSnapshotProvider';
import {
  DATABASE_MIGRATIONS,
  STAGE44_OBJECT_STORES,
  STORE_NAMES,
} from '../infrastructure/data/migrations';
import {
  resolveInitialSubtitleTrackId,
  syncExclusiveTextTracks,
  type VideoSubtitleTrack,
} from '../web/components/players/VideoPlayerBox';
import { enResources } from '../web/resources/en';
import { faAdminResources } from '../web/resources/fa/admin';
import { faHealthTestsResources } from '../web/resources/fa/healthTests';
import { faPublicResources } from '../web/resources/fa/public';
import { STAGE_TEST_LOADERS } from './stageTestRegistry';
import type { UnitTestCase } from './testRunner';

class MemoryLogger implements ILogger {
  public readonly entries: LogEntry[] = [];

  public log(level: LogLevel, message: string, details?: Record<string, unknown>): LogEntry {
    const entry: LogEntry = {
      id: `${this.entries.length + 1}`,
      utcTimestamp: '2026-06-15T10:00:00.000Z',
      jalaliTimestamp: '1405/03/25 10:00',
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

class FixedClock implements IClock {
  private currentMs: number;
  constructor(iso = '2026-06-15T10:00:00.000Z') {
    this.currentMs = Date.parse(iso);
  }
  public now(): Date {
    return new Date(this.currentMs);
  }
  public nowUtcIso(): string {
    return new Date(this.currentMs).toISOString();
  }
  public nowJalali(): string {
    return '1405/03/25';
  }
  public toJalali(): string {
    return '1405/03/25';
  }
}

class InMemorySubtitleRepository implements IContentSubtitleRepository {
  public items: ContentSubtitle[] = [];
  private nextId = 1;

  public async getAllSubtitlesAsync(): Promise<ContentSubtitle[]> {
    return [...this.items];
  }

  public async getSubtitlesByContentIdAsync(contentId: number): Promise<ContentSubtitle[]> {
    return this.items
      .filter((s) => s.contentId === contentId)
      .sort(
        (a, b) =>
          (a.isDefault === b.isDefault ? 0 : a.isDefault ? -1 : 1) ||
          a.languageCode.localeCompare(b.languageCode) ||
          a.id - b.id,
      );
  }

  public async getSubtitleByIdAsync(id: number): Promise<ContentSubtitle | null> {
    return this.items.find((s) => s.id === id) ?? null;
  }

  public async getSubtitleByContentAndLangAsync(
    contentId: number,
    languageCode: string,
  ): Promise<ContentSubtitle | null> {
    const norm = languageCode.trim().toLowerCase();
    return (
      this.items.find(
        (s) => s.contentId === contentId && s.languageCode.trim().toLowerCase() === norm,
      ) ?? null
    );
  }

  public async createSubtitleAsync(item: Omit<ContentSubtitle, 'id'>): Promise<ContentSubtitle> {
    const created: ContentSubtitle = { ...item, id: this.nextId++ };
    this.items.push(created);
    return created;
  }

  public async updateSubtitleAsync(item: ContentSubtitle): Promise<ContentSubtitle> {
    const idx = this.items.findIndex((s) => s.id === item.id);
    if (idx >= 0) {
      this.items[idx] = { ...item };
    } else {
      this.items.push({ ...item });
    }
    return { ...item };
  }

  public async deleteSubtitleAsync(id: number): Promise<void> {
    this.items = this.items.filter((s) => s.id !== id);
  }

  public async deleteSubtitlesByContentIdAsync(contentId: number): Promise<void> {
    this.items = this.items.filter((s) => s.contentId !== contentId);
  }
}

function makeSampleContent(
  id: number,
  title: string,
  languageCode: 'fa' | 'en' = 'fa',
  isInternational = false,
): ContentItem {
  return {
    id,
    title,
    slug: `clip-${id}`,
    summary: `خلاصه کلیپ ${id}`,
    body: `<p>متن نمونه برای کلیپ ${id}</p>`,
    searchText: `${title} خلاصه کلیپ ${id}`,
    format: 'Video',
    status: ContentStatus.Published,
    languageCode,
    impactLevelId: 1,
    impactTier: 'normal',
    targetGender: 'all',
    audienceLevel: 'public',
    isInternational,
    readWatchMinutes: 5,
    durationSeconds: 300,
    thumbnailKey: null,
    isFeatured: false,
    viewCount: 10,
    downloadCount: 0,
    likeCount: 0,
    createdById: 1,
    createdAt: '2026-05-01T10:00:00.000Z',
    updatedAt: '2026-05-01T10:00:00.000Z',
    publishedAt: '2026-05-01T10:00:00.000Z',
  };
}

function assert(condition: unknown, message: string): void {
  if (!condition) {
    throw new Error(message);
  }
}

export const stage44Tests: readonly UnitTestCase[] = [
  {
    id: 'stage44.srtConversionEncodingAndBidi',
    nameKey: 'tests.stage44.srtConversionEncodingAndBidi.name',
    descriptionKey: 'tests.stage44.srtConversionEncodingAndBidi.desc',
    run: async () => {
      // 1. SRT -> WebVTT with BOM, 1-digit hour, hourless MM:SS, ASS tags, XSS, and safe tags
      const rawSrt = [
        '\uFEFF1',
        '0:00:01,250 --> 00:00:03,500',
        '{\\an8}<b>سلام</b> <script>alert("xss")</script>به <i>رسام</i>',
        '',
        '2',
        '01:02,000 --> 01:05,750',
        '<u>خط دوم</u> <img src=x onerror="evil()"> javascript:void(0)',
      ].join('\r\n');

      const convertedVtt = convertSrtToVtt(rawSrt);
      assert(convertedVtt.startsWith('WEBVTT\n\n'), 'Must prepend WEBVTT header');
      assert(!convertedVtt.includes('\uFEFF'), 'Must strip BOM');
      assert(
        convertedVtt.includes('00:00:01.250 --> 00:00:03.500'),
        'Must normalize 1-digit hour and commas to dots',
      );
      assert(
        convertedVtt.includes('00:01:02.000 --> 00:01:05.750'),
        'Must normalize hourless MM:SS,mmm timestamps',
      );
      assert(!convertedVtt.includes('{\\an8}'), 'Must strip ASS alignment tags');
      assert(!convertedVtt.includes('<script'), 'Must strip <script> tags');
      assert(!convertedVtt.includes('onerror'), 'Must strip event handler attributes');
      assert(!convertedVtt.includes('javascript:'), 'Must strip javascript: URI text');
      assert(
        convertedVtt.includes('<b>سلام</b>') &&
          convertedVtt.includes('<i>رسام</i>') &&
          convertedVtt.includes('<u>خط دوم</u>'),
        'Must preserve bare <b>, <i>, <u> formatting tags',
      );
      const convertedValidation = validateSubtitleCues(convertedVtt);
      assert(
        convertedValidation.isValid && convertedValidation.cueCount === 2,
        `Expected 2 valid cues, got ${convertedValidation.cueCount}`,
      );

      // 2. Windows-1256 automatic Persian encoding detection (CP1256 bytes for "سلام")
      const cp1256Salam = new Uint8Array([0xd3, 0xe1, 0xc7, 0xe3]);
      const decodedCp1256 = decodeSubtitleFileBuffer(cp1256Salam.buffer);
      assert(
        decodedCp1256.detectedEncoding === 'windows-1256',
        `Expected windows-1256 detection, got ${decodedCp1256.detectedEncoding}`,
      );
      assert(
        decodedCp1256.text === 'سلام',
        `Expected decoded Persian "سلام", got "${decodedCp1256.text}"`,
      );

      // UTF-8 bytes stay utf-8
      const utf8Bytes = new TextEncoder().encode('سلام رسام');
      const decodedUtf8 = decodeSubtitleFileBuffer(utf8Bytes.buffer);
      assert(decodedUtf8.detectedEncoding === 'utf-8', 'Valid UTF-8 must decode as utf-8');
      assert(decodedUtf8.text === 'سلام رسام', 'UTF-8 text must decode verbatim');

      // 3. 5 MB file size limit enforcement
      const oversized = new ArrayBuffer(MAX_SUBTITLE_FILE_SIZE_BYTES + 1);
      let threwOversized = false;
      try {
        decodeSubtitleFileBuffer(oversized);
      } catch (err) {
        threwOversized = err instanceof Error && err.message === 'SUBTITLE_FILE_TOO_LARGE';
      }
      assert(threwOversized, 'Must reject subtitle files larger than 5 MB');

      // 4. BiDi direction and Unicode isolation
      assert(getSubtitleDirection('fa') === 'rtl', 'fa must be rtl');
      assert(getSubtitleDirection('ar') === 'rtl', 'ar must be rtl');
      assert(getSubtitleDirection('ur') === 'rtl', 'ur must be rtl');
      assert(getSubtitleDirection('he') === 'rtl', 'he must be rtl');
      assert(getSubtitleDirection('en') === 'ltr', 'en must be ltr');
      assert(getSubtitleDirection('fr') === 'ltr', 'fr must be ltr');

      const bidiLine = normalizeBidiCueText('سلام Rassam 2026', 'rtl');
      assert(
        bidiLine.startsWith('\u2067') && bidiLine.endsWith('\u2069'),
        'RTL cue text must wrap with RLI/PDI isolation',
      );
      const bidiVtt = applyBidiToVttText(convertedVtt, 'fa');
      assert(bidiVtt.includes('\u2067'), 'applyBidiToVttText must isolate RTL cue lines');
    },
  },
  {
    id: 'stage44.validationAndTimingShift',
    nameKey: 'tests.stage44.validationAndTimingShift.name',
    descriptionKey: 'tests.stage44.validationAndTimingShift.desc',
    run: async () => {
      // Missing header
      const noHeader = validateSubtitleCues('00:00:01.000 --> 00:00:02.000\nسلام');
      assert(!noHeader.isValid, 'Missing WEBVTT header must be invalid');
      assert(
        noHeader.errors.some((e) => e.code === 'MISSING_WEBVTT_HEADER'),
        'Must report MISSING_WEBVTT_HEADER',
      );

      // Invalid timestamp & start >= end
      const badTiming = validateSubtitleCues(
        [
          'WEBVTT',
          '',
          '00:00:05.000 --> 00:00:03.000',
          'زمان معکوس',
          '',
          '99:xx:01.000 --> 00:00:08.000',
          'فرمت خراب',
        ].join('\n'),
      );
      assert(!badTiming.isValid, 'Bad timestamps must fail validation');
      assert(
        badTiming.errors.some((e) => e.code === 'START_AFTER_OR_EQUAL_END'),
        'Must detect start >= end',
      );
      assert(
        badTiming.errors.some((e) => e.code === 'INVALID_TIMESTAMP'),
        'Must detect invalid timestamp format',
      );

      // Overlapping cues + empty cue text (warnings only, still valid)
      const overlappingVtt = [
        'WEBVTT',
        '',
        '00:00:01.000 --> 00:00:04.000',
        'خط اول',
        '',
        '00:00:03.000 --> 00:00:05.000',
        'خط دوم همپوشان',
        '',
        '00:00:06.000 --> 00:00:07.000',
        '',
      ].join('\n');
      const overlapRes = validateSubtitleCues(overlappingVtt);
      assert(overlapRes.isValid, 'Warnings alone should not mark valid cues invalid');
      assert(
        overlapRes.warnings.some((w) => w.code === 'OVERLAPPING_CUES'),
        'Must warn on overlapping cues',
      );
      assert(
        overlapRes.warnings.some((w) => w.code === 'EMPTY_CUE_TEXT'),
        'Must warn on empty cue text',
      );

      // Positive & negative timing shift with zero floor and >= 100ms minimum duration
      const baseVtt = [
        'WEBVTT',
        '',
        '00:00:01.000 --> 00:00:02.500',
        'خط اول',
        '',
        '00:00:03.000 --> 00:00:05.000',
        'خط دوم',
      ].join('\n');

      const plusHalf = shiftSubtitleTiming(baseVtt, 0.5);
      assert(
        plusHalf.includes('00:00:01.500 --> 00:00:03.000') &&
          plusHalf.includes('00:00:03.500 --> 00:00:05.500'),
        'Shift +0.5s must advance all timestamps by 500ms',
      );

      const clampedNeg = shiftSubtitleTiming(baseVtt, -10);
      assert(
        clampedNeg.includes('00:00:00.000 --> 00:00:00.100'),
        'Negative shift below 0 must clamp start to 00:00:00.000 with >= 100ms duration',
      );
      const shiftedValidation = validateSubtitleCues(clampedNeg);
      assert(
        shiftedValidation.isValid,
        'Shifted VTT with zero floor must remain structurally valid',
      );
    },
  },
  {
    id: 'stage44.serviceUniquenessPlayerPriorityAndV31',
    nameKey: 'tests.stage44.serviceUniquenessPlayerPriorityAndV31.name',
    descriptionKey: 'tests.stage44.serviceUniquenessPlayerPriorityAndV31.desc',
    run: async () => {
      const repo = new InMemorySubtitleRepository();
      const logger = new MemoryLogger();
      const clock = new FixedClock();
      const policyService = new PermissionPolicyService(
        {
          getPermissionsForUserAsync: async (): Promise<StaffPermission[]> => [],
          setPermissionsForUserAsync: async (_u: number, _p: PermissionKey[]) => {},
          listStaffUsersAsync: async (): Promise<AppUser[]> => [],
          listAuditLogsAsync: async () => [],
          appendAuditLogAsync: async () => {},
        } as unknown as ConstructorParameters<typeof PermissionPolicyService>[0],
        logger,
      );
      const adminActor: AppUser = {
        id: 1,
        email: 'admin@rassam.local',
        normalizedEmail: 'admin@rassam.local',
        emailConfirmed: true,
        phoneNumber: null,
        normalizedPhoneNumber: null,
        phoneNumberConfirmed: false,
        displayName: 'مدیر رسام',
        role: 'SuperAdmin',
        isActive: true,
        passwordHash: '',
        passwordSalt: '',
        ageGroupId: null,
        personalizationEnabled: true,
        mustChangePassword: false,
        failedLoginCount: 0,
        lockoutEnd: null,
        createdAt: '2026-01-01T00:00:00.000Z',
        lastLoginAt: null,
      };
      const service = new ContentSubtitleService({
        repository: repo,
        policyService,
        clock,
        logger,
      });

      let invalidationCount = 0;
      const unsubscribe = subscribeCatalogInvalidation(repo, () => {
        invalidationCount += 1;
      });

      try {
        const sampleFa = 'WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nسلام دنیا';
        const sampleEn = 'WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nHello world';

        const r1 = await service.upsertSubtitleAsync(adminActor, {
          contentId: 101,
          languageCode: 'fa',
          label: 'فارسی',
          vttContent: sampleFa,
          isDefault: true,
          originalFormat: 'srt',
        });
        assert(r1.ok && r1.statusCode === 200 && r1.data, 'First fa subtitle must succeed');
        const createdFa = r1.data!;
        assert(invalidationCount >= 1, 'Upsert must trigger Stage 39 catalog cache invalidation');

        // Duplicate language without replaceExisting -> 409 DUPLICATE_LANGUAGE
        const dup = await service.upsertSubtitleAsync(adminActor, {
          contentId: 101,
          languageCode: 'FA',
          label: 'فارسی جدید',
          vttContent: sampleFa,
          isDefault: true,
          originalFormat: 'vtt',
        });
        assert(
          !dup.ok && dup.statusCode === 409 && dup.errorCode === 'DUPLICATE_LANGUAGE',
          'Duplicate (contentId, languageCode) must return 409 DUPLICATE_LANGUAGE',
        );
        assert(dup.existingSubtitle?.id === createdFa.id, '409 must expose existingSubtitle');

        // Replace existing succeeds without duplicating row
        const replaced = await service.upsertSubtitleAsync(
          adminActor,
          {
            contentId: 101,
            languageCode: 'fa',
            label: 'فارسی ویرایش‌شده',
            vttContent: 'WEBVTT\n\n00:00:01.000 --> 00:00:04.000\nسلام ویرایش‌شده',
            isDefault: true,
            originalFormat: 'vtt',
          },
          { replaceExisting: true },
        );
        assert(replaced.ok && replaced.data?.id === createdFa.id, 'replaceExisting must update in place');

        // Add English as default -> unsets Persian default (single default per contentId)
        const rEn = await service.upsertSubtitleAsync(adminActor, {
          contentId: 101,
          languageCode: 'en',
          label: 'English',
          vttContent: sampleEn,
          isDefault: true,
          originalFormat: 'vtt',
        });
        assert(rEn.ok && rEn.data?.isDefault === true, 'English default must succeed');
        const listAfter = await service.getSubtitlesForContentAsync(101);
        assert(listAfter.length === 2, 'Should have exactly 2 languages for content 101');
        const defaults = listAfter.filter((s) => s.isDefault);
        assert(
          defaults.length === 1 && defaults[0].languageCode === 'en',
          'Exactly one subtitle must be default per contentId',
        );

        // Stage 43+44 international priority boost when UI language = 'en' via contentSubtitles (Tier 2 > Tier 1)
        const clipA = makeSampleContent(101, 'کلیپ با زیرنویس انگلیسی', 'fa', false);
        const clipB = makeSampleContent(102, 'کلیپ بین‌المللی بدون زیرنویس انگلیسی', 'fa', true);
        const clipChildOnly = makeSampleContent(103, 'کلیپ کودک انگلیسی', 'en', true);

        const dataset: CatalogDataset = {
          items: [clipB, clipA, clipChildOnly],
          topics: [],
          tags: [],
          persons: [],
          ageGroups: [
            { id: 1, key: 'child', name: 'کودک (۴ تا ۹ سال)', minAge: 4, maxAge: 9, themeKey: 'playful', sortOrder: 1, isActive: true },
            { id: 2, key: 'teen', name: 'نوجوان (۱۰ تا ۱۵ سال)', minAge: 10, maxAge: 15, themeKey: 'modern', sortOrder: 2, isActive: true },
            { id: 3, key: 'youth', name: 'جوان (۱۶+ سال)', minAge: 16, maxAge: null, themeKey: 'editorial', sortOrder: 3, isActive: true },
          ],
          impactLevels: [],
          contentTopics: [],
          contentTags: [],
          contentPersons: [],
          contentAgeGroups: [
            { contentId: 101, ageGroupId: 3 },
            { contentId: 102, ageGroupId: 3 },
            { contentId: 103, ageGroupId: 1 },
          ] as ContentAgeGroup[],
          subtitles: listAfter,
        };

        const enCatalog = queryPublicCatalog(
          dataset,
          {
            activeAgeGroup: dataset.ageGroups[2],
            filterAgeGroupIds: [3],
            language: 'en',
            sort: 'latest',
            page: 1,
            pageSize: 10,
          },
          new SearchNormalizer(),
        );
        assert(
          enCatalog.items.length === 2 &&
            enCatalog.items[0].item.id === 101 &&
            enCatalog.items[0].internationalPriorityTier === 2 &&
            enCatalog.items[1].item.id === 102 &&
            enCatalog.items[1].internationalPriorityTier === 1 &&
            !enCatalog.items.some((i) => i.item.id === 103),
          'English subtitle must boost clip 101 (Tier 2) above international clip 102 (Tier 1) in EN mode without leaking child clip 103',
        );

        // Player initial priority: savedPref -> UI lang -> clip default -> off
        const tracks: VideoSubtitleTrack[] = [
          { id: 't-fa', lang: 'fa', label: 'فارسی', src: 'blob:fa', isDefault: true },
          { id: 't-en', lang: 'en', label: 'English', src: 'blob:en', isDefault: false },
          { id: 't-ar', lang: 'ar', label: 'العربية', src: 'blob:ar', isDefault: false },
        ];
        assert(
          resolveInitialSubtitleTrackId(tracks, 'en', 'ar') === 't-ar',
          'Priority 1: saved user preference must win',
        );
        assert(
          resolveInitialSubtitleTrackId(tracks, 'en', 'off') === 'off',
          'Priority 1b: explicit saved "off" must win',
        );
        assert(
          resolveInitialSubtitleTrackId(tracks, 'en', null) === 't-en',
          'Priority 2: UI language match must win over clip default',
        );
        assert(
          resolveInitialSubtitleTrackId(tracks, 'de', null) === 't-fa',
          'Priority 3: clip default must apply when UI language not available',
        );

        // Clash-free exclusive textTracks switching
        const mockTracks = [{ mode: 'showing' }, { mode: 'showing' }, { mode: 'hidden' }];
        syncExclusiveTextTracks(mockTracks, 1);
        assert(
          mockTracks[0].mode === 'disabled' &&
            mockTracks[1].mode === 'showing' &&
            mockTracks[2].mode === 'disabled',
          'syncExclusiveTextTracks must set ONLY target track to showing and all others to disabled',
        );
        syncExclusiveTextTracks(mockTracks, -1);
        assert(
          mockTracks.every((tr) => tr.mode === 'disabled'),
          'syncExclusiveTextTracks(-1) must disable all tracks',
        );

        // Migration v31 definition check
        const v31 = DATABASE_MIGRATIONS.find((m) => m.version === 31);
        assert(Boolean(v31), 'Migration v31 must be registered in DATABASE_MIGRATIONS');
        assert(
          STAGE44_OBJECT_STORES.includes(STORE_NAMES.CONTENT_SUBTITLES),
          'STAGE44_OBJECT_STORES must include contentSubtitles',
        );
      } finally {
        unsubscribe();
      }
    },
  },
  {
    id: 'stage44.backupExcelChunkingTxtAndCleanupExemption',
    nameKey: 'tests.stage44.backupExcelChunkingTxtAndCleanupExemption.name',
    descriptionKey: 'tests.stage44.backupExcelChunkingTxtAndCleanupExemption.desc',
    run: async () => {
      // 1. .bak backup inclusion guarantee
      assert(
        !EXCLUDED_SNAPSHOT_STORES.has(STORE_NAMES.CONTENT_SUBTITLES),
        'contentSubtitles MUST NOT be in EXCLUDED_SNAPSHOT_STORES so .bak always includes it',
      );

      // 2. Build >45,000-char VTT subtitle to test Stage 40 Excel chunking (< 32,767 chars) & lossless reconstruction
      const cueLines: string[] = ['WEBVTT', ''];
      for (let i = 0; i < 650; i += 1) {
        const startSec = i * 2;
        const endSec = startSec + 1;
        const hh1 = String(Math.floor(startSec / 3600)).padStart(2, '0');
        const mm1 = String(Math.floor((startSec % 3600) / 60)).padStart(2, '0');
        const ss1 = String(startSec % 60).padStart(2, '0');
        const hh2 = String(Math.floor(endSec / 3600)).padStart(2, '0');
        const mm2 = String(Math.floor((endSec % 3600) / 60)).padStart(2, '0');
        const ss2 = String(endSec % 60).padStart(2, '0');
        cueLines.push(`${hh1}:${mm1}:${ss1}.000 --> ${hh2}:${mm2}:${ss2}.500`);
        cueLines.push(`خط زیرنویس شماره ${i + 1} برای آزمون قطعه‌بندی امن اکسل مرحله چهل و چهار.`);
        cueLines.push('');
      }
      const longVtt = cueLines.join('\n').trim();
      assert(longVtt.length > 45000, `Test VTT must exceed 45,000 chars, got ${longVtt.length}`);

      const sampleContent = makeSampleContent(201, 'مستند بلند علمی', 'fa', true);
      const longSubtitle: ContentSubtitle = {
        id: 1,
        contentId: 201,
        languageCode: 'fa',
        label: 'فارسی',
        direction: 'rtl',
        vttContent: longVtt,
        isDefault: true,
        cueCount: 650,
        originalFormat: 'srt',
        updatedAt: '2026-06-15T10:00:00.000Z',
      };
      const shortEnSubtitle: ContentSubtitle = {
        id: 2,
        contentId: 201,
        languageCode: 'en',
        label: 'English',
        direction: 'ltr',
        vttContent: 'WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nDocumentary intro.',
        isDefault: false,
        cueCount: 1,
        originalFormat: 'vtt',
        updatedAt: '2026-06-15T10:00:00.000Z',
      };

      const contentMap = new Map<number, ContentItem>([[201, sampleContent]]);
      const chunkRows = buildSubtitleExcelChunks([longSubtitle], contentMap);
      assert(chunkRows.length >= 2, `Expected >= 2 Excel chunks, got ${chunkRows.length}`);
      for (let i = 0; i < chunkRows.length; i += 1) {
        const row = chunkRows[i];
        assert(
          row.vttChunk.length <= EXCEL_SUBTITLE_CHUNK_MAX_CHARS && row.vttChunk.length < 32767,
          `Chunk ${i + 1} exceeded Excel limit (${row.vttChunk.length} chars)`,
        );
        assert(row.partIndex === i + 1 && row.totalParts === chunkRows.length, 'partIndex/totalParts mismatch');
      }
      const reconstructed = reconstructSubtitleFromExcelChunks(chunkRows);
      assert(reconstructed === longVtt, 'Reconstructed VTT from Excel chunks must match original verbatim');

      // Excel XML contains dedicated زیرنویس‌ها worksheet & summary count
      const dataset: PortableSurvivalDataset = {
        contents: [sampleContent],
        sources: [{ id: 1, contentId: 201, title: 'منبع علمی اول', url: 'https://example.org', note: 'معتبر', sortOrder: 1 }],
        files: [],
        subtitles: [longSubtitle, shortEnSubtitle],
        contentTopics: [],
        contentTags: [],
        contentPersons: [],
        contentAgeGroups: [{ contentId: 201, ageGroupId: 3 }],
        topics: [],
        tags: [],
        persons: [],
        ageGroups: [
          { id: 3, key: 'youth', name: 'جوان (۱۶+ سال)', minAge: 16, maxAge: null, themeKey: 'editorial', sortOrder: 3, isActive: true },
        ],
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
        publicUsers: [{ id: 1, displayName: 'مدیر', role: 'SuperAdmin', isActive: true }],
      };

      const counts = computeSurvivalCounts(dataset);
      assert(counts.subtitles === 2, 'computeSurvivalCounts must report 2 subtitles');
      const meta = {
        exportedAtUtc: '2026-06-15T10:00:00.000Z',
        appName: 'رسام',
        stageNumber: 44,
        databaseVersion: 31,
        trigger: 'Manual' as const,
        counts,
      };
      const excelXml = buildSurvivalExcelXml(dataset, meta);
      assert(
        excelXml.includes('<Worksheet ss:Name="زیرنویس‌ها">'),
        'Excel XML must include dedicated RTL زیرنویس‌ها worksheet',
      );
      assert(
        excelXml.includes('تعداد زیرنویس‌های چندزبانه'),
        'Summary worksheet must include multilingual subtitles count row',
      );

      // 3. Stage 40 [شروع قالب] TXT archive includes [زیرنویس] blocks & round-trips cleanly
      const txtArchive = buildSurvivalSmartTemplateTxt(
        { ...dataset, subtitles: [shortEnSubtitle] },
        meta,
      );
      assert(
        txtArchive.includes('[زیرنویس] en | English | ltr | عادی') &&
          txtArchive.includes('Documentary intro.') &&
          txtArchive.includes('[پایان قالب]'),
        'TXT survival archive must include [زیرنویس] block before [پایان قالب]',
      );
      const parsedBack = parseSmartImportText(
        txtArchive,
        {
          topics: [],
          tags: [],
          persons: [],
          impactLevels: [],
          ageGroups: dataset.ageGroups,
        },
        new SearchNormalizer(),
      );
      assert(parsedBack.isValid, 'Smart Import round-trip must succeed with [زیرنویس] block');
      assert(parsedBack.draft.title === 'مستند بلند علمی', 'Round-trip title must match');
      assert(parsedBack.draft.sources.length === 1, 'Round-trip sources must stay intact');
      assert(
        !parsedBack.draft.bodyHtml.includes('Documentary intro.'),
        '[زیرنویس] block must NOT bleed into parsed [متن کامل] bodyHtml',
      );

      // 4. 14-day survival cleanup exemption for active subtitles
      assert(
        (SURVIVAL_CLEANUP_EXEMPT_STORES as readonly string[]).includes('contentSubtitles'),
        'SURVIVAL_CLEANUP_EXEMPT_STORES must protect contentSubtitles',
      );
      assert(
        isAssetExemptFromSurvivalCleanup('contentSubtitles') === true &&
          isAssetExemptFromSurvivalCleanup(
            'private/subtitles/201/fa.vtt',
            new Set(['private/subtitles/201/fa.vtt']),
          ) === true,
        'Active subtitle stores and referenced subtitle keys must be exempt from cleanup',
      );

      // Verify purgeExpiredUnusedExportsAsync purges expired export records while leaving contentSubtitles intact
      const subtitleStoreData: ContentSubtitle[] = [shortEnSubtitle];
      const expiredExport: SurvivalExportRecord = {
        id: 1,
        fileName: 'old-export.xls',
        format: 'excel_xls',
        mimeType: 'application/vnd.ms-excel',
        trigger: 'Scheduled',
        storageTarget: 'local_db',
        hostStorageKey: null,
        sizeBytes: 1024,
        sha256: 'abc',
        counts,
        createdAt: '2026-05-01T10:00:00.000Z',
        lastAccessedAt: null,
        accessCount: 0,
        expiresAt: '2026-05-15T10:00:00.000Z',
        isPinned: false,
        createdByUserId: null,
      };
      const exportRecords: SurvivalExportRecord[] = [expiredExport];

      const mockDataStore: IDataStore = {
        getMetadata: () => ({
          databaseName: 'MockDB',
          databaseVersion: 31,
          metaStoreName: 'meta',
        }),
        connect: async () => {},
        getMeta: async () => null,
        setMeta: async () => {},
        deleteMeta: async () => {},
        getAll: async <T,>(storeName: string): Promise<T[]> => {
          if (storeName === 'contentItems') return [sampleContent] as unknown as T[];
          if (storeName === 'contentSubtitles') return subtitleStoreData as unknown as T[];
          if (storeName === 'contentFiles') {
            const legacySub: ContentFile = {
              id: 9,
              contentId: 201,
              kind: ContentFileKind.Subtitle,
              storageType: FileStorageType.Local,
              storageKey: 'private/subtitles/201/legacy.vtt',
              externalUrl: null,
              originalFileName: 'legacy.vtt',
              mimeType: 'text/vtt',
              sizeBytes: 128,
              isDownloadable: false,
              sortOrder: 1,
            };
            return [legacySub] as unknown as T[];
          }
          return [];
        },
        putRecord: async () => {},
        deleteByKey: async () => {},
        verifyConnection: async () => ({
          connected: true,
          readWriteVerified: true,
          latencyMs: 1,
          metadata: {
            databaseName: 'MockDB',
            databaseVersion: 31,
            metaStoreName: 'meta',
          },
        }),
      };

      const mockSurvivalRepo: ISurvivalExportRepository = {
        listRecordsAsync: async () => [...exportRecords],
        getRecordByIdAsync: async (id) => exportRecords.find((r) => r.id === id) ?? null,
        getBytesByExportIdAsync: async () => null,
        createRecordWithBytesAsync: async (rec) => ({ ...rec, id: 99 }),
        updateRecordAsync: async (rec) => rec,
        deleteRecordAndBytesAsync: async (id) => {
          const idx = exportRecords.findIndex((r) => r.id === id);
          if (idx >= 0) exportRecords.splice(idx, 1);
        },
      };

      const dummyPermService = new PermissionPolicyService(
        {
          getPermissionsForUserAsync: async (): Promise<StaffPermission[]> => [],
          setPermissionsForUserAsync: async (_u: number, _p: PermissionKey[]) => {},
          listStaffUsersAsync: async (): Promise<AppUser[]> => [],
          listAuditLogsAsync: async () => [],
          appendAuditLogAsync: async () => {},
        } as unknown as ConstructorParameters<typeof PermissionPolicyService>[0],
        new MemoryLogger(),
      );

      const survivalService = new SurvivalExportService({
        dataStore: mockDataStore,
        repository: mockSurvivalRepo,
        permissionPolicyService: dummyPermService,
        clock: new FixedClock('2026-06-15T10:00:00.000Z'),
        logger: new MemoryLogger(),
      });

      const protectedAssets = await survivalService.collectProtectedSubtitleAssetsAsync();
      assert(
        protectedAssets.managedSubtitleIds.includes(shortEnSubtitle.id) &&
          protectedAssets.legacySubtitleStorageKeys.includes('private/subtitles/201/legacy.vtt'),
        'collectProtectedSubtitleAssetsAsync must identify both managed and legacy subtitles',
      );
      const purgeReport = await survivalService.purgeExpiredUnusedExportsAsync();
      assert(purgeReport.purgedCount === 1, 'Expired unused export must be purged');
      assert(
        subtitleStoreData.length === 1 && subtitleStoreData[0].id === shortEnSubtitle.id,
        'Active contentSubtitles must remain 100% untouched after 14-day cleanup',
      );
    },
  },
  {
    id: 'stage44.guardrailsAndRegistry',
    nameKey: 'tests.stage44.guardrailsAndRegistry.name',
    descriptionKey: 'tests.stage44.guardrailsAndRegistry.desc',
    run: async () => {
      assert(envConfig.stageNumber >= 44, `stageNumber must be >= 44, got ${envConfig.stageNumber}`);
      assert(envConfig.totalStages >= 44, `totalStages must be >= 44, got ${envConfig.totalStages}`);
      assert(
        envConfig.databaseVersion >= 31,
        `databaseVersion must be >= 31, got ${envConfig.databaseVersion}`,
      );

      // Immutable system keys & 3-state ContentStatus
      assert(FEATURE_FLAG_KEYS.length === 7, 'FEATURE_FLAG_KEYS must stay length 7');
      assert(ALL_PERMISSION_KEYS.length === 10, 'ALL_PERMISSION_KEYS must stay length 10');
      assert(
        ContentStatus.Draft === 1 && ContentStatus.Published === 2 && ContentStatus.Archived === 3,
        'ContentStatus must stay 3-state',
      );

      // CSP validation (exact index.html CSP policy)
      const cspCheck = validateCspPolicy(
        "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob: data: https:; font-src 'self' data:; connect-src 'self' blob: data: https:; frame-src 'self' blob: https://www.aparat.com https://aparat.com; object-src 'self' blob:; base-uri 'self'",
      );
      assert(cspCheck.isValid, 'CSP policy must pass validateCspPolicy');

      // Intentionally omitted fallback key in en.ts
      assert(
        !Object.prototype.hasOwnProperty.call(enResources, 'health.card.logs.title'),
        'health.card.logs.title must remain intentionally omitted in en.ts',
      );

      // Zero overlap across fa/{public,admin,healthTests}.ts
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

      // Stage 44 lazy registration in STAGE_TEST_LOADERS
      const stage44Entry = STAGE_TEST_LOADERS.find(
        (entry) => entry.labelKey === 'health.card.tests.stage44Option',
      );
      assert(Boolean(stage44Entry), 'Stage 44 must be registered lazily in STAGE_TEST_LOADERS');
    },
  },
];
