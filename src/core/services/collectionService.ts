import type { IClock } from '../abstractions/IClock';
import type { ILogger } from '../abstractions/ILogger';
import type { ICollectionRepository } from '../abstractions/collectionRepository';
import type { IContentRepository } from '../abstractions/contentRepository';
import type { ISearchNormalizer } from '../abstractions/searchNormalizer';
import type { ITaxonomyRepository } from '../abstractions/taxonomyRepository';
import type { AppUser } from '../domain/auth';
import {
  COLLECTION_KINDS,
  type Collection,
  type CollectionItem,
  type CollectionKind,
  type CollectionProgress,
  type CollectionStatus,
} from '../domain/collections';
import {
  ContentStatus,
  isContentSoftDeleted,
  type ContentFormat,
  type ContentItem,
} from '../domain/content';
import type { AgeGroup, Topic } from '../domain/taxonomy';
import {
  applyAgeGroupRulesWithMeta,
  isContentAllowedForAgeGroup,
} from './ageRuleService';
import { sanitizeHtml } from './htmlSanitizer';
import type { PermissionPolicyService } from './permissionPolicyService';
import { ensureUniqueSlug, generateSlug } from './slugService';

export const ADMIN_COLLECTIONS_ROUTE = '#/admin/collections';

export interface CollectionServiceDeps {
  collectionRepository: ICollectionRepository;
  contentRepository: IContentRepository;
  taxonomyRepository: ITaxonomyRepository;
  policyService: PermissionPolicyService;
  searchNormalizer: ISearchNormalizer;
  clock: IClock;
  logger: ILogger;
}

export interface CollectionProgressSummary {
  completedContentIds: number[];
  completedCount: number;
  totalCount: number;
  percent: number;
  lastContentId: number | null;
  nextRecommendedContentId: number | null;
}

export interface PublicCollectionListItem {
  collection: Collection;
  visibleItemCount: number;
  totalEstimatedMinutes: number;
  ageGroups: AgeGroup[];
  topics: Topic[];
  progress: CollectionProgressSummary | null;
}

export interface ListPublicCollectionsInput {
  activeAgeGroup: AgeGroup | null;
  kind?: CollectionKind | 'all';
  search?: string;
  page?: number;
  pageSize?: number;
  actorKey?: string | null;
}

