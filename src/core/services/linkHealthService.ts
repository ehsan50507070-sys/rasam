import type { IClock } from '../abstractions/IClock';
import type { ILogger } from '../abstractions/ILogger';
import type { IContentRepository } from '../abstractions/contentRepository';
import type {
  ILinkHealthRepository,
  ILinkProbe,
  LinkProbeResult,
} from '../abstractions/linkHealthRepository';
import type { AppUser } from '../domain/auth';
import {
  ContentStatus,
  FileStorageType,
  type ContentFile,
  type ContentItem,
  type ContentSource,
} from '../domain/content';
import type {
  ExtractedContentLink,
  LinkCheckEntry,
  LinkHealthStatus,
  LinkOrigin,
  LinkScanSummary,
} from '../domain/linkHealth';
import type { PermissionKey } from '../domain/permissions';
import { UTF8_BOM, escapeCsvCell } from './analyticsCsvService';
import { validateExternalUrl } from './externalLinkService';
import { PermissionPolicyService } from './permissionPolicyService';

export const DEFAULT_MAX_CONCURRENCY = 4;
export const DEFAULT_PROBE_TIMEOUT_MS = 8000;
export const STALE_SCAN_DAYS = 14;

const LINK_HEALTH_ROUTE_PATH = '#/admin/link-health';
const LINK_HEALTH_PERMISSION_KEY: PermissionKey = 'content.manage';
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export type LinkHealthErrorCode =
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'REPORT_NOT_FOUND'
  | 'INVALID_INPUT';

export interface LinkHealthServiceResult<T = void> {
  ok: boolean;
  statusCode: 200 | 400 | 403 | 404;
  data?: T;
  errorCode?: LinkHealthErrorCode;
  messageKey?: string;
}

export interface LinkScanProgress {
  scanned: number;
  total: number;
  brokenCount: number;
  currentUrl: string;
}

export interface RunLinkScanOptions {
  publishedOnly?: boolean;
  maxConcurrency?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
  onProgress?: (progress: LinkScanProgress) => void;
}

export interface RunLinkScanPayload {
  entries: LinkCheckEntry[];
  summary: LinkScanSummary;
  cancelled: boolean;
}

export interface LinkReportFilter {
  status?: 'all' | LinkHealthStatus;
  origin?: 'all' | LinkOrigin;
  search?: string;
}

export interface LatestLinkReportPayload {
  entries: LinkCheckEntry[];
  summary: LinkScanSummary;
}

export interface RecheckSingleLinkPayload {
  entry: LinkCheckEntry;
  summary: LinkScanSummary;
}

export interface LinkHealthCsvLabels {
  colStatus: string;
  colHttpStatus: string;
  colLatencyMs: string;
  colContentTitle: string;
  colOrigin: string;
  colLabel: string;
  colUrl: string;
  colError: string;
  colCheckedAt: string;
  statusLabels: Record<LinkHealthStatus, string>;
  originLabels: Record<LinkOrigin, string>;
}

const STATUS_SEVERITY_ORDER: Readonly<Record<LinkHealthStatus, number>> = {
  broken: 0,
  invalid: 1,
  timeout: 2,
  cors_opaque: 3,
  ok: 4,
};

function isIgnoredBodyHref(href: string): boolean {
  const trimmed = href.trim();
  if (!trimmed) {
    return true;
  }
  if (
    trimmed.startsWith('#') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('./') ||
    trimmed.startsWith('../')
  ) {
    return true;
  }
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('mailto:') || lower.startsWith('tel:')) {
    return true;
  }
  return false;
}

function stripTagsToPlainText(html: string): string {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractBodyAnchors(html: string): Array<{ href: string; text: string }> {
  const trimmed = html.trim();
  if (!trimmed) {
    return [];
  }

  if (typeof DOMParser !== 'undefined') {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(trimmed, 'text/html');
      const anchors = Array.from(doc.querySelectorAll('a[href]'));
      const results: Array<{ href: string; text: string }> = [];
      for (const anchor of anchors) {
        const href = (anchor.getAttribute('href') ?? '').trim();
        if (isIgnoredBodyHref(href)) {
          continue;
        }
        const text = (anchor.textContent ?? '').replace(/\s+/g, ' ').trim();
        results.push({ href, text: text || href });
      }
      return results;
    } catch {
      // Fall back to safe regex parser below
    }
  }

  const results: Array<{ href: string; text: string }> = [];
  const anchorRegex = /<a\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null = anchorRegex.exec(trimmed);
  while (match !== null) {
    const rawHref = (match[1] ?? match[2] ?? match[3] ?? '').trim();
    const innerText = stripTagsToPlainText(match[4] ?? '');
    if (!isIgnoredBodyHref(rawHref)) {
      results.push({ href: rawHref, text: innerText || rawHref });
    }
    match = anchorRegex.exec(trimmed);
  }
  return results;
}

