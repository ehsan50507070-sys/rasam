import { Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DownloadKind } from '../../../../core/domain/analytics';
import type { DownloadHistoryEntry } from '../../../../core/services/profileService';
import { Tag } from '../../../components/ui';
import type { ResourceKey } from '../../../resources/fa';
import {
  formatFileSizeParts,
  formatJalaliDateTimePersian,
  toPersianDigits,
} from '../../../resources/formatters';
import { t } from '../../../resources/i18n';
import { appContainer } from '../../../services/appContainer';
import type { ProfileTabUserProps } from './types';

export function ProfileDownloadsTab({ currentUser }: ProfileTabUserProps) {
  const [downloadHistory, setDownloadHistory] = useState<DownloadHistoryEntry[]>([]);
  const [isLoadingDownloads, setIsLoadingDownloads] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    const loadDownloads = async () => {
      setIsLoadingDownloads(true);
      try {
        await appContainer.ensureInitializedAtStartup();
        const res = await appContainer.profileService.getUserDownloadHistoryAsync(
          currentUser,
          currentUser.id,
        );
        if (active && res.ok) {
          setDownloadHistory(res.entries);
        }
      } finally {
        if (active) {
          setIsLoadingDownloads(false);
        }
      }
    };

    void loadDownloads();
    return () => {
      active = false;
    };
  }, [currentUser]);

  return (
    <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-5">
      <div className="space-y-1">
        <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)] tabular-nums-strict">
          {t('profile.downloads.title', { count: toPersianDigits(downloadHistory.length) })}
        </h2>
        <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
          {t('profile.downloads.subtitle')}
        </p>
      </div>

      {isLoadingDownloads ? (
        <div className="py-8 text-center text-sm text-[var(--color-muted)]">
          {t('profile.loading')}
        </div>
      ) : downloadHistory.length === 0 ? (
        <div className="py-10 px-4 text-center space-y-2 border border-dashed border-[var(--color-border)] rounded-[var(--radius-control)]">
          <Download className="w-8 h-8 mx-auto text-[var(--color-muted)]" aria-hidden="true" />
          <h3 className="text-base font-bold text-[var(--color-text)]">
            {t('profile.downloads.emptyTitle')}
          </h3>
          <p className="text-xs sm:text-sm text-[var(--color-muted)] max-w-md mx-auto leading-relaxed">
            {t('profile.downloads.emptyBody')}
          </p>
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden md:block overflow-x-auto border border-[var(--color-border)] rounded-[var(--radius-control)]">
            <table className="w-full text-right text-sm border-collapse">
              <thead className="bg-[var(--color-surface-alt)] border-b border-[var(--color-border)] text-xs text-[var(--color-muted)]">
                <tr>
                  <th className="py-3 px-4 font-semibold">{t('profile.downloads.col.content')}</th>
                  <th className="py-3 px-4 font-semibold">{t('profile.downloads.col.file')}</th>
                  <th className="py-3 px-4 font-semibold">{t('profile.downloads.col.kind')}</th>
                  <th className="py-3 px-4 font-semibold">{t('profile.downloads.col.occurredAt')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {downloadHistory.map((row) => {
                  const sizeParts = formatFileSizeParts(row.fileSizeBytes);
                  const kindLabel =
                    row.event.kind === DownloadKind.Story
                      ? t('profile.downloads.kind.story')
                      : t('profile.downloads.kind.file');

                  return (
                    <tr key={row.event.id} className="hover:bg-[var(--color-surface-alt)]">
                      <td className="py-3 px-4 font-medium text-[var(--color-text)]">
                        {row.isPubliclyAccessible && row.contentSlug ? (
                          <a
                            href={`#/content/${encodeURIComponent(row.contentSlug)}`}
                            className="text-[var(--color-primary)] hover:underline underline-offset-4"
                          >
                            {row.contentTitle || t('profile.downloads.unavailableContent')}
                          </a>
                        ) : (
                          <span className="text-[var(--color-muted)]">
                            {row.contentTitle || t('profile.downloads.unavailableContent')}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <div className="space-y-0.5">
                          <p dir="ltr" className="font-mono text-xs text-[var(--color-text)] break-all text-right">
                            {row.fileName ??
                              (row.event.kind === DownloadKind.Story
                                ? t('profile.downloads.storyFileLabel')
                                : t('profile.downloads.unknownFile'))}
                          </p>
                          {sizeParts && (
                            <p className="text-xs text-[var(--color-muted)] tabular-nums-strict">
                              {t(`contentDetail.sizeUnit.${sizeParts.unit}` as ResourceKey, {
                                value: sizeParts.value,
                              })}
                            </p>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <Tag label={kindLabel} variant="neutral" />
                      </td>

                      <td className="py-3 px-4 text-xs text-[var(--color-text)] tabular-nums-strict whitespace-nowrap">
                        {formatJalaliDateTimePersian(row.event.occurredAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile cards (360px friendly) */}
          <div className="md:hidden space-y-3">
            {downloadHistory.map((row) => {
              const sizeParts = formatFileSizeParts(row.fileSizeBytes);
              const kindLabel =
                row.event.kind === DownloadKind.Story
                  ? t('profile.downloads.kind.story')
                  : t('profile.downloads.kind.file');

              return (
                <article
                  key={row.event.id}
                  className="p-4 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold text-sm text-[var(--color-text)]">
                      {row.isPubliclyAccessible && row.contentSlug ? (
                        <a
                          href={`#/content/${encodeURIComponent(row.contentSlug)}`}
                          className="text-[var(--color-primary)] hover:underline underline-offset-4"
                        >
                          {row.contentTitle || t('profile.downloads.unavailableContent')}
                        </a>
                      ) : (
                        <span className="text-[var(--color-muted)]">
                          {row.contentTitle || t('profile.downloads.unavailableContent')}
                        </span>
                      )}
                    </div>
                    <Tag label={kindLabel} variant="neutral" />
                  </div>

                  <div className="text-xs text-[var(--color-muted)] space-y-1">
                    <p dir="ltr" className="font-mono text-[var(--color-text)] break-all text-right">
                      {row.fileName ??
                        (row.event.kind === DownloadKind.Story
                          ? t('profile.downloads.storyFileLabel')
                          : t('profile.downloads.unknownFile'))}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 tabular-nums-strict pt-1">
                      <span>
                        {sizeParts
                          ? t(`contentDetail.sizeUnit.${sizeParts.unit}` as ResourceKey, {
                              value: sizeParts.value,
                            })
                          : '—'}
                      </span>
                      <span>{formatJalaliDateTimePersian(row.event.occurredAt)}</span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}

export default ProfileDownloadsTab;