export interface ListPublicCollectionsResult {
  items: PublicCollectionListItem[];
  totalCount: number;
  totalPublishedCount?: number;
  hiddenByAgeCount?: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface PublicCollectionStep {
  item: CollectionItem;
  stepNumber: number;
  content: ContentItem;
  contentAgeGroupIds: number[];
  isCompleted: boolean;
  isLastVisited: boolean;
}

export interface CollectionSectionGroup {
  sectionTitle: string | null;
  steps: PublicCollectionStep[];
}

export interface PublicCollectionDetail {
  collection: Collection;
  ageGroups: AgeGroup[];
  topics: Topic[];
  steps: PublicCollectionStep[];
  sections: CollectionSectionGroup[];
  totalEstimatedMinutes: number;
  progress: CollectionProgressSummary;
}

export type PublicCollectionDetailResult =
  | { status: 'ok'; data: PublicCollectionDetail }
  | { status: 'not_found' };

export interface CollectionAdjacentStep {
  contentId: number;
  slug: string;
  title: string;
  format: ContentFormat;
  stepNumber: number;
}

export interface ContentCollectionMembership {
  collection: Collection;
  currentIndex: number;
  stepNumber: number;
  totalSteps: number;
  prevItem: CollectionAdjacentStep | null;
  nextItem: CollectionAdjacentStep | null;
  isCompleted: boolean;
  completedCount: number;
  percent: number;
}

export interface CollectionStepInput {
  contentId: number;
  sectionTitle?: string | null;
  stepNote?: string | null;
}

export interface SaveCollectionInput {
  id?: number | null;
  title: string;
  slug?: string | null;
  summary: string;
  editorialIntro?: string | null;
  kind: CollectionKind;
  status: CollectionStatus;
  coverImageKey?: string | null;
  isFeatured?: boolean;
  languageCode?: string;
  ageGroupIds?: number[];
  topicIds?: number[];
  items?: readonly CollectionStepInput[];
}

export interface AdminCollectionFilter {
  status?: CollectionStatus | 'all';
  kind?: CollectionKind | 'all';
  search?: string;
}

export interface AdminCollectionListEntry {
  collection: Collection;
  itemCount: number;
  publishedItemCount: number;
  totalEstimatedMinutes: number;
}

export interface AdminCollectionStepDetail {
  item: CollectionItem;
  content: ContentItem | null;
}

export interface AdminCollectionDetailData {
  collection: Collection;
  steps: AdminCollectionStepDetail[];
}

export type AdminCollectionListResult =
  | { ok: true; statusCode: 200; items: AdminCollectionListEntry[] }
  | { ok: false; statusCode: 403 | 404 };

export type AdminCollectionDetailResult =
  | { ok: true; statusCode: 200; data: AdminCollectionDetailData }
  | { ok: false; statusCode: 403 | 404 };

export type CollectionValidationErrorCode =
  | 'TITLE_REQUIRED'
  | 'TITLE_TOO_LONG'
  | 'SUMMARY_REQUIRED'
  | 'SUMMARY_TOO_LONG'
  | 'INVALID_KIND'
  | 'PUBLISH_REQUIRES_ITEM'
  | 'COLLECTION_NOT_FOUND';

export type SaveCollectionResult =
  | {
      ok: true;
      statusCode: 200;
      collection: Collection;
      items: CollectionItem[];
    }
  | {
      ok: false;
      statusCode: 400 | 403 | 404;
      errorCode?: CollectionValidationErrorCode;
      validationErrors?: CollectionValidationErrorCode[];
    };

export type ReplaceCollectionItemsResult =
  | { ok: true; statusCode: 200; items: CollectionItem[] }
  | {
      ok: false;
      statusCode: 400 | 403 | 404;
      errorCode?: CollectionValidationErrorCode;
    };

export type DeleteCollectionResult =
  | { ok: true; statusCode: 200 }
  | { ok: false; statusCode: 403 | 404 };

export interface ToggleStepProgressResult {
  ok: boolean;
  isCompleted: boolean;
  progress: CollectionProgress | null;
}

export function buildCollectionActorKey(
  userId: number | null | undefined,
  visitorId: string,
): string {
  if (typeof userId === 'number' && Number.isFinite(userId) && userId > 0) {
    return `user:${userId}`;
  }
  const cleanVisitor = visitorId.trim() || 'anonymous';
  return `guest:${cleanVisitor}`;
}

export function resolveCollectionContentHash(
  content: Pick<ContentItem, 'format' | 'slug'>,
  options?: { isFilmsEnabled?: boolean; isBooksEnabled?: boolean },
): string {
  const encodedSlug = encodeURIComponent(content.slug);
  if (content.format === 'Film' && options?.isFilmsEnabled !== false) {
    return `#/films/${encodedSlug}`;
  }
  if (content.format === 'Book' && options?.isBooksEnabled !== false) {
    return `#/books/${encodedSlug}`;
  }
  return `#/content/${encodedSlug}`;
}

function buildProgressSummary(
  visibleContentIds: readonly number[],
  rawProgress: CollectionProgress | null,
): CollectionProgressSummary {
  const visibleSet = new Set(visibleContentIds);
  const completedContentIds = (rawProgress?.completedContentIds ?? []).filter((id) =>
    visibleSet.has(id),
  );
  const completedSet = new Set(completedContentIds);
  const totalCount = visibleContentIds.length;
  const completedCount = completedContentIds.length;
  const percent =
    totalCount > 0 ? Math.min(100, Math.round((completedCount / totalCount) * 100)) : 0;

  const nextUncompleted =
    visibleContentIds.find((id) => !completedSet.has(id)) ??
    (visibleContentIds.length > 0 ? visibleContentIds[0] : null);

  const lastContentId =
    rawProgress?.lastContentId && visibleSet.has(rawProgress.lastContentId)
      ? rawProgress.lastContentId
      : null;

  return {
    completedContentIds,
    completedCount,
    totalCount,
    percent,
    lastContentId,
    nextRecommendedContentId: nextUncompleted,
  };
}

function groupStepsBySection(
  steps: readonly PublicCollectionStep[],
): CollectionSectionGroup[] {
  const groups: CollectionSectionGroup[] = [];
  for (const step of steps) {
    const title = step.item.sectionTitle?.trim() || null;
    const last = groups[groups.length - 1];
    if (last && last.sectionTitle === title) {
      last.steps.push(step);
    } else {
      groups.push({
        sectionTitle: title,
        steps: [step],
      });
    }
  }
  return groups;
}

function sanitizeStepDrafts(
  drafts: readonly CollectionStepInput[],
  validContentIds: ReadonlySet<number>,
): Omit<CollectionItem, 'id' | 'collectionId'>[] {
  const seen = new Set<number>();
  const normalized: Omit<CollectionItem, 'id' | 'collectionId'>[] = [];
  let sortOrder = 1;

  for (const draft of drafts) {
    if (!Number.isFinite(draft.contentId) || draft.contentId <= 0) {
      continue;
    }
    if (!validContentIds.has(draft.contentId) || seen.has(draft.contentId)) {
      continue;
    }
    seen.add(draft.contentId);
    const trimmedSection = draft.sectionTitle?.trim() ?? '';
    const trimmedNote = draft.stepNote?.trim() ?? '';
    normalized.push({
      contentId: draft.contentId,
      sectionTitle: trimmedSection ? trimmedSection.slice(0, 160) : null,
      stepNote: trimmedNote ? trimmedNote.slice(0, 300) : null,
      sortOrder,
    });
    sortOrder += 1;
  }

  return normalized;
}

export class CollectionService {
  private readonly collectionRepository: ICollectionRepository;
  private readonly contentRepository: IContentRepository;
  private readonly taxonomyRepository: ITaxonomyRepository;
  private readonly policyService: PermissionPolicyService;
  private readonly searchNormalizer: ISearchNormalizer;
  private readonly clock: IClock;
  private readonly logger: ILogger;