export function extractLinksFromContents(
  items: readonly ContentItem[],
  sources: readonly ContentSource[],
  files: readonly ContentFile[],
  options?: { publishedOnly?: boolean },
): ExtractedContentLink[] {
  const publishedOnly = Boolean(options?.publishedOnly);
  const eligibleItems = publishedOnly
    ? items.filter((item) => item.status === ContentStatus.Published)
    : [...items];

  const itemById = new Map<number, ContentItem>(eligibleItems.map((item) => [item.id, item]));
  const extracted: ExtractedContentLink[] = [];
  const seenKeys = new Set<string>();

  const pushUnique = (link: ExtractedContentLink) => {
    const cleanUrl = link.rawUrl.trim();
    if (!cleanUrl) {
      return;
    }
    const dedupKey = `${link.contentId}|${link.origin}|${cleanUrl}`;
    if (seenKeys.has(dedupKey)) {
      return;
    }
    seenKeys.add(dedupKey);
    extracted.push({
      ...link,
      rawUrl: cleanUrl,
      label: link.label.trim() || cleanUrl,
    });
  };

  // 1. Content Sources
  for (const source of sources) {
    const item = itemById.get(source.contentId);
    if (!item || !source.url || !source.url.trim()) {
      continue;
    }
    pushUnique({
      contentId: item.id,
      contentTitle: item.title,
      contentSlug: item.slug,
      contentStatus: item.status,
      origin: 'source',
      label: source.title || source.url,
      rawUrl: source.url,
    });
  }

  // 2. External Content Files
  for (const file of files) {
    if (file.storageType !== FileStorageType.External) {
      continue;
    }
    const item = itemById.get(file.contentId);
    if (!item || !file.externalUrl || !file.externalUrl.trim()) {
      continue;
    }
    pushUnique({
      contentId: item.id,
      contentTitle: item.title,
      contentSlug: item.slug,
      contentStatus: item.status,
      origin: 'external_file',
      label: file.originalFileName || file.externalUrl,
      rawUrl: file.externalUrl,
    });
  }

  // 3. Body Anchor Links
  for (const item of eligibleItems) {
    if (!item.body || !item.body.trim()) {
      continue;
    }
    const anchors = extractBodyAnchors(item.body);
    for (const anchor of anchors) {
      pushUnique({
        contentId: item.id,
        contentTitle: item.title,
        contentSlug: item.slug,
        contentStatus: item.status,
        origin: 'body_anchor',
        label: anchor.text,
        rawUrl: anchor.href,
      });
    }
  }

  return extracted;
}

export function sortLinkCheckEntriesBySeverity(
  entries: readonly LinkCheckEntry[],
): LinkCheckEntry[] {
  return [...entries].sort((a, b) => {
    const severityDelta = STATUS_SEVERITY_ORDER[a.status] - STATUS_SEVERITY_ORDER[b.status];
    if (severityDelta !== 0) {
      return severityDelta;
    }
    const titleDelta = a.contentTitle.localeCompare(b.contentTitle, 'fa');
    if (titleDelta !== 0) {
      return titleDelta;
    }
    return a.url.localeCompare(b.url);
  });
}

export function computeLinkScanSummary(
  entries: readonly LinkCheckEntry[],
  nowDate: Date,
): LinkScanSummary {
  let okCount = 0;
  let brokenCount = 0;
  let timeoutCount = 0;
  let corsOpaqueCount = 0;
  let invalidCount = 0;
  let latestMs: number | null = null;
  let lastScannedAt: string | null = null;

  for (const entry of entries) {
    switch (entry.status) {
      case 'ok':
        okCount += 1;
        break;
      case 'broken':
        brokenCount += 1;
        break;
      case 'timeout':
        timeoutCount += 1;
        break;
      case 'cors_opaque':
        corsOpaqueCount += 1;
        break;
      case 'invalid':
        invalidCount += 1;
        break;
    }

    const parsedMs = Date.parse(entry.checkedAt);
    if (Number.isFinite(parsedMs) && (latestMs === null || parsedMs > latestMs)) {
      latestMs = parsedMs;
      lastScannedAt = entry.checkedAt;
    }
  }

  const staleThresholdMs = STALE_SCAN_DAYS * MS_PER_DAY;
  const isStale =
    latestMs === null || nowDate.getTime() - latestMs > staleThresholdMs;

  return {
    totalChecked: entries.length,
    okCount,
    brokenCount,
    timeoutCount,
    corsOpaqueCount,
    invalidCount,
    lastScannedAt,
    isStale,
  };
}

