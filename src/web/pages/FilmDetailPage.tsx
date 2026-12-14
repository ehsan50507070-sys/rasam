import {
  Archive,
  ArrowRight,
  Bookmark,
  BookMarked,
  Check,
  Clock,
  CloudOff,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Film as FilmIcon,
  HardDriveDownload,
  Heart,
  Image as ImageIcon,
  Lock,
  Share2,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CONTENT_LANGUAGE_LABELS,
  ContentFileKind,
  FileStorageType,
  type AdaptiveStreamProtocol,
  type ContentFile,
} from '../../core/domain/content';
import type { FilmKind, PublicFilmDetailData } from '../../core/domain/portals';
import type { OfflineContentPack } from '../../core/domain/study';
import {
  detectStreamProtocol,
  parseQualityHeight,
  resolveVideoPlaybackSources,
} from '../../core/services/adaptiveStreamService';
import {
  formatDurationSeconds,
  normalizeAudienceLevel,
  normalizeImpactTier,
} from '../../core/services/contentIdentityService';
import type { PublicContentTranslationItem } from '../../core/services/contentTranslationService';
import { validateExternalUrl } from '../../core/services/externalLinkService';
import { resolveViewerScope } from '../../core/domain/playbackProgress';
import {
  parseTimestampFromUrl,
  resolveEffectiveInitialSeekSeconds,
} from '../../core/services/mediaTimestampService';
import { buildRedirectTargetHash } from '../../core/services/redirectService';
import {
  normalizeContentLanguageCode,
  prepareSubtitleVttBlob,
} from '../../core/services/subtitleService';
import {
  applyBidiToVttText,
  getSubtitleDirection,
} from '../../core/services/subtitleToolService';
import { useAuth } from '../auth/AuthContext';
import { ContentCommentsSection } from '../components/ContentCommentsSection';
import { ContentAdvisoryPollBox } from '../components/polls/ContentAdvisoryPollBox';
import { ContentIdentityCard } from '../components/ContentIdentityCard';
import { ContentTranslationsBar } from '../components/ContentTranslationsBar';
import { OfflineBundleModal } from '../components/educator/OfflineBundleModal';
import { StoryGeneratorModal } from '../components/StoryGeneratorModal';
import { DocumentAttachmentCard } from '../components/players/DocumentAttachmentCard';
import { SanitizedArticleBody } from '../components/players/SanitizedArticleBody';
import {
  VideoPlayerBox,
  type VideoQualityRendition,
  type VideoSubtitleTrack,
} from '../components/players/VideoPlayerBox';
import { Alert, Breadcrumb, Button, ContentCard, type BreadcrumbItem } from '../components/ui';
import { useAgeVisualTheme } from '../components/themes/AgeThemeController';
import { VisualElementSlot } from '../components/themes/VisualElementSlot';
import { useAge } from '../context/AgeContext';
import { useContentStudyAndOffline } from '../hooks/useContentStudyAndOffline';
import { usePageMeta } from '../hooks/usePageMeta';
import { MainLayout } from '../layouts/MainLayout';
import type { ResourceKey } from '../resources/fa';
import { formatJalaliDatePersian, toPersianDigits } from '../resources/formatters';
import { t } from '../resources/i18n';
import { navigateToHash } from '../router/HashRouter';
import { appContainer } from '../services/appContainer';
import { NotFoundPage } from './NotFoundPage';

const LazyStudyToolsPanel = lazy(() => import('../components/StudyToolsPanel'));

export interface FilmDetailPageProps {
  currentRoute: string;
  slug: string;
}

interface LoadedVideoAsset {
  blobUrl: string;
  mimeType: string;
}

function getKindLabelKey(kind: FilmKind): ResourceKey {
  switch (kind) {
    case 'Documentary':
      return 'films.kind.Documentary';
    case 'Animation':
      return 'films.kind.Animation';
    case 'Film':
    default:
      return 'films.kind.Film';
  }
}

