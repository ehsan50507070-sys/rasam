import { Alert } from '../../../components/ui';
import { formatAgeGroupWithRange } from '../../../resources/ageGroupFormatters';
import { toPersianDigits } from '../../../resources/formatters';
import { t } from '../../../resources/i18n';
import type { ContentFormAudienceTabProps } from './types';

export function ContentFormAudienceTab({
  activeAgeGroups,
  ageGroupIds,
  onToggleAgeGroupId,
}: ContentFormAudienceTabProps) {
  return (
    <section className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-5">
      <Alert variant="info" message={t('admin.content.audience.infoBanner')} />

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[var(--color-text)]">
            {t('admin.content.audience.title')}
          </h2>
          <span className="text-xs font-medium text-[var(--color-muted)] tabular-nums-strict">
            {ageGroupIds.length === 0
              ? t('admin.content.audience.allAgesSelected')
              : t('admin.content.audience.specificCountSelected', {
                  count: toPersianDigits(ageGroupIds.length),
                })}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          {activeAgeGroups.map((group) => (
            <label
              key={group.id}
              className="flex items-center gap-2.5 p-3 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] text-sm text-[var(--color-text)] cursor-pointer select-none"
            >
              <input
                type="checkbox"
                checked={ageGroupIds.includes(group.id)}
                onChange={() => onToggleAgeGroupId(group.id)}
                className="w-4 h-4 accent-[var(--color-primary)] shrink-0"
              />
              <span>{formatAgeGroupWithRange(group)}</span>
            </label>
          ))}
        </div>
      </div>
    </section>
  );
}

export default ContentFormAudienceTab;
