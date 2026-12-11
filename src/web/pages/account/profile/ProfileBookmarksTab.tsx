import { BookOpen, ExternalLink, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { BookmarkedContentEntry } from '../../../../core/services/interactionService';
import { Alert, Button, ContentCard } from '../../../components/ui';
import { useAge } from '../../../context/AgeContext';
import type { ResourceKey } from '../../../resources/fa';
import { formatJalaliDatePersian, toPersianDigits } from '../../../resources/formatters';
import { t } from '../../../resources/i18n';
import { navigateToHash } from '../../../router/HashRouter';
import { appContainer } from '../../../services/appContainer';
import type { ProfileBookmarksTabProps } from './types';

export function ProfileBookmarksTab({
  currentUser,
  onBookmarksCountChange,
}: ProfileBookmarksTabProps) {
  const { effectiveAgeGroup } = useAge();
  const [bookmarks, setBookmarks] = useState<BookmarkedContentEntry[]>([]);
  const [bookmarkThumbs, setBookmarkThumbs] = useState<Record<number, string>>({});
  const [isLoadingBookmarks, setIsLoadingBookmarks] = useState<boolean>(true);
  const [removingBookmarkId, setRemovingBookmarkId] = useState<number | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const createdUrls: string[] = [];

    const loadBookmarks = async () => {
      setIsLoadingBookmarks(true);
      try {
        await appContainer.ensureInitializedAtStartup();
        const res = await appContainer.interactionService.getUserBookmarksAsync(
          currentUser,
          currentUser.id,
          effectiveAgeGroup,
        );
        if (!active) {
          return;
        }
        if (!res.ok) {
          setBookmarks([]);
          onBookmarksCountChange?.(0);
          return;
        }
        setBookmarks(res.items);
        onBookmarksCountChange?.(res.items.length);

        const nextThumbs: Record<number, string> = {};
        await Promise.all(
          res.items.map(async (entry) => {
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
            nextThumbs[entry.item.id] = url;
          }),
        );
        if (active) {
          setBookmarkThumbs(nextThumbs);
        } else {
          for (const url of createdUrls) {
            URL.revokeObjectURL(url);
          }
        }
      } finally {
        if (active) {
          setIsLoadingBookmarks(false);
        }
      }
    };

    void loadBookmarks();

    return () => {
      active = false;
      for (const url of createdUrls) {
        URL.revokeObjectURL(url);
      }
    };
  }, [currentUser, effectiveAgeGroup, onBookmarksCountChange]);

  const handleRemoveBookmark = async (contentId: number) => {
    if (removingBookmarkId !== null) {
      return;
    }
    setRemovingBookmarkId(contentId);
    try {
      const res = await appContainer.interactionService.toggleBookmarkAsync(
        currentUser,
        contentId,
      );
      if (!isMountedRef.current) {
        return;
      }
      if (res.ok && !res.bookmarked) {
        setBookmarks((prev) => {
          const next = prev.filter((b) => b.item.id !== contentId);
          onBookmarksCountChange?.(next.length);
          return next;
        });
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('meraj:bookmarks-changed'));
        }
      }
    } finally {
      if (isMountedRef.current) {
        setRemovingBookmarkId(null);
      }
    }
  };

  return (
    <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-5">
      <div className="space-y-1">
        <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)] tabular-nums-strict">
          {t('profile.bookmarks.title', { count: toPersianDigits(bookmarks.length) })}
        </h2>
        <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
          {t('profile.bookmarks.subtitle')}
        </p>
      </div>

      {effectiveAgeGroup?.key === 'child' && (
        <Alert variant="info" message={t('profile.bookmarks.childFilterNote')} />
      )}

      {isLoadingBookmarks ? (
        <div className="py-8 text-center text-sm text-[var(--color-muted)]">
          {t('profile.loading')}
        </div>
      ) : bookmarks.length === 0 ? (
        <div className="py-10 px-4 text-center space-y-3 border border-dashed border-[var(--color-border)] rounded-[var(--radius-control)]">
          <BookOpen className="w-8 h-8 mx-auto text-[var(--color-muted)]" aria-hidden="true" />
          <h3 className="text-base font-bold text-[var(--color-text)]">
            {t('profile.bookmarks.emptyTitle')}
          </h3>
          <p className="text-xs sm:text-sm text-[var(--color-muted)] max-w-md mx-auto leading-relaxed">
            {t('profile.bookmarks.emptyBody')}
          </p>
          <div className="pt-1">
            <Button variant="primary" onClick={() => navigateToHash('/content')}>
              {t('profile.bookmarks.browseBankButton')}
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
          {bookmarks.map((entry) => {
            const formatKey = `content.format.${entry.item.format}` as ResourceKey;
            const targetPath = `/content/${encodeURIComponent(entry.item.slug)}`;
            return (
              <div key={entry.item.id} className="flex flex-col gap-2">
                <div className="flex-1">
                  <ContentCard
                    title={entry.item.title}
                    formatLabel={t(formatKey)}
                    durationMinutes={entry.item.readWatchMinutes ?? 0}
                    topicLabel={entry.primaryTopicName ?? t('homePreview.generalTopic')}
                    summary={entry.item.summary}
                    thumbnailUrl={bookmarkThumbs[entry.item.id]}
                    thumbnailAlt={entry.item.title}
                    onSelect={() => navigateToHash(targetPath)}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <span className="text-xs text-[var(--color-muted)] tabular-nums-strict">
                    {t('profile.bookmarks.savedAtLabel', {
                      date: formatJalaliDatePersian(entry.bookmark.createdAt),
                    })}
                  </span>

                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => navigateToHash(targetPath)}
                      startIcon={<ExternalLink className="w-3.5 h-3.5" />}
                    >
                      {t('profile.bookmarks.openContentButton')}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="danger"
                      disabled={removingBookmarkId === entry.item.id}
                      onClick={() => void handleRemoveBookmark(entry.item.id)}
                      startIcon={<Trash2 className="w-3.5 h-3.5" />}
                    >
                      {removingBookmarkId === entry.item.id
                        ? t('profile.bookmarks.removingButton')
                        : t('profile.bookmarks.removeButton')}
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default ProfileBookmarksTab;
