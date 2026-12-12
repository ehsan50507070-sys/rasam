import type { IClock } from '../abstractions/IClock';
import type { ILogger } from '../abstractions/ILogger';
import type { IZeroResultRadarRepository } from '../abstractions/searchEnhancementsRepository';
import type { ISearchNormalizer } from '../abstractions/searchNormalizer';
import type { AppUser } from '../domain/auth';
import {
  MAX_ZERO_RESULT_RECORDS,
  ZERO_RESULT_DEDUP_WINDOW_MS,
  ZERO_RESULT_MIN_QUERY_LENGTH,
  type ZeroResultAgeScope,
  type ZeroResultSearchRecord,
} from '../domain/searchEnhancements';
import { normalizeToCanonicalAgeKey, type AgeGroup } from '../domain/taxonomy';
import { UTF8_BOM, escapeCsvCell } from './analyticsCsvService';
import { PermissionPolicyService } from './permissionPolicyService';
import { defaultSearchNormalizer } from './searchNormalizer';
import { neutralizeSpreadsheetFormula } from './survivalExportSerializer';

export const RADAR_ADMIN_ROUTE_PATH = '#/admin/dashboard';

export interface ZeroResultRadarServiceResult<T = void> {
  ok: boolean;
  statusCode: 200 | 400 | 403 | 404;
  data?: T;
  errorCode?: 'NOT_FOUND' | 'FORBIDDEN' | 'ENTITY_NOT_FOUND' | 'VALIDATION_ERROR';
  messageKey?: string;
}

export interface RecordZeroResultInput {
  rawQuery: string;
  ageScope: ZeroResultAgeScope;
  bypassDedupWindow?: boolean;
}

export interface RecordZeroResultOutcome {
  recorded: boolean;
  reason?: 'too_short' | 'deduplicated';
  record?: ZeroResultSearchRecord;
  prunedCount?: number;
}

export interface ZeroResultRadarFilter {
  ageScope?: ZeroResultAgeScope | 'any';
  status?: 'all' | 'unaddressed' | 'addressed';
  search?: string;
}

export interface ZeroResultRadarServiceDependencies {
  repository: IZeroResultRadarRepository;
  policyService: PermissionPolicyService;
  clock: IClock;
  logger: ILogger;
  searchNormalizer?: ISearchNormalizer;
  maxRecords?: number;
  dedupWindowMs?: number;
}

export function buildZeroResultKey(
  normalizedQuery: string,
  ageScope: ZeroResultAgeScope,
): string {
  return `${normalizedQuery}::${ageScope}`;
}

/**
 * Resolves the canonical Zero-Result Radar age scope ('child' | 'teen' | 'youth' | 'all')
 * from the active catalog age checkbox selection.
 */
export function resolveZeroResultAgeScope(params: {
  filterAgeGroupIds: readonly number[];
  allAgeGroups: readonly AgeGroup[];
  ageFilterCleared?: boolean;
  activeAgeGroup?: AgeGroup | null;
}): ZeroResultAgeScope {
  if (params.ageFilterCleared) {
    return 'all';
  }

  if (params.filterAgeGroupIds.length > 0) {
    const byId = new Map<number, AgeGroup>(params.allAgeGroups.map((g) => [g.id, g]));
    const canonicalSet = new Set<'child' | 'teen' | 'youth'>();
    for (const id of params.filterAgeGroupIds) {
      const group = byId.get(id);
      const canonical = normalizeToCanonicalAgeKey(group?.key);
      if (canonical) {
        canonicalSet.add(canonical);
      }
    }
    if (canonicalSet.size === 1) {
      return Array.from(canonicalSet)[0];
    }
    return 'all';
  }

  if (params.activeAgeGroup) {
    return normalizeToCanonicalAgeKey(params.activeAgeGroup.key) ?? 'all';
  }

  return 'all';
}

const AGE_SCOPE_CSV_LABELS: Readonly<Record<ZeroResultAgeScope, string>> = {
  child: 'کودک (۴ تا ۹ سال)',
  teen: 'نوجوان (۱۰ تا ۱۵ سال)',
  youth: 'جوان (۱۶+ سال)',
  all: 'همه رده‌ها / عمومی',
};

/**
 * Exports Zero-Result Search Radar rows to an Excel-safe UTF-8 BOM CSV with formula neutralization.
 */
