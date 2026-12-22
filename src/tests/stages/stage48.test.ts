import type { ReactNode } from 'react';
import type { IAdminRepository } from '../../core/abstractions/adminRepository';
import type { IContentRequestRepository } from '../../core/abstractions/contentRequestRepository';
import type { IFileStorage } from '../../core/abstractions/fileStorage';
import type { IClock } from '../../core/abstractions/IClock';
import type { ILogger } from '../../core/abstractions/ILogger';
import type { AppUser } from '../../core/domain/auth';
import type { StoredFileMetadata } from '../../core/domain/storage';
import type { BackupSnapshotFile } from '../../core/domain/backup';
import {
  ContentFileKind,
  ContentStatus,
  FileStorageType,
  type ContentItem,
} from '../../core/domain/content';
import { ALL_PERMISSION_KEYS } from '../../core/domain/permissions';
import {
  ContentRequestStatus,
  isStandardContentRequest,
  type ContentRequestItem,
} from '../../core/domain/requests';
import { FEATURE_FLAG_KEYS, type SiteSetting } from '../../core/domain/settings';
import {
  CANONICAL_AGE_GROUP_KEYS,
  getCanonicalDisplayAgeGroups,
  normalizeToCanonicalAgeKey,
  type AgeGroup,
  type Person,
  type Tag,
  type Topic,
} from '../../core/domain/taxonomy';
import {
  ALL_VISUAL_PLACEMENT_SLOTS,
  VISUAL_ELEMENT_LIMITS,
  type VisualElementRecord,
} from '../../core/domain/visualElements';
import {
  AGE_THEME_TOKENS,
  AGE_VISUAL_THEMES,
  AUTO_AGE_THEME_STORAGE_KEY,
  REQUIRED_AGE_THEME_TOKEN_KEYS,
  calculateContrastRatio,
  normalizeAgeFilterKeys,
  resolveAgeThemeRouteScope,
  resolveAgeVisualTheme,
  type AgeVisualTheme,
} from '../../core/services/ageThemeService';
import {
  COLOR_THEME_IDS,
  COLOR_THEME_PALETTES,
  DEFAULT_DISPLAY_PREFERENCES,
  DISPLAY_PREFERENCES_STORAGE_KEY,
  FONT_FAMILY_IDS,
  FONT_SCALE_FACTORS,
  FONT_SCALE_IDS,
  normalizeColorThemeId,
  readDisplayPreferences,
  resetDisplayPreferences,
  stepFontScale,
  writeDisplayPreferences,
  type ColorThemeId,
  type FontFamilyId,
  type FontScaleId,
} from '../../core/services/displayPreferencesService';
import { validateForPublish } from '../../core/services/contentPublishValidator';
import {
  getAcceptAttributeForContentFormat,
  validateFileCompatibilityWithContentFormat,
} from '../../core/services/fileValidationService';
import { isFilmPortalFormat } from '../../core/services/filmPortalService';
import {
  OFFICIAL_CHANNELS_SETTING_KEY,
  OfficialChannelsService,
  parseOfficialChannelsJson,
  serializeOfficialChannels,
  validateOfficialChannelUrl,
} from '../../core/services/officialChannelsService';
import {
  CUSTOM_ICON_MAX_RAW_BYTES,
  encodeBytesToBase64,
  validateCustomIconDataUrl,
  validateCustomPlatformIconBytes,
} from '../../core/services/platformIconService';
import {
  OfflineStubAiAdapter,
} from '../../core/services/aiAssistantAdapter';
import {
  AudienceParticipationService,
  resolveChannelHttpsUrl,
  validateChannelLinkOrHandle,
} from '../../core/services/audienceParticipationService';
import {
  ExpertQaService,
} from '../../core/services/expertQaService';
import {
  CLUB_WHEEL_MAX_DAILY_EXTRA_SPINS,
  DEFAULT_CLUB_RULES_CONFIG,
  LocalPreviewClubAdapter,
  SUGGESTED_CLUB_WHEEL_SEGMENTS,
  isWheelSegmentExhausted,
  normalizeIranianPostalCode,
  parseClubLotteriesConfigJson,
  parseClubStoreItemsJson,
  parseClubWheelConfigJson,
} from '../../core/services/clubBackendAdapter';
import { ClubService } from '../../core/services/clubService';
import {
  CLUB_DIGITAL_FILE_MAX_BYTES,
  CLUB_STORE_IMAGE_MAX_RAW_BYTES,
  validateClubDigitalFileBytes,
  validateClubExternalHttpsUrl,
  validateClubStoreImageBytes,
  validateClubStoreImageDataUrl,
} from '../../core/services/clubStoreImageService';
import { computeWheelTargetRotation } from '../../web/components/club/ClubWheelSvg';
import {
  EXTENSION_AI_ASSISTANT_PLACEHOLDER_ENABLED_KEY,
  EXTENSION_CLUB_MODULE_ENABLED_KEY,
  EXTENSION_CULTURAL_VOW_ENABLED_KEY,
  EXTENSION_EXPERT_QA_ENABLED_KEY,
  EXTENSION_TRUSTED_CHANNELS_ENABLED_KEY,
  ExtensionSettingsService,
  filterTrustedChannelsForAgeContext,
  normalizeChannelAgeGroups,
  parseTrustedChannelsJson,
} from '../../core/services/extensionSettingsService';
import {
  OfflineStubPaymentAdapter,
} from '../../core/services/paymentGatewayAdapter';
import { PermissionPolicyService } from '../../core/services/permissionPolicyService';
import { isRenderableCustomIconDataUrl } from '../../web/components/PlatformIcon';
import {
  computeContentSearchSuggestions,
  computeRelatedTopics,
  computeSeeAlsoRecommendations,
  computeTopicSuggestionsForQuery,
  resolveContentRouteHash,
  type RecommendationContentSnapshot,
} from '../../core/services/recommendationService';
import {
  BACKUP_APP_NAME,
  RESTORE_SANDBOX_DB_NAME,
} from '../../core/services/backupService';
import {
  DEFAULT_BRAND_TITLE_EN,
  DEFAULT_BRAND_TITLE_FA,
  normalizeLegacyBrandSiteTitle,
} from '../../core/services/settingsManagementService';
import { INITIAL_SITE_SETTINGS } from '../../infrastructure/data/seed';
import { findSafeHighlightRange } from '../../web/components/TopicSearchInput';
import { validateCspPolicy } from '../../core/services/securityAuditService';
import {
  buildDefaultVisualElementForm,
  detectImageMimeFromMagicBytes,
  getMatchingVisualElements,
  resolvePublicPageFilterKey,
  validateUploadedVisualBytesAsync,
  validateVisualElementGeometry,
  VisualElementsService,
} from '../../core/services/visualElementsService';
import { envConfig } from '../../infrastructure/config/envConfig';
import {
  EXCLUDED_SNAPSHOT_STORES,
  IndexedDbBackupSnapshotProvider,
} from '../../infrastructure/data/IndexedDbBackupSnapshotProvider';
import type { IndexedDbDataStore } from '../../infrastructure/data/IndexedDbDataStore';
import { DATABASE_MIGRATIONS, STORE_NAMES } from '../../infrastructure/data/migrations';
import {
  BackupScheduler,
  WEEKLY_BACKUP_INTERVAL_MS,
} from '../../infrastructure/jobs/BackupScheduler';
import {
  canSeeAdminNavItem,
  findAdminRouteSpec,
} from '../../web/admin/adminNavConfig';
import { syncDisplayAndAgeDom } from '../../web/components/themes/ThemeSyncController';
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

interface ReactElementLike {
  type?: unknown;
  props?: Record<string, unknown>;
}

function isReactElementLike(node: unknown): node is ReactElementLike {
  return (
    typeof node === 'object' &&
    node !== null &&
    'type' in node &&
    'props' in node
  );
}

interface InspectedSvgTree {
  rootTag: string | null;
  rootProps: Record<string, unknown>;
  tags: string[];
  rawAttributeValues: string[];
  textNodes: string[];
}

function inspectReactTree(root: ReactNode): InspectedSvgTree {
  const result: InspectedSvgTree = {
    rootTag: null,
    rootProps: {},
    tags: [],
    rawAttributeValues: [],
    textNodes: [],
  };

  function walk(node: unknown, isRoot: boolean): void {
    if (node === null || node === undefined || typeof node === 'boolean') {
      return;
    }
    if (typeof node === 'string' || typeof node === 'number') {
      result.textNodes.push(String(node));
      return;
    }
    if (Array.isArray(node)) {
      for (const item of node) {
        walk(item, false);
      }
      return;
    }
    if (!isReactElementLike(node)) {
      return;
    }
    if (typeof node.type === 'function') {
      const fn = node.type as (props: Record<string, unknown>) => ReactNode;
      walk(fn(node.props ?? {}), isRoot);
      return;
    }
    const tag = typeof node.type === 'string' ? node.type : String(node.type);
    const props = node.props ?? {};
    if (isRoot && result.rootTag === null) {
      result.rootTag = tag;
      result.rootProps = props;
    }
    result.tags.push(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'children') {
        continue;
      }
      if (typeof v === 'string' || typeof v === 'number') {
        result.rawAttributeValues.push(`${k}=${String(v)}`);
      } else if (v && typeof v === 'object') {
        result.rawAttributeValues.push(`${k}=${JSON.stringify(v)}`);
      }
    }
    walk(props.children, false);
  }

  walk(root, true);
  return result;
}

function createMockRootElement(): HTMLElement {
  const attrs = new Map<string, string>();
  return {
    getAttribute: (name: string) => attrs.get(name) ?? null,
    setAttribute: (name: string, value: string) => {
      attrs.set(name, String(value));
    },
    hasAttribute: (name: string) => attrs.has(name),
    removeAttribute: (name: string) => {
      attrs.delete(name);
    },
  } as unknown as HTMLElement;
}

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => (map.has(key) ? map.get(key)! : null),
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, String(value));
    },
  };
}

function parsePx(value: string): number {
  const parsed = Number.parseFloat(value.replace(/px$/i, '').trim());
  return Number.isFinite(parsed) ? parsed : 0;
}

// Valid minimal Magic-Byte binary headers for PNG, WebP, and JPEG
const VALID_PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);
const VALID_WEBP_BYTES = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
]);
const VALID_JPEG_BYTES = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01,
]);

function makeTestVisualRecord(overrides: Partial<VisualElementRecord>): VisualElementRecord {
  return {
    id: 've_test_1',
    title: 'تست المان بصری',
    altText: '',
    mimeType: 'image/png',
    blob: new Blob([VALID_PNG_BYTES], { type: 'image/png' }),
    width: 128,
    height: 128,
    sizeBytes: VALID_PNG_BYTES.byteLength,
    displayMode: 'sticker',
    slot: 'mobile_drawer_bottom',
    anchor: 'end',
    sizePx: 120,
    maxHeightPx: 180,
    objectFit: 'contain',
    offsetX: 12,
    offsetY: 8,
    rotationDeg: 0,
    opacity: 1,
    animation: 'none',
    replaceDefaultIllustration: false,
    deviceScope: 'all',
    pageFilter: 'all_public',
    ageScope: 'all',
    colorThemeScope: 'all',
    isActive: true,
    sortOrder: 1,
    createdAt: '2026-08-15T10:00:00.000Z',
    updatedAt: '2026-08-15T10:00:00.000Z',
    ...overrides,
  };
}

