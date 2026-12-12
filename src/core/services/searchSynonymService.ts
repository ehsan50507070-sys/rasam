import type { IClock } from '../abstractions/IClock';
import type { IDataStore } from '../abstractions/IDataStore';
import type { ILogger } from '../abstractions/ILogger';
import type { ISearchSynonymRepository } from '../abstractions/searchEnhancementsRepository';
import type { ISearchNormalizer } from '../abstractions/searchNormalizer';
import type { AppUser } from '../domain/auth';
import {
  DEFAULT_SEARCH_SYNONYM_GROUPS,
  type SearchSynonymGroup,
} from '../domain/searchEnhancements';
import { notifyCatalogDataMutated } from './catalogCacheInvalidation';
import { PermissionPolicyService } from './permissionPolicyService';
import { defaultSearchNormalizer } from './searchNormalizer';

export const SYNONYMS_ADMIN_ROUTE_PATH = '#/admin/taxonomy';
export const SYNONYMS_SEED_META_KEY = 'stage43b_default_synonyms_seeded_v1';
const MAX_SYNONYM_PHRASE_WORDS = 4;

export interface SearchSynonymServiceResult<T = void> {
  ok: boolean;
  statusCode: 200 | 400 | 403 | 404;
  data?: T;
  errorCode?: 'NOT_FOUND' | 'FORBIDDEN' | 'VALIDATION_ERROR' | 'ENTITY_NOT_FOUND';
  messageKey?: string;
}

export interface UpsertSynonymGroupInput {
  terms: readonly string[];
  enabled?: boolean;
}

/**
 * Splits a raw comma/slash/newline-delimited synonym string into clean, deduplicated terms.
 */
export function parseSynonymTermsInput(
  raw: string,
  normalizer: ISearchNormalizer = defaultSearchNormalizer,
): string[] {
  const parts = String(raw ?? '')
    .split(/[,،;؛/\n\r]+/)
    .map((item) => item.trim().replace(/\s+/g, ' '))
    .filter((item) => item.length > 0);

  return sanitizeSynonymTerms(parts, normalizer);
}

export function sanitizeSynonymTerms(
  rawTerms: readonly string[],
  normalizer: ISearchNormalizer = defaultSearchNormalizer,
): string[] {
  const seenNormalized = new Set<string>();
  const clean: string[] = [];

  for (const raw of rawTerms) {
    const trimmed = String(raw ?? '').trim().replace(/\s+/g, ' ');
    if (!trimmed) {
      continue;
    }
    const norm = normalizer.normalize(trimmed);
    if (!norm || norm.length < 2 || seenNormalized.has(norm)) {
      continue;
    }
    seenNormalized.add(norm);
    clean.push(trimmed);
  }

  return clean;
}

/**
 * Builds a normalized lookup map from each enabled synonym term to the full set of
 * normalized equivalent terms across all active groups containing it.
 */
export function buildSynonymLookupMap(
  groups: readonly SearchSynonymGroup[],
  normalizer: ISearchNormalizer = defaultSearchNormalizer,
): Map<string, string[]> {
  const map = new Map<string, Set<string>>();

  for (const group of groups) {
    if (!group.enabled || !Array.isArray(group.terms) || group.terms.length < 2) {
      continue;
    }
    const normalizedTerms: string[] = [];
    const seen = new Set<string>();
    for (const rawTerm of group.terms) {
      const norm = normalizer.normalize(rawTerm);
      if (norm && norm.length >= 2 && !seen.has(norm)) {
        seen.add(norm);
        normalizedTerms.push(norm);
      }
    }
    if (normalizedTerms.length < 2) {
      continue;
    }
    for (const term of normalizedTerms) {
      let bucket = map.get(term);
      if (!bucket) {
        bucket = new Set<string>();
        map.set(term, bucket);
      }
      for (const peer of normalizedTerms) {
        bucket.add(peer);
      }
    }
  }

  const out = new Map<string, string[]>();
  for (const [key, set] of map.entries()) {
    out.set(key, Array.from(set));
  }
  return out;
}

/**
 * Query-time synonym expansion (Stage 43b):
 * Normalizes the query and expands single words or multi-word phrases (up to 4 words)
 * into OR-alternative groups, keeping AND semantics across distinct groups.
 * Example: "کارتون علمی" -> [["کارتون", "انیمیشن", "پویانمایی"], ["علمی"]].
 * Example: "هوش مصنوعی" -> [["هوش مصنوعی", "ai", "ای ای"]].
 */
