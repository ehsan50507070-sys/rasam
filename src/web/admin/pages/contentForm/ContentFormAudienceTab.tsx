import { Globe } from 'lucide-react';
import type { AudienceLevel, TargetGender } from '../../../../core/domain/content';
import {
  getCanonicalDisplayAgeGroups,
  normalizeAgeGroupIdsToCanonical,
} from '../../../../core/domain/taxonomy';
import { Alert } from '../../../components/ui';
import { formatAgeGroupWithRange } from '../../../resources/ageGroupFormatters';
import type { ResourceKey } from '../../../resources/fa';
import { toPersianDigits } from '../../../resources/formatters';
import { t } from '../../../resources/i18n';
import type { ContentFormAudienceTabProps } from './types';

export function ContentFormAudienceTab({
  activeAgeGroups,
  ageGroupIds,
  onToggleAgeGroupId,
  targetGender,
  onTargetGenderChange,
  audienceLevel,
  onAudienceLevelChange,
  isInternational,
  onIsInternationalChange,
}: ContentFormAudienceTabProps) {
  const canonicalAgeGroups = getCanonicalDisplayAgeGroups(activeAgeGroups);
  const normalizedSelectedAgeIds = normalizeAgeGroupIdsToCanonical(ageGroupIds, activeAgeGroups);

  return (
    <section className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-6">
      <Alert variant="info" message={t('admin.content.audience.infoBanner')} />

      {/* Target Age Groups (Stage 43: 3 canonical groups) */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[var(--color-text)]">
            {t('admin.content.audience.title')}
          </h2>
          <span className="text-xs font-medium text-[var(--color-muted)] tabular-nums-strict">
            {normalizedSelectedAgeIds.length === 0
              ? t('admin.content.audience.allAgesSelected')
              : t('admin.content.audience.specificCountSelected', {
                  count: toPersianDigits(normalizedSelectedAgeIds.length),
                })}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
          {canonicalAgeGroups.map((group) => (
            <label
              key={group.id}
              className="flex items-center gap-2.5 p-3 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] text-sm text-[var(--color-text)] cursor-pointer select-none"
            >
              <input
                type="checkbox"
                checked={normalizedSelectedAgeIds.includes(group.id)}
                onChange={() => onToggleAgeGroupId(group.id)}
                className="w-4 h-4 accent-[var(--color-primary)] shrink-0"
              />
              <span>{formatAgeGroupWithRange(group)}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Stage 42: Target Gender, Audience Level & International Suitability */}
      <div className="pt-5 border-t border-[var(--color-border)] grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-2.5">
          <h3 className="text-sm font-bold text-[var(--color-text)]">
            {t('admin.content.field.targetGender')}
          </h3>
          <div
            role="radiogroup"
            aria-label={t('admin.content.field.targetGender')}
            className="grid grid-cols-3 gap-2"
          >
            {(
              [
                { value: 'all', labelKey: 'content.gender.all' },
                { value: 'male', labelKey: 'content.gender.male' },
                { value: 'female', labelKey: 'content.gender.female' },
              ] as ReadonlyArray<{ value: TargetGender; labelKey: ResourceKey }>
            ).map((option) => {
              const selected = targetGender === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => onTargetGenderChange(option.value)}
                  className={`min-h-[40px] px-3 py-2 text-xs sm:text-sm font-semibold rounded-[var(--radius-control)] border transition-colors ${
                    selected
                      ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                      : 'bg-[var(--color-surface-alt)] text-[var(--color-text)] border-[var(--color-border)] hover:border-[var(--color-border-strong)]'
                  }`}
                >
                  {t(option.labelKey)}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2.5">
          <h3 className="text-sm font-bold text-[var(--color-text)]">
            {t('admin.content.field.audienceLevel')}
          </h3>
          <div
            role="radiogroup"
            aria-label={t('admin.content.field.audienceLevel')}
            className="grid grid-cols-2 gap-2"
          >
            {(
              [
                { value: 'public', labelKey: 'content.audienceLevel.public' },
                { value: 'elite', labelKey: 'content.audienceLevel.elite' },
              ] as ReadonlyArray<{ value: AudienceLevel; labelKey: ResourceKey }>
            ).map((option) => {
              const selected = audienceLevel === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => onAudienceLevelChange(option.value)}
                  className={`min-h-[40px] px-3 py-2 text-xs sm:text-sm font-semibold rounded-[var(--radius-control)] border transition-colors ${
                    selected
                      ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                      : 'bg-[var(--color-surface-alt)] text-[var(--color-text)] border-[var(--color-border)] hover:border-[var(--color-border-strong)]'
                  }`}
                >
                  {t(option.labelKey)}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="pt-2">
        <label className="flex items-start gap-3 p-3.5 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={isInternational}
            onChange={(e) => onIsInternationalChange(e.target.checked)}
            className="w-4 h-4 mt-0.5 accent-[var(--color-primary)] shrink-0"
          />
          <div className="space-y-0.5">
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--color-text)]">
              <Globe className="w-4 h-4 text-[var(--color-primary)] shrink-0" aria-hidden="true" />
              <span>{t('admin.content.field.isInternational')}</span>
            </span>
            <p className="text-xs text-[var(--color-muted)]">
              {t('admin.content.field.isInternationalHint')}
            </p>
          </div>
        </label>
      </div>
    </section>
  );
}

export default ContentFormAudienceTab;
