import type { IAdminRepository } from '../abstractions/adminRepository';
import type { IClock } from '../abstractions/IClock';
import type { IContentRepository } from '../abstractions/contentRepository';
import type { ILayoutRepository } from '../abstractions/layoutRepository';
import type { IContentSubtitleRepository } from '../abstractions/subtitleRepository';
import type { ITaxonomyRepository } from '../abstractions/taxonomyRepository';
import type { IViewEventRepository } from '../abstractions/viewTracker';
import type { IPersonalizationService } from '../abstractions/personalizationService';
import type { AppUser } from '../domain/auth';
import type { ContentSubtitle } from '../domain/subtitles';
import {
  ContentFileKind,
  ContentStatus,
  type ContentAgeGroup,
  type ContentItem,
  type ContentPerson,
  isContentSoftDeleted,
  type ContentTag,
  type ContentTopic,
} from '../domain/content';
import {
  DEFAULT_HOME_ITEMS_PER_SHELF,
  type HeroSlide,
  type HomeShelf,
} from '../domain/layout';
import type { SupportedLanguage } from '../domain/i18n';
import type { PersonalizationTopicScore } from '../domain/personalization';
import {
  expandAgeGroupIdsWithLegacyAlias,
  type AgeGroup,
  type Topic,
} from '../domain/taxonomy';
import {
  applyAgeGroupRulesWithMeta,
  compareCanonicalAgePriority,
  computeCanonicalAgePriorityGroup,
  evaluatePortalAgeMatch,
  type AgePriorityGroup,
} from './ageRuleService';
import {
  expandTopicIdsWithDescendants,
  type CatalogContentCardItem,
} from './contentCatalogService';
import { normalizeDigits } from './identifierService';
import {
  filterContentsForLanguageWithInternationalPriority,
  normalizeSupportedLanguage,
  type InternationalPriorityTier,
} from './localizationService';
import { normalizeLegacyDefaultHeroSlideTitle } from './settingsManagementService';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export interface HomePageServiceDependencies {
  layoutRepository: ILayoutRepository;
  contentRepository: IContentRepository;
  taxonomyRepository: ITaxonomyRepository;
  adminRepository: IAdminRepository;
  viewEventRepository: IViewEventRepository;
  clock: IClock;
  personalizationService?: IPersonalizationService;
  contentSubtitleRepository?: IContentSubtitleRepository;
}

export interface HomePageOptions {
  enablePersonalizedInStage20?: boolean;
  user?: AppUser | null;
  visitorId?: string | null;
  language?: SupportedLanguage;
  strictAgeFilter?: boolean;
}

export interface HomeShelfViewModel {
  shelf: HomeShelf;
  viewAllHref: string;
  items: CatalogContentCardItem[];
  trendingCountsByContentId?: Record<number, number>;
  personalizedTopics?: PersonalizationTopicScore[];
}

export interface HomePageData {
  slides: HeroSlide[];
  shelves: HomeShelfViewModel[];
  itemsPerShelf: number;
}

interface AllowedPublishedCandidate {
  item: ContentItem;
  topicIds: number[];
  tagIds: number[];
  personIds: number[];
  ageGroupIds: number[];
  primaryTopicName: string | null;
  priorityGroup: AgePriorityGroup;
  isExclusiveAgeMatch: boolean;
  internationalPriorityTier: InternationalPriorityTier;
}

function buildLinkMap<T extends { contentId: number }>(
  links: readonly T[],
  readTargetId: (link: T) => number,
): Map<number, number[]> {
  const map = new Map<number, number[]>();
  for (const link of links) {
    const targetId = readTargetId(link);
    const list = map.get(link.contentId);
    if (list) {
      list.push(targetId);
    } else {
      map.set(link.contentId, [targetId]);
    }
  }
  return map;
}

function parseTimestampMs(iso: string | null | undefined): number {
  if (!iso) {
    return 0;
  }
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
}

