import { History, Play, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  resolveViewerScope,
  type ContinueWatchingItem,
} from '../../../core/domain/playbackProgress';
import { formatTimestampClock } from '../../../core/services/mediaTimestampService';
import { useAuth } from '../../auth/AuthContext';
import { toPersianDigits } from '../../resources/formatters';
import { t } from '../../resources/i18n';
import { appContainer } from '../../services/appContainer';

export interface ContinueWatchingSectionProps {
  maxItems?: number;
}

export function ContinueWatchingSection({ maxItems = 6 }: ContinueWatchingSectionProps) {
  const { currentUser, isAuthReady } = useAuth();
  const [items, setItems] = useState<ContinueWatchingItem[]>([]);
  const [isLoaded, setIsLoaded] = useState<boolean>(false);

  const loadList = useCallback(async () => {
    if (!isAuthReady) {
      return;
    }
    try {
      await appContainer.ensureInitializedAtStartup();
      const viewerScope = resolveViewerScope(currentUser?.id ?? null);
      const list = await appContainer.playbackProgressService.getContinueWatchingList(
        viewerScope,
        maxItems,
      );
      setItems(list);
    } catch {
      setItems([]);
    } finally {
      setIsLoaded(true);
    }
  }, [currentUser?.id, isAuthReady, maxItems]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const handleRemove = async (contentId: number) => {
    const viewerScope = resolveViewerScope(currentUser?.id ?? null);
    await appContainer.playbackProgressService.removeFromContinueWatchingAsync(
      viewerScope,
      contentId,
    );
    setItems((prev) => prev.filter((entry) => entry.item.id !== contentId));
  };

  if (!isLoaded || items.length === 0) {
    return null;
  }

  return (
    <section
      aria-label={t('educator47.continueWatching.sectionTitle')}
      className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:p-5 shadow-[var(--shadow-card)] space-y-3.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <History className="w-4 h-4 text-[var(--color-primary)] shrink-0" aria-hidden="true" />
          <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)] truncate">
            {t('educator47.continueWatching.sectionTitle')}
          </h2>
        </div>
        <span className="text-xs text-[var(--color-muted)] tabular-nums-strict">
          {t('educator47.continueWatching.itemsCount', {
            count: toPersianDigits(items.length),
          })}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {items.map(({ progress, item, percentComplete }) => {
          const isFilm = item.format === 'Film';
          const targetHref = isFilm
            ? `#/films/${encodeURIComponent(item.slug)}`
            : `#/content/${encodeURIComponent(item.slug)}`;
          const pct = Math.min(99, Math.max(1, Math.round(percentComplete)));
          const timeLabel = toPersianDigits(formatTimestampClock(progress.positionSeconds));
          const durationLabel = toPersianDigits(formatTimestampClock(progress.durationSeconds));

          return (
            <div
              key={progress.id}
              className="group relative rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] p-3.5 flex flex-col justify-between gap-3 hover:border-[var(--color-primary)] transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <a
                  href={targetHref}
                  className="text-xs sm:text-sm font-bold text-[var(--color-text)] group-hover:text-[var(--color-primary)] line-clamp-2 leading-snug"
                >
                  {item.title}
                </a>
                <button
                  type="button"
                  onClick={() => void handleRemove(item.id)}
                  title={t('educator47.continueWatching.removeAction')}
                  aria-label={t('educator47.continueWatching.removeAction')}
                  className="p-1 rounded text-[var(--color-muted)] hover:text-[var(--color-error-text)] hover:bg-[var(--color-surface)] shrink-0 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="space-y-2">
                <div className="h-1.5 w-full rounded-full bg-[var(--color-surface)] overflow-hidden border border-[var(--color-border)]">
                  <div
                    className="h-full bg-[var(--color-primary-button)]"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--color-muted)] tabular-nums-strict">
                  <span>
                    {timeLabel} / {durationLabel}
                  </span>
                  <a
                    href={targetHref}
                    className="inline-flex items-center gap-1 font-semibold text-[var(--color-primary)] hover:underline underline-offset-4 whitespace-nowrap"
                  >
                    <Play className="w-3 h-3" aria-hidden="true" />
                    <span>
                      {t('educator47.resume.continueFrom', { time: timeLabel })}
                    </span>
                  </a>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
