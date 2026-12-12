import {
  BookMarked,
  Calendar,
  Clock,
  FileCheck2,
  FolderTree,
  Globe,
  Languages,
  Mic,
  Sparkles,
  Tag as TagIcon,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  CONTENT_LANGUAGE_LABELS,
  type ContentItem,
  type ContentSource,
} from '../../core/domain/content';
import {
  getCanonicalDisplayAgeGroups,
  type AgeGroup,
  type ImpactLevel,
  type Person,
  type Tag,
  type Topic,
} from '../../core/domain/taxonomy';
import {
  formatDurationSeconds,
  normalizeAudienceLevel,
  normalizeImpactTier,
  normalizeTargetGender,
} from '../../core/services/contentIdentityService';
import { formatDate, formatNumber } from '../resources/formatters';
import { getActiveLanguage, t } from '../resources/i18n';
import { navigateToHash } from '../router/HashRouter';

export interface ContentIdentityCardProps {
  item: ContentItem;
  impactLevel: ImpactLevel | null;
  targetAgeGroups: readonly AgeGroup[];
  topics: readonly Topic[];
  topicBreadcrumbChain: readonly Topic[];
  tags: readonly Tag[];
  persons: readonly Person[];
  sources: readonly ContentSource[];
  filmReleaseYear?: number | null;
  filmRuntimeMinutes?: number | null;
}