  constructor(deps: CollectionServiceDeps) {
    this.collectionRepository = deps.collectionRepository;
    this.contentRepository = deps.contentRepository;
    this.taxonomyRepository = deps.taxonomyRepository;
    this.policyService = deps.policyService;
    this.searchNormalizer = deps.searchNormalizer;
    this.clock = deps.clock;
    this.logger = deps.logger;
  }

  private async loadContentLookupAsync(): Promise<{
    contentMap: Map<number, ContentItem>;
    contentAgeGroupMap: Map<number, number[]>;
  }> {
    const [allContent, allContentAgeGroups] = await Promise.all([
      this.contentRepository.getAllContentItems(),
      this.contentRepository.getAllContentAgeGroups(),
    ]);

    const contentMap = new Map<number, ContentItem>();
    for (const item of allContent) {
      contentMap.set(item.id, item);
    }

    const contentAgeGroupMap = new Map<number, number[]>();
    for (const link of allContentAgeGroups) {
      const existing = contentAgeGroupMap.get(link.contentId);
      if (existing) {
        existing.push(link.ageGroupId);
      } else {
        contentAgeGroupMap.set(link.contentId, [link.ageGroupId]);
      }
    }

    return { contentMap, contentAgeGroupMap };
  }

  private buildVisibleSteps(
    rawItems: readonly CollectionItem[],
    contentMap: ReadonlyMap<number, ContentItem>,
    contentAgeGroupMap: ReadonlyMap<number, number[]>,
    activeAgeGroup: AgeGroup | null,
    rawProgress: CollectionProgress | null,
  ): PublicCollectionStep[] {
    const sorted = [...rawItems].sort(
      (a, b) => a.sortOrder - b.sortOrder || a.id - b.id,
    );
    const completedSet = new Set(rawProgress?.completedContentIds ?? []);
    const lastContentId = rawProgress?.lastContentId ?? null;

    const visible: PublicCollectionStep[] = [];
    for (const item of sorted) {
      const content = contentMap.get(item.contentId);
      if (!content || content.status !== ContentStatus.Published || isContentSoftDeleted(content)) {
        continue;
      }
      const contentAgeIds = contentAgeGroupMap.get(content.id) ?? [];
      if (!isContentAllowedForAgeGroup(contentAgeIds, activeAgeGroup)) {
        continue;
      }
      visible.push({
        item,
        stepNumber: visible.length + 1,
        content,
        contentAgeGroupIds: contentAgeIds,
        isCompleted: completedSet.has(content.id),
        isLastVisited: lastContentId === content.id,
      });
    }

    return visible;
  }

