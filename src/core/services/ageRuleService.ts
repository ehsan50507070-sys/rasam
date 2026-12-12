import {
  expandAgeGroupIdsWithLegacyAlias,
  normalizeToCanonicalAgeKey,
  type AgeGroup,
  type CanonicalAgeGroupKey,
} from '../domain/taxonomy';

export interface AgeFilterableItem<T> {
  item: T;
  ageGroupIds: readonly number[];
  publishedAt: string | null;
  createdAt?: string;
  id?: number;
}

export type AgePriorityGroup = 1 | 2 | 3;

export interface AgePrioritizedEntry<T> {
  item: T;
  ageGroupIds: readonly number[];
  priorityGroup: AgePriorityGroup;
  isExplicitTarget: boolean;
  isUniversal: boolean;
}

function parseTimestampMs(iso: string | null | undefined): number {
  if (!iso) {
    return 0;
  }
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
}

function compareNewestFirst<T>(a: AgeFilterableItem<T>, b: AgeFilterableItem<T>): number {
  const pubDiff = parseTimestampMs(b.publishedAt) - parseTimestampMs(a.publishedAt);
  if (pubDiff !== 0) {
    return pubDiff;
  }

  const createdDiff = parseTimestampMs(b.createdAt) - parseTimestampMs(a.createdAt);
  if (createdDiff !== 0) {
    return createdDiff;
  }

  return (b.id ?? 0) - (a.id ?? 0);
}

/**
 * Hard filter for 'child' age group (Section 3.2):
 * Allowed iff content has no specific ageGroupIds ([] = all ages)
 * OR explicitly includes the child ageGroup id.
 * Other age groups never hide content.
 */
export function isContentAllowedForAgeGroup(
  contentAgeGroupIds: readonly number[],
  activeAgeGroup: AgeGroup | null,
): boolean {
  if (!activeAgeGroup || activeAgeGroup.key !== 'child') {
    return true;
  }

  return (
    contentAgeGroupIds.length === 0 || contentAgeGroupIds.includes(activeAgeGroup.id)
  );
}

/**
 * Full Section 3.2 filtering & prioritization returning items along with
 * their computed priority group (1 = explicit target, 2 = all ages [], 3 = others).
 */
export function applyAgeGroupRulesWithMeta<T>(
  entries: readonly AgeFilterableItem<T>[],
  activeAgeGroup: AgeGroup | null,
): AgePrioritizedEntry<T>[] {
  if (!activeAgeGroup) {
    return [...entries]
      .sort(compareNewestFirst)
      .map((entry) => ({
        item: entry.item,
        ageGroupIds: [...entry.ageGroupIds],
        priorityGroup: entry.ageGroupIds.length === 0 ? 2 : 3,
        isExplicitTarget: false,
        isUniversal: entry.ageGroupIds.length === 0,
      }));
  }

  // Hard filter for 'child'
  if (activeAgeGroup.key === 'child') {
    const allowed = entries.filter((entry) =>
      isContentAllowedForAgeGroup(entry.ageGroupIds, activeAgeGroup),
    );

    const group1: AgeFilterableItem<T>[] = [];
    const group2: AgeFilterableItem<T>[] = [];

    for (const entry of allowed) {
      if (entry.ageGroupIds.includes(activeAgeGroup.id)) {
        group1.push(entry);
      } else {
        group2.push(entry);
      }
    }

    group1.sort(compareNewestFirst);
    group2.sort(compareNewestFirst);

    return [
      ...group1.map((entry) => ({
        item: entry.item,
        ageGroupIds: [...entry.ageGroupIds],
        priorityGroup: 1 as const,
        isExplicitTarget: true,
        isUniversal: false,
      })),
      ...group2.map((entry) => ({
        item: entry.item,
        ageGroupIds: [...entry.ageGroupIds],
        priorityGroup: 2 as const,
        isExplicitTarget: false,
        isUniversal: true,
      })),
    ];
  }

  // Soft 3-tier prioritization for teen / youth / adult
  const group1Explicit: AgeFilterableItem<T>[] = [];
  const group2Universal: AgeFilterableItem<T>[] = [];
  const group3Other: AgeFilterableItem<T>[] = [];

  for (const entry of entries) {
    if (entry.ageGroupIds.includes(activeAgeGroup.id)) {
      group1Explicit.push(entry);
    } else if (entry.ageGroupIds.length === 0) {
      group2Universal.push(entry);
    } else {
      group3Other.push(entry);
    }
  }

  group1Explicit.sort(compareNewestFirst);
  group2Universal.sort(compareNewestFirst);
  group3Other.sort(compareNewestFirst);

  return [
    ...group1Explicit.map((entry) => ({
      item: entry.item,
      ageGroupIds: [...entry.ageGroupIds],
      priorityGroup: 1 as const,
      isExplicitTarget: true,
      isUniversal: false,
    })),
    ...group2Universal.map((entry) => ({
      item: entry.item,
      ageGroupIds: [...entry.ageGroupIds],
      priorityGroup: 2 as const,
      isExplicitTarget: false,
      isUniversal: true,
    })),
    ...group3Other.map((entry) => ({
      item: entry.item,
      ageGroupIds: [...entry.ageGroupIds],
      priorityGroup: 3 as const,
      isExplicitTarget: false,
      isUniversal: false,
    })),
  ];
}

