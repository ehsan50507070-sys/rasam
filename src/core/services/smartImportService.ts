import type { IContentRepository } from '../abstractions/contentRepository';
import type { ILogger } from '../abstractions/ILogger';
import type { ISearchNormalizer } from '../abstractions/searchNormalizer';
import type { ITaxonomyRepository } from '../abstractions/taxonomyRepository';
import type { AppUser } from '../domain/auth';
import type { PermissionKey } from '../domain/permissions';
import {
  buildDuplicateCorpus,
  checkBatchDuplicates,
  detectDuplicateContent,
  type BatchDuplicateCheckResult,
  type DuplicateCheckCandidate,
  type DuplicateCheckResult,
} from './duplicateDetectionService';
import { PermissionPolicyService } from './permissionPolicyService';
import {
  buildSmartImportPrompt,
  parseSmartImportText,
  type SmartImportParseResult,
  type SmartImportPromptTemplates,
  type SmartImportTaxonomyDataset,
} from './smartImportParser';

export const SMART_IMPORT_ROUTE_PATH = '#/admin/content/smart-import';
export const SMART_IMPORT_PERMISSION_KEY: PermissionKey = 'content.manage';

export type SmartImportServiceErrorCode = 'NOT_FOUND' | 'FORBIDDEN';

export interface SmartImportServiceResult<T = void> {
  ok: boolean;
  statusCode: 200 | 403 | 404;
  data?: T;
  errorCode?: SmartImportServiceErrorCode;
  messageKey?: string;
}

export interface SmartImportBatchBlockEntry {
  blockIndex: number;
  rawBlock: string;
  parsed: SmartImportParseResult;
  duplicateCheck: DuplicateCheckResult;
}

export interface SmartImportBatchParseResult {
  blocks: SmartImportBatchBlockEntry[];
  batchDuplicateSummary: BatchDuplicateCheckResult;
}

const TEMPLATE_START_MARKER_REGEX = /^\s*\[?\s*(?:شروع\s+قالب|START\s+TEMPLATE)\s*\]?\s*$/gim;

/**
 * Splits raw Smart Import text into one or more template blocks whenever multiple
 * `[شروع قالب]` markers are present (e.g. from Stage 40 bulk TXT export or batch paste).
 */
export function splitSmartImportBlocks(rawText: string): string[] {
  const trimmed = (rawText ?? '').trim();
  if (!trimmed) {
    return [];
  }

  const matches: number[] = [];
  let m: RegExpExecArray | null;
  TEMPLATE_START_MARKER_REGEX.lastIndex = 0;
  while ((m = TEMPLATE_START_MARKER_REGEX.exec(trimmed)) !== null) {
    matches.push(m.index);
  }

  if (matches.length <= 1) {
    return [trimmed];
  }

  const blocks: string[] = [];
  for (let i = 0; i < matches.length; i += 1) {
    const start = matches[i];
    const end = i + 1 < matches.length ? matches[i + 1] : trimmed.length;
    const chunk = trimmed.slice(start, end).trim();
    if (chunk.length > 0) {
      blocks.push(chunk);
    }
  }
  return blocks.length > 0 ? blocks : [trimmed];
}

export class SmartImportService {
  private readonly taxonomyRepository: ITaxonomyRepository;
  private readonly policyService: PermissionPolicyService;
  private readonly searchNormalizer: ISearchNormalizer;
  private readonly logger: ILogger;
  private readonly contentRepository?: IContentRepository;

  constructor(
    taxonomyRepository: ITaxonomyRepository,
    policyService: PermissionPolicyService,
    searchNormalizer: ISearchNormalizer,
    logger: ILogger,
    contentRepository?: IContentRepository,
  ) {
    this.taxonomyRepository = taxonomyRepository;
    this.policyService = policyService;
    this.searchNormalizer = searchNormalizer;
    this.logger = logger;
    this.contentRepository = contentRepository;
  }