  public async listPublicCollectionsAsync(
    input: ListPublicCollectionsInput,
  ): Promise<ListPublicCollectionsResult> {
    const [
      allCollections,
      allItems,
      { contentMap, contentAgeGroupMap },
      allAgeGroups,
      allTopics,
      actorProgressList,
    ] = await Promise.all([
      this.collectionRepository.getAllCollectionsAsync(),
      this.collectionRepository.getAllCollectionItemsAsync(),
      this.loadContentLookupAsync(),
      this.taxonomyRepository.getAllAgeGroups(),
      this.taxonomyRepository.getAllTopics(),
      input.actorKey
        ? this.collectionRepository.getProgressByActorAsync(input.actorKey)
        : Promise.resolve<CollectionProgress[]>([]),
    ]);

    const published = allCollections.filter(
      (c) => c.status === ContentStatus.Published,
    );

    const prioritized = applyAgeGroupRulesWithMeta(
      published.map((c) => ({
        item: c,
        ageGroupIds: c.ageGroupIds,
        publishedAt: c.publishedAt,
        createdAt: c.createdAt,
        id: c.id,
      })),
      input.activeAgeGroup,
    ).map((entry) => entry.item);

    const kindFilter = input.kind && input.kind !== 'all' ? input.kind : null;
    const normalizedSearch = input.search
      ? this.searchNormalizer.normalize(input.search)
      : '';

    const filtered = prioritized.filter((c) => {
      if (kindFilter && c.kind !== kindFilter) {
        return false;
      }
      if (normalizedSearch) {
        const haystack = this.searchNormalizer.normalize(
          `${c.title} ${c.summary} ${c.slug}`,
        );
        if (!haystack.includes(normalizedSearch)) {
          return false;
        }
      }
      return true;
    });

    const itemsByCollection = new Map<number, CollectionItem[]>();
    for (const ci of allItems) {
      const list = itemsByCollection.get(ci.collectionId);
      if (list) {
        list.push(ci);
      } else {
        itemsByCollection.set(ci.collectionId, [ci]);
      }
    }

    const ageGroupMap = new Map<number, AgeGroup>(
      allAgeGroups.map((ag) => [ag.id, ag]),
    );
    const topicMap = new Map<number, Topic>(allTopics.map((tp) => [tp.id, tp]));
    const progressByCollection = new Map<number, CollectionProgress>(
      actorProgressList.map((p) => [p.collectionId, p]),
    );

    const pageSize = Math.max(1, Math.min(48, input.pageSize ?? 12));
    const totalCount = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
    const page = Math.max(1, Math.min(totalPages, input.page ?? 1));
    const slice = filtered.slice((page - 1) * pageSize, page * pageSize);

    const items: PublicCollectionListItem[] = slice.map((collection) => {
      const rawSteps = itemsByCollection.get(collection.id) ?? [];
      const rawProgress = progressByCollection.get(collection.id) ?? null;
      const visibleSteps = this.buildVisibleSteps(
        rawSteps,
        contentMap,
        contentAgeGroupMap,
        input.activeAgeGroup,
        rawProgress,
      );
      const totalEstimatedMinutes = visibleSteps.reduce(
        (acc, step) => acc + (step.content.readWatchMinutes ?? 0),
        0,
      );
      const visibleIds = visibleSteps.map((s) => s.content.id);
      const progress = input.actorKey
        ? buildProgressSummary(visibleIds, rawProgress)
        : null;

      return {
        collection,
        visibleItemCount: visibleSteps.length,
        totalEstimatedMinutes,
        ageGroups: collection.ageGroupIds
          .map((id) => ageGroupMap.get(id))
          .filter((ag): ag is AgeGroup => Boolean(ag)),
        topics: collection.topicIds
          .map((id) => topicMap.get(id))
          .filter((tp): tp is Topic => Boolean(tp)),
        progress,
      };
    });

    return {
      items,
      totalCount,
      totalPublishedCount: published.length,
      hiddenByAgeCount: Math.max(0, published.length - prioritized.length),
      page,
      pageSize,
      totalPages,
    };
  }

  public async getPublicCollectionBySlugAsync(
    slug: string,
    activeAgeGroup: AgeGroup | null,
    actorKey?: string | null,
  ): Promise<PublicCollectionDetailResult> {
    const trimmedSlug = slug.trim();
    if (!trimmedSlug) {
      return { status: 'not_found' };
    }

    const collection =
      await this.collectionRepository.getCollectionBySlugAsync(trimmedSlug);
    if (!collection || collection.status !== ContentStatus.Published) {
      return { status: 'not_found' };
    }

    if (!isContentAllowedForAgeGroup(collection.ageGroupIds, activeAgeGroup)) {
      return { status: 'not_found' };
    }

    const [
      rawItems,
      { contentMap, contentAgeGroupMap },
      allAgeGroups,
      allTopics,
      rawProgress,
    ] = await Promise.all([
      this.collectionRepository.getItemsByCollectionIdAsync(collection.id),
      this.loadContentLookupAsync(),
      this.taxonomyRepository.getAllAgeGroups(),
      this.taxonomyRepository.getAllTopics(),
      actorKey
        ? this.collectionRepository.getProgressAsync(collection.id, actorKey)
        : Promise.resolve<CollectionProgress | null>(null),
    ]);

    const steps = this.buildVisibleSteps(
      rawItems,
      contentMap,
      contentAgeGroupMap,
      activeAgeGroup,
      rawProgress,
    );

    const visibleIds = steps.map((s) => s.content.id);
    const progress = buildProgressSummary(visibleIds, rawProgress);
    const totalEstimatedMinutes = steps.reduce(
      (acc, step) => acc + (step.content.readWatchMinutes ?? 0),
      0,
    );

    const ageGroupMap = new Map<number, AgeGroup>(
      allAgeGroups.map((ag) => [ag.id, ag]),
    );
    const topicMap = new Map<number, Topic>(allTopics.map((tp) => [tp.id, tp]));

    return {
      status: 'ok',
      data: {
        collection,
        ageGroups: collection.ageGroupIds
          .map((id) => ageGroupMap.get(id))
          .filter((ag): ag is AgeGroup => Boolean(ag)),
        topics: collection.topicIds
          .map((id) => topicMap.get(id))
          .filter((tp): tp is Topic => Boolean(tp)),
        steps,
        sections: groupStepsBySection(steps),
        totalEstimatedMinutes,
        progress,
      },
    };
  }

