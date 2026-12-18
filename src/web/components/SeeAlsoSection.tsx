import { Layers } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { AgeGroup } from '../../core/domain/taxonomy';
import {
  normalizeAudienceLevel,
  normalizeImpactTier,
} from '../../core/services/contentIdentityService';
import type { SeeAlsoRecommendationItem } from '../../core/services/recommendationService';
import { useLocale } from '../context/LocaleContext';
import type { ResourceKey } from '../resources/fa';
import { t } from '../resources/i18n';
import { navigateToHash } from '../router/HashRouter';
import { appContainer } from '../services/appContainer';
import { ContentCard } from './ui';

export interface SeeAlsoSectionProps {
  currentContentId: number;
  activeAgeGroup: AgeGroup | null;
  selectedAgeGroupIds?: readonly number[];
}

export function SeeAlsoSection({
  currentContentId,
  activeAgeGroup,
  selectedAgeGroupIds,
}: SeeAlsoSectionProps) {
  const { language } = useLocale();
  const [items, setItems] = useState<SeeAlsoRecommendationItem[]>([]);
  const [thumbUrls, setThumbUrls] = useState<Record<number, string>>({});

  const selectedAgesKey = (selectedAgeGroupIds ?? []).join(',');

  useEffect(() => {
    let active = true;

    const loadRecommendations = async () => {
      await appContainer.ensureInitializedAtStartup();
      const recommended =
        await appContainer.recommendationService.getSeeAlsoRecommendationsAsync({
          currentContentId,
          activeAgeGroup,
          selectedAgeGroupIds,
          locale: language === 'en' ? 'en' : 'fa',
          limit: 6,
        });
      if (active) {
        setItems(recommended);
      }
    };

    void loadRecommendations();
    return () => {
      active = false;
    };
  }, [currentContentId, activeAgeGroup, selectedAgesKey, language]);

  const thumbSignature = useMemo(
    () => items.map((entry) => `${entry.item.id}:${entry.item.thumbnailKey ?? ''}`).join('|'),
    [items],
  );

  useEffect(() => {
    if (!thumbSignature || items.length === 0) {
      setThumbUrls({});
      return;
    }

    let active = true;
    const createdUrls: string[] = [];

    const loadThumbs = async () => {
      const next: Record<number, string> = {};
      await Promise.all(
        items.map(async (entry) => {
          if (!entry.item.thumbnailKey) {
            return;
          }
          const media = await appContainer.fileUploadService.openPublicMediaAsync(
            entry.item.thumbnailKey,
          );
          if (!active || !media.ok || !media.bytes || !media.metadata) {
            return;
          }
          const copy = new Uint8Array(media.bytes.byteLength);
          copy.set(media.bytes);
          const blob = new Blob([copy.buffer], { type: media.metadata.mimeType });
          const url = URL.createObjectURL(blob);
          createdUrls.push(url);
          next[entry.item.id] = url;
        }),
      );
      if (active) {
        setThumbUrls(next);
      }
    };

    void loadThumbs();
    return () => {
      active = false;
      for (const url of createdUrls) {
        URL.revokeObjectURL(url);
      }
    };
  }, [thumbSignature]);

  if (items.length === 0) {
    return null;
  }

  return (
    <section
      aria-label={t('recommendations.seeAlso.ariaLabel')}
      className="space-y-4 pt-3"
    >
      <div className="flex items-center gap-2.5">
        <Layers className="w-5 h-5 text-[var(--color-primary)] shrink-0" aria-hidden="true" />
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-[var(--color-text)]">
            {t('recommendations.seeAlso.title')}
          </h2>
          <p className="text-xs sm:text-sm text-[var(--color-muted)]">
            {t('recommendations.seeAlso.subtitle')}
          </p>
        </div>
      </div>

      {/* Mobile: smooth horizontal scroll rail; Desktop/Tablet: crisp responsive grid */}
      <div className="flex gap-4 overflow-x-auto snap-x snap-mandatory pb-2 rassam-shelf-rail sm:grid sm:grid-cols-2 lg:grid-cols-3 sm:gap-5 sm:overflow-visible sm:pb-0 items-stretch">
        {items.map((rec) => {
          const formatKey = `catalog.format.${rec.item.format}` as ResourceKey;
          return (
            <div
              key={rec.item.id}
              className="w-[78vw] max-w-[300px] shrink-0 snap-start sm:w-auto sm:max-w-none flex"
            >
              <div className="w-full flex flex-col">
                <ContentCard
                  title={rec.item.title}
                  formatLabel={t(formatKey)}
                  durationMinutes={rec.item.readWatchMinutes ?? 0}
                  durationSeconds={rec.item.durationSeconds ?? null}
                  topicLabel={rec.primaryTopicName ?? t('catalog.generalTopic')}
                  summary={rec.item.summary}
                  thumbnailUrl={thumbUrls[rec.item.id]}
                  thumbnailAlt={rec.item.title}
                  isNab={normalizeImpactTier(rec.item) === 'nab'}
                  isElite={normalizeAudienceLevel(rec.item.audienceLevel) === 'elite'}
                  isInternational={Boolean(rec.item.isInternational)}
                  onSelect={() => navigateToHash(rec.routeHash.slice(1))}
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