export const stage48Tests: readonly UnitTestCase[] = [
  {
    id: 'stage48.displayPreferencesLifecycle',
    nameKey: 'tests.stage48.displayPreferencesLifecycle.name',
    descriptionKey: 'tests.stage48.displayPreferencesLifecycle.desc',
    run: async () => {
      const storage = createMemoryStorage();

      // 1. Fresh default must be light_warm / vazirmatn / md / autoAgeThemeEnabled: true
      const fresh = readDisplayPreferences(storage);
      assert(
        fresh.colorTheme === 'light_warm' &&
          fresh.fontFamily === 'vazirmatn' &&
          fresh.fontScale === 'md' &&
          fresh.autoAgeThemeEnabled === true,
        'Fresh display preferences must default to light_warm, vazirmatn, md, autoAgeThemeEnabled=true',
      );
      assert(COLOR_THEME_IDS.length === 3, 'Must expose strictly 3 color themes');
      assert(FONT_FAMILY_IDS.length === 3, 'Must expose strictly 3 font families');
      assert(FONT_SCALE_IDS.length === 4, 'Must expose strictly 4 font scales');
      assert(
        FONT_SCALE_FACTORS.sm === 0.92 &&
          FONT_SCALE_FACTORS.md === 1.0 &&
          FONT_SCALE_FACTORS.lg === 1.1 &&
          FONT_SCALE_FACTORS.xl === 1.2,
        'Font scale factors must match 0.92 / 1.00 / 1.10 / 1.20',
      );

      // 2. Write & read back all 3 themes, 3 fonts, 4 scales
      for (const colorTheme of COLOR_THEME_IDS) {
        for (const fontFamily of FONT_FAMILY_IDS) {
          for (const fontScale of FONT_SCALE_IDS) {
            writeDisplayPreferences(
              { colorTheme, fontFamily, fontScale, autoAgeThemeEnabled: false },
              storage,
            );
            const loaded = readDisplayPreferences(storage);
            assert(
              loaded.colorTheme === colorTheme &&
                loaded.fontFamily === fontFamily &&
                loaded.fontScale === fontScale &&
                loaded.autoAgeThemeEnabled === false,
              `Preferences round-trip failed for ${colorTheme}/${fontFamily}/${fontScale}`,
            );
          }
        }
      }

      // 3. Step font scale clamping
      assert(stepFontScale('sm', -1) === 'sm', 'stepFontScale must clamp at sm');
      assert(stepFontScale('sm', 1) === 'md', 'stepFontScale sm + 1 -> md');
      assert(stepFontScale('md', 1) === 'lg', 'stepFontScale md + 1 -> lg');
      assert(stepFontScale('lg', 1) === 'xl', 'stepFontScale lg + 1 -> xl');
      assert(stepFontScale('xl', 1) === 'xl', 'stepFontScale must clamp at xl');

      // 4. Legacy 'light' -> 'light_warm', 'dark' -> 'dark_navy' mapping
      assert(
        normalizeColorThemeId('light') === 'light_warm',
        'Legacy light must map to light_warm',
      );
      assert(normalizeColorThemeId('dark') === 'dark_navy', 'Legacy dark must map to dark_navy');
      assert(
        normalizeColorThemeId('dark_emerald') === 'dark_emerald',
        'dark_emerald must normalize to dark_emerald',
      );
      const legacyStorage = createMemoryStorage();
      legacyStorage.setItem('theme', 'dark');
      assert(
        readDisplayPreferences(legacyStorage).colorTheme === 'dark_navy',
        'Legacy localStorage "theme=dark" must migrate transparently to dark_navy',
      );

      // 5. Corrupted JSON tolerance (never throws)
      storage.setItem(DISPLAY_PREFERENCES_STORAGE_KEY, '{not-valid-json');
      const recovered = readDisplayPreferences(storage);
      assert(
        recovered.colorTheme === DEFAULT_DISPLAY_PREFERENCES.colorTheme &&
          recovered.fontFamily === DEFAULT_DISPLAY_PREFERENCES.fontFamily &&
          recovered.fontScale === DEFAULT_DISPLAY_PREFERENCES.fontScale,
        'Corrupted JSON in localStorage must recover safely to defaults',
      );

      // 6. Reset restores exact defaults
      writeDisplayPreferences(
        {
          colorTheme: 'dark_emerald',
          fontFamily: 'editorial',
          fontScale: 'xl',
          autoAgeThemeEnabled: false,
        },
        storage,
      );
      const reset = resetDisplayPreferences(storage);
      const afterReset = readDisplayPreferences(storage);
      assert(
        reset.colorTheme === 'light_warm' &&
          afterReset.colorTheme === 'light_warm' &&
          afterReset.fontFamily === 'vazirmatn' &&
          afterReset.fontScale === 'md' &&
          afterReset.autoAgeThemeEnabled === true,
        'resetDisplayPreferences must cleanly restore all defaults',
      );
    },
  },
  {
    id: 'stage48.wcagContrastAllThemesAndAges',
    nameKey: 'tests.stage48.wcagContrastAllThemesAndAges.name',
    descriptionKey: 'tests.stage48.wcagContrastAllThemesAndAges.desc',
    run: async () => {
      // 1. Exact preservation of legacy dark_navy tokens + required light_warm & dark_emerald hexes
      const navy = COLOR_THEME_PALETTES.dark_navy;
      assert(
        navy.bgPage === '#0F1226' &&
          navy.bgSurface === '#1A1F3D' &&
          navy.textPrimary === '#F2F4FF' &&
          navy.accent === '#6640F2',
        'dark_navy must preserve exact legacy dark navy-black palette values',
      );
      const warm = COLOR_THEME_PALETTES.light_warm;
      assert(
        warm.bgPage === '#ECECE6' &&
          warm.bgSurface === '#F7F7F3' &&
          warm.textPrimary === '#21251F' &&
          warm.accent === '#947438',
        'light_warm must match the exact Warm Bone-Sage & Bronze-Gold palette',
      );
      const emerald = COLOR_THEME_PALETTES.dark_emerald;
      assert(
        emerald.bgPage === '#09120E' &&
          emerald.bgSurface === '#13241D' &&
          emerald.textPrimary === '#EFF3EE' &&
          emerald.accent === '#E2C07D',
        'dark_emerald must match the exact Deep Emerald-Pine & Champagne-Gold palette',
      );

      // 2. WCAG 2.1 AA >= 4.5:1 for primary & secondary text across ALL 3 color themes
      for (const themeId of COLOR_THEME_IDS) {
        const p = COLOR_THEME_PALETTES[themeId];
        const onPage = calculateContrastRatio(p.textPrimary, p.bgPage);
        const onCard = calculateContrastRatio(p.textPrimary, p.bgSurface);
        const mutedOnCard = calculateContrastRatio(p.textSecondary, p.bgSurface);
        const hoverBtn = calculateContrastRatio(p.accentContrast, p.accentHover);
        assert(
          onPage >= 4.5,
          `WCAG AA failed for color theme ${themeId} textPrimary/bgPage (${onPage}:1)`,
        );
        assert(
          onCard >= 4.5,
          `WCAG AA failed for color theme ${themeId} textPrimary/bgSurface (${onCard}:1)`,
        );
        assert(
          mutedOnCard >= 4.5,
          `WCAG AA failed for color theme ${themeId} textSecondary/bgSurface (${mutedOnCard}:1)`,
        );
        assert(
          hoverBtn >= 4.5,
          `WCAG AA failed for color theme ${themeId} accentContrast/accentHover (${hoverBtn}:1)`,
        );
      }

      // 3. WCAG 2.1 AA >= 4.5:1 & token completeness across ALL 4 age visual environments
      assert(
        AGE_VISUAL_THEMES.length === 4,
        'AGE_VISUAL_THEMES must have strictly 4 states (default, child, teen, youth)',
      );
      for (const theme of AGE_VISUAL_THEMES) {
        const tokens = AGE_THEME_TOKENS[theme];
        for (const key of REQUIRED_AGE_THEME_TOKEN_KEYS) {
          assert(
            typeof tokens[key] === 'string' && tokens[key].trim().length > 0,
            `Required token "${key}" missing in age theme "${theme}"`,
          );
        }
        const primaryOnPage = calculateContrastRatio(tokens.textPrimary, tokens.bgPage);
        const primaryOnSurface = calculateContrastRatio(tokens.textPrimary, tokens.bgSurface);
        const secondaryOnSurface = calculateContrastRatio(tokens.textSecondary, tokens.bgSurface);
        assert(
          primaryOnPage >= 4.5 && primaryOnSurface >= 4.5 && secondaryOnSurface >= 4.5,
          `WCAG AA failed for age theme "${theme}" (page=${primaryOnPage}, card=${primaryOnSurface}, muted=${secondaryOnSurface})`,
        );
      }
      assert(
        parsePx(AGE_THEME_TOKENS.child.touchMin) >= 48 &&
          parsePx(AGE_THEME_TOKENS.teen.touchMin) >= 44 &&
          parsePx(AGE_THEME_TOKENS.child.radiusCard) > parsePx(AGE_THEME_TOKENS.youth.radiusCard),
        'Age theme ergonomic hierarchy (child touch >=48px, softer radius than youth) must hold',
      );
    },
  },
  {
    id: 'stage48.ageThemeResolverAndDomSync',
    nameKey: 'tests.stage48.ageThemeResolverAndDomSync.name',
    descriptionKey: 'tests.stage48.ageThemeResolverAndDomSync.desc',
    run: async () => {
      // 1. Resolver matrix (single, multi, adult->youth, detail fallback, non-public isolation, opt-out)
      assert(
        resolveAgeVisualTheme({
          routeScope: 'public',
          autoAgeThemeEnabled: true,
          selectedFilterAgeKeys: ['child'],
        }) === 'child',
        'Single child filter must resolve to child',
      );
      assert(
        resolveAgeVisualTheme({
          routeScope: 'public',
          autoAgeThemeEnabled: true,
          selectedFilterAgeKeys: ['adult'],
        }) === 'youth',
        'Legacy adult filter must normalize to youth',
      );
      assert(
        resolveAgeVisualTheme({
          routeScope: 'public',
          autoAgeThemeEnabled: true,
          selectedFilterAgeKeys: ['child', 'teen'],
        }) === 'default',
        'Multi-age selection must resolve to default',
      );
      assert(
        resolveAgeVisualTheme({
          routeScope: 'public',
          autoAgeThemeEnabled: true,
          selectedFilterAgeKeys: [],
          detailContentAgeKeys: ['teen'],
        }) === 'teen',
        'Single-age detail fallback must resolve to teen',
      );
      for (const nonPublic of ['admin', 'health', 'setup', 'auth'] as const) {
        assert(
          resolveAgeVisualTheme({
            routeScope: nonPublic,
            autoAgeThemeEnabled: true,
            selectedFilterAgeKeys: ['child'],
            detailContentAgeKeys: ['child'],
          }) === 'default',
          `Non-public scope "${nonPublic}" must ALWAYS resolve to default`,
        );
      }
      assert(
        resolveAgeVisualTheme({
          routeScope: 'public',
          autoAgeThemeEnabled: false,
          selectedFilterAgeKeys: ['child'],
        }) === 'default',
        'User opt-out must ALWAYS resolve to default',
      );
      assert(
        resolveAgeThemeRouteScope('#/admin/settings') === 'admin' &&
          resolveAgeThemeRouteScope('#/health') === 'health' &&
          resolveAgeThemeRouteScope('#/content') === 'public',
        'Route scope classifier must distinguish admin/health/public accurately',
      );

      // 2. Synchronous 4-attribute DOM sync on isolated mock root (Node & Browser safe)
      const mockRoot = createMockRootElement();
      const combos: Array<{
        colorTheme: ColorThemeId;
        fontFamily: FontFamilyId;
        fontScale: FontScaleId;
        ageTheme: AgeVisualTheme;
      }> = [
        { colorTheme: 'light_warm', fontFamily: 'vazirmatn', fontScale: 'md', ageTheme: 'child' },
        { colorTheme: 'dark_navy', fontFamily: 'editorial', fontScale: 'lg', ageTheme: 'teen' },
        { colorTheme: 'dark_emerald', fontFamily: 'system', fontScale: 'xl', ageTheme: 'youth' },
        { colorTheme: 'light_warm', fontFamily: 'vazirmatn', fontScale: 'sm', ageTheme: 'default' },
      ];
      for (const combo of combos) {
        syncDisplayAndAgeDom(combo, mockRoot);
        assert(
          mockRoot.getAttribute('data-color-theme') === combo.colorTheme &&
            mockRoot.getAttribute('data-font-family') === combo.fontFamily &&
            mockRoot.getAttribute('data-font-scale') === combo.fontScale &&
            mockRoot.getAttribute('data-age-theme') === combo.ageTheme,
          `syncDisplayAndAgeDom failed for ${JSON.stringify(combo)}`,
        );
      }
    },
  },
  {
    id: 'stage48.lazySvgModulesAndStorybookSafety',
    nameKey: 'tests.stage48.lazySvgModulesAndStorybookSafety.name',
    descriptionKey: 'tests.stage48.lazySvgModulesAndStorybookSafety.desc',
    run: async () => {
      const [childMod, teenMod, youthMod] = await Promise.all([
        import('../../web/components/themes/illustrations/ChildThemeVisuals'),
        import('../../web/components/themes/illustrations/TeenThemeVisuals'),
        import('../../web/components/themes/illustrations/YouthThemeVisuals'),
      ]);

      const components = [
        { name: 'ChildThemeVisuals', Component: childMod.default },
        { name: 'ChildCardCornerBadge', Component: childMod.ChildCardCornerBadge },
        { name: 'TeenThemeVisuals', Component: teenMod.default },
        { name: 'YouthThemeVisuals', Component: youthMod.default },
      ] as const;

      for (const { name, Component } of components) {
        assert(typeof Component === 'function', `${name} must export a React component`);
        const tree = inspectReactTree(Component({ className: 'stage48-svg-test' }));
        assert(tree.rootTag === 'svg', `${name} root must be <svg>`);
        assert(
          tree.rootProps['aria-hidden'] === true || tree.rootProps['aria-hidden'] === 'true',
          `${name} must set aria-hidden="true"`,
        );
        assert(
          tree.rootProps.focusable === 'false' || tree.rootProps.focusable === false,
          `${name} must set focusable="false"`,
        );
        const lowerTags = tree.tags.map((tag) => tag.toLowerCase());
        assert(!lowerTags.includes('script'), `${name} must NEVER contain <script>`);
        assert(!lowerTags.includes('foreignobject'), `${name} must NEVER contain <foreignObject>`);
        const allText = [...tree.rawAttributeValues, ...tree.textNodes].join(' ');
        assert(!/https?:\/\//i.test(allText), `${name} must contain ZERO external http/https URLs`);
        assert(!/javascript:/i.test(allText), `${name} must contain ZERO javascript: URLs`);
      }

      // Confirm upgraded Paper-cut Storybook ChildThemeVisuals has rich multi-layered vector artwork
      const childTree = inspectReactTree(childMod.default({}));
      assert(
        childTree.tags.includes('defs') && childTree.tags.length >= 25,
        'Upgraded ChildThemeVisuals must contain rich multi-layered Paper-cut Storybook SVG shapes',
      );
    },
  },
  {
    id: 'stage48.magicBytesAndQuotaSecurity',
    nameKey: 'tests.stage48.magicBytesAndQuotaSecurity.name',
    descriptionKey: 'tests.stage48.magicBytesAndQuotaSecurity.desc',
    run: async () => {
      // 1. Valid Magic Bytes accepted
      assert(detectImageMimeFromMagicBytes(VALID_PNG_BYTES) === 'image/png', 'Valid PNG accepted');
      assert(detectImageMimeFromMagicBytes(VALID_WEBP_BYTES) === 'image/webp', 'Valid WebP accepted');
      assert(detectImageMimeFromMagicBytes(VALID_JPEG_BYTES) === 'image/jpeg', 'Valid JPEG accepted');

      const pngOk = await validateUploadedVisualBytesAsync({
        bytes: VALID_PNG_BYTES,
        fileName: 'mascot.png',
        claimedMimeType: 'image/png',
      });
      assert(pngOk.ok && pngOk.detectedMimeType === 'image/png', 'Valid PNG validation must pass');

      // 2. Spoofed SVG (named .png and claimed image/png!) MUST be rejected
      const svgPayload = new TextEncoder().encode(
        '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
      );
      const spoofedSvg = await validateUploadedVisualBytesAsync({
        bytes: svgPayload,
        fileName: 'innocent.png',
        claimedMimeType: 'image/png',
      });
      assert(
        !spoofedSvg.ok && spoofedSvg.errorCode === 'SVG_FORBIDDEN',
        `Spoofed SVG must be strictly rejected with SVG_FORBIDDEN, got ${JSON.stringify(spoofedSvg)}`,
      );

      // 3. Random/non-image bytes rejected with INVALID_MAGIC_BYTES
      const randomBytes = new Uint8Array(64).fill(0x41);
      const invalidMagic = await validateUploadedVisualBytesAsync({
        bytes: randomBytes,
        fileName: 'fake.png',
        claimedMimeType: 'image/png',
      });
      assert(
        !invalidMagic.ok && invalidMagic.errorCode === 'INVALID_MAGIC_BYTES',
        'Non-image binary bytes must fail with INVALID_MAGIC_BYTES',
      );

      // 4. File > 3MB rejected with FILE_TOO_LARGE
      const oversized = new Uint8Array(VISUAL_ELEMENT_LIMITS.MAX_RAW_FILE_BYTES + 16);
      oversized.set(VALID_PNG_BYTES, 0);
      const tooLarge = await validateUploadedVisualBytesAsync({
        bytes: oversized,
        fileName: 'huge.png',
        claimedMimeType: 'image/png',
      });
      assert(
        !tooLarge.ok && tooLarge.errorCode === 'FILE_TOO_LARGE',
        'File exceeding 3MB must fail with FILE_TOO_LARGE',
      );

      // 5. Geometry bounds validation
      const baseForm = buildDefaultVisualElementForm('mobile_drawer_bottom');
      assert(validateVisualElementGeometry(baseForm).ok, 'Default form geometry must be valid');
      assert(
        validateVisualElementGeometry({ ...baseForm, sizePx: 10 }).errorCode === 'INVALID_SIZE_PX',
        'sizePx < 32 must be rejected',
      );
      assert(
        validateVisualElementGeometry({ ...baseForm, rotationDeg: 45 }).errorCode ===
          'INVALID_ROTATION',
        'rotationDeg outside -15..+15 must be rejected',
      );
      assert(
        validateVisualElementGeometry({ ...baseForm, opacity: 0.05 }).errorCode ===
          'INVALID_OPACITY',
        'opacity < 0.2 must be rejected',
      );

      // 6. 40-item quota guard enforced by VisualElementsService
      const seeded40 = Array.from({ length: VISUAL_ELEMENT_LIMITS.MAX_COUNT }, (_, idx) =>
        makeTestVisualRecord({ id: `ve_quota_${idx}`, sortOrder: idx + 1 }),
      );
      const mockRepo = {
        getAllAsync: async () => seeded40,
        getByIdAsync: async () => null,
        saveAsync: async (r: VisualElementRecord) => r,
        deleteAsync: async () => undefined,
        clearAsync: async () => undefined,
      };
      const mockPolicy = {
        authorizeAnyPermission: async () => ({ allowed: true, statusCode: 200 }),
      };
      const service = new VisualElementsService({
        repository: mockRepo,
        policyService: mockPolicy as never,
        clock: {
          now: () => new Date('2026-08-15T10:00:00.000Z'),
          nowUtcIso: () => '2026-08-15T10:00:00.000Z',
          nowJalali: () => '1405/05/24 10:00',
          toJalali: () => '1405/05/24 10:00',
        },
        logger: { info: () => undefined, warn: () => undefined, error: () => undefined } as never,
      });
      const quotaRes = await service.createElementAsync(
        { id: 1, isActive: true } as never,
        { ...baseForm, title: 'المان چهل و یکم' },
        { bytes: VALID_PNG_BYTES, fileName: 'extra.png', claimedMimeType: 'image/png' },
      );
      assert(
        !quotaRes.ok && quotaRes.errorCode === 'QUOTA_COUNT_EXCEEDED',
        `41st element must fail with QUOTA_COUNT_EXCEEDED, got ${JSON.stringify(quotaRes)}`,
      );
    },
  },
  {
    id: 'stage48.visualSlotsTargetingMatrix',
    nameKey: 'tests.stage48.visualSlotsTargetingMatrix.name',
    descriptionKey: 'tests.stage48.visualSlotsTargetingMatrix.desc',
    run: async () => {
      assert(
        ALL_VISUAL_PLACEMENT_SLOTS.length === 11,
        `Must define strictly 11 visual placement slots, got ${ALL_VISUAL_PLACEMENT_SLOTS.length}`,
      );

      const mobileChildDrawer = makeTestVisualRecord({
        id: 've_drawer_child',
        slot: 'mobile_drawer_bottom',
        deviceScope: 'mobile_only',
        ageScope: 'child',
        colorThemeScope: 'all',
      });
      const bankFloatingDark = makeTestVisualRecord({
        id: 've_float_bank_dark',
        slot: 'viewport_floating_corner',
        deviceScope: 'all',
        pageFilter: 'content_bank',
        ageScope: 'all',
        colorThemeScope: 'dark_only',
      });
      const homeLightBanner = makeTestVisualRecord({
        id: 've_home_light',
        slot: 'home_hero',
        displayMode: 'banner',
        colorThemeScope: 'light_only',
      });
      const allElements = [mobileChildDrawer, bankFloatingDark, homeLightBanner];

      // 1. Mobile child drawer matches ONLY on mobile + child + public
      assert(
        getMatchingVisualElements(allElements, {
          routeScope: 'public',
          slot: 'mobile_drawer_bottom',
          pageFilter: 'home',
          viewportWidth: 390,
          activeAgeTheme: 'child',
          isDarkTheme: false,
        }).length === 1,
        'mobile_drawer_bottom + mobile_only + child must match mobile child view',
      );
      assert(
        getMatchingVisualElements(allElements, {
          routeScope: 'public',
          slot: 'mobile_drawer_bottom',
          pageFilter: 'home',
          viewportWidth: 1280,
          activeAgeTheme: 'child',
          isDarkTheme: false,
        }).length === 0,
        'mobile_only element must NOT render on desktop viewport',
      );
      assert(
        getMatchingVisualElements(allElements, {
          routeScope: 'public',
          slot: 'mobile_drawer_bottom',
          pageFilter: 'home',
          viewportWidth: 390,
          activeAgeTheme: 'youth',
          isDarkTheme: false,
        }).length === 0,
        'child-scoped element must NOT render when youth age theme is active',
      );

      // 2. Floating corner scoped to content_bank + dark_only
      assert(
        resolvePublicPageFilterKey('#/content') === 'content_bank' &&
          resolvePublicPageFilterKey('#/') === 'home' &&
          resolvePublicPageFilterKey('#/books/sample') === 'content_detail' &&
          resolvePublicPageFilterKey('#/films') === 'portals',
        'resolvePublicPageFilterKey must accurately classify public routes',
      );
      assert(
        getMatchingVisualElements(allElements, {
          routeScope: 'public',
          slot: 'viewport_floating_corner',
          pageFilter: 'content_bank',
          viewportWidth: 1280,
          activeAgeTheme: 'default',
          isDarkTheme: true,
        }).length === 1,
        'content_bank + dark_only floating corner must match dark Content Bank',
      );
      assert(
        getMatchingVisualElements(allElements, {
          routeScope: 'public',
          slot: 'viewport_floating_corner',
          pageFilter: 'home',
          viewportWidth: 1280,
          activeAgeTheme: 'default',
          isDarkTheme: true,
        }).length === 0,
        'content_bank scoped floating corner must NOT render on Home page',
      );
      assert(
        getMatchingVisualElements(allElements, {
          routeScope: 'public',
          slot: 'viewport_floating_corner',
          pageFilter: 'content_bank',
          viewportWidth: 1280,
          activeAgeTheme: 'default',
          isDarkTheme: false,
        }).length === 0,
        'dark_only element must NOT render on light_warm theme',
      );

      // 3. Strict non-public isolation (admin, health, setup, auth NEVER render public visuals)
      for (const nonPublic of ['admin', 'health', 'setup', 'auth'] as const) {
        assert(
          getMatchingVisualElements(allElements, {
            routeScope: nonPublic,
            slot: 'home_hero',
            pageFilter: 'home',
            viewportWidth: 1280,
            activeAgeTheme: 'default',
            isDarkTheme: false,
          }).length === 0,
          `Public visual elements must NEVER render in non-public scope "${nonPublic}"`,
        );
      }

      // 4. light_only vs dark_only check
      assert(
        getMatchingVisualElements(allElements, {
          routeScope: 'public',
          slot: 'home_hero',
          pageFilter: 'home',
          viewportWidth: 1280,
          activeAgeTheme: 'default',
          isDarkTheme: false,
        }).length === 1 &&
          getMatchingVisualElements(allElements, {
            routeScope: 'public',
            slot: 'home_hero',
            pageFilter: 'home',
            viewportWidth: 1280,
            activeAgeTheme: 'default',
            isDarkTheme: true,
          }).length === 0,
        'light_only element must render only in light theme and hide in dark themes',
      );
    },
  },
  {
    id: 'stage48.backupBlobRoundTripAndBackwardRestore',
    nameKey: 'tests.stage48.backupBlobRoundTripAndBackwardRestore.name',
    descriptionKey: 'tests.stage48.backupBlobRoundTripAndBackwardRestore.desc',
    run: async () => {
      assert(
        !EXCLUDED_SNAPSHOT_STORES.has(STORE_NAMES.VISUAL_ELEMENTS),
        'visualElements MUST be included in .bak backups (not excluded)',
      );
      assert(
        EXCLUDED_SNAPSHOT_STORES.has(STORE_NAMES.OTP_CHALLENGES),
        'otpChallenges must remain excluded from .bak snapshots',
      );

      const originalRecord = makeTestVisualRecord({
        id: 've_backup_roundtrip',
        title: 'شخصیت تست بکاپ',
        slot: 'mobile_drawer_bottom',
        blob: new Blob([VALID_PNG_BYTES], { type: 'image/png' }),
        mimeType: 'image/png',
        sizeBytes: VALID_PNG_BYTES.byteLength,
      });

      const backingTables = new Map<string, unknown[]>([
        [STORE_NAMES.USERS, [{ id: 1, role: 'SuperAdmin' }]],
        [STORE_NAMES.VISUAL_ELEMENTS, [originalRecord]],
      ]);

      const mockStore = {
        getMetadata: () => ({
          databaseName: 'MerajAndisheh_RestoreTestDB',
          databaseVersion: 35,
          metaStoreName: 'meta',
        }),
        getObjectStoreNames: async () => ['meta', STORE_NAMES.USERS, STORE_NAMES.VISUAL_ELEMENTS],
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

      const provider = new IndexedDbBackupSnapshotProvider(mockStore);
      const exported = await provider.exportFullSnapshotAsync();

      const exportedRows = exported.tables[STORE_NAMES.VISUAL_ELEMENTS] as Array<
        Record<string, unknown>
      >;
      assert(
        Array.isArray(exportedRows) && exportedRows.length === 1,
        'Exported .bak must contain visualElements array',
      );
      assert(
        typeof exportedRows[0].blobBase64 === 'string' &&
          (exportedRows[0].blobBase64 as string).length > 8 &&
          !('blob' in exportedRows[0]),
        'Exported visualElements row must serialize Blob to non-empty blobBase64 string for SHA-256 coverage',
      );

      // Clear and restore from serialized snapshot
      backingTables.set(STORE_NAMES.USERS, []);
      backingTables.set(STORE_NAMES.VISUAL_ELEMENTS, []);
      const snapshot: BackupSnapshotFile = {
        formatVersion: 1,
        appName: 'MerajAndisheh',
        databaseVersion: 35,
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
        checksumSha256: 'stage48-blob-roundtrip-checksum',
      };

      const restored = await provider.restoreIntoPrimaryDatabaseAsync(snapshot);
      assert(restored.ok && restored.errors.length === 0, 'Blob round-trip restore must succeed');
      const restoredRows = (backingTables.get(STORE_NAMES.VISUAL_ELEMENTS) ??
        []) as VisualElementRecord[];
      assert(restoredRows.length === 1, 'Restored visualElements must contain 1 record');
      assert(
        restoredRows[0].blob instanceof Blob &&
          restoredRows[0].blob.type === 'image/png' &&
          restoredRows[0].blob.size === VALID_PNG_BYTES.byteLength,
        'Restored visualElements record must reconstruct exact Blob type and byte size',
      );
      const restoredBytes = new Uint8Array(await restoredRows[0].blob.arrayBuffer());
      for (let i = 0; i < VALID_PNG_BYTES.length; i += 1) {
        assert(
          restoredBytes[i] === VALID_PNG_BYTES[i],
          `Restored Blob byte mismatch at offset ${i}`,
        );
      }

      // Backward-compatible restore of pre-Stage-48 .bak lacking visualElements table
      const legacySnapshot: BackupSnapshotFile = {
        ...snapshot,
        databaseVersion: 34,
        tables: { [STORE_NAMES.USERS]: [{ id: 1, role: 'SuperAdmin' }] },
      };
      const legacyRestore = await provider.restoreIntoPrimaryDatabaseAsync(legacySnapshot);
      assert(
        legacyRestore.ok &&
          legacyRestore.errors.length === 0 &&
          (backingTables.get(STORE_NAMES.VISUAL_ELEMENTS)?.length ?? 0) === 0,
        'Pre-Stage-48 .bak without visualElements must restore cleanly with empty visualElements store',
      );
    },
  },
  {
    id: 'stage48.guardrailsCspDeepReadingAndRegistry',
    nameKey: 'tests.stage48.guardrailsCspDeepReadingAndRegistry.name',
    descriptionKey: 'tests.stage48.guardrailsCspDeepReadingAndRegistry.desc',
    run: async () => {
      // 1. DB_VERSION = 35 and Stage 48 migration verified
      assert(envConfig.stageNumber === 48, `stageNumber must be 48, got ${envConfig.stageNumber}`);
      assert(envConfig.totalStages === 48, `totalStages must be 48, got ${envConfig.totalStages}`);
      assert(
        envConfig.databaseVersion === 35,
        `databaseVersion must be 35, got ${envConfig.databaseVersion}`,
      );
      const maxMigrationVersion = Math.max(...DATABASE_MIGRATIONS.map((m) => m.version));
      assert(
        maxMigrationVersion === 35 && STORE_NAMES.VISUAL_ELEMENTS === 'visualElements',
        `DATABASE_MIGRATIONS max version must be 35 with visualElements store, got ${maxMigrationVersion}`,
      );

      // 2. CSP validation passes (with blob: img-src for Visual Elements ObjectURLs)
      const cspCheck = validateCspPolicy(
        "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob: data: https:; font-src 'self' data:; connect-src 'self' blob: data: https:; frame-src 'self' blob: https://www.aparat.com https://aparat.com; object-src 'self' blob:; base-uri 'self'",
      );
      assert(cspCheck.isValid, 'CSP policy must pass validateCspPolicy');

      // 3. Immutable Guardrails (Stage 6/9/30/38/43)
      assert(FEATURE_FLAG_KEYS.length === 7, 'FEATURE_FLAG_KEYS must remain strictly length 7');
      assert(ALL_PERMISSION_KEYS.length === 10, 'ALL_PERMISSION_KEYS must remain strictly length 10');
      assert(
        ContentStatus.Draft === 1 && ContentStatus.Published === 2 && ContentStatus.Archived === 3,
        'ContentStatus must remain strictly 3-state',
      );
      assert(
        CANONICAL_AGE_GROUP_KEYS.length === 3 &&
          normalizeToCanonicalAgeKey('adult') === 'youth' &&
          normalizeAgeFilterKeys(['adult', 'child']).join(',') === 'youth,child',
        'Stage 43 3-canonical-age-group contract & adult->youth mapping must hold',
      );
      assert(AUTO_AGE_THEME_STORAGE_KEY.length > 0, 'Auto age theme storage key must exist');

      // 4. Browser-only DOM/CSS checks (Stage 35 Deep Reading, Stage 43 zero header age switcher, zero data:image/svg+xml)
      if (typeof document !== 'undefined' && document.styleSheets) {
        const cssTexts: string[] = [];
        for (let i = 0; i < document.styleSheets.length; i += 1) {
          try {
            const rules = document.styleSheets[i].cssRules;
            for (let j = 0; j < rules.length; j += 1) {
              cssTexts.push(rules[j].cssText);
            }
          } catch {
            // Ignore cross-origin sheets
          }
        }
        const combinedCss = cssTexts.join('\n');
        if (combinedCss.length > 0) {
          assert(
            combinedCss.includes('data-color-theme') &&
              combinedCss.includes('data-age-theme') &&
              combinedCss.includes('data-deep-reading') &&
              combinedCss.includes('prefers-reduced-motion') &&
              combinedCss.includes('@media print'),
            'Loaded CSS must enforce data-color-theme, data-age-theme, Stage 35 data-deep-reading, prefers-reduced-motion & @media print',
          );
          assert(
            !/data:image\/svg\+xml/i.test(combinedCss),
            'Loaded CSS must contain ZERO data:image/svg+xml URLs',
          );
        }
        const header = document.querySelector('header');
        if (header) {
          assert(
            !header.innerHTML.includes('data-age-switcher') &&
              !header.innerHTML.includes('age-role-switcher'),
            'Header must NEVER contain an age/role switcher (Stage 43 invariant)',
          );
        }
      }

      // 5. Stage 30 intentionally omitted key in en.ts + zero FA overlap + 1-to-1 Stage 48 EN parity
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

      const stage48Keys = [
        ...Object.keys(faPublicResources).filter(
          (k) => k.startsWith('theme48.') || k.startsWith('display48.'),
        ),
        ...Object.keys(faAdminResources).filter((k) => k.startsWith('admin.visualElements.')),
        ...Object.keys(faHealthTestsResources).filter(
          (k) => k === 'health.card.tests.stage48Option' || k.startsWith('tests.stage48.'),
        ),
      ];
      assert(stage48Keys.length >= 110, `Expected >= 110 Stage 48 i18n keys, got ${stage48Keys.length}`);
      for (const key of stage48Keys) {
        assert(
          Object.prototype.hasOwnProperty.call(enResources, key),
          `Missing Stage 48 English translation key in en.ts: ${key}`,
        );
      }

      // 6. Stage 48 registered lazily in STAGE_TEST_LOADERS
      const stage48Loader = STAGE_TEST_LOADERS.find(
        (entry) => entry.labelKey === 'health.card.tests.stage48Option',
      );
      assert(
        Boolean(stage48Loader) && typeof stage48Loader?.load === 'function',
        'Stage 48 must be lazily registered in STAGE_TEST_LOADERS',
      );
    },
  },
  {
    id: 'stage48.qaPolishPackRegressions',
    nameKey: 'tests.stage48.qaPolishPackRegressions.name',
    descriptionKey: 'tests.stage48.qaPolishPackRegressions.desc',
    run: async () => {
      // 1. Fix 4: Films portal accepts both 'Film' and 'Video' formats
      assert(
        isFilmPortalFormat('Film') &&
          isFilmPortalFormat('Video') &&
          !isFilmPortalFormat('Book') &&
          !isFilmPortalFormat('Audio'),
        'isFilmPortalFormat must accept Film and Video while rejecting Book and Audio',
      );

      // 2. Fix 7: ContentFormat vs Main/Preview/Attachment file compatibility + PublishValidator
      const filmPdfMain = validateFileCompatibilityWithContentFormat(
        'Film',
        ContentFileKind.Main,
        'guide.pdf',
      );
      assert(
        !filmPdfMain.isValid && filmPdfMain.errorCode === 'FORMAT_FILE_MISMATCH',
        'Uploading a PDF as Main file for Film format must be rejected',
      );
      const filmPdfAttachment = validateFileCompatibilityWithContentFormat(
        'Film',
        ContentFileKind.Attachment,
        'guide.pdf',
      );
      assert(
        filmPdfAttachment.isValid,
        'Uploading a PDF as Attachment for Film format must remain allowed',
      );
      const filmMp4Main = validateFileCompatibilityWithContentFormat(
        'Film',
        ContentFileKind.Main,
        'episode1.mp4',
      );
      assert(filmMp4Main.isValid, 'Uploading MP4 as Main file for Film format must pass');

      const bookMp4Main = validateFileCompatibilityWithContentFormat(
        'Book',
        ContentFileKind.Main,
        'trailer.mp4',
      );
      assert(
        !bookMp4Main.isValid && bookMp4Main.errorCode === 'FORMAT_FILE_MISMATCH',
        'Uploading MP4 as Main file for Book format must be rejected',
      );
      const bookEpubMain = validateFileCompatibilityWithContentFormat(
        'Book',
        ContentFileKind.Main,
        'story.epub',
      );
      assert(bookEpubMain.isValid, 'Uploading EPUB as Main file for Book format must pass');

      const audioPdfMain = validateFileCompatibilityWithContentFormat(
        'Audio',
        ContentFileKind.Main,
        'slides.pdf',
      );
      assert(
        !audioPdfMain.isValid,
        'Uploading PDF as Main file for Audio format must be rejected',
      );

      const filmAccept = getAcceptAttributeForContentFormat('Film', ContentFileKind.Main);
      assert(
        filmAccept.includes('.mp4') && !filmAccept.includes('.pdf'),
        `Film Main accept attribute must include .mp4 and exclude .pdf, got: ${filmAccept}`,
      );

      const publishMismatch = validateForPublish({
        item: {
          title: 'فیلم تستی',
          summary: 'خلاصه فیلم تستی',
          body: '',
          thumbnailKey: 'thumb.jpg',
          format: 'Film',
        },
        topicIds: [1],
        sources: [{ title: 'منبع معتبر', url: 'https://example.org' }],
        files: [
          {
            kind: ContentFileKind.Main,
            storageType: FileStorageType.Local,
            storageKey: 'uploads/manual.pdf',
            originalFileName: 'manual.pdf',
            externalUrl: null,
          },
        ],
      });
      assert(
        !publishMismatch.isValid &&
          publishMismatch.errors.some((e) => e.code === 'MAIN_FILE_FORMAT_MISMATCH'),
        'validateForPublish must block publishing a Film whose Local Main file is a PDF',
      );

      const publishValidFilm = validateForPublish({
        item: {
          title: 'فیلم تستی',
          summary: 'خلاصه فیلم تستی',
          body: '',
          thumbnailKey: 'thumb.jpg',
          format: 'Film',
        },
        topicIds: [1],
        sources: [{ title: 'منبع معتبر', url: 'https://example.org' }],
        files: [
          {
            kind: ContentFileKind.Main,
            storageType: FileStorageType.Local,
            storageKey: 'uploads/film.mp4',
            originalFileName: 'film.mp4',
            externalUrl: null,
          },
          {
            kind: ContentFileKind.Attachment,
            storageType: FileStorageType.Local,
            storageKey: 'uploads/guide.pdf',
            originalFileName: 'guide.pdf',
            externalUrl: null,
          },
        ],
      });
      assert(
        publishValidFilm.isValid,
        'validateForPublish must allow publishing a Film with Main MP4 and Attachment PDF',
      );

      // 3. Fix 8: English & Persian i18n completeness for public UI + omitted Stage 30 key intact
      assert(
        enResources['catalog.filters.ageGroup'] === 'Age Group' &&
          typeof faPublicResources['catalog.filters.ageGroup'] === 'string' &&
          faPublicResources['catalog.filters.ageGroup'].length > 0,
        'catalog.filters.ageGroup must exist in both English and Persian resources',
      );
      const requiredQaEnKeys = [
        'megaMenu.title',
        'home.slider.nextAria',
        'home.shelf.scrollNextAria',
        'films.portal.title',
        'books.portal.title',
        'books.portal.uncategorizedTitle',
        'games.portal.subtitle',
        'portals.ageFilter.hiddenNotice',
        'publish.error.mainFileFormatMismatch',
        'admin.collections.quickPublishButton',
      ] as const;
      for (const key of requiredQaEnKeys) {
        const value = enResources[key];
        assert(
          typeof value === 'string' && value.trim().length > 0,
          `Missing QA Polish English translation key: ${key}`,
        );
      }
      assert(
        !Object.prototype.hasOwnProperty.call(enResources, 'health.card.logs.title'),
        'health.card.logs.title must remain omitted in en.ts',
      );

      // 4. Fix 9: Deterministic BackupScheduler nextRunAtIso across reload/time drift
      const lastBackupIso = '2026-08-10T10:00:00.000Z';
      const expectedNextIso = new Date(
        new Date(lastBackupIso).getTime() + WEEKLY_BACKUP_INTERVAL_MS,
      ).toISOString();
      const mockLogRepo = {
        listBackupLogsAsync: async () => [
          {
            id: 1,
            startedAt: lastBackupIso,
            completedAt: lastBackupIso,
            kind: 'Scheduled',
            status: 'Succeeded',
            filePath: 'backup-1.bak',
            sizeBytes: 1024,
            checksumSha256: 'a'.repeat(64),
            isRetained: true,
          },
        ],
      };
      const mockBackupSvc = {
        runBackupAsync: async () => ({ ok: true }),
      };

      const makeClock = (iso: string) => ({
        now: () => new Date(iso),
        nowUtcIso: () => iso,
        nowJalali: () => '1405/05/21 10:00',
        toJalali: () => '1405/05/21 10:00',
      });

      const sched1 = new BackupScheduler({
        backupService: mockBackupSvc as never,
        backupLogRepository: mockLogRepo as never,
        clock: makeClock('2026-08-12T10:00:00.000Z'),
        intervalMs: WEEKLY_BACKUP_INTERVAL_MS,
      });
      const sched2 = new BackupScheduler({
        backupService: mockBackupSvc as never,
        backupLogRepository: mockLogRepo as never,
        clock: makeClock('2026-08-13T18:30:00.000Z'),
        intervalMs: WEEKLY_BACKUP_INTERVAL_MS,
      });
      await sched1.tickAsync();
      await sched2.tickAsync();
      const status1 = sched1.getState();
      const status2 = sched2.getState();
      assert(
        status1.nextRunAtIso === expectedNextIso && status2.nextRunAtIso === expectedNextIso,
        `BackupScheduler nextRunAtIso must remain deterministic (${expectedNextIso}), got ${status1.nextRunAtIso} and ${status2.nextRunAtIso}`,
      );
    },
  },
  {
    id: 'stage48.uxPack1Regressions',
    nameKey: 'tests.stage48.uxPack1Regressions.name',
    descriptionKey: 'tests.stage48.uxPack1Regressions.desc',
    run: async () => {
      // 1. DB_VERSION must remain untouched at 35
      assert(
        envConfig.databaseVersion === 35,
        `UX Pack 1 must NOT bump DB_VERSION (expected 35, got ${envConfig.databaseVersion})`,
      );

      // 2. Unified display labels & immutable Stage 30 / Stage 38 guardrails
      const sampleAgeGroups: AgeGroup[] = [
        {
          id: 1,
          key: 'child',
          name: 'کودک',
          minAge: 4,
          maxAge: 9,
          themeKey: 'playful',
          sortOrder: 1,
          isActive: true,
        },
        {
          id: 2,
          key: 'teen',
          name: 'نوجوان',
          minAge: 10,
          maxAge: 15,
          themeKey: 'modern',
          sortOrder: 2,
          isActive: true,
        },
        {
          id: 3,
          key: 'youth',
          name: 'جوان',
          minAge: 16,
          maxAge: null,
          themeKey: 'editorial',
          sortOrder: 3,
          isActive: true,
        },
      ];
      const canonicalGroups = getCanonicalDisplayAgeGroups(sampleAgeGroups);
      const youthCanonical = canonicalGroups.find((g) => g.key === 'youth');
      assert(
        youthCanonical?.name === 'جوان و بزرگسال',
        `Canonical youth display name must normalize to "جوان و بزرگسال", got "${youthCanonical?.name}"`,
      );
      assert(
        faPublicResources['layout.nav.collections'] === 'سیر محتوایی' &&
          enResources['layout.nav.collections'] === 'Content Pathways',
        'Collections nav label must be unified to "سیر محتوایی" / "Content Pathways"',
      );
      assert(
        faPublicResources['megaMenu.allCatalogLink'] === 'مشاهده همه محتواها' &&
          enResources['megaMenu.allCatalogLink'] === 'View All Content',
        'MegaMenu all-catalog link must be unified to "مشاهده همه محتواها" / "View All Content"',
      );
      assert(
        enResources['layout.nav.contentBank'] === 'Content Bank',
        'Stage 30 invariant: en.ts layout.nav.contentBank must remain "Content Bank"',
      );
      assert(
        !Object.prototype.hasOwnProperty.call(enResources, 'health.card.logs.title'),
        'Stage 30 invariant: health.card.logs.title must remain omitted in en.ts',
      );
      const requiredUxPack1Keys = [
        'layout.footer.officialChannelsTitle',
        'catalog.relatedTopics.title',
        'recommendations.seeAlso.title',
        'channels.platform.eitaa',
        'channels.platform.bale',
        'channels.platform.aparat',
        'admin.officialChannels.title',
        'tests.stage48.uxPack1Regressions.name',
        'tests.stage48.uxPack1Regressions.desc',
      ] as const;
      for (const key of requiredUxPack1Keys) {
        assert(
          typeof enResources[key] === 'string' && enResources[key].trim().length > 0,
          `Missing UX Pack 1 English translation key: ${key}`,
        );
      }

      // 3. Official Channels strict HTTPS-only validation & JSON round-trip
      assert(
        OFFICIAL_CHANNELS_SETTING_KEY === 'Site.OfficialChannels',
        'Official channels setting key must be Site.OfficialChannels',
      );
      const validHttps = validateOfficialChannelUrl('https://eitaa.com/rassam_official');
      assert(
        validHttps.valid && validHttps.normalizedUrl === 'https://eitaa.com/rassam_official',
        'Valid HTTPS official channel URL must pass validation',
      );
      const forbiddenUrls = [
        'javascript:alert(1)',
        'data:text/html,<script>alert(1)</script>',
        'http://eitaa.com/rassam',
        'ftp://eitaa.com/rassam',
        '/channels/rassam',
        'https://user:pass@eitaa.com/rassam',
        'https://localhost/rassam',
        'https://eitaa.com/rassam\nmalicious',
      ];
      for (const badUrl of forbiddenUrls) {
        const res = validateOfficialChannelUrl(badUrl);
        assert(!res.valid, `Forbidden URL must be strictly rejected: ${badUrl}`);
      }

      const serialized = serializeOfficialChannels([
        {
          id: 'ch_1',
          platform: 'eitaa',
          title: 'کانال ایتا رسام',
          url: 'https://eitaa.com/rassam',
          isActive: true,
          sortOrder: 0,
        },
        {
          id: 'ch_2',
          platform: 'aparat',
          title: 'کانال آپارات رسام',
          url: 'https://www.aparat.com/rassam',
          isActive: false,
          sortOrder: 1,
        },
      ]);
      const roundTripped = parseOfficialChannelsJson(serialized);
      assert(
        roundTripped.length === 2 &&
          roundTripped[0].platform === 'eitaa' &&
          roundTripped[0].isActive === true &&
          roundTripped[1].isActive === false,
        'Official channels JSON serialization/parsing must round-trip cleanly',
      );

      // Malicious payload injection inside stored JSON must be stripped on read
      const tamperedJson = JSON.stringify([
        {
          id: 'ok_1',
          platform: 'bale',
          title: 'بله رسام',
          url: 'https://ble.ir/rassam',
          isActive: true,
          sortOrder: 0,
        },
        {
          id: 'xss_1',
          platform: 'eitaa',
          title: 'مخرب',
          url: 'javascript:alert(1)',
          isActive: true,
          sortOrder: 1,
        },
        {
          id: 'http_1',
          platform: 'telegram',
          title: 'غیرامن',
          url: 'http://t.me/rassam',
          isActive: true,
          sortOrder: 2,
        },
      ]);
      const sanitizedChannels = parseOfficialChannelsJson(tamperedJson);
      assert(
        sanitizedChannels.length === 1 && sanitizedChannels[0].id === 'ok_1',
        'parseOfficialChannelsJson must strip injected non-HTTPS URLs',
      );

      // 4. Smart Recommendations: Related Topics (anti-dead-end + tree/co-occurrence + child isolation)
      const mockTopics: Topic[] = [
        { id: 10, parentId: null, name: 'اخلاق', slug: 'ethics', icon: null, sortOrder: 1, isActive: true },
        { id: 11, parentId: 10, name: 'راستگویی', slug: 'honesty', icon: null, sortOrder: 2, isActive: true },
        { id: 12, parentId: 10, name: 'صبر', slug: 'patience', icon: null, sortOrder: 3, isActive: true },
        { id: 13, parentId: 10, name: 'موضوع خالی بدون محتوا', slug: 'empty-topic', icon: null, sortOrder: 4, isActive: true },
        { id: 20, parentId: null, name: 'تاریخ اسلام', slug: 'history', icon: null, sortOrder: 5, isActive: true },
      ];

      const makeItem = (
        id: number,
        overrides: Partial<ContentItem> = {},
      ): ContentItem => ({
        id,
        title: `محتوا ${id}`,
        slug: `item-${id}`,
        summary: `خلاصه محتوا ${id}`,
        body: null,
        format: 'Article',
        impactLevelId: null,
        status: ContentStatus.Published,
        publishedAt: `2026-08-0${Math.min(9, id)}T10:00:00.000Z`,
        readWatchMinutes: 5,
        thumbnailKey: null,
        isFeatured: false,
        languageCode: 'fa',
        searchText: `محتوا ${id}`,
        viewCount: 10 * id,
        downloadCount: 0,
        likeCount: 0,
        createdById: 1,
        createdAt: '2026-08-01T00:00:00.000Z',
        updatedAt: '2026-08-01T00:00:00.000Z',
        ...overrides,
      });

      const snapshots: RecommendationContentSnapshot[] = [
        // Child-only content in ethics/honesty
        {
          item: makeItem(1, { title: 'قصه راستگویی کودک', format: 'Book', speakerName: 'استاد الف' }),
          topicIds: [11],
          tagIds: [101],
          personIds: [201],
          ageGroupIds: [1], // exclusively child
        },
        // Child content in ethics/honesty + history co-occurrence
        {
          item: makeItem(2, { title: 'داستان کودکانه راستگویی و تاریخ', format: 'Book', speakerName: 'استاد الف' }),
          topicIds: [11, 20],
          tagIds: [101],
          personIds: [201],
          ageGroupIds: [1], // child
        },
        // Child content in patience (sibling topic)
        {
          item: makeItem(3, { title: 'قصه صبر برای کودکان', format: 'Article' }),
          topicIds: [12],
          tagIds: [102],
          personIds: [],
          ageGroupIds: [1], // child
        },
        // Youth-only content sharing IDENTICAL topic, tag, person, speaker & format with item 1!
        {
          item: makeItem(4, { title: 'تحلیل تخصصی راستگویی ویژه جوان و بزرگسال', format: 'Book', speakerName: 'استاد الف', isInternational: true }),
          topicIds: [11, 12],
          tagIds: [101],
          personIds: [201],
          ageGroupIds: [3], // youth only
        },
        // Untagged (no ageGroupIds) content sharing identical topic/tag/person with item 1!
        {
          item: makeItem(5, { title: 'مقاله بدون رده سنی در راستگویی', format: 'Book', speakerName: 'استاد الف' }),
          topicIds: [11],
          tagIds: [101],
          personIds: [201],
          ageGroupIds: [], // untagged
        },
        // Teen-only content in history
        {
          item: makeItem(6, { title: 'فیلم تاریخی نوجوانان', format: 'Film' }),
          topicIds: [20],
          tagIds: [101],
          personIds: [],
          ageGroupIds: [2], // teen
        },
        // Draft child content in empty-topic (must NEVER count as published!)
        {
          item: makeItem(7, { title: 'پیش‌نویس کودک', status: ContentStatus.Draft }),
          topicIds: [13],
          tagIds: [101],
          personIds: [],
          ageGroupIds: [1],
        },
      ];

      const relatedChild = computeRelatedTopics({
        topics: mockTopics,
        snapshots,
        allAgeGroups: sampleAgeGroups,
        selectedTopicIds: [11],
        activeAgeGroup: sampleAgeGroups[0], // child
      });
      assert(
        relatedChild.length >= 2 &&
          relatedChild.every((s) => s.topic.id !== 13 && s.contentCount > 0),
        'computeRelatedTopics must strictly exclude empty/draft-only topics (anti-dead-end)',
      );
      assert(
        relatedChild.some((s) => s.topic.id === 10 || s.topic.id === 12) &&
          relatedChild.some((s) => s.topic.id === 20),
        'computeRelatedTopics must surface both tree-family and co-occurring topics with published child items',
      );

      // 5. Smart Recommendations: "See Also" scoring & STRICT CHILD RED LINE (ZERO LEAK)
      // Case A: Current item is exclusively child (item 1) with NO active age filter (activeAgeGroup: null)
      const seeAlsoFromChildNoFilter = computeSeeAlsoRecommendations({
        currentSnapshot: snapshots[0],
        allSnapshots: snapshots,
        topics: mockTopics,
        allAgeGroups: sampleAgeGroups,
        activeAgeGroup: null,
        locale: 'fa',
      });
      assert(
        seeAlsoFromChildNoFilter.length === 2 &&
          seeAlsoFromChildNoFilter[0].item.id === 2 &&
          seeAlsoFromChildNoFilter[1].item.id === 3,
        `See Also from exclusively-child content must rank child matches (2 then 3) and NEVER leak youth (4), untagged (5), teen (6), or draft (7); got IDs: ${seeAlsoFromChildNoFilter.map((r) => r.item.id).join(',')}`,
      );

      // Case B: Active age filter is child even when viewing a multi-age or youth item
      const seeAlsoActiveChild = computeSeeAlsoRecommendations({
        currentSnapshot: snapshots[3], // youth item 4
        allSnapshots: snapshots,
        topics: mockTopics,
        allAgeGroups: sampleAgeGroups,
        activeAgeGroup: sampleAgeGroups[0], // child filter active
        locale: 'en',
      });
      assert(
        seeAlsoActiveChild.every((rec) => rec.ageGroupIds.includes(1)) &&
          !seeAlsoActiveChild.some((rec) => rec.item.id === 5 || rec.item.id === 6),
        'See Also in active child mode must strictly enforce Child Red Line with ZERO non-child or untagged leak',
      );

      // Case C: Non-child mode (youth item 4, no child filter) allows international EN bonus & route hashes
      const seeAlsoEn = computeSeeAlsoRecommendations({
        currentSnapshot: snapshots[5], // teen film item 6
        allSnapshots: snapshots,
        topics: mockTopics,
        allAgeGroups: sampleAgeGroups,
        activeAgeGroup: null,
        locale: 'en',
      });
      assert(
        seeAlsoEn.some((r) => r.item.id === 4) &&
          resolveContentRouteHash(snapshots[5].item) === '#/films/item-6' &&
          resolveContentRouteHash(snapshots[0].item) === '#/books/item-1' &&
          resolveContentRouteHash(snapshots[2].item) === '#/content/item-3',
        'See Also route resolver must map Film -> #/films/, Book -> #/books/, and others -> #/content/',
      );
    },
  },
  {
    id: 'stage48.uxPack2Regressions',
    nameKey: 'tests.stage48.uxPack2Regressions.name',
    descriptionKey: 'tests.stage48.uxPack2Regressions.desc',
    run: async () => {
      // 1. Immutable guardrails: DB_VERSION = 35, FEATURE_FLAG_KEYS = 7, ALL_PERMISSION_KEYS = 10
      assert(
        envConfig.databaseVersion === 35 &&
          FEATURE_FLAG_KEYS.length === 7 &&
          ALL_PERMISSION_KEYS.length === 10,
        'UX Pack 2 must preserve DB_VERSION=35, FEATURE_FLAG_KEYS=7, and ALL_PERMISSION_KEYS=10',
      );

      // In-memory harness for ExtensionSettingsService & AudienceParticipationService
      const settingsMap = new Map<string, SiteSetting>();
      const requestRecords: ContentRequestItem[] = [];
      let nextRequestId = 1;
      const storedFiles = new Map<
        string,
        { bytes: Uint8Array; metadata: StoredFileMetadata }
      >();
      let nextFileId = 1;

      const noopLogEntry = {
        id: 'noop',
        utcTimestamp: '2026-12-18T12:00:00.000Z',
        jalaliTimestamp: '1405/09/27',
        level: 'INFO' as const,
        message: '',
      };
      const noopLogger: ILogger = {
        log: () => noopLogEntry,
        debug: () => noopLogEntry,
        info: () => noopLogEntry,
        warn: () => noopLogEntry,
        error: () => noopLogEntry,
        getLogs: () => [],
        clearLogs: () => {},
        formatLogsForExport: () => '',
      };

      const fixedClock: IClock = {
        now: () => new Date('2026-12-18T12:00:00.000Z'),
        nowUtcIso: () => '2026-12-18T12:00:00.000Z',
        nowJalali: () => '1405/09/27',
        toJalali: () => '1405/09/27',
      };

      const mockAdminRepo = {
        getSiteSettingByKey: async (key: string) => settingsMap.get(key) ?? null,
        upsertSiteSetting: async (setting: SiteSetting) => {
          settingsMap.set(setting.key, setting);
        },
        upsertSiteSettings: async (items: SiteSetting[]) => {
          for (const setting of items) {
            settingsMap.set(setting.key, setting);
          }
        },
        addAuditLog: async () => 1,
      } as unknown as IAdminRepository;

      const mockRequestRepo: IContentRequestRepository = {
        getContentRequestById: async (id) =>
          requestRecords.find((r) => r.id === id) ?? null,
        getContentRequestsByUserId: async (userId) =>
          requestRecords.filter((r) => r.userId === userId),
        getAllContentRequests: async () => [...requestRecords],
        createContentRequest: async (input) => {
          const created: ContentRequestItem = { ...input, id: nextRequestId++ };
          requestRecords.push(created);
          return created;
        },
        updateContentRequest: async (updated) => {
          const idx = requestRecords.findIndex((r) => r.id === updated.id);
          if (idx >= 0) {
            requestRecords[idx] = updated;
          }
        },
        deleteContentRequest: async (id) => {
          const idx = requestRecords.findIndex((r) => r.id === id);
          if (idx >= 0) {
            requestRecords.splice(idx, 1);
          }
        },
      };

      const mockFileStorage: IFileStorage = {
        saveAsync: async (input) => {
          const storageKey = `private/pack2_${nextFileId++}_${input.originalFileName}`;
          const ext = input.originalFileName.split('.').pop()?.toLowerCase() ?? 'bin';
          const metadata: StoredFileMetadata = {
            storageKey,
            originalFileName: input.originalFileName,
            extension: ext,
            mimeType: input.contentType,
            sizeBytes: input.bytes.byteLength,
            visibility: input.visibility,
            category: ext === 'pdf' ? 'document' : 'video',
            uploadedById: input.uploadedById ?? null,
            createdAt: fixedClock.nowUtcIso(),
          };
          storedFiles.set(storageKey, { bytes: input.bytes, metadata });
          return metadata;
        },
        openReadAsync: async (storageKey) => storedFiles.get(storageKey) ?? null,
        openReadRangeAsync: async () => null,
        getMetadataAsync: async (storageKey) =>
          storedFiles.get(storageKey)?.metadata ?? null,
        deleteAsync: async (storageKey) => {
          storedFiles.delete(storageKey);
        },
        existsAsync: async (storageKey) => storedFiles.has(storageKey),
        listAllMetadataAsync: async () =>
          Array.from(storedFiles.values()).map((f) => f.metadata),
      };

      const mockPolicy = {
        authorizePermission: async (actor: AppUser | null) => ({
          allowed: actor !== null && actor.role === 'SuperAdmin',
          statusCode: actor !== null && actor.role === 'SuperAdmin' ? 200 : 403,
          reason: actor !== null && actor.role === 'SuperAdmin' ? 'OK' : 'FORBIDDEN',
        }),
        authorizeAnyPermission: async (actor: AppUser | null) => ({
          allowed: actor !== null && actor.role === 'SuperAdmin',
          statusCode: actor !== null && actor.role === 'SuperAdmin' ? 200 : 403,
          reason: actor !== null && actor.role === 'SuperAdmin' ? 'OK' : 'FORBIDDEN',
        }),
      } as unknown as PermissionPolicyService;

      const superAdminActor: AppUser = {
        id: 1,
        email: 'admin@rassam.local',
        normalizedEmail: 'admin@rassam.local',
        emailConfirmed: true,
        phoneNumber: null,
        normalizedPhoneNumber: null,
        phoneNumberConfirmed: false,
        passwordHash: '',
        passwordSalt: '',
        displayName: 'مدیر کل',
        ageGroupId: null,
        personalizationEnabled: true,
        mustChangePassword: false,
        isActive: true,
        role: 'SuperAdmin',
        failedLoginCount: 0,
        lockoutEnd: null,
        createdAt: '2026-01-01T00:00:00.000Z',
        lastLoginAt: null,
      };

      const extService = new ExtensionSettingsService(
        mockAdminRepo,
        mockPolicy,
        noopLogger,
      );
      const participationService = new AudienceParticipationService({
        contentRequestRepository: mockRequestRepo,
        adminRepository: mockAdminRepo,
        fileStorage: mockFileStorage,
        extensionSettingsService: extService,
        permissionPolicyService: mockPolicy,
        clock: fixedClock,
        logger: noopLogger,
      });

      // 2. Extension Modules toggle & URL/Finance validation
      const defaultFlags = await extService.getPublicExtensionFlagsAsync();
      assert(
        defaultFlags.trustedChannelsEnabled === true &&
          defaultFlags.culturalVowEnabled === true,
        'Extension modules must default to enabled',
      );
      const toggleRes = await extService.setExtensionFlagAsync(
        superAdminActor,
        EXTENSION_TRUSTED_CHANNELS_ENABLED_KEY,
        false,
      );
      assert(
        toggleRes.ok &&
          toggleRes.data?.trustedChannelsEnabled === false &&
          toggleRes.data?.culturalVowEnabled === true,
        'Disabling Extension.TrustedChannelsEnabled must persist cleanly',
      );
      await extService.setExtensionFlagAsync(
        superAdminActor,
        EXTENSION_TRUSTED_CHANNELS_ENABLED_KEY,
        true,
      );
      await extService.setExtensionFlagAsync(
        superAdminActor,
        EXTENSION_CULTURAL_VOW_ENABLED_KEY,
        false,
      );
      const afterToggle = await extService.getPublicExtensionFlagsAsync();
      assert(
        afterToggle.trustedChannelsEnabled === true &&
          afterToggle.culturalVowEnabled === false &&
          FEATURE_FLAG_KEYS.length === 7,
        'Toggling extension modules must work independently of locked FEATURE_FLAG_KEYS (7)',
      );

      const badEitaa = await extService.saveAdminEitaaUrlAsync(
        superAdminActor,
        'javascript:alert(1)',
      );
      assert(!badEitaa.ok, 'Admin Eitaa URL must block javascript: protocol');
      const goodEitaa = await extService.saveAdminEitaaUrlAsync(
        superAdminActor,
        'https://eitaa.com/rassam_admin',
      );
      assert(
        goodEitaa.ok &&
          (await extService.getPublicAdminEitaaUrlAsync()) ===
            'https://eitaa.com/rassam_admin',
        'Valid https:// Admin Eitaa URL must persist',
      );

      const badFinance = await extService.saveCulturalVowFinanceConfigAsync(
        superAdminActor,
        {
          description: 'حمایت فرهنگی',
          cardNumber: '6037-9975-0000-0000',
          shebaNumber: 'IR120170000000000000000000',
          accountHolder: 'مؤسسه معراج اندیشه',
          officialGatewayUrl: 'http://insecure.example/pay',
        },
      );
      assert(
        !badFinance.ok,
        'CulturalVow.FinanceConfig must reject non-https gateway URLs',
      );
      const goodFinance = await extService.saveCulturalVowFinanceConfigAsync(
        superAdminActor,
        {
          description: 'حمایت از تولید محتوای تربیتی',
          cardNumber: '6037-9975-1234-5678',
          shebaNumber: 'IR120170000000123456789012',
          accountHolder: 'مؤسسه معراج اندیشه',
          officialGatewayUrl: 'https://pay.rassam.ir/vow',
        },
      );
      assert(
        goodFinance.ok &&
          (await extService.getPublicCulturalVowFinanceConfigAsync())
            .officialGatewayUrl === 'https://pay.rassam.ir/vow',
        'Valid CulturalVow.FinanceConfig must persist',
      );

      const memberActor: AppUser = {
        ...superAdminActor,
        id: 42,
        email: 'member@rassam.local',
        normalizedEmail: 'member@rassam.local',
        displayName: 'کاربر همراه',
        role: 'Member',
      };

      // 3. User Content Submissions: link-or-file rule, https-only, Magic Bytes, admin read/delete
      const missingBoth = await participationService.submitUserContentAsync(memberActor, {
        title: 'فیلم آموزشی بدون لینک و فایل',
        suggestedAgeKey: 'youth',
      });
      assert(
        !missingBoth.ok && missingBoth.errorCode === 'LINK_OR_FILE_REQUIRED',
        'User content submission must require at least a link or a file',
      );

      const xssLink = await participationService.submitUserContentAsync(memberActor, {
        title: 'محتوا با لینک خطرناک',
        link: 'javascript:alert(1)',
        suggestedAgeKey: 'teen',
      });
      assert(
        !xssLink.ok && xssLink.errorCode === 'INVALID_LINK',
        'User content submission must reject javascript: links',
      );

      const fakeSvgAsPdf = new TextEncoder().encode(
        '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
      );
      const fakeFileRes = await participationService.submitUserContentAsync(memberActor, {
        title: 'فایل پی‌دی‌اف جعلی',
        suggestedAgeKey: 'child',
        file: {
          originalFileName: 'fake.pdf',
          bytes: fakeSvgAsPdf,
        },
      });
      assert(
        !fakeFileRes.ok,
        'User content submission must reject fake PDF containing SVG/script via Magic Bytes',
      );

      const validPdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0x0a]);
      const validSubmission = await participationService.submitUserContentAsync(memberActor, {
        title: 'جزوه تربیتی کودک و خانواده',
        description: 'محتوای پیشنهادی مفید برای والدین و مربیان',
        sourceOrProducer: 'پژوهشکده رسام',
        suggestedTopic: 'تربیت کودک',
        suggestedAgeKey: 'child',
        link: 'https://example.org/rassam-guide',
        file: {
          originalFileName: 'guide.pdf',
          bytes: validPdfBytes,
        },
        submitterName: 'کاربر همراه',
      });
      assert(
        validSubmission.ok &&
          validSubmission.data &&
          validSubmission.data.userId === memberActor.id &&
          validSubmission.data.payload.fileId !== null,
        'Valid content submission with https link and Magic-Bytes PDF must succeed and persist member userId',
      );

      const submissionId = validSubmission.data!.id;
      const readRes = await participationService.readSubmissionFileByAdminAsync(
        superAdminActor,
        submissionId,
      );
      assert(
        readRes.ok &&
          readRes.data &&
          readRes.data.bytes.byteLength === validPdfBytes.byteLength,
        'Admin must be able to read/download attached submission file',
      );

      const deleteFileRes = await participationService.deleteSubmissionFileByAdminAsync(
        superAdminActor,
        submissionId,
      );
      assert(
        deleteFileRes.ok &&
          deleteFileRes.data?.payload.fileId === null &&
          storedFiles.size === 0,
        'Admin must be able to delete attached submission file from storage',
      );

      // 4. Channel Suggestions & 1-click Promotion to Trusted Channels
      assert(
        !validateChannelLinkOrHandle('javascript:alert(1)').valid &&
          resolveChannelHttpsUrl('eitaa', '@rassam_kids') ===
            'https://eitaa.com/rassam_kids',
        'Channel handle/link validator must reject unsafe protocols and normalize @handle to https://',
      );

      const suggestRes = await participationService.submitChannelSuggestionAsync(
        memberActor,
        {
          channelName: 'کانال قصه‌های کودکانه رسام',
          platform: 'eitaa',
          channelLinkOrHandle: '@rassam_kids',
          mainTopic: 'داستان و اخلاق',
          suitableAgeKey: 'child',
          description: 'تولید قصه‌های صوتی برای کودکان',
        },
      );
      assert(
        suggestRes.ok && suggestRes.data && suggestRes.data.userId === memberActor.id,
        'Valid user channel suggestion must be recorded with authenticated userId',
      );

      const promoteRes =
        await participationService.approveAndPromoteChannelSuggestionAsync(
          superAdminActor,
          suggestRes.data!.id,
        );
      assert(
        promoteRes.ok &&
          promoteRes.data?.suggestion.payload.reviewStatus === 'approved' &&
          promoteRes.data.suggestion.payload.promotedChannelId !== null,
        '1-click promote must approve suggestion and append channel to Trusted Channels',
      );

      const publicTrusted = await extService.listPublicTrustedChannelsAsync();
      assert(
        publicTrusted.length === 1 &&
          publicTrusted[0].url === 'https://eitaa.com/rassam_kids' &&
          publicTrusted[0].ageGroupKey === 'child',
        'Promoted channel must immediately appear in public Trusted Channels list',
      );

      // 5. Cultural Vow (Volunteer Participation + Donation Receipt) & Isolation from Classic ContentRequests
      const blockedWhenDisabled =
        await participationService.submitCulturalVowParticipationAsync(memberActor, {
          fullName: 'مریم کریمی',
          contactInfo: '@maryam_k',
          skills: ['translation'],
        });
      assert(
        !blockedWhenDisabled.ok,
        'Cultural Vow submission must be blocked when Extension.CulturalVowEnabled is disabled',
      );

      // Re-enable Cultural Vow module before testing normal submissions
      await extService.setExtensionFlagAsync(
        superAdminActor,
        EXTENSION_CULTURAL_VOW_ENABLED_KEY,
        true,
      );

      const invalidVow = await participationService.submitCulturalVowParticipationAsync(
        memberActor,
        {
          fullName: 'علی رضایی',
          contactInfo: '09120000000',
          skills: [],
        },
      );
      assert(!invalidVow.ok, 'Cultural Vow participation must require at least 1 skill');

      const validVow = await participationService.submitCulturalVowParticipationAsync(
        memberActor,
        {
          fullName: 'مریم کریمی',
          contactInfo: '@maryam_k',
          skills: ['translation', 'subtitling'],
          availability: 'هفته‌ای ۴ ساعت',
          notes: 'علاقه‌مند به زیرنویس فیلم‌های نوجوان',
        },
      );
      assert(
        validVow.ok && validVow.data?.userId === memberActor.id,
        'Valid Cultural Vow participation must succeed and persist userId',
      );

      const invalidDonation =
        await participationService.submitCulturalVowDonationReportAsync(memberActor, {
          amountToman: 500,
          trackingCode: '123456',
        });
      assert(
        !invalidDonation.ok,
        'Cultural Vow donation report must reject amounts below minimum',
      );

      const validDonation =
        await participationService.submitCulturalVowDonationReportAsync(memberActor, {
          amountToman: 250000,
          trackingCode: 'TRK-998877',
          donorName: 'نیکوکار ناشناس',
          intentionNote: 'نذر محتوای کودک',
        });
      assert(
        validDonation.ok && validDonation.data?.userId === memberActor.id,
        'Valid Cultural Vow donation report must succeed and persist userId',
      );

      // Ensure ZERO Pack 2 records ever match isStandardContentRequest (preserving Stage 17 isolation)
      const standardOnly = requestRecords.filter(isStandardContentRequest);
      assert(
        requestRecords.length === 4 && standardOnly.length === 0,
        'All Pack 2 participation/vow records must be strictly excluded from standard Stage 17 contentRequests',
      );
      // Confirm a standard Stage 17 record (no recordType) IS recognized as standard
      const classicStage17Request: ContentRequestItem = {
        id: 99,
        userId: 2,
        title: 'درخواست کلاسیک مرحله ۱۷',
        description: 'توضیح درخواست عادی',
        link: null,
        status: ContentRequestStatus.Submitted,
        adminNote: null,
        linkedContentId: null,
        createdAt: fixedClock.nowUtcIso(),
        updatedAt: fixedClock.nowUtcIso(),
      };
      assert(
        isStandardContentRequest(classicStage17Request),
        'Classic Stage 17 ContentRequestItem without recordType must remain recognized as standard',
      );

      // 6. PaymentGatewayAdapter (OfflineStubPaymentAdapter — zero frontend secrets)
      const paymentAdapter = new OfflineStubPaymentAdapter();
      assert(
        paymentAdapter.isOnlineEnabled === false &&
          paymentAdapter.gatewayName === 'offline_stub',
        'OfflineStubPaymentAdapter must report isOnlineEnabled = false',
      );
      const badInit = await paymentAdapter.initiateDonation({ amountToman: 100 });
      assert(
        !badInit.ok && badInit.errorCode === 'INVALID_AMOUNT',
        'PaymentGatewayAdapter must validate minimum amount',
      );
      const stubInit = await paymentAdapter.initiateDonation({ amountToman: 100000 });
      assert(
        !stubInit.ok && stubInit.errorCode === 'GATEWAY_NOT_CONNECTED',
        'OfflineStubPaymentAdapter must cleanly return GATEWAY_NOT_CONNECTED for valid amount',
      );
      const stubVerify = await paymentAdapter.verifyDonation({
        authority: 'AUTH-12345',
        amountToman: 100000,
      });
      assert(
        !stubVerify.ok && stubVerify.errorCode === 'GATEWAY_NOT_CONNECTED',
        'OfflineStubPaymentAdapter.verifyDonation must return GATEWAY_NOT_CONNECTED',
      );
    },
  },
  {
    id: 'stage48.uxPack2PatchRegressions',
    nameKey: 'tests.stage48.uxPack2PatchRegressions.name',
    descriptionKey: 'tests.stage48.uxPack2PatchRegressions.desc',
    run: async () => {
      // 1. Guardrails unchanged
      assert(
        envConfig.databaseVersion === 35,
        `DB_VERSION must stay 35, got ${envConfig.databaseVersion}`,
      );
      assert(
        FEATURE_FLAG_KEYS.length === 7 && ALL_PERMISSION_KEYS.length === 10,
        'Locked FEATURE_FLAG_KEYS (7) and ALL_PERMISSION_KEYS (10) must not change',
      );

      const settingsMap = new Map<string, SiteSetting>();
      const requestRecords: ContentRequestItem[] = [];
      let nextRequestId = 1;

      const fixedClock: IClock = {
        now: () => new Date('2026-10-01T08:00:00.000Z'),
        nowUtcIso: () => '2026-10-01T08:00:00.000Z',
        nowJalali: () => '1405/07/09 11:30',
        toJalali: () => '1405/07/09 11:30',
      };
      const noopLogger = {
        info: () => undefined,
        warn: () => undefined,
        error: () => undefined,
        debug: () => undefined,
      } as unknown as ILogger;
      const mockAdminRepo = {
        getSiteSettingByKey: async (key: string) => settingsMap.get(key) ?? null,
        upsertSiteSetting: async (setting: SiteSetting) => {
          settingsMap.set(setting.key, setting);
          return setting;
        },
        upsertSiteSettings: async (settings: SiteSetting[]) => {
          for (const setting of settings) {
            settingsMap.set(setting.key, setting);
          }
        },
        getAllSiteSettings: async () => Array.from(settingsMap.values()),
        addAuditLog: async () => 1,
      } as unknown as IAdminRepository;
      const mockRequestRepo: IContentRequestRepository = {
        createContentRequest: async (input) => {
          const item: ContentRequestItem = { ...input, id: nextRequestId++ };
          requestRecords.push(item);
          return item;
        },
        getAllContentRequests: async () => [...requestRecords],
        getContentRequestsByUserId: async (userId) =>
          requestRecords.filter((r) => r.userId === userId),
        getContentRequestById: async (id) =>
          requestRecords.find((r) => r.id === id) ?? null,
        updateContentRequest: async (item) => {
          const idx = requestRecords.findIndex((r) => r.id === item.id);
          if (idx >= 0) {
            requestRecords[idx] = item;
          }
        },
        deleteContentRequest: async (id) => {
          const idx = requestRecords.findIndex((r) => r.id === id);
          if (idx >= 0) {
            requestRecords.splice(idx, 1);
          }
        },
      };
      const mockFileStorage = {
        saveAsync: async () => {
          throw new Error('Not expected in this test');
        },
        readAsync: async () => null,
        deleteAsync: async () => {},
      } as unknown as IFileStorage;
      const mockPolicy = {
        authorizePermission: async (actor: AppUser | null) => ({
          allowed: actor !== null && actor.role === 'SuperAdmin',
          statusCode: actor !== null && actor.role === 'SuperAdmin' ? 200 : 403,
          reason: actor !== null && actor.role === 'SuperAdmin' ? 'OK' : 'FORBIDDEN',
        }),
        authorizeAnyPermission: async (actor: AppUser | null) => ({
          allowed: actor !== null && actor.role === 'SuperAdmin',
          statusCode: actor !== null && actor.role === 'SuperAdmin' ? 200 : 403,
          reason: actor !== null && actor.role === 'SuperAdmin' ? 'OK' : 'FORBIDDEN',
        }),
      } as unknown as PermissionPolicyService;

      const superAdminActor: AppUser = {
        id: 1,
        email: 'admin@rassam.local',
        normalizedEmail: 'admin@rassam.local',
        emailConfirmed: true,
        phoneNumber: null,
        normalizedPhoneNumber: null,
        phoneNumberConfirmed: false,
        passwordHash: '',
        passwordSalt: '',
        displayName: 'مدیر کل',
        ageGroupId: null,
        personalizationEnabled: true,
        mustChangePassword: false,
        isActive: true,
        role: 'SuperAdmin',
        failedLoginCount: 0,
        lockoutEnd: null,
        createdAt: '2026-01-01T00:00:00.000Z',
        lastLoginAt: null,
      };
      const inactiveMemberActor: AppUser = {
        ...superAdminActor,
        id: 76,
        role: 'Member',
        isActive: false,
      };
      const activeMemberActor: AppUser = {
        ...superAdminActor,
        id: 77,
        email: 'member77@rassam.local',
        normalizedEmail: 'member77@rassam.local',
        displayName: 'عضو فعال رسام',
        role: 'Member',
        isActive: true,
      };

      const extService = new ExtensionSettingsService(
        mockAdminRepo,
        mockPolicy,
        noopLogger,
      );
      const officialChannelsService = new OfficialChannelsService(
        mockAdminRepo,
        mockPolicy,
        noopLogger,
      );
      const participationService = new AudienceParticipationService({
        contentRequestRepository: mockRequestRepo,
        adminRepository: mockAdminRepo,
        fileStorage: mockFileStorage,
        extensionSettingsService: extService,
        permissionPolicyService: mockPolicy,
        clock: fixedClock,
        logger: noopLogger,
      });

      // 2. Service-level Login Gate: ALL 4 submission methods MUST return 401 AUTH_REQUIRED for guest or inactive user
      for (const unauthorizedActor of [null, inactiveMemberActor]) {
        const subDeny = await participationService.submitUserContentAsync(
          unauthorizedActor,
          {
            title: 'محتوای مهمان',
            link: 'https://example.org/guest',
            suggestedAgeKey: 'youth',
          },
        );
        assert(
          !subDeny.ok && subDeny.statusCode === 401 && subDeny.errorCode === 'AUTH_REQUIRED',
          'submitUserContentAsync must reject unauthenticated/inactive user with 401 AUTH_REQUIRED',
        );

        const chDeny = await participationService.submitChannelSuggestionAsync(
          unauthorizedActor,
          {
            channelName: 'کانال مهمان',
            platform: 'eitaa',
            channelLinkOrHandle: '@guest_channel',
            mainTopic: 'اخلاق',
            suitableAgeKey: 'teen',
          },
        );
        assert(
          !chDeny.ok && chDeny.statusCode === 401 && chDeny.errorCode === 'AUTH_REQUIRED',
          'submitChannelSuggestionAsync must reject unauthenticated/inactive user with 401 AUTH_REQUIRED',
        );

        const vowDeny = await participationService.submitCulturalVowParticipationAsync(
          unauthorizedActor,
          {
            fullName: 'مهمان',
            contactInfo: '@guest',
            skills: ['translation'],
          },
        );
        assert(
          !vowDeny.ok && vowDeny.statusCode === 401 && vowDeny.errorCode === 'AUTH_REQUIRED',
          'submitCulturalVowParticipationAsync must reject unauthenticated/inactive user with 401 AUTH_REQUIRED',
        );

        const donDeny = await participationService.submitCulturalVowDonationReportAsync(
          unauthorizedActor,
          {
            amountToman: 50000,
            trackingCode: 'TRK-GUEST',
          },
        );
        assert(
          !donDeny.ok && donDeny.statusCode === 401 && donDeny.errorCode === 'AUTH_REQUIRED',
          'submitCulturalVowDonationReportAsync must reject unauthenticated/inactive user with 401 AUTH_REQUIRED',
        );
      }
      assert(
        requestRecords.length === 0,
        'Unauthorized participation attempts must never persist any record',
      );

      // Authenticated member succeeds & userId (77) is recorded in DB and surfaced to Admin lists
      const okSub = await participationService.submitUserContentAsync(activeMemberActor, {
        title: 'محتوای عضو احرازهویت‌شده',
        link: 'https://example.org/member-video',
        suggestedAgeKey: 'youth',
      });
      const okCh = await participationService.submitChannelSuggestionAsync(
        activeMemberActor,
        {
          channelName: 'کانال آموزشی رسام',
          platform: 'bale',
          channelLinkOrHandle: '@rassam_edu',
          mainTopic: 'تربیت',
          suitableAgeKey: 'teen',
        },
      );
      const okVow = await participationService.submitCulturalVowParticipationAsync(
        activeMemberActor,
        {
          fullName: 'عضو فعال رسام',
          contactInfo: '@member77',
          skills: ['curation'],
        },
      );
      const okDon = await participationService.submitCulturalVowDonationReportAsync(
        activeMemberActor,
        {
          amountToman: 120000,
          trackingCode: 'TRK-77001',
        },
      );
      assert(
        okSub.ok &&
          okCh.ok &&
          okVow.ok &&
          okDon.ok &&
          requestRecords.every((r) => r.userId === 77),
        'All 4 authenticated submissions must succeed and persist actor.id (77) as userId',
      );
      const adminSubs = await participationService.listAdminContentSubmissionsAsync(
        superAdminActor,
      );
      const adminChs = await participationService.listAdminChannelSuggestionsAsync(
        superAdminActor,
      );
      const adminVows = await participationService.listAdminCulturalVowsAsync(
        superAdminActor,
      );
      assert(
        adminSubs.ok &&
          adminSubs.data?.[0]?.userId === 77 &&
          adminChs.ok &&
          adminChs.data?.[0]?.userId === 77 &&
          adminVows.ok &&
          adminVows.data?.every((row) => row.userId === 77),
        'Admin participation listings must expose persisted userId for Club readiness',
      );

      // 3. Custom Platform Icon Security (Magic Bytes, strict SVG ban, 200 KB cap, Data URL + Settings persistence)
      assert(
        validateCustomPlatformIconBytes(VALID_PNG_BYTES, 'eitaa.png').valid &&
          validateCustomPlatformIconBytes(VALID_WEBP_BYTES, 'bale.webp').valid &&
          validateCustomPlatformIconBytes(VALID_JPEG_BYTES, 'aparat.jpg').valid,
        'Valid PNG, WebP, and JPEG platform icons must pass Magic Bytes check',
      );

      const svgPayloadBytes = new TextEncoder().encode(
        '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
      );
      const svgByExt = validateCustomPlatformIconBytes(VALID_PNG_BYTES, 'logo.svg');
      const spoofedSvgAsPng = validateCustomPlatformIconBytes(svgPayloadBytes, 'safe.png');
      assert(
        !svgByExt.valid &&
          svgByExt.errorCode === 'SVG_FORBIDDEN' &&
          !spoofedSvgAsPng.valid &&
          spoofedSvgAsPng.errorCode === 'SVG_FORBIDDEN',
        'SVG files and SVG payloads disguised as .png must be strictly rejected with SVG_FORBIDDEN',
      );

      const oversizedIcon = new Uint8Array(CUSTOM_ICON_MAX_RAW_BYTES + 10);
      oversizedIcon.set(VALID_PNG_BYTES, 0);
      const sizeCheck = validateCustomPlatformIconBytes(oversizedIcon, 'big.png');
      assert(
        !sizeCheck.valid && sizeCheck.errorCode === 'FILE_TOO_LARGE',
        'Platform icons larger than 200 KB must be rejected with FILE_TOO_LARGE',
      );

      const badMagicCheck = validateCustomPlatformIconBytes(
        new Uint8Array([0x41, 0x42, 0x43, 0x44, 0x45, 0x46, 0x47, 0x48]),
        'junk.png',
      );
      assert(
        !badMagicCheck.valid && badMagicCheck.errorCode === 'INVALID_IMAGE_MAGIC_BYTES',
        'Random non-image bytes must fail with INVALID_IMAGE_MAGIC_BYTES',
      );

      const validPngDataUrl = `data:image/png;base64,${encodeBytesToBase64(VALID_PNG_BYTES)}`;
      const svgDataUrl = `data:image/svg+xml;base64,${encodeBytesToBase64(svgPayloadBytes)}`;
      const spoofedPngDataUrl = `data:image/png;base64,${encodeBytesToBase64(svgPayloadBytes)}`;
      assert(
        validateCustomIconDataUrl(validPngDataUrl).valid &&
          isRenderableCustomIconDataUrl(validPngDataUrl) &&
          !validateCustomIconDataUrl(svgDataUrl).valid &&
          !isRenderableCustomIconDataUrl(svgDataUrl) &&
          !validateCustomIconDataUrl(spoofedPngDataUrl).valid,
        'Data URL validation must allow verified PNG/WebP/JPEG and reject SVG or header-spoofed payloads',
      );

      // Persist & reject customIconDataUrl in both OfficialChannelsService and ExtensionSettingsService
      const badOfficialSave = await officialChannelsService.saveChannelsAsync(superAdminActor, [
        {
          id: 'ch_bad_svg',
          platform: 'eitaa',
          title: 'ایتا رسام',
          url: 'https://eitaa.com/rassam',
          customIconDataUrl: svgDataUrl,
          sortOrder: 1,
          isActive: true,
        },
      ]);
      assert(
        !badOfficialSave.ok && badOfficialSave.errorCode === 'INVALID_CUSTOM_ICON',
        'OfficialChannelsService must reject SVG customIconDataUrl',
      );

      const goodOfficialSave = await officialChannelsService.saveChannelsAsync(superAdminActor, [
        {
          id: 'ch_good_png',
          platform: 'eitaa',
          title: 'ایتا رسام',
          url: 'https://eitaa.com/rassam',
          customIconDataUrl: validPngDataUrl,
          sortOrder: 1,
          isActive: true,
        },
      ]);
      const loadedOfficial = await officialChannelsService.listPublicActiveChannelsAsync();
      assert(
        goodOfficialSave.ok &&
          loadedOfficial.length === 1 &&
          loadedOfficial[0].customIconDataUrl === validPngDataUrl,
        'OfficialChannelsService must persist and return valid customIconDataUrl',
      );

      const badTrustedSave = await extService.saveTrustedChannelsAsync(superAdminActor, [
        {
          id: 'tc_bad_svg',
          name: 'کانال معتبر تست',
          platform: 'bale',
          url: 'https://ble.ir/rassam',
          topic: 'تربیت',
          ageGroupKey: 'all',
          customIconDataUrl: spoofedPngDataUrl,
          sortOrder: 1,
          isActive: true,
        },
      ]);
      assert(
        !badTrustedSave.ok && badTrustedSave.errorCode === 'INVALID_CUSTOM_ICON',
        'ExtensionSettingsService.saveTrustedChannelsAsync must reject spoofed customIconDataUrl',
      );

      const goodTrustedSave = await extService.saveTrustedChannelsAsync(superAdminActor, [
        {
          id: 'tc_good_png',
          name: 'کانال معتبر تست',
          platform: 'bale',
          url: 'https://ble.ir/rassam',
          topic: 'تربیت',
          ageGroupKey: 'all',
          customIconDataUrl: validPngDataUrl,
          sortOrder: 1,
          isActive: true,
        },
      ]);
      const loadedTrusted = await extService.listPublicTrustedChannelsAsync();
      assert(
        goodTrustedSave.ok &&
          loadedTrusted.length === 1 &&
          loadedTrusted[0].customIconDataUrl === validPngDataUrl,
        'ExtensionSettingsService.saveTrustedChannelsAsync must persist and return valid customIconDataUrl',
      );
    },
  },
  {
    id: 'stage48.uxPack2Patch2Regressions',
    nameKey: 'tests.stage48.uxPack2Patch2Regressions.name',
    descriptionKey: 'tests.stage48.uxPack2Patch2Regressions.desc',
    run: async () => {
      // 1. Immutable guardrails must remain locked
      assert(
        envConfig.databaseVersion === 35,
        `DB_VERSION must stay 35, got ${envConfig.databaseVersion}`,
      );
      assert(
        FEATURE_FLAG_KEYS.length === 7 && ALL_PERMISSION_KEYS.length === 10,
        'FEATURE_FLAG_KEYS (7) and ALL_PERMISSION_KEYS (10) must remain unchanged',
      );

      // 2. Backward-compatible ageGroups normalization & legacy JSON parsing
      assert(
        JSON.stringify(normalizeChannelAgeGroups({ ageGroupKey: 'adult' })) ===
          JSON.stringify(['youth']),
        'Legacy adult ageGroupKey must normalize to ["youth"]',
      );
      assert(
        JSON.stringify(normalizeChannelAgeGroups({ ageGroupKey: 'all' })) ===
          JSON.stringify(['child', 'teen', 'youth']),
        'Legacy all ageGroupKey must normalize to ["child", "teen", "youth"]',
      );
      assert(
        JSON.stringify(normalizeChannelAgeGroups({})) ===
          JSON.stringify(['child', 'teen', 'youth']),
        'Missing ageGroupKey/ageGroups must normalize to all 3 canonical age groups',
      );
      assert(
        JSON.stringify(normalizeChannelAgeGroups({ ageGroup: 'teen' })) ===
          JSON.stringify(['teen']),
        'Legacy single ageGroup "teen" must normalize to ["teen"]',
      );
      assert(
        JSON.stringify(
          normalizeChannelAgeGroups({ ageGroups: ['youth', 'child', 'adult', 'child'] }),
        ) === JSON.stringify(['child', 'youth']),
        'Multi-select ageGroups must deduplicate, map adult->youth, and preserve canonical order',
      );

      const legacyJson = JSON.stringify([
        {
          id: 'legacy_adult',
          platform: 'eitaa',
          name: 'کانال بزرگسال قدیمی',
          url: 'https://eitaa.com/legacy_adult',
          topic: 'اندیشه',
          ageGroupKey: 'adult',
          description: '',
          isActive: true,
          sortOrder: 1,
        },
        {
          id: 'legacy_all',
          platform: 'bale',
          name: 'کانال عمومی قدیمی',
          url: 'https://ble.ir/legacy_all',
          topic: 'خانواده',
          ageGroupKey: 'all',
          description: '',
          isActive: true,
          sortOrder: 2,
        },
        {
          id: 'legacy_teen',
          platform: 'rubika',
          name: 'کانال نوجوان قدیمی',
          url: 'https://rubika.ir/legacy_teen',
          topic: 'نوجوان',
          ageGroup: 'teen',
          description: '',
          isActive: true,
          sortOrder: 3,
        },
      ]);
      const parsedLegacy = parseTrustedChannelsJson(legacyJson);
      assert(
        parsedLegacy.length === 3 &&
          JSON.stringify(parsedLegacy[0].ageGroups) === JSON.stringify(['youth']) &&
          JSON.stringify(parsedLegacy[1].ageGroups) ===
            JSON.stringify(['child', 'teen', 'youth']) &&
          JSON.stringify(parsedLegacy[2].ageGroups) === JSON.stringify(['teen']),
        'parseTrustedChannelsJson must migrate legacy single-value records to ageGroups seamlessly',
      );

      // 3. Setup mock repositories/services for Trusted Channels, Suggestions & Cultural Vow
      const settingsMap = new Map<string, SiteSetting>();
      const requestRecords: ContentRequestItem[] = [];
      let nextRequestId = 1;

      const fixedClock: IClock = {
        now: () => new Date('2026-10-02T09:00:00.000Z'),
        nowUtcIso: () => '2026-10-02T09:00:00.000Z',
        nowJalali: () => '1405/07/10 12:30',
        toJalali: () => '1405/07/10 12:30',
      };
      const noopLogger = {
        info: () => undefined,
        warn: () => undefined,
        error: () => undefined,
        debug: () => undefined,
      } as unknown as ILogger;
      const mockAdminRepo = {
        getSiteSettingByKey: async (key: string) => settingsMap.get(key) ?? null,
        upsertSiteSetting: async (setting: SiteSetting) => {
          settingsMap.set(setting.key, setting);
          return setting;
        },
        upsertSiteSettings: async (settings: SiteSetting[]) => {
          for (const setting of settings) {
            settingsMap.set(setting.key, setting);
          }
        },
        getAllSiteSettings: async () => Array.from(settingsMap.values()),
        addAuditLog: async () => 1,
      } as unknown as IAdminRepository;
      const mockRequestRepo: IContentRequestRepository = {
        createContentRequest: async (input) => {
          const item: ContentRequestItem = { ...input, id: nextRequestId++ };
          requestRecords.push(item);
          return item;
        },
        getAllContentRequests: async () => [...requestRecords],
        getContentRequestsByUserId: async (userId) =>
          requestRecords.filter((r) => r.userId === userId),
        getContentRequestById: async (id) =>
          requestRecords.find((r) => r.id === id) ?? null,
        updateContentRequest: async (item) => {
          const idx = requestRecords.findIndex((r) => r.id === item.id);
          if (idx >= 0) {
            requestRecords[idx] = item;
          }
        },
        deleteContentRequest: async (id) => {
          const idx = requestRecords.findIndex((r) => r.id === id);
          if (idx >= 0) {
            requestRecords.splice(idx, 1);
          }
        },
      };
      const mockFileStorage = {
        saveAsync: async () => {
          throw new Error('Not expected in this test');
        },
        readAsync: async () => null,
        deleteAsync: async () => {},
      } as unknown as IFileStorage;

      const superAdminActor: AppUser = {
        id: 1,
        email: 'admin@rassam.local',
        normalizedEmail: 'admin@rassam.local',
        emailConfirmed: true,
        phoneNumber: null,
        normalizedPhoneNumber: null,
        phoneNumberConfirmed: false,
        passwordHash: '',
        passwordSalt: '',
        displayName: 'مدیر کل',
        ageGroupId: null,
        personalizationEnabled: true,
        mustChangePassword: false,
        isActive: true,
        role: 'SuperAdmin',
        failedLoginCount: 0,
        lockoutEnd: null,
        createdAt: '2026-01-01T00:00:00.000Z',
        lastLoginAt: null,
      };
      const settingsStaffActor: AppUser = {
        ...superAdminActor,
        id: 22,
        email: 'settings-staff@rassam.local',
        normalizedEmail: 'settings-staff@rassam.local',
        displayName: 'ادمین تنظیمات',
        role: 'Staff',
      };
      const memberActor: AppUser = {
        ...superAdminActor,
        id: 88,
        email: 'member88@rassam.local',
        normalizedEmail: 'member88@rassam.local',
        displayName: 'عضو فعال',
        role: 'Member',
      };

      const mockPolicy = {
        authorizePermission: async (actor: AppUser | null) => ({
          allowed: actor !== null && actor.role === 'SuperAdmin',
          statusCode: actor !== null && actor.role === 'SuperAdmin' ? 200 : 403,
          reason: actor !== null && actor.role === 'SuperAdmin' ? 'OK' : 'FORBIDDEN',
        }),
        authorizeAnyPermission: async (
          actor: AppUser | null,
          permissions: readonly string[],
        ) => {
          const allowed =
            actor !== null &&
            (actor.role === 'SuperAdmin' ||
              (actor.id === settingsStaffActor.id &&
                permissions.includes('settings.manage')));
          return {
            allowed,
            statusCode: allowed ? 200 : 403,
            reason: allowed ? 'OK' : 'FORBIDDEN',
          };
        },
      } as unknown as PermissionPolicyService;

      const extService = new ExtensionSettingsService(
        mockAdminRepo,
        mockPolicy,
        noopLogger,
      );
      const participationService = new AudienceParticipationService({
        contentRequestRepository: mockRequestRepo,
        adminRepository: mockAdminRepo,
        fileStorage: mockFileStorage,
        extensionSettingsService: extService,
        permissionPolicyService: mockPolicy,
        clock: fixedClock,
        logger: noopLogger,
      });

      // 4. Reject empty ageGroups on saveTrustedChannelsAsync and persist multi-select ageGroups
      const emptyTrustedRes = await extService.saveTrustedChannelsAsync(superAdminActor, [
        {
          id: 'tc_empty',
          name: 'کانال بدون رده سنی',
          platform: 'eitaa',
          url: 'https://eitaa.com/no_age',
          topic: 'تست',
          ageGroups: [],
          isActive: true,
          sortOrder: 1,
        },
      ]);
      assert(
        !emptyTrustedRes.ok &&
          emptyTrustedRes.statusCode === 400 &&
          emptyTrustedRes.errorCode === 'AGE_GROUPS_REQUIRED',
        'saveTrustedChannelsAsync must reject explicit empty ageGroups with 400 AGE_GROUPS_REQUIRED',
      );

      const multiTrustedRes = await extService.saveTrustedChannelsAsync(superAdminActor, [
        {
          id: 'tc_teen_youth',
          name: 'کانال نوجوان و جوان',
          platform: 'eitaa',
          url: 'https://eitaa.com/teen_youth',
          topic: 'فکر و اندیشه',
          ageGroups: ['teen', 'youth'],
          isActive: true,
          sortOrder: 1,
        },
        {
          id: 'tc_child_only',
          name: 'کانال ویژه کودک',
          platform: 'bale',
          url: 'https://ble.ir/child_only',
          topic: 'قصه',
          ageGroups: ['child'],
          isActive: true,
          sortOrder: 2,
        },
        {
          id: 'tc_all_three',
          name: 'کانال خانواده و همه سنین',
          platform: 'aparat',
          url: 'https://www.aparat.com/all_ages_channel',
          topic: 'خانواده',
          ageGroups: ['child', 'teen', 'youth'],
          isActive: true,
          sortOrder: 3,
        },
      ]);
      const reloadedTrusted = await extService.listPublicTrustedChannelsAsync();
      assert(
        multiTrustedRes.ok &&
          reloadedTrusted.length === 3 &&
          JSON.stringify(reloadedTrusted[0].ageGroups) ===
            JSON.stringify(['teen', 'youth']) &&
          reloadedTrusted[0].ageGroupKey === 'all' &&
          JSON.stringify(reloadedTrusted[1].ageGroups) === JSON.stringify(['child']) &&
          reloadedTrusted[1].ageGroupKey === 'child',
        'Multi-select trusted channel ageGroups must save and reload accurately',
      );

      // 5. Submit multi-age Channel Suggestion & 1-click promote preserves exact ageGroups
      const emptySuggestionRes =
        await participationService.submitChannelSuggestionAsync(memberActor, {
          channelName: 'کانال تست بدون رده',
          platform: 'eitaa',
          channelLinkOrHandle: '@test_empty_age',
          mainTopic: 'آموزش',
          ageGroups: [],
        });
      assert(
        !emptySuggestionRes.ok &&
          emptySuggestionRes.statusCode === 400 &&
          emptySuggestionRes.errorCode === 'AGE_GROUPS_REQUIRED',
        'submitChannelSuggestionAsync must reject empty ageGroups with 400 AGE_GROUPS_REQUIRED',
      );

      const multiSuggestionRes =
        await participationService.submitChannelSuggestionAsync(memberActor, {
          channelName: 'کانال کودک و نوجوان',
          platform: 'eitaa',
          channelLinkOrHandle: '@child_teen_edu',
          mainTopic: 'تربیت',
          ageGroups: ['child', 'teen'],
          description: 'محتوای قصه و مهارت مناسب کودک و نوجوان',
        });
      assert(
        multiSuggestionRes.ok &&
          multiSuggestionRes.data !== undefined &&
          JSON.stringify(multiSuggestionRes.data.payload.ageGroups) ===
            JSON.stringify(['child', 'teen']),
        'submitChannelSuggestionAsync must persist multi-select ageGroups',
      );

      const promoteRes =
        await participationService.approveAndPromoteChannelSuggestionAsync(
          superAdminActor,
          multiSuggestionRes.data!.id,
        );
      const afterPromote = await extService.listPublicTrustedChannelsAsync();
      const promotedItem = afterPromote.find(
        (ch) => ch.name === 'کانال کودک و نوجوان',
      );
      assert(
        promoteRes.ok &&
          promotedItem !== undefined &&
          JSON.stringify(promotedItem.ageGroups) === JSON.stringify(['child', 'teen']),
        '1-click approveAndPromoteChannelSuggestionAsync must copy exact ageGroups array to Trusted Channels',
      );

      // 6. Zero-Leak Child Safety on Trusted Channels directory
      const childFiltered = filterTrustedChannelsForAgeContext(afterPromote, 'child');
      assert(
        childFiltered.length === 3 &&
          childFiltered.every((ch) => ch.ageGroups.includes('child')) &&
          !childFiltered.some((ch) => ch.id === 'tc_teen_youth'),
        'Child active filter must enforce zero-leak and exclude teen/youth-only channels',
      );
      const youthFiltered = filterTrustedChannelsForAgeContext(afterPromote, 'youth');
      const unfiltered = filterTrustedChannelsForAgeContext(afterPromote, null);
      assert(
        youthFiltered.length === 4 && unfiltered.length === 4,
        'Non-child filters and null filter must not hide channels under child-only zero-leak rule',
      );

      // 7. Standalone Admin Cultural Vow route & RBAC without touching ALL_PERMISSION_KEYS
      const vowRoute = findAdminRouteSpec('/admin/cultural-vow');
      assert(
        vowRoute !== null &&
          vowRoute.id === 'cultural-vow' &&
          vowRoute.hash === '#/admin/cultural-vow' &&
          vowRoute.labelKey === 'admin.nav.culturalVow' &&
          Array.isArray(vowRoute.requirement) &&
          vowRoute.requirement.every((perm) =>
            (ALL_PERMISSION_KEYS as readonly string[]).includes(perm),
          ),
        'Standalone /admin/cultural-vow route must be registered using only existing ALL_PERMISSION_KEYS',
      );
      assert(
        canSeeAdminNavItem(superAdminActor, [], vowRoute!.requirement) &&
          canSeeAdminNavItem(settingsStaffActor, ['requests.manage'], vowRoute!.requirement) &&
          canSeeAdminNavItem(settingsStaffActor, ['settings.manage'], vowRoute!.requirement) &&
          !canSeeAdminNavItem(
            settingsStaffActor,
            ['comments.moderate'],
            vowRoute!.requirement,
          ) &&
          !canSeeAdminNavItem(memberActor, ['requests.manage'], vowRoute!.requirement),
        'canSeeAdminNavItem must allow SuperAdmin and Staff with requests.manage or settings.manage, and deny others/Member',
      );

      // Staff with settings.manage can access listAdminCulturalVowsAsync via authorizeAnyPermission
      const staffVowList =
        await participationService.listAdminCulturalVowsAsync(settingsStaffActor);
      assert(
        staffVowList.ok && Array.isArray(staffVowList.data),
        'listAdminCulturalVowsAsync must allow Staff authorized via settings.manage/requests.manage',
      );
    },
  },
  {
    id: 'stage48.uxPack3ExpertQaAndAiStub',
    nameKey: 'tests.stage48.uxPack3ExpertQaAndAiStub.name',
    descriptionKey: 'tests.stage48.uxPack3ExpertQaAndAiStub.desc',
    run: async () => {
      // 1. Immutable guardrails locked
      assert(
        envConfig.databaseVersion === 35,
        `DB_VERSION must stay 35, got ${envConfig.databaseVersion}`,
      );
      assert(
        FEATURE_FLAG_KEYS.length === 7 && ALL_PERMISSION_KEYS.length === 10,
        'FEATURE_FLAG_KEYS (7) and ALL_PERMISSION_KEYS (10) must stay unchanged',
      );

      // Setup in-memory repos & services
      const settingsMap = new Map<string, SiteSetting>();
      const requestRecords: ContentRequestItem[] = [];
      let nextRequestId = 1;

      const fixedClock: IClock = {
        now: () => new Date('2026-10-05T10:00:00.000Z'),
        nowUtcIso: () => '2026-10-05T10:00:00.000Z',
        nowJalali: () => '1405/07/13 13:30',
        toJalali: () => '1405/07/13 13:30',
      };
      const noopLogger = {
        info: () => undefined,
        warn: () => undefined,
        error: () => undefined,
        debug: () => undefined,
      } as unknown as ILogger;
      const mockAdminRepo = {
        getSiteSettingByKey: async (key: string) => settingsMap.get(key) ?? null,
        upsertSiteSetting: async (setting: SiteSetting) => {
          settingsMap.set(setting.key, setting);
          return setting;
        },
        upsertSiteSettings: async (settings: SiteSetting[]) => {
          for (const setting of settings) {
            settingsMap.set(setting.key, setting);
          }
        },
        getAllSiteSettings: async () => Array.from(settingsMap.values()),
        addAuditLog: async () => 1,
      } as unknown as IAdminRepository;
      const mockRequestRepo: IContentRequestRepository = {
        createContentRequest: async (input) => {
          const item: ContentRequestItem = { ...input, id: nextRequestId++ };
          requestRecords.push(item);
          return item;
        },
        getAllContentRequests: async () => [...requestRecords],
        getContentRequestsByUserId: async (userId) =>
          requestRecords.filter((r) => r.userId === userId),
        getContentRequestById: async (id) =>
          requestRecords.find((r) => r.id === id) ?? null,
        updateContentRequest: async (item) => {
          const idx = requestRecords.findIndex((r) => r.id === item.id);
          if (idx >= 0) {
            requestRecords[idx] = item;
          }
        },
        deleteContentRequest: async (id) => {
          const idx = requestRecords.findIndex((r) => r.id === id);
          if (idx >= 0) {
            requestRecords.splice(idx, 1);
          }
        },
      };
      const mockFileStorage = {
        saveAsync: async () => {
          throw new Error('Not expected');
        },
        readAsync: async () => null,
        deleteAsync: async () => {},
      } as unknown as IFileStorage;

      const superAdminActor: AppUser = {
        id: 1,
        email: 'admin@rassam.local',
        normalizedEmail: 'admin@rassam.local',
        emailConfirmed: true,
        phoneNumber: null,
        normalizedPhoneNumber: null,
        phoneNumberConfirmed: false,
        passwordHash: '',
        passwordSalt: '',
        displayName: 'مدیر کل',
        ageGroupId: null,
        personalizationEnabled: true,
        mustChangePassword: false,
        isActive: true,
        role: 'SuperAdmin',
        failedLoginCount: 0,
        lockoutEnd: null,
        createdAt: '2026-01-01T00:00:00.000Z',
        lastLoginAt: null,
      };
      const moderatorStaffActor: AppUser = {
        ...superAdminActor,
        id: 33,
        email: 'moderator33@rassam.local',
        normalizedEmail: 'moderator33@rassam.local',
        displayName: 'ناظر نظرات',
        role: 'Staff',
      };
      const memberA: AppUser = {
        ...superAdminActor,
        id: 101,
        email: 'member101@rassam.local',
        normalizedEmail: 'member101@rassam.local',
        displayName: 'کاربر الف',
        role: 'Member',
      };
      const memberB: AppUser = {
        ...superAdminActor,
        id: 102,
        email: 'member102@rassam.local',
        normalizedEmail: 'member102@rassam.local',
        displayName: 'کاربر ب',
        role: 'Member',
      };
      const inactiveMember: AppUser = {
        ...memberA,
        id: 103,
        isActive: false,
      };

      const mockPolicy = {
        authorizePermission: async (actor: AppUser | null) => ({
          allowed: actor !== null && actor.role === 'SuperAdmin',
          statusCode: actor !== null && actor.role === 'SuperAdmin' ? 200 : 403,
          reason: actor !== null && actor.role === 'SuperAdmin' ? 'OK' : 'FORBIDDEN',
        }),
        authorizeAnyPermission: async (
          actor: AppUser | null,
          permissions: readonly string[],
        ) => {
          const allowed =
            actor !== null &&
            (actor.role === 'SuperAdmin' ||
              (actor.id === moderatorStaffActor.id &&
                permissions.includes('comments.moderate')));
          return {
            allowed,
            statusCode: allowed ? 200 : 403,
            reason: allowed ? 'OK' : 'FORBIDDEN',
          };
        },
      } as unknown as PermissionPolicyService;

      const extService = new ExtensionSettingsService(
        mockAdminRepo,
        mockPolicy,
        noopLogger,
      );
      const participationService = new AudienceParticipationService({
        contentRequestRepository: mockRequestRepo,
        adminRepository: mockAdminRepo,
        fileStorage: mockFileStorage,
        extensionSettingsService: extService,
        permissionPolicyService: mockPolicy,
        clock: fixedClock,
        logger: noopLogger,
      });
      const expertQaService = new ExpertQaService({
        contentRequestRepository: mockRequestRepo,
        adminRepository: mockAdminRepo,
        permissionPolicyService: mockPolicy,
        clock: fixedClock,
        logger: noopLogger,
      });

      // 2. Categories start 100% EMPTY (zero hardcoded defaults)
      const initialCategories = await expertQaService.listCategoriesAsync();
      assert(
        initialCategories.length === 0,
        `Expert Q&A categories must start completely empty ([]), got ${initialCategories.length}`,
      );

      // Admin-only category CRUD: create, rename, reorder
      const guestCreateCat = await expertQaService.createCategoryAsync(
        memberA,
        'موضوع غیرمجاز',
      );
      assert(
        !guestCreateCat.ok && guestCreateCat.statusCode === 403,
        'Member must be forbidden from creating Q&A categories',
      );

      const cat1 = await expertQaService.createCategoryAsync(
        superAdminActor,
        'پرسش‌های کاربردی سایت',
      );
      const cat2 = await expertQaService.createCategoryAsync(
        moderatorStaffActor,
        'تربیتی و خانواده',
      );
      assert(
        cat1.ok &&
          cat2.ok &&
          cat1.data?.id !== cat2.data?.id &&
          cat1.data?.order === 0 &&
          cat2.data?.order === 1,
        'Authorized staff/admin must be able to create Q&A categories',
      );

      const dupCat = await expertQaService.createCategoryAsync(
        superAdminActor,
        'تربیتی و خانواده',
      );
      assert(
        !dupCat.ok && dupCat.statusCode === 400,
        'Duplicate category title must be rejected',
      );

      const renamedCat1 = await expertQaService.updateCategoryAsync(
        superAdminActor,
        cat1.data!.id,
        'راهنمای استفاده از رسام',
      );
      assert(
        renamedCat1.ok && renamedCat1.data?.title === 'راهنمای استفاده از رسام',
        'Category rename must persist',
      );

      const reordered = await expertQaService.reorderCategoryAsync(
        superAdminActor,
        cat2.data!.id,
        'up',
      );
      assert(
        reordered.ok &&
          reordered.data?.[0].id === cat2.data!.id &&
          reordered.data?.[1].id === cat1.data!.id,
        'Category reordering must update sortOrder cleanly',
      );

      // 3. Service-level Login Gate for guests & inactive users
      for (const unauth of [null, inactiveMember]) {
        const denySubmit = await expertQaService.submitQuestionAsync(unauth, {
          subject: 'سؤال مهمان',
          questionText: 'آیا مهمان می‌تواند سؤال ثبت کند؟',
        });
        assert(
          !denySubmit.ok &&
            denySubmit.statusCode === 401 &&
            denySubmit.errorCode === 'AUTH_REQUIRED',
          'submitQuestionAsync must reject guest/inactive user with 401 AUTH_REQUIRED',
        );
        const denyMy = await expertQaService.listMyQuestionsAsync(unauth);
        assert(
          !denyMy.ok && denyMy.statusCode === 401 && denyMy.errorCode === 'AUTH_REQUIRED',
          'listMyQuestionsAsync must reject guest/inactive user with 401 AUTH_REQUIRED',
        );
      }

      // 4. Submit personal questions (with and without category / linked content)
      const personalQ = await expertQaService.submitQuestionAsync(memberA, {
        categoryId: cat2.data!.id,
        subject: 'پرسش شخصی تربیتی',
        questionText: 'چگونه زمان تماشای محتوا برای فرزندم را مدیریت کنم؟',
      });
      const contentQ = await expertQaService.submitQuestionAsync(memberA, {
        subject: 'پرسش درباره داستان فیلم',
        questionText: 'پیام اصلی بخش پایانی این فیلم برای کودکان چیست؟',
        contentId: '404',
        contentTitle: 'انیمیشن نمونه کودک',
        contentRouteHash: '#/films/sample-kids-film',
      });
      const memberBQ = await expertQaService.submitQuestionAsync(memberB, {
        categoryId: cat1.data!.id,
        subject: 'پخش زیرنویس انگلیسی',
        questionText: 'چطور زیرنویس دوزبانه را در پخش‌کننده فعال کنم؟',
      });
      assert(
        personalQ.ok &&
          contentQ.ok &&
          memberBQ.ok &&
          personalQ.data?.categoryId === cat2.data!.id &&
          contentQ.data?.categoryId === undefined &&
          contentQ.data?.contentId === '404' &&
          memberBQ.data?.status === 'pending',
        'Authenticated personal questions must persist with optional categoryId and linked content',
      );

      // Pending count accessible by moderator staff via comments.moderate
      const initialPending =
        await expertQaService.countPendingQuestionsAsync(moderatorStaffActor);
      assert(
        initialPending === 3,
        `Expected 3 pending questions for moderator, got ${initialPending}`,
      );

      // 5. Personal expert answers visible ONLY to owning user (and admin desk)
      const replyPersonal = await expertQaService.answerQuestionAsync(
        moderatorStaffActor,
        personalQ.data!.id,
        {
          answerText: 'پاسخ اختصاصی کارشناس تربیتی برای شما.',
          answeredByName: 'کارشناس تربیتی رسام',
        },
      );
      const replyContent = await expertQaService.answerQuestionAsync(
        superAdminActor,
        contentQ.data!.id,
        {
          answerText: 'پیام اصلی فیلم تقویت دوستی و همکاری میان کودکان است.',
          answeredByName: 'کارشناس کودک و نوجوان',
        },
      );
      assert(
        replyPersonal.ok &&
          replyPersonal.data?.status === 'answered' &&
          replyContent.ok &&
          replyContent.data?.status === 'answered',
        'Expert replies must mark personal questions as answered',
      );

      const memberAMine = await expertQaService.listMyQuestionsAsync(memberA);
      const memberBMine = await expertQaService.listMyQuestionsAsync(memberB);
      assert(
        memberAMine.ok &&
          memberAMine.data?.length === 2 &&
          memberAMine.data.some(
            (q) =>
              q.id === personalQ.data!.id &&
              q.answerText === 'پاسخ اختصاصی کارشناس تربیتی برای شما.',
          ) &&
          memberBMine.ok &&
          memberBMine.data?.length === 1 &&
          !memberBMine.data.some((q) => q.id === personalQ.data!.id),
        'listMyQuestionsAsync must isolate personal questions and answers strictly per owning user',
      );

      // Answering a personal question NEVER exposes it in public FAQs automatically
      const faqsBeforeCreate = await expertQaService.listPublicFaqsAsync();
      assert(
        faqsBeforeCreate.length === 0,
        'Answered personal questions must never automatically appear in public FAQs',
      );

      // 6. Admin FAQ CRUD + Zero-Leak Child Safety + Anonymized Promote-to-FAQ
      const badFaqNoAge = await expertQaService.createFaqAsync(superAdminActor, {
        question: 'سؤال بدون رده سنی',
        answer: 'پاسخ آزمایشی بدون رده سنی',
        ageGroups: [],
      });
      assert(
        !badFaqNoAge.ok &&
          badFaqNoAge.statusCode === 400 &&
          badFaqNoAge.errorCode === 'AGE_GROUPS_REQUIRED',
        'Creating an FAQ with empty ageGroups must fail with 400 AGE_GROUPS_REQUIRED',
      );

      const youthFaq = await expertQaService.createFaqAsync(superAdminActor, {
        categoryId: cat1.data!.id,
        question: 'چگونه محتواهای تحلیلی جوان و بزرگسال را فیلتر کنیم؟',
        answer: 'از نوار فیلتر رده سنی گزینه جوان و بزرگسال را انتخاب کنید.',
        ageGroups: ['teen', 'youth'],
        isActive: true,
      });
      const inactiveChildFaq = await expertQaService.createFaqAsync(
        superAdminActor,
        {
          question: 'سؤال غیرفعال کودک',
          answer: 'این مورد نباید در فهرست عمومی نمایش داده شود.',
          ageGroups: ['child'],
          isActive: false,
        },
      );
      assert(
        youthFaq.ok && inactiveChildFaq.ok && inactiveChildFaq.data?.isActive === false,
        'Admin FAQ creation must succeed for valid payloads',
      );

      // Promote answered content-linked question to an ANONYMIZED public FAQ
      const promoted = await expertQaService.promoteQuestionToFaqAsync(
        superAdminActor,
        contentQ.data!.id,
        {
          question: 'پیام اصلی انیمیشن نمونه کودک چیست؟',
          answer: 'این انیمیشن بر تقویت دوستی و کمک به دیگران تأکید دارد.',
          categoryId: cat2.data!.id,
          contentId: '404',
          contentTitle: 'انیمیشن نمونه کودک',
          contentRouteHash: '#/films/sample-kids-film',
          ageGroups: ['child', 'teen'],
          isActive: true,
        },
      );
      assert(
        promoted.ok &&
          promoted.data?.faq.contentId === '404' &&
          promoted.data?.question.promotedFaqId === promoted.data?.faq.id &&
          !('userId' in promoted.data!.faq) &&
          !('userDisplayName' in promoted.data!.faq),
        'promoteQuestionToFaqAsync must create an anonymized FAQ linked to content and stamp promotedFaqId on source question',
      );

      // Zero-leak Child Safety on listPublicFaqsAsync
      const allPublicFaqs = await expertQaService.listPublicFaqsAsync();
      const childPublicFaqs = await expertQaService.listPublicFaqsAsync({
        ageGroupFilter: 'child',
      });
      const contentChildFaqs = await expertQaService.listPublicFaqsAsync({
        contentId: '404',
        ageGroupFilter: 'child',
      });
      assert(
        allPublicFaqs.length === 2 &&
          childPublicFaqs.length === 1 &&
          childPublicFaqs[0].id === promoted.data!.faq.id &&
          !childPublicFaqs.some((f) => f.id === youthFaq.data!.id) &&
          !childPublicFaqs.some((f) => f.id === inactiveChildFaq.data!.id) &&
          contentChildFaqs.length === 1 &&
          contentChildFaqs[0].contentId === '404',
        'Zero-leak child safety must return ONLY active child-approved FAQs in child mode and exclude inactive/non-child FAQs',
      );

      // 7. Complete isolation of BOTH expert_qa AND expert_faq from standard contentRequests & UX Pack 2 lists
      assert(
        requestRecords.length === 6 &&
          requestRecords.every(
            (r) =>
              (r.recordType === 'expert_qa' || r.recordType === 'expert_faq') &&
              !isStandardContentRequest(r),
          ),
        'expert_qa and expert_faq records must never pass isStandardContentRequest filter',
      );
      const [subs, suggs, vows] = await Promise.all([
        participationService.listAdminContentSubmissionsAsync(superAdminActor),
        participationService.listAdminChannelSuggestionsAsync(superAdminActor),
        participationService.listAdminCulturalVowsAsync(superAdminActor),
      ]);
      assert(
        subs.ok &&
          subs.data?.length === 0 &&
          suggs.ok &&
          suggs.data?.length === 0 &&
          vows.ok &&
          vows.data?.length === 0,
        'expert_qa and expert_faq records must be completely isolated from submissions, channel suggestions, and cultural vows',
      );

      // 8. Safe category deletion unlinks categoryId from existing questions & FAQs without deleting them
      const delCat2 = await expertQaService.deleteCategoryAsync(
        superAdminActor,
        cat2.data!.id,
      );
      const remainingCats = await expertQaService.listCategoriesAsync();
      const adminQsAfterDel =
        await expertQaService.listAdminQuestionsAsync(superAdminActor);
      const adminFaqsAfterDel =
        await expertQaService.listAllFaqsAsync(superAdminActor);
      assert(
        delCat2.ok &&
          remainingCats.length === 1 &&
          adminQsAfterDel.ok &&
          adminQsAfterDel.data?.length === 3 &&
          adminQsAfterDel.data.find((q) => q.id === personalQ.data!.id)?.categoryId ===
            undefined &&
          adminFaqsAfterDel.ok &&
          adminFaqsAfterDel.data?.length === 3 &&
          adminFaqsAfterDel.data.find((f) => f.id === promoted.data!.faq.id)?.categoryId ===
            undefined,
        'Deleting a category must safely clear categoryId on linked questions and FAQs without deleting those records',
      );

      // Close & delete question lifecycle
      const closedQ = await expertQaService.closeQuestionAsync(
        superAdminActor,
        memberBQ.data!.id,
      );
      const deletedQ = await expertQaService.deleteQuestionAsync(
        superAdminActor,
        memberBQ.data!.id,
      );
      assert(
        closedQ.ok && closedQ.data?.status === 'closed' && deletedQ.ok,
        'Admin must be able to close and delete personal questions',
      );

      // 9. Standalone #/admin/expert-qa route & RBAC without touching ALL_PERMISSION_KEYS
      const expertRoute = findAdminRouteSpec('/admin/expert-qa');
      assert(
        expertRoute !== null &&
          expertRoute.id === 'expert-qa' &&
          expertRoute.hash === '#/admin/expert-qa' &&
          Array.isArray(expertRoute.requirement) &&
          expertRoute.requirement.every((p) =>
            (ALL_PERMISSION_KEYS as readonly string[]).includes(p),
          ),
        'Standalone /admin/expert-qa route must use only existing ALL_PERMISSION_KEYS',
      );
      assert(
        canSeeAdminNavItem(superAdminActor, [], expertRoute!.requirement) &&
          canSeeAdminNavItem(
            moderatorStaffActor,
            ['comments.moderate'],
            expertRoute!.requirement,
          ) &&
          canSeeAdminNavItem(
            moderatorStaffActor,
            ['requests.manage'],
            expertRoute!.requirement,
          ) &&
          !canSeeAdminNavItem(
            moderatorStaffActor,
            ['backup.manage'],
            expertRoute!.requirement,
          ) &&
          !canSeeAdminNavItem(memberA, ['requests.manage'], expertRoute!.requirement),
        'Admin Expert Q&A sidebar RBAC must allow SuperAdmin & authorized Staff only',
      );

      // 10. Extension toggles, AI daily quota (1..50), and OfflineStubAiAdapter (zero network / zero secrets)
      const defaultFlags = await extService.getPublicExtensionFlagsAsync();
      assert(
        defaultFlags.expertQaEnabled === true &&
          defaultFlags.aiAssistantPlaceholderEnabled === false &&
          defaultFlags.aiDailyQuotaPerUser === 3,
        'Default Pack 3 extension flags must be ExpertQa=true, AiPlaceholder=false, AiDailyQuota=3',
      );

      const toggleOff = await extService.setExtensionFlagAsync(
        superAdminActor,
        EXTENSION_EXPERT_QA_ENABLED_KEY,
        false,
      );
      const toggleAiOn = await extService.setExtensionFlagAsync(
        superAdminActor,
        EXTENSION_AI_ASSISTANT_PLACEHOLDER_ENABLED_KEY,
        true,
      );
      const badQuotaLow = await extService.saveAiDailyQuotaPerUserAsync(
        superAdminActor,
        0,
      );
      const badQuotaHigh = await extService.saveAiDailyQuotaPerUserAsync(
        superAdminActor,
        51,
      );
      const goodQuota = await extService.saveAiDailyQuotaPerUserAsync(
        superAdminActor,
        10,
      );
      assert(
        toggleOff.ok &&
          toggleOff.data?.expertQaEnabled === false &&
          toggleAiOn.ok &&
          toggleAiOn.data?.aiAssistantPlaceholderEnabled === true &&
          !badQuotaLow.ok &&
          badQuotaLow.statusCode === 400 &&
          !badQuotaHigh.ok &&
          badQuotaHigh.statusCode === 400 &&
          goodQuota.ok &&
          goodQuota.data?.aiDailyQuotaPerUser === 10,
        'Extension toggles and AI daily quota (1..50) must validate and persist cleanly',
      );

      const aiStub = new OfflineStubAiAdapter();
      const aiStatus = aiStub.getStatus(10);
      const aiQuota = await aiStub.checkQuota(memberA.id, 10);
      const aiResp = await aiStub.askAboutContent(
        {
          contentId: '404',
          question: 'خلاصه این کلیپ چیست؟',
          language: 'fa',
          ageGroup: 'child',
          contextExcerpt: 'متن نمونه زیرنویس',
          userId: memberA.id,
        },
        10,
      );
      assert(
        aiStub.mode === 'stub_disabled' &&
          aiStatus.mode === 'stub_disabled' &&
          aiStatus.isEnabled === false &&
          aiStatus.dailyQuotaPerUser === 10 &&
          aiQuota.allowed === false &&
          aiQuota.reasonCode === 'ADAPTER_DISABLED' &&
          aiQuota.dailyLimit === 10 &&
          !aiResp.ok &&
          aiResp.statusCode === 501 &&
          aiResp.errorCode === 'AI_ASSISTANT_OFFLINE_STUB',
        'OfflineStubAiAdapter must remain offline, disabled by default, and secret-free',
      );
    },
  },
  {
    id: 'stage48.uxPack4AClubCoreAndRewards',
    nameKey: 'tests.stage48.uxPack4AClubCoreAndRewards.name',
    descriptionKey: 'tests.stage48.uxPack4AClubCoreAndRewards.desc',
    run: async () => {
      // 1. Immutable guardrails locked
      assert(
        envConfig.databaseVersion === 35,
        `Club Part 4-A must keep DB_VERSION locked at 35, got ${envConfig.databaseVersion}`,
      );
      assert(
        FEATURE_FLAG_KEYS.length === 7,
        `FEATURE_FLAG_KEYS must stay 7, got ${FEATURE_FLAG_KEYS.length}`,
      );
      assert(
        ALL_PERMISSION_KEYS.length === 10,
        `ALL_PERMISSION_KEYS must stay 10, got ${ALL_PERMISSION_KEYS.length}`,
      );

      // Movable clock for multi-day calendar streak testing
      let currentIso = '2026-11-01T10:00:00.000Z';
      const movableClock: IClock = {
        now: () => new Date(currentIso),
        nowUtcIso: () => currentIso,
        nowJalali: () => '1405/08/10 13:30',
        toJalali: () => '1405/08/10 13:30',
      };

      const settingsMap = new Map<string, SiteSetting>();
      const requestRecords: ContentRequestItem[] = [];
      let nextRequestId = 1;

      const noopLogger = {
        info: () => undefined,
        warn: () => undefined,
        error: () => undefined,
        debug: () => undefined,
      } as unknown as ILogger;

      const mockAdminRepo = {
        getSiteSettingByKey: async (key: string) => settingsMap.get(key) ?? null,
        upsertSiteSetting: async (setting: SiteSetting) => {
          settingsMap.set(setting.key, setting);
          return setting;
        },
        upsertSiteSettings: async (settings: SiteSetting[]) => {
          for (const setting of settings) {
            settingsMap.set(setting.key, setting);
          }
        },
        getAllSiteSettings: async () => Array.from(settingsMap.values()),
        addAuditLog: async () => 1,
      } as unknown as IAdminRepository;

      const mockRequestRepo: IContentRequestRepository = {
        createContentRequest: async (input) => {
          const item: ContentRequestItem = { ...input, id: nextRequestId++ };
          requestRecords.push(item);
          return item;
        },
        getAllContentRequests: async () => [...requestRecords],
        getContentRequestsByUserId: async (userId) =>
          requestRecords.filter((r) => r.userId === userId),
        getContentRequestById: async (id) =>
          requestRecords.find((r) => r.id === id) ?? null,
        updateContentRequest: async (item) => {
          const idx = requestRecords.findIndex((r) => r.id === item.id);
          if (idx >= 0) {
            requestRecords[idx] = item;
          }
        },
        deleteContentRequest: async (id) => {
          const idx = requestRecords.findIndex((r) => r.id === id);
          if (idx >= 0) {
            requestRecords.splice(idx, 1);
          }
        },
      };

      const mockFileStorage = {
        saveAsync: async () => {
          throw new Error('Not expected');
        },
        readAsync: async () => null,
        deleteAsync: async () => {},
      } as unknown as IFileStorage;

      const superAdminActor: AppUser = {
        id: 1,
        email: 'admin@rassam.local',
        normalizedEmail: 'admin@rassam.local',
        emailConfirmed: true,
        phoneNumber: null,
        normalizedPhoneNumber: null,
        phoneNumberConfirmed: false,
        passwordHash: '',
        passwordSalt: '',
        displayName: 'مدیر کل',
        ageGroupId: null,
        personalizationEnabled: true,
        mustChangePassword: false,
        isActive: true,
        role: 'SuperAdmin',
        failedLoginCount: 0,
        lockoutEnd: null,
        createdAt: '2026-01-01T00:00:00.000Z',
        lastLoginAt: null,
      };
      const settingsStaffActor: AppUser = {
        ...superAdminActor,
        id: 41,
        email: 'staff41@rassam.local',
        normalizedEmail: 'staff41@rassam.local',
        displayName: 'کارشناس تنظیمات',
        role: 'Staff',
      };
      const memberA: AppUser = {
        ...superAdminActor,
        id: 201,
        email: 'member201@rassam.local',
        normalizedEmail: 'member201@rassam.local',
        displayName: 'عضو کلاب الف',
        role: 'Member',
      };
      const memberB: AppUser = {
        ...superAdminActor,
        id: 202,
        email: 'member202@rassam.local',
        normalizedEmail: 'member202@rassam.local',
        displayName: 'عضو کلاب ب',
        role: 'Member',
      };
      const inactiveMember: AppUser = {
        ...memberA,
        id: 203,
        isActive: false,
      };

      const mockPolicy = {
        authorizePermission: async (actor: AppUser | null) => ({
          allowed: actor !== null && actor.role === 'SuperAdmin',
          statusCode: actor !== null && actor.role === 'SuperAdmin' ? 200 : 403,
          reason: actor !== null && actor.role === 'SuperAdmin' ? 'OK' : 'FORBIDDEN',
        }),
        authorizeAnyPermission: async (
          actor: AppUser | null,
          permissions: readonly string[],
        ) => {
          const allowed =
            actor !== null &&
            (actor.role === 'SuperAdmin' ||
              (actor.id === settingsStaffActor.id &&
                permissions.includes('settings.manage')));
          return {
            allowed,
            statusCode: allowed ? 200 : 403,
            reason: allowed ? 'OK' : 'FORBIDDEN',
          };
        },
      } as unknown as PermissionPolicyService;

      const extService = new ExtensionSettingsService(
        mockAdminRepo,
        mockPolicy,
        noopLogger,
      );
      const clubAdapter = new LocalPreviewClubAdapter(
        mockRequestRepo,
        movableClock,
      );
      const clubService = new ClubService({
        adapter: clubAdapter,
        adminRepository: mockAdminRepo,
        extensionSettingsService: extService,
        permissionPolicyService: mockPolicy,
        clock: movableClock,
        logger: noopLogger,
      });
      const participationService = new AudienceParticipationService({
        contentRequestRepository: mockRequestRepo,
        adminRepository: mockAdminRepo,
        fileStorage: mockFileStorage,
        extensionSettingsService: extService,
        permissionPolicyService: mockPolicy,
        clock: movableClock,
        logger: noopLogger,
      });
      const expertQaService = new ExpertQaService({
        contentRequestRepository: mockRequestRepo,
        adminRepository: mockAdminRepo,
        permissionPolicyService: mockPolicy,
        clock: movableClock,
        logger: noopLogger,
      });

      // 2. Extension.ClubModuleEnabled MUST default to FALSE and block all claims while OFF
      const defaultFlags = await extService.getPublicExtensionFlagsAsync();
      assert(
        defaultFlags.clubModuleEnabled === false,
        'Extension.ClubModuleEnabled must default to false',
      );
      const disabledDash = await clubService.getUserDashboardAsync(memberA);
      const disabledDaily = await clubService.claimDailyLoginRewardAsync(memberA);
      const disabledView = await clubService.claimContentRewardAsync(memberA, {
        contentId: 'c-1',
        contentTitle: 'کلیپ نمونه',
        format: 'Video',
        watchedPercent: 80,
        activeSeconds: 45,
      });
      const disabledSubGrant =
        await clubService.grantApprovedContentSubmissionRewardAsync(superAdminActor, {
          submissionId: 901,
          targetUserId: memberA.id,
          targetUserDisplayName: memberA.displayName,
          submissionTitle: 'محتوای تستی',
        });
      assert(
        !disabledDash.ok &&
          disabledDash.statusCode === 403 &&
          disabledDash.errorCode === 'CLUB_DISABLED' &&
          !disabledDaily.ok &&
          disabledDaily.statusCode === 403 &&
          !disabledView.ok &&
          disabledView.statusCode === 403 &&
          disabledSubGrant.ok &&
          disabledSubGrant.data?.granted === false &&
          disabledSubGrant.data?.reasonCode === 'CLUB_DISABLED',
        'Club module must block claims and skip approval grants while Extension.ClubModuleEnabled is false',
      );

      // Enable Club module via ExtensionSettingsService
      const enableRes = await extService.setExtensionFlagAsync(
        superAdminActor,
        EXTENSION_CLUB_MODULE_ENABLED_KEY,
        true,
      );
      assert(
        enableRes.ok && enableRes.data?.clubModuleEnabled === true,
        'Admin must be able to enable Extension.ClubModuleEnabled',
      );

      // Guest & inactive member rejected with 401 AUTH_REQUIRED
      for (const unauth of [null, inactiveMember]) {
        const denyDash = await clubService.getUserDashboardAsync(unauth);
        const denyClaim = await clubService.claimDailyLoginRewardAsync(unauth);
        assert(
          !denyDash.ok &&
            denyDash.statusCode === 401 &&
            denyDash.errorCode === 'AUTH_REQUIRED' &&
            !denyClaim.ok &&
            denyClaim.statusCode === 401,
          'Club endpoints must reject guests and inactive accounts with 401 AUTH_REQUIRED',
        );
      }

      // 3. Admin rules validation & customization
      const memberEditRules = await clubService.saveRulesConfigAsync(
        memberA,
        DEFAULT_CLUB_RULES_CONFIG,
      );
      assert(
        !memberEditRules.ok && memberEditRules.statusCode === 403,
        'Member must be forbidden from editing Club rules',
      );

      const badRules = await clubService.saveRulesConfigAsync(superAdminActor, {
        ...DEFAULT_CLUB_RULES_CONFIG,
        minMediaWatchPercent: 5, // invalid (< 10)
      });
      assert(
        !badRules.ok && badRules.statusCode === 400,
        'Invalid Club rules must be rejected with 400',
      );

      const customStreak: [number, number, number, number, number, number, number] = [
        4, 8, 12, 16, 20, 30, 40,
      ];
      const savedRulesRes = await clubService.saveRulesConfigAsync(
        settingsStaffActor,
        {
          contentViewCoins: 10,
          minMediaWatchPercent: 60,
          minNonMediaViewSeconds: 30,
          dailyContentCoinCap: 20,
          gameCompleteCoins: 15,
          minGameDurationSeconds: 25,
          dailyGameCoinCap: 30,
          approvedContentSubmissionCoins: 45,
          approvedNonFinancialVowCoins: 55,
          dailyTotalCoinCap: 60,
          dailyStreakRewards: customStreak,
        },
      );
      assert(
        savedRulesRes.ok &&
          savedRulesRes.data?.contentViewCoins === 10 &&
          savedRulesRes.data?.dailyStreakRewards[6] === 40,
        'Authorized staff must be able to save custom Club rules',
      );

      // 4. 7-Day progressive daily login streak lifecycle (same-day block, Days 1..7, Day 8 wrap, missed-day reset)
      let expectedBalanceA = 0;
      for (let dayIdx = 0; dayIdx < 7; dayIdx++) {
        currentIso = `2026-11-0${dayIdx + 1}T10:00:00.000Z`;
        const claim = await clubService.claimDailyLoginRewardAsync(memberA);
        expectedBalanceA += customStreak[dayIdx];
        assert(
          claim.ok &&
            claim.data?.dayIndex === dayIdx + 1 &&
            claim.data.coinsGranted === customStreak[dayIdx] &&
            claim.data.balance === expectedBalanceA,
          `Day ${dayIdx + 1} daily streak claim must grant ${customStreak[dayIdx]} coins`,
        );

        // Same-day duplicate must be blocked
        const dupSameDay = await clubService.claimDailyLoginRewardAsync(memberA);
        assert(
          !dupSameDay.ok &&
            dupSameDay.statusCode === 400 &&
            dupSameDay.errorCode === 'ALREADY_CLAIMED_TODAY',
          `Duplicate daily claim on Day ${dayIdx + 1} must be rejected`,
        );
      }

      // Day 8 (consecutive after Day 7) wraps cleanly back to Day 1
      currentIso = '2026-11-08T10:00:00.000Z';
      const day8Wrap = await clubService.claimDailyLoginRewardAsync(memberA);
      expectedBalanceA += customStreak[0];
      assert(
        day8Wrap.ok &&
          day8Wrap.data?.dayIndex === 1 &&
          day8Wrap.data.coinsGranted === customStreak[0] &&
          day8Wrap.data.balance === expectedBalanceA,
        'After completing Day 7, the next calendar day must wrap cleanly to Day 1',
      );

      // Day 9 -> Day 2, then skip Day 10 and claim on Day 11 -> resets to Day 1
      currentIso = '2026-11-09T10:00:00.000Z';
      const day9 = await clubService.claimDailyLoginRewardAsync(memberA);
      expectedBalanceA += customStreak[1];
      assert(
        day9.ok && day9.data?.dayIndex === 2,
        'Consecutive day after wrap must advance to Day 2',
      );

      currentIso = '2026-11-11T10:00:00.000Z'; // missed Nov 10
      const afterGap = await clubService.claimDailyLoginRewardAsync(memberA);
      expectedBalanceA += customStreak[0];
      assert(
        afterGap.ok &&
          afterGap.data?.dayIndex === 1 &&
          afterGap.data.coinsGranted === customStreak[0] &&
          afterGap.data.balance === expectedBalanceA,
        'Missing a calendar day must reset daily streak back to Day 1',
      );

      // 5. Anti-cheat Content View/Read rewards (Video %, Article seconds, External media fallback, dedup & dailyContentCoinCap)
      currentIso = '2026-11-15T10:00:00.000Z';
      const lowVideo = await clubService.claimContentRewardAsync(memberB, {
        contentId: 'vid-10',
        contentTitle: 'ویدیوی آموزشی ۱',
        format: 'Video',
        watchedPercent: 59,
        activeSeconds: 40,
      });
      assert(
        !lowVideo.ok &&
          lowVideo.statusCode === 400 &&
          lowVideo.errorCode === 'THRESHOLD_NOT_MET',
        'Video watched below minMediaWatchPercent must be rejected with 400 THRESHOLD_NOT_MET',
      );

      const okVideo = await clubService.claimContentRewardAsync(memberB, {
        contentId: 'vid-10',
        contentTitle: 'ویدیوی آموزشی ۱',
        format: 'Video',
        watchedPercent: 60,
        activeSeconds: 60,
      });
      const dupVideo = await clubService.claimContentRewardAsync(memberB, {
        contentId: 'vid-10',
        contentTitle: 'ویدیوی آموزشی ۱',
        format: 'Video',
        watchedPercent: 95,
        activeSeconds: 95,
      });
      assert(
        okVideo.ok &&
          okVideo.data?.granted === true &&
          okVideo.data.coinsGranted === 10 &&
          dupVideo.ok &&
          dupVideo.data?.granted === false &&
          dupVideo.data.reasonCode === 'ALREADY_CLAIMED',
        'Video >= minMediaWatchPercent must grant once and deduplicate same contentId',
      );

      const shortArticle = await clubService.claimContentRewardAsync(memberB, {
        contentId: 'art-20',
        contentTitle: 'مقاله نمونه',
        format: 'Article',
        activeSeconds: 20,
      });
      const okArticle = await clubService.claimContentRewardAsync(memberB, {
        contentId: 'art-20',
        contentTitle: 'مقاله نمونه',
        format: 'Article',
        activeSeconds: 30,
      });
      assert(
        !shortArticle.ok &&
          shortArticle.statusCode === 400 &&
          shortArticle.errorCode === 'THRESHOLD_NOT_MET' &&
          okArticle.ok &&
          okArticle.data?.granted === true &&
          okArticle.data.coinsGranted === 10 &&
          okArticle.data.balance === 20,
        'Non-media content must enforce minNonMediaViewSeconds and grant once',
      );

      // 3rd unique content today hits dailyContentCoinCap (20) — also checks external media fallback
      const cappedContent = await clubService.claimContentRewardAsync(memberB, {
        contentId: 'ext-30',
        contentTitle: 'فیلم خارجی بدون مدت',
        format: 'Film',
        isExternalMediaWithoutDuration: true,
        activeSeconds: 35,
      });
      assert(
        cappedContent.ok &&
          cappedContent.data?.granted === false &&
          cappedContent.data.reasonCode === 'DAILY_CATEGORY_CAP_REACHED',
        'dailyContentCoinCap must block extra content coins on the same day',
      );

      // 6. Educational Game Completion rewards (independent of Game Score/Leaderboard)
      const shortGame = await clubService.claimGameCompleteRewardAsync(memberB, {
        gameId: 501,
        gameTitle: 'بازی جمع و تفریق',
        sessionId: 'sess-short',
        elapsedSeconds: 10,
      });
      const okGame1 = await clubService.claimGameCompleteRewardAsync(memberB, {
        gameId: 501,
        gameTitle: 'بازی جمع و تفریق',
        sessionId: 'sess-1',
        elapsedSeconds: 25,
      });
      const dupGame1 = await clubService.claimGameCompleteRewardAsync(memberB, {
        gameId: 501,
        gameTitle: 'بازی جمع و تفریق',
        sessionId: 'sess-1',
        elapsedSeconds: 40,
      });
      const okGame2 = await clubService.claimGameCompleteRewardAsync(memberB, {
        gameId: 501,
        gameTitle: 'بازی جمع و تفریق',
        sessionId: 'sess-2',
        elapsedSeconds: 30,
      });
      const cappedGame3 = await clubService.claimGameCompleteRewardAsync(memberB, {
        gameId: 501,
        gameTitle: 'بازی جمع و تفریق',
        sessionId: 'sess-3',
        elapsedSeconds: 30,
      });
      assert(
        !shortGame.ok &&
          shortGame.statusCode === 400 &&
          shortGame.errorCode === 'MIN_GAME_DURATION_NOT_MET' &&
          okGame1.ok &&
          okGame1.data?.granted === true &&
          okGame1.data.coinsGranted === 15 &&
          dupGame1.ok &&
          dupGame1.data?.granted === false &&
          dupGame1.data.reasonCode === 'ALREADY_CLAIMED' &&
          okGame2.ok &&
          okGame2.data?.granted === true &&
          okGame2.data.balance === 50 &&
          cappedGame3.ok &&
          cappedGame3.data?.granted === false &&
          cappedGame3.data.reasonCode === 'DAILY_CATEGORY_CAP_REACHED',
        'Game coins must enforce minGameDurationSeconds, per-session dedup, and dailyGameCoinCap',
      );

      // 7. Daily total automatic cap vs Admin-approved rewards (cap-exempt & idempotent) + Financial vow HARD BAN
      // Member B has 50 auto coins today (dailyTotalCoinCap = 60); claim Day 1 streak (+4 -> 54).
      const memberBDaily = await clubService.claimDailyLoginRewardAsync(memberB);
      assert(
        memberBDaily.ok && memberBDaily.data?.balance === 54,
        'Member B daily login should bring today auto coins to 54',
      );
      // Lower dailyTotalCoinCap to 54 so Member B is right at the automatic daily cap
      await clubService.saveRulesConfigAsync(superAdminActor, {
        contentViewCoins: 10,
        minMediaWatchPercent: 60,
        minNonMediaViewSeconds: 30,
        dailyContentCoinCap: 100,
        gameCompleteCoins: 15,
        minGameDurationSeconds: 25,
        dailyGameCoinCap: 100,
        approvedContentSubmissionCoins: 45,
        approvedNonFinancialVowCoins: 55,
        dailyTotalCoinCap: 54,
        dailyStreakRewards: customStreak,
      });

      const autoCapped = await clubService.claimContentRewardAsync(memberB, {
        contentId: 'book-99',
        contentTitle: 'کتاب نمونه',
        format: 'Book',
        activeSeconds: 45,
      });
      assert(
        autoCapped.ok &&
          autoCapped.data?.granted === false &&
          autoCapped.data.reasonCode === 'DAILY_TOTAL_CAP_REACHED',
        'Automatic activities must stop once dailyTotalCoinCap is reached',
      );

      // Admin-approved content submission MUST bypass dailyTotalCoinCap & be idempotent
      const subReward1 = await clubService.grantApprovedContentSubmissionRewardAsync(
        superAdminActor,
        {
          submissionId: 501,
          targetUserId: memberB.id,
          targetUserDisplayName: memberB.displayName,
          submissionTitle: 'کلیپ ارسالی مفید',
        },
      );
      const subRewardDup =
        await clubService.grantApprovedContentSubmissionRewardAsync(superAdminActor, {
          submissionId: 501,
          targetUserId: memberB.id,
          targetUserDisplayName: memberB.displayName,
          submissionTitle: 'کلیپ ارسالی مفید',
        });
      assert(
        subReward1.ok &&
          subReward1.data?.granted === true &&
          subReward1.data.coinsGranted === 45 &&
          subReward1.data.balance === 99 &&
          subRewardDup.ok &&
          subRewardDup.data?.granted === false &&
          subRewardDup.data.reasonCode === 'ALREADY_CLAIMED',
        'Approved content submission must grant once (bypassing dailyTotalCoinCap) and remain idempotent',
      );

      // Admin-approved NON-FINANCIAL cultural vow MUST bypass dailyTotalCoinCap & be idempotent
      const vowReward1 = await clubService.grantApprovedNonFinancialVowRewardAsync(
        superAdminActor,
        {
          vowId: 701,
          vowKind: 'participation',
          targetUserId: memberB.id,
          targetUserDisplayName: memberB.displayName,
          vowTitle: 'ترجمه و زیرنویس محتوا',
        },
      );
      const vowRewardDup = await clubService.grantApprovedNonFinancialVowRewardAsync(
        superAdminActor,
        {
          vowId: 701,
          vowKind: 'participation',
          targetUserId: memberB.id,
          targetUserDisplayName: memberB.displayName,
          vowTitle: 'ترجمه و زیرنویس محتوا',
        },
      );
      assert(
        vowReward1.ok &&
          vowReward1.data?.granted === true &&
          vowReward1.data.coinsGranted === 55 &&
          vowReward1.data.balance === 154 &&
          vowRewardDup.ok &&
          vowRewardDup.data?.granted === false &&
          vowRewardDup.data.reasonCode === 'ALREADY_CLAIMED',
        'Approved non-financial cultural vow must grant once (bypassing dailyTotalCoinCap) and remain idempotent',
      );

      // FINANCIAL donation vow MUST NEVER earn Club coins (hard 400 rejection)
      const financialVowAttempt =
        await clubService.grantApprovedNonFinancialVowRewardAsync(superAdminActor, {
          vowId: 702,
          vowKind: 'donation',
          targetUserId: memberB.id,
          targetUserDisplayName: memberB.displayName,
          vowTitle: 'کمک مالی',
        });
      const memberBDashAfter = await clubService.getUserDashboardAsync(memberB);
      assert(
        !financialVowAttempt.ok &&
          financialVowAttempt.statusCode === 400 &&
          financialVowAttempt.errorCode === 'FINANCIAL_VOW_NOT_ELIGIBLE' &&
          memberBDashAfter.ok &&
          memberBDashAfter.data?.balance === 154,
        'Financial donation cultural vow must be strictly rejected (400 FINANCIAL_VOW_NOT_ELIGIBLE) and never add coins',
      );

      // 8. Complete record isolation from standard requests, participation & Expert Q&A
      const stdRequests = requestRecords.filter(isStandardContentRequest);
      const userSubs = await participationService.listAdminContentSubmissionsAsync(
        superAdminActor,
      );
      const channelSugs =
        await participationService.listAdminChannelSuggestionsAsync(superAdminActor);
      const vows =
        await participationService.listAdminCulturalVowsAsync(superAdminActor);
      const qaQuestions =
        await expertQaService.listAdminQuestionsAsync(superAdminActor);
      const publicFaqs = await expertQaService.listPublicFaqsAsync();
      assert(
        requestRecords.length > 0 &&
          stdRequests.length === 0 &&
          userSubs.ok &&
          userSubs.data?.length === 0 &&
          channelSugs.ok &&
          channelSugs.data?.length === 0 &&
          vows.ok &&
          vows.data?.length === 0 &&
          qaQuestions.ok &&
          qaQuestions.data?.length === 0 &&
          publicFaqs.length === 0,
        'club_ledger and club_daily_streak records must be 100% isolated from requests, participation, vows, and Expert Q&A',
      );

      // 9. Admin ledger totals & standalone #/admin/club route RBAC
      const adminLedger = await clubService.listAdminLedgerAsync(superAdminActor);
      const totalCoinsGranted = (adminLedger.data ?? []).reduce(
        (sum, e) => sum + (e.delta > 0 ? e.delta : 0),
        0,
      );
      const uniqueMembersCount = new Set(
        (adminLedger.data ?? []).map((e) => e.userId),
      ).size;
      assert(
        adminLedger.ok &&
          adminLedger.data !== undefined &&
          uniqueMembersCount === 2 &&
          totalCoinsGranted === expectedBalanceA + 154,
        'Admin ledger must report accurate totalCoinsGranted and uniqueMembersCount',
      );

      const filteredVowsLedger = await clubService.listAdminLedgerAsync(
        superAdminActor,
        { activityType: 'cultural_vow_participation_approved' },
      );
      assert(
        filteredVowsLedger.ok &&
          filteredVowsLedger.data?.length === 1 &&
          filteredVowsLedger.data[0].userId === memberB.id,
        'Admin ledger activityType filter must return exact matching entries',
      );

      const clubRoute = findAdminRouteSpec('/admin/club');
      assert(
        clubRoute !== null &&
          clubRoute.id === 'club' &&
          clubRoute.hash === '#/admin/club' &&
          Array.isArray(clubRoute.requirement) &&
          clubRoute.requirement.every((p) =>
            (ALL_PERMISSION_KEYS as readonly string[]).includes(p),
          ) &&
          canSeeAdminNavItem(superAdminActor, [], clubRoute.requirement) &&
          canSeeAdminNavItem(
            settingsStaffActor,
            ['settings.manage'],
            clubRoute.requirement,
          ) &&
          canSeeAdminNavItem(
            settingsStaffActor,
            ['requests.manage'],
            clubRoute.requirement,
          ) &&
          !canSeeAdminNavItem(
            settingsStaffActor,
            ['backup.manage'],
            clubRoute.requirement,
          ) &&
          !canSeeAdminNavItem(memberA, ['settings.manage'], clubRoute.requirement),
        'Standalone /admin/club route must enforce existing RBAC permissions without altering ALL_PERMISSION_KEYS',
      );
    },
  },
  {
    id: 'stage48.uxPack4BClubStoreOrdersWheel',
    nameKey: 'tests.stage48.uxPack4BClubStoreOrdersWheel.name',
    descriptionKey: 'tests.stage48.uxPack4BClubStoreOrdersWheel.desc',
    run: async () => {
      // 1. Immutable guardrails locked
      assert(
        envConfig.databaseVersion === 35 &&
          FEATURE_FLAG_KEYS.length === 7 &&
          ALL_PERMISSION_KEYS.length === 10,
        'Part 4-B must keep DB_VERSION=35, FEATURE_FLAG_KEYS=7, and ALL_PERMISSION_KEYS=10 locked',
      );

      const settingsMap = new Map<string, SiteSetting>();
      const requestRecords: ContentRequestItem[] = [];
      let nextRequestId = 1;
      let currentNow = new Date('2026-12-21T10:00:00.000Z');

      const mockClock: IClock = {
        now: () => new Date(currentNow.getTime()),
        nowUtcIso: () => currentNow.toISOString(),
        nowJalali: () => '1405/09/30 13:30',
        toJalali: () => '1405/09/30 13:30',
      };
      const noopLogger = {
        info: () => undefined,
        warn: () => undefined,
        error: () => undefined,
        debug: () => undefined,
      } as unknown as ILogger;
      const mockAdminRepo = {
        getSiteSettingByKey: async (key: string) => settingsMap.get(key) ?? null,
        upsertSiteSetting: async (setting: SiteSetting) => {
          settingsMap.set(setting.key, setting);
          return setting;
        },
        upsertSiteSettings: async (settings: SiteSetting[]) => {
          for (const setting of settings) {
            settingsMap.set(setting.key, setting);
          }
        },
        getAllSiteSettings: async () => Array.from(settingsMap.values()),
        addAuditLog: async () => 1,
      } as unknown as IAdminRepository;
      const mockRequestRepo: IContentRequestRepository = {
        createContentRequest: async (input) => {
          const item: ContentRequestItem = { ...input, id: nextRequestId++ };
          requestRecords.push(item);
          return item;
        },
        getAllContentRequests: async () => [...requestRecords],
        getContentRequestsByUserId: async (userId) =>
          requestRecords.filter((r) => r.userId === userId),
        getContentRequestById: async (id) =>
          requestRecords.find((r) => r.id === id) ?? null,
        updateContentRequest: async (item) => {
          const idx = requestRecords.findIndex((r) => r.id === item.id);
          if (idx >= 0) {
            requestRecords[idx] = item;
          }
        },
        deleteContentRequest: async (id) => {
          const idx = requestRecords.findIndex((r) => r.id === id);
          if (idx >= 0) {
            requestRecords.splice(idx, 1);
          }
        },
      };
      const mockFileStorage = {
        saveAsync: async () => {
          throw new Error('Not expected in Part 4-B test');
        },
        readAsync: async () => null,
        deleteAsync: async () => {},
      } as unknown as IFileStorage;
      const mockPolicy = {
        authorizePermission: async (actor: AppUser | null) => ({
          allowed: actor !== null && actor.role === 'SuperAdmin',
          statusCode: actor !== null && actor.role === 'SuperAdmin' ? 200 : 403,
          reason: actor !== null && actor.role === 'SuperAdmin' ? 'OK' : 'FORBIDDEN',
        }),
        authorizeAnyPermission: async (actor: AppUser | null) => ({
          allowed: actor !== null && actor.role === 'SuperAdmin',
          statusCode: actor !== null && actor.role === 'SuperAdmin' ? 200 : 403,
          reason: actor !== null && actor.role === 'SuperAdmin' ? 'OK' : 'FORBIDDEN',
        }),
      } as unknown as PermissionPolicyService;

      const superAdmin: AppUser = {
        id: 1,
        email: 'admin@rassam.local',
        normalizedEmail: 'admin@rassam.local',
        emailConfirmed: true,
        phoneNumber: null,
        normalizedPhoneNumber: null,
        phoneNumberConfirmed: false,
        passwordHash: '',
        passwordSalt: '',
        displayName: 'مدیر کل',
        ageGroupId: null,
        personalizationEnabled: true,
        mustChangePassword: false,
        isActive: true,
        role: 'SuperAdmin',
        failedLoginCount: 0,
        lockoutEnd: null,
        createdAt: '2026-01-01T00:00:00.000Z',
        lastLoginAt: null,
      };
      const memberA: AppUser = {
        ...superAdmin,
        id: 601,
        email: 'club4b_a@rassam.local',
        normalizedEmail: 'club4b_a@rassam.local',
        displayName: 'عضو کلاب الف',
        role: 'Member',
      };
      const memberZero: AppUser = {
        ...superAdmin,
        id: 602,
        email: 'club4b_b@rassam.local',
        normalizedEmail: 'club4b_b@rassam.local',
        displayName: 'عضو کلاب بدون سکه',
        role: 'Member',
      };

      const extService = new ExtensionSettingsService(
        mockAdminRepo,
        mockPolicy,
        noopLogger,
      );
      const adapter = new LocalPreviewClubAdapter(mockRequestRepo, mockClock);
      const clubService = new ClubService({
        adapter,
        adminRepository: mockAdminRepo,
        extensionSettingsService: extService,
        permissionPolicyService: mockPolicy,
        clock: mockClock,
        logger: noopLogger,
      });
      const participationService = new AudienceParticipationService({
        contentRequestRepository: mockRequestRepo,
        adminRepository: mockAdminRepo,
        fileStorage: mockFileStorage,
        extensionSettingsService: extService,
        permissionPolicyService: mockPolicy,
        clock: mockClock,
        logger: noopLogger,
      });
      const expertQaService = new ExpertQaService({
        contentRequestRepository: mockRequestRepo,
        adminRepository: mockAdminRepo,
        permissionPolicyService: mockPolicy,
        clock: mockClock,
        logger: noopLogger,
      });

      // Enable Club module for testing
      await extService.setExtensionFlagAsync(
        superAdmin,
        EXTENSION_CLUB_MODULE_ENABLED_KEY,
        true,
      );

      // 2. Empty defaults (100% admin-controlled, zero hardcoded pre-populated store items or wheel slices)
      const defaultItems = await clubService.listStoreItemsAsync();
      const defaultWheel = await clubService.getWheelConfigAsync();
      assert(
        defaultItems.length === 0 && defaultWheel.segments.length === 0,
        'Default StoreItems and WheelConfig.segments must both start completely empty ([])',
      );

      // 3. Store image Magic Bytes security (strict SVG ban, valid PNG/WebP/JPG accepted)
      assert(
        validateClubStoreImageBytes(VALID_PNG_BYTES, 'book.png').valid &&
          validateClubStoreImageBytes(VALID_WEBP_BYTES, 'gift.webp').valid &&
          validateClubStoreImageBytes(VALID_JPEG_BYTES, 'card.jpg').valid,
        'Valid PNG/WebP/JPEG store images must pass Magic Bytes validation',
      );
      const svgBytes = new TextEncoder().encode(
        '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
      );
      const svgExtCheck = validateClubStoreImageBytes(VALID_PNG_BYTES, 'bad.svg');
      const spoofedSvgCheck = validateClubStoreImageBytes(svgBytes, 'fake.png');
      assert(
        !svgExtCheck.valid &&
          svgExtCheck.errorCode === 'SVG_FORBIDDEN' &&
          !spoofedSvgCheck.valid &&
          spoofedSvgCheck.errorCode === 'SVG_FORBIDDEN',
        'SVG files and spoofed SVG-as-PNG payloads must be strictly rejected with SVG_FORBIDDEN',
      );
      const oversizedBytes = new Uint8Array(CLUB_STORE_IMAGE_MAX_RAW_BYTES + 16);
      oversizedBytes.set(VALID_PNG_BYTES, 0);
      assert(
        validateClubStoreImageBytes(oversizedBytes, 'huge.png').errorCode ===
          'FILE_TOO_LARGE',
        'Store images exceeding 512 KB must fail with FILE_TOO_LARGE',
      );

      const validPngDataUrl = `data:image/png;base64,${encodeBytesToBase64(VALID_PNG_BYTES)}`;
      const svgDataUrl = `data:image/svg+xml;base64,${encodeBytesToBase64(svgBytes)}`;
      assert(
        validateClubStoreImageDataUrl(validPngDataUrl).valid &&
          !validateClubStoreImageDataUrl(svgDataUrl).valid,
        'validateClubStoreImageDataUrl must allow verified PNG data URL and block SVG data URL',
      );

      const badImgItem = await clubService.saveStoreItemAsync(superAdmin, {
        title: 'کالای با تصویر SVG',
        coinPrice: 20,
        stock: 5,
        isActive: true,
        imageDataUrl: svgDataUrl,
      });
      assert(
        !badImgItem.ok && badImgItem.errorCode === 'INVALID_ITEM_IMAGE',
        'saveStoreItemAsync must reject SVG imageDataUrl',
      );

      const createdItemRes = await clubService.saveStoreItemAsync(superAdmin, {
        title: 'کتاب هدیه فرهنگی رسام',
        description: 'نسخه چاپی ویژه اعضای فعال کلاب',
        coinPrice: 40,
        stock: 2,
        isActive: true,
        deliveryHint: 'کد پیگیری تا ۲۴ ساعت ثبت می‌شود',
        imageDataUrl: validPngDataUrl,
      });
      assert(
        createdItemRes.ok &&
          createdItemRes.data !== undefined &&
          createdItemRes.data.stock === 2 &&
          createdItemRes.data.imageDataUrl === validPngDataUrl,
        'Admin must be able to create a valid StoreItem with verified PNG image',
      );
      const itemId = createdItemRes.data!.id;

      // 4. Store purchase: guest 401, insufficient balance, stock decrement, out-of-stock, delivery & idempotent cancel/refund
      const guestBuy = await clubService.purchaseStoreItemAsync(null, { itemId });
      assert(
        !guestBuy.ok && guestBuy.statusCode === 401,
        'Guest store purchase must return 401 AUTH_REQUIRED',
      );

      const poorBuy = await clubService.purchaseStoreItemAsync(memberA, { itemId });
      assert(
        !poorBuy.ok && poorBuy.errorCode === 'INSUFFICIENT_BALANCE',
        'Purchase with insufficient balance must fail without altering stock',
      );

      // Grant 100 coins to memberA (4 approved submissions x 25 = 100 coins)
      for (let s = 1; s <= 4; s += 1) {
        await clubService.grantApprovedContentSubmissionRewardAsync(superAdmin, {
          submissionId: 900 + s,
          targetUserId: memberA.id,
          targetUserDisplayName: memberA.displayName,
          submissionTitle: `محتوای تأییدشده ${s}`,
        });
      }
      assert(
        (await adapter.getUserBalance(memberA.id)) === 100,
        'memberA starting balance must equal 100 coins',
      );

      const validShippingInfo = {
        recipientName: 'عضو فعال الف',
        mobilePhone: '09123456789',
        provinceCity: 'تهران / تهران',
        fullAddress: 'تهران، خیابان انقلاب، کوچه فرهنگی، پلاک ۱۲، واحد ۴',
        postalCode: '1234567890',
        userNote: 'ارسال به آیدی @member_a',
      };
      const buy1 = await clubService.purchaseStoreItemAsync(memberA, {
        itemId,
        userNote: 'ارسال به آیدی @member_a',
        shippingInfo: validShippingInfo,
      });
      assert(
        buy1.ok &&
          buy1.data?.purchased === true &&
          buy1.data.newBalance === 60 &&
          buy1.data.order?.source === 'store' &&
          buy1.data.order?.status === 'pending_delivery' &&
          buy1.data.order?.userNote === 'ارسال به آیدی @member_a' &&
          buy1.data.order?.shippingInfo?.postalCode === '1234567890' &&
          buy1.data.updatedItem?.stock === 1,
        'First store purchase must deduct 40 coins, decrement stock 2->1, and create pending_delivery order with shippingInfo',
      );

      const buy2 = await clubService.purchaseStoreItemAsync(memberA, {
        itemId,
        shippingInfo: validShippingInfo,
      });
      assert(
        buy2.ok &&
          buy2.data?.newBalance === 20 &&
          buy2.data.updatedItem?.stock === 0,
        'Second store purchase must bring balance to 20 and stock to 0',
      );

      // Grant 50 more coins so balance is 70, verify OUT_OF_STOCK still blocks
      await clubService.grantApprovedContentSubmissionRewardAsync(superAdmin, {
        submissionId: 999,
        targetUserId: memberA.id,
        targetUserDisplayName: memberA.displayName,
        submissionTitle: 'محتوای اضافه',
      });
      await clubService.grantApprovedContentSubmissionRewardAsync(superAdmin, {
        submissionId: 1000,
        targetUserId: memberA.id,
        targetUserDisplayName: memberA.displayName,
        submissionTitle: 'محتوای اضافه ۲',
      });
      const buy3 = await clubService.purchaseStoreItemAsync(memberA, { itemId });
      assert(
        !buy3.ok && buy3.errorCode === 'OUT_OF_STOCK',
        'Purchase when item stock is 0 must fail with OUT_OF_STOCK',
      );

      // Admin marks order 1 delivered with adminNote
      const order1Id = buy1.data!.order!.id;
      const order2Id = buy2.data!.order!.id;
      const deliverRes = await clubService.updateOrderStatusAsync(superAdmin, {
        orderId: order1Id,
        status: 'delivered',
        adminNote: 'کد هدیه شما: RASSAM-4B-2026',
      });
      assert(
        deliverRes.ok &&
          deliverRes.data?.order.status === 'delivered' &&
          deliverRes.data.order.adminNote === 'کد هدیه شما: RASSAM-4B-2026',
        'Admin must be able to mark order delivered with visible adminNote',
      );

      // Admin cancels order 2 with coin refund & stock restore, then repeats to verify 100% idempotency
      const balanceBeforeCancel = await adapter.getUserBalance(memberA.id); // 70
      const cancelOnce = await clubService.updateOrderStatusAsync(superAdmin, {
        orderId: order2Id,
        status: 'cancelled',
        adminNote: 'لغو به درخواست کاربر',
        refundCoinsOnCancel: true,
        restoreStockOnCancel: true,
      });
      const stockAfterCancel1 = (await clubService.listStoreItemsAsync()).find(
        (it) => it.id === itemId,
      )?.stock;
      const balanceAfterCancel1 = await adapter.getUserBalance(memberA.id);
      assert(
        cancelOnce.ok &&
          cancelOnce.data?.refundedCoins === 40 &&
          cancelOnce.data.stockRestoredNow === true &&
          cancelOnce.data.order.refunded === true &&
          balanceAfterCancel1 === balanceBeforeCancel + 40 &&
          stockAfterCancel1 === 1,
        'Cancelling store order must refund 40 coins and restore 1 unit of stock',
      );

      const cancelTwice = await clubService.updateOrderStatusAsync(superAdmin, {
        orderId: order2Id,
        status: 'cancelled',
        adminNote: 'لغو مجدد',
        refundCoinsOnCancel: true,
        restoreStockOnCancel: true,
      });
      const stockAfterCancel2 = (await clubService.listStoreItemsAsync()).find(
        (it) => it.id === itemId,
      )?.stock;
      const balanceAfterCancel2 = await adapter.getUserBalance(memberA.id);
      assert(
        cancelTwice.ok &&
          cancelTwice.data?.refundedCoins === 0 &&
          cancelTwice.data.stockRestoredNow === false &&
          balanceAfterCancel2 === balanceAfterCancel1 &&
          stockAfterCancel2 === 1,
        'Repeated cancel/refund calls on the same order must be strictly idempotent (zero double refund or double stock restore)',
      );

      // 5. Wheel of Fortune: guest 401, <2 segments blocked, free/paid quotas, deterministic weighted outcomes
      const guestSpin = await clubService.spinWheelAsync(null);
      assert(
        !guestSpin.ok && guestSpin.statusCode === 401,
        'Guest wheel spin must return 401 AUTH_REQUIRED',
      );

      const noSegSpin = await clubService.spinWheelAsync(memberA);
      assert(
        !noSegSpin.ok && noSegSpin.errorCode === 'INSUFFICIENT_SEGMENTS',
        'Wheel spin with fewer than 2 active segments must fail with INSUFFICIENT_SEGMENTS',
      );

      const saveWheelRes = await clubService.saveWheelConfigAsync(superAdmin, {
        enabled: true,
        freeSpinsPerDay: 1,
        paidSpinEnabled: true,
        paidSpinCoinCost: 15,
        maxPaidSpinsPerDay: 2,
        segments: [
          {
            id: 'w_coins',
            label: '۲۰ سکه',
            rewardType: 'coins',
            coinAmount: 20,
            weight: 40,
            colorHex: '#0f766e',
            isActive: true,
          },
          {
            id: 'w_prize',
            label: 'هدیه فرهنگی',
            rewardType: 'custom_prize',
            prizeTitle: 'پک هدیه گردونه رسام',
            weight: 40,
            colorHex: '#b45309',
            isActive: true,
          },
          {
            id: 'w_empty',
            label: 'شانس مجدد',
            rewardType: 'empty',
            weight: 20,
            colorHex: '#64748b',
            isActive: true,
          },
        ],
      });
      assert(
        saveWheelRes.ok && saveWheelRes.data?.segments.length === 3,
        'Admin must be able to save valid WheelConfig with 3 active segments',
      );

      // Spin 1 (free): random=0.1 -> cumulative 40/100 -> w_coins (+20)
      const balBeforeWheel = await adapter.getUserBalance(memberA.id); // 110
      const spin1 = await clubService.spinWheelAsync(memberA, currentNow, () => 0.1);
      assert(
        spin1.ok &&
          spin1.data?.spun === true &&
          spin1.data.spinMode === 'free' &&
          spin1.data.segmentIndex === 0 &&
          spin1.data.coinsSpent === 0 &&
          spin1.data.coinsWon === 20 &&
          spin1.data.newBalance === balBeforeWheel + 20 &&
          spin1.data.status.freeSpinsRemainingToday === 0 &&
          spin1.data.status.nextSpinMode === 'paid',
        'First wheel spin must use free quota and award +20 coins immediately',
      );

      // Spin 2 (paid, -15 coins): random=0.5 -> cumulative 80/100 -> w_prize (ClubOrder source:'wheel', coinCost:0)
      const spin2 = await clubService.spinWheelAsync(memberA, currentNow, () => 0.5);
      assert(
        spin2.ok &&
          spin2.data?.spun === true &&
          spin2.data.spinMode === 'paid' &&
          spin2.data.segmentIndex === 1 &&
          spin2.data.coinsSpent === 15 &&
          spin2.data.coinsWon === 0 &&
          spin2.data.newBalance === balBeforeWheel + 20 - 15 &&
          spin2.data.order?.source === 'wheel' &&
          spin2.data.order?.coinCost === 0 &&
          spin2.data.order?.itemTitle === 'پک هدیه گردونه رسام' &&
          spin2.data.status.paidSpinsRemainingToday === 1,
        'Second wheel spin must debit 15 coins and create a pending wheel custom_prize order',
      );

      // Spin 3 (paid, -15 coins): random=0.95 -> w_empty (no reward, no order)
      const spin3 = await clubService.spinWheelAsync(memberA, currentNow, () => 0.95);
      assert(
        spin3.ok &&
          spin3.data?.spun === true &&
          spin3.data.segmentIndex === 2 &&
          spin3.data.coinsSpent === 15 &&
          spin3.data.coinsWon === 0 &&
          spin3.data.orderId === undefined &&
          spin3.data.status.paidSpinsRemainingToday === 0 &&
          spin3.data.status.canSpin === false,
        'Third wheel spin on empty slice must debit 15 coins with no reward or order',
      );

      // Spin 4 (same day): DAILY_LIMIT_REACHED
      const spin4 = await clubService.spinWheelAsync(memberA, currentNow, () => 0.1);
      assert(
        !spin4.ok && spin4.errorCode === 'DAILY_LIMIT_REACHED',
        'Fourth spin on the same day must be blocked with DAILY_LIMIT_REACHED',
      );

      // Member with 0 coins after using free spin cannot take paid spin -> INSUFFICIENT_BALANCE
      await clubService.spinWheelAsync(memberZero, currentNow, () => 0.95); // free empty spin
      const paidNoCoins = await clubService.spinWheelAsync(
        memberZero,
        currentNow,
        () => 0.1,
      );
      assert(
        !paidNoCoins.ok && paidNoCoins.errorCode === 'INSUFFICIENT_BALANCE',
        'Paid wheel spin with 0 balance must fail with INSUFFICIENT_BALANCE',
      );

      // Next calendar day: free quota resets cleanly
      currentNow = new Date('2026-12-22T10:00:00.000Z');
      const nextDayStatus = await clubService.getWheelUserStatusAsync(
        memberA,
        currentNow,
      );
      assert(
        nextDayStatus.ok &&
          nextDayStatus.data?.freeSpinsRemainingToday === 1 &&
          nextDayStatus.data.nextSpinMode === 'free',
        'Wheel daily free spin quota must reset on the next calendar day',
      );

      // Verify SVG wheel target rotation math lands exact slice midpoint at 12 o'clock (0 mod 360)
      const targetRot = computeWheelTargetRotation(0, 1, 6, 5); // slice 1 center at 90 deg -> needs +270 mod 360
      assert(
        targetRot === 2070 && ((90 + targetRot) % 360) === 0,
        'computeWheelTargetRotation must align target slice center exactly under 12-o-clock pointer',
      );

      // 6. Complete isolation: club_order & club_wheel_spin must NEVER leak into classic requests, participation, vows, Q&A, or ledger
      const stdRequests = requestRecords.filter(isStandardContentRequest);
      const userSubs = await participationService.listAdminContentSubmissionsAsync(
        superAdmin,
      );
      const channelSugs =
        await participationService.listAdminChannelSuggestionsAsync(superAdmin);
      const vows =
        await participationService.listAdminCulturalVowsAsync(superAdmin);
      const qaQuestions =
        await expertQaService.listAdminQuestionsAsync(superAdmin);
      const publicFaqs = await expertQaService.listPublicFaqsAsync();
      const adminOrders = await clubService.listAdminOrdersAsync(superAdmin);
      const memberOrders = await clubService.listUserOrdersAsync(memberA);
      assert(
        stdRequests.length === 0 &&
          userSubs.data?.length === 0 &&
          channelSugs.data?.length === 0 &&
          vows.data?.length === 0 &&
          qaQuestions.data?.length === 0 &&
          publicFaqs.length === 0 &&
          adminOrders.ok &&
          adminOrders.data?.length === 3 &&
          memberOrders.ok &&
          memberOrders.data?.length === 3,
        'club_order and club_wheel_spin records must remain 100% isolated from all other systems and expose exact 3 orders (2 store + 1 wheel)',
      );
    },
  },
  {
    id: 'stage48.uxPack4BPatchDeliveryAndWheel',
    nameKey: 'tests.stage48.uxPack4BPatchDeliveryAndWheel.name',
    descriptionKey: 'tests.stage48.uxPack4BPatchDeliveryAndWheel.desc',
    run: async () => {
      // 1. Immutable guardrails locked
      assert(
        envConfig.databaseVersion === 35 &&
          FEATURE_FLAG_KEYS.length === 7 &&
          ALL_PERMISSION_KEYS.length === 10,
        'Part 4-B Patch must keep DB_VERSION=35, FEATURE_FLAG_KEYS=7, and ALL_PERMISSION_KEYS=10 locked',
      );

      // 2. Setup isolated in-memory repositories + real-behavior in-memory IFileStorage
      const settingsMap = new Map<string, SiteSetting>();
      const requestRecords: ContentRequestItem[] = [];
      const storedFiles = new Map<string, { meta: StoredFileMetadata; bytes: Uint8Array }>();
      let nextRequestId = 1;
      let nextFileSeq = 1;
      let currentNow = new Date('2026-12-22T09:00:00.000Z');

      const mockClock: IClock = {
        now: () => new Date(currentNow.getTime()),
        nowUtcIso: () => currentNow.toISOString(),
        nowJalali: () => '1405/10/01 12:30',
        toJalali: () => '1405/10/01 12:30',
      };
      const noopLogger = {
        info: () => undefined,
        warn: () => undefined,
        error: () => undefined,
        debug: () => undefined,
      } as unknown as ILogger;
      const mockAdminRepo = {
        getSiteSettingByKey: async (key: string) => settingsMap.get(key) ?? null,
        upsertSiteSetting: async (setting: SiteSetting) => {
          settingsMap.set(setting.key, setting);
          return setting;
        },
        upsertSiteSettings: async (settings: SiteSetting[]) => {
          for (const s of settings) {
            settingsMap.set(s.key, s);
          }
        },
        getAllSiteSettings: async () => Array.from(settingsMap.values()),
        addAuditLog: async () => 1,
      } as unknown as IAdminRepository;
      const mockRequestRepo: IContentRequestRepository = {
        createContentRequest: async (input) => {
          const item: ContentRequestItem = { ...input, id: nextRequestId++ };
          requestRecords.push(item);
          return item;
        },
        getAllContentRequests: async () => [...requestRecords],
        getContentRequestsByUserId: async (userId) =>
          requestRecords.filter((r) => r.userId === userId),
        getContentRequestById: async (id) =>
          requestRecords.find((r) => r.id === id) ?? null,
        updateContentRequest: async (item) => {
          const idx = requestRecords.findIndex((r) => r.id === item.id);
          if (idx >= 0) {
            requestRecords[idx] = item;
          }
        },
        deleteContentRequest: async (id) => {
          const idx = requestRecords.findIndex((r) => r.id === id);
          if (idx >= 0) {
            requestRecords.splice(idx, 1);
          }
        },
      };
      const mockFileStorage: IFileStorage = {
        saveAsync: async (input) => {
          const ext = input.originalFileName.split('.').pop()?.toLowerCase() || 'bin';
          const storageKey = `club_digital_${nextFileSeq++}.${ext}`;
          const copy = new Uint8Array(input.bytes);
          const meta: StoredFileMetadata = {
            storageKey,
            originalFileName: input.originalFileName,
            extension: ext,
            mimeType: input.contentType,
            sizeBytes: copy.byteLength,
            visibility: input.visibility,
            category: 'document',
            uploadedById: input.uploadedById ?? null,
            createdAt: currentNow.toISOString(),
          };
          storedFiles.set(storageKey, { meta, bytes: copy });
          return meta;
        },
        openReadAsync: async (storageKey) => {
          const entry = storedFiles.get(storageKey);
          if (!entry) return null;
          return {
            metadata: entry.meta,
            bytes: new Uint8Array(entry.bytes),
          };
        },
        openReadRangeAsync: async () => null,
        deleteAsync: async (storageKey) => {
          storedFiles.delete(storageKey);
        },
        existsAsync: async (storageKey) => storedFiles.has(storageKey),
        getMetadataAsync: async (storageKey) =>
          storedFiles.get(storageKey)?.meta ?? null,
        listAllMetadataAsync: async () =>
          Array.from(storedFiles.values()).map((entry) => entry.meta),
      };
      const mockPolicy = {
        authorizePermission: async (actor: AppUser | null) => ({
          allowed: actor !== null && actor.role === 'SuperAdmin',
          statusCode: actor !== null && actor.role === 'SuperAdmin' ? 200 : 403,
          reason: actor !== null && actor.role === 'SuperAdmin' ? 'OK' : 'FORBIDDEN',
        }),
        authorizeAnyPermission: async (actor: AppUser | null) => ({
          allowed: actor !== null && actor.role === 'SuperAdmin',
          statusCode: actor !== null && actor.role === 'SuperAdmin' ? 200 : 403,
          reason: actor !== null && actor.role === 'SuperAdmin' ? 'OK' : 'FORBIDDEN',
        }),
      } as unknown as PermissionPolicyService;

      const superAdmin: AppUser = {
        id: 1,
        email: 'admin@rassam.local',
        normalizedEmail: 'admin@rassam.local',
        emailConfirmed: true,
        phoneNumber: null,
        normalizedPhoneNumber: null,
        phoneNumberConfirmed: false,
        passwordHash: '',
        passwordSalt: '',
        displayName: 'مدیر کل',
        ageGroupId: null,
        personalizationEnabled: true,
        mustChangePassword: false,
        isActive: true,
        role: 'SuperAdmin',
        failedLoginCount: 0,
        lockoutEnd: null,
        createdAt: '2026-01-01T00:00:00.000Z',
        lastLoginAt: null,
      };
      const buyerA: AppUser = {
        ...superAdmin,
        id: 701,
        email: 'buyer_a@rassam.local',
        normalizedEmail: 'buyer_a@rassam.local',
        displayName: 'خریدار الف',
        role: 'Member',
      };
      const otherMemberB: AppUser = {
        ...superAdmin,
        id: 702,
        email: 'member_b@rassam.local',
        normalizedEmail: 'member_b@rassam.local',
        displayName: 'عضو ب',
        role: 'Member',
      };

      const extService = new ExtensionSettingsService(
        mockAdminRepo,
        mockPolicy,
        noopLogger,
      );
      const adapter = new LocalPreviewClubAdapter(mockRequestRepo, mockClock);
      const clubService = new ClubService({
        adapter,
        adminRepository: mockAdminRepo,
        extensionSettingsService: extService,
        permissionPolicyService: mockPolicy,
        fileStorage: mockFileStorage,
        clock: mockClock,
        logger: noopLogger,
      });

      await extService.setExtensionFlagAsync(
        superAdmin,
        EXTENSION_CLUB_MODULE_ENABLED_KEY,
        true,
      );

      // Give buyerA 250 coins (10 approved submissions x 25)
      for (let i = 1; i <= 10; i += 1) {
        await clubService.grantApprovedContentSubmissionRewardAsync(superAdmin, {
          submissionId: 1200 + i,
          targetUserId: buyerA.id,
          targetUserDisplayName: buyerA.displayName,
          submissionTitle: `محتوای تأییدشده ${i}`,
        });
      }

      // 3. Backward compatibility: legacy JSON missing deliveryType defaults cleanly to manual_delivery
      const legacyParsed = parseClubStoreItemsJson(
        JSON.stringify([
          {
            id: 'legacy_1',
            title: 'کالای قدیمی',
            description: 'توضیح قدیمی',
            coinPrice: 20,
            stock: 3,
            isActive: true,
            order: 0,
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        ]),
      );
      assert(
        legacyParsed.length === 1 && legacyParsed[0].deliveryType === 'manual_delivery',
        'Legacy StoreItem JSON without deliveryType must default to manual_delivery',
      );

      // 4. Instant Code — Single Shared Code
      const sharedItemRes = await clubService.saveStoreItemAsync(superAdmin, {
        title: 'کد تخفیف همگانی کتاب',
        coinPrice: 20,
        stock: null,
        deliveryType: 'instant_code',
        codeMode: 'single_shared',
        sharedCode: 'RASSAM-30OFF',
        isActive: true,
      });
      assert(
        sharedItemRes.ok &&
          sharedItemRes.data?.deliveryType === 'instant_code' &&
          sharedItemRes.data.codeMode === 'single_shared' &&
          sharedItemRes.data.sharedCode === 'RASSAM-30OFF',
        'Admin must be able to create single_shared instant_code product',
      );

      const buyShared1 = await clubService.purchaseStoreItemAsync(buyerA, {
        itemId: sharedItemRes.data!.id,
      });
      const buyShared2 = await clubService.purchaseStoreItemAsync(buyerA, {
        itemId: sharedItemRes.data!.id,
      });
      assert(
        buyShared1.ok &&
          buyShared1.data?.order?.status === 'delivered' &&
          buyShared1.data.order.deliveryType === 'instant_code' &&
          buyShared1.data.order.deliveredCode === 'RASSAM-30OFF' &&
          buyShared2.ok &&
          buyShared2.data?.order?.status === 'delivered' &&
          buyShared2.data.order.deliveredCode === 'RASSAM-30OFF',
        'single_shared instant_code purchases must immediately mark order delivered with sharedCode every time',
      );

      // 5. Instant Code — Unique Pool (shift + stock sync + OUT_OF_STOCK + restore on cancel)
      const uniqueItemRes = await clubService.saveStoreItemAsync(superAdmin, {
        title: 'لایسنس یکتای اشتراک ویژه',
        coinPrice: 30,
        stock: 99, // must auto-sync to uniqueCodes.length (2)
        deliveryType: 'instant_code',
        codeMode: 'unique_pool',
        uniqueCodes: ['UNI-AAA-01', 'UNI-BBB-02'],
        isActive: true,
      });
      assert(
        uniqueItemRes.ok &&
          uniqueItemRes.data?.stock === 2 &&
          uniqueItemRes.data.uniqueCodes?.length === 2,
        'unique_pool item stock must automatically equal uniqueCodes.length',
      );
      const uniqueItemId = uniqueItemRes.data!.id;

      const buyUni1 = await clubService.purchaseStoreItemAsync(buyerA, {
        itemId: uniqueItemId,
      });
      const buyUni2 = await clubService.purchaseStoreItemAsync(buyerA, {
        itemId: uniqueItemId,
      });
      const buyUni3 = await clubService.purchaseStoreItemAsync(buyerA, {
        itemId: uniqueItemId,
      });
      assert(
        buyUni1.ok &&
          buyUni1.data?.order?.status === 'delivered' &&
          buyUni1.data.order.deliveredCode === 'UNI-AAA-01' &&
          buyUni1.data.updatedItem?.stock === 1 &&
          buyUni2.ok &&
          buyUni2.data?.order?.status === 'delivered' &&
          buyUni2.data.order.deliveredCode === 'UNI-BBB-02' &&
          buyUni2.data.updatedItem?.stock === 0 &&
          !buyUni3.ok &&
          buyUni3.errorCode === 'OUT_OF_STOCK',
        'unique_pool purchases must pop codes in FIFO order, decrement stock to 0, and block subsequent purchase with OUT_OF_STOCK',
      );

      // Admin cancels buyUni2 with restoreStockOnCancel -> UNI-BBB-02 returned to pool and stock becomes 1
      const cancelUni2 = await clubService.updateOrderStatusAsync(superAdmin, {
        orderId: buyUni2.data!.order!.id,
        status: 'cancelled',
        refundCoinsOnCancel: true,
        restoreStockOnCancel: true,
      });
      const itemAfterRestore = (await clubService.listStoreItemsAsync()).find(
        (it) => it.id === uniqueItemId,
      );
      assert(
        cancelUni2.ok &&
          cancelUni2.data?.stockRestoredNow === true &&
          itemAfterRestore?.stock === 1 &&
          itemAfterRestore.uniqueCodes?.includes('UNI-BBB-02'),
        'Cancelling unique_pool order with restoreStockOnCancel must restore the popped code and stock',
      );

      // 6. Instant Digital File: Magic Bytes validation, SVG & unsafe URL bans, upload, instant order, strict owner/admin download
      const validPdfBytes = new TextEncoder().encode('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF');
      const svgPayload = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
      assert(
        validateClubDigitalFileBytes(validPdfBytes, 'guide.pdf').valid &&
          validateClubDigitalFileBytes(validPdfBytes, 'bad.svg').errorCode === 'SVG_FORBIDDEN' &&
          validateClubDigitalFileBytes(svgPayload, 'spoofed.pdf').errorCode === 'SVG_FORBIDDEN' &&
          validateClubDigitalFileBytes(new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03]), 'fake.pdf').errorCode === 'INVALID_FILE_MAGIC_BYTES' &&
          CLUB_DIGITAL_FILE_MAX_BYTES === 25 * 1024 * 1024 &&
          validateClubExternalHttpsUrl('https://files.rassam.ir/book.pdf').valid &&
          !validateClubExternalHttpsUrl('http://insecure.example.com/a.pdf').valid &&
          !validateClubExternalHttpsUrl('javascript:alert(1)').valid,
        'Digital file Magic Bytes validation must accept valid PDF, strictly reject SVG/spoofed EXE, and enforce https-only external links',
      );

      const uploadSvgAttempt = await clubService.uploadStoreDigitalFileAsync(superAdmin, {
        originalFileName: 'evil.svg',
        bytes: svgPayload,
      });
      assert(
        !uploadSvgAttempt.ok && uploadSvgAttempt.errorCode === 'SVG_FORBIDDEN',
        'uploadStoreDigitalFileAsync must reject SVG files',
      );

      const uploadPdfRes = await clubService.uploadStoreDigitalFileAsync(superAdmin, {
        originalFileName: 'rassam-guide.pdf',
        bytes: validPdfBytes,
      });
      assert(
        uploadPdfRes.ok &&
          uploadPdfRes.data !== undefined &&
          uploadPdfRes.data.fileName === 'rassam-guide.pdf',
        'Admin must be able to upload a verified PDF digital reward file',
      );

      const badUrlFileItem = await clubService.saveStoreItemAsync(superAdmin, {
        title: 'فایل با لینک ناامن',
        coinPrice: 15,
        stock: null,
        deliveryType: 'instant_file',
        digitalExternalUrl: 'http://bad.local/file.pdf',
        isActive: true,
      });
      assert(
        !badUrlFileItem.ok && badUrlFileItem.errorCode === 'INVALID_DIGITAL_URL',
        'instant_file item with non-https URL must fail with INVALID_DIGITAL_URL',
      );

      const fileItemRes = await clubService.saveStoreItemAsync(superAdmin, {
        title: 'جزوه آموزشی PDF رسام',
        coinPrice: 25,
        stock: null,
        deliveryType: 'instant_file',
        digitalFileId: uploadPdfRes.data!.fileId,
        digitalFileName: uploadPdfRes.data!.fileName,
        digitalExternalUrl: 'https://cdn.rassam.ir/guide.pdf',
        isActive: true,
      });
      assert(
        fileItemRes.ok &&
          fileItemRes.data?.deliveryType === 'instant_file' &&
          fileItemRes.data.digitalFileId === uploadPdfRes.data!.fileId,
        'Admin must be able to create an instant_file store item',
      );

      const buyFile = await clubService.purchaseStoreItemAsync(buyerA, {
        itemId: fileItemRes.data!.id,
      });
      assert(
        buyFile.ok &&
          buyFile.data?.order?.status === 'delivered' &&
          buyFile.data.order.deliveryType === 'instant_file' &&
          buyFile.data.order.deliveredFileId === uploadPdfRes.data!.fileId &&
          buyFile.data.order.deliveredExternalUrl === 'https://cdn.rassam.ir/guide.pdf',
        'instant_file purchase must immediately deliver order with fileId and external HTTPS URL',
      );

      const fileOrderId = buyFile.data!.order!.id;
      const guestDownload = await clubService.downloadOrderDigitalFileAsync(null, fileOrderId);
      const otherMemberDownload = await clubService.downloadOrderDigitalFileAsync(
        otherMemberB,
        fileOrderId,
      );
      const ownerDownload = await clubService.downloadOrderDigitalFileAsync(
        buyerA,
        fileOrderId,
      );
      const adminDownload = await clubService.downloadOrderDigitalFileAsync(
        superAdmin,
        fileOrderId,
      );
      assert(
        !guestDownload.ok &&
          guestDownload.statusCode === 401 &&
          !otherMemberDownload.ok &&
          otherMemberDownload.statusCode === 403 &&
          ownerDownload.ok &&
          ownerDownload.data?.bytes.byteLength === validPdfBytes.byteLength &&
          adminDownload.ok &&
          adminDownload.data?.fileName === 'rassam-guide.pdf',
        'downloadOrderDigitalFileAsync must reject guests (401) and non-owners (403) while serving exact bytes to owner and admin',
      );

      // 7. Wheel of Fortune: real extra_spin (+1 free spin with safe daily cap 5) vs empty + suggested template check
      assert(
        SUGGESTED_CLUB_WHEEL_SEGMENTS.some((s) => s.rewardType === 'extra_spin') &&
          SUGGESTED_CLUB_WHEEL_SEGMENTS.some((s) => s.rewardType === 'empty'),
        'SUGGESTED_CLUB_WHEEL_SEGMENTS must separate extra_spin and empty reward types',
      );

      await clubService.saveWheelConfigAsync(superAdmin, {
        enabled: true,
        freeSpinsPerDay: 1,
        paidSpinEnabled: false,
        paidSpinCoinCost: 10,
        maxPaidSpinsPerDay: 0,
        segments: [
          {
            id: 'seg_extra',
            label: 'شانس مجدد',
            rewardType: 'extra_spin',
            weight: 50,
            colorHex: '#0284c7',
            isActive: true,
          },
          {
            id: 'seg_empty',
            label: 'پوچ',
            rewardType: 'empty',
            weight: 50,
            colorHex: '#64748b',
            isActive: true,
          },
        ],
      });

      // Land on extra_spin 5 times in a row (each grants +1 free spin -> remaining stays 1 until cap of 5 is reached)
      for (let i = 1; i <= CLUB_WHEEL_MAX_DAILY_EXTRA_SPINS; i += 1) {
        const extraSpinRes = await clubService.spinWheelAsync(
          buyerA,
          currentNow,
          () => 0.1,
        );
        assert(
          extraSpinRes.ok &&
            extraSpinRes.data?.spun === true &&
            extraSpinRes.data.segment?.rewardType === 'extra_spin' &&
            extraSpinRes.data.grantedExtraSpin === true &&
            extraSpinRes.data.extraSpinCapReached === false &&
            extraSpinRes.data.status.bonusFreeSpinsEarnedToday === i &&
            extraSpinRes.data.status.freeSpinsRemainingToday === 1 &&
            extraSpinRes.data.status.canSpin === true,
          `Extra spin #${i} must grant +1 real free spin (remaining=1, bonusEarned=${i})`,
        );
      }

      // 6th spin lands on extra_spin again -> daily bonus cap (5) reached, no 6th bonus spin granted
      const cappedExtraSpin = await clubService.spinWheelAsync(
        buyerA,
        currentNow,
        () => 0.1,
      );
      assert(
        cappedExtraSpin.ok &&
          cappedExtraSpin.data?.spun === true &&
          cappedExtraSpin.data.grantedExtraSpin === false &&
          cappedExtraSpin.data.extraSpinCapReached === true &&
          cappedExtraSpin.data.status.bonusFreeSpinsEarnedToday ===
            CLUB_WHEEL_MAX_DAILY_EXTRA_SPINS &&
          cappedExtraSpin.data.status.freeSpinsRemainingToday === 0 &&
          cappedExtraSpin.data.status.canSpin === false,
        'Extra spin must stop granting bonus spins once CLUB_WHEEL_MAX_DAILY_EXTRA_SPINS (5) is reached',
      );

      // Next member lands on empty -> zero bonus spin, zero coins, quota drops 1->0
      const emptySpinRes = await clubService.spinWheelAsync(
        otherMemberB,
        currentNow,
        () => 0.9,
      );
      assert(
        emptySpinRes.ok &&
          emptySpinRes.data?.segment?.rewardType === 'empty' &&
          emptySpinRes.data.grantedExtraSpin === false &&
          emptySpinRes.data.coinsWon === 0 &&
          emptySpinRes.data.status.bonusFreeSpinsEarnedToday === 0 &&
          emptySpinRes.data.status.freeSpinsRemainingToday === 0,
        'Landing on empty segment must grant no coins, no order, and no extra spin',
      );

      // 8. SVG wheel rotation math: monotonic >= 5 full turns, exact center when jitter=0, safely inside slice when jitter=±1
      const rot1 = computeWheelTargetRotation(0, 2, 6, 5, 0);
      const rot2 = computeWheelTargetRotation(rot1, 4, 6, 5, 0.9);
      const sliceDeg = 360 / 6;
      const slice4Center = 4 * sliceDeg + sliceDeg / 2; // 270 deg
      const finalPointerPos = (slice4Center + rot2) % 360;
      const distanceFromTop = Math.min(finalPointerPos, 360 - finalPointerPos);
      assert(
        rot1 >= 5 * 360 &&
          rot2 - rot1 >= 5 * 360 &&
          distanceFromTop < sliceDeg / 2,
        'computeWheelTargetRotation must always advance >= 5 full turns and land cleanly inside the target slice bounds',
      );
    },
  },
  {
    id: 'stage48.uxPack4CLotteriesAndSms',
    nameKey: 'tests.stage48.uxPack4CLotteriesAndSms.name',
    descriptionKey: 'tests.stage48.uxPack4CLotteriesAndSms.desc',
    run: async () => {
      // 1. Immutable guardrails stay locked
      assert(
        DATABASE_MIGRATIONS.length === 35,
        `DB_VERSION must stay 35, got ${DATABASE_MIGRATIONS.length}`,
      );
      assert(
        FEATURE_FLAG_KEYS.length === 7,
        `FEATURE_FLAG_KEYS must stay 7, got ${FEATURE_FLAG_KEYS.length}`,
      );
      assert(
        ALL_PERMISSION_KEYS.length === 10,
        `ALL_PERMISSION_KEYS must stay 10, got ${ALL_PERMISSION_KEYS.length}`,
      );

      let currentNow = new Date('2026-08-10T10:00:00.000Z');
      const fakeClock: IClock = {
        now: () => new Date(currentNow.getTime()),
        nowUtcIso: () => currentNow.toISOString(),
        nowJalali: () => '1405/05/19 13:30',
        toJalali: () => '1405/05/19 13:30',
      };
      const noopLogger = {
        debug: () => undefined,
        info: () => undefined,
        warn: () => undefined,
        error: () => undefined,
      } as unknown as ILogger;

      const settingsMap = new Map<string, SiteSetting>();
      settingsMap.set(EXTENSION_CLUB_MODULE_ENABLED_KEY, {
        key: EXTENSION_CLUB_MODULE_ENABLED_KEY,
        value: '1',
      });

      const makeUser = (
        id: number,
        displayName: string,
        role: AppUser['role'],
        opts: {
          mobile?: string;
          phoneNumber?: string | null;
          isActive?: boolean;
          isDeleted?: boolean;
        } = {},
      ): AppUser => ({
        id,
        email: `u${id}@rassam.test`,
        normalizedEmail: `U${id}@RASSAM.TEST`,
        emailConfirmed: true,
        phoneNumber: opts.phoneNumber ?? null,
        normalizedPhoneNumber: opts.phoneNumber ?? null,
        phoneNumberConfirmed: Boolean(opts.mobile || opts.phoneNumber),
        passwordHash: null,
        passwordSalt: null,
        displayName,
        ageGroupId: 2,
        personalizationEnabled: true,
        mustChangePassword: false,
        isActive: opts.isActive ?? true,
        isDeleted: opts.isDeleted ?? false,
        role,
        failedLoginCount: 0,
        lockoutEnd: null,
        createdAt: currentNow.toISOString(),
        lastLoginAt: null,
        ...(opts.mobile ? { mobile: opts.mobile } : {}),
      });

      const superAdminActor = makeUser(1, 'مدیر کل رسام', 'SuperAdmin', {
        mobile: '09120000001',
      });
      const member1 = makeUser(201, 'علی محمدی', 'Member', {
        mobile: '09121114567',
      });
      const member2 = makeUser(202, 'زهرا حسینی', 'Member', {
        mobile: '09352228899',
      });
      const member3 = makeUser(203, 'حسین کریمی', 'Member', {
        phoneNumber: '+98 919 333 1122',
      });
      const member4 = makeUser(204, 'فاطمه رضایی', 'Member'); // Missing mobile
      const member5 = makeUser(205, 'مهدی صادقی', 'Member', {
        mobile: '09125557788',
      });
      const nonParticipantMember = makeUser(206, 'سارا نوری', 'Member', {
        mobile: '09126669900',
      });
      const inactiveMember = makeUser(207, 'کاربر غیرفعال', 'Member', {
        mobile: '09127770011',
        isActive: false,
      });
      const deletedMember = makeUser(208, 'کاربر حذف‌شده', 'Member', {
        mobile: '09128880022',
        isDeleted: true,
      });

      const allUsersList: AppUser[] = [
        superAdminActor,
        member1,
        member2,
        member3,
        member4,
        member5,
        nonParticipantMember,
        inactiveMember,
        deletedMember,
      ];

      const requestRows: ContentRequestItem[] = [];
      let nextReqId = 1;
      const mockRequestRepo: IContentRequestRepository = {
        createContentRequest: async (input) => {
          const created: ContentRequestItem = { ...input, id: nextReqId++ };
          requestRows.push(created);
          return created;
        },
        getAllContentRequests: async () => [...requestRows],
        getContentRequestsByUserId: async (userId) =>
          requestRows.filter((r) => r.userId === userId),
        getContentRequestById: async (id) =>
          requestRows.find((r) => r.id === id) ?? null,
        updateContentRequest: async (item) => {
          const idx = requestRows.findIndex((r) => r.id === item.id);
          if (idx >= 0) requestRows[idx] = { ...item };
        },
        deleteContentRequest: async (id) => {
          const idx = requestRows.findIndex((r) => r.id === id);
          if (idx >= 0) requestRows.splice(idx, 1);
        },
      };

      const mockAdminRepo = {
        getAllSiteSettings: async () => Array.from(settingsMap.values()),
        getSiteSettingByKey: async (key: string) => settingsMap.get(key) ?? null,
        upsertSiteSetting: async (setting: SiteSetting) => {
          settingsMap.set(setting.key, setting);
          return setting;
        },
        upsertSiteSettings: async (entries: SiteSetting[]) => {
          for (const e of entries) {
            settingsMap.set(e.key, { key: e.key, value: e.value });
          }
        },
        getAllUsers: async () => [...allUsersList],
      } as unknown as IAdminRepository;

      const mockPolicy = {
        authorizeAnyPermission: async (actor: AppUser | null) => ({
          allowed: actor?.role === 'SuperAdmin',
          statusCode: actor?.role === 'SuperAdmin' ? 200 : 403,
        }),
      } as unknown as PermissionPolicyService;

      const dispatchedBatches: Array<{
        campaignType: string;
        lotteryId: string;
        recipientCount: number;
        maskedRecipients: readonly string[];
        messageText: string;
      }> = [];

      const mockSmsDispatcher = {
        getConfigAsync: async () => ({ mode: 'mock_local' as const }),
        dispatchNotificationBatchAsync: async (input: {
          campaignType: 'lottery_announcement' | 'lottery_result';
          lotteryId: string;
          maskedRecipients: readonly string[];
          recipientCount: number;
          messageText: string;
        }) => {
          dispatchedBatches.push(input);
          return {
            ok: true,
            acceptedCount: input.recipientCount,
            adapterMode: 'mock_local' as const,
            providerLabel: 'Mock Local SMS Preview',
          };
        },
      };

      const extService = new ExtensionSettingsService(
        mockAdminRepo,
        mockPolicy,
        noopLogger,
      );
      const clubAdapter = new LocalPreviewClubAdapter(mockRequestRepo, fakeClock);
      const clubService = new ClubService({
        adapter: clubAdapter,
        adminRepository: mockAdminRepo,
        extensionSettingsService: extService,
        permissionPolicyService: mockPolicy,
        getSmsDispatcher: () => mockSmsDispatcher,
        clock: fakeClock,
        logger: noopLogger,
      });

      // 2. Empty default lotteries config
      const initialCfg = await clubService.getLotteriesConfigAsync();
      assert(
        initialCfg.lotteriesEnabled === true && initialCfg.lotteries.length === 0,
        'Extension.Club.Lotteries must default to lotteriesEnabled=true and empty []',
      );

      // 3. Strict SVG upload ban & valid PNG acceptance on lottery image
      const svgDataUrl = 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=';
      const badImgRes = await clubService.saveLotteryAsync(superAdminActor, {
        title: 'قرعه‌کشی تصویر جعلی',
        prizeTitle: 'کتاب هدیه',
        imageDataUrl: svgDataUrl,
        ticketCoinCost: 10,
        maxTicketsPerUser: 5,
        winnerCount: 2,
        drawAt: '2026-08-20T18:00:00.000Z',
        status: 'open',
      });
      assert(
        !badImgRes.ok && badImgRes.errorCode === 'INVALID_LOTTERY_IMAGE',
        'SVG imageDataUrl must be strictly rejected for lotteries',
      );

      const tinyValidPngBytes = new Uint8Array([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
        0x49, 0x48, 0x44, 0x52,
      ]);
      const validPngDataUrl = `data:image/png;base64,${encodeBytesToBase64(tinyValidPngBytes)}`;

      // Create main multi-winner lottery (3 winners, 10 coins/ticket, max 5/user)
      const createdLot = await clubService.saveLotteryAsync(superAdminActor, {
        title: 'قرعه‌کشی بزرگ تابستانی رسام',
        description: 'قرعه‌کشی عمومی برای همه رده‌های سنی',
        prizeTitle: 'پکیج کتاب و هدیه فرهنگی',
        imageDataUrl: validPngDataUrl,
        ticketCoinCost: 10,
        maxTicketsPerUser: 5,
        winnerCount: 3,
        drawAt: '2026-08-20T18:00:00.000Z',
        status: 'open',
      });
      assert(
        createdLot.ok &&
          createdLot.data &&
          createdLot.data.winnerCount === 3 &&
          createdLot.data.imageDataUrl === validPngDataUrl,
        'Valid lottery with PNG image must be created cleanly',
      );
      const mainLotteryId = createdLot.data!.id;

      // Fund the 5 participating members via approved submission reward (exempt from daily cap)
      const rules = await clubService.getRulesConfigAsync();
      for (let i = 0; i < 5; i += 1) {
        const u = [member1, member2, member3, member4, member5][i];
        await clubAdapter.grantActivityCoins(
          {
            userId: u.id,
            userDisplayName: u.displayName,
            activityType: 'content_submission_approved',
            coins: 100,
            title: `شارژ اولیه تست ${u.id}`,
            dedupKey: `seed_4c_user:${u.id}`,
            subjectToDailyTotalCap: false,
          },
          rules,
          currentNow,
        );
      }

      // Guest cannot enter lottery
      const guestEntry = await clubService.enterLotteryAsync(
        null,
        { lotteryId: mainLotteryId, ticketCount: 1 },
        currentNow,
      );
      assert(
        !guestEntry.ok && guestEntry.statusCode === 401,
        'Guest lottery entry must be rejected with 401 AUTH_REQUIRED',
      );

      // 4. Ticket purchase, max cap enforcement, insufficient balance rejection
      const entriesPlan: Array<[AppUser, number]> = [
        [member1, 1],
        [member2, 3],
        [member3, 5],
        [member4, 2],
        [member5, 4],
      ];
      for (const [u, cnt] of entriesPlan) {
        const entryRes = await clubService.enterLotteryAsync(
          u,
          { lotteryId: mainLotteryId, ticketCount: cnt },
          currentNow,
        );
        assert(
          entryRes.ok &&
            entryRes.data?.entered === true &&
            entryRes.data.totalUserTicketsInLottery === cnt &&
            entryRes.data.newBalance === 100 - cnt * 10,
          `Member ${u.id} ticket purchase (${cnt}) must deduct exact coins`,
        );
      }

      // Member 3 already has 5/5 tickets -> 6th must fail with MAX_TICKETS_EXCEEDED
      const overCapRes = await clubService.enterLotteryAsync(
        member3,
        { lotteryId: mainLotteryId, ticketCount: 1 },
        currentNow,
      );
      assert(
        !overCapRes.ok && overCapRes.errorCode === 'MAX_TICKETS_EXCEEDED',
        'Exceeding maxTicketsPerUser must fail with MAX_TICKETS_EXCEEDED',
      );

      // Non-participant member with 0 coins -> INSUFFICIENT_BALANCE
      const poorEntryRes = await clubService.enterLotteryAsync(
        nonParticipantMember,
        { lotteryId: mainLotteryId, ticketCount: 1 },
        currentNow,
      );
      assert(
        !poorEntryRes.ok && poorEntryRes.errorCode === 'INSUFFICIENT_BALANCE',
        'Insufficient coin balance must fail with INSUFFICIENT_BALANCE',
      );

      // Verify dashboard exposes active lottery & user ticket counts cleanly
      const dashM2 = await clubService.getUserDashboardAsync(member2, currentNow);
      assert(
        dashM2.ok &&
          dashM2.data?.lotteriesEnabled === true &&
          dashM2.data.userTicketsByLotteryId[mainLotteryId] === 3 &&
          dashM2.data.lotteryTotalTicketsById[mainLotteryId] === 15 &&
          dashM2.data.lotteryParticipantCountsById[mainLotteryId] === 5,
        'User dashboard must accurately reflect lottery totals and user tickets',
      );

      // 5. SMS result campaign MUST be blocked BEFORE draw
      const preDrawResultSms = await clubService.createLotterySmsCampaignAsync(
        superAdminActor,
        {
          lotteryId: mainLotteryId,
          campaignType: 'lottery_result',
          messageText: 'نتیجه قرعه‌کشی {title} اعلام شد!',
          dispatchMode: 'immediate',
        },
        currentNow,
      );
      assert(
        !preDrawResultSms.ok && preDrawResultSms.errorCode === 'LOTTERY_NOT_DRAWN',
        'Result SMS campaign must be blocked before lottery is drawn',
      );

      // 6. Multi-winner weighted draw WITHOUT replacement (winnerCount = 3 from 5 participants)
      const seqVals = [0.05, 0.45, 0.85];
      let seqIdx = 0;
      const drawRes = await clubService.executeLotteryDrawAsync(
        superAdminActor,
        mainLotteryId,
        currentNow,
        () => seqVals[seqIdx++ % seqVals.length],
      );
      assert(
        drawRes.ok &&
          drawRes.data?.lottery?.status === 'drawn' &&
          drawRes.data.winners.length === 3 &&
          new Set(drawRes.data.winners.map((w) => w.userId)).size === 3 &&
          drawRes.data.createdOrders.length === 3 &&
          drawRes.data.createdOrders.every(
            (o) =>
              o.source === 'lottery' &&
              o.coinCost === 0 &&
              o.status === 'awaiting_address',
          ),
        'Multi-winner draw must pick strictly 3 unique winners and auto-create 3 lottery ClubOrders in awaiting_address',
      );

      // Re-draw blocked & cancel after draw blocked
      const redrawRes = await clubService.executeLotteryDrawAsync(
        superAdminActor,
        mainLotteryId,
        currentNow,
      );
      assert(
        !redrawRes.ok && redrawRes.errorCode === 'ALREADY_DRAWN',
        'Re-drawing an already drawn lottery must be rejected with ALREADY_DRAWN',
      );
      const cancelDrawnRes = await clubService.cancelLotteryAsync(
        superAdminActor,
        mainLotteryId,
        true,
        currentNow,
      );
      assert(
        !cancelDrawnRes.ok && cancelDrawnRes.errorCode === 'CANNOT_CANCEL_DRAWN',
        'Cancelling a drawn lottery must be rejected with CANNOT_CANCEL_DRAWN',
      );

      // Safe winner cap when participants (2) < winnerCount (5) + cancel/refund test on another lottery
      const smallLotRes = await clubService.saveLotteryAsync(superAdminActor, {
        title: 'قرعه‌کشی کم‌مشارکت',
        prizeTitle: 'هدیه ویژه',
        ticketCoinCost: 15,
        maxTicketsPerUser: null,
        winnerCount: 5,
        drawAt: '2026-08-22T18:00:00.000Z',
        status: 'open',
      });
      const smallLotId = smallLotRes.data!.id;
      await clubService.enterLotteryAsync(
        member1,
        { lotteryId: smallLotId, ticketCount: 2 },
        currentNow,
      );
      await clubService.enterLotteryAsync(
        member2,
        { lotteryId: smallLotId, ticketCount: 1 },
        currentNow,
      );
      const smallDraw = await clubService.executeLotteryDrawAsync(
        superAdminActor,
        smallLotId,
        currentNow,
        () => 0.3,
      );
      assert(
        smallDraw.ok &&
          smallDraw.data?.winners.length === 2 &&
          new Set(smallDraw.data.winners.map((w) => w.userId)).size === 2,
        'When unique participants < winnerCount, draw must cap cleanly at unique participants count',
      );

      // Cancel lottery with idempotent 1-time coin refund
      const cancelLotRes = await clubService.saveLotteryAsync(superAdminActor, {
        title: 'قرعه‌کشی قابل لغو',
        prizeTitle: 'کارت هدیه',
        ticketCoinCost: 20,
        maxTicketsPerUser: 3,
        winnerCount: 1,
        drawAt: '2026-08-25T18:00:00.000Z',
        status: 'open',
      });
      const cancelLotId = cancelLotRes.data!.id;
      const balBeforeCancelEntry = await clubAdapter.getUserBalance(member1.id);
      await clubService.enterLotteryAsync(
        member1,
        { lotteryId: cancelLotId, ticketCount: 2 },
        currentNow,
      );
      assert(
        (await clubAdapter.getUserBalance(member1.id)) === balBeforeCancelEntry - 40,
        'Ticket purchase must deduct 40 coins before cancellation',
      );
      const cancelledOutcome = await clubService.cancelLotteryAsync(
        superAdminActor,
        cancelLotId,
        true,
        currentNow,
      );
      const balAfterRefund = await clubAdapter.getUserBalance(member1.id);
      assert(
        cancelledOutcome.ok &&
          cancelledOutcome.data?.refundedCoinsTotal === 40 &&
          balAfterRefund === balBeforeCancelEntry,
        'Cancelling lottery with refundTickets=true must refund exact coins back to user',
      );
      const doubleCancel = await clubService.cancelLotteryAsync(
        superAdminActor,
        cancelLotId,
        true,
        currentNow,
      );
      assert(
        !doubleCancel.ok &&
          doubleCancel.errorCode === 'ALREADY_CANCELLED' &&
          (await clubAdapter.getUserBalance(member1.id)) === balBeforeCancelEntry,
        'Repeat cancellation must be blocked and never double-refund coins',
      );

      // 7. Dual SMS Campaigns: Audience Split, Masking, Immediate Dispatch & Scheduled Queue
      // Active non-deleted Members = 6 (member1..5 + nonParticipantMember): 5 valid phones, 1 missing (member4)
      const annPreview = await clubService.previewSmsAudienceAsync(
        superAdminActor,
        mainLotteryId,
        'lottery_announcement',
      );
      assert(
        annPreview.ok &&
          annPreview.data?.totalAudienceCount === 6 &&
          annPreview.data.validPhoneCount === 5 &&
          annPreview.data.missingPhoneCount === 1 &&
          annPreview.data.sampleMaskedRecipients.every(
            (m) => /^09\d{2}\*\*\*\d{4}$/.test(m) && !m.includes('1114'),
          ),
        'Announcement SMS preview must include all 6 active members (5 valid phones, 1 missing) with strictly masked phones',
      );

      // Result SMS targets ONLY the 5 participants of mainLotteryId (4 valid phones, 1 missing)
      const resPreview = await clubService.previewSmsAudienceAsync(
        superAdminActor,
        mainLotteryId,
        'lottery_result',
      );
      assert(
        resPreview.ok &&
          resPreview.data?.totalAudienceCount === 5 &&
          resPreview.data.validPhoneCount === 4 &&
          resPreview.data.missingPhoneCount === 1,
        'Result SMS preview must target strictly the 5 lottery participants (4 valid phones, 1 missing)',
      );

      // Immediate SMS dispatch -> calls Stage 47 SMS dispatcher & records sent_preview
      const immediateSms = await clubService.createLotterySmsCampaignAsync(
        superAdminActor,
        {
          lotteryId: mainLotteryId,
          campaignType: 'lottery_result',
          messageText: 'نتیجه {title} برای جایزه {prize} منتشر شد!',
          dispatchMode: 'immediate',
        },
        currentNow,
      );
      assert(
        immediateSms.ok &&
          immediateSms.data?.status === 'sent_preview' &&
          Boolean(immediateSms.data.executedAt) &&
          immediateSms.data.validPhoneCount === 4 &&
          immediateSms.data.messageText.includes('قرعه‌کشی بزرگ تابستانی رسام') &&
          immediateSms.data.messageText.includes('پکیج کتاب و هدیه فرهنگی') &&
          dispatchedBatches.length === 1 &&
          dispatchedBatches[0].recipientCount === 4,
        'Immediate SMS must dispatch via shared Stage 47 SMS adapter, resolve placeholders, and record sent_preview',
      );

      // Scheduled SMS rejects past time
      const pastScheduled = await clubService.createLotterySmsCampaignAsync(
        superAdminActor,
        {
          lotteryId: mainLotteryId,
          campaignType: 'lottery_announcement',
          messageText: 'پیام زمان‌بندی‌شده با تاریخ گذشته',
          dispatchMode: 'scheduled',
          scheduledAt: '2026-08-09T09:00:00.000Z',
        },
        currentNow,
      );
      assert(
        !pastScheduled.ok && pastScheduled.errorCode === 'INVALID_SCHEDULED_TIME',
        'Scheduled SMS in the past must be rejected with INVALID_SCHEDULED_TIME',
      );

      // Scheduled SMS accepts future time, supports edit & cancel
      const futureScheduled = await clubService.createLotterySmsCampaignAsync(
        superAdminActor,
        {
          lotteryId: mainLotteryId,
          campaignType: 'lottery_announcement',
          messageText: 'یادآوری شرکت در {title}',
          dispatchMode: 'scheduled',
          scheduledAt: '2026-08-15T14:00:00.000Z',
        },
        currentNow,
      );
      assert(
        futureScheduled.ok &&
          futureScheduled.data?.status === 'scheduled_for_server' &&
          futureScheduled.data.scheduledAt === '2026-08-15T14:00:00.000Z',
        'Future scheduled SMS must be stored with scheduled_for_server status',
      );

      const editedSched = await clubService.updateScheduledSmsCampaignAsync(
        superAdminActor,
        futureScheduled.data!.id,
        {
          messageText: 'متن ویرایش‌شده یادآوری قرعه‌کشی تابستانی رسام',
          scheduledAt: '2026-08-16T16:30:00.000Z',
        },
        currentNow,
      );
      assert(
        editedSched.ok &&
          editedSched.data?.messageText ===
            'متن ویرایش‌شده یادآوری قرعه‌کشی تابستانی رسام' &&
          editedSched.data.scheduledAt === '2026-08-16T16:30:00.000Z',
        'Scheduled SMS campaign must support editing text and scheduledAt',
      );

      const cancelledSched = await clubService.cancelScheduledSmsCampaignAsync(
        superAdminActor,
        futureScheduled.data!.id,
        currentNow,
      );
      assert(
        cancelledSched.ok && cancelledSched.data?.status === 'cancelled',
        'Scheduled SMS campaign must support cancellation',
      );

      const editCancelled = await clubService.updateScheduledSmsCampaignAsync(
        superAdminActor,
        futureScheduled.data!.id,
        {
          messageText: 'تلاش برای ویرایش پس از لغو',
          scheduledAt: '2026-08-17T10:00:00.000Z',
        },
        currentNow,
      );
      assert(
        !editCancelled.ok && editCancelled.errorCode === 'CAMPAIGN_NOT_EDITABLE',
        'Cancelled SMS campaign must no longer be editable',
      );

      // 8. Complete record isolation from standard requests, ledger, and orders
      const standardOnly = requestRows.filter(isStandardContentRequest);
      assert(
        standardOnly.length === 0,
        'club_lottery_ticket and club_sms_campaign must never leak into standard contentRequests',
      );
      const adminOrders = await clubService.listAdminOrdersAsync(superAdminActor, {
        source: 'lottery',
      });
      assert(
        adminOrders.ok && adminOrders.data?.length === 5,
        `Expected 5 lottery ClubOrders (3 + 2), got ${adminOrders.data?.length ?? -1}`,
      );
    },
  },
  {
    id: 'stage48.uxPack4UnifiedPrizeDelivery',
    nameKey: 'tests.stage48.uxPack4UnifiedPrizeDelivery.name',
    descriptionKey: 'tests.stage48.uxPack4UnifiedPrizeDelivery.desc',
    run: async () => {
      // 1. Guardrails & Backward compatibility for legacy wheel/lottery records
      assert(
        envConfig.databaseVersion === 35 && DATABASE_MIGRATIONS.length === 35,
        'envConfig.databaseVersion and DATABASE_MIGRATIONS must remain locked at 35',
      );
      assert(
        FEATURE_FLAG_KEYS.length === 7 && ALL_PERMISSION_KEYS.length === 10,
        'FEATURE_FLAG_KEYS (7) and ALL_PERMISSION_KEYS (10) must remain unchanged',
      );
      assert(
        normalizeIranianPostalCode('۱۲۳۴۵-۶۷۸۹۰') === '1234567890' &&
          normalizeIranianPostalCode('12345') === null,
        'normalizeIranianPostalCode must convert Persian digits and enforce exactly 10 digits',
      );

      const legacyWheel = parseClubWheelConfigJson(
        JSON.stringify({
          enabled: true,
          segments: [
            {
              id: 'leg_seg_1',
              label: 'جایزه قدیم',
              rewardType: 'custom_prize',
              prizeTitle: 'کتاب هدیه قدیم',
              weight: 10,
              color: '#0f766e',
              isActive: true,
            },
          ],
        }),
      );
      assert(
        legacyWheel.segments.length === 1 &&
          legacyWheel.segments[0].deliveryType === 'manual_delivery',
        'Legacy wheel custom_prize segment without deliveryType must default to manual_delivery',
      );
      const legacyLotteriesCfg = parseClubLotteriesConfigJson(
        JSON.stringify({
          lotteriesEnabled: true,
          lotteries: [
            {
              id: 'leg_lot_1',
              title: 'قرعه‌کشی قدیم',
              prizeTitle: 'هدیه قدیم',
              ticketCoinCost: 10,
              winnerCount: 1,
              drawAt: '2026-09-01T12:00:00.000Z',
              status: 'open',
            },
          ],
        }),
      );
      assert(
        legacyLotteriesCfg.lotteries.length === 1 &&
          legacyLotteriesCfg.lotteries[0].deliveryType === 'manual_delivery',
        'Legacy lottery without deliveryType must default to manual_delivery',
      );

      // 2. Setup isolated in-memory fixture (repos, fileStorage, clock, users)
      const currentNow = new Date('2026-08-20T10:00:00.000Z');
      const fakeClock: IClock = {
        now: () => new Date(currentNow.getTime()),
        nowUtcIso: () => currentNow.toISOString(),
        nowJalali: () => '1405/05/29',
        toJalali: () => '1405/05/29',
      };
      const noopLogger = {
        info: () => undefined,
        warn: () => undefined,
        error: () => undefined,
      } as unknown as ILogger;
      const settingsMap = new Map<string, SiteSetting>();
      const requestRows: ContentRequestItem[] = [];
      let nextReqId = 1;
      const mockRequestRepo: IContentRequestRepository = {
        createContentRequest: async (input) => {
          const created: ContentRequestItem = { ...input, id: nextReqId++ };
          requestRows.push(created);
          return created;
        },
        getAllContentRequests: async () => [...requestRows],
        getContentRequestsByUserId: async (userId) =>
          requestRows.filter((r) => r.userId === userId),
        getContentRequestById: async (id) =>
          requestRows.find((r) => r.id === id) ?? null,
        updateContentRequest: async (item) => {
          const idx = requestRows.findIndex((r) => r.id === item.id);
          if (idx >= 0) requestRows[idx] = { ...item };
        },
        deleteContentRequest: async (id) => {
          const idx = requestRows.findIndex((r) => r.id === id);
          if (idx >= 0) requestRows.splice(idx, 1);
        },
      };

      const storedFiles = new Map<
        string,
        { meta: StoredFileMetadata; bytes: Uint8Array }
      >();
      let fileSeq = 1;
      const mockFileStorage: IFileStorage = {
        saveAsync: async (input) => {
          const storageKey = `club_unified_${fileSeq++}_${input.originalFileName}`;
          const copy = new Uint8Array(input.bytes);
          const ext = input.originalFileName.includes('.')
            ? `.${input.originalFileName.split('.').pop()?.toLowerCase() ?? 'bin'}`
            : '.bin';
          const meta: StoredFileMetadata = {
            storageKey,
            originalFileName: input.originalFileName,
            extension: ext,
            mimeType: input.contentType,
            sizeBytes: copy.byteLength,
            visibility: input.visibility,
            category: 'document',
            uploadedById: input.uploadedById ?? null,
            createdAt: currentNow.toISOString(),
          };
          storedFiles.set(storageKey, { meta, bytes: copy });
          return meta;
        },
        openReadAsync: async (storageKey) => {
          const entry = storedFiles.get(storageKey);
          if (!entry) return null;
          return {
            metadata: entry.meta,
            bytes: new Uint8Array(entry.bytes),
          };
        },
        openReadRangeAsync: async () => null,
        deleteAsync: async (storageKey) => {
          storedFiles.delete(storageKey);
        },
        existsAsync: async (storageKey) => storedFiles.has(storageKey),
        getMetadataAsync: async (storageKey) =>
          storedFiles.get(storageKey)?.meta ?? null,
        listAllMetadataAsync: async () =>
          Array.from(storedFiles.values()).map((entry) => entry.meta),
      };

      const makeUser = (
        id: number,
        displayName: string,
        role: AppUser['role'],
        email: string,
        phoneNumber: string | null,
      ): AppUser => ({
        id,
        email,
        normalizedEmail: email.toLowerCase(),
        emailConfirmed: true,
        phoneNumber,
        normalizedPhoneNumber: phoneNumber,
        phoneNumberConfirmed: Boolean(phoneNumber),
        passwordHash: '',
        passwordSalt: '',
        displayName,
        ageGroupId: null,
        personalizationEnabled: true,
        mustChangePassword: false,
        isActive: true,
        role,
        failedLoginCount: 0,
        lockoutEnd: null,
        createdAt: currentNow.toISOString(),
        lastLoginAt: null,
      });

      const superAdmin = makeUser(
        1,
        'مدیر کل',
        'SuperAdmin',
        'admin@rassam.local',
        '09120000001',
      );
      const memberA = makeUser(
        301,
        'رضا محمدی',
        'Member',
        'reza@rassam.local',
        '09121112233',
      );
      const memberB = makeUser(
        302,
        'سارا کریمی',
        'Member',
        'sara@rassam.local',
        '09354445566',
      );
      const usersList = [superAdmin, memberA, memberB];

      const mockAdminRepo = {
        getAllSiteSettings: async () => Array.from(settingsMap.values()),
        getSiteSettingByKey: async (key: string) => settingsMap.get(key) ?? null,
        upsertSiteSetting: async (setting: SiteSetting) => {
          settingsMap.set(setting.key, setting);
          return setting;
        },
        upsertSiteSettings: async (entries: SiteSetting[]) => {
          for (const e of entries) {
            settingsMap.set(e.key, { key: e.key, value: e.value });
          }
        },
        getAllUsers: async () => [...usersList],
      } as unknown as IAdminRepository;

      const mockPolicy = {
        authorizePermission: async (actor: AppUser | null) => ({
          allowed: actor?.role === 'SuperAdmin',
          statusCode: actor?.role === 'SuperAdmin' ? 200 : 403,
        }),
        authorizeAnyPermission: async (actor: AppUser | null) => ({
          allowed: actor?.role === 'SuperAdmin',
          statusCode: actor?.role === 'SuperAdmin' ? 200 : 403,
        }),
      } as unknown as PermissionPolicyService;

      const extService = new ExtensionSettingsService(
        mockAdminRepo,
        mockPolicy,
        noopLogger,
      );
      const adapter = new LocalPreviewClubAdapter(mockRequestRepo, fakeClock);
      const clubService = new ClubService({
        adapter,
        adminRepository: mockAdminRepo,
        extensionSettingsService: extService,
        permissionPolicyService: mockPolicy,
        fileStorage: mockFileStorage,
        clock: fakeClock,
        logger: noopLogger,
      });

      await extService.setExtensionFlagAsync(
        superAdmin,
        EXTENSION_CLUB_MODULE_ENABLED_KEY,
        true,
      );
      await clubService.setStoreEnabledAsync(superAdmin, true);
      await clubService.setLotteriesEnabledAsync(superAdmin, true);

      // Grant coins to memberA & memberB (150 each)
      for (let i = 1; i <= 6; i += 1) {
        await clubService.grantApprovedContentSubmissionRewardAsync(superAdmin, {
          submissionId: 2000 + i,
          targetUserId: memberA.id,
          targetUserDisplayName: memberA.displayName,
          submissionTitle: `محتوای الف ${i}`,
        });
        await clubService.grantApprovedContentSubmissionRewardAsync(superAdmin, {
          submissionId: 2100 + i,
          targetUserId: memberB.id,
          targetUserDisplayName: memberB.displayName,
          submissionTitle: `محتوای ب ${i}`,
        });
      }

      // 3. Store manual_delivery enforces structured ShippingAddressInfo
      const physicalItemRes = await clubService.saveStoreItemAsync(superAdmin, {
        title: 'کتاب نفیس چاپی',
        coinPrice: 30,
        stock: 5,
        deliveryType: 'manual_delivery',
        isActive: true,
      });
      assert(physicalItemRes.ok && Boolean(physicalItemRes.data?.id), 'Physical store item must save');
      const physicalItemId = physicalItemRes.data!.id;

      const missingShippingBuy = await clubService.purchaseStoreItemAsync(memberA, {
        itemId: physicalItemId,
      });
      assert(
        !missingShippingBuy.ok &&
          missingShippingBuy.data?.reasonCode === 'INVALID_SHIPPING_INFO',
        'Physical store purchase without shippingInfo must fail with INVALID_SHIPPING_INFO reasonCode',
      );

      const badPostalBuy = await clubService.purchaseStoreItemAsync(memberA, {
        itemId: physicalItemId,
        shippingInfo: {
          recipientName: 'رضا محمدی',
          mobilePhone: '09121112233',
          fullAddress: 'تهران، خیابان آزادی، پلاک ۱۴، واحد ۲',
          postalCode: '12345',
        },
      });
      assert(
        !badPostalBuy.ok &&
          badPostalBuy.data?.reasonCode === 'INVALID_SHIPPING_INFO' &&
          badPostalBuy.messageKey === 'club.shipping.error.invalidPostalCode',
        'Physical store purchase with non-10-digit postal code must fail with invalidPostalCode message',
      );

      const badMobileBuy = await clubService.purchaseStoreItemAsync(memberA, {
        itemId: physicalItemId,
        shippingInfo: {
          recipientName: 'رضا محمدی',
          mobilePhone: '02188776655',
          fullAddress: 'تهران، خیابان آزادی، پلاک ۱۴، واحد ۲',
          postalCode: '1456789012',
        },
      });
      assert(
        !badMobileBuy.ok &&
          badMobileBuy.data?.reasonCode === 'INVALID_SHIPPING_INFO' &&
          badMobileBuy.messageKey === 'club.shipping.error.invalidMobile',
        'Physical store purchase with invalid mobile must fail with invalidMobile message',
      );

      const okPhysicalBuy = await clubService.purchaseStoreItemAsync(memberA, {
        itemId: physicalItemId,
        shippingInfo: {
          recipientName: 'رضا محمدی',
          mobilePhone: '۰۹۱۲۱۱۱۲۲۳۳',
          provinceCity: 'تهران / تهران',
          fullAddress: 'تهران، خیابان آزادی، پلاک ۱۴، واحد ۲',
          postalCode: '۱۴۵۶۷-۸۹۰۱۲',
          userNote: 'ارسال در ساعات اداری',
        },
      });
      assert(
        okPhysicalBuy.ok &&
          okPhysicalBuy.data?.order?.status === 'pending_delivery' &&
          okPhysicalBuy.data.order.shippingInfo?.mobilePhone === '09121112233' &&
          okPhysicalBuy.data.order.shippingInfo?.postalCode === '1456789012' &&
          okPhysicalBuy.data.order.userNote === 'ارسال در ساعات اداری',
        'Valid physical store purchase must normalize phone/postalCode and start in pending_delivery',
      );

      // 4. Wheel instant_code (unique_pool exhaustion), instant_file (Magic Bytes + SVG ban), and manual_delivery (awaiting_address)
      const fakeSvgBytes = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
      const svgUploadRes = await clubService.uploadStoreDigitalFileAsync(superAdmin, {
        originalFileName: 'bad.svg',
        bytes: fakeSvgBytes,
      });
      assert(
        !svgUploadRes.ok && svgUploadRes.errorCode === 'SVG_FORBIDDEN',
        'Uploading .svg for digital prize delivery must be blocked with SVG_FORBIDDEN',
      );

      const validPdfBytes = new TextEncoder().encode(
        '%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n',
      );
      const pdfUploadRes = await clubService.uploadStoreDigitalFileAsync(superAdmin, {
        originalFileName: 'wheel-ebook.pdf',
        bytes: validPdfBytes,
      });
      assert(
        pdfUploadRes.ok && Boolean(pdfUploadRes.data?.fileId),
        'Valid PDF upload for instant_file prize must succeed',
      );
      const pdfFileId = pdfUploadRes.data!.fileId;

      const saveWheelRes = await clubService.saveWheelConfigAsync(superAdmin, {
        enabled: true,
        freeSpinsPerDay: 5,
        paidSpinEnabled: false,
        paidSpinCoinCost: 10,
        maxPaidSpinsPerDay: 0,
        segments: [
          {
            id: 'seg_unique_code',
            label: 'کد اختصاصی',
            rewardType: 'custom_prize',
            prizeTitle: 'اشتراک ویژه یک‌ماهه',
            deliveryType: 'instant_code',
            codeMode: 'unique_pool',
            uniqueCodes: ['WHEEL-ONE-01'],
            weight: 10,
            colorHex: '#0f766e',
            isActive: true,
          },
          {
            id: 'seg_instant_file',
            label: 'کتاب PDF',
            rewardType: 'custom_prize',
            prizeTitle: 'کتابچه الکترونیک رسام',
            deliveryType: 'instant_file',
            digitalFileId: pdfFileId,
            digitalFileName: 'wheel-ebook.pdf',
            weight: 10,
            colorHex: '#1d4ed8',
            isActive: true,
          },
          {
            id: 'seg_manual_prize',
            label: 'جایزه فیزیکی',
            rewardType: 'custom_prize',
            prizeTitle: 'ماگ سرامیکی رسام',
            deliveryType: 'manual_delivery',
            weight: 10,
            colorHex: '#b45309',
            isActive: true,
          },
        ],
      });
      assert(saveWheelRes.ok, 'Wheel config with instant_code, instant_file, and manual_delivery must save');

      // Spin 1 (roll=0.05 -> lands on seg_unique_code, total weight 30 -> 1.5 <= 10)
      const spinCodeRes = await clubService.spinWheelAsync(memberA, currentNow, () => 0.05);
      assert(
        spinCodeRes.ok &&
          spinCodeRes.data?.segment?.id === 'seg_unique_code' &&
          spinCodeRes.data.order?.status === 'delivered' &&
          spinCodeRes.data.order.deliveredCode === 'WHEEL-ONE-01' &&
          Boolean(spinCodeRes.data.order.deliveredAt),
        'Winning instant_code wheel segment must deliver code immediately and mark order delivered',
      );

      // Verify pool is now exhausted and excluded automatically from next spin
      const wheelAfterPop = await clubService.getWheelConfigAsync();
      const poppedSeg = wheelAfterPop.segments.find((s) => s.id === 'seg_unique_code');
      assert(
        Boolean(poppedSeg) &&
          (poppedSeg!.uniqueCodes?.length ?? -1) === 0 &&
          isWheelSegmentExhausted(poppedSeg!),
        'Consumed single-code wheel segment must have 0 remaining codes and isWheelSegmentExhausted=true',
      );

      // Spin 2 (roll=0.05 -> seg_unique_code is excluded! Remaining active: seg_instant_file (10) & seg_manual_prize (10); 0.05*20=1.0 -> seg_instant_file)
      const spinFileRes = await clubService.spinWheelAsync(memberA, currentNow, () => 0.05);
      assert(
        spinFileRes.ok &&
          spinFileRes.data?.segment?.id === 'seg_instant_file' &&
          spinFileRes.data.order?.status === 'delivered' &&
          spinFileRes.data.order.deliveredFileId === pdfFileId &&
          Boolean(spinFileRes.data.order.deliveredAt),
        'Exhausted wheel segment must be skipped and instant_file wheel win must deliver file immediately',
      );

      // Owner can download wheel instant_file; non-owner blocked with 403
      const dlOwner = await clubService.downloadOrderDigitalFileAsync(
        memberA,
        spinFileRes.data!.order!.id,
      );
      assert(
        dlOwner.ok && dlOwner.data?.fileName === 'wheel-ebook.pdf',
        'Wheel prize owner must be able to download delivered PDF',
      );
      const dlStranger = await clubService.downloadOrderDigitalFileAsync(
        memberB,
        spinFileRes.data!.order!.id,
      );
      assert(
        !dlStranger.ok && dlStranger.statusCode === 403,
        'Non-owner must be blocked from downloading another user’s wheel digital prize',
      );

      // Spin 3 (roll=0.80 -> lands on seg_manual_prize -> awaiting_address)
      const spinManualRes = await clubService.spinWheelAsync(memberA, currentNow, () => 0.8);
      assert(
        spinManualRes.ok &&
          spinManualRes.data?.segment?.id === 'seg_manual_prize' &&
          spinManualRes.data.order?.status === 'awaiting_address' &&
          spinManualRes.data.order.deliveryType === 'manual_delivery',
        'Manual wheel prize win must create order in awaiting_address status',
      );
      const wheelManualOrderId = spinManualRes.data!.order!.id;

      // Non-owner cannot submit shipping info for memberA's wheel order
      const strangerSubmit = await clubService.submitOrderShippingInfoAsync(memberB, {
        orderId: wheelManualOrderId,
        shippingInfo: {
          recipientName: 'سارا کریمی',
          mobilePhone: '09354445566',
          fullAddress: 'اصفهان، خیابان چهارباغ، پلاک ۱۰، واحد ۱',
          postalCode: '8123456789',
        },
      });
      assert(
        !strangerSubmit.ok && strangerSubmit.statusCode === 403,
        'Submitting shipping info for another user’s order must fail with 403 FORBIDDEN',
      );

      // Owner submits valid shipping info -> transitions awaiting_address -> pending_delivery
      const ownerSubmit = await clubService.submitOrderShippingInfoAsync(memberA, {
        orderId: wheelManualOrderId,
        shippingInfo: {
          recipientName: 'رضا محمدی',
          mobilePhone: '09121112233',
          provinceCity: 'تهران / کرج',
          fullAddress: 'کرج، بلوار مطهری، کوچه یاس، پلاک ۲۲',
          postalCode: '3145678901',
          userNote: 'لطفاً قبل از ارسال تماس بگیرید',
        },
      });
      assert(
        ownerSubmit.ok &&
          ownerSubmit.data?.status === 'pending_delivery' &&
          ownerSubmit.data.shippingInfo?.postalCode === '3145678901',
        'Owner submitting valid shipping info must transition awaiting_address to pending_delivery',
      );

      // Owner can still edit address while pending_delivery
      const ownerEdit = await clubService.submitOrderShippingInfoAsync(memberA, {
        orderId: wheelManualOrderId,
        shippingInfo: {
          recipientName: 'رضا محمدی',
          mobilePhone: '09121112233',
          provinceCity: 'تهران / کرج',
          fullAddress: 'کرج، بلوار مطهری، کوچه یاس، پلاک ۲۴، واحد ۳',
          postalCode: '3145678902',
        },
      });
      assert(
        ownerEdit.ok &&
          ownerEdit.data?.status === 'pending_delivery' &&
          ownerEdit.data.shippingInfo?.postalCode === '3145678902',
        'Owner must be able to update shippingInfo while order is still pending_delivery',
      );

      // Admin marks delivered with trackingOrDeliveryCode -> sets deliveredAt & locks further user edits
      const adminDeliverRes = await clubService.updateOrderStatusAsync(superAdmin, {
        orderId: wheelManualOrderId,
        status: 'delivered',
        trackingOrDeliveryCode: 'POST-987654321012',
        adminNote: 'با پست پیشتاز ارسال شد',
      });
      assert(
        adminDeliverRes.ok &&
          adminDeliverRes.data?.order?.status === 'delivered' &&
          adminDeliverRes.data.order.trackingOrDeliveryCode === 'POST-987654321012' &&
          Boolean(adminDeliverRes.data.order.deliveredAt),
        'Admin updateOrderStatusAsync must persist trackingOrDeliveryCode and deliveredAt',
      );

      const editAfterDelivered = await clubService.submitOrderShippingInfoAsync(memberA, {
        orderId: wheelManualOrderId,
        shippingInfo: {
          recipientName: 'رضا محمدی',
          mobilePhone: '09121112233',
          fullAddress: 'تهران، خیابان جدید، پلاک ۱۰۰، واحد ۱',
          postalCode: '1111122222',
        },
      });
      assert(
        !editAfterDelivered.ok && editAfterDelivered.errorCode === 'ORDER_NOT_EDITABLE',
        'Editing shipping info after order is delivered must be rejected with ORDER_NOT_EDITABLE',
      );

      // User sees trackingOrDeliveryCode in listUserOrdersAsync
      const userOrders = await clubService.listUserOrdersAsync(memberA);
      const deliveredWheelOrder = userOrders.data?.find((o) => o.id === wheelManualOrderId);
      assert(
        Boolean(deliveredWheelOrder) &&
          deliveredWheelOrder!.trackingOrDeliveryCode === 'POST-987654321012',
        'User order history must expose trackingOrDeliveryCode saved by admin',
      );

      // 5. Multi-winner Lottery instant_code (min uniqueCodes >= winnerCount) & instant_file
      const badLotRes = await clubService.saveLotteryAsync(superAdmin, {
        title: 'قرعه‌کشی با کد ناکافی',
        prizeTitle: 'کد هدیه',
        ticketCoinCost: 10,
        maxTicketsPerUser: 2,
        winnerCount: 2,
        drawAt: '2026-09-05T15:00:00.000Z',
        status: 'open',
        deliveryType: 'instant_code',
        codeMode: 'unique_pool',
        uniqueCodes: ['ONLY-ONE-CODE'],
      });
      assert(
        !badLotRes.ok &&
          badLotRes.errorCode === 'INSUFFICIENT_UNIQUE_CODES_FOR_WINNERS',
        'Saving unique_pool lottery with fewer codes than winnerCount must fail',
      );

      const codeLotRes = await clubService.saveLotteryAsync(superAdmin, {
        title: 'قرعه‌کشی کدهای یکتا',
        prizeTitle: 'کد اشتراک طاقچه',
        ticketCoinCost: 10,
        maxTicketsPerUser: 2,
        winnerCount: 2,
        drawAt: '2026-09-05T15:00:00.000Z',
        status: 'open',
        deliveryType: 'instant_code',
        codeMode: 'unique_pool',
        uniqueCodes: ['LOT-CODE-A', 'LOT-CODE-B'],
      });
      assert(codeLotRes.ok && Boolean(codeLotRes.data?.id), 'Valid unique_pool lottery must save');
      const codeLotId = codeLotRes.data!.id;

      await clubService.enterLotteryAsync(
        memberA,
        { lotteryId: codeLotId, ticketCount: 1 },
        currentNow,
      );
      await clubService.enterLotteryAsync(
        memberB,
        { lotteryId: codeLotId, ticketCount: 1 },
        currentNow,
      );

      const codeLotDraw = await clubService.executeLotteryDrawAsync(
        superAdmin,
        codeLotId,
        currentNow,
        () => 0.1,
      );
      assert(
        codeLotDraw.ok &&
          codeLotDraw.data?.winners.length === 2 &&
          codeLotDraw.data.createdOrders.length === 2 &&
          codeLotDraw.data.createdOrders.every(
            (o) => o.status === 'delivered' && Boolean(o.deliveredAt) && Boolean(o.deliveredCode),
          ) &&
          new Set(codeLotDraw.data.createdOrders.map((o) => o.deliveredCode)).size === 2 &&
          (codeLotDraw.data.lottery?.uniqueCodes?.length ?? -1) === 0,
        'Multi-winner unique_pool lottery draw must assign 2 distinct codes immediately and empty the pool',
      );

      const fileLotRes = await clubService.saveLotteryAsync(superAdmin, {
        title: 'قرعه‌کشی بسته دیجیتال',
        prizeTitle: 'مجموعه صوتی فاخر',
        ticketCoinCost: 10,
        maxTicketsPerUser: 2,
        winnerCount: 1,
        drawAt: '2026-09-06T15:00:00.000Z',
        status: 'open',
        deliveryType: 'instant_file',
        digitalExternalUrl: 'https://cdn.rassam.ir/prizes/audio-pack.zip',
      });
      assert(fileLotRes.ok && Boolean(fileLotRes.data?.id), 'instant_file lottery with https link must save');
      await clubService.enterLotteryAsync(
        memberB,
        { lotteryId: fileLotRes.data!.id, ticketCount: 1 },
        currentNow,
      );
      const fileLotDraw = await clubService.executeLotteryDrawAsync(
        superAdmin,
        fileLotRes.data!.id,
        currentNow,
        () => 0.2,
      );
      assert(
        fileLotDraw.ok &&
          fileLotDraw.data?.createdOrders.length === 1 &&
          fileLotDraw.data.createdOrders[0].status === 'delivered' &&
          fileLotDraw.data.createdOrders[0].deliveredExternalUrl ===
            'https://cdn.rassam.ir/prizes/audio-pack.zip',
        'instant_file lottery draw must immediately deliver external https link',
      );

      // Also verify manual_delivery lottery win lands in awaiting_address and shows in admin filter + enriched profile contact
      const manualLotRes = await clubService.saveLotteryAsync(superAdmin, {
        title: 'قرعه‌کشی جایزه فیزیکی',
        prizeTitle: 'بسته هدیه فیزیکی',
        ticketCoinCost: 10,
        maxTicketsPerUser: 2,
        winnerCount: 1,
        drawAt: '2026-09-07T15:00:00.000Z',
        status: 'open',
        deliveryType: 'manual_delivery',
      });
      await clubService.enterLotteryAsync(
        memberB,
        { lotteryId: manualLotRes.data!.id, ticketCount: 1 },
        currentNow,
      );
      const manualLotDraw = await clubService.executeLotteryDrawAsync(
        superAdmin,
        manualLotRes.data!.id,
        currentNow,
        () => 0.2,
      );
      assert(
        manualLotDraw.ok &&
          manualLotDraw.data?.createdOrders[0]?.status === 'awaiting_address',
        'Manual lottery draw must create order in awaiting_address status',
      );

      // 6. Admin delivery desk enrichment (userProfileContact) + awaiting_address filter + tracking search
      const awaitingAdminList = await clubService.listAdminOrdersAsync(superAdmin, {
        status: 'awaiting_address',
      });
      assert(
        awaitingAdminList.ok &&
          awaitingAdminList.data?.length === 1 &&
          awaitingAdminList.data[0].userId === memberB.id &&
          awaitingAdminList.data[0].userProfileContact?.email === 'sara@rassam.local' &&
          awaitingAdminList.data[0].userProfileContact?.mobile === '09354445566',
        'Admin orders filter for awaiting_address must return exact order enriched with userProfileContact',
      );

      const searchByTracking = await clubService.listAdminOrdersAsync(superAdmin, {
        query: 'POST-987654321012',
      });
      assert(
        searchByTracking.ok &&
          searchByTracking.data?.length === 1 &&
          searchByTracking.data[0].id === wheelManualOrderId,
        'Admin order search must match trackingOrDeliveryCode',
      );
    },
  },
  {
    id: 'stage48.searchTopicAutocomplete',
    nameKey: 'tests.stage48.searchTopicAutocomplete.name',
    descriptionKey: 'tests.stage48.searchTopicAutocomplete.desc',
    run: async () => {
      // 1. Immutable guardrails check
      assert(
        envConfig.databaseVersion === 35 && DATABASE_MIGRATIONS.length === 35,
        'DB_VERSION and DATABASE_MIGRATIONS must remain locked at 35',
      );
      assert(
        FEATURE_FLAG_KEYS.length === 7 && ALL_PERMISSION_KEYS.length === 10,
        'FEATURE_FLAG_KEYS (7) and ALL_PERMISSION_KEYS (10) must remain unchanged',
      );

      // 2. Build realistic multi-age taxonomy & published/draft/deleted snapshots
      const ageGroups: AgeGroup[] = [
        {
          id: 1,
          key: 'child',
          name: 'کودک',
          minAge: 4,
          maxAge: 9,
          themeKey: 'playful',
          sortOrder: 1,
          isActive: true,
        },
        {
          id: 2,
          key: 'teen',
          name: 'نوجوان',
          minAge: 10,
          maxAge: 15,
          themeKey: 'modern',
          sortOrder: 2,
          isActive: true,
        },
        {
          id: 3,
          key: 'youth',
          name: 'جوان و بزرگسال',
          minAge: 16,
          maxAge: null,
          themeKey: 'editorial',
          sortOrder: 3,
          isActive: true,
        },
      ];

      const topics: Topic[] = [
        {
          id: 10,
          parentId: null,
          name: 'کتاب و مطالعه',
          slug: 'ketab-motale',
          icon: null,
          sortOrder: 1,
          isActive: true,
        },
        {
          id: 11,
          parentId: 10,
          name: 'معرفی کتاب کودک',
          slug: 'moarefi-ketab-koodak',
          icon: null,
          sortOrder: 2,
          isActive: true,
        },
        {
          id: 12,
          parentId: 10,
          name: 'کتابچه تاریخ معاصر',
          slug: 'ketabche-tarikh',
          icon: null,
          sortOrder: 3,
          isActive: true,
        },
        {
          id: 13,
          parentId: 10,
          name: 'مکتب‌خانه و سنت',
          slug: 'maktabkhaneh',
          icon: null,
          sortOrder: 4,
          isActive: true,
        },
        {
          id: 14,
          parentId: null,
          name: 'قصه و داستان',
          slug: 'ghesseh-dastan',
          icon: null,
          sortOrder: 5,
          isActive: true,
        },
        {
          id: 15,
          parentId: null,
          name: 'کتابخانه خالی',
          slug: 'ketabkhaneh-empty',
          icon: null,
          sortOrder: 6,
          isActive: true,
        },
        {
          id: 16,
          parentId: null,
          name: 'کتاب پیش‌نویس',
          slug: 'ketab-draft-only',
          icon: null,
          sortOrder: 7,
          isActive: true,
        },
        {
          id: 17,
          parentId: null,
          name: 'اندیشه و فرهنگ',
          slug: 'andisheh-farhang',
          icon: null,
          sortOrder: 8,
          isActive: true,
        },
      ];

      const makeItem = (
        id: number,
        title: string,
        status: ContentStatus = ContentStatus.Published,
        deletedAt: string | null = null,
      ): ContentItem => ({
        id,
        title,
        slug: `item-${id}`,
        format: 'Article',
        status,
        summary: title,
        body: `<p>${title}</p>`,
        searchText: title,
        languageCode: 'fa',
        thumbnailKey: null,
        readWatchMinutes: 5,
        viewCount: 10,
        likeCount: 2,
        downloadCount: 0,
        isFeatured: false,
        impactLevelId: 1,
        publishedAt: status === ContentStatus.Published ? '2026-08-01T10:00:00.000Z' : null,
        createdAt: '2026-08-01T10:00:00.000Z',
        updatedAt: '2026-08-01T10:00:00.000Z',
        createdById: 1,
        deletedAt,
      });

      const snapshots: RecommendationContentSnapshot[] = [
        // Child-tagged published item under topic 11 (child of 10) + co-occurring topic 14
        {
          item: makeItem(101, 'قصه کتاب کوچک'),
          topicIds: [11, 14],
          tagIds: [1],
          personIds: [],
          ageGroupIds: [1], // explicit child
        },
        // Youth-only published item under topic 12 (child of 10) + co-occurring topic 17
        {
          item: makeItem(102, 'تحلیل تاریخ معاصر'),
          topicIds: [12, 17],
          tagIds: [2],
          personIds: [],
          ageGroupIds: [3], // youth only
        },
        // Teen-only published item under topic 13 (child of 10)
        {
          item: makeItem(103, 'آشنایی با مکتب‌خانه'),
          topicIds: [13],
          tagIds: [2],
          personIds: [],
          ageGroupIds: [2], // teen only
        },
        // Draft item under topic 16 -> must never count
        {
          item: makeItem(104, 'کتاب در حال نگارش', ContentStatus.Draft),
          topicIds: [16],
          tagIds: [],
          personIds: [],
          ageGroupIds: [1, 2, 3],
        },
        // Soft-deleted item under topic 15 -> must never count
        {
          item: makeItem(
            105,
            'کتاب حذف‌شده',
            ContentStatus.Published,
            '2026-08-10T00:00:00.000Z',
          ),
          topicIds: [15],
          tagIds: [],
          personIds: [],
          ageGroupIds: [1, 2, 3],
        },
      ];

      // 3. Strictly empty results for 0-char, whitespace-only, punctuation-only, and 1-char queries
      for (const shortQuery of ['', '   ', 'م', '  م  ', 'a', ' ! ']) {
        const res = computeTopicSuggestionsForQuery({
          query: shortQuery,
          topics,
          snapshots,
          allAgeGroups: ageGroups,
          activeAgeGroup: ageGroups[2],
        });
        assert(
          res.directMatches.length === 0 && res.relatedSuggestions.length === 0,
          `Query "${shortQuery}" (< 2 normalized chars) must return empty autocomplete lists`,
        );
      }

      // 4. >= 2 chars with Arabic Kaf ("كتاب") normalizes to "کتاب", ranks startsWith first, includes parentTitle, excludes empty/draft/deleted topics, and has ZERO overlap between direct & related
      const youthRes = computeTopicSuggestionsForQuery({
        query: 'كتاب',
        topics,
        snapshots,
        allAgeGroups: ageGroups,
        activeAgeGroup: ageGroups[2],
      });
      const directIds = youthRes.directMatches.map((m) => m.topic.id);
      const relatedIds = youthRes.relatedSuggestions.map((m) => m.topic.id);

      assert(
        directIds.includes(10) &&
          directIds.includes(11) &&
          directIds.includes(12) &&
          !directIds.includes(15) &&
          !directIds.includes(16),
        'Arabic "كتاب" must match active non-empty topics (10, 11, 12) and exclude empty/draft/deleted topics (15, 16)',
      );
      assert(
        youthRes.directMatches[0].topic.id === 10 &&
          youthRes.directMatches[0].matchType === 'starts_with' &&
          youthRes.directMatches[0].publishedCount === 3,
        'startsWith match "کتاب و مطالعه" (with 3 descendant published items) must rank strictly #1',
      );
      const childTopicEntry = youthRes.directMatches.find((m) => m.topic.id === 11);
      assert(
        Boolean(childTopicEntry) &&
          childTopicEntry!.parentTitle === 'کتاب و مطالعه' &&
          childTopicEntry!.matchType === 'word_starts_with',
        'Subtopic "معرفی کتاب کودک" must carry parentTitle="کتاب و مطالعه" and matchType="word_starts_with"',
      );
      assert(
        relatedIds.length > 0 &&
          relatedIds.every((id) => !directIds.includes(id)) &&
          (relatedIds.includes(13) || relatedIds.includes(14) || relatedIds.includes(17)),
        'relatedSuggestions must contain non-overlapping tree/co-occurrence topics (13/14/17) with zero duplicates from directMatches',
      );

      // 5. Strict Child Zero-Leak: in child mode, youth-only (12, 17) & teen-only (13) topics must NEVER appear
      const childRes = computeTopicSuggestionsForQuery({
        query: 'كتاب',
        topics,
        snapshots,
        allAgeGroups: ageGroups,
        activeAgeGroup: ageGroups[0], // child
      });
      const childDirectIds = childRes.directMatches.map((m) => m.topic.id);
      const childRelatedIds = childRes.relatedSuggestions.map((m) => m.topic.id);
      const allChildIds = [...childDirectIds, ...childRelatedIds];

      assert(
        childDirectIds.includes(10) &&
          childDirectIds.includes(11) &&
          childRes.directMatches.find((m) => m.topic.id === 10)?.publishedCount === 1 &&
          childRelatedIds.includes(14),
        'In child mode, topics with child-tagged published content (10, 11, related 14) must appear with exact child publishedCount=1',
      );
      assert(
        !allChildIds.includes(12) &&
          !allChildIds.includes(13) &&
          !allChildIds.includes(15) &&
          !allChildIds.includes(16) &&
          !allChildIds.includes(17),
        'In child mode, non-child/empty/draft topics (12, 13, 15, 16, 17) must NEVER leak into directMatches or relatedSuggestions',
      );

      // 6. Safe highlight helper (normalizes Arabic Kaf/Yeh & ZWNJ without any HTML injection)
      const range = findSafeHighlightRange('کتاب‌خوانی کودک', 'كتاب');
      assert(
        range !== null &&
          'کتاب‌خوانی کودک'.slice(range.start, range.end) === 'کتاب',
        'findSafeHighlightRange must accurately locate normalized Arabic/Persian substring safely',
      );
    },
  },
  {
    id: 'stage48.contentSearchAutocompleteAndRassamBrand',
    nameKey: 'tests.stage48.contentSearchAutocompleteAndRassamBrand.name',
    descriptionKey: 'tests.stage48.contentSearchAutocompleteAndRassamBrand.desc',
    run: async () => {
      // 1. Immutable technical guardrails (DB name, sandbox DB name, backup appName, DB_VERSION, constants)
      assert(
        envConfig.databaseVersion === 35 && DATABASE_MIGRATIONS.length === 35,
        `DB_VERSION and DATABASE_MIGRATIONS must stay 35 (got ${envConfig.databaseVersion}/${DATABASE_MIGRATIONS.length})`,
      );
      assert(
        envConfig.databaseName === 'MerajAndishehDB' &&
          RESTORE_SANDBOX_DB_NAME === 'MerajAndisheh_RestoreTestDB' &&
          BACKUP_APP_NAME === 'MerajAndisheh',
        'Technical IndexedDB name, restore sandbox DB name, and .bak appName must remain untouched',
      );
      assert(
        FEATURE_FLAG_KEYS.length === 7 && ALL_PERMISSION_KEYS.length === 10,
        'FEATURE_FLAG_KEYS (7) and ALL_PERMISSION_KEYS (10) must remain unchanged',
      );
      assert(
        enResources['health.card.logs.title'] === undefined,
        'health.card.logs.title must remain intentionally omitted in en.ts',
      );

      // 2. Display Brand rebrand to Rassam + safe legacy migration
      assert(
        faPublicResources['app.name'] === DEFAULT_BRAND_TITLE_FA &&
          DEFAULT_BRAND_TITLE_FA === 'رسام' &&
          enResources['app.name'] === DEFAULT_BRAND_TITLE_EN &&
          DEFAULT_BRAND_TITLE_EN === 'Rassam',
        'Display app.name must be رسام (fa) and Rassam (en)',
      );
      assert(
        INITIAL_SITE_SETTINGS.find((s) => s.key === 'Site.Title')?.value === 'رسام',
        'Default seeded Site.Title must be رسام',
      );
      assert(
        normalizeLegacyBrandSiteTitle('معراج اندیشه') === 'رسام' &&
          normalizeLegacyBrandSiteTitle('معراج‌اندیشه') === 'رسام' &&
          normalizeLegacyBrandSiteTitle('Meraj Andisheh') === 'Rassam' &&
          normalizeLegacyBrandSiteTitle('meraj andisheh') === 'Rassam' &&
          normalizeLegacyBrandSiteTitle('   ') === 'رسام' &&
          normalizeLegacyBrandSiteTitle('معراج اندیشه نو') === 'معراج اندیشه نو' &&
          normalizeLegacyBrandSiteTitle('استودیو نور') === 'استودیو نور',
        'Legacy brand migration must upgrade exact legacy defaults while preserving custom admin titles',
      );

      // 3. Build fixture catalog for two-section content autocomplete
      const ageGroups: AgeGroup[] = [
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
          maxAge: 15,
          themeKey: 'modern',
          sortOrder: 2,
          isActive: true,
        },
        {
          id: 3,
          key: 'youth',
          name: 'جوان و بزرگسال',
          minAge: 16,
          maxAge: null,
          themeKey: 'editorial',
          sortOrder: 3,
          isActive: true,
        },
      ];

      const topics: Topic[] = [
        {
          id: 100,
          parentId: null,
          name: 'رسانه و فرهنگ',
          slug: 'media-culture',
          icon: null,
          sortOrder: 1,
          isActive: true,
        },
        {
          id: 101,
          parentId: 100,
          name: 'سواد رسانه‌ای',
          slug: 'media-literacy',
          icon: null,
          sortOrder: 2,
          isActive: true,
        },
        {
          id: 102,
          parentId: 100,
          name: 'سینمای مستند',
          slug: 'documentary-cinema',
          icon: null,
          sortOrder: 3,
          isActive: true,
        },
        {
          id: 200,
          parentId: null,
          name: 'داستان کودک',
          slug: 'child-stories',
          icon: null,
          sortOrder: 4,
          isActive: true,
        },
      ];

      const tags: Tag[] = [
        { id: 10, name: 'خبر جعلی', slug: 'fake-news' },
        { id: 11, name: 'کتاب‌خوانی', slug: 'book-reading' },
      ];

      const persons: Person[] = [
        { id: 50, name: 'استاد کیانی', slug: 'ostad-kiani', bio: '', photoKey: null },
      ];

      const makeContent = (
        id: number,
        title: string,
        slug: string,
        format: ContentItem['format'],
        opts?: {
          summary?: string;
          status?: ContentStatus;
          deletedAt?: string | null;
          viewCount?: number;
          speakerName?: string | null;
        },
      ): ContentItem => ({
        id,
        title,
        slug,
        format,
        status: opts?.status ?? ContentStatus.Published,
        summary: opts?.summary ?? title,
        body: `<p>${title}</p>`,
        searchText: title,
        languageCode: 'fa',
        thumbnailKey: null,
        readWatchMinutes: 10,
        viewCount: opts?.viewCount ?? 20,
        likeCount: 5,
        downloadCount: 0,
        isFeatured: false,
        impactLevelId: 1,
        speakerName: opts?.speakerName ?? null,
        publishedAt:
          (opts?.status ?? ContentStatus.Published) === ContentStatus.Published
            ? '2026-08-10T10:00:00.000Z'
            : null,
        createdAt: '2026-08-10T10:00:00.000Z',
        updatedAt: '2026-08-10T10:00:00.000Z',
        createdById: 1,
        deletedAt: opts?.deletedAt ?? null,
      });

      const snapshots: RecommendationContentSnapshot[] = [
        // Exact title match (Film -> #/films/...)
        {
          item: makeContent(1, 'سواد رسانه‌ای', 'media-literacy-film', 'Film', {
            viewCount: 50,
          }),
          topicIds: [101],
          tagIds: [10],
          personIds: [50],
          ageGroupIds: [3],
        },
        // Prefix title match (Book -> #/books/...)
        {
          item: makeContent(2, 'سواد رسانه‌ای در خانواده', 'media-literacy-book', 'Book', {
            viewCount: 80,
          }),
          topicIds: [101],
          tagIds: [11],
          personIds: [],
          ageGroupIds: [3],
        },
        // Unrelated title, matched ONLY via connected person/tag (Article -> #/content/...)
        {
          item: makeContent(3, 'روایت‌های معاصر تصویر', 'contemporary-visuals', 'Article', {
            viewCount: 40,
          }),
          topicIds: [102],
          tagIds: [10],
          personIds: [50],
          ageGroupIds: [3],
        },
        // Sibling topic content — does NOT match query directly, MUST appear in recommendedContents!
        {
          item: makeContent(4, 'تحلیل قاب و تصویر در مستند', 'doc-frame-analysis', 'Video', {
            viewCount: 65,
          }),
          topicIds: [102],
          tagIds: [],
          personIds: [],
          ageGroupIds: [3],
        },
        // Child-only content
        {
          item: makeContent(5, 'ماجرای روباه باهوش', 'smart-fox-story', 'Book', {
            viewCount: 30,
          }),
          topicIds: [200],
          tagIds: [11],
          personIds: [],
          ageGroupIds: [1],
        },
        // Draft item matching exact title -> must NEVER appear
        {
          item: makeContent(6, 'سواد رسانه‌ای', 'draft-media-literacy', 'Article', {
            status: ContentStatus.Draft,
          }),
          topicIds: [101],
          tagIds: [10],
          personIds: [50],
          ageGroupIds: [1, 2, 3],
        },
        // Soft-deleted item matching exact title -> must NEVER appear
        {
          item: makeContent(7, 'سواد رسانه‌ای', 'deleted-media-literacy', 'Article', {
            deletedAt: '2026-08-12T00:00:00.000Z',
          }),
          topicIds: [101],
          tagIds: [10],
          personIds: [50],
          ageGroupIds: [1, 2, 3],
        },
      ];

      // 4. < 2 normalized chars -> strictly empty results
      for (const shortQ of ['', '   ', 'س', '  س  ', 'x']) {
        const emptyRes = computeContentSearchSuggestions({
          query: shortQ,
          snapshots,
          topics,
          tags,
          persons,
          allAgeGroups: ageGroups,
          activeAgeGroup: ageGroups[2],
        });
        assert(
          emptyRes.directContents.length === 0 && emptyRes.recommendedContents.length === 0,
          `Query "${shortQ}" (< 2 normalized chars) must return empty directContents and recommendedContents`,
        );
      }

      // 5. Exact title ranks #1, format-aware routePath, zero draft/deleted leakage, and non-overlapping recommendedContents
      const exactTitleRes = computeContentSearchSuggestions({
        query: 'سواد رسانه ای',
        snapshots,
        topics,
        tags,
        persons,
        allAgeGroups: ageGroups,
        activeAgeGroup: ageGroups[2],
      });
      assert(
        exactTitleRes.directContents.length >= 2 &&
          exactTitleRes.directContents[0].id === 1 &&
          exactTitleRes.directContents[0].routePath === '#/films/media-literacy-film' &&
          exactTitleRes.directContents[1].id === 2 &&
          exactTitleRes.directContents[1].routePath === '#/books/media-literacy-book',
        'Exact normalized title must rank #1 with #/films/... and prefix book match #2 with #/books/...',
      );
      const directIdSet = new Set(exactTitleRes.directContents.map((c) => c.id));
      assert(
        !directIdSet.has(6) && !directIdSet.has(7),
        'Draft (6) and soft-deleted (7) items must never appear in directContents',
      );
      assert(
        exactTitleRes.recommendedContents.length > 0 &&
          exactTitleRes.recommendedContents.every((r) => !directIdSet.has(r.id) && r.score > 0) &&
          exactTitleRes.recommendedContents.some(
            (r) => r.id === 4 && r.routePath === '#/content/doc-frame-analysis',
          ),
        'recommendedContents must contain related sibling-topic content (4 -> #/content/...) with score > 0 and ZERO overlap with directContents',
      );

      // 6. Person & Tag matching with Arabic Kaf/Yeh normalization ("كیانی" -> "کیانی", "كتابخوانی" -> "کتاب‌خوانی")
      const personRes = computeContentSearchSuggestions({
        query: 'كیانی',
        snapshots,
        topics,
        tags,
        persons,
        allAgeGroups: ageGroups,
        activeAgeGroup: ageGroups[2],
      });
      assert(
        personRes.directContents.some(
          (c) => c.id === 3 && c.matchReason === 'person' && c.matchLabel === 'استاد کیانی',
        ) &&
          personRes.recommendedContents.some((c) => c.id === 4) &&
          personRes.recommendedContents.every(
            (r) => !personRes.directContents.some((d) => d.id === r.id),
          ),
        'Arabic Kaf/Yeh normalized person query "كیانی" must match item 3 with matchReason="person" and suggest related content without overlap',
      );

      const tagRes = computeContentSearchSuggestions({
        query: 'كتابخوانی',
        snapshots,
        topics,
        tags,
        persons,
        allAgeGroups: ageGroups,
        activeAgeGroup: ageGroups[2],
      });
      assert(
        tagRes.directContents.some(
          (c) => c.id === 5 && c.matchReason === 'tag' && c.matchLabel === 'کتاب‌خوانی',
        ),
        'Arabic Kaf normalized tag query "كتابخوانی" must match tagged content item 5 with matchReason="tag"',
      );

      // 7. Strict Child Zero-Leak: even typing the EXACT title of youth-only content returns ZERO items in child mode
      const childLeakCheck = computeContentSearchSuggestions({
        query: 'سواد رسانه‌ای',
        snapshots,
        topics,
        tags,
        persons,
        allAgeGroups: ageGroups,
        activeAgeGroup: ageGroups[0], // child
      });
      assert(
        childLeakCheck.directContents.length === 0 &&
          childLeakCheck.recommendedContents.length === 0,
        'In child mode, even exact title of non-child content must return ZERO direct and ZERO recommended results',
      );

      const childAllowedCheck = computeContentSearchSuggestions({
        query: 'روباه',
        snapshots,
        topics,
        tags,
        persons,
        allAgeGroups: ageGroups,
        activeAgeGroup: ageGroups[0], // child
      });
      assert(
        childAllowedCheck.directContents.length === 1 &&
          childAllowedCheck.directContents[0].id === 5 &&
          childAllowedCheck.directContents[0].routePath === '#/books/smart-fox-story' &&
          childAllowedCheck.recommendedContents.length === 0,
        'In child mode, explicitly child-tagged published content (5) must be returned without leaking youth items sharing tag 11',
      );
    },
  },
];