  public async getCollectionsContainingContentAsync(
    contentId: number,
    activeAgeGroup: AgeGroup | null,
    actorKey?: string | null,
  ): Promise<ContentCollectionMembership[]> {
    const links =
      await this.collectionRepository.getItemsByContentIdAsync(contentId);
    if (links.length === 0) {
      return [];
    }

    const uniqueCollectionIds = Array.from(
      new Set(links.map((link) => link.collectionId)),
    );

    const [{ contentMap, contentAgeGroupMap }, collections] = await Promise.all([
      this.loadContentLookupAsync(),
      Promise.all(
        uniqueCollectionIds.map((id) =>
          this.collectionRepository.getCollectionByIdAsync(id),
        ),
      ),
    ]);

    const memberships: ContentCollectionMembership[] = [];

    for (const collection of collections) {
      if (!collection || collection.status !== ContentStatus.Published) {
        continue;
      }
      if (!isContentAllowedForAgeGroup(collection.ageGroupIds, activeAgeGroup)) {
        continue;
      }

      const [rawItems, rawProgress] = await Promise.all([
        this.collectionRepository.getItemsByCollectionIdAsync(collection.id),
        actorKey
          ? this.collectionRepository.getProgressAsync(collection.id, actorKey)
          : Promise.resolve<CollectionProgress | null>(null),
      ]);

      const visibleSteps = this.buildVisibleSteps(
        rawItems,
        contentMap,
        contentAgeGroupMap,
        activeAgeGroup,
        rawProgress,
      );

      const currentIndex = visibleSteps.findIndex(
        (step) => step.content.id === contentId,
      );
      if (currentIndex === -1) {
        continue;
      }

      const prevStep = currentIndex > 0 ? visibleSteps[currentIndex - 1] : null;
      const nextStep =
        currentIndex < visibleSteps.length - 1
          ? visibleSteps[currentIndex + 1]
          : null;

      const summary = buildProgressSummary(
        visibleSteps.map((s) => s.content.id),
        rawProgress,
      );

      memberships.push({
        collection,
        currentIndex,
        stepNumber: currentIndex + 1,
        totalSteps: visibleSteps.length,
        prevItem: prevStep
          ? {
              contentId: prevStep.content.id,
              slug: prevStep.content.slug,
              title: prevStep.content.title,
              format: prevStep.content.format,
              stepNumber: prevStep.stepNumber,
            }
          : null,
        nextItem: nextStep
          ? {
              contentId: nextStep.content.id,
              slug: nextStep.content.slug,
              title: nextStep.content.title,
              format: nextStep.content.format,
              stepNumber: nextStep.stepNumber,
            }
          : null,
        isCompleted: summary.completedContentIds.includes(contentId),
        completedCount: summary.completedCount,
        percent: summary.percent,
      });
    }

    return memberships.sort((a, b) => a.collection.id - b.collection.id);
  }

  public async toggleStepCompletedAsync(
    collectionId: number,
    contentId: number,
    actorKey: string,
  ): Promise<ToggleStepProgressResult> {
    const cleanActor = actorKey.trim();
    if (!cleanActor || !Number.isFinite(collectionId) || !Number.isFinite(contentId)) {
      return { ok: false, isCompleted: false, progress: null };
    }

    const collection =
      await this.collectionRepository.getCollectionByIdAsync(collectionId);
    if (!collection) {
      return { ok: false, isCompleted: false, progress: null };
    }

    const existing = await this.collectionRepository.getProgressAsync(
      collectionId,
      cleanActor,
    );
    const currentSet = new Set(existing?.completedContentIds ?? []);
    let isCompleted: boolean;
    if (currentSet.has(contentId)) {
      currentSet.delete(contentId);
      isCompleted = false;
    } else {
      currentSet.add(contentId);
      isCompleted = true;
    }

    const updated: CollectionProgress = {
      key: `${cleanActor}:${collectionId}`,
      collectionId,
      actorKey: cleanActor,
      completedContentIds: Array.from(currentSet),
      lastContentId: contentId,
      updatedAt: this.clock.nowUtcIso(),
    };

    const saved = await this.collectionRepository.saveProgressAsync(updated);
    return {
      ok: true,
      isCompleted,
      progress: saved,
    };
  }