export function FilmDetailPage({ currentRoute, slug }: FilmDetailPageProps) {
  const { currentUser, siteTitle, isFilmsEnabled, isStoryGeneratorEnabled, isAuthReady } =
    useAuth();
  const { effectiveAgeGroup, isAgeReady } = useAge();

  const [detail, setDetail] = useState<PublicFilmDetailData | null>(null);
  const [offlineFallbackPack, setOfflineFallbackPack] = useState<OfflineContentPack | null>(null);
  const [isNotFound, setIsNotFound] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const studyAndOffline = useContentStudyAndOffline({
    contentId: detail?.item.id ?? offlineFallbackPack?.contentId ?? null,
    contentSlug: detail?.item.slug ?? offlineFallbackPack?.slug ?? slug,
    contentTitle: detail?.item.title ?? offlineFallbackPack?.title ?? '',
    currentUser,
    effectiveAgeGroup,
  });

  usePageMeta({
    currentRoute,
    siteTitle,
    pageTitle: detail?.item.title ?? null,
    description: detail?.item.summary ?? null,
  });

  const [mainMedia, setMainMedia] = useState<LoadedVideoAsset | null>(null);
  const [streamSource, setStreamSource] = useState<{
    url: string;
    protocol: AdaptiveStreamProtocol;
  } | null>(null);
  const [qualityRenditions, setQualityRenditions] = useState<VideoQualityRendition[]>([]);
  const [subtitleTracks, setSubtitleTracks] = useState<VideoSubtitleTrack[]>([]);
  const [siblingTranslations, setSiblingTranslations] = useState<PublicContentTranslationItem[]>(
    [],
  );
  const [isLoadingMedia, setIsLoadingMedia] = useState(false);
  const [relatedThumbUrls, setRelatedThumbUrls] = useState<Record<number, string>>({});

  const [displayViewCount, setDisplayViewCount] = useState(0);
  const [displayDownloadCount, setDisplayDownloadCount] = useState(0);
  const [displayLikeCount, setDisplayLikeCount] = useState(0);
  const [liked, setLiked] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);
  const [isTogglingLike, setIsTogglingLike] = useState(false);
  const [isTogglingBookmark, setIsTogglingBookmark] = useState(false);
  const [interactionAuthNotice, setInteractionAuthNotice] = useState<string | null>(null);
  const [downloadingFileId, setDownloadingFileId] = useState<number | null>(null);
  const [downloadFeedback, setDownloadFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [shareFeedback, setShareFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [isStoryModalOpen, setIsStoryModalOpen] = useState(false);
  const [isOfflineBundleModalOpen, setIsOfflineBundleModalOpen] = useState(false);
  const [resumePositionSeconds, setResumePositionSeconds] = useState<number | null>(null);
  const [redirectNoticeDismissed, setRedirectNoticeDismissed] = useState(false);
  const isRedirectedLanding = useMemo(() => {
    const qIdx = currentRoute.indexOf('?');
    if (qIdx < 0) return false;
    return new URLSearchParams(currentRoute.slice(qIdx + 1)).get('redirected') === '1';
  }, [currentRoute]);

  const urlTimestampSeconds = useMemo(() => {
    const windowSearch = typeof window !== 'undefined' ? window.location.search : '';
    return parseTimestampFromUrl(currentRoute, windowSearch);
  }, [currentRoute]);

  const effectiveInitialSeek = useMemo(
    () => resolveEffectiveInitialSeekSeconds(urlTimestampSeconds, resumePositionSeconds),
    [urlTimestampSeconds, resumePositionSeconds],
  );

  const { setDetailContentAgeKeys } = useAgeVisualTheme();

  useEffect(() => {
    const keys = detail?.targetAgeGroups?.map((g) => g.key) ?? [];
    setDetailContentAgeKeys(keys);
    return () => {
      setDetailContentAgeKeys([]);
    };
  }, [detail?.targetAgeGroups, setDetailContentAgeKeys]);

  useEffect(() => {
    setRedirectNoticeDismissed(false);
    setIsOfflineBundleModalOpen(false);
  }, [slug]);

  useEffect(() => {
    const contentId = detail?.item.id;
    if (!contentId || !isAuthReady) {
      setResumePositionSeconds(null);
      return;
    }
    let active = true;
    const viewerScope = resolveViewerScope(currentUser?.id ?? null);
    void appContainer.playbackProgressService
      .getProgressAsync(viewerScope, contentId)
      .then((rec) => {
        if (!active) return;
        if (rec && !rec.completed && rec.positionSeconds >= 5) {
          setResumePositionSeconds(rec.positionSeconds);
        } else {
          setResumePositionSeconds(null);
        }
      })
      .catch(() => {
        if (active) setResumePositionSeconds(null);
      });
    return () => {
      active = false;
    };
  }, [detail?.item.id, currentUser?.id, isAuthReady]);

  const handlePlaybackProgress = useCallback(
    (
      positionSeconds: number,
      durationSeconds: number,
      options?: { forceFlush?: boolean; ended?: boolean },
    ) => {
      const contentId = detailRef.current?.item.id;
      if (!contentId) return;
      const viewerScope = resolveViewerScope(currentUser?.id ?? null);
      void appContainer.playbackProgressService.saveProgressAsync({
        viewerScope,
        contentId,
        positionSeconds,
        durationSeconds,
        forceFlush: options?.forceFlush,
        ended: options?.ended,
      });
      if (options?.ended) {
        setResumePositionSeconds(null);
      }
    },
    [currentUser?.id],
  );

  const handleRestartFromBeginning = useCallback(() => {
    const contentId = detailRef.current?.item.id;
    if (!contentId) return;
    const viewerScope = resolveViewerScope(currentUser?.id ?? null);
    setResumePositionSeconds(null);
    void appContainer.playbackProgressService.resetProgressAsync(viewerScope, contentId);
  }, [currentUser?.id]);

  const trackedKeyRef = useRef<string | null>(null);
  const loadedSlugRef = useRef<string | null>(null);
  const detailRef = useRef<PublicFilmDetailData | null>(null);
  detailRef.current = detail;
  const activeAgeGroupRef = useRef(effectiveAgeGroup);
  activeAgeGroupRef.current = effectiveAgeGroup;

  useEffect(() => {
    if (!isAgeReady || !isAuthReady) {
      return;
    }

    if (!isFilmsEnabled) {
      setIsNotFound(true);
      setIsLoading(false);
      return;
    }

    let active = true;
    const isSameSlugReload = loadedSlugRef.current === slug;

    const loadFilmDetail = async () => {
      if (!isSameSlugReload) {
        setIsLoading(true);
        setIsNotFound(false);
        setDetail(null);
        setShareFeedback(null);
        setDownloadFeedback(null);
        setIsStoryModalOpen(false);
      }

      try {
        await appContainer.ensureInitializedAtStartup();
        const res = await appContainer.filmPortalService.getPublicFilmDetailAsync(
          slug,
          effectiveAgeGroup,
        );

        if (!active) return;

        loadedSlugRef.current = slug;

        if (res.status === 'not_found') {
          const resolvedRedirect = await appContainer.redirectService.resolveRedirectAsync(slug);
          if (!active) return;
          if (resolvedRedirect) {
            const targetHash = buildRedirectTargetHash(
              resolvedRedirect.targetItem,
              currentRoute,
              undefined,
              typeof window !== 'undefined' ? window.location.search : '',
            );
            navigateToHash(targetHash, { replace: true });
            return;
          }

          const fallbackPack =
            await appContainer.offlineReadingService.getOfflinePackBySlugAsync(
              slug,
              effectiveAgeGroup,
            );
          if (!active) return;
          setOfflineFallbackPack(fallbackPack);
          setIsNotFound(!fallbackPack);
          setDetail(null);
          return;
        }

        const isSameItem = detailRef.current?.item.id === res.data.item.id;
        setOfflineFallbackPack(null);
        setIsNotFound(false);
        setDetail(res.data);

        if (!isSameItem) {
          setDisplayViewCount(res.data.item.viewCount);
          setDisplayDownloadCount(res.data.item.downloadCount);
          setDisplayLikeCount(res.data.item.likeCount);
          setDownloadFeedback(null);
          setInteractionAuthNotice(null);
        } else {
          setDisplayViewCount((prev) => Math.max(prev, res.data.item.viewCount));
          setDisplayDownloadCount((prev) => Math.max(prev, res.data.item.downloadCount));
        }

        const trackingKey = `film:${res.data.item.id}:${slug}:${currentUser?.id ?? 'guest'}`;
        if (trackedKeyRef.current !== trackingKey) {
          trackedKeyRef.current = trackingKey;
          const visitorId = appContainer.visitorIdStorage.getOrCreateVisitorId();
          const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : '';
          const trackOutcome = await appContainer.viewTrackerService.trackViewAsync({
            contentId: res.data.item.id,
            userId: currentUser?.id ?? null,
            visitorId,
            userAgent,
            ageGroupId: effectiveAgeGroup?.id ?? currentUser?.ageGroupId ?? null,
            primaryTopicId: res.data.primaryRootTopicId,
          });
          if (active && trackOutcome.isCounted) {
            setDisplayViewCount((prev) => prev + 1);
          }
        }
      } catch {
        const fallbackPack =
          await appContainer.offlineReadingService.getOfflinePackBySlugAsync(
            slug,
            effectiveAgeGroup,
          );
        if (active) {
          setOfflineFallbackPack(fallbackPack);
          setIsNotFound(!fallbackPack);
          setDetail(null);
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    };

    void loadFilmDetail();
    return () => {
      active = false;
    };
  }, [slug, effectiveAgeGroup, isAgeReady, isAuthReady, isFilmsEnabled, currentUser?.id, currentUser?.ageGroupId]);

  const videoSources = useMemo(
    () => resolveVideoPlaybackSources(detail?.files ?? []),
    [detail],
  );

  const streamManifestFile = videoSources.streamManifestFile;
  const progressiveRenditions = videoSources.progressiveRenditions;
  const subtitleFiles = videoSources.subtitleFiles;

  const primaryFile = useMemo<ContentFile | null>(() => {
    if (!detail || detail.files.length === 0) {
      return null;
    }
    return (
      progressiveRenditions[0] ??
      detail.files.find(
        (f) =>
          f.kind !== ContentFileKind.Preview &&
          f.kind !== ContentFileKind.Subtitle &&
          f.kind !== ContentFileKind.StreamManifest,
      ) ??
      null
    );
  }, [detail, progressiveRenditions]);

  const attachmentFiles = useMemo<ContentFile[]>(() => {
    if (!detail) return [];
    return detail.files.filter(
      (f) => f.id !== primaryFile?.id && f.kind === ContentFileKind.Attachment,
    );
  }, [detail, primaryFile?.id]);

  const detailItemId = detail?.item.id ?? null;

  useEffect(() => {
    if (!detailItemId) {
      setMainMedia(null);
      return;
    }

    let active = true;
    const createdUrls: string[] = [];

    const loadVideoBlob = async () => {
      setIsLoadingMedia(true);
      setMainMedia(null);
      try {
        if (
          primaryFile &&
          primaryFile.storageType === FileStorageType.Local &&
          primaryFile.storageKey
        ) {
          const opened = await appContainer.filmPortalService.openPlaybackMediaAsync(
            detailItemId,
            primaryFile.storageKey,
            activeAgeGroupRef.current,
          );
          if (active && opened) {
            const copy = new Uint8Array(opened.bytes.byteLength);
            copy.set(opened.bytes);
            const blob = new Blob([copy.buffer], { type: opened.mimeType });
            const url = URL.createObjectURL(blob);
            createdUrls.push(url);
            setMainMedia({ blobUrl: url, mimeType: opened.mimeType });
          }
        }
      } finally {
        if (active) {
          setIsLoadingMedia(false);
        }
      }
    };

    void loadVideoBlob();
    return () => {
      active = false;
      for (const url of createdUrls) {
        URL.revokeObjectURL(url);
      }
    };
  }, [detailItemId, primaryFile?.id, primaryFile?.storageType, primaryFile?.storageKey]);

  const adaptiveMediaSignature = useMemo(() => {
    const manifestSig = streamManifestFile
      ? `${streamManifestFile.id}:${streamManifestFile.storageType}:${streamManifestFile.storageKey ?? ''}:${streamManifestFile.externalUrl ?? ''}:${streamManifestFile.streamProtocol ?? ''}`
      : 'none';
    const renditionsSig = progressiveRenditions
      .map(
        (f) =>
          `${f.id}:${f.storageType}:${f.storageKey ?? ''}:${f.externalUrl ?? ''}:${f.qualityLabel ?? ''}:${f.bandwidthKbps ?? ''}`,
      )
      .join('|');
    return `${manifestSig}||${renditionsSig}`;
  }, [streamManifestFile, progressiveRenditions]);

  // Resolve adaptive stream manifest & multi-quality progressive film renditions (with Blob cleanup)
  useEffect(() => {
    if (!detailItemId) {
      setStreamSource(null);
      setQualityRenditions([]);
      return;
    }

    let active = true;
    const createdUrls: string[] = [];

    const loadAdaptiveAndRenditions = async () => {
      let nextStream: { url: string; protocol: AdaptiveStreamProtocol } | null = null;

      if (streamManifestFile) {
        const protocol =
          streamManifestFile.streamProtocol ??
          detectStreamProtocol(
            streamManifestFile.externalUrl || streamManifestFile.originalFileName,
            streamManifestFile.mimeType,
          );

        if (
          streamManifestFile.storageType === FileStorageType.External &&
          streamManifestFile.externalUrl
        ) {
          const check = validateExternalUrl(streamManifestFile.externalUrl);
          if (check.isValid && check.normalizedUrl) {
            nextStream = { url: check.normalizedUrl, protocol };
          }
        } else if (streamManifestFile.storageKey) {
          const opened = await appContainer.filmPortalService.openPlaybackMediaAsync(
            detailItemId,
            streamManifestFile.storageKey,
            activeAgeGroupRef.current,
          );
          if (active && opened) {
            const copy = new Uint8Array(opened.bytes.byteLength);
            copy.set(opened.bytes);
            const blob = new Blob([copy.buffer], {
              type:
                opened.mimeType ||
                (protocol === 'dash'
                  ? 'application/dash+xml'
                  : 'application/vnd.apple.mpegurl'),
            });
            const url = URL.createObjectURL(blob);
            createdUrls.push(url);
            nextStream = { url, protocol };
          }
        }
      }

      const nextRenditions: VideoQualityRendition[] = [];
      if (progressiveRenditions.length >= 2) {
        for (let i = 0; i < progressiveRenditions.length; i += 1) {
          const file = progressiveRenditions[i];
          const label = file.qualityLabel || `${progressiveRenditions.length - i}`;
          const height = parseQualityHeight(file.qualityLabel);

          if (file.storageType === FileStorageType.External && file.externalUrl) {
            const check = validateExternalUrl(file.externalUrl);
            if (check.isValid && check.normalizedUrl) {
              nextRenditions.push({
                id: file.id,
                label,
                height,
                bandwidthKbps: file.bandwidthKbps ?? null,
                src: check.normalizedUrl,
              });
            }
          } else if (file.storageKey) {
            const opened = await appContainer.filmPortalService.openPlaybackMediaAsync(
              detailItemId,
              file.storageKey,
              activeAgeGroupRef.current,
            );
            if (active && opened) {
              const copy = new Uint8Array(opened.bytes.byteLength);
              copy.set(opened.bytes);
              const blob = new Blob([copy.buffer], { type: opened.mimeType });
              const url = URL.createObjectURL(blob);
              createdUrls.push(url);
              nextRenditions.push({
                id: file.id,
                label,
                height,
                bandwidthKbps: file.bandwidthKbps ?? null,
                src: url,
              });
            }
          }
        }
      }

      if (active) {
        setStreamSource(nextStream);
        setQualityRenditions(nextRenditions);
      }
    };

    void loadAdaptiveAndRenditions();

    return () => {
      active = false;
      for (const url of createdUrls) {
        URL.revokeObjectURL(url);
      }
    };
  }, [detailItemId, adaptiveMediaSignature]);

  const subtitleSignature = useMemo(
    () =>
      subtitleFiles
        .map(
          (f) =>
            `${f.id}:${f.storageType}:${f.storageKey ?? ''}:${f.externalUrl ?? ''}:${f.subtitleLang ?? ''}:${f.subtitleLabel ?? ''}:${f.isDefaultTrack ? '1' : '0'}`,
        )
        .join('|'),
    [subtitleFiles],
  );

  // Load local/S3 subtitle blobs, convert SRT->VTT safely, and revoke object URLs on unmount
  useEffect(() => {
    if (!detailItemId) {
      setSubtitleTracks([]);
      return;
    }

    let active = true;
    const createdUrls: string[] = [];

    const loadSubtitles = async () => {
      const resolvedTracks: VideoSubtitleTrack[] = [];
      const seenLanguages = new Set<string>();

      // Stage 44: Load managed multilingual subtitles first (full UTF-8 VTT from IndexedDB)
      try {
        const managedSubtitles =
          await appContainer.contentSubtitleService.getSubtitlesForContentAsync(detailItemId);
        if (!active) {
          return;
        }
        for (const sub of managedSubtitles) {
          const lang = sub.languageCode.trim().toLowerCase();
          const bidiVtt = applyBidiToVttText(sub.vttContent, lang);
          const blob = new Blob([bidiVtt], {
            type: 'text/vtt;charset=utf-8',
          });
          const url = URL.createObjectURL(blob);
          createdUrls.push(url);
          seenLanguages.add(lang);
          resolvedTracks.push({
            id: `sub44-${sub.id}`,
            lang,
            label: sub.label,
            src: url,
            isDefault: Boolean(sub.isDefault),
            direction: sub.direction ?? getSubtitleDirection(lang),
            vttContent: sub.vttContent,
          });
        }
      } catch {
        // Fallback gracefully to legacy Stage 33 subtitle files
      }

      // Backward compatibility: include legacy Stage 33 ContentFileKind.Subtitle entries
      for (const subFile of subtitleFiles) {
        const lang = normalizeContentLanguageCode(subFile.subtitleLang);
        if (seenLanguages.has(lang.toLowerCase())) {
          continue;
        }
        const label =
          (subFile.subtitleLabel ?? '').trim() || CONTENT_LANGUAGE_LABELS[lang];

        if (subFile.storageType === FileStorageType.External && subFile.externalUrl) {
          const check = validateExternalUrl(subFile.externalUrl);
          if (check.isValid && check.normalizedUrl) {
            seenLanguages.add(lang.toLowerCase());
            resolvedTracks.push({
              id: subFile.id,
              lang,
              label,
              src: check.normalizedUrl,
              isDefault: Boolean(subFile.isDefaultTrack),
              direction: getSubtitleDirection(lang),
            });
          }
          continue;
        }

        if (subFile.storageKey) {
          const opened = await appContainer.filmPortalService.openPlaybackMediaAsync(
            detailItemId,
            subFile.storageKey,
            activeAgeGroupRef.current,
          );
          if (!active || !opened) {
            continue;
          }
          const prepared = prepareSubtitleVttBlob(
            opened.bytes,
            subFile.originalFileName,
            opened.mimeType,
          );
          const bidiVtt = applyBidiToVttText(prepared.vttText, lang);
          const blob = new Blob([bidiVtt], {
            type: 'text/vtt;charset=utf-8',
          });
          const url = URL.createObjectURL(blob);
          createdUrls.push(url);
          seenLanguages.add(lang.toLowerCase());
          resolvedTracks.push({
            id: subFile.id,
            lang,
            label,
            src: url,
            isDefault: Boolean(subFile.isDefaultTrack),
            direction: getSubtitleDirection(lang),
            vttContent: prepared.vttText,
          });
        }
      }

      if (active) {
        setSubtitleTracks(resolvedTracks);
      }
    };

    void loadSubtitles();

    return () => {
      active = false;
      for (const url of createdUrls) {
        URL.revokeObjectURL(url);
      }
    };
  }, [detailItemId, subtitleSignature]);

  // Load age-filtered sibling translations for Other Languages switcher
  useEffect(() => {
    if (!detailItemId || !isAgeReady) {
      setSiblingTranslations([]);
      return;
    }

    let active = true;
    const loadTranslations = async () => {
      const items =
        await appContainer.contentTranslationService.getPublicTranslationsForContentAsync(
          detailItemId,
          effectiveAgeGroup,
        );
      if (active) {
        setSiblingTranslations(items);
      }
    };

    void loadTranslations();
    return () => {
      active = false;
    };
  }, [detailItemId, effectiveAgeGroup, isAgeReady]);

  const relatedThumbSignature = useMemo(() => {
    if (!detail || detail.relatedFilms.length === 0) return '';
    return detail.relatedFilms
      .map((rel) => `${rel.item.id}:${rel.item.thumbnailKey ?? ''}`)
      .join('|');
  }, [detail]);

  useEffect(() => {
    const relatedItems = detailRef.current?.relatedFilms ?? [];
    if (!relatedThumbSignature || relatedItems.length === 0) {
      setRelatedThumbUrls({});
      return;
    }

    let active = true;
    const createdUrls: string[] = [];

    const loadRelatedThumbs = async () => {
      const next: Record<number, string> = {};
      await Promise.all(
        relatedItems.map(async (rel) => {
          if (!rel.item.thumbnailKey) return;
          const media = await appContainer.fileUploadService.openPublicMediaAsync(
            rel.item.thumbnailKey,
          );
          if (!active || !media.ok || !media.bytes || !media.metadata) return;
          const copy = new Uint8Array(media.bytes.byteLength);
          copy.set(media.bytes);
          const blob = new Blob([copy.buffer], { type: media.metadata.mimeType });
          const url = URL.createObjectURL(blob);
          createdUrls.push(url);
          next[rel.item.id] = url;
        }),
      );
      if (active) {
        setRelatedThumbUrls(next);
      }
    };

    void loadRelatedThumbs();
    return () => {
      active = false;
      for (const url of createdUrls) {
        URL.revokeObjectURL(url);
      }
    };
  }, [relatedThumbSignature]);

  useEffect(() => {
    if (!detailItemId || !isAuthReady) {
      setLiked(false);
      setBookmarked(false);
      return;
    }

    let active = true;
    void (async () => {
      const state = await appContainer.interactionService.getUserContentInteractionStateAsync(
        currentUser,
        detailItemId,
      );
      if (active) {
        setLiked(state.liked);
        setBookmarked(state.bookmarked);
        setDisplayLikeCount(state.likeCount);
        setInteractionAuthNotice(null);
      }
    })();

    return () => {
      active = false;
    };
  }, [detailItemId, currentUser, isAuthReady]);

  const buildFilmReturnPath = (): string => {
    if (!detail) return '#/films';
    return `#/films/${encodeURIComponent(detail.item.slug)}`;
  };

  const handleCopyLink = async () => {
    const shareUrl = typeof window !== 'undefined' ? window.location.href : currentRoute;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        setShareFeedback({ type: 'success', text: t('contentDetail.share.copiedMessage') });
        return;
      }
      if (typeof document !== 'undefined') {
        const textarea = document.createElement('textarea');
        textarea.value = shareUrl;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        const copied = document.execCommand('copy');
        document.body.removeChild(textarea);
        if (copied) {
          setShareFeedback({ type: 'success', text: t('contentDetail.share.copiedMessage') });
          return;
        }
      }
      setShareFeedback({ type: 'error', text: t('contentDetail.share.copyError') });
    } catch {
      setShareFeedback({ type: 'error', text: t('contentDetail.share.copyError') });
    }
  };

  const handleNativeShare = async () => {
    if (!detail) return;
    const shareUrl = typeof window !== 'undefined' ? window.location.href : currentRoute;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: detail.item.title,
          text: detail.item.summary,
          url: shareUrl,
        });
        setShareFeedback({ type: 'success', text: t('contentDetail.share.sharedMessage') });
        return;
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') {
          return;
        }
      }
    }
    await handleCopyLink();
  };

  const handleToggleLike = async () => {
    if (!detail) return;
    if (!currentUser || !currentUser.isActive) {
      setInteractionAuthNotice(t('contentDetail.interaction.likeAuthRequired'));
      return;
    }
    setInteractionAuthNotice(null);
    setIsTogglingLike(true);
    try {
      const res = await appContainer.interactionService.toggleLikeAsync(
        currentUser,
        detail.item.id,
      );
      if (res.ok) {
        setLiked(res.liked);
        setDisplayLikeCount(res.likeCount);
      } else if (res.errorCode === 'AUTH_REQUIRED') {
        setInteractionAuthNotice(t('contentDetail.interaction.likeAuthRequired'));
      }
    } finally {
      setIsTogglingLike(false);
    }
  };

  const handleToggleBookmark = async () => {
    if (!detail) return;
    if (!currentUser || !currentUser.isActive) {
      setInteractionAuthNotice(t('contentDetail.interaction.bookmarkAuthRequired'));
      return;
    }
    setInteractionAuthNotice(null);
    setIsTogglingBookmark(true);
    try {
      const res = await appContainer.interactionService.toggleBookmarkAsync(
        currentUser,
        detail.item.id,
      );
      if (res.ok) {
        setBookmarked(res.bookmarked);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('meraj:bookmarks-changed'));
        }
      } else if (res.errorCode === 'AUTH_REQUIRED') {
        setInteractionAuthNotice(t('contentDetail.interaction.bookmarkAuthRequired'));
      }
    } finally {
      setIsTogglingBookmark(false);
    }
  };

  const handleDownloadFile = async (file: ContentFile) => {
    if (!detail) return;
    const returnPath = buildFilmReturnPath();
    if (!currentUser || !currentUser.isActive) {
      navigateToHash(`/account/login?returnUrl=${encodeURIComponent(returnPath)}`);
      return;
    }

    setDownloadingFileId(file.id);
    setDownloadFeedback(null);
    try {
      const res = await appContainer.downloadService.createSignedDownloadLinkAsync({
        currentUser,
        contentId: detail.item.id,
        fileId: file.id,
        activeAgeGroup: effectiveAgeGroup,
        returnUrl: returnPath,
      });

      if (!res.ok) {
        if (res.errorCode === 'AUTH_REQUIRED' && res.redirectUrl) {
          navigateToHash(res.redirectUrl);
          return;
        }
        const errorKey = `contentDetail.download.error.${res.errorCode}` as ResourceKey;
        setDownloadFeedback({ type: 'error', text: t(errorKey) });
        return;
      }

      navigateToHash(res.downloadUrl);
    } finally {
      setDownloadingFileId(null);
    }
  };

  const handleCopySignedTempLink = async (file: ContentFile) => {
    if (!detail || !currentUser || !currentUser.isActive) return;
    setDownloadingFileId(file.id);
    setDownloadFeedback(null);
    try {
      const res = await appContainer.downloadService.createSignedDownloadLinkAsync({
        currentUser,
        contentId: detail.item.id,
        fileId: file.id,
        activeAgeGroup: effectiveAgeGroup,
        returnUrl: buildFilmReturnPath(),
      });
      if (!res.ok) {
        const errorKey = `contentDetail.download.error.${res.errorCode}` as ResourceKey;
        setDownloadFeedback({ type: 'error', text: t(errorKey) });
        return;
      }
      const fullUrl =
        typeof window !== 'undefined'
          ? `${window.location.origin}${window.location.pathname}${res.downloadUrl}`
          : res.downloadUrl;
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(fullUrl);
        setDownloadFeedback({ type: 'success', text: t('contentDetail.download.copiedTempLink') });
        return;
      }
      if (typeof document !== 'undefined') {
        const textarea = document.createElement('textarea');
        textarea.value = fullUrl;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        const copied = document.execCommand('copy');
        document.body.removeChild(textarea);
        if (copied) {
          setDownloadFeedback({ type: 'success', text: t('contentDetail.download.copiedTempLink') });
          return;
        }
      }
      setDownloadFeedback({ type: 'error', text: t('contentDetail.share.copyError') });
    } finally {
      setDownloadingFileId(null);
    }
  };

  if (!isAgeReady || !isAuthReady || isLoading) {
    return (
      <MainLayout currentRoute={currentRoute}>
        <div className="max-w-5xl mx-auto px-3 sm:px-6 lg:px-8 py-10">
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-8 text-center text-sm text-[var(--color-muted)]">
            {t('films.portal.loading')}
          </div>
        </div>
      </MainLayout>
    );
  }

  if ((isNotFound || !detail) && offlineFallbackPack) {
    return (
      <MainLayout currentRoute={currentRoute}>
        <div className="max-w-5xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-6">
          <div
            role="status"
            className="rounded-[var(--radius-control)] border border-[var(--color-info-border)] bg-[var(--color-info-bg)] text-[var(--color-info-text)] px-4 py-3 flex items-center gap-2 text-xs sm:text-sm font-medium"
          >
            <CloudOff className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('offline.viewer.fallbackNotice')}</span>
          </div>

          <header className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-8 space-y-3">
            <h1 className="text-xl sm:text-3xl font-bold text-[var(--color-text)] leading-snug">
              {offlineFallbackPack.title}
            </h1>
            <p className="text-sm sm:text-base text-[var(--color-muted)] leading-relaxed">
              {offlineFallbackPack.summary}
            </p>
          </header>

          {offlineFallbackPack.bodyHtml && (
            <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-8">
              <SanitizedArticleBody
                html={offlineFallbackPack.bodyHtml}
                highlights={studyAndOffline.articleHighlights}
                onCreateHighlight={studyAndOffline.handleCreateHighlightFromBody}
                onSelectHighlight={studyAndOffline.setHighlightedEntryId}
              />
            </section>
          )}

          <Suspense fallback={null}>
            <LazyStudyToolsPanel
              contentId={offlineFallbackPack.contentId}
              contentSlug={offlineFallbackPack.slug}
              contentTitle={offlineFallbackPack.title}
              entries={studyAndOffline.studyEntries}
              isLoading={studyAndOffline.isLoadingStudy}
              draftHighlight={studyAndOffline.draftHighlight}
              highlightedEntryId={studyAndOffline.highlightedEntryId}
              onClearDraft={studyAndOffline.clearDraft}
              onCreateEntry={studyAndOffline.createStudyEntry}
              onUpdateEntry={studyAndOffline.updateStudyEntry}
              onDeleteEntry={studyAndOffline.deleteStudyEntry}
            />
          </Suspense>
        </div>
      </MainLayout>
    );
  }

  if (!isFilmsEnabled || isNotFound || !detail) {
    return <NotFoundPage currentRoute={currentRoute} />;
  }

  const { item, filmInfo } = detail;
  const runtimeMinutes = filmInfo.runtimeMinutes ?? item.readWatchMinutes ?? null;
  const embedUrl =
    primaryFile && primaryFile.externalUrl
      ? appContainer.filmPortalService.resolveEmbedUrl(primaryFile.externalUrl)
      : null;

  const breadcrumbItems: BreadcrumbItem[] = [
    { label: t('catalog.breadcrumb.home'), href: '#/' },
    { label: t('filmDetail.breadcrumb.portal'), href: '#/films' },
    ...detail.topicBreadcrumbChain.map((topic) => ({
      label: topic.name,
      href: `#/content?topics=${topic.id}`,
    })),
    { label: item.title },
  ];

  const ageTargetsDisplay =
    detail.targetAgeGroups.length > 0
      ? detail.targetAgeGroups.map((ag) => ag.name).join(t('homePreview.targetListSeparator'))
      : t('contentDetail.meta.allAges');

  const isMemberLoggedIn = Boolean(currentUser && currentUser.isActive);
  const canCreateStory = appContainer.storyService.canUserGenerateStory(
    currentUser,
    isStoryGeneratorEnabled,
  );
  const storyTopicName =
    detail.topics[0]?.name ??
    detail.topicBreadcrumbChain[detail.topicBreadcrumbChain.length - 1]?.name ??
    null;

  return (
    <MainLayout currentRoute={currentRoute}>
      <div className="max-w-5xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-6 sm:space-y-8">
        <Breadcrumb items={breadcrumbItems} ariaLabel={t('catalog.breadcrumb.ariaLabel')} />

        {isRedirectedLanding && !redirectNoticeDismissed && (
          <Alert
            variant="info"
            message={t('contentDetail.redirectedNotice')}
            onDismiss={() => setRedirectNoticeDismissed(true)}
          />
        )}

        {/* Stage 48: Admin visual placement slot above film detail header */}
        <VisualElementSlot slot="content_detail_header" />

        {/* Film Hero Metadata Header */}
        <header className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-8 space-y-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:text-sm text-[var(--color-muted)] tabular-nums-strict">
            {filmInfo.isWeeklyPick && (
              <>
                <span className="inline-flex items-center gap-1 font-bold text-[var(--color-primary)]">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{t('filmDetail.meta.weeklyPickTag')}</span>
                </span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span className="font-semibold text-[var(--color-primary)]">
              {t('filmDetail.meta.kindLabel')}: {t(getKindLabelKey(filmInfo.kind))}
            </span>
            {filmInfo.releaseYear !== null && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  {t('filmDetail.meta.releaseYear', {
                    year: toPersianDigits(filmInfo.releaseYear),
                  })}
                </span>
              </>
            )}
            {((typeof item.durationSeconds === 'number' && item.durationSeconds > 0) ||
              (typeof runtimeMinutes === 'number' && runtimeMinutes > 0)) && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {typeof item.durationSeconds === 'number' && item.durationSeconds > 0
                      ? formatDurationSeconds(item.durationSeconds, true)
                      : t('filmDetail.meta.runtimeMinutes', {
                          minutes: toPersianDigits(runtimeMinutes ?? 0),
                        })}
                  </span>
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>
              {t('contentDetail.meta.publishedAt')}:{' '}
              {formatJalaliDatePersian(item.publishedAt ?? item.createdAt)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <Eye className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {t('contentDetail.meta.viewCount', {
                  count: toPersianDigits(displayViewCount),
                })}
              </span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {t('contentDetail.meta.downloadCount', {
                  count: toPersianDigits(displayDownloadCount),
                })}
              </span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <Heart
                className={`w-3.5 h-3.5 shrink-0 ${liked ? 'fill-current text-[var(--color-primary)]' : ''}`}
                aria-hidden="true"
              />
              <span>
                {t('contentDetail.meta.likeCount', {
                  count: toPersianDigits(displayLikeCount),
                })}
              </span>
            </span>
            {normalizeImpactTier(item, detail.impactLevel ? [detail.impactLevel] : undefined) ===
              'nab' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-bold rounded-[var(--radius-control)] bg-[var(--color-primary-button)] text-[var(--color-on-primary)]">
                  {t('content.impactTier.nab')}
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>
              {t('contentDetail.meta.targetAges')}: {ageTargetsDisplay}
            </span>
          </div>

          <h1 className="text-xl sm:text-3xl font-bold text-[var(--color-text)] leading-snug text-balance">
            {item.title}
          </h1>

          <p className="text-sm sm:text-base text-[var(--color-muted)] leading-relaxed max-w-3xl">
            {item.summary}
          </p>

          <ContentTranslationsBar translations={siblingTranslations} />

          {filmInfo.ageRatingNote && (
            <div className="rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface-alt)] px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm">
              <ShieldAlert
                className="w-4 h-4 text-[var(--color-primary)] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-0.5">
                <p className="font-bold text-[var(--color-text)]">
                  {t('filmDetail.meta.ageNoteHeading')}
                </p>
                <p className="text-[var(--color-muted)] leading-relaxed">
                  {filmInfo.ageRatingNote}
                </p>
              </div>
            </div>
          )}

          {/* Like, Bookmark, Share & Copy Actions */}
          <div className="pt-3 border-t border-[var(--color-border)] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant={liked ? 'primary' : 'outline'}
                  size="sm"
                  disabled={isTogglingLike}
                  aria-pressed={liked}
                  onClick={() => void handleToggleLike()}
                  startIcon={<Heart className={`w-4 h-4 ${liked ? 'fill-current' : ''}`} />}
                >
                  <span>
                    {liked
                      ? t('contentDetail.interaction.likedButton')
                      : t('contentDetail.interaction.likeButton')}
                  </span>
                  <span className="ms-1.5 text-xs font-bold tabular-nums-strict">
                    ({toPersianDigits(displayLikeCount)})
                  </span>
                </Button>

                <Button
                  variant={bookmarked ? 'primary' : 'outline'}
                  size="sm"
                  disabled={isTogglingBookmark}
                  aria-pressed={bookmarked}
                  onClick={() => void handleToggleBookmark()}
                  startIcon={
                    <Bookmark className={`w-4 h-4 ${bookmarked ? 'fill-current' : ''}`} />
                  }
                >
                  {bookmarked
                    ? t('contentDetail.interaction.bookmarkedButton')
                    : t('contentDetail.interaction.bookmarkButton')}
                </Button>

                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleNativeShare()}
                  startIcon={<Share2 className="w-4 h-4" />}
                >
                  {t('contentDetail.share.button')}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void handleCopyLink()}
                  startIcon={
                    shareFeedback?.type === 'success' ? (
                      <Check className="w-4 h-4" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )
                  }
                >
                  {t('contentDetail.share.copyButton')}
                </Button>
                {canCreateStory && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsStoryModalOpen(true)}
                    startIcon={<ImageIcon className="w-4 h-4" />}
                  >
                    {t('story.action.createButton')}
                  </Button>
                )}
                <Button
                  variant={studyAndOffline.isSavedOffline ? 'primary' : 'outline'}
                  size="sm"
                  disabled={studyAndOffline.isTogglingOffline}
                  aria-pressed={studyAndOffline.isSavedOffline}
                  onClick={() => void studyAndOffline.handleToggleOfflineSave()}
                  startIcon={
                    studyAndOffline.isSavedOffline ? (
                      <Check className="w-4 h-4" />
                    ) : (
                      <HardDriveDownload className="w-4 h-4" />
                    )
                  }
                >
                  {studyAndOffline.isSavedOffline
                    ? t('offline.action.savedButton')
                    : t('offline.action.saveButton')}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsOfflineBundleModalOpen(true)}
                  startIcon={<Archive className="w-4 h-4" />}
                >
                  {t('educator47.bundle.openButton')}
                </Button>
              </div>

              {(shareFeedback || studyAndOffline.offlineNotice) && (
                <p
                  role="status"
                  className={`text-xs font-medium ${
                    shareFeedback?.type === 'error'
                      ? 'text-[var(--color-error-text)]'
                      : 'text-[var(--color-success-text)]'
                  }`}
                >
                  {studyAndOffline.offlineNotice ?? shareFeedback?.text}
                </p>
              )}
            </div>

            {interactionAuthNotice && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] text-xs sm:text-sm"
              >
                <span className="text-[var(--color-text)] font-medium">
                  {interactionAuthNotice}
                </span>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() =>
                    navigateToHash(
                      `/account/login?returnUrl=${encodeURIComponent(buildFilmReturnPath())}`,
                    )
                  }
                >
                  {t('contentDetail.interaction.loginLinkAction')}
                </Button>
              </div>
            )}
          </div>
        </header>

        {/* Dedicated Cinema Player & Signed Member Download Bar */}
        <div className="space-y-3">
          <VideoPlayerBox
            contentId={item.id}
            blobUrl={mainMedia?.blobUrl ?? null}
            externalUrl={primaryFile?.externalUrl ?? null}
            embedUrl={embedUrl}
            title={item.title}
            fileName={primaryFile?.originalFileName ?? streamManifestFile?.originalFileName}
            sizeBytes={primaryFile?.sizeBytes}
            isLoading={isLoadingMedia}
            subtitleTracks={subtitleTracks}
            streamUrl={streamSource?.url ?? null}
            streamProtocol={streamSource?.protocol ?? null}
            qualityRenditions={qualityRenditions}
            seekRequest={studyAndOffline.seekRequest}
            timestampMarkers={studyAndOffline.timestampMarkers}
            onAddTimestampBookmark={studyAndOffline.handleAddTimestampBookmark}
            onTimeChange={studyAndOffline.setCurrentMediaSeconds}
            initialSeekSeconds={effectiveInitialSeek.seconds}
            initialSeekSource={effectiveInitialSeek.source}
            resumePositionSeconds={resumePositionSeconds}
            onRestartFromBeginning={handleRestartFromBeginning}
            onPlaybackProgress={handlePlaybackProgress}
            shareRouteHash={`/films/${encodeURIComponent(item.slug)}`}
          />

          {primaryFile &&
            primaryFile.storageType !== FileStorageType.External &&
            primaryFile.isDownloadable && (
              <div className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3.5 sm:px-5 shadow-[var(--shadow-card)] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={downloadingFileId === primaryFile.id}
                      onClick={() => void handleDownloadFile(primaryFile)}
                      startIcon={
                        isMemberLoggedIn ? (
                          <Download className="w-4 h-4" />
                        ) : (
                          <Lock className="w-4 h-4" />
                        )
                      }
                    >
                      {downloadingFileId === primaryFile.id
                        ? t('contentDetail.download.preparing')
                        : t('contentDetail.download.mainButton')}
                    </Button>

                    {isMemberLoggedIn ? (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={downloadingFileId === primaryFile.id}
                        onClick={() => void handleCopySignedTempLink(primaryFile)}
                        startIcon={<Copy className="w-4 h-4" />}
                      >
                        {t('contentDetail.download.copyTempLink')}
                      </Button>
                    ) : (
                      <span className="text-xs font-medium text-[var(--color-muted)]">
                        {t('contentDetail.download.membersOnlyHint')}
                      </span>
                    )}
                  </div>

                  <span className="text-xs text-[var(--color-muted)]">
                    {t('contentDetail.download.validityHint')}
                  </span>
                </div>

                {downloadFeedback && (
                  <p
                    role="status"
                    className={`text-xs font-medium ${
                      downloadFeedback.type === 'success'
                        ? 'text-[var(--color-success-text)]'
                        : 'text-[var(--color-error-text)]'
                    }`}
                  >
                    {downloadFeedback.text}
                  </p>
                )}
              </div>
            )}
        </div>

        {/* Stage 42: Full Content Identity Card (شناسنامه کامل اثر) */}
        <ContentIdentityCard
          item={item}
          impactLevel={detail.impactLevel}
          targetAgeGroups={detail.targetAgeGroups}
          topics={detail.topics}
          topicBreadcrumbChain={detail.topicBreadcrumbChain}
          tags={detail.tags}
          persons={detail.persons}
          sources={detail.sources}
          filmReleaseYear={filmInfo.releaseYear}
          filmRuntimeMinutes={runtimeMinutes}
        />

        {/* Supplemental Film Review / Synopsis Body */}
        {detail.sanitizedBodyHtml && (
          <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-8 space-y-4">
            <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)] pb-3 border-b border-[var(--color-border)]">
              {t('contentDetail.article.title')}
            </h2>
            <SanitizedArticleBody
              html={detail.sanitizedBodyHtml}
              highlights={studyAndOffline.articleHighlights}
              onCreateHighlight={studyAndOffline.handleCreateHighlightFromBody}
              onSelectHighlight={studyAndOffline.setHighlightedEntryId}
            />
          </section>
        )}

        {/* Stage 35: Lazy-loaded Deep Study Tools Panel */}
        <Suspense fallback={null}>
          <LazyStudyToolsPanel
            contentId={item.id}
            contentSlug={item.slug}
            contentTitle={item.title}
            supportsTimestamps
            currentMediaSeconds={studyAndOffline.currentMediaSeconds}
            entries={studyAndOffline.studyEntries}
            isLoading={studyAndOffline.isLoadingStudy}
            draftHighlight={studyAndOffline.draftHighlight}
            draftTimestampSeconds={studyAndOffline.draftTimestampSeconds}
            highlightedEntryId={studyAndOffline.highlightedEntryId}
            onClearDraft={studyAndOffline.clearDraft}
            onCreateEntry={studyAndOffline.createStudyEntry}
            onUpdateEntry={studyAndOffline.updateStudyEntry}
            onDeleteEntry={studyAndOffline.deleteStudyEntry}
            onSeekTimestamp={studyAndOffline.handleSeekTimestamp}
          />
        </Suspense>

        {/* Attachment Files */}
        {attachmentFiles.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)]">
              {t('contentDetail.attachments.title')}
            </h2>
            <div className="space-y-3">
              {attachmentFiles.map((att) => (
                <DocumentAttachmentCard
                  key={att.id}
                  file={att}
                  variant="document"
                  isMemberLoggedIn={isMemberLoggedIn}
                  onDownload={(f) => void handleDownloadFile(f)}
                  isDownloading={downloadingFileId === att.id}
                  buttonLabelKey="contentDetail.download.attachmentButton"
                />
              ))}
            </div>
          </section>
        )}

        {/* Verified Sources Box */}
        <section
          aria-labelledby="film-verified-sources-heading"
          className="bg-[var(--color-surface-alt)] border border-[var(--color-border-strong)] rounded-[var(--radius-card)] p-5 sm:p-7 space-y-4"
        >
          <div className="flex items-start gap-3 pb-3 border-b border-[var(--color-border)]">
            <div className="w-10 h-10 rounded-[var(--radius-control)] bg-[var(--color-surface)] border border-[var(--color-border)] flex items-center justify-center shrink-0">
              <BookMarked className="w-5 h-5 text-[var(--color-primary)]" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2
                id="film-verified-sources-heading"
                className="text-base sm:text-lg font-bold text-[var(--color-text)]"
              >
                {t('contentDetail.sources.title')}
              </h2>
              <p className="text-xs sm:text-sm text-[var(--color-muted)]">
                {t('contentDetail.sources.subtitle')}
              </p>
            </div>
          </div>

          {detail.sources.length === 0 ? (
            <p className="text-sm text-[var(--color-muted)]">{t('contentDetail.sources.empty')}</p>
          ) : (
            <ol className="space-y-3">
              {detail.sources.map((src, index) => (
                <li
                  key={src.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] border border-[var(--color-border)]"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="w-7 h-7 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] flex items-center justify-center text-xs font-bold text-[var(--color-primary)] tabular-nums-strict shrink-0">
                      {toPersianDigits(index + 1)}
                    </span>
                    <div className="space-y-1 min-w-0">
                      <p className="text-sm font-semibold text-[var(--color-text)] leading-snug break-words">
                        {src.title}
                      </p>
                      {src.note && (
                        <p className="text-xs text-[var(--color-muted)] leading-relaxed break-words">
                          {t('contentDetail.sources.notePrefix')}: {src.note}
                        </p>
                      )}
                    </div>
                  </div>

                  {src.url && (
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-semibold text-[var(--color-primary)] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
                    >
                      <span>{t('contentDetail.sources.openLink')}</span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  )}
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* Clickable Taxonomy Metadata */}
        {(detail.topics.length > 0 || detail.tags.length > 0 || detail.persons.length > 0) && (
          <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-5 sm:p-6 space-y-4">
            {detail.topics.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-[var(--color-muted)] min-w-[75px]">
                  {t('contentDetail.taxonomy.topicsTitle')}:
                </span>
                {detail.topics.map((topic) => (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => navigateToHash(`/content?topics=${topic.id}`)}
                    className="min-h-[36px] px-3 py-1 text-xs font-medium rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] text-[var(--color-text)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] transition-colors whitespace-nowrap"
                  >
                    {topic.name}
                  </button>
                ))}
              </div>
            )}

            {detail.tags.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-[var(--color-muted)] min-w-[75px]">
                  {t('contentDetail.taxonomy.tagsTitle')}:
                </span>
                {detail.tags.map((tag) => (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => navigateToHash(`/content?tags=${tag.id}`)}
                    className="min-h-[36px] px-3 py-1 text-xs font-medium rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] text-[var(--color-text)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] transition-colors whitespace-nowrap"
                  >
                    {tag.name}
                  </button>
                ))}
              </div>
            )}

            {detail.persons.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-[var(--color-muted)] min-w-[75px]">
                  {t('contentDetail.taxonomy.personsTitle')}:
                </span>
                {detail.persons.map((person) => (
                  <button
                    key={person.id}
                    type="button"
                    onClick={() => navigateToHash(`/content?persons=${person.id}`)}
                    className="min-h-[36px] px-3 py-1 text-xs font-medium rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] text-[var(--color-text)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] transition-colors whitespace-nowrap"
                  >
                    {person.name}
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Related Films (Max 6, strictly age-filtered & hidden when empty) */}
        {detail.relatedFilms.length > 0 && (
          <section className="space-y-4 pt-2">
            <div className="flex items-center gap-2">
              <FilmIcon className="w-5 h-5 text-[var(--color-primary)] shrink-0" aria-hidden="true" />
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-[var(--color-text)]">
                  {t('filmDetail.related.title')}
                </h2>
                <p className="text-xs sm:text-sm text-[var(--color-muted)]">
                  {t('filmDetail.related.subtitle')}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
              {detail.relatedFilms.map((rel) => (
                <ContentCard
                  key={rel.item.id}
                  title={rel.item.title}
                  formatLabel={t(getKindLabelKey(rel.filmInfo.kind))}
                  durationMinutes={rel.filmInfo.runtimeMinutes ?? rel.item.readWatchMinutes ?? 0}
                  durationSeconds={rel.item.durationSeconds ?? null}
                  topicLabel={rel.primaryTopicName ?? t('catalog.generalTopic')}
                  summary={rel.item.summary}
                  thumbnailUrl={relatedThumbUrls[rel.item.id]}
                  thumbnailAlt={rel.item.title}
                  isNab={normalizeImpactTier(rel.item) === 'nab'}
                  isElite={normalizeAudienceLevel(rel.item.audienceLevel) === 'elite'}
                  isInternational={Boolean(rel.item.isInternational)}
                  onSelect={() =>
                    navigateToHash(`/films/${encodeURIComponent(rel.item.slug)}`)
                  }
                />
              ))}
            </div>
          </section>
        )}

        {/* Advisory Poll Box (Stage 46) */}
        <ContentAdvisoryPollBox content={detail.item} />

        {/* Comments Section */}
        <ContentCommentsSection contentId={detail.item.id} contentSlug={detail.item.slug} />

        {/* Back Actions */}
        <div className="pt-2 flex flex-wrap items-center gap-3">
          <Button
            variant="primary"
            onClick={() => navigateToHash('/films')}
            startIcon={<ArrowRight className="w-4 h-4" />}
          >
            {t('filmDetail.backToPortal')}
          </Button>
          <Button
            variant="outline"
            onClick={() => navigateToHash(`/content/${encodeURIComponent(item.slug)}`)}
          >
            {t('filmDetail.backToBank')}
          </Button>
        </div>
      </div>

      {canCreateStory && (
        <StoryGeneratorModal
          open={isStoryModalOpen}
          onClose={() => setIsStoryModalOpen(false)}
          content={item}
          topicName={storyTopicName}
          currentUser={currentUser}
          activeAgeGroup={effectiveAgeGroup}
          siteTitle={siteTitle}
        />
      )}

      <OfflineBundleModal
        isOpen={isOfflineBundleModalOpen}
        contentId={item.id}
        contentTitle={item.title}
        onClose={() => setIsOfflineBundleModalOpen(false)}
      />
    </MainLayout>
  );
}
