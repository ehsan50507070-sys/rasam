import {
  Clock,
  Download,
  HardDriveDownload,
  Highlighter,
  Search,
  Smartphone,
  StickyNote,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { OfflineContentPack, StudyEntry } from '../../../../core/domain/study';
import {
  exportStudyEntriesAsMarkdown,
  formatStudyTimestamp,
  resolveStudyActorKey,
} from '../../../../core/services/studyToolsService';
import { Button } from '../../../components/ui';
import { useAge } from '../../../context/AgeContext';
import type { ResourceKey } from '../../../resources/fa';
import {
  formatDate,
  formatFileSizeParts,
  formatNumber,
} from '../../../resources/formatters';
import { getActiveLanguage, t } from '../../../resources/i18n';
import { navigateToHash } from '../../../router/HashRouter';
import { appContainer } from '../../../services/appContainer';
import {
  getPwaInstallState,
  subscribePwaInstallState,
  triggerPwaInstallAsync,
} from '../../../services/pwaOfflineService';
import type { ProfileTabUserProps } from './types';

export function ProfileStudyOfflineTab({ currentUser }: ProfileTabUserProps) {
  const { effectiveAgeGroup } = useAge();
  const [studyEntries, setStudyEntries] = useState<StudyEntry[]>([]);
  const [studySearch, setStudySearch] = useState<string>('');
  const [offlinePacks, setOfflinePacks] = useState<OfflineContentPack[]>([]);
  const [offlineTotalBytes, setOfflineTotalBytes] = useState<number>(0);
  const [isLoadingStudyTab, setIsLoadingStudyTab] = useState<boolean>(true);
  const [pwaInstallState, setPwaInstallState] = useState(() => getPwaInstallState());

  useEffect(() => {
    const unsubPwa = subscribePwaInstallState(() =>
      setPwaInstallState(getPwaInstallState()),
    );
    return () => unsubPwa();
  }, []);

  useEffect(() => {
    let active = true;
    const actorKey = resolveStudyActorKey(currentUser);

    const loadStudyAndOffline = async () => {
      setIsLoadingStudyTab(true);
      try {
        await appContainer.ensureInitializedAtStartup();
        const [entries, offlineSummary] = await Promise.all([
          appContainer.studyToolsService.listAllEntriesForActorAsync(
            actorKey,
            effectiveAgeGroup,
            studySearch,
          ),
          appContainer.offlineReadingService.listOfflinePacksAsync(effectiveAgeGroup),
        ]);
        if (active) {
          setStudyEntries(entries);
          setOfflinePacks(offlineSummary.packs);
          setOfflineTotalBytes(offlineSummary.totalBytes);
        }
      } finally {
        if (active) {
          setIsLoadingStudyTab(false);
        }
      }
    };

    void loadStudyAndOffline();

    const handleOfflineChanged = () => {
      void loadStudyAndOffline();
    };
    window.addEventListener('meraj:offline-packs-changed', handleOfflineChanged);
    return () => {
      active = false;
      window.removeEventListener('meraj:offline-packs-changed', handleOfflineChanged);
    };
  }, [currentUser, effectiveAgeGroup, studySearch]);

  return (
    <div className="space-y-6">
      {/* Personal Study Notes & Highlights */}
      <section className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[16px] shadow-[var(--shadow-card)] p-5 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)]">
              {t('profile.study.notesTitle')}
            </h2>
            <p className="text-xs sm:text-sm text-[var(--color-muted)]">
              {t('profile.study.notesSubtitle')}
            </p>
          </div>

          {studyEntries.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              startIcon={<Download className="w-4 h-4" />}
              onClick={() => {
                const md = exportStudyEntriesAsMarkdown(studyEntries, {
                  documentTitle: t('profile.study.notesTitle'),
                  language: getActiveLanguage(),
                });
                const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'rassam-study-notes.md';
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                window.setTimeout(() => URL.revokeObjectURL(url), 1000);
              }}
            >
              {t('profile.study.exportAllMarkdown')}
            </Button>
          )}
        </div>

        <div className="relative max-w-md">
          <Search
            className="w-4 h-4 text-[var(--color-muted)] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={studySearch}
            onChange={(e) => setStudySearch(e.target.value)}
            placeholder={t('profile.study.searchPlaceholder')}
            className="w-full min-h-[42px] ps-9 pe-3 py-2 text-xs sm:text-sm rounded-[var(--radius-control)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors focus:outline-none focus:border-[var(--brand-primary)] focus:ring-2 focus:ring-[var(--brand-primary)]/20"
          />
        </div>

        {isLoadingStudyTab ? (
          <p className="text-xs text-[var(--color-muted)] py-4 text-center">
            {t('catalog.loading')}
          </p>
        ) : studyEntries.length === 0 ? (
          <p className="text-xs sm:text-sm text-[var(--color-muted)] py-4">
            {t('profile.study.notesEmpty')}
          </p>
        ) : (
          <ul className="space-y-3">
            {studyEntries.map((entry) => (
              <li
                key={entry.id}
                className="p-4 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    {entry.kind === 'highlight' && (
                      <Highlighter
                        className="w-3.5 h-3.5 text-[var(--color-primary)] shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    {entry.kind === 'note' && (
                      <StickyNote
                        className="w-3.5 h-3.5 text-[var(--color-primary)] shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    {entry.kind === 'timestamp' && (
                      <Clock
                        className="w-3.5 h-3.5 text-[var(--color-primary)] shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    {entry.contentSlug ? (
                      <a
                        href={`#/content/${encodeURIComponent(entry.contentSlug)}`}
                        className="font-bold text-[var(--color-primary)] hover:underline truncate"
                      >
                        {entry.contentTitle || entry.contentSlug}
                      </a>
                    ) : (
                      <span className="font-bold text-[var(--color-text)]">
                        {entry.contentTitle}
                      </span>
                    )}
                    {entry.kind === 'timestamp' && entry.timestampSeconds !== null && (
                      <span
                        dir="ltr"
                        className="font-mono text-[11px] px-2 py-0.5 rounded bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-primary)]"
                      >
                        {formatStudyTimestamp(entry.timestampSeconds)}
                      </span>
                    )}
                    <span className="text-[var(--color-muted)] tabular-nums-strict">
                      · {formatDate(entry.updatedAt)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={async () => {
                      const actorKey = resolveStudyActorKey(currentUser);
                      const res = await appContainer.studyToolsService.deleteEntryAsync(
                        actorKey,
                        entry.id,
                      );
                      if (res.ok) {
                        setStudyEntries((prev) =>
                          prev.filter((item) => item.id !== entry.id),
                        );
                      }
                    }}
                    aria-label={t('study.action.delete')}
                    className="p-1.5 rounded hover:bg-[var(--color-surface)] text-[var(--color-muted)] hover:text-[var(--color-error-text)]"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>

                {entry.quoteText && (
                  <blockquote className="text-xs sm:text-sm italic text-[var(--color-text)] bg-[var(--color-surface)] px-3 py-2 rounded border border-[var(--color-border)]">
                    «{entry.quoteText}»
                  </blockquote>
                )}
                {entry.noteText && (
                  <p className="text-xs sm:text-sm text-[var(--color-text)] whitespace-pre-wrap leading-relaxed">
                    {entry.noteText}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Offline Reading Library & PWA Install */}
      <section className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[16px] shadow-[var(--shadow-card)] p-5 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <HardDriveDownload
                className="w-5 h-5 text-[var(--color-primary)] shrink-0"
                aria-hidden="true"
              />
              <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)]">
                {t('profile.study.offlineTitle')}
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-[var(--color-muted)] tabular-nums-strict">
              {t('profile.study.offlineSubtitle', {
                count: formatNumber(offlinePacks.length),
              })}
              {offlineTotalBytes > 0 && (() => {
                const parts = formatFileSizeParts(offlineTotalBytes);
                return parts
                  ? ` · ${t(`contentDetail.sizeUnit.${parts.unit}` as ResourceKey, { value: parts.value })}`
                  : '';
              })()}
            </p>
          </div>

          {pwaInstallState.canInstall && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              startIcon={<Smartphone className="w-4 h-4" />}
              onClick={() => void triggerPwaInstallAsync()}
            >
              {t('pwa.install.button')}
            </Button>
          )}
        </div>

        {pwaInstallState.isIosSafari && !pwaInstallState.isStandalone && (
          <p className="text-xs text-[var(--color-muted)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] rounded-[var(--radius-control)] px-3.5 py-2.5">
            {t('pwa.install.iosHint')}
          </p>
        )}

        {offlinePacks.length === 0 ? (
          <p className="text-xs sm:text-sm text-[var(--color-muted)] py-3">
            {t('profile.study.offlineEmpty')}
          </p>
        ) : (
          <ul className="space-y-3">
            {offlinePacks.map((pack) => {
              const sizeParts = formatFileSizeParts(pack.estimatedBytes);
              return (
                <li
                  key={pack.contentId}
                  className="p-4 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <a
                      href={`#/content/${encodeURIComponent(pack.slug)}`}
                      className="text-sm font-bold text-[var(--color-primary)] hover:underline block truncate"
                    >
                      {pack.title}
                    </a>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--color-muted)] tabular-nums-strict">
                      <span>{t(`catalog.format.${pack.format}` as ResourceKey)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDate(pack.savedAt)}</span>
                      {sizeParts && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            {t(`contentDetail.sizeUnit.${sizeParts.unit}` as ResourceKey, {
                              value: sizeParts.value,
                            })}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        navigateToHash(`/content/${encodeURIComponent(pack.slug)}`)
                      }
                    >
                      {t('profile.study.openOfflineItem')}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={async () => {
                        await appContainer.offlineReadingService.removeOfflinePackAsync(
                          pack.contentId,
                        );
                        setOfflinePacks((prev) =>
                          prev.filter((p) => p.contentId !== pack.contentId),
                        );
                        setOfflineTotalBytes((prev) =>
                          Math.max(0, prev - pack.estimatedBytes),
                        );
                      }}
                      aria-label={t('profile.study.removeOfflineItem')}
                    >
                      <Trash2 className="w-4 h-4 text-[var(--color-error-text)]" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

export default ProfileStudyOfflineTab;
