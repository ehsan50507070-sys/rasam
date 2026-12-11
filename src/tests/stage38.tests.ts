import { FEATURE_FLAG_KEYS } from '../core/domain/settings';
import { envConfig } from '../infrastructure/config/envConfig';
import { faResources } from '../web/resources/fa';
import { faAdminResources } from '../web/resources/fa/admin';
import { faHealthTestsResources } from '../web/resources/fa/healthTests';
import { faPublicResources } from '../web/resources/fa/public';
import {
  getFullTranslationCoverageAsync,
  isLocaleNamespaceLoaded,
  loadLocaleNamespaceAsync,
  t,
} from '../web/resources/i18n';
import {
  STAGE_TEST_LOADERS,
  loadStageTestsAsync,
} from './stageTestRegistry';
import { assert, assertEqual, type UnitTestCase } from './testRunner';

export const stage38Tests: UnitTestCase[] = [
  {
    id: 'stage38-config-and-test-registry',
    nameKey: 'tests.stage38.configAndTestRegistry.name',
    descriptionKey: 'tests.stage38.configAndTestRegistry.desc',
    run: async () => {
      assert(
        envConfig.stageNumber >= 38,
        `envConfig.stageNumber باید >= 38 باشد (مقدار فعلی: ${envConfig.stageNumber}).`,
      );
      assert(
        envConfig.totalStages >= 38,
        `envConfig.totalStages باید >= 38 باشد (مقدار فعلی: ${envConfig.totalStages}).`,
      );
      assert(
        envConfig.databaseVersion >= 26,
        `databaseVersion باید >= 26 باشد (مقدار فعلی: ${envConfig.databaseVersion}).`,
      );
      assertEqual(
        FEATURE_FLAG_KEYS.length,
        7,
        'FEATURE_FLAG_KEYS باید دقیقاً ۷ کلید بدون تغییر باقی بماند.',
      );

      assert(
        STAGE_TEST_LOADERS.length >= 38,
        `STAGE_TEST_LOADERS باید حداقل ۳۸ مرحله (۱ تا ۳۸) را ثبت کرده باشد (مقدار فعلی: ${STAGE_TEST_LOADERS.length}).`,
      );

      for (let stage = 1; stage <= 38; stage += 1) {
        const entry = STAGE_TEST_LOADERS.find((item) => item.stage === stage);
        assert(
          Boolean(entry && typeof entry.load === 'function'),
          `لودر پویای مرحله ${stage} در STAGE_TEST_LOADERS یافت نشد.`,
        );
      }

      const loadedStage38 = await loadStageTestsAsync(38);
      assert(
        loadedStage38.length >= 2 &&
          loadedStage38.some((tc) => tc.id === 'stage38-modular-i18n-splitting'),
        'loadStageTestsAsync(38) باید تست‌های مرحله ۳۸ را به‌صورت پویا بارگذاری کند.',
      );
    },
  },
  {
    id: 'stage38-modular-i18n-splitting',
    nameKey: 'tests.stage38.modularI18nSplitting.name',
    descriptionKey: 'tests.stage38.modularI18nSplitting.desc',
    run: async () => {
      const publicKeys = Object.keys(faPublicResources);
      const adminKeys = Object.keys(faAdminResources);
      const healthKeys = Object.keys(faHealthTestsResources);
      const mergedKeys = Object.keys(faResources);

      assert(publicKeys.length > 0, 'faPublicResources نباید خالی باشد.');
      assert(adminKeys.length > 0, 'faAdminResources نباید خالی باشد.');
      assert(healthKeys.length > 0, 'faHealthTestsResources نباید خالی باشد.');

      // 1. Zero overlapping / duplicate keys across the 3 namespaces
      const publicSet = new Set(publicKeys);
      const adminSet = new Set(adminKeys);
      const healthSet = new Set(healthKeys);

      const overlapPublicAdmin = adminKeys.filter((k) => publicSet.has(k));
      const overlapPublicHealth = healthKeys.filter((k) => publicSet.has(k));
      const overlapAdminHealth = healthKeys.filter((k) => adminSet.has(k));

      assertEqual(
        overlapPublicAdmin.length,
        0,
        `کلید مشترک بین public و admin یافت شد: ${overlapPublicAdmin.slice(0, 5).join(', ')}`,
      );
      assertEqual(
        overlapPublicHealth.length,
        0,
        `کلید مشترک بین public و healthTests یافت شد: ${overlapPublicHealth.slice(0, 5).join(', ')}`,
      );
      assertEqual(
        overlapAdminHealth.length,
        0,
        `کلید مشترک بین admin و healthTests یافت شد: ${overlapAdminHealth.slice(0, 5).join(', ')}`,
      );

      // 2. Exact sum parity with merged faResources
      assertEqual(
        mergedKeys.length,
        publicKeys.length + adminKeys.length + healthKeys.length,
        'تعداد کلیدهای faResources باید دقیقاً برابر مجموع سه فضای نام باشد.',
      );

      // 3. Confirm separation: faPublicResources must NOT contain tests.stage1.* or admin.nav.*
      assert(
        !publicKeys.some((k) => k.startsWith('tests.stage1.')),
        'faPublicResources نباید شامل کلیدهای tests.stage1.* باشد.',
      );
      assert(
        !publicKeys.some((k) => k.startsWith('admin.nav.')),
        'faPublicResources نباید شامل کلیدهای admin.nav.* باشد.',
      );
      assert(
        adminSet.has('admin.nav.dashboard'),
        'admin.nav.dashboard باید در faAdminResources قرار داشته باشد.',
      );
      assert(
        healthSet.has('health.card.logs.title'),
        'health.card.logs.title باید در faHealthTestsResources قرار داشته باشد.',
      );

      // 4. Dynamic namespace loading merges keys so t(...) resolves to Persian strings
      await Promise.all([
        loadLocaleNamespaceAsync('admin'),
        loadLocaleNamespaceAsync('health'),
      ]);

      assertEqual(
        isLocaleNamespaceLoaded('public'),
        true,
        'فضای نام public باید همیشه بارگذاری‌شده باشد.',
      );
      assertEqual(
        isLocaleNamespaceLoaded('admin'),
        true,
        'فضای نام admin باید پس از loadLocaleNamespaceAsync بارگذاری شده باشد.',
      );
      assertEqual(
        isLocaleNamespaceLoaded('health'),
        true,
        'فضای نام health باید پس از loadLocaleNamespaceAsync بارگذاری شده باشد.',
      );

      const adminLabel = t('admin.nav.dashboard', undefined, 'fa');
      assert(
        adminLabel !== 'admin.nav.dashboard' && adminLabel.trim().length > 0,
        'پس از بارگذاری فضای نام admin، کلید admin.nav.dashboard باید به متن فارسی ترجمه شود.',
      );

      const healthLabel = t('health.card.logs.title', undefined, 'fa');
      assert(
        healthLabel !== 'health.card.logs.title' && healthLabel.trim().length > 0,
        'پس از بارگذاری فضای نام health، کلید health.card.logs.title باید به متن فارسی ترجمه شود.',
      );

      const fullCoverage = await getFullTranslationCoverageAsync();
      assertEqual(
        fullCoverage.totalKeysCount,
        mergedKeys.length,
        'getFullTranslationCoverageAsync باید کلیدهای تمام سه فضای نام را پوشش دهد.',
      );
    },
  },
];