export function expandQueryWithSynonyms(
  rawQuery: string | undefined,
  groups: readonly SearchSynonymGroup[],
  normalizer: ISearchNormalizer = defaultSearchNormalizer,
): string[][] {
  const normalized = normalizer.normalize(rawQuery ?? '');
  if (!normalized) {
    return [];
  }

  const words = normalized.split(' ').filter((w) => w.length > 0);
  if (words.length === 0) {
    return [];
  }

  const lookup = buildSynonymLookupMap(groups, normalizer);
  if (lookup.size === 0) {
    return words.map((word) => [word]);
  }

  // Whole-query exact synonym match (e.g. "هوش مصنوعی" or "فیلم کوتاه")
  const wholeMatch = lookup.get(normalized);
  if (wholeMatch && wholeMatch.length > 0) {
    const ordered = [normalized, ...wholeMatch.filter((t) => t !== normalized)];
    return [ordered];
  }

  const expandedGroups: string[][] = [];
  let cursor = 0;

  while (cursor < words.length) {
    let matchedLen = 0;
    let matchedAlternatives: string[] | null = null;
    let matchedPhrase = '';

    const maxLen = Math.min(MAX_SYNONYM_PHRASE_WORDS, words.length - cursor);
    for (let len = maxLen; len >= 1; len -= 1) {
      const candidate = words.slice(cursor, cursor + len).join(' ');
      const alternatives = lookup.get(candidate);
      if (alternatives && alternatives.length > 0) {
        matchedLen = len;
        matchedPhrase = candidate;
        matchedAlternatives = alternatives;
        break;
      }
    }

    if (matchedAlternatives && matchedLen > 0) {
      expandedGroups.push([
        matchedPhrase,
        ...matchedAlternatives.filter((alt) => alt !== matchedPhrase),
      ]);
      cursor += matchedLen;
    } else {
      expandedGroups.push([words[cursor]]);
      cursor += 1;
    }
  }

  return expandedGroups;
}

export interface SearchSynonymServiceDependencies {
  repository: ISearchSynonymRepository;
  policyService: PermissionPolicyService;
  clock: IClock;
  logger: ILogger;
  dataStore?: IDataStore;
  searchNormalizer?: ISearchNormalizer;
}

export class SearchSynonymService {
  private readonly repository: ISearchSynonymRepository;
  private readonly policyService: PermissionPolicyService;
  private readonly clock: IClock;
  private readonly logger: ILogger;
  private readonly dataStore?: IDataStore;
  private readonly searchNormalizer: ISearchNormalizer;

  constructor(deps: SearchSynonymServiceDependencies) {
    this.repository = deps.repository;
    this.policyService = deps.policyService;
    this.clock = deps.clock;
    this.logger = deps.logger;
    this.dataStore = deps.dataStore;
    this.searchNormalizer = deps.searchNormalizer ?? defaultSearchNormalizer;
  }

  private async authorizeManage<T>(
    actor: AppUser | null,
  ): Promise<SearchSynonymServiceResult<T> | null> {
    const auth = await this.policyService.authorizePermission(
      actor,
      'taxonomy.manage',
      SYNONYMS_ADMIN_ROUTE_PATH,
    );
    if (auth.allowed) {
      return null;
    }
    return {
      ok: false,
      statusCode: auth.statusCode,
      errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
      messageKey: auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
    };
  }

