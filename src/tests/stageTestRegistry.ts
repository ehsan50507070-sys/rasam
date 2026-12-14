import { loadLocaleNamespaceAsync } from '../web/resources/i18n';
import type { UnitTestCase } from './testRunner';

export interface StageTestLoaderEntry {
  readonly stage: number;
  readonly labelKey?: string;
  readonly load: () => Promise<readonly UnitTestCase[]>;
}

export const STAGE_TEST_LOADERS: readonly StageTestLoaderEntry[] = [
  { stage: 1, load: () => import('./stage1.tests').then((m) => m.stage1Tests) },
  { stage: 2, load: () => import('./stage2.tests').then((m) => m.stage2Tests) },
  { stage: 3, load: () => import('./stage3.tests').then((m) => m.stage3Tests) },
  { stage: 4, load: () => import('./stage4.tests').then((m) => m.stage4Tests) },
  { stage: 5, load: () => import('./stage5.tests').then((m) => m.stage5Tests) },
  { stage: 6, load: () => import('./stage6.tests').then((m) => m.stage6Tests) },
  { stage: 7, load: () => import('./stage7.tests').then((m) => m.stage7Tests) },
  { stage: 8, load: () => import('./stage8.tests').then((m) => m.stage8Tests) },
  { stage: 9, load: () => import('./stage9.tests').then((m) => m.stage9Tests) },
  { stage: 10, load: () => import('./stage10.tests').then((m) => m.stage10Tests) },
  { stage: 11, load: () => import('./stage11.tests').then((m) => m.stage11Tests) },
  { stage: 12, load: () => import('./stage12.tests').then((m) => m.stage12Tests) },
  { stage: 13, load: () => import('./stage13.tests').then((m) => m.stage13Tests) },
  { stage: 14, load: () => import('./stage14.tests').then((m) => m.stage14Tests) },
  { stage: 15, load: () => import('./stage15.tests').then((m) => m.stage15Tests) },
  { stage: 16, load: () => import('./stage16.tests').then((m) => m.stage16Tests) },
  { stage: 17, load: () => import('./stage17.tests').then((m) => m.stage17Tests) },
  { stage: 18, load: () => import('./stage18.tests').then((m) => m.stage18Tests) },
  { stage: 19, load: () => import('./stage19.tests').then((m) => m.stage19Tests) },
  { stage: 20, load: () => import('./stage20.tests').then((m) => m.stage20Tests) },
  { stage: 21, load: () => import('./stage21.tests').then((m) => m.stage21Tests) },
  { stage: 22, load: () => import('./stage22.tests').then((m) => m.stage22Tests) },
  { stage: 23, load: () => import('./stage23.tests').then((m) => m.stage23Tests) },
  { stage: 24, load: () => import('./stage24.tests').then((m) => m.stage24Tests) },
  { stage: 25, load: () => import('./stage25.tests').then((m) => m.stage25Tests) },
  { stage: 26, load: () => import('./stage26.tests').then((m) => m.stage26Tests) },
  { stage: 27, load: () => import('./stage27.tests').then((m) => m.stage27Tests) },
  { stage: 28, load: () => import('./stage28.tests').then((m) => m.stage28Tests) },
  { stage: 29, load: () => import('./stage29.tests').then((m) => m.stage29Tests) },
  { stage: 30, load: () => import('./stage30.tests').then((m) => m.stage30Tests) },
  { stage: 31, load: () => import('./stage31.tests').then((m) => m.stage31Tests) },
  { stage: 32, load: () => import('./stage32.tests').then((m) => m.stage32Tests) },
  { stage: 33, load: () => import('./stage33.tests').then((m) => m.stage33Tests) },
  { stage: 34, load: () => import('./stage34.tests').then((m) => m.stage34Tests) },
  { stage: 35, load: () => import('./stage35.tests').then((m) => m.stage35Tests) },
  { stage: 36, load: () => import('./stage36.tests').then((m) => m.stage36Tests) },
  { stage: 37, load: () => import('./stage37.tests').then((m) => m.stage37Tests) },
  { stage: 38, load: () => import('./stage38.tests').then((m) => m.stage38Tests) },
  { stage: 39, load: () => import('./stage39.tests').then((m) => m.stage39Tests) },
  { stage: 40, load: () => import('./stage40.tests').then((m) => m.stage40Tests) },
  { stage: 41, load: () => import('./stage41.tests').then((m) => m.stage41Tests) },
  { stage: 42, load: () => import('./stage42.tests').then((m) => m.stage42Tests) },
  { stage: 43, load: () => import('./stage43.tests').then((m) => m.stage43Tests) },
  {
    stage: 44,
    labelKey: 'health.card.tests.stage43bOption',
    load: () => import('./stage43b.tests').then((m) => m.stage43bTests),
  },
  {
    stage: 45,
    labelKey: 'health.card.tests.stage44Option',
    load: () => import('./stage44.tests').then((m) => m.stage44Tests),
  },
  {
    stage: 46,
    labelKey: 'health.card.tests.stage45Option',
    load: () => import('./stage45.tests').then((m) => m.stage45Tests),
  },
  {
    stage: 47,
    labelKey: 'health.card.tests.stage46Option',
    load: () => import('./stages/stage46.test').then((m) => m.stage46Tests),
  },
  {
    stage: 48,
    labelKey: 'health.card.tests.stage47Option',
    load: () => import('./stages/stage47.test').then((m) => m.stage47Tests),
  },
  {
    stage: 49,
    labelKey: 'health.card.tests.stage48Option',
    load: () => import('./stages/stage48.test').then((m) => m.stage48Tests),
  },
];

async function ensureAllTestI18nNamespacesAsync(): Promise<void> {
  await Promise.all([
    loadLocaleNamespaceAsync('admin'),
    loadLocaleNamespaceAsync('health'),
  ]);
}

export async function loadStageTestsAsync(stageNumber: number): Promise<UnitTestCase[]> {
  const entry = STAGE_TEST_LOADERS.find((item) => item.stage === stageNumber);
  if (!entry) {
    return [];
  }
  await ensureAllTestI18nNamespacesAsync();
  return [...(await entry.load())];
}

export async function loadAllStageTestsAsync(): Promise<UnitTestCase[]> {
  await ensureAllTestI18nNamespacesAsync();
  const batches = await Promise.all(STAGE_TEST_LOADERS.map((entry) => entry.load()));
  return batches.flat();
}
