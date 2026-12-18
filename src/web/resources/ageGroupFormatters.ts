import {
  CANONICAL_AGE_GROUP_DEFS,
  normalizeToCanonicalAgeKey,
  type AgeGroup,
} from '../../core/domain/taxonomy';
import { formatNumber } from './formatters';
import { getActiveLanguage, t } from './i18n';

export function formatAgeGroupDisplayName(
  group: Pick<AgeGroup, 'name'> & { key?: AgeGroup['key'] | string },
): string {
  const canonicalKey = group.key ? normalizeToCanonicalAgeKey(group.key) : null;
  if (canonicalKey) {
    const def = CANONICAL_AGE_GROUP_DEFS.find((item) => item.key === canonicalKey);
    if (def) {
      if (getActiveLanguage() === 'en') {
        return def.defaultNameEn;
      }
      if (
        canonicalKey === 'youth' &&
        (group.name.trim() === 'جوان' ||
          group.name.trim() === 'بزرگسال' ||
          group.name.trim().startsWith('بزرگسال'))
      ) {
        return def.defaultNameFa;
      }
    }
  }
  return group.name;
}

export function formatAgeGroupRange(group: Pick<AgeGroup, 'minAge' | 'maxAge'>): string {
  if (group.maxAge === null) {
    return t('ageGroup.rangeOpenEnded', {
      min: formatNumber(group.minAge),
    });
  }
  return t('ageGroup.rangeBounded', {
    min: formatNumber(group.minAge),
    max: formatNumber(group.maxAge),
  });
}

export function formatAgeGroupWithRange(
  group: Pick<AgeGroup, 'name' | 'minAge' | 'maxAge'> & { key?: AgeGroup['key'] | string },
): string {
  return t('ageGroup.withRange', {
    name: formatAgeGroupDisplayName(group),
    range: formatAgeGroupRange(group),
  });
}