export function applyAgeGroupRules<T>(
  entries: readonly AgeFilterableItem<T>[],
  activeAgeGroup: AgeGroup | null,
): T[] {
  return applyAgeGroupRulesWithMeta(entries, activeAgeGroup).map((res) => res.item);
}

/**
 * Stage 43: Maps a content item's ageGroupIds to deduplicated canonical age group keys
 * (mapping legacy 'adult' -> 'youth').
 */
export function getCanonicalAgeKeysForContent(
  ageGroupIds: readonly number[],
  allGroups: readonly AgeGroup[],
): CanonicalAgeGroupKey[] {
  if (ageGroupIds.length === 0) {
    return [];
  }
  const byId = new Map<number, AgeGroup>(allGroups.map((g) => [g.id, g]));
  const seen = new Set<CanonicalAgeGroupKey>();
  const out: CanonicalAgeGroupKey[] = [];
  for (const id of ageGroupIds) {
    const group = byId.get(id);
    const canonical = normalizeToCanonicalAgeKey(group?.key);
    if (canonical && !seen.has(canonical)) {
      seen.add(canonical);
      out.push(canonical);
    }
  }
  return out;
}

/**
 * Stage 43: Returns true iff a content item targets EXCLUSIVELY a single canonical age group
 * and that canonical age group is among the selected targetAgeGroupIds.
 * Shared content (targeting 2+ canonical age groups) or universal content ([]) returns false.
 */
export function isExclusiveAgeGroupTarget(
  contentAgeGroupIds: readonly number[],
  targetAgeGroupIds: readonly number[],
  allGroups: readonly AgeGroup[],
): boolean {
  if (targetAgeGroupIds.length === 0) {
    return false;
  }
  const contentCanonicalKeys = getCanonicalAgeKeysForContent(contentAgeGroupIds, allGroups);
  if (contentCanonicalKeys.length !== 1) {
    return false;
  }
  const targetCanonicalKeys = new Set<CanonicalAgeGroupKey>(
    getCanonicalAgeKeysForContent(targetAgeGroupIds, allGroups),
  );
  return targetCanonicalKeys.has(contentCanonicalKeys[0]);
}

export interface StrictAgePrioritizedEntry<T> {
  item: T;
  ageGroupIds: number[];
  isExclusiveTarget: boolean;
}

/**
 * Stage 43 strict age checkbox filter & exclusive-over-shared prioritizer:
 * - Zero-leak rule: when selectedAgeGroupIds is non-empty, ONLY items explicitly targeting
 *   at least one selected canonical age group (with legacy adult<->youth alias) are returned.
 *   Never backfills from other age groups or universal items when matches are scarce or zero.
 * - Exclusive-over-shared priority: items targeting EXCLUSIVELY a single canonical age group
 *   rank strictly ahead of shared items targeting multiple canonical age groups.
 */
