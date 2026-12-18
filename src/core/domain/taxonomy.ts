import type { ThemeKey } from '../services/themeService';

export type AgeGroupKey = 'child' | 'teen' | 'youth' | 'adult';

/** Stage 43 unified 3 canonical age group keys */
export type CanonicalAgeGroupKey = 'child' | 'teen' | 'youth';

export const CANONICAL_AGE_GROUP_KEYS: readonly CanonicalAgeGroupKey[] = [
  'child',
  'teen',
  'youth',
] as const;

export interface CanonicalAgeGroupDefinition {
  readonly key: CanonicalAgeGroupKey;
  readonly defaultNameFa: string;
  readonly defaultNameEn: string;
  readonly minAge: number;
  readonly maxAge: number | null;
  readonly sortOrder: number;
}

/**
 * Stage 43 canonical 3-group age structure:
 * - child: 4–9
 * - teen: 10–15
 * - youth: 16+ (includes legacy adult group)
 */
export const CANONICAL_AGE_GROUP_DEFS: readonly CanonicalAgeGroupDefinition[] = [
  {
    key: 'child',
    defaultNameFa: 'کودک',
    defaultNameEn: 'Child',
    minAge: 4,
    maxAge: 9,
    sortOrder: 1,
  },
  {
    key: 'teen',
    defaultNameFa: 'نوجوان',
    defaultNameEn: 'Teen',
    minAge: 10,
    maxAge: 15,
    sortOrder: 2,
  },
  {
    key: 'youth',
    defaultNameFa: 'جوان و بزرگسال',
    defaultNameEn: 'Youth & Adult',
    minAge: 16,
    maxAge: null,
    sortOrder: 3,
  },
] as const;

export interface AgeGroup {
  id: number;
  key: AgeGroupKey;
  name: string;
  minAge: number;
  maxAge: number | null;
  themeKey: ThemeKey;
  sortOrder: number;
  isActive: boolean;
}

/**
 * Normalizes any AgeGroupKey (including legacy 'adult') into one of the 3 canonical keys.
 */
export function normalizeToCanonicalAgeKey(
  key: AgeGroupKey | string | null | undefined,
): CanonicalAgeGroupKey | null {
  if (!key) {
    return null;
  }
  const normalized = String(key).trim().toLowerCase();
  if (normalized === 'child') {
    return 'child';
  }
  if (normalized === 'teen') {
    return 'teen';
  }
  if (normalized === 'youth' || normalized === 'adult') {
    return 'youth';
  }
  return null;
}

/**
 * Projects stored AgeGroup records (which may still contain a legacy 'adult' row for
 * backward compatibility) into the 3 canonical UI age groups (4–9, 10–15, 16+).
 */
export function getCanonicalDisplayAgeGroups(ageGroups: readonly AgeGroup[]): AgeGroup[] {
  const byKey = new Map<AgeGroupKey, AgeGroup>();
  for (const group of ageGroups) {
    if (!byKey.has(group.key)) {
      byKey.set(group.key, group);
    }
  }

  const out: AgeGroup[] = [];
  for (const def of CANONICAL_AGE_GROUP_DEFS) {
    const source =
      byKey.get(def.key) ?? (def.key === 'youth' ? byKey.get('adult') : undefined);
    if (!source) {
      continue;
    }
    const trimmedSourceName = source.name.trim();
    const shouldNormalizeYouthLabel =
      def.key === 'youth' &&
      (source.key === 'adult' ||
        trimmedSourceName === 'جوان' ||
        trimmedSourceName === 'بزرگسال' ||
        trimmedSourceName.startsWith('بزرگسال'));
    out.push({
      ...source,
      key: def.key,
      name: shouldNormalizeYouthLabel ? def.defaultNameFa : source.name,
      minAge: def.minAge,
      maxAge: def.maxAge,
      sortOrder: def.sortOrder,
    });
  }
  return out;
}

/**
 * Resolves any AgeGroup (including legacy 'adult') to its canonical display AgeGroup.
 */
export function resolveCanonicalAgeGroup(
  group: AgeGroup | null | undefined,
  allGroups: readonly AgeGroup[],
): AgeGroup | null {
  if (!group) {
    return null;
  }
  const canonicalKey = normalizeToCanonicalAgeKey(group.key);
  if (!canonicalKey) {
    return null;
  }
  const canonicalList = getCanonicalDisplayAgeGroups(allGroups);
  return canonicalList.find((g) => g.key === canonicalKey) ?? null;
}

/**
 * Expands selected AgeGroup IDs so selecting 'youth' also matches legacy 'adult' links
 * (and vice versa), ensuring zero content loss after unification.
 */
export function expandAgeGroupIdsWithLegacyAlias(
  selectedIds: readonly number[],
  allGroups: readonly AgeGroup[],
): number[] {
  if (selectedIds.length === 0) {
    return [];
  }
  const youthGroup = allGroups.find((g) => g.key === 'youth');
  const adultGroup = allGroups.find((g) => g.key === 'adult');
  const out = new Set<number>(selectedIds);

  if (youthGroup && adultGroup) {
    if (out.has(youthGroup.id) || out.has(adultGroup.id)) {
      out.add(youthGroup.id);
      out.add(adultGroup.id);
    }
  }

  return Array.from(out);
}

/**
 * Normalizes an array of AgeGroup IDs by mapping legacy 'adult' ID to canonical 'youth' ID
 * and deduplicating.
 */
export function normalizeAgeGroupIdsToCanonical(
  ids: readonly number[],
  allGroups: readonly AgeGroup[],
): number[] {
  if (ids.length === 0) {
    return [];
  }
  const youthGroup = allGroups.find((g) => g.key === 'youth');
  const adultGroup = allGroups.find((g) => g.key === 'adult');
  const seen = new Set<number>();
  const out: number[] = [];

  for (const id of ids) {
    const mapped =
      adultGroup && youthGroup && id === adultGroup.id ? youthGroup.id : id;
    if (!seen.has(mapped)) {
      seen.add(mapped);
      out.push(mapped);
    }
  }
  return out;
}

export interface Topic {
  id: number;
  parentId: number | null;
  name: string;
  slug: string;
  icon: string | null;
  sortOrder: number;
  isActive: boolean;
}

export interface Tag {
  id: number;
  name: string;
  slug: string;
}

export interface Person {
  id: number;
  name: string;
  slug: string;
  /** Maximum 1000 characters */
  bio: string;
  photoKey: string | null;
}

export interface ImpactLevel {
  id: number;
  name: string;
  sortOrder: number;
}
