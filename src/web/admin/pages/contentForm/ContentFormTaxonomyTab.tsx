import { FormField } from '../../../components/ui';
import { t } from '../../../resources/i18n';
import type { ContentFormTaxonomyTabProps } from './types';

export function ContentFormTaxonomyTab({
  flattenedTopics,
  topicIds,
  onToggleTopicId,
  impactLevelId,
  onImpactLevelIdChange,
  impactLevelOptions,
  tagSearch,
  onTagSearchChange,
  filteredTags,
  tagIds,
  onToggleTagId,
  personSearch,
  onPersonSearchChange,
  filteredPersons,
  personIds,
  onTogglePersonId,
}: ContentFormTaxonomyTabProps) {
  return (
    <section className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Topics Tree */}
        <div className="space-y-3">
          <h2 className="text-sm font-bold text-[var(--color-text)]">
            {t('admin.content.taxonomy.topicsTitle')}
          </h2>
          {flattenedTopics.length === 0 ? (
            <p className="text-xs text-[var(--color-muted)]">
              {t('admin.content.taxonomy.topicsEmpty')}
            </p>
          ) : (
            <div className="max-h-72 overflow-y-auto p-3 rounded-[var(--radius-control)] border border-[var(--color-border)] space-y-2">
              {flattenedTopics.map(({ topic, depth }) => (
                <label
                  key={topic.id}
                  style={{ paddingRight: `${depth * 18}px` }}
                  className="flex items-center gap-2 text-sm text-[var(--color-text)] cursor-pointer select-none"
                >
                  <input
                    type="checkbox"
                    checked={topicIds.includes(topic.id)}
                    onChange={() => onToggleTopicId(topic.id)}
                    className="w-4 h-4 accent-[var(--color-primary)] shrink-0"
                  />
                  <span className={topic.isActive ? '' : 'opacity-60'}>
                    {topic.name}
                  </span>
                </label>
              ))}
            </div>
          )}
        </div>

        {/* Impact Level */}
        <div className="space-y-4">
          <FormField
            id="content-impact-level"
            label={t('admin.content.taxonomy.impactLevelTitle')}
            kind="select"
            value={impactLevelId}
            onChange={onImpactLevelIdChange}
            options={impactLevelOptions}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Tags Multi-Select */}
        <div className="space-y-2.5">
          <FormField
            id="content-tags-search"
            label={t('admin.content.taxonomy.tagsTitle')}
            type="search"
            value={tagSearch}
            onChange={onTagSearchChange}
            placeholder={t('admin.content.taxonomy.tagsSearchPlaceholder')}
          />
          <div className="max-h-56 overflow-y-auto p-3 rounded-[var(--radius-control)] border border-[var(--color-border)] flex flex-wrap gap-2">
            {filteredTags.map((tag) => {
              const checked = tagIds.includes(tag.id);
              return (
                <label
                  key={tag.id}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[var(--radius-tag)] border text-xs cursor-pointer select-none transition-colors ${
                    checked
                      ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                      : 'bg-[var(--color-surface-alt)] text-[var(--color-text)] border-[var(--color-border)]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleTagId(tag.id)}
                    className="sr-only"
                  />
                  <span>{tag.name}</span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Persons Multi-Select */}
        <div className="space-y-2.5">
          <FormField
            id="content-persons-search"
            label={t('admin.content.taxonomy.personsTitle')}
            type="search"
            value={personSearch}
            onChange={onPersonSearchChange}
            placeholder={t('admin.content.taxonomy.personsSearchPlaceholder')}
          />
          <div className="max-h-56 overflow-y-auto p-3 rounded-[var(--radius-control)] border border-[var(--color-border)] space-y-2">
            {filteredPersons.map((person) => (
              <label
                key={person.id}
                className="flex items-center gap-2 text-sm text-[var(--color-text)] cursor-pointer select-none"
              >
                <input
                  type="checkbox"
                  checked={personIds.includes(person.id)}
                  onChange={() => onTogglePersonId(person.id)}
                  className="w-4 h-4 accent-[var(--color-primary)] shrink-0"
                />
                <span>{person.name}</span>
              </label>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export default ContentFormTaxonomyTab;