export function applyStrictAgeFilterAndPrioritize<T>(
  entries: readonly AgeFilterableItem<T>[],
  selectedAgeGroupIds: readonly number[],
  allGroups: readonly AgeGroup[],
): StrictAgePrioritizedEntry<T>[] {
  if (selectedAgeGroupIds.length === 0) {
    return [...entries].sort(compareNewestFirst).map((entry) => ({
      item: entry.item,
      ageGroupIds: [...entry.ageGroupIds],
      isExclusiveTarget: false,
    }));
  }

  const expandedSelected = new Set<number>(
    expandAgeGroupIdsWithLegacyAlias(selectedAgeGroupIds, allGroups),
  );

  const matchedExclusive: AgeFilterableItem<T>[] = [];
  const matchedShared: AgeFilterableItem<T>[] = [];

  for (const entry of entries) {
    const matchesSelected = entry.ageGroupIds.some((id) => expandedSelected.has(id));
    if (!matchesSelected) {
      continue;
    }
    if (isExclusiveAgeGroupTarget(entry.ageGroupIds, selectedAgeGroupIds, allGroups)) {
      matchedExclusive.push(entry);
    } else {
      matchedShared.push(entry);
    }
  }

  matchedExclusive.sort(compareNewestFirst);
  matchedShared.sort(compareNewestFirst);

  return [
    ...matchedExclusive.map((entry) => ({
      item: entry.item,
      ageGroupIds: [...entry.ageGroupIds],
      isExclusiveTarget: true,
    })),
    ...matchedShared.map((entry) => ({
      item: entry.item,
      ageGroupIds: [...entry.ageGroupIds],
      isExclusiveTarget: false,
    })),
  ];
}

/**
 * Stage 43b: Single source of truth for canonical age priority group (1 = explicit target
 * including legacy adult<->youth alias, 2 = universal [], 3 = other age groups).
 */
export function computeCanonicalAgePriorityGroup(
  contentAgeGroupIds: readonly number[],
  activeAgeGroup: AgeGroup | null,
  allGroups: readonly AgeGroup[] = [],
): AgePriorityGroup {
  if (!activeAgeGroup) {
    return contentAgeGroupIds.length === 0 ? 2 : 3;
  }
  const expanded = expandAgeGroupIdsWithLegacyAlias([activeAgeGroup.id], allGroups);
  if (contentAgeGroupIds.some((id) => expanded.includes(id))) {
    return 1;
  }
  if (contentAgeGroupIds.length === 0) {
    return 2;
  }
  return 3;
}

export interface PortalAgeMatchResult {
  allowed: boolean;
  priorityGroup: AgePriorityGroup;
  isExclusiveTarget: boolean;
}

/**
 * Stage 43b: Unified age-rule evaluator shared across HomePage, FilmsPortal,
 * BooksPortal, and GamesPortal.
 * - Supports canonical adult<->youth alias matching and exclusive-over-shared detection.
 * - When strictAgeFilter is true and activeAgeGroup is set, enforces strict zero-leak:
 *   only items explicitly targeting the active canonical age group are allowed.
 * - When strictAgeFilter is false/omitted, preserves legacy Stage 11/18/23/24/29 behavior
 *   (hard filter for child, soft priority for others) while still providing canonical priority
 *   and exclusive-over-shared ranking metadata.
 */
export function evaluatePortalAgeMatch(
  contentAgeGroupIds: readonly number[],
  activeAgeGroup: AgeGroup | null,
  allGroups: readonly AgeGroup[],
  options?: { strictAgeFilter?: boolean },
): PortalAgeMatchResult {
  const priorityGroup = computeCanonicalAgePriorityGroup(
    contentAgeGroupIds,
    activeAgeGroup,
    allGroups,
  );
  const isExclusiveTarget = activeAgeGroup
    ? isExclusiveAgeGroupTarget(contentAgeGroupIds, [activeAgeGroup.id], allGroups)
    : false;

  if (!activeAgeGroup) {
    return {
      allowed: true,
      priorityGroup,
      isExclusiveTarget: false,
    };
  }

  if (options?.strictAgeFilter) {
    return {
      allowed: priorityGroup === 1,
      priorityGroup,
      isExclusiveTarget,
    };
  }

  return {
    allowed: isContentAllowedForAgeGroup(contentAgeGroupIds, activeAgeGroup),
    priorityGroup,
    isExclusiveTarget,
  };
}

/**
 * Stage 43b: Canonical comparator placing lower priorityGroup first (1 < 2 < 3),
 * and strictly placing exclusive age targets ahead of shared targets within priorityGroup 1.
 */
export function compareCanonicalAgePriority(
  a: { priorityGroup: AgePriorityGroup; isExclusiveAgeMatch?: boolean },
  b: { priorityGroup: AgePriorityGroup; isExclusiveAgeMatch?: boolean },
): number {
  if (a.priorityGroup !== b.priorityGroup) {
    return a.priorityGroup - b.priorityGroup;
  }
  const exclA = a.isExclusiveAgeMatch ? 1 : 0;
  const exclB = b.isExclusiveAgeMatch ? 1 : 0;
  if (exclB !== exclA) {
    return exclB - exclA;
  }
  return 0;
}

