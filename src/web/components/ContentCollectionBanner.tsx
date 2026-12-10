import {
  Check,
  ChevronLeft,
  ChevronRight,
  Layers,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildCollectionActorKey,
  resolveCollectionContentHash,
  type ContentCollectionMembership,
} from '../../core/services/collectionService';
import { useAuth } from '../auth/AuthContext';
import { Button } from './ui';
import { useAge } from '../context/AgeContext';
import { useLocale } from '../context/LocaleContext';
import { formatNumber } from '../resources/formatters';
import { t } from '../resources/i18n';
import { navigateToHash } from '../router/HashRouter';
import { appContainer } from '../services/appContainer';

export interface ContentCollectionBannerProps {
  contentId: number;
}

export function ContentCollectionBanner({
  contentId,
}: ContentCollectionBannerProps) {
  const { currentUser, isFilmsEnabled, isBooksEnabled, isAuthReady } = useAuth();
  const { effectiveAgeGroup, isAgeReady } = useAge();
  const { localeConfig } = useLocale();

  const [memberships, setMemberships] = useState<ContentCollectionMembership[]>([]);
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [isToggling, setIsToggling] = useState<boolean>(false);
  const viewedGuardRef = useRef<string | null>(null);

  const actorKey = useMemo(() => {
    const visitorId = appContainer.visitorIdStorage.getOrCreateVisitorId();
    return buildCollectionActorKey(currentUser?.id ?? null, visitorId);
  }, [currentUser?.id]);

  useEffect(() => {
    if (!isAgeReady || !isAuthReady) {
      return;
    }

    let active = true;
    const loadMemberships = async () => {
      await appContainer.ensureInitializedAtStartup();
      const rows =
        await appContainer.collectionService.getCollectionsContainingContentAsync(
          contentId,
          effectiveAgeGroup,
          actorKey,
        );
      if (!active) {
        return;
      }
      setMemberships(rows);
      setSelectedIndex(0);

      if (rows.length > 0) {
        const primary = rows[0];
        const guardKey = `${primary.collection.id}:${contentId}:${actorKey}`;
        if (viewedGuardRef.current !== guardKey) {
          viewedGuardRef.current = guardKey;
          await appContainer.collectionService.markStepViewedAsync(
            primary.collection.id,
            contentId,
            actorKey,
          );
        }
      }
    };

    void loadMemberships();

    return () => {
      active = false;
    };
  }, [contentId, effectiveAgeGroup, isAgeReady, isAuthReady, actorKey]);

  if (memberships.length === 0) {
    return null;
  }

  const activeMembership = memberships[selectedIndex] ?? memberships[0];
  const { collection, stepNumber, totalSteps, prevItem, nextItem, isCompleted } =
    activeMembership;

  const PrevIcon = localeConfig.dir === 'rtl' ? ChevronRight : ChevronLeft;
  const NextIcon = localeConfig.dir === 'rtl' ? ChevronLeft : ChevronRight;

  const refreshMemberships = async () => {
    const refreshed =
      await appContainer.collectionService.getCollectionsContainingContentAsync(
        contentId,
        effectiveAgeGroup,
        actorKey,
      );
    setMemberships(refreshed);
  };

  const handleToggleCompleted = async () => {
    if (isToggling) {
      return;
    }
    setIsToggling(true);
    try {
      await appContainer.collectionService.toggleStepCompletedAsync(
        collection.id,
        contentId,
        actorKey,
      );
      await refreshMemberships();
    } finally {
      setIsToggling(false);
    }
  };

  const handleCompleteAndNext = async () => {
    if (isToggling || !nextItem) {
      return;
    }
    setIsToggling(true);
    try {
      if (!isCompleted) {
        await appContainer.collectionService.toggleStepCompletedAsync(
          collection.id,
          contentId,
          actorKey,
        );
      }
      const nextHash = resolveCollectionContentHash(nextItem, {
        isFilmsEnabled,
        isBooksEnabled,
      });
      navigateToHash(nextHash);
    } finally {
      setIsToggling(false);
    }
  };

  return (
    <aside
      aria-label={collection.title}
      className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-4 sm:p-5 space-y-3"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--color-muted)] tabular-nums-strict">
            <span className="inline-flex items-center gap-1 font-semibold text-[var(--color-primary)]">
              <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t('collections.banner.partOf')}</span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-medium text-[var(--color-text)]">
              {t('collections.banner.stepPosition', {
                current: formatNumber(stepNumber),
                total: formatNumber(totalSteps),
              })}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <a
              href={`#/collections/${encodeURIComponent(collection.slug)}`}
              className="text-sm sm:text-base font-bold text-[var(--color-text)] hover:text-[var(--color-primary)] transition-colors truncate"
            >
              {collection.title}
            </a>
            <a
              href={`#/collections/${encodeURIComponent(collection.slug)}`}
              className="text-xs font-medium text-[var(--color-primary)] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              {t('collections.banner.viewCollection')}
            </a>
          </div>
        </div>

        {/* Step Actions: Complete Toggle + Prev / Next */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            variant={isCompleted ? 'secondary' : 'outline'}
            size="sm"
            disabled={isToggling}
            aria-pressed={isCompleted}
            onClick={() => void handleToggleCompleted()}
            startIcon={<Check className="w-4 h-4" />}
          >
            {isCompleted
              ? t('collections.banner.stepCompleted')
              : t('collections.banner.markStep')}
          </Button>

          {!isCompleted && nextItem && (
            <Button
              variant="primary"
              size="sm"
              disabled={isToggling}
              onClick={() => void handleCompleteAndNext()}
              endIcon={<NextIcon className="w-4 h-4" />}
            >
              {t('collections.banner.completeAndNext')}
            </Button>
          )}

          {prevItem && (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                navigateToHash(
                  resolveCollectionContentHash(prevItem, {
                    isFilmsEnabled,
                    isBooksEnabled,
                  }),
                )
              }
              startIcon={<PrevIcon className="w-4 h-4" />}
            >
              {t('collections.banner.prevStep')}
            </Button>
          )}

          {nextItem && isCompleted && (
            <Button
              variant="primary"
              size="sm"
              onClick={() =>
                navigateToHash(
                  resolveCollectionContentHash(nextItem, {
                    isFilmsEnabled,
                    isBooksEnabled,
                  }),
                )
              }
              endIcon={<NextIcon className="w-4 h-4" />}
            >
              {t('collections.banner.nextStep')}
            </Button>
          )}
        </div>
      </div>

      {/* Multi-collection switcher when content belongs to >1 collection */}
      {memberships.length > 1 && (
        <div className="pt-2.5 border-t border-[var(--color-border)] flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-[var(--color-muted)] me-1">
            {t('collections.banner.switchCollection', {
              count: formatNumber(memberships.length),
            })}
          </span>
          {memberships.map((m, idx) => (
            <button
              key={m.collection.id}
              type="button"
              onClick={() => setSelectedIndex(idx)}
              className={`min-h-[34px] px-2.5 py-1 rounded-[var(--radius-control)] border transition-colors whitespace-nowrap ${
                idx === selectedIndex
                  ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent font-medium'
                  : 'bg-[var(--color-surface-alt)] text-[var(--color-text)] border-[var(--color-border)] hover:bg-[var(--color-surface)]'
              }`}
            >
              {m.collection.title}
            </button>
          ))}
        </div>
      )}
    </aside>
  );
}
