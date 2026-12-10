import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AppUser } from '../../core/domain/auth';
import type {
  HighlightColor,
  StudyEntry,
  StudyEntryKind,
} from '../../core/domain/study';
import type { AgeGroup } from '../../core/domain/taxonomy';
import { resolveStudyActorKey } from '../../core/services/studyToolsService';
import type { ArticleHighlightItem } from '../components/players/SanitizedArticleBody';
import type { MediaTimestampMarker } from '../components/players/VideoPlayerBox';
import { t } from '../resources/i18n';
import { appContainer } from '../services/appContainer';

export interface UseContentStudyAndOfflineParams {
  contentId: number | null;
  contentSlug: string;
  contentTitle: string;
  currentUser: AppUser | null;
  effectiveAgeGroup: AgeGroup | null;
}

export function useContentStudyAndOffline({
  contentId,
  contentSlug,
  contentTitle,
  currentUser,
  effectiveAgeGroup,
}: UseContentStudyAndOfflineParams) {
  const actorKey = useMemo(() => {
    const visitorId = appContainer.visitorIdStorage.getOrCreateVisitorId();
    return resolveStudyActorKey(currentUser, visitorId);
  }, [currentUser]);

  const [studyEntries, setStudyEntries] = useState<StudyEntry[]>([]);
  const [isLoadingStudy, setIsLoadingStudy] = useState<boolean>(false);
  const [isSavedOffline, setIsSavedOffline] = useState<boolean>(false);
  const [isTogglingOffline, setIsTogglingOffline] = useState<boolean>(false);
  const [offlineNotice, setOfflineNotice] = useState<string | null>(null);

  const [draftHighlight, setDraftHighlight] = useState<{
    quoteText: string;
    highlightColor: HighlightColor;
  } | null>(null);
  const [draftTimestampSeconds, setDraftTimestampSeconds] = useState<number | null>(
    null,
  );
  const [highlightedEntryId, setHighlightedEntryId] = useState<number | null>(null);
  const [currentMediaSeconds, setCurrentMediaSeconds] = useState<number>(0);
  const [seekRequest, setSeekRequest] = useState<{
    seconds: number;
    nonce: number;
  } | null>(null);

  useEffect(() => {
    if (!contentId) {
      setStudyEntries([]);
      setIsSavedOffline(false);
      setOfflineNotice(null);
      setDraftHighlight(null);
      setDraftTimestampSeconds(null);
      setHighlightedEntryId(null);
      return;
    }

    let active = true;
    setIsLoadingStudy(true);

    void (async () => {
      try {
        await appContainer.ensureInitializedAtStartup();
        const [entries, saved] = await Promise.all([
          appContainer.studyToolsService.listEntriesForContentAsync(
            actorKey,
            contentId,
          ),
          appContainer.offlineReadingService.isSavedOfflineAsync(contentId),
        ]);
        if (active) {
          setStudyEntries(entries);
          setIsSavedOffline(saved);
        }
      } finally {
        if (active) {
          setIsLoadingStudy(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [contentId, actorKey]);

  const createStudyEntry = useCallback(
    async (input: {
      kind: StudyEntryKind;
      quoteText?: string | null;
      noteText: string;
      highlightColor: HighlightColor;
      timestampSeconds?: number | null;
    }) => {
      if (!contentId) {
        return;
      }
      const res = await appContainer.studyToolsService.createEntryAsync(actorKey, {
        contentId,
        contentSlug,
        contentTitle,
        kind: input.kind,
        quoteText: input.quoteText,
        noteText: input.noteText,
        highlightColor: input.highlightColor,
        timestampSeconds: input.timestampSeconds,
      });
      if (res.ok) {
        setStudyEntries((prev) => [res.entry, ...prev]);
        setHighlightedEntryId(res.entry.id);
      }
    },
    [actorKey, contentId, contentSlug, contentTitle],
  );

  const updateStudyEntry = useCallback(
    async (
      entryId: number,
      patch: { noteText: string; highlightColor: HighlightColor },
    ) => {
      const res = await appContainer.studyToolsService.updateEntryAsync(
        actorKey,
        entryId,
        patch,
      );
      if (res.ok) {
        setStudyEntries((prev) =>
          prev.map((item) => (item.id === entryId ? res.entry : item)),
        );
      }
    },
    [actorKey],
  );

  const deleteStudyEntry = useCallback(
    async (entryId: number) => {
      const res = await appContainer.studyToolsService.deleteEntryAsync(
        actorKey,
        entryId,
      );
      if (res.ok) {
        setStudyEntries((prev) => prev.filter((item) => item.id !== entryId));
      }
    },
    [actorKey],
  );

  const handleCreateHighlightFromBody = useCallback(
    (quoteText: string, color: HighlightColor, openNote = false) => {
      if (openNote) {
        setDraftHighlight({ quoteText, highlightColor: color });
        return;
      }
      void createStudyEntry({
        kind: 'highlight',
        quoteText,
        noteText: '',
        highlightColor: color,
      });
    },
    [createStudyEntry],
  );

  const handleAddTimestampBookmark = useCallback((seconds: number) => {
    const cleanSec = Math.max(0, Math.floor(seconds));
    setCurrentMediaSeconds(cleanSec);
    setDraftTimestampSeconds(cleanSec);
  }, []);

  const handleSeekTimestamp = useCallback((seconds: number) => {
    setSeekRequest({
      seconds: Math.max(0, Math.floor(seconds)),
      nonce: Date.now() + Math.random(),
    });
  }, []);

  const handleToggleOfflineSave = useCallback(async () => {
    if (!contentId || isTogglingOffline) {
      return;
    }
    setIsTogglingOffline(true);
    setOfflineNotice(null);
    try {
      if (isSavedOffline) {
        await appContainer.offlineReadingService.removeOfflinePackAsync(contentId);
        setIsSavedOffline(false);
        setOfflineNotice(t('offline.action.removedNotice'));
      } else {
        const res =
          await appContainer.offlineReadingService.saveContentForOfflineAsync(
            contentId,
            effectiveAgeGroup,
          );
        if (res.ok) {
          setIsSavedOffline(true);
          setOfflineNotice(t('offline.action.savedNotice'));
        }
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('meraj:offline-packs-changed'));
      }
    } finally {
      setIsTogglingOffline(false);
    }
  }, [contentId, isSavedOffline, isTogglingOffline, effectiveAgeGroup]);

  const articleHighlights = useMemo<ArticleHighlightItem[]>(
    () =>
      studyEntries
        .filter((e) => e.kind === 'highlight' && Boolean(e.quoteText))
        .map((e) => ({
          id: e.id,
          quoteText: e.quoteText ?? '',
          highlightColor: e.highlightColor,
          noteText: e.noteText,
        })),
    [studyEntries],
  );

  const timestampMarkers = useMemo<MediaTimestampMarker[]>(
    () =>
      studyEntries
        .filter(
          (e) => e.kind === 'timestamp' && typeof e.timestampSeconds === 'number',
        )
        .map((e) => ({
          id: e.id,
          seconds: e.timestampSeconds ?? 0,
          label: e.noteText,
        }))
        .sort((a, b) => a.seconds - b.seconds),
    [studyEntries],
  );

  return {
    studyEntries,
    isLoadingStudy,
    isSavedOffline,
    isTogglingOffline,
    offlineNotice,
    draftHighlight,
    draftTimestampSeconds,
    highlightedEntryId,
    currentMediaSeconds,
    seekRequest,
    articleHighlights,
    timestampMarkers,
    setCurrentMediaSeconds,
    setHighlightedEntryId,
    clearDraft: () => {
      setDraftHighlight(null);
      setDraftTimestampSeconds(null);
    },
    createStudyEntry,
    updateStudyEntry,
    deleteStudyEntry,
    handleCreateHighlightFromBody,
    handleAddTimestampBookmark,
    handleSeekTimestamp,
    handleToggleOfflineSave,
  };
}