  private async authorizeSmartImport<T>(
    actor: AppUser | null,
  ): Promise<SmartImportServiceResult<T> | null> {
    const auth = await this.policyService.authorizePermission(
      actor,
      SMART_IMPORT_PERMISSION_KEY,
      SMART_IMPORT_ROUTE_PATH,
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

  private async loadTaxonomyDataset(): Promise<SmartImportTaxonomyDataset> {
    const [topics, tags, persons, impactLevels, ageGroups] = await Promise.all([
      this.taxonomyRepository.getAllTopics(),
      this.taxonomyRepository.getAllTags(),
      this.taxonomyRepository.getAllPersons(),
      this.taxonomyRepository.getAllImpactLevels(),
      this.taxonomyRepository.getAllAgeGroups(),
    ]);

    return {
      topics: [...topics].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id),
      tags: [...tags],
      persons: [...persons],
      impactLevels: [...impactLevels].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id),
      ageGroups: [...ageGroups].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id),
    };
  }

  private async loadDuplicateCorpusAsync() {
    if (!this.contentRepository) {
      return [];
    }
    const [allItems, allSources, allFiles] = await Promise.all([
      this.contentRepository.getAllContentItems(),
      this.contentRepository.getAllSources(),
      this.contentRepository.getAllFiles(),
    ]);
    return buildDuplicateCorpus(allItems, allSources, allFiles);
  }

  public async getTaxonomyDatasetAsync(
    actor: AppUser | null,
  ): Promise<SmartImportServiceResult<SmartImportTaxonomyDataset>> {
    const denied = await this.authorizeSmartImport<SmartImportTaxonomyDataset>(actor);
    if (denied) return denied;

    const dataset = await this.loadTaxonomyDataset();
    return {
      ok: true,
      statusCode: 200,
      data: dataset,
    };
  }

  public async buildPromptAsync(
    actor: AppUser | null,
    templates: SmartImportPromptTemplates,
    includeSiteLists: boolean,
  ): Promise<SmartImportServiceResult<string>> {
    const denied = await this.authorizeSmartImport<string>(actor);
    if (denied) return denied;

    const dataset = includeSiteLists ? await this.loadTaxonomyDataset() : null;
    const promptText = buildSmartImportPrompt(templates, {
      includeSiteLists,
      topics: dataset?.topics,
      activeAgeGroups: dataset?.ageGroups.filter((g) => g.isActive),
      impactLevels: dataset?.impactLevels,
    });

    return {
      ok: true,
      statusCode: 200,
      data: promptText,
    };
  }

  public async parseInputAsync(
    actor: AppUser | null,
    rawText: string,
  ): Promise<
    SmartImportServiceResult<SmartImportParseResult & { duplicateCheck?: DuplicateCheckResult }>
  > {
    const denied = await this.authorizeSmartImport<
      SmartImportParseResult & { duplicateCheck?: DuplicateCheckResult }
    >(actor);
    if (denied) return denied;

    const dataset = await this.loadTaxonomyDataset();
    const parsed = parseSmartImportText(rawText, dataset, this.searchNormalizer);

    let duplicateCheck: DuplicateCheckResult | undefined;
    if (this.contentRepository && parsed.draft.title.trim()) {
      const corpus = await this.loadDuplicateCorpusAsync();
      duplicateCheck = detectDuplicateContent(
        {
          title: parsed.draft.title,
          summary: parsed.draft.summary,
          body: parsed.draft.bodyHtml,
          sourceUrls: parsed.draft.sources.map((s) => s.url),
        },
        corpus,
        this.searchNormalizer,
      );
    }

    this.logger.info('ADMIN_SMART_IMPORT_PARSED', {
      actorId: actor?.id,
      isValid: parsed.isValid,
      recognizedTagsCount: parsed.recognizedTagsCount,
      matchedTopics: parsed.draft.topicIds.length,
      missingTopics: parsed.suggestions.missingTopics.length,
      missingTags: parsed.suggestions.missingTags.length,
      missingPersons: parsed.suggestions.missingPersons.length,
      sourcesCount: parsed.draft.sources.length,
      duplicateBlocked: duplicateCheck?.isBlocked ?? false,
    });

    return {
      ok: true,
      statusCode: 200,
      data: {
        ...parsed,
        duplicateCheck,
      },
    };
  }

  /**
   * Stage 45: Parses one or more `[شروع قالب]` blocks and runs both database-wide
   * and intra-batch duplicate detection across all blocks.
   */
  public async parseAndCheckBatchAsync(
    actor: AppUser | null,
    rawText: string,
  ): Promise<SmartImportServiceResult<SmartImportBatchParseResult>> {
    const denied = await this.authorizeSmartImport<SmartImportBatchParseResult>(actor);
    if (denied) return denied;

    const [dataset, corpus] = await Promise.all([
      this.loadTaxonomyDataset(),
      this.loadDuplicateCorpusAsync(),
    ]);

    const rawBlocks = splitSmartImportBlocks(rawText);
    const parsedBlocks = rawBlocks.map((rawBlock) =>
      parseSmartImportText(rawBlock, dataset, this.searchNormalizer),
    );
    const candidates: DuplicateCheckCandidate[] = parsedBlocks.map((parsed) => ({
      title: parsed.draft.title,
      summary: parsed.draft.summary,
      body: parsed.draft.bodyHtml,
      sourceUrls: parsed.draft.sources.map((s) => s.url),
    }));

    const batchDuplicateSummary = checkBatchDuplicates(
      candidates,
      corpus,
      this.searchNormalizer,
    );

    const blocks: SmartImportBatchBlockEntry[] = parsedBlocks.map((parsed, idx) => ({
      blockIndex: idx,
      rawBlock: rawBlocks[idx],
      parsed,
      duplicateCheck: batchDuplicateSummary.items[idx]?.result ?? {
        isBlocked: false,
        highestScore: 0,
        matches: [],
      },
    }));

    this.logger.info('ADMIN_SMART_IMPORT_BATCH_CHECKED', {
      actorId: actor?.id,
      blocksCount: blocks.length,
      blockedCount: batchDuplicateSummary.blockedCount,
    });

    return {
      ok: true,
      statusCode: 200,
      data: {
        blocks,
        batchDuplicateSummary,
      },
    };
  }
}