function sortWithAgeRules(
  candidates: readonly AllowedPublishedCandidate[],
  activeAgeGroup: AgeGroup | null,
  limit: number,
): CatalogContentCardItem[] {
  if (candidates.length === 0) {
    return [];
  }
  const prioritized = applyAgeGroupRulesWithMeta(
    candidates.map((c) => ({
      item: c,
      ageGroupIds: c.ageGroupIds,
      publishedAt: c.item.publishedAt,
      createdAt: c.item.createdAt,
      id: c.item.id,
    })),
    activeAgeGroup,
  );
  return prioritized
    .map((entry) => ({
      item: entry.item.item,
      topicIds: entry.item.topicIds,
      tagIds: entry.item.tagIds,
      personIds: entry.item.personIds,
      ageGroupIds: entry.item.ageGroupIds,
      primaryTopicName: entry.item.primaryTopicName,
      priorityGroup: entry.item.priorityGroup,
      isExclusiveAgeMatch: entry.item.isExclusiveAgeMatch,
      internationalPriorityTier: entry.item.internationalPriorityTier,
    }))
    .sort((a, b) => {
      // Stage 43b: Age priority group ALWAYS precedes international tier so non-matching
      // age items can never outrank matching age items in non-Persian UI modes.
      if (a.priorityGroup !== b.priorityGroup) {
        return a.priorityGroup - b.priorityGroup;
      }
      const tierDiff = (b.internationalPriorityTier ?? 0) - (a.internationalPriorityTier ?? 0);
      if (tierDiff !== 0) {
        return tierDiff;
      }
      const ageDiff = compareCanonicalAgePriority(a, b);
      if (ageDiff !== 0) {
        return ageDiff;
      }
      const pubDiff =
        parseTimestampMs(b.item.publishedAt) - parseTimestampMs(a.item.publishedAt);
      if (pubDiff !== 0) {
        return pubDiff;
      }
      const createdDiff =
        parseTimestampMs(b.item.createdAt) - parseTimestampMs(a.item.createdAt);
      if (createdDiff !== 0) {
        return createdDiff;
      }
      return b.item.id - a.item.id;
    })
    .slice(0, limit);
}

function resolveShelfViewAllHref(shelf: HomeShelf): string {
  switch (shelf.type) {
    case 'Trending':
      return '#/content?sort=most_viewed';
    case 'Latest':
      return '#/content?sort=latest';
    case 'ByTopic':
      return shelf.topicId !== null
        ? `#/content?topics=${shelf.topicId}`
        : '#/content';
    case 'Featured':
    case 'Personalized':
    default:
      return '#/content';
  }
}

export class HomePageService {
  private readonly layoutRepository: ILayoutRepository;
  private readonly contentRepository: IContentRepository;
  private readonly taxonomyRepository: ITaxonomyRepository;
  private readonly adminRepository: IAdminRepository;
  private readonly viewEventRepository: IViewEventRepository;
  private readonly clock: IClock;
  private readonly personalizationService?: IPersonalizationService;
  private readonly contentSubtitleRepository?: IContentSubtitleRepository;

  constructor(deps: HomePageServiceDependencies) {
    this.layoutRepository = deps.layoutRepository;
    this.contentRepository = deps.contentRepository;
    this.taxonomyRepository = deps.taxonomyRepository;
    this.adminRepository = deps.adminRepository;
    this.viewEventRepository = deps.viewEventRepository;
    this.clock = deps.clock;
    this.personalizationService = deps.personalizationService;
    this.contentSubtitleRepository = deps.contentSubtitleRepository;
  }