export function buildZeroResultRadarCsv(
  records: readonly ZeroResultSearchRecord[],
): string {
  const headers = [
    'عبارت جستجو',
    'عبارت نرمال‌شده',
    'رده سنی',
    'تعداد جستجوی بی‌نتیجه',
    'آخرین جستجو (UTC)',
    'وضعیت رسیدگی',
    'تاریخ رسیدگی (UTC)',
  ];

  const safeCell = (val: string | number | null | undefined): string => {
    if (val === null || val === undefined) {
      return '';
    }
    if (typeof val === 'number') {
      return escapeCsvCell(val);
    }
    return escapeCsvCell(neutralizeSpreadsheetFormula(String(val)));
  };

  const lines: string[] = [headers.map((h) => safeCell(h)).join(',')];
  for (const row of records) {
    lines.push(
      [
        safeCell(row.query),
        safeCell(row.normalizedQuery),
        safeCell(AGE_SCOPE_CSV_LABELS[row.ageScope] ?? row.ageScope),
        safeCell(row.count),
        safeCell(row.lastSearchedAt),
        safeCell(row.addressed ? 'تأمین/بررسی شده' : 'نیازمند محتوا'),
        safeCell(row.addressedAt ?? ''),
      ].join(','),
    );
  }

  return `${UTF8_BOM}${lines.join('\r\n')}`;
}

export class ZeroResultRadarService {
  private readonly repository: IZeroResultRadarRepository;
  private readonly policyService: PermissionPolicyService;
  private readonly clock: IClock;
  private readonly logger: ILogger;
  private readonly searchNormalizer: ISearchNormalizer;
  private readonly maxRecords: number;
  private readonly dedupWindowMs: number;
  private readonly recentSessionRecords = new Map<string, number>();

  constructor(deps: ZeroResultRadarServiceDependencies) {
    this.repository = deps.repository;
    this.policyService = deps.policyService;
    this.clock = deps.clock;
    this.logger = deps.logger;
    this.searchNormalizer = deps.searchNormalizer ?? defaultSearchNormalizer;
    this.maxRecords =
      typeof deps.maxRecords === 'number' && deps.maxRecords >= 1
        ? Math.floor(deps.maxRecords)
        : MAX_ZERO_RESULT_RECORDS;
    this.dedupWindowMs =
      typeof deps.dedupWindowMs === 'number' && deps.dedupWindowMs >= 0
        ? deps.dedupWindowMs
        : ZERO_RESULT_DEDUP_WINDOW_MS;
  }