function normalizeUrlForScanCache(rawUrl: string): string {
  const validation = validateExternalUrl(rawUrl);
  if (validation.isValid && validation.normalizedUrl) {
    return validation.normalizedUrl;
  }
  return rawUrl.trim();
}

function isAbortLikeError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return false;
  }
  return (err as { name?: unknown }).name === 'AbortError';
}

export class LinkHealthService {
  private readonly contentRepository: IContentRepository;
  private readonly linkHealthRepository: ILinkHealthRepository;
  private readonly linkProbe: ILinkProbe;
  private readonly policyService: PermissionPolicyService;
  private readonly clock: IClock;
  private readonly logger: ILogger;

  constructor(
    contentRepository: IContentRepository,
    linkHealthRepository: ILinkHealthRepository,
    linkProbe: ILinkProbe,
    policyService: PermissionPolicyService,
    clock: IClock,
    logger: ILogger,
  ) {
    this.contentRepository = contentRepository;
    this.linkHealthRepository = linkHealthRepository;
    this.linkProbe = linkProbe;
    this.policyService = policyService;
    this.clock = clock;
    this.logger = logger;
  }

  private async authorize<T>(
    actor: AppUser | null,
  ): Promise<LinkHealthServiceResult<T> | null> {
    const auth = await this.policyService.authorizeAnyPermission(
      actor,
      ['link_health.manage', LINK_HEALTH_PERMISSION_KEY],
      LINK_HEALTH_ROUTE_PATH,
    );
    if (auth.allowed) {
      return null;
    }
    return {
      ok: false,
      statusCode: auth.statusCode,
      errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
      messageKey: auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.body',
    };
  }