  public async getItemsPerShelfAsync(): Promise<number> {
    const setting = await this.adminRepository.getSiteSettingByKey('Home.ItemsPerShelf');
    if (!setting) {
      return DEFAULT_HOME_ITEMS_PER_SHELF;
    }
    const normalized = normalizeDigits(setting.value).trim();
    if (!/^\d+$/.test(normalized)) {
      return DEFAULT_HOME_ITEMS_PER_SHELF;
    }
    const parsed = Number.parseInt(normalized, 10);
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 100) {
      return parsed;
    }
    return DEFAULT_HOME_ITEMS_PER_SHELF;
  }

  public async getHomePageDataAsync(
    activeAgeGroup: AgeGroup | null,
    options?: HomePageOptions,
  ): Promise<HomePageData> {
    const [
      allSlides,
      allShelves,
      itemsPerShelf,
      allItems,
      topics,
      allAgeGroups,
      contentTopics,
      contentTags,
      contentPersons,
      contentAgeGroups,
      allFiles,
      allViewEvents,
      allSubtitles,
    ] = await Promise.all([
      this.layoutRepository.getAllHeroSlides(),
      this.layoutRepository.getAllHomeShelves(),
      this.getItemsPerShelfAsync(),
      this.contentRepository.getAllContentItems(),
      this.taxonomyRepository.getAllTopics(),
      this.taxonomyRepository.getAllAgeGroups(),
      this.contentRepository.getAllContentTopics(),
      this.contentRepository.getAllContentTags(),
      this.contentRepository.getAllContentPersons(),
      this.contentRepository.getAllContentAgeGroups(),
      this.contentRepository.getAllFiles(),
      this.viewEventRepository.getAllViewEvents(),
      this.contentSubtitleRepository
        ? this.contentSubtitleRepository.getAllSubtitlesAsync()
        : Promise.resolve<ContentSubtitle[]>([]),
    ]);

    const expandedActiveAgeIds = activeAgeGroup
      ? expandAgeGroupIdsWithLegacyAlias([activeAgeGroup.id], allAgeGroups)
      : [];

    const slides = allSlides
      .filter((slide) => {
        if (!slide.isActive) {
          return false;
        }
        if (slide.ageGroupId === null) {
          return true;
        }
        return activeAgeGroup !== null && expandedActiveAgeIds.includes(slide.ageGroupId);
      })
      .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
      .map((slide) => {
        const normalizedTitle = normalizeLegacyDefaultHeroSlideTitle(slide.title);
        return normalizedTitle === slide.title ? slide : { ...slide, title: normalizedTitle };
      });

    const visibleShelves = allShelves
      .filter((shelf) => shelf.isVisible)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);

    const topicsByContent = buildLinkMap(contentTopics, (l: ContentTopic) => l.topicId);
    const tagsByContent = buildLinkMap(contentTags, (l: ContentTag) => l.tagId);
    const personsByContent = buildLinkMap(contentPersons, (l: ContentPerson) => l.personId);
    const ageGroupsByContent = buildLinkMap(contentAgeGroups, (l: ContentAgeGroup) => l.ageGroupId);
    const topicNameById = new Map<number, string>(topics.map((topic) => [topic.id, topic.name]));

    const subtitleLangsByContent = new Map<number, Set<string>>();
    const addSubtitleLang = (contentId: number, rawLang: string | null | undefined) => {
      if (!rawLang) return;
      const normLang = rawLang.trim().toLowerCase();
      if (!normLang) return;
      const primary = normLang.split(/[-_]/)[0] ?? normLang;
      let set = subtitleLangsByContent.get(contentId);
      if (!set) {
        set = new Set<string>();
        subtitleLangsByContent.set(contentId, set);
      }
      set.add(normLang);
      if (primary) {
        set.add(primary);
      }
    };
    for (const file of allFiles) {
      if (file.kind === ContentFileKind.Subtitle) {
        addSubtitleLang(file.contentId, file.subtitleLang);
      }
    }
    for (const sub of allSubtitles) {
      addSubtitleLang(sub.contentId, sub.languageCode);
    }

    const rawAllowedCandidates: AllowedPublishedCandidate[] = [];
    for (const item of allItems) {
      if (item.status !== ContentStatus.Published || isContentSoftDeleted(item)) {
        continue;
      }
      const ageGroupIds = ageGroupsByContent.get(item.id) ?? [];
      const ageMatch = evaluatePortalAgeMatch(ageGroupIds, activeAgeGroup, allAgeGroups, {
        strictAgeFilter: options?.strictAgeFilter,
      });
      if (!ageMatch.allowed) {
        continue;
      }
      const topicIds = topicsByContent.get(item.id) ?? [];
      rawAllowedCandidates.push({
        item,
        topicIds,
        tagIds: tagsByContent.get(item.id) ?? [],
        personIds: personsByContent.get(item.id) ?? [],
        ageGroupIds,
        primaryTopicName: topicIds.length > 0 ? (topicNameById.get(topicIds[0]) ?? null) : null,
        priorityGroup: ageMatch.priorityGroup,
        isExclusiveAgeMatch: ageMatch.isExclusiveTarget,
        internationalPriorityTier: 0,
      });
    }

    const activeLanguage = normalizeSupportedLanguage(options?.language);
    const { items: allowedLanguageItems, tierByContentId } =
      filterContentsForLanguageWithInternationalPriority(
        rawAllowedCandidates.map((c) => c.item),
        activeLanguage,
        subtitleLangsByContent,
      );
    const allowedLanguageIdSet = new Set<number>(allowedLanguageItems.map((i) => i.id));
    const allowedCandidates = rawAllowedCandidates
      .filter((c) => allowedLanguageIdSet.has(c.item.id))
      .map((c) => ({
        ...c,
        internationalPriorityTier: tierByContentId.get(c.item.id) ?? 0,
      }));

    const nowMs = this.clock.now().getTime();
    const cutoffMs = nowMs - SEVEN_DAYS_MS;
    const countedViews7dByContentId = new Map<number, number>();
    for (const event of allViewEvents) {
      if (!event.isCounted) {
        continue;
      }
      const occurredMs = Date.parse(event.occurredAt);
      if (Number.isNaN(occurredMs) || occurredMs < cutoffMs || occurredMs > nowMs) {
        continue;
      }
      countedViews7dByContentId.set(
        event.contentId,
        (countedViews7dByContentId.get(event.contentId) ?? 0) + 1,
      );
    }

    const shelfViewModels: HomeShelfViewModel[] = [];

    for (const shelf of visibleShelves) {
      if (shelf.type === 'Personalized') {
        if (!this.personalizationService) {
          continue;
        }
        const personalizedResult =
          await this.personalizationService.getPersonalizedRecommendationsAsync({
            user: options?.user ?? null,
            activeAgeGroup,
            visitorId: options?.visitorId ?? null,
            limit: itemsPerShelf,
          });
        if (personalizedResult.isVisible && personalizedResult.items.length > 0) {
          const mappedItems: CatalogContentCardItem[] = personalizedResult.items.map(
            (entry) => ({
              item: entry.item,
              topicIds: entry.topicIds,
              tagIds: entry.tagIds,
              personIds: entry.personIds,
              ageGroupIds: entry.ageGroupIds,
              primaryTopicName: entry.primaryTopicName,
              priorityGroup: computeCanonicalAgePriorityGroup(
                entry.ageGroupIds,
                activeAgeGroup,
                allAgeGroups,
              ),
            }),
          );
          const topTopicId = personalizedResult.topTopics[0]?.rootTopicId;
          shelfViewModels.push({
            shelf,
            viewAllHref:
              typeof topTopicId === 'number'
                ? `#/content?topics=${topTopicId}`
                : '#/content',
            items: mappedItems,
            personalizedTopics: personalizedResult.topTopics,
          });
        }
        continue;
      }

      if (shelf.type === 'Latest') {
        const items = sortWithAgeRules(allowedCandidates, activeAgeGroup, itemsPerShelf);
        if (items.length > 0) {
          shelfViewModels.push({
            shelf,
            viewAllHref: resolveShelfViewAllHref(shelf),
            items,
          });
        }
        continue;
      }

      if (shelf.type === 'Featured') {
        const featuredCandidates = allowedCandidates.filter((c) => c.item.isFeatured);
        const items = sortWithAgeRules(featuredCandidates, activeAgeGroup, itemsPerShelf);
        if (items.length > 0) {
          shelfViewModels.push({
            shelf,
            viewAllHref: resolveShelfViewAllHref(shelf),
            items,
          });
        }
        continue;
      }

      if (shelf.type === 'ByTopic') {
        if (shelf.topicId === null) {
          continue;
        }
        const expandedSet = new Set<number>(
          expandTopicIdsWithDescendants([shelf.topicId], topics as readonly Topic[]),
        );
        if (expandedSet.size === 0) {
          continue;
        }
        const topicCandidates = allowedCandidates.filter((c) =>
          c.topicIds.some((tid) => expandedSet.has(tid)),
        );
        const items = sortWithAgeRules(topicCandidates, activeAgeGroup, itemsPerShelf);
        if (items.length > 0) {
          shelfViewModels.push({
            shelf,
            viewAllHref: resolveShelfViewAllHref(shelf),
            items,
          });
        }
        continue;
      }

      if (shelf.type === 'Trending') {
        const trendingScored = allowedCandidates
          .map((c) => ({
            candidate: c,
            views7d: countedViews7dByContentId.get(c.item.id) ?? 0,
          }))
          .filter((entry) => entry.views7d >= 1)
          .sort((a, b) => {
            if (b.views7d !== a.views7d) {
              return b.views7d - a.views7d;
            }
            const ageDiff = compareCanonicalAgePriority(a.candidate, b.candidate);
            if (ageDiff !== 0) {
              return ageDiff;
            }
            const pubDiff =
              parseTimestampMs(b.candidate.item.publishedAt) -
              parseTimestampMs(a.candidate.item.publishedAt);
            if (pubDiff !== 0) {
              return pubDiff;
            }
            const createdDiff =
              parseTimestampMs(b.candidate.item.createdAt) -
              parseTimestampMs(a.candidate.item.createdAt);
            if (createdDiff !== 0) {
              return createdDiff;
            }
            return b.candidate.item.id - a.candidate.item.id;
          })
          .slice(0, itemsPerShelf);

        if (trendingScored.length > 0) {
          const trendingCountsByContentId: Record<number, number> = {};
          const items: CatalogContentCardItem[] = trendingScored.map(({ candidate, views7d }) => {
            trendingCountsByContentId[candidate.item.id] = views7d;
            return {
              item: candidate.item,
              topicIds: candidate.topicIds,
              tagIds: candidate.tagIds,
              personIds: candidate.personIds,
              ageGroupIds: candidate.ageGroupIds,
              primaryTopicName: candidate.primaryTopicName,
              priorityGroup: candidate.priorityGroup,
            };
          });
          shelfViewModels.push({
            shelf,
            viewAllHref: resolveShelfViewAllHref(shelf),
            items,
            trendingCountsByContentId,
          });
        }
      }
    }

    return {
      slides,
      shelves: shelfViewModels,
      itemsPerShelf,
    };
  }
}
