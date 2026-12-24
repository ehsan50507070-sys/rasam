import { ExternalLink, Search, ShieldCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  CHANNEL_AGE_GROUP_KEYS,
  filterTrustedChannelsForAgeContext,
  normalizeChannelAgeGroups,
  type ChannelAgeGroupKey,
  type TrustedChannelItem,
} from '../../../core/services/extensionSettingsService';
import {
  OFFICIAL_CHANNEL_PLATFORMS,
  type OfficialChannelPlatform,
} from '../../../core/services/officialChannelsService';
import { useAge } from '../../context/AgeContext';
import { PlatformIcon } from '../PlatformIcon';
import { EmptyStateCard, Tag } from '../ui';
import type { ResourceKey } from '../../resources/fa';
import { t } from '../../resources/i18n';

export interface TrustedChannelsTabProps {
  channels: readonly TrustedChannelItem[];
  isLoading: boolean;
}

function getPlatformLabelKey(platform: OfficialChannelPlatform): ResourceKey {
  return `channels.platform.${platform}` as ResourceKey;
}

function getAgeBadgeLabelKey(ageKey: ChannelAgeGroupKey): ResourceKey {
  return `participation.age.${ageKey}` as ResourceKey;
}

export function TrustedChannelsTab({
  channels,
  isLoading,
}: TrustedChannelsTabProps) {
  const { effectiveAgeGroup } = useAge();
  const [platformFilter, setPlatformFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const isStrictChildMode =
    (effectiveAgeGroup?.key ?? '').trim().toLowerCase() === 'child';

  const ageSafeChannels = useMemo(
    () => filterTrustedChannelsForAgeContext(channels, effectiveAgeGroup?.key),
    [channels, effectiveAgeGroup?.key],
  );

  const availablePlatforms = useMemo(() => {
    const present = new Set(ageSafeChannels.map((c) => c.platform));
    return OFFICIAL_CHANNEL_PLATFORMS.filter((p) => present.has(p));
  }, [ageSafeChannels]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ageSafeChannels.filter((ch) => {
      if (platformFilter !== 'all' && ch.platform !== platformFilter) {
        return false;
      }
      if (!q) {
        return true;
      }
      const hay = `${ch.name} ${ch.topic} ${ch.description}`.toLowerCase();
      return hay.includes(q);
    });
  }, [ageSafeChannels, platformFilter, searchQuery]);

  return (
    <section className="space-y-5">
      <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[16px] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)] flex items-center gap-2">
            <ShieldCheck
              className="w-5 h-5 text-[var(--color-primary)] shrink-0"
              aria-hidden="true"
            />
            <span>{t('participation.trustedChannels.title')}</span>
          </h2>
          <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
            {t('participation.trustedChannels.subtitle')}
          </p>
          {isStrictChildMode && (
            <p className="text-xs font-medium text-[var(--color-primary)] pt-1">
              {t('participation.trustedChannels.childFilterNotice')}
            </p>
          )}
        </div>

        {ageSafeChannels.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-1">
            <div className="md:col-span-8 relative">
              <Search
                className="w-4 h-4 text-[var(--color-muted)] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t(
                  'participation.trustedChannels.searchPlaceholder',
                )}
                aria-label={t(
                  'participation.trustedChannels.searchPlaceholder',
                )}
                className="w-full min-h-[42px] ps-9 pe-3.5 py-2 rounded-[var(--radius-control)] bg-[var(--bg-surface-muted)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-subtle)] text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--brand-primary)]"
              />
            </div>

            <div className="md:col-span-4">
              <select
                value={platformFilter}
                onChange={(e) => setPlatformFilter(e.target.value)}
                aria-label={t('participation.suggestChannel.field.platform')}
                className="w-full min-h-[42px] px-3 py-2 rounded-[var(--radius-control)] bg-[var(--bg-surface-muted)] text-[var(--text-primary)] border border-[var(--border-subtle)] text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--brand-primary)]"
              >
                <option value="all">
                  {t('participation.trustedChannels.allPlatforms')}
                </option>
                {availablePlatforms.map((plat) => (
                  <option key={plat} value={plat}>
                    {t(getPlatformLabelKey(plat))}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-44 rounded-[var(--radius-card)] bg-[var(--color-surface)] border border-[var(--color-border)] animate-pulse"
            />
          ))}
        </div>
      ) : ageSafeChannels.length === 0 ? (
        <EmptyStateCard
          compact
          icon={<ShieldCheck aria-hidden="true" />}
          title={t('participation.trustedChannels.empty')}
        />
      ) : filtered.length === 0 ? (
        <EmptyStateCard
          compact
          icon={<Search aria-hidden="true" />}
          title={t('participation.trustedChannels.noMatches')}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((channel) => {
            const groups = normalizeChannelAgeGroups(channel);
            const coversAllAges =
              groups.length === CHANNEL_AGE_GROUP_KEYS.length;

            return (
              <article
                key={channel.id}
                className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[16px] shadow-[var(--shadow-card)] p-5 flex flex-col justify-between gap-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-9 h-9 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] flex items-center justify-center shrink-0 overflow-hidden">
                        <PlatformIcon
                          platform={channel.platform}
                          customIconDataUrl={channel.customIconDataUrl}
                          className="w-5 h-5 text-[var(--color-primary)]"
                        />
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-sm sm:text-base font-bold text-[var(--color-text)] truncate">
                          {channel.name}
                        </h3>
                        <span className="text-[11px] text-[var(--color-muted)]">
                          {t(getPlatformLabelKey(channel.platform))}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {channel.topic && (
                      <Tag label={channel.topic} variant="primary" />
                    )}
                    {coversAllAges ? (
                      <Tag
                        label={t('participation.trustedChannels.allAgesBadge')}
                        variant="neutral"
                      />
                    ) : (
                      groups.map((ageKey) => (
                        <Tag
                          key={ageKey}
                          label={t(getAgeBadgeLabelKey(ageKey))}
                          variant="neutral"
                        />
                      ))
                    )}
                  </div>

                  {channel.description && (
                    <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
                      {channel.description}
                    </p>
                  )}
                </div>

                <a
                  href={channel.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 min-h-[38px] px-3.5 py-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-xs sm:text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] transition-colors"
                >
                  <span>{t('participation.trustedChannels.openButton')}</span>
                  <ExternalLink
                    className="w-3.5 h-3.5 shrink-0"
                    aria-hidden="true"
                  />
                </a>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