  public async runFullLinkScanAsync(
    actor: AppUser | null,
    options?: RunLinkScanOptions,
  ): Promise<LinkHealthServiceResult<RunLinkScanPayload>> {
    const denied = await this.authorize<RunLinkScanPayload>(actor);
    if (denied) {
      return denied;
    }

    const [items, sources, files] = await Promise.all([
      this.contentRepository.getAllContentItems(),
      this.contentRepository.getAllSources(),
      this.contentRepository.getAllFiles(),
    ]);

    const extracted = extractLinksFromContents(items, sources, files, {
      publishedOnly: options?.publishedOnly,
    });

    const total = extracted.length;
    if (total === 0) {
      const savedEmpty = await this.linkHealthRepository.replaceAllReports([]);
      const summary = computeLinkScanSummary(savedEmpty, this.clock.now());
      this.logger.info('LINK_HEALTH_SCAN_COMPLETED', {
        actorId: actor?.id ?? null,
        totalChecked: 0,
        brokenCount: 0,
        publishedOnly: Boolean(options?.publishedOnly),
      });
      return {
        ok: true,
        statusCode: 200,
        data: {
          entries: savedEmpty,
          summary,
          cancelled: false,
        },
      };
    }

    const requestedConcurrency = options?.maxConcurrency ?? DEFAULT_MAX_CONCURRENCY;
    const maxConcurrency = Math.max(
      1,
      Math.min(DEFAULT_MAX_CONCURRENCY, Math.floor(requestedConcurrency) || DEFAULT_MAX_CONCURRENCY),
    );
    const timeoutMs =
      typeof options?.timeoutMs === 'number' && options.timeoutMs > 0
        ? options.timeoutMs
        : DEFAULT_PROBE_TIMEOUT_MS;
    const signal = options?.signal;

    const urlResultCache = new Map<string, Promise<LinkProbeResult>>();
    const pendingEntries: Array<Omit<LinkCheckEntry, 'id'> | null> = new Array(total).fill(null);

    let nextIndex = 0;
    let scannedCount = 0;
    let brokenCount = 0;
    let cancelled = Boolean(signal?.aborted);

    const probeWithCache = (rawUrl: string): Promise<LinkProbeResult> => {
      const cacheKey = normalizeUrlForScanCache(rawUrl);
      const existing = urlResultCache.get(cacheKey);
      if (existing) {
        return existing;
      }

      const promise = (async (): Promise<LinkProbeResult> => {
        const validation = validateExternalUrl(rawUrl);
        if (!validation.isValid || !validation.normalizedUrl) {
          return {
            status: 'invalid',
            httpStatus: null,
            latencyMs: 0,
            errorMessage: 'INVALID_URL',
          };
        }
        return this.linkProbe.probeUrlAsync(validation.normalizedUrl, {
          timeoutMs,
          signal,
        });
      })();

      urlResultCache.set(cacheKey, promise);
      return promise;
    };

    const worker = async () => {
      while (!cancelled) {
        if (signal?.aborted) {
          cancelled = true;
          return;
        }
        const currentIndex = nextIndex;
        if (currentIndex >= total) {
          return;
        }
        nextIndex += 1;

        const target = extracted[currentIndex];
        try {
          const probeRes = await probeWithCache(target.rawUrl);
          if (signal?.aborted) {
            cancelled = true;
            return;
          }

          const checkedAt = this.clock.nowUtcIso();
          const validation = validateExternalUrl(target.rawUrl);
          const displayUrl =
            validation.isValid && validation.normalizedUrl
              ? validation.normalizedUrl
              : target.rawUrl;

          pendingEntries[currentIndex] = {
            contentId: target.contentId,
            contentTitle: target.contentTitle,
            contentSlug: target.contentSlug,
            contentStatus: target.contentStatus,
            origin: target.origin,
            label: target.label,
            url: displayUrl,
            status: probeRes.status,
            httpStatus: probeRes.httpStatus,
            latencyMs: probeRes.latencyMs,
            errorMessage: probeRes.errorMessage,
            checkedAt,
          };

          scannedCount += 1;
          if (probeRes.status === 'broken') {
            brokenCount += 1;
          }

          options?.onProgress?.({
            scanned: scannedCount,
            total,
            brokenCount,
            currentUrl: displayUrl,
          });
        } catch (err) {
          if (signal?.aborted || isAbortLikeError(err)) {
            cancelled = true;
            return;
          }
          const checkedAt = this.clock.nowUtcIso();
          pendingEntries[currentIndex] = {
            contentId: target.contentId,
            contentTitle: target.contentTitle,
            contentSlug: target.contentSlug,
            contentStatus: target.contentStatus,
            origin: target.origin,
            label: target.label,
            url: target.rawUrl,
            status: 'broken',
            httpStatus: null,
            latencyMs: null,
            errorMessage: 'PROBE_FAILED',
            checkedAt,
          };
          scannedCount += 1;
          brokenCount += 1;
          options?.onProgress?.({
            scanned: scannedCount,
            total,
            brokenCount,
            currentUrl: target.rawUrl,
          });
        }
      }
    };

    const workerCount = Math.min(maxConcurrency, total);
    await Promise.all(Array.from({ length: workerCount }, () => worker()));

    const completedEntries = pendingEntries.filter(
      (entry): entry is Omit<LinkCheckEntry, 'id'> => entry !== null,
    );

    if (cancelled) {
      const partialWithTempIds: LinkCheckEntry[] = sortLinkCheckEntriesBySeverity(
        completedEntries.map((entry, idx) => ({ ...entry, id: -(idx + 1) })),
      );
      const summary = computeLinkScanSummary(partialWithTempIds, this.clock.now());
      return {
        ok: true,
        statusCode: 200,
        data: {
          entries: partialWithTempIds,
          summary,
          cancelled: true,
        },
      };
    }

    const persisted = await this.linkHealthRepository.replaceAllReports(completedEntries);
    const sorted = sortLinkCheckEntriesBySeverity(persisted);
    const summary = computeLinkScanSummary(sorted, this.clock.now());

    this.logger.info('LINK_HEALTH_SCAN_COMPLETED', {
      actorId: actor?.id ?? null,
      totalChecked: summary.totalChecked,
      okCount: summary.okCount,
      brokenCount: summary.brokenCount,
      timeoutCount: summary.timeoutCount,
      corsOpaqueCount: summary.corsOpaqueCount,
      invalidCount: summary.invalidCount,
      publishedOnly: Boolean(options?.publishedOnly),
    });

    return {
      ok: true,
      statusCode: 200,
      data: {
        entries: sorted,
        summary,
        cancelled: false,
      },
    };
  }