  public async ensureDefaultSynonymsSeededAsync(): Promise<number> {
    const existing = await this.repository.getAllSynonymGroupsAsync();
    if (existing.length > 0) {
      return 0;
    }

    if (this.dataStore) {
      const marker = await this.dataStore.getMeta(SYNONYMS_SEED_META_KEY);
      if (marker?.value === '1') {
        return 0;
      }
    }

    const nowIso = this.clock.nowUtcIso();
    let inserted = 0;
    for (const terms of DEFAULT_SEARCH_SYNONYM_GROUPS) {
      const cleanTerms = sanitizeSynonymTerms(terms, this.searchNormalizer);
      if (cleanTerms.length < 2) {
        continue;
      }
      await this.repository.createSynonymGroupAsync({
        terms: cleanTerms,
        enabled: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      inserted += 1;
    }

    if (this.dataStore) {
      await this.dataStore.setMeta({
        key: SYNONYMS_SEED_META_KEY,
        value: '1',
        updatedAtUtc: nowIso,
      });
    }

    if (inserted > 0) {
      notifyCatalogDataMutated(this.repository);
    }
    return inserted;
  }

  public async getActiveSynonymGroupsAsync(): Promise<SearchSynonymGroup[]> {
    const all = await this.repository.getAllSynonymGroupsAsync();
    return all.filter((g) => g.enabled && g.terms.length >= 2);
  }

  public async listAdminSynonymGroupsAsync(
    actor: AppUser | null,
  ): Promise<SearchSynonymServiceResult<SearchSynonymGroup[]>> {
    const denied = await this.authorizeManage<SearchSynonymGroup[]>(actor);
    if (denied) return denied;

    const rows = await this.repository.getAllSynonymGroupsAsync();
    rows.sort((a, b) => a.id - b.id);
    return {
      ok: true,
      statusCode: 200,
      data: rows,
    };
  }

  public async createSynonymGroupAsync(
    actor: AppUser | null,
    input: UpsertSynonymGroupInput,
  ): Promise<SearchSynonymServiceResult<SearchSynonymGroup>> {
    const denied = await this.authorizeManage<SearchSynonymGroup>(actor);
    if (denied || !actor) return denied!;

    const cleanTerms = sanitizeSynonymTerms(input.terms, this.searchNormalizer);
    if (cleanTerms.length < 2) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'VALIDATION_ERROR',
        messageKey: 'admin.taxonomy.synonyms.error.minTwoTerms',
      };
    }

    const nowIso = this.clock.nowUtcIso();
    const created = await this.repository.createSynonymGroupAsync({
      terms: cleanTerms,
      enabled: input.enabled ?? true,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    notifyCatalogDataMutated(this.repository);
    this.logger.info('SEARCH_SYNONYM_GROUP_CREATED', {
      actorId: actor.id,
      groupId: created.id,
      termsCount: created.terms.length,
    });

    return {
      ok: true,
      statusCode: 200,
      data: created,
    };
  }

  public async updateSynonymGroupAsync(
    actor: AppUser | null,
    id: number,
    input: UpsertSynonymGroupInput,
  ): Promise<SearchSynonymServiceResult<SearchSynonymGroup>> {
    const denied = await this.authorizeManage<SearchSynonymGroup>(actor);
    if (denied || !actor) return denied!;

    const existing = await this.repository.getSynonymGroupByIdAsync(id);
    if (!existing) {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'ENTITY_NOT_FOUND',
        messageKey: 'admin.taxonomy.synonyms.error.notFound',
      };
    }

    const cleanTerms = sanitizeSynonymTerms(input.terms, this.searchNormalizer);
    if (cleanTerms.length < 2) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'VALIDATION_ERROR',
        messageKey: 'admin.taxonomy.synonyms.error.minTwoTerms',
      };
    }

    const updated = await this.repository.updateSynonymGroupAsync({
      ...existing,
      terms: cleanTerms,
      enabled: input.enabled !== undefined ? Boolean(input.enabled) : existing.enabled,
      updatedAt: this.clock.nowUtcIso(),
    });

    notifyCatalogDataMutated(this.repository);
    this.logger.info('SEARCH_SYNONYM_GROUP_UPDATED', {
      actorId: actor.id,
      groupId: updated.id,
      enabled: updated.enabled,
    });

    return {
      ok: true,
      statusCode: 200,
      data: updated,
    };
  }

  public async toggleSynonymGroupAsync(
    actor: AppUser | null,
    id: number,
    enabled: boolean,
  ): Promise<SearchSynonymServiceResult<SearchSynonymGroup>> {
    const denied = await this.authorizeManage<SearchSynonymGroup>(actor);
    if (denied || !actor) return denied!;

    const existing = await this.repository.getSynonymGroupByIdAsync(id);
    if (!existing) {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'ENTITY_NOT_FOUND',
        messageKey: 'admin.taxonomy.synonyms.error.notFound',
      };
    }

    const updated = await this.repository.updateSynonymGroupAsync({
      ...existing,
      enabled: Boolean(enabled),
      updatedAt: this.clock.nowUtcIso(),
    });

    notifyCatalogDataMutated(this.repository);
    this.logger.info('SEARCH_SYNONYM_GROUP_TOGGLED', {
      actorId: actor.id,
      groupId: updated.id,
      enabled: updated.enabled,
    });

    return {
      ok: true,
      statusCode: 200,
      data: updated,
    };
  }

  public async deleteSynonymGroupAsync(
    actor: AppUser | null,
    id: number,
  ): Promise<SearchSynonymServiceResult<void>> {
    const denied = await this.authorizeManage<void>(actor);
    if (denied || !actor) return denied!;

    const existing = await this.repository.getSynonymGroupByIdAsync(id);
    if (!existing) {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'ENTITY_NOT_FOUND',
        messageKey: 'admin.taxonomy.synonyms.error.notFound',
      };
    }

    await this.repository.deleteSynonymGroupAsync(id);
    notifyCatalogDataMutated(this.repository);
    this.logger.info('SEARCH_SYNONYM_GROUP_DELETED', {
      actorId: actor.id,
      groupId: id,
    });

    return {
      ok: true,
      statusCode: 200,
    };
  }
}