  private async authorizeDashboard<T>(
    actor: AppUser | null,
  ): Promise<ZeroResultRadarServiceResult<T> | null> {
    const auth = await this.policyService.authorizePermission(
      actor,
      'dashboard.view',
      RADAR_ADMIN_ROUTE_PATH,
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

  public clearSessionDedupCache(): void {
    this.recentSessionRecords.clear();
  }

  public async recordZeroResultSearchAsync(
    input: RecordZeroResultInput,
  ): Promise<RecordZeroResultOutcome> {
    const trimmedRaw = String(input.rawQuery ?? '').trim().replace(/\s+/g, ' ').slice(0, 120);
    const normalizedQuery = this.searchNormalizer.normalize(trimmedRaw);

    if (normalizedQuery.length < ZERO_RESULT_MIN_QUERY_LENGTH) {
      return { recorded: false, reason: 'too_short' };
    }

    const key = buildZeroResultKey(normalizedQuery, input.ageScope);
    const nowMs = this.clock.now().getTime();

    if (!input.bypassDedupWindow && this.dedupWindowMs > 0) {
      const lastSeenMs = this.recentSessionRecords.get(key);
      if (lastSeenMs !== undefined && nowMs - lastSeenMs < this.dedupWindowMs) {
        return { recorded: false, reason: 'deduplicated' };
      }
    }

    const nowIso = this.clock.nowUtcIso();
    const existing = await this.repository.getZeroResultRecordByKeyAsync(key);

    const nextRecord: ZeroResultSearchRecord = existing
      ? {
          ...existing,
          query: trimmedRaw,
          count: existing.count + 1,
          lastSearchedAt: nowIso,
        }
      : {
          key,
          query: trimmedRaw,
          normalizedQuery,
          ageScope: input.ageScope,
          count: 1,
          lastSearchedAt: nowIso,
          addressed: false,
          addressedAt: null,
        };

    await this.repository.upsertZeroResultRecordAsync(nextRecord);
    this.recentSessionRecords.set(key, nowMs);

    // Enforce strict maxRecords cap (500) to prevent IndexedDB bloat
    const prunedCount = await this.enforceRecordCapAsync(key);

    return {
      recorded: true,
      record: nextRecord,
      prunedCount,
    };
  }

  private async enforceRecordCapAsync(protectedKey: string): Promise<number> {
    const all = await this.repository.getAllZeroResultRecordsAsync();
    if (all.length <= this.maxRecords) {
      return 0;
    }

    const overflowCount = all.length - this.maxRecords;
    const prunable = all
      .filter((row) => row.key !== protectedKey)
      .sort((a, b) => {
        // Prune addressed records first, then lowest count, then oldest lastSearchedAt
        const addrA = a.addressed ? 0 : 1;
        const addrB = b.addressed ? 0 : 1;
        if (addrA !== addrB) {
          return addrA - addrB;
        }
        if (a.count !== b.count) {
          return a.count - b.count;
        }
        return a.lastSearchedAt.localeCompare(b.lastSearchedAt);
      });

    const toDelete = prunable.slice(0, overflowCount);
    for (const row of toDelete) {
      await this.repository.deleteZeroResultRecordByKeyAsync(row.key);
    }
    return toDelete.length;
  }

  public async listRadarRecordsAsync(
    actor: AppUser | null,
    filter?: ZeroResultRadarFilter,
  ): Promise<ZeroResultRadarServiceResult<ZeroResultSearchRecord[]>> {
    const denied = await this.authorizeDashboard<ZeroResultSearchRecord[]>(actor);
    if (denied) return denied;

    const all = await this.repository.getAllZeroResultRecordsAsync();
    const ageFilter = filter?.ageScope && filter.ageScope !== 'any' ? filter.ageScope : null;
    const statusFilter = filter?.status ?? 'all';
    const normSearch = filter?.search
      ? this.searchNormalizer.normalize(filter.search)
      : '';

    const filtered = all.filter((row) => {
      if (ageFilter && row.ageScope !== ageFilter) {
        return false;
      }
      if (statusFilter === 'unaddressed' && row.addressed) {
        return false;
      }
      if (statusFilter === 'addressed' && !row.addressed) {
        return false;
      }
      if (normSearch && !row.normalizedQuery.includes(normSearch)) {
        return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (b.count !== a.count) {
        return b.count - a.count;
      }
      return b.lastSearchedAt.localeCompare(a.lastSearchedAt);
    });

    return {
      ok: true,
      statusCode: 200,
      data: filtered,
    };
  }

  public async setAddressedAsync(
    actor: AppUser | null,
    key: string,
    addressed: boolean,
  ): Promise<ZeroResultRadarServiceResult<ZeroResultSearchRecord>> {
    const denied = await this.authorizeDashboard<ZeroResultSearchRecord>(actor);
    if (denied || !actor) return denied!;

    const existing = await this.repository.getZeroResultRecordByKeyAsync(key);
    if (!existing) {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'ENTITY_NOT_FOUND',
        messageKey: 'admin.radar.error.notFound',
      };
    }

    const updated: ZeroResultSearchRecord = {
      ...existing,
      addressed: Boolean(addressed),
      addressedAt: addressed ? this.clock.nowUtcIso() : null,
    };
    await this.repository.upsertZeroResultRecordAsync(updated);

    this.logger.info('ZERO_RESULT_RADAR_UPDATED', {
      actorId: actor.id,
      key: updated.key,
      addressed: updated.addressed,
    });

    return {
      ok: true,
      statusCode: 200,
      data: updated,
    };
  }

  public async clearRadarAsync(
    actor: AppUser | null,
    scope: 'all' | 'addressed' = 'all',
  ): Promise<ZeroResultRadarServiceResult<{ removedCount: number }>> {
    const denied = await this.authorizeDashboard<{ removedCount: number }>(actor);
    if (denied || !actor) return denied!;

    const all = await this.repository.getAllZeroResultRecordsAsync();
    let removedCount = 0;

    if (scope === 'all') {
      removedCount = all.length;
      await this.repository.clearZeroResultRecordsAsync();
      this.recentSessionRecords.clear();
    } else {
      const addressedRows = all.filter((row) => row.addressed);
      removedCount = addressedRows.length;
      for (const row of addressedRows) {
        await this.repository.deleteZeroResultRecordByKeyAsync(row.key);
        this.recentSessionRecords.delete(row.key);
      }
    }

    this.logger.info('ZERO_RESULT_RADAR_CLEARED', {
      actorId: actor.id,
      scope,
      removedCount,
    });

    return {
      ok: true,
      statusCode: 200,
      data: { removedCount },
    };
  }
}
