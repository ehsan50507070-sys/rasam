import { ContentStatus } from '../core/domain/content';
import { ALL_PERMISSION_KEYS } from '../core/domain/permissions';
import { FEATURE_FLAG_KEYS } from '../core/domain/settings';
import type { Topic } from '../core/domain/taxonomy';
import { envConfig } from '../infrastructure/config/envConfig';
import {
  CONTENT_FORM_TAB_KEYS,
  mapValidationFieldToTab,
} from '../web/admin/pages/contentForm/types';
import {
  LAYOUT_TAB_KEYS,
  buildTopicTreeNodes,
  flattenTopicTree,
} from '../web/admin/pages/layout/types';
import {
  PORTALS_TAB_KEYS,
  getContentStatusVariant,
  getFilmKindLabelKey,
} from '../web/admin/pages/portals/types';
import {
  PROFILE_TAB_IDS,
  extractProfileTabFromRoute,
} from '../web/pages/account/profile/types';
import { STAGE_TEST_LOADERS } from './stageTestRegistry';
import { assert, assertEqual, type UnitTestCase } from './testRunner';

export const stage41Tests: UnitTestCase[] = [
  {
    id: 'stage41-config-and-guardrails',
    nameKey: 'tests.stage41.configAndGuardrails.name',
    descriptionKey: 'tests.stage41.configAndGuardrails.desc',
    run: async () => {
      assert(
        envConfig.stageNumber >= 41,
        `envConfig.stageNumber باید >= 41 باشد (مقدار فعلی: ${envConfig.stageNumber}).`,
      );
      assert(
        envConfig.totalStages >= 41,
        `envConfig.totalStages باید >= 41 باشد (مقدار فعلی: ${envConfig.totalStages}).`,
      );
      assert(
        envConfig.databaseVersion >= 27,
        `نسخه پایگاه داده باید >= 27 باشد (مقدار فعلی: ${envConfig.databaseVersion}).`,
      );
      assertEqual(
        FEATURE_FLAG_KEYS.length,
        7,
        'تعداد FEATURE_FLAG_KEYS باید دقیقاً ۷ کلید باقی بماند.',
      );
      assertEqual(
        ALL_PERMISSION_KEYS.length,
        10,
        'تعداد ALL_PERMISSION_KEYS باید دقیقاً ۱۰ کلید باقی بماند.',
      );
      assert(
        STAGE_TEST_LOADERS.length >= 41,
        `رجیستری تست‌ها باید حداقل ۴۱ مرحله داشته باشد (فعلی: ${STAGE_TEST_LOADERS.length}).`,
      );
      for (let stage = 1; stage <= 41; stage += 1) {
        assert(
          STAGE_TEST_LOADERS.some((entry) => entry.stage === stage),
          `مرحله ${stage} باید در STAGE_TEST_LOADERS ثبت شده باشد.`,
        );
      }
    },
  },
  {
    id: 'stage41-refactored-modules-integrity',
    nameKey: 'tests.stage41.refactoredModulesIntegrity.name',
    descriptionKey: 'tests.stage41.refactoredModulesIntegrity.desc',
    run: async () => {
      // 1. Entry-point refactored shells (must preserve exact named exports)
      const [layoutPage, portalsPage, profilePage, contentFormPage] = await Promise.all([
        import('../web/admin/pages/AdminLayoutPage'),
        import('../web/admin/pages/AdminPortalsPage'),
        import('../web/pages/account/ProfilePage'),
        import('../web/admin/pages/AdminContentFormPage'),
      ]);

      assertEqual(typeof layoutPage.AdminLayoutPage, 'function', 'AdminLayoutPage باید خروجی تابعی داشته باشد.');
      assertEqual(typeof portalsPage.AdminPortalsPage, 'function', 'AdminPortalsPage باید خروجی تابعی داشته باشد.');
      assertEqual(typeof profilePage.ProfilePage, 'function', 'ProfilePage باید خروجی تابعی داشته باشد.');
      assertEqual(typeof contentFormPage.AdminContentFormPage, 'function', 'AdminContentFormPage باید خروجی تابعی داشته باشد.');

      // 2. AdminLayoutPage 4 lazy tabs
      const layoutTabs = await Promise.all([
        import('../web/admin/pages/layout/LayoutHeroSlidesTab'),
        import('../web/admin/pages/layout/LayoutHomeShelvesTab'),
        import('../web/admin/pages/layout/LayoutStaticPagesTab'),
        import('../web/admin/pages/layout/LayoutAnnouncementsTab'),
      ]);
      for (const mod of layoutTabs) {
        assertEqual(typeof mod.default, 'function', 'هر تب چیدمان باید default export تابعی برای React.lazy داشته باشد.');
      }

      // 3. AdminPortalsPage 3 lazy tabs
      const portalTabs = await Promise.all([
        import('../web/admin/pages/portals/PortalsFilmsTab'),
        import('../web/admin/pages/portals/PortalsBooksTab'),
        import('../web/admin/pages/portals/PortalsGamesTab'),
      ]);
      for (const mod of portalTabs) {
        assertEqual(typeof mod.default, 'function', 'هر تب پورتال باید default export تابعی برای React.lazy داشته باشد.');
      }

      // 4. ProfilePage 7 lazy tabs
      const profileTabs = await Promise.all([
        import('../web/pages/account/profile/ProfileInfoTab'),
        import('../web/pages/account/profile/ProfileBookmarksTab'),
        import('../web/pages/account/profile/ProfileDownloadsTab'),
        import('../web/pages/account/profile/ProfileRequestsTab'),
        import('../web/pages/account/profile/ProfilePersonalizationTab'),
        import('../web/pages/account/profile/ProfileStudyOfflineTab'),
        import('../web/pages/account/profile/ProfileDangerZoneTab'),
      ]);
      for (const mod of profileTabs) {
        assertEqual(typeof mod.default, 'function', 'هر تب پروفایل باید default export تابعی برای React.lazy داشته باشد.');
      }

      // 5. AdminContentFormPage 5 lazy tabs + unified hook + modals
      const [
        basicTab,
        filesTab,
        sourcesTab,
        taxonomyTab,
        audienceTab,
        modalsMod,
        hookMod,
      ] = await Promise.all([
        import('../web/admin/pages/contentForm/ContentFormBasicTab'),
        import('../web/admin/pages/contentForm/ContentFormFilesTab'),
        import('../web/admin/pages/contentForm/ContentFormSourcesTab'),
        import('../web/admin/pages/contentForm/ContentFormTaxonomyTab'),
        import('../web/admin/pages/contentForm/ContentFormAudienceTab'),
        import('../web/admin/pages/contentForm/ContentFormModals'),
        import('../web/admin/pages/contentForm/useAdminContentForm'),
      ]);

      for (const mod of [basicTab, filesTab, sourcesTab, taxonomyTab, audienceTab, modalsMod]) {
        assertEqual(typeof mod.default, 'function', 'هر ماژول فرم محتوا باید default export تابعی داشته باشد.');
      }
      assertEqual(typeof hookMod.useAdminContentForm, 'function', 'هوک useAdminContentForm باید صادر شده باشد.');
    },
  },
  {
    id: 'stage41-tab-contracts-and-helpers',
    nameKey: 'tests.stage41.tabContractsAndHelpers.name',
    descriptionKey: 'tests.stage41.tabContractsAndHelpers.desc',
    run: async () => {
      // Tab key counts & exact contracts
      assertEqual(LAYOUT_TAB_KEYS.length, 4, 'صفحه چیدمان باید دقیقاً ۴ تب داشته باشد.');
      assertEqual(PORTALS_TAB_KEYS.length, 3, 'صفحه پورتال‌ها باید دقیقاً ۳ تب داشته باشد.');
      assertEqual(PROFILE_TAB_IDS.length, 7, 'صفحه پروفایل باید دقیقاً ۷ تب داشته باشد.');
      assertEqual(CONTENT_FORM_TAB_KEYS.length, 5, 'فرم محتوا باید دقیقاً ۵ تب داشته باشد.');

      // Profile route -> tab extraction
      assertEqual(extractProfileTabFromRoute('/profile'), 'info', '/profile -> info');
      assertEqual(extractProfileTabFromRoute('/profile?tab=bookmarks'), 'bookmarks', '?tab=bookmarks -> bookmarks');
      assertEqual(extractProfileTabFromRoute('/profile?tab=study'), 'study', '?tab=study -> study');
      assertEqual(extractProfileTabFromRoute('/profile?tab=downloads'), 'downloads', '?tab=downloads -> downloads');
      assertEqual(extractProfileTabFromRoute('/profile?tab=requests'), 'requests', '?tab=requests -> requests');
      assertEqual(extractProfileTabFromRoute('/profile?tab=personalization'), 'personalization', '?tab=personalization -> personalization');
      assertEqual(extractProfileTabFromRoute('/profile?tab=danger'), 'danger', '?tab=danger -> danger');
      assertEqual(extractProfileTabFromRoute('/profile?tab=unknown-tab'), 'info', 'مسیر ناشناخته باید به info برگردد.');

      // Validation field -> ContentForm tab mapping
      assertEqual(mapValidationFieldToTab('title'), 'basic', 'title -> basic');
      assertEqual(mapValidationFieldToTab('thumbnailKey'), 'basic', 'thumbnailKey -> basic');
      assertEqual(mapValidationFieldToTab('files'), 'files', 'files -> files');
      assertEqual(mapValidationFieldToTab('sources'), 'sources', 'sources -> sources');
      assertEqual(mapValidationFieldToTab('topicIds'), 'taxonomy', 'topicIds -> taxonomy');

      // Layout topic tree builder & flattener
      const sampleTopics: Topic[] = [
        { id: 1, name: 'تاریخ', slug: 'history', parentId: null, sortOrder: 2, isActive: true, icon: null },
        { id: 2, name: 'تاریخ معاصر', slug: 'modern-history', parentId: 1, sortOrder: 1, isActive: true, icon: null },
        { id: 3, name: 'علوم', slug: 'science', parentId: null, sortOrder: 1, isActive: true, icon: null },
      ];
      const tree = buildTopicTreeNodes(sampleTopics);
      const flat = flattenTopicTree(tree);
      assertEqual(flat.length, 3, 'همه ۳ موضوع باید در درخت مسطح شوند.');
      assertEqual(flat[0].id, 3, 'موضوع با sortOrder کمتر باید اول باشد.');
      assertEqual(flat[1].id, 1, 'والد تاریخ باید دوم باشد.');
      assertEqual(flat[2].id, 2, 'زیرموضوع تاریخ معاصر باید بلافاصله بعد از والد بیاید.');
      assert(flat[2].label.startsWith('— '), 'زیرموضوع سطح ۱ باید پیشوند تورفتگی درختی داشته باشد.');

      // Portals helpers
      assertEqual(getContentStatusVariant(ContentStatus.Published), 'success', 'Published -> success');
      assertEqual(getContentStatusVariant(ContentStatus.Archived), 'warning', 'Archived -> warning');
      assertEqual(getContentStatusVariant(ContentStatus.Draft), 'neutral', 'Draft -> neutral');
      assertEqual(getFilmKindLabelKey('Documentary'), 'films.kind.Documentary', 'Documentary key');
      assertEqual(getFilmKindLabelKey('Animation'), 'films.kind.Animation', 'Animation key');
    },
  },
];