export function ContentIdentityCard({
  item,
  impactLevel,
  targetAgeGroups,
  topics,
  topicBreadcrumbChain,
  tags,
  persons,
  sources,
  filmReleaseYear = null,
  filmRuntimeMinutes = null,
}: ContentIdentityCardProps) {
  const isFa = getActiveLanguage() === 'fa';
  const impactTier = normalizeImpactTier(item, impactLevel ? [impactLevel] : undefined);
  const isNab = impactTier === 'nab';
  const targetGender = normalizeTargetGender(item.targetGender);
  const audienceLevel = normalizeAudienceLevel(item.audienceLevel);
  const isInternational = Boolean(item.isInternational);
  const effectiveYear = item.productionYear ?? filmReleaseYear ?? null;
  const effectiveMinutes = item.readWatchMinutes ?? filmRuntimeMinutes ?? null;
  const formattedDuration =
    typeof item.durationSeconds === 'number' && item.durationSeconds > 0
      ? formatDurationSeconds(item.durationSeconds, isFa)
      : typeof effectiveMinutes === 'number' && effectiveMinutes > 0
        ? t('contentDetail.meta.duration', { minutes: formatNumber(effectiveMinutes) })
        : null;

  const publishedDateText =
    item.publishedDate && item.publishedDate.trim().length > 0
      ? item.publishedDate.trim()
      : formatDate(item.publishedAt ?? item.createdAt);

  const canonicalTargetAgeGroups = getCanonicalDisplayAgeGroups(targetAgeGroups);
  const ageTargetsDisplay =
    canonicalTargetAgeGroups.length > 0
      ? canonicalTargetAgeGroups.map((ag) => ag.name).join(t('homePreview.targetListSeparator'))
      : t('contentDetail.meta.allAges');

  const genderLabel =
    targetGender === 'male'
      ? t('content.gender.male')
      : targetGender === 'female'
        ? t('content.gender.female')
        : t('content.gender.all');

  const audienceLevelLabel =
    audienceLevel === 'elite'
      ? t('content.audienceLevel.elite')
      : t('content.audienceLevel.public');

  const languageCode = item.languageCode ?? 'fa';
  const languageLabel =
    (CONTENT_LANGUAGE_LABELS as Record<string, string>)[languageCode] ?? languageCode;

  const speakerDisplay =
    item.speakerName && item.speakerName.trim().length > 0
      ? item.speakerName.trim()
      : persons.length > 0
        ? persons.map((p) => p.name).join(t('homePreview.targetListSeparator'))
        : null;

  const categoryTreeDisplay =
    topicBreadcrumbChain.length > 0
      ? topicBreadcrumbChain.map((topic) => topic.name).join(' › ')
      : topics.length > 0
        ? topics.map((topic) => topic.name).join(t('homePreview.targetListSeparator'))
        : null;

  const rows: Array<{
    key: string;
    icon: typeof Users;
    label: string;
    value: string;
    highlight?: boolean;
  }> = [
    {
      key: 'ages',
      icon: Users,
      label: t('content.identity.ageGroups'),
      value: ageTargetsDisplay,
    },
    {
      key: 'gender',
      icon: UserCheck,
      label: t('content.identity.targetGender'),
      value: genderLabel,
    },
    {
      key: 'audienceLevel',
      icon: Sparkles,
      label: t('content.identity.audienceLevel'),
      value: audienceLevelLabel,
      highlight: audienceLevel === 'elite',
    },
    {
      key: 'international',
      icon: Globe,
      label: t('content.identity.international'),
      value: isInternational
        ? t('content.identity.internationalYes')
        : t('content.identity.internationalNo'),
      highlight: isInternational,
    },
    {
      key: 'publishedDate',
      icon: Calendar,
      label: t('content.identity.publishedDate'),
      value: publishedDateText,
    },
    {
      key: 'language',
      icon: Languages,
      label: t('content.identity.language'),
      value: languageLabel,
    },
  ];

  if (formattedDuration) {
    rows.push({
      key: 'duration',
      icon: Clock,
      label: t('content.identity.duration'),
      value: formattedDuration,
    });
  }

  if (effectiveYear !== null) {
    rows.push({
      key: 'productionYear',
      icon: Calendar,
      label: t('content.identity.productionYear'),
      value: formatNumber(effectiveYear),
    });
  }

  if (speakerDisplay) {
    rows.push({
      key: 'speaker',
      icon: Mic,
      label: t('content.identity.speaker'),
      value: speakerDisplay,
    });
  }

  if (item.reviewDueDate && item.reviewDueDate.trim().length > 0) {
    rows.push({
      key: 'reviewDueDate',
      icon: FileCheck2,
      label: t('content.identity.reviewDueDate'),
      value: item.reviewDueDate.trim(),
    });
  }

  if (sources.length > 0) {
    rows.push({
      key: 'sourcesCount',
      icon: BookMarked,
      label: t('content.identity.sourcesCount'),
      value: t('content.identity.sourcesCountValue', { count: formatNumber(sources.length) }),
    });
  }

  return (
    <section
      aria-labelledby="content-identity-heading"
      className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--color-border)]">
        <div className="space-y-0.5">
          <h2
            id="content-identity-heading"
            className="text-base sm:text-lg font-bold text-[var(--color-text)]"
          >
            {t('content.identity.title')}
          </h2>
          <p className="text-xs text-[var(--color-muted)]">{t('content.identity.subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold rounded-[var(--radius-control)] border ${
              isNab
                ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                : 'bg-[var(--color-surface-alt)] text-[var(--color-text)] border-[var(--color-border)]'
            }`}
          >
            {isNab && <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
            <span>
              {t('content.identity.impactLabel')}:{' '}
              {isNab ? t('content.impactTier.nab') : t('content.impactTier.normal')}
            </span>
          </span>

          {isInternational && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] text-[var(--color-primary)] border border-[var(--color-border-strong)]">
              <Globe className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t('ui.contentCard.internationalBadge')}</span>
            </span>
          )}
        </div>
      </div>

      <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs sm:text-sm tabular-nums-strict">
        {rows.map((row) => {
          const IconComponent = row.icon;
          return (
            <div
              key={row.key}
              className="flex items-start gap-2.5 p-3 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)]"
            >
              <IconComponent
                className="w-4 h-4 text-[var(--color-primary)] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="min-w-0 space-y-0.5">
                <dt className="text-[11px] font-medium text-[var(--color-muted)]">{row.label}</dt>
                <dd
                  className={`text-xs sm:text-sm font-semibold break-words ${
                    row.highlight ? 'text-[var(--color-primary)]' : 'text-[var(--color-text)]'
                  }`}
                >
                  {row.value}
                </dd>
              </div>
            </div>
          );
        })}
      </dl>

      {(categoryTreeDisplay || tags.length > 0) && (
        <div className="pt-3 border-t border-[var(--color-border)] space-y-2.5 text-xs">
          {categoryTreeDisplay && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--color-muted)]">
                <FolderTree className="w-3.5 h-3.5 text-[var(--color-primary)] shrink-0" aria-hidden="true" />
                <span>{t('content.identity.categoryTree')}:</span>
              </span>
              <span className="font-medium text-[var(--color-text)]">{categoryTreeDisplay}</span>
            </div>
          )}

          {tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--color-muted)] me-1">
                <TagIcon className="w-3.5 h-3.5 text-[var(--color-primary)] shrink-0" aria-hidden="true" />
                <span>{t('contentDetail.taxonomy.tagsTitle')}:</span>
              </span>
              {tags.map((tag) => (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => navigateToHash(`/content?tags=${tag.id}`)}
                  className="px-2.5 py-1 text-xs font-medium rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] text-[var(--color-text)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] transition-colors"
                >
                  {tag.name}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