  public async markStepViewedAsync(
    collectionId: number,
    contentId: number,
    actorKey: string,
  ): Promise<{ ok: boolean; progress: CollectionProgress | null }> {
    const cleanActor = actorKey.trim();
    if (!cleanActor || !Number.isFinite(collectionId) || !Number.isFinite(contentId)) {
      return { ok: false, progress: null };
    }

    const collection =
      await this.collectionRepository.getCollectionByIdAsync(collectionId);
    if (!collection) {
      return { ok: false, progress: null };
    }

    const existing = await this.collectionRepository.getProgressAsync(
      collectionId,
      cleanActor,
    );

    const updated: CollectionProgress = {
      key: `${cleanActor}:${collectionId}`,
      collectionId,
      actorKey: cleanActor,
      completedContentIds: existing?.completedContentIds ?? [],
      lastContentId: contentId,
      updatedAt: this.clock.nowUtcIso(),
    };

    const saved = await this.collectionRepository.saveProgressAsync(updated);
    return { ok: true, progress: saved };
  }

  public async listAdminCollectionsAsync(
    actor: AppUser | null,
    filter: AdminCollectionFilter = {},
  ): Promise<AdminCollectionListResult> {
    const auth = await this.policyService.authorizeAnyPermission(
      actor,
      ['collections.manage', 'content.manage'],
      ADMIN_COLLECTIONS_ROUTE,
    );
    if (!auth.allowed) {
      return { ok: false, statusCode: auth.statusCode as 403 | 404 };
    }

    const [allCollections, allItems, allContent] = await Promise.all([
      this.collectionRepository.getAllCollectionsAsync(),
      this.collectionRepository.getAllCollectionItemsAsync(),
      this.contentRepository.getAllContentItems(),
    ]);

    const contentMap = new Map<number, ContentItem>(
      allContent.map((c) => [c.id, c]),
    );
    const itemsByCollection = new Map<number, CollectionItem[]>();
    for (const item of allItems) {
      const list = itemsByCollection.get(item.collectionId);
      if (list) {
        list.push(item);
      } else {
        itemsByCollection.set(item.collectionId, [item]);
      }
    }

    const normalizedSearch = filter.search
      ? this.searchNormalizer.normalize(filter.search)
      : '';

    const entries: AdminCollectionListEntry[] = allCollections
      .filter((c) => {
        if (filter.status && filter.status !== 'all' && c.status !== filter.status) {
          return false;
        }
        if (filter.kind && filter.kind !== 'all' && c.kind !== filter.kind) {
          return false;
        }
        if (normalizedSearch) {
          const hay = this.searchNormalizer.normalize(
            `${c.title} ${c.summary} ${c.slug}`,
          );
          if (!hay.includes(normalizedSearch)) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.id - a.id)
      .map((collection) => {
        const steps = itemsByCollection.get(collection.id) ?? [];
        let publishedItemCount = 0;
        let totalEstimatedMinutes = 0;
        for (const step of steps) {
          const content = contentMap.get(step.contentId);
          if (content && content.status === ContentStatus.Published) {
            publishedItemCount += 1;
            totalEstimatedMinutes += content.readWatchMinutes ?? 0;
          }
        }
        return {
          collection,
          itemCount: steps.length,
          publishedItemCount,
          totalEstimatedMinutes,
        };
      });

    return { ok: true, statusCode: 200, items: entries };
  }

  public async getAdminCollectionDetailAsync(
    actor: AppUser | null,
    collectionId: number,
  ): Promise<AdminCollectionDetailResult> {
    const auth = await this.policyService.authorizeAnyPermission(
      actor,
      ['collections.manage', 'content.manage'],
      ADMIN_COLLECTIONS_ROUTE,
    );
    if (!auth.allowed) {
      return { ok: false, statusCode: auth.statusCode as 403 | 404 };
    }

    const collection =
      await this.collectionRepository.getCollectionByIdAsync(collectionId);
    if (!collection) {
      return { ok: false, statusCode: 404 };
    }

    const [items, allContent] = await Promise.all([
      this.collectionRepository.getItemsByCollectionIdAsync(collectionId),
      this.contentRepository.getAllContentItems(),
    ]);
    const contentMap = new Map<number, ContentItem>(
      allContent.map((c) => [c.id, c]),
    );

    return {
      ok: true,
      statusCode: 200,
      data: {
        collection,
        steps: items.map((item) => ({
          item,
          content: contentMap.get(item.contentId) ?? null,
        })),
      },
    };
  }

  public async saveCollectionAsync(
    actor: AppUser | null,
    input: SaveCollectionInput,
  ): Promise<SaveCollectionResult> {
    const auth = await this.policyService.authorizeAnyPermission(
      actor,
      ['collections.manage', 'content.manage'],
      ADMIN_COLLECTIONS_ROUTE,
    );
    if (!auth.allowed) {
      return { ok: false, statusCode: auth.statusCode as 403 | 404 };
    }

    const validationErrors: CollectionValidationErrorCode[] = [];
    const title = input.title.trim();
    const summary = input.summary.trim();

    if (!title) {
      validationErrors.push('TITLE_REQUIRED');
    } else if (title.length > 200) {
      validationErrors.push('TITLE_TOO_LONG');
    }

    if (summary.length > 600) {
      validationErrors.push('SUMMARY_TOO_LONG');
    }

    if (!COLLECTION_KINDS.includes(input.kind)) {
      validationErrors.push('INVALID_KIND');
    }

    const isPublishing = input.status === ContentStatus.Published;
    if (isPublishing && !summary) {
      validationErrors.push('SUMMARY_REQUIRED');
    }

    const existing =
      typeof input.id === 'number' && input.id > 0
        ? await this.collectionRepository.getCollectionByIdAsync(input.id)
        : null;

    if (typeof input.id === 'number' && input.id > 0 && !existing) {
      return {
        ok: false,
        statusCode: 404,
        errorCode: 'COLLECTION_NOT_FOUND',
        validationErrors: ['COLLECTION_NOT_FOUND'],
      };
    }

    const [allCollections, allContent, existingItems] = await Promise.all([
      this.collectionRepository.getAllCollectionsAsync(),
      this.contentRepository.getAllContentItems(),
      existing
        ? this.collectionRepository.getItemsByCollectionIdAsync(existing.id)
        : Promise.resolve<CollectionItem[]>([]),
    ]);

    const contentMap = new Map<number, ContentItem>(
      allContent.map((c) => [c.id, c]),
    );
    const validContentIds = new Set<number>(contentMap.keys());

    const normalizedDraftItems =
      input.items !== undefined
        ? sanitizeStepDrafts(input.items, validContentIds)
        : null;

    const effectiveContentIds =
      normalizedDraftItems !== null
        ? normalizedDraftItems.map((d) => d.contentId)
        : existingItems.map((item) => item.contentId);

    if (isPublishing) {
      const hasPublishedItem = effectiveContentIds.some((cid) => {
        const content = contentMap.get(cid);
        return Boolean(
          content &&
            content.status === ContentStatus.Published &&
            !isContentSoftDeleted(content),
        );
      });
      if (!hasPublishedItem) {
        validationErrors.push('PUBLISH_REQUIRES_ITEM');
      }
    }

    if (validationErrors.length > 0) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: validationErrors[0],
        validationErrors,
      };
    }

    const otherSlugs = allCollections
      .filter((c) => !existing || c.id !== existing.id)
      .map((c) => c.slug);

    const rawSlugBase =
      input.slug && input.slug.trim().length > 0
        ? generateSlug(input.slug.trim())
        : generateSlug(title);
    const uniqueSlug = ensureUniqueSlug(rawSlugBase || 'collection', otherSlugs).slice(
      0,
      220,
    );

    const sanitizedIntroRaw = sanitizeHtml(input.editorialIntro ?? '');
    const editorialIntro = sanitizedIntroRaw.length > 0 ? sanitizedIntroRaw : null;

    const now = this.clock.nowUtcIso();
    const publishedAt = isPublishing
      ? existing?.publishedAt ?? now
      : existing?.publishedAt ?? null;

    const cleanAgeGroupIds = Array.from(
      new Set((input.ageGroupIds ?? []).filter((id) => Number.isFinite(id) && id > 0)),
    );
    const cleanTopicIds = Array.from(
      new Set((input.topicIds ?? []).filter((id) => Number.isFinite(id) && id > 0)),
    );

    const languageCode = (input.languageCode ?? existing?.languageCode ?? 'fa').trim() || 'fa';
    const coverImageKey = input.coverImageKey?.trim() ? input.coverImageKey.trim() : null;

    let savedCollection: Collection;
    if (existing) {
      savedCollection = await this.collectionRepository.updateCollectionAsync({
        ...existing,
        title,
        slug: uniqueSlug,
        summary,
        editorialIntro,
        kind: input.kind,
        status: input.status,
        coverImageKey,
        isFeatured: Boolean(input.isFeatured),
        languageCode,
        ageGroupIds: cleanAgeGroupIds,
        topicIds: cleanTopicIds,
        publishedAt,
        updatedAt: now,
      });
    } else {
      savedCollection = await this.collectionRepository.createCollectionAsync({
        title,
        slug: uniqueSlug,
        summary,
        editorialIntro,
        kind: input.kind,
        status: input.status,
        coverImageKey,
        isFeatured: Boolean(input.isFeatured),
        languageCode,
        ageGroupIds: cleanAgeGroupIds,
        topicIds: cleanTopicIds,
        publishedAt,
        createdById: actor?.id ?? 0,
        createdAt: now,
        updatedAt: now,
      });
    }

    const savedItems =
      normalizedDraftItems !== null
        ? await this.collectionRepository.replaceCollectionItemsAsync(
            savedCollection.id,
            normalizedDraftItems,
          )
        : existingItems;

    this.logger.info('COLLECTION_SAVED', {
      collectionId: savedCollection.id,
      slug: savedCollection.slug,
      kind: savedCollection.kind,
      status: savedCollection.status,
      stepCount: savedItems.length,
      actorId: actor?.id ?? null,
    });

    return {
      ok: true,
      statusCode: 200,
      collection: savedCollection,
      items: savedItems,
    };
  }