  public async recheckSingleLinkAsync(
    actor: AppUser | null,
    reportId: number,
    options?: { timeoutMs?: number; signal?: AbortSignal },
  ): Promise<LinkHealthServiceResult<RecheckSingleLinkPayload>> {
    const denied = await this.authorize<RecheckSingleLinkPayload>(actor);
    if (denied) {
      return denied;
    }

    const existing = await this.linkHealthRepository.getReportById(reportId);
    if (!existing) {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'REPORT_NOT_FOUND',
        messageKey: 'admin.linkHealth.error.reportNotFound',
      };
    }

    const timeoutMs =
      typeof options?.timeoutMs === 'number' && options.timeoutMs > 0
        ? options.timeoutMs
        : DEFAULT_PROBE_TIMEOUT_MS;

    const validation = validateExternalUrl(existing.url);
    let probeRes: LinkProbeResult;
    if (!validation.isValid || !validation.normalizedUrl) {
      probeRes = {
        status: 'invalid',
        httpStatus: null,
        latencyMs: 0,
        errorMessage: 'INVALID_URL',
      };
    } else {
      probeRes = await this.linkProbe.probeUrlAsync(validation.normalizedUrl, {
        timeoutMs,
        signal: options?.signal,
      });
    }

    const updated: LinkCheckEntry = {
      ...existing,
      status: probeRes.status,
      httpStatus: probeRes.httpStatus,
      latencyMs: probeRes.latencyMs,
      errorMessage: probeRes.errorMessage,
      checkedAt: this.clock.nowUtcIso(),
    };

    const saved = await this.linkHealthRepository.upsertReport(updated);
    const allReports = await this.linkHealthRepository.getAllReports();
    const summary = computeLinkScanSummary(allReports, this.clock.now());

    return {
      ok: true,
      statusCode: 200,
      data: {
        entry: saved,
        summary,
      },
    };
  }

  public async getLatestReportAsync(
    actor: AppUser | null,
    filter?: LinkReportFilter,
  ): Promise<LinkHealthServiceResult<LatestLinkReportPayload>> {
    const denied = await this.authorize<LatestLinkReportPayload>(actor);
    if (denied) {
      return denied;
    }

    const allReports = await this.linkHealthRepository.getAllReports();
    const summary = computeLinkScanSummary(allReports, this.clock.now());

    const statusFilter = filter?.status ?? 'all';
    const originFilter = filter?.origin ?? 'all';
    const searchQuery = (filter?.search ?? '').trim().toLowerCase();

    const filtered = allReports.filter((entry) => {
      if (statusFilter !== 'all' && entry.status !== statusFilter) {
        return false;
      }
      if (originFilter !== 'all' && entry.origin !== originFilter) {
        return false;
      }
      if (searchQuery) {
        const haystack =
          `${entry.contentTitle} ${entry.label} ${entry.url} ${entry.errorMessage ?? ''}`.toLowerCase();
        if (!haystack.includes(searchQuery)) {
          return false;
        }
      }
      return true;
    });

    return {
      ok: true,
      statusCode: 200,
      data: {
        entries: sortLinkCheckEntriesBySeverity(filtered),
        summary,
      },
    };
  }

  public buildReportCsv(
    entries: readonly LinkCheckEntry[],
    labels: LinkHealthCsvLabels,
  ): string {
    const headerRow = [
      labels.colStatus,
      labels.colHttpStatus,
      labels.colLatencyMs,
      labels.colContentTitle,
      labels.colOrigin,
      labels.colLabel,
      labels.colUrl,
      labels.colError,
      labels.colCheckedAt,
    ]
      .map((cell) => escapeCsvCell(cell))
      .join(',');

    const dataRows = entries.map((entry) =>
      [
        labels.statusLabels[entry.status] ?? entry.status,
        entry.httpStatus !== null ? entry.httpStatus : '',
        entry.latencyMs !== null ? entry.latencyMs : '',
        entry.contentTitle,
        labels.originLabels[entry.origin] ?? entry.origin,
        entry.label,
        entry.url,
        entry.errorMessage ?? '',
        entry.checkedAt,
      ]
        .map((cell) => escapeCsvCell(cell))
        .join(','),
    );

    return `${UTF8_BOM}${[headerRow, ...dataRows].join('\r\n')}`;
  }

  public buildReportJson(
    entries: readonly LinkCheckEntry[],
    summary: LinkScanSummary,
  ): string {
    return JSON.stringify(
      {
        exportedAt: this.clock.nowUtcIso(),
        summary,
        entries,
      },
      null,
      2,
    );
  }
}
