import {
  DEFAULT_LANGUAGE,
  type SupportedLanguage,
  type TranslationCoverageReport,
} from '../../core/domain/i18n';
import {
  getTranslationCoverageReport,
  normalizeSupportedLanguage,
  resolveTranslation,
} from '../../core/services/localizationService';
import { BrowserCultureCookieStorage } from '../../infrastructure/storage/BrowserCultureCookieStorage';
import { enResources } from './en';
import type { ResourceKey } from './fa';
import { faPublicResources } from './fa/public';

export type TranslationParams = Record<string, string | number>;
export type LocaleNamespace = 'public' | 'admin' | 'health';

interface I18nRuntimeState {
  activeLanguage: SupportedLanguage;
  runtimeFaDictionary: Record<string, string>;
  loadedNamespaces: Set<LocaleNamespace>;
  inFlightNamespaceLoads: Map<LocaleNamespace, Promise<void>>;
  languageListeners: Set<() => void>;
}

const I18N_RUNTIME_SYMBOL = Symbol.for('meraj.andisheh.i18n.runtime.v1');

function getRuntimeState(): I18nRuntimeState {
  const g = globalThis as Record<symbol, I18nRuntimeState | undefined>;
  let state = g[I18N_RUNTIME_SYMBOL];
  if (!state) {
    const initialCookieStorage = new BrowserCultureCookieStorage();
    state = {
      activeLanguage: initialCookieStorage.getLanguage() ?? DEFAULT_LANGUAGE,
      runtimeFaDictionary: { ...faPublicResources },
      loadedNamespaces: new Set<LocaleNamespace>(['public']),
      inFlightNamespaceLoads: new Map<LocaleNamespace, Promise<void>>(),
      languageListeners: new Set<() => void>(),
    };
    g[I18N_RUNTIME_SYMBOL] = state;
  }
  return state;
}

function notifyLanguageListeners(): void {
  const { languageListeners } = getRuntimeState();
  for (const listener of languageListeners) {
    try {
      listener();
    } catch {
      // Ignore listener errors
    }
  }
}

export function getActiveLanguage(): SupportedLanguage {
  return getRuntimeState().activeLanguage;
}

export function setActiveLanguage(lang: SupportedLanguage): void {
  const state = getRuntimeState();
  const normalized = normalizeSupportedLanguage(lang);
  if (state.activeLanguage === normalized) {
    return;
  }
  state.activeLanguage = normalized;
  notifyLanguageListeners();
}

export function subscribeActiveLanguage(listener: () => void): () => void {
  const { languageListeners } = getRuntimeState();
  languageListeners.add(listener);
  return () => {
    languageListeners.delete(listener);
  };
}

export function isLocaleNamespaceLoaded(ns: LocaleNamespace): boolean {
  return getRuntimeState().loadedNamespaces.has(ns);
}

export async function loadLocaleNamespaceAsync(ns: LocaleNamespace): Promise<void> {
  const state = getRuntimeState();
  if (state.loadedNamespaces.has(ns)) {
    return;
  }
  const existingPromise = state.inFlightNamespaceLoads.get(ns);
  if (existingPromise) {
    return existingPromise;
  }

  const loadPromise = (async () => {
    if (ns === 'admin') {
      const mod = await import('./fa/admin');
      Object.assign(state.runtimeFaDictionary, mod.faAdminResources);
    } else if (ns === 'health') {
      const mod = await import('./fa/healthTests');
      Object.assign(state.runtimeFaDictionary, mod.faHealthTestsResources);
    }
    state.loadedNamespaces.add(ns);
    notifyLanguageListeners();
  })();

  state.inFlightNamespaceLoads.set(ns, loadPromise);
  try {
    await loadPromise;
  } finally {
    state.inFlightNamespaceLoads.delete(ns);
  }
}

export function getTranslationCoverage(): TranslationCoverageReport {
  return getTranslationCoverageReport({
    fa: getRuntimeState().runtimeFaDictionary,
    en: enResources,
  });
}

export async function getFullTranslationCoverageAsync(): Promise<TranslationCoverageReport> {
  await Promise.all([
    loadLocaleNamespaceAsync('admin'),
    loadLocaleNamespaceAsync('health'),
  ]);
  return getTranslationCoverage();
}

/**
 * Translates a resource key using the active language dictionary (`fa` or `en`).
 * Untranslated English keys safely fall back to loaded Persian namespaces, and unknown keys fall back to the key itself.
 */
export function t(
  key: ResourceKey | (string & {}),
  params?: TranslationParams,
  explicitLanguage?: SupportedLanguage,
): string {
  const state = getRuntimeState();
  const lang = explicitLanguage ?? state.activeLanguage;
  return resolveTranslation(
    key,
    lang,
    {
      fa: state.runtimeFaDictionary,
      en: enResources,
    },
    params,
  );
}