  public async replaceCollectionItemsAsync(
    actor: AppUser | null,
    collectionId: number,
    items: readonly CollectionStepInput[],
  ): Promise<ReplaceCollectionItemsResult> {
    const auth = await this.policyService.authorizeAnyPermission(
      actor,
      ['collections.manage', 'content.manage'],
      ADMIN_COLLECTIONS_ROUTE,
    );
    if (!auth.allowed) {
      return { ok: false, statusCode: auth.statusCode as 403 | 404 };
    }

    const collection =
      await this.collectionRepository.getCollectionByIdAsync(collectionId);
    if (!collection) {
      return { ok: false, statusCode: 404, errorCode: 'COLLECTION_NOT_FOUND' };
    }

    const allContent = await this.contentRepository.getAllContentItems();
    const contentMap = new Map<number, ContentItem>(
      allContent.map((c) => [c.id, c]),
    );
    const validContentIds = new Set<number>(contentMap.keys());
    const normalized = sanitizeStepDrafts(items, validContentIds);

    if (collection.status === ContentStatus.Published) {
      const hasPublishedItem = normalized.some((step) => {
        const content = contentMap.get(step.contentId);
        return Boolean(content && content.status === ContentStatus.Published);
      });
      if (!hasPublishedItem) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'PUBLISH_REQUIRES_ITEM',
        };
      }
    }

    const savedItems =
      await this.collectionRepository.replaceCollectionItemsAsync(
        collectionId,
        normalized,
      );

    await this.collectionRepository.updateCollectionAsync({
      ...collection,
      updatedAt: this.clock.nowUtcIso(),
    });

    return {
      ok: true,
      statusCode: 200,
      items: savedItems,
    };
  }

  public async deleteCollectionAsync(
    actor: AppUser | null,
    collectionId: number,
  ): Promise<DeleteCollectionResult> {
    const auth = await this.policyService.authorizeAnyPermission(
      actor,
      ['collections.manage', 'content.manage'],
      ADMIN_COLLECTIONS_ROUTE,
    );
    if (!auth.allowed) {
      return { ok: false, statusCode: auth.statusCode as 403 | 404 };
    }

    const existing =
      await this.collectionRepository.getCollectionByIdAsync(collectionId);
    if (!existing) {
      return { ok: false, statusCode: 404 };
    }

    await this.collectionRepository.deleteItemsByCollectionIdAsync(collectionId);
    await this.collectionRepository.deleteProgressByCollectionIdAsync(
      collectionId,
    );
    await this.collectionRepository.deleteCollectionAsync(collectionId);

    this.logger.info('COLLECTION_DELETED', {
      collectionId,
      slug: existing.slug,
      actorId: actor?.id ?? null,
    });

    return { ok: true, statusCode: 200 };
  }
}
