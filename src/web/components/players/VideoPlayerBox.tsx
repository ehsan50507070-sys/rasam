import {
  BookmarkPlus,
  Captions,
  Check,
  ExternalLink,
  Film,
  Link2,
  Play,
  RotateCcw,
  Settings2,
  SlidersHorizontal,
} from 'lucide-react';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AdaptiveStreamProtocol } from '../../../core/domain/content';
import {
  DEFAULT_SUBTITLE_APPEARANCE_PREFS,
  type SubtitleAppearancePrefs,
  type SubtitleBackgroundMode,
  type SubtitleFontSizeOption,
} from '../../../core/domain/subtitles';
import {
  detectStreamProtocol,
  parseQualityHeight,
  pickRecommendedQualityIndex,
  type AdaptiveQualityLevel,
  type NetworkConnectionHint,
} from '../../../core/services/adaptiveStreamService';
import {
  buildTimestampedContentUrl,
  clampSeekTargetSeconds,
  copyTextToClipboardSafe,
  formatTimestampClock,
} from '../../../core/services/mediaTimestampService';
import { formatStudyTimestamp } from '../../../core/services/studyToolsService';
import {
  applyBidiToVttText,
  getSubtitleDirection,
  normalizeBidiCueText,
  parseVttCues,
  type ParsedSubtitleCue,
} from '../../../core/services/subtitleToolService';
import { formatFileSizeParts, toPersianDigits } from '../../resources/formatters';
import { getActiveLanguage, t } from '../../resources/i18n';
import {
  attachAdaptiveStreamAsync,
  type AdaptiveStreamController,
  type LiveAdaptiveLevel,
} from './adaptiveStreamLoader';

export const SUBTITLE_PREF_STORAGE_KEY = 'rassam_subtitle_pref_v1';
export const SUBTITLE_APPEARANCE_STORAGE_KEY = 'rassam_subtitle_appearance_v1';
export const VIDEO_QUALITY_PREF_STORAGE_KEY = 'rassam_video_quality_pref_v1';

export interface VideoSubtitleTrack {
  id: number | string;
  lang: string;
  label: string;
  src: string;
  isDefault?: boolean;
  direction?: 'rtl' | 'ltr';
  vttContent?: string;
}

export interface VideoQualityRendition {
  id: number | string;
  label: string;
  height?: number | null;
  bandwidthKbps?: number | null;
  src: string;
}

export interface MediaTimestampMarker {
  id: number;
  seconds: number;
  label: string;
}

export interface VideoPlayerBoxProps {
  blobUrl: string | null;
  externalUrl: string | null;
  embedUrl: string | null;
  title: string;
  fileName?: string;
  sizeBytes?: number | null;
  isLoading: boolean;
  subtitleTracks?: VideoSubtitleTrack[];
  streamUrl?: string | null;
  streamProtocol?: AdaptiveStreamProtocol | null;
  qualityRenditions?: VideoQualityRendition[];
  seekRequest?: { seconds: number; nonce: number } | null;
  seekToSeconds?: number | null;
  timestampMarkers?: readonly MediaTimestampMarker[];
  onAddTimestampBookmark?: (currentSeconds: number) => void;
  onTimeChange?: (currentSeconds: number) => void;
  /** Stage 47: Educator deep-link, resume playback & copy timestamp link */
  contentId?: number | string;
  initialSeekSeconds?: number | null;
  initialSeekSource?: 'url' | 'resume' | 'none';
  resumePositionSeconds?: number | null;
  onRestartFromBeginning?: () => void;
  onPlaybackProgress?: (
    positionSeconds: number,
    durationSeconds: number,
    options?: { forceFlush?: boolean; ended?: boolean },
  ) => void;
  /** Club 4-A anti-cheat: emits real cumulative played delta seconds (excludes seeks/scrubbing) */
  onRealPlaybackTick?: (playedDeltaSeconds: number, durationSeconds: number) => void;
  shareRouteHash?: string;
}

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2] as const;

interface NavigatorWithConnection extends Navigator {
  connection?: {
    effectiveType?: string;
    downlink?: number;
    saveData?: boolean;
  };
}

function readBrowserNetworkHint(): NetworkConnectionHint {
  if (typeof navigator === 'undefined') {
    return {};
  }
  const conn = (navigator as NavigatorWithConnection).connection;
  if (!conn) {
    return {};
  }
  return {
    effectiveType: typeof conn.effectiveType === 'string' ? conn.effectiveType : undefined,
    downlinkMbps:
      typeof conn.downlink === 'number' && Number.isFinite(conn.downlink)
        ? conn.downlink
        : undefined,
    saveData: Boolean(conn.saveData),
  };
}

function readSavedPref(key: string): string | null {
  if (typeof window === 'undefined' || !window.localStorage) {
    return null;
  }
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeSavedPref(key: string, value: string): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

function readSubtitleAppearancePrefs(): SubtitleAppearancePrefs {
  const raw = readSavedPref(SUBTITLE_APPEARANCE_STORAGE_KEY);
  if (!raw) {
    return { ...DEFAULT_SUBTITLE_APPEARANCE_PREFS };
  }
  try {
    const parsed = JSON.parse(raw) as Partial<SubtitleAppearancePrefs>;
    const fontSize: SubtitleFontSizeOption =
      parsed.fontSize === 'sm' || parsed.fontSize === 'md' || parsed.fontSize === 'lg'
        ? parsed.fontSize
        : DEFAULT_SUBTITLE_APPEARANCE_PREFS.fontSize;
    const backgroundMode: SubtitleBackgroundMode =
      parsed.backgroundMode === 'hardsub' || parsed.backgroundMode === 'transparent'
        ? parsed.backgroundMode
        : DEFAULT_SUBTITLE_APPEARANCE_PREFS.backgroundMode;
    return { fontSize, backgroundMode };
  } catch {
    return { ...DEFAULT_SUBTITLE_APPEARANCE_PREFS };
  }
}

function writeSubtitleAppearancePrefs(prefs: SubtitleAppearancePrefs): void {
  writeSavedPref(SUBTITLE_APPEARANCE_STORAGE_KEY, JSON.stringify(prefs));
}

/**
 * Stage 44 deterministic initial subtitle priority:
 * 1. Saved user preference (localStorage) — including explicit 'off'
 * 2. Active UI language (fa / en)
 * 3. Clip default track (isDefault)
 * 4. Otherwise 'off'
 */
export function resolveInitialSubtitleTrackId(
  tracks: readonly VideoSubtitleTrack[],
  uiLanguageOverride?: string,
  savedPrefOverride?: string | null,
): string {
  if (tracks.length === 0) {
    return 'off';
  }
  const savedPref =
    savedPrefOverride !== undefined
      ? savedPrefOverride
      : readSavedPref(SUBTITLE_PREF_STORAGE_KEY);
  if (savedPref === 'off') {
    return 'off';
  }
  if (savedPref) {
    const prefMatch = tracks.find(
      (track) => track.lang.toLowerCase() === savedPref.toLowerCase(),
    );
    if (prefMatch) {
      return String(prefMatch.id);
    }
  }
  const uiLang = (uiLanguageOverride ?? getActiveLanguage()).trim().toLowerCase();
  if (uiLang) {
    const uiMatch = tracks.find((track) => track.lang.toLowerCase() === uiLang);
    if (uiMatch) {
      return String(uiMatch.id);
    }
  }
  const defaultTrack = tracks.find((track) => Boolean(track.isDefault));
  if (defaultTrack) {
    return String(defaultTrack.id);
  }
  return 'off';
}

export interface TextTrackLike {
  mode: string;
}

/**
 * Stage 44 clash-free switching: explicitly disables every non-selected TextTrack
 * and enables ONLY the selected track index (or disables all when targetIndex < 0).
 */
export function syncExclusiveTextTracks(
  textTracks: ArrayLike<TextTrackLike | undefined> | null | undefined,
  targetIndex: number,
): void {
  if (!textTracks) {
    return;
  }
  for (let i = 0; i < textTracks.length; i += 1) {
    const textTrack = textTracks[i];
    if (!textTrack) {
      continue;
    }
    textTrack.mode = i === targetIndex ? 'showing' : 'disabled';
  }
}

function renderSafeSubtitleLine(line: string, lineIndex: number) {
  // Only render safe bare <b>, <i>, <u> tags as React nodes — zero raw HTML injection
  const tokenRegex = /(<\/?(?:b|i|u)>)/gi;
  const tokens = line.split(tokenRegex);
  let bold = false;
  let italic = false;
  let underline = false;

  return (
    <span key={`line-${lineIndex}`} className="block">
      {tokens.map((token, idx) => {
        const lower = token.toLowerCase();
        if (lower === '<b>') {
          bold = true;
          return null;
        }
        if (lower === '</b>') {
          bold = false;
          return null;
        }
        if (lower === '<i>') {
          italic = true;
          return null;
        }
        if (lower === '</i>') {
          italic = false;
          return null;
        }
        if (lower === '<u>') {
          underline = true;
          return null;
        }
        if (lower === '</u>') {
          underline = false;
          return null;
        }
        if (!token) {
          return null;
        }
        const cls = [
          bold ? 'font-bold' : '',
          italic ? 'italic' : '',
          underline ? 'underline' : '',
        ]
          .filter(Boolean)
          .join(' ');
        return cls ? (
          <span key={`t-${idx}`} className={cls}>
            {token}
          </span>
        ) : (
          <Fragment key={`t-${idx}`}>{token}</Fragment>
        );
      })}
    </span>
  );
}

export function VideoPlayerBox({
  blobUrl,
  externalUrl,
  embedUrl,
  title,
  fileName,
  sizeBytes,
  isLoading,
  subtitleTracks = [],
  streamUrl = null,
  streamProtocol = null,
  qualityRenditions = [],
  seekRequest = null,
  seekToSeconds = null,
  timestampMarkers = [],
  onAddTimestampBookmark,
  onTimeChange,
  contentId,
  initialSeekSeconds = null,
  initialSeekSource = 'none',
  resumePositionSeconds = null,
  onRestartFromBeginning,
  onPlaybackProgress,
  onRealPlaybackTick,
  shareRouteHash,
}: VideoPlayerBoxProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const adaptiveControllerRef = useRef<AdaptiveStreamController | null>(null);
  const pendingSwitchRef = useRef<{
    time: number;
    wasPlaying: boolean;
    rate: number;
  } | null>(null);
  const initialSeekAppliedKeyRef = useRef<string | null>(null);
  const latestProgressCallbackRef = useRef(onPlaybackProgress);
  latestProgressCallbackRef.current = onPlaybackProgress;
  const latestRealTickCallbackRef = useRef(onRealPlaybackTick);
  latestRealTickCallbackRef.current = onRealPlaybackTick;
  const lastRealPlayTimeRef = useRef<number | null>(null);
  const latestPlaybackSnapshotRef = useRef<{ pos: number; dur: number }>({ pos: 0, dur: 0 });

  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [activeSubtitleId, setActiveSubtitleId] = useState<string>(() =>
    resolveInitialSubtitleTrackId(subtitleTracks),
  );
  const [subtitleAppearance, setSubtitleAppearance] = useState<SubtitleAppearancePrefs>(() =>
    readSubtitleAppearancePrefs(),
  );
  const [showSubtitleSettings, setShowSubtitleSettings] = useState<boolean>(false);
  const [currentTimeSec, setCurrentTimeSec] = useState<number>(0);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [generatedTrackBlobUrls, setGeneratedTrackBlobUrls] = useState<Record<string, string>>({});
  const [qualityPref, setQualityPref] = useState<string>(
    () => readSavedPref(VIDEO_QUALITY_PREF_STORAGE_KEY) || 'auto',
  );
  const [hlsLevels, setHlsLevels] = useState<LiveAdaptiveLevel[]>([]);
  const [activeAutoLabel, setActiveAutoLabel] = useState<string | null>(null);
  const [fellBackToProgressive, setFellBackToProgressive] = useState<boolean>(false);
  const [streamNoticeKey, setStreamNoticeKey] = useState<string | null>(null);
  const [copiedTimestampFeedback, setCopiedTimestampFeedback] = useState<boolean>(false);
  const [dismissedResumeBanner, setDismissedResumeBanner] = useState<boolean>(false);

  const resolvedProtocol = useMemo<AdaptiveStreamProtocol | null>(() => {
    if (!streamUrl) {
      return null;
    }
    return streamProtocol ?? detectStreamProtocol(streamUrl);
  }, [streamUrl, streamProtocol]);

  const hasProgressiveFallback = useMemo(
    () => qualityRenditions.length > 0 || Boolean(blobUrl),
    [qualityRenditions.length, blobUrl],
  );

  const isAdaptiveActive = Boolean(streamUrl) && !fellBackToProgressive;

  // Reset fallback and HLS levels whenever streamUrl changes
  useEffect(() => {
    setFellBackToProgressive(false);
    setHlsLevels([]);
    setActiveAutoLabel(null);
    setStreamNoticeKey(null);
  }, [streamUrl]);

  // Progressive multi-quality resolution
  const progressiveLevels = useMemo<AdaptiveQualityLevel[]>(
    () =>
      qualityRenditions.map((r) => ({
        id: String(r.id),
        label: r.label,
        height: r.height ?? parseQualityHeight(r.label),
        bandwidthKbps: r.bandwidthKbps ?? null,
        url: r.src,
      })),
    [qualityRenditions],
  );

  const recommendedProgressiveIndex = useMemo(() => {
    if (progressiveLevels.length === 0) {
      return -1;
    }
    return pickRecommendedQualityIndex(progressiveLevels, readBrowserNetworkHint());
  }, [progressiveLevels]);

  const activeProgressiveRendition = useMemo<VideoQualityRendition | null>(() => {
    if (qualityRenditions.length === 0) {
      return null;
    }
    if (qualityPref !== 'auto') {
      const matched = qualityRenditions.find(
        (r) => r.label.trim().toLowerCase() === qualityPref.trim().toLowerCase(),
      );
      if (matched) {
        return matched;
      }
    }
    const idx =
      recommendedProgressiveIndex >= 0 && recommendedProgressiveIndex < qualityRenditions.length
        ? recommendedProgressiveIndex
        : 0;
    return qualityRenditions[idx] ?? qualityRenditions[0];
  }, [qualityRenditions, qualityPref, recommendedProgressiveIndex]);

  const effectiveProgressiveSrc = activeProgressiveRendition?.src ?? blobUrl;

  const trackSignature = useMemo(
    () =>
      subtitleTracks
        .map(
          (track) =>
            `${track.id}:${track.lang}:${track.isDefault ? '1' : '0'}:${track.src}:${track.vttContent ? track.vttContent.length : 0}`,
        )
        .join('|'),
    [subtitleTracks],
  );

  // Stage 44 memory-leak protection: synthesize & revoke Blob URLs for any inline vttContent tracks lacking src
  useEffect(() => {
    const created: string[] = [];
    const urlMap: Record<string, string> = {};
    for (const track of subtitleTracks) {
      if (!track.src && track.vttContent) {
        const bidiVtt = applyBidiToVttText(track.vttContent, track.lang);
        const blob = new Blob([bidiVtt], { type: 'text/vtt;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        created.push(url);
        urlMap[String(track.id)] = url;
      }
    }
    setGeneratedTrackBlobUrls(urlMap);
    return () => {
      for (const url of created) {
        URL.revokeObjectURL(url);
      }
    };
  }, [trackSignature]);

  useEffect(() => {
    setActiveSubtitleId(resolveInitialSubtitleTrackId(subtitleTracks));
  }, [trackSignature]);

  useEffect(() => {
    if (typeof document === 'undefined') {
      return;
    }
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
    };
  }, []);

  const activeSubtitleTrack = useMemo<VideoSubtitleTrack | null>(() => {
    if (activeSubtitleId === 'off') {
      return null;
    }
    return subtitleTracks.find((track) => String(track.id) === activeSubtitleId) ?? null;
  }, [activeSubtitleId, subtitleTracks]);

  const parsedActiveCues = useMemo<ParsedSubtitleCue[]>(() => {
    if (!activeSubtitleTrack?.vttContent) {
      return [];
    }
    return parseVttCues(activeSubtitleTrack.vttContent);
  }, [activeSubtitleTrack?.vttContent]);

  const activeOverlayCues = useMemo<ParsedSubtitleCue[]>(() => {
    if (parsedActiveCues.length === 0) {
      return [];
    }
    const tSec = currentTimeSec;
    return parsedActiveCues.filter((cue) => tSec >= cue.startSeconds && tSec <= cue.endSeconds);
  }, [parsedActiveCues, currentTimeSec]);

  const useControlledOverlay =
    Boolean(activeSubtitleTrack?.vttContent) && !isFullscreen;

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, effectiveProgressiveSrc, streamUrl, fellBackToProgressive]);

  useEffect(() => {
    if (!seekRequest || !videoRef.current) {
      return;
    }
    const videoEl = videoRef.current;
    const safeSec = Math.max(0, seekRequest.seconds);
    const clamped =
      Number.isFinite(videoEl.duration) && videoEl.duration > 0
        ? Math.min(safeSec, Math.max(0, videoEl.duration - 0.1))
        : safeSec;
    try {
      videoEl.currentTime = clamped;
      videoEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch {
      // Ignore seek errors before metadata is loaded
    }
  }, [seekRequest?.nonce]);

  useEffect(() => {
    if (
      typeof seekToSeconds !== 'number' ||
      !Number.isFinite(seekToSeconds) ||
      seekToSeconds < 0 ||
      !videoRef.current
    ) {
      return;
    }
    const videoEl = videoRef.current;
    const clamped =
      Number.isFinite(videoEl.duration) && videoEl.duration > 0
        ? Math.min(seekToSeconds, Math.max(0, videoEl.duration - 0.1))
        : seekToSeconds;
    try {
      videoEl.currentTime = clamped;
      videoEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch {
      // Ignore seek errors before metadata is loaded
    }
  }, [seekToSeconds]);

  const applyTextTrackModes = useCallback(() => {
    const videoEl = videoRef.current;
    if (!videoEl || !videoEl.textTracks) {
      return;
    }
    const targetIndex =
      activeSubtitleId === 'off'
        ? -1
        : subtitleTracks.findIndex((track) => String(track.id) === activeSubtitleId);

    // Explicitly disable all non-selected tracks and enable only the selected track
    syncExclusiveTextTracks(videoEl.textTracks, targetIndex);

    // Suppress internal HLS subtitle tracks whenever Rassam managed subtitles are active
    if (activeSubtitleId !== 'off' || subtitleTracks.length > 0) {
      adaptiveControllerRef.current?.setSubtitleTrack(-1);
    }
  }, [activeSubtitleId, subtitleTracks]);

  useEffect(() => {
    applyTextTrackModes();
  }, [applyTextTrackModes, effectiveProgressiveSrc, streamUrl, trackSignature]);

  // Attach/detach lazy adaptive stream engine (HLS / DASH)
  useEffect(() => {
    if (!isAdaptiveActive || !streamUrl || !resolvedProtocol) {
      if (adaptiveControllerRef.current) {
        adaptiveControllerRef.current.destroy();
        adaptiveControllerRef.current = null;
      }
      return;
    }

    const videoEl = videoRef.current;
    if (!videoEl) {
      return;
    }

    let cancelled = false;
    let localController: AdaptiveStreamController | null = null;

    const mountAdaptive = async () => {
      const controller = await attachAdaptiveStreamAsync({
        videoEl,
        streamUrl,
        protocol: resolvedProtocol,
        preferredQuality: qualityPref,
        disableInternalSubtitles: subtitleTracks.length > 0,
        onLevelsReady: (levels) => {
          if (cancelled) return;
          setHlsLevels(levels);
        },
        onActiveLevelChange: (lvl) => {
          if (cancelled) return;
          setActiveAutoLabel(lvl ? lvl.label : null);
        },
        onFallbackToProgressive: () => {
          if (cancelled) return;
          if (hasProgressiveFallback) {
            setFellBackToProgressive(true);
            setStreamNoticeKey('contentDetail.player.fallbackToProgressiveNotice');
          } else {
            setStreamNoticeKey(
              resolvedProtocol === 'dash'
                ? 'contentDetail.player.dashUnsupportedNotice'
                : 'contentDetail.player.streamErrorNotice',
            );
          }
        },
        onError: (reason) => {
          if (cancelled) return;
          if (!hasProgressiveFallback) {
            setStreamNoticeKey(
              reason === 'dash_unsupported'
                ? 'contentDetail.player.dashUnsupportedNotice'
                : 'contentDetail.player.streamErrorNotice',
            );
          }
        },
      });

      if (cancelled) {
        controller.destroy();
        return;
      }
      localController = controller;
      adaptiveControllerRef.current = controller;
    };

    void mountAdaptive();

    return () => {
      cancelled = true;
      if (localController) {
        localController.destroy();
      }
      if (adaptiveControllerRef.current === localController) {
        adaptiveControllerRef.current = null;
      }
    };
  }, [isAdaptiveActive, streamUrl, resolvedProtocol, hasProgressiveFallback]);

  // Stage 47: Reset resume banner dismissal when content changes
  useEffect(() => {
    setDismissedResumeBanner(false);
    initialSeekAppliedKeyRef.current = null;
    lastRealPlayTimeRef.current = null;
  }, [contentId, effectiveProgressiveSrc, streamUrl]);

  const applyInitialSeekIfReady = useCallback(
    (videoEl: HTMLVideoElement) => {
      if (
        typeof initialSeekSeconds !== 'number' ||
        !Number.isFinite(initialSeekSeconds) ||
        initialSeekSeconds <= 0
      ) {
        return;
      }
      if (videoEl.readyState < 1) {
        return;
      }
      const seekKey = `${contentId ?? ''}:${initialSeekSeconds}:${effectiveProgressiveSrc ?? streamUrl ?? ''}`;
      if (initialSeekAppliedKeyRef.current === seekKey) {
        return;
      }
      initialSeekAppliedKeyRef.current = seekKey;
      const clamped = clampSeekTargetSeconds(initialSeekSeconds, videoEl.duration);
      if (clamped > 0) {
        try {
          videoEl.currentTime = clamped;
          setCurrentTimeSec(clamped);
          onTimeChange?.(Math.floor(clamped));
        } catch {
          // Ignore browser seek restriction before stream is seekable
        }
      }
    },
    [initialSeekSeconds, contentId, effectiveProgressiveSrc, streamUrl, onTimeChange],
  );

  // If metadata is already ready when initialSeekSeconds arrives asynchronously (e.g. IndexedDB resume load), apply once
  useEffect(() => {
    const videoEl = videoRef.current;
    if (videoEl && videoEl.readyState >= 1) {
      applyInitialSeekIfReady(videoEl);
    }
  }, [applyInitialSeekIfReady]);

  // Stage 47: Flush playback progress on visibilitychange (hidden) and unmount
  useEffect(() => {
    const flushNow = () => {
      const cb = latestProgressCallbackRef.current;
      if (!cb) return;
      const el = videoRef.current;
      const pos = el ? el.currentTime || 0 : latestPlaybackSnapshotRef.current.pos;
      const dur = el && Number.isFinite(el.duration) ? el.duration : latestPlaybackSnapshotRef.current.dur;
      if (pos > 0 && dur > 0) {
        cb(pos, dur, { forceFlush: true });
      }
    };

    const handleVisibility = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        flushNow();
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }
    return () => {
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
      }
      flushNow();
    };
  }, [contentId]);

  const handleLoadedMetadata = useCallback(() => {
    const videoEl = videoRef.current;
    if (videoEl) {
      const pending = pendingSwitchRef.current;
      if (pending) {
        pendingSwitchRef.current = null;
        if (Number.isFinite(pending.time) && pending.time > 0) {
          const safeTarget =
            Number.isFinite(videoEl.duration) && videoEl.duration > 0
              ? Math.min(pending.time, Math.max(0, videoEl.duration - 0.25))
              : pending.time;
          try {
            videoEl.currentTime = safeTarget;
          } catch {
            // Ignore seek failure if stream isn't seekable yet
          }
        }
        videoEl.playbackRate = pending.rate;
        if (pending.wasPlaying) {
          void videoEl.play().catch(() => {});
        }
      } else {
        videoEl.playbackRate = playbackRate;
        applyInitialSeekIfReady(videoEl);
      }
    }
    applyTextTrackModes();
  }, [applyTextTrackModes, playbackRate, applyInitialSeekIfReady]);

  const handleCopyTimestampLink = useCallback(async () => {
    if (!shareRouteHash) return;
    const sec = Math.floor(videoRef.current?.currentTime ?? currentTimeSec);
    const fullUrl = buildTimestampedContentUrl(shareRouteHash, sec);
    const copied = await copyTextToClipboardSafe(fullUrl);
    if (copied) {
      setCopiedTimestampFeedback(true);
      window.setTimeout(() => setCopiedTimestampFeedback(false), 2400);
    }
  }, [shareRouteHash, currentTimeSec]);

  const handleResumeFromSaved = useCallback(() => {
    const videoEl = videoRef.current;
    if (!videoEl || !resumePositionSeconds || resumePositionSeconds <= 0) return;
    const target = clampSeekTargetSeconds(resumePositionSeconds, videoEl.duration);
    try {
      videoEl.currentTime = target;
      setCurrentTimeSec(target);
      void videoEl.play().catch(() => {});
    } catch {
      // Ignore seek error
    }
    setDismissedResumeBanner(true);
  }, [resumePositionSeconds]);

  const handleRestartVideo = useCallback(() => {
    const videoEl = videoRef.current;
    if (videoEl) {
      try {
        videoEl.currentTime = 0;
        setCurrentTimeSec(0);
        void videoEl.play().catch(() => {});
      } catch {
        // Ignore seek error
      }
    }
    setDismissedResumeBanner(true);
    onRestartFromBeginning?.();
  }, [onRestartFromBeginning]);

  const handleSelectSubtitleOff = () => {
    setActiveSubtitleId('off');
    writeSavedPref(SUBTITLE_PREF_STORAGE_KEY, 'off');
  };

  const handleSelectSubtitleTrack = (track: VideoSubtitleTrack) => {
    setActiveSubtitleId(String(track.id));
    writeSavedPref(SUBTITLE_PREF_STORAGE_KEY, track.lang);
    adaptiveControllerRef.current?.setSubtitleTrack(-1);
  };

  const handleUpdateSubtitleAppearance = (patch: Partial<SubtitleAppearancePrefs>) => {
    setSubtitleAppearance((prev) => {
      const next: SubtitleAppearancePrefs = { ...prev, ...patch };
      writeSubtitleAppearancePrefs(next);
      return next;
    });
  };

  const handleSelectAdaptiveQuality = (label: string, hlsLevelIndex: number) => {
    setQualityPref(label);
    writeSavedPref(VIDEO_QUALITY_PREF_STORAGE_KEY, label);
    adaptiveControllerRef.current?.setLevel(hlsLevelIndex);
  };

  const handleSelectProgressiveQuality = (nextPref: string) => {
    const currentSrc = effectiveProgressiveSrc;
    const nextRendition =
      nextPref === 'auto'
        ? qualityRenditions[
            recommendedProgressiveIndex >= 0 ? recommendedProgressiveIndex : 0
          ]
        : qualityRenditions.find(
            (r) => r.label.trim().toLowerCase() === nextPref.trim().toLowerCase(),
          );

    const videoEl = videoRef.current;
    if (videoEl && nextRendition && nextRendition.src !== currentSrc) {
      pendingSwitchRef.current = {
        time: videoEl.currentTime || 0,
        wasPlaying: !videoEl.paused,
        rate: playbackRate,
      };
    }

    setQualityPref(nextPref);
    writeSavedPref(VIDEO_QUALITY_PREF_STORAGE_KEY, nextPref);
  };

  const sizeParts = formatFileSizeParts(sizeBytes);

  if (isLoading) {
    return (
      <div className="aspect-video w-full rounded-[var(--radius-card)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] flex items-center justify-center p-6 text-sm text-[var(--color-muted)]">
        {t('contentDetail.player.loading')}
      </div>
    );
  }

  const canRenderVideoElement = isAdaptiveActive || Boolean(effectiveProgressiveSrc);

  if (canRenderVideoElement) {
    const showAdaptiveQualityControls = isAdaptiveActive && hlsLevels.length > 0;
    const showProgressiveQualityControls =
      !isAdaptiveActive && qualityRenditions.length >= 2;

    const autoResolvedLabel = isAdaptiveActive
      ? activeAutoLabel
      : activeProgressiveRendition?.label ?? null;

    const streamModeText = isAdaptiveActive
      ? resolvedProtocol === 'dash'
        ? t('contentDetail.player.modeDash')
        : t('contentDetail.player.modeHls')
      : qualityRenditions.length >= 2
        ? t('contentDetail.player.modeMultiQuality')
        : null;

    const activeSubDir = activeSubtitleTrack
      ? activeSubtitleTrack.direction ?? getSubtitleDirection(activeSubtitleTrack.lang)
      : 'rtl';
    const overlaySizeClass =
      subtitleAppearance.fontSize === 'sm'
        ? 'text-xs sm:text-sm leading-relaxed'
        : subtitleAppearance.fontSize === 'lg'
          ? 'text-base sm:text-xl leading-relaxed'
          : 'text-sm sm:text-base leading-relaxed';
    const videoCueClasses = [
      'w-full h-full object-contain',
      `rassam-video-sub-size-${subtitleAppearance.fontSize}`,
      `rassam-video-sub-bg-${subtitleAppearance.backgroundMode}`,
      useControlledOverlay ? 'rassam-video-hide-native-cue' : '',
    ]
      .filter(Boolean)
      .join(' ');

    return (
      <div className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)] overflow-hidden shadow-[var(--shadow-card)]">
        <div className="relative aspect-video w-full bg-black">
          <video
            ref={videoRef}
            src={isAdaptiveActive ? undefined : effectiveProgressiveSrc ?? undefined}
            controls
            crossOrigin="anonymous"
            preload="metadata"
            playsInline
            onLoadedMetadata={handleLoadedMetadata}
            onSeeking={() => {
              lastRealPlayTimeRef.current = null;
            }}
            onSeeked={() => {
              lastRealPlayTimeRef.current = null;
              if (videoRef.current) {
                const exact = videoRef.current.currentTime || 0;
                const dur = Number.isFinite(videoRef.current.duration) ? videoRef.current.duration : 0;
                setCurrentTimeSec(exact);
                latestPlaybackSnapshotRef.current = { pos: exact, dur };
              }
            }}
            onTimeUpdate={() => {
              if (videoRef.current) {
                const el = videoRef.current;
                const exact = el.currentTime || 0;
                const dur = Number.isFinite(el.duration) ? el.duration : 0;
                setCurrentTimeSec(exact);
                latestPlaybackSnapshotRef.current = { pos: exact, dur };
                if (onTimeChange) {
                  onTimeChange(Math.floor(exact));
                }
                if (onPlaybackProgress && dur > 0) {
                  onPlaybackProgress(exact, dur, { forceFlush: false });
                }
                if (!el.paused && !el.seeking && dur > 0) {
                  const prev = lastRealPlayTimeRef.current;
                  if (prev !== null) {
                    const delta = exact - prev;
                    if (delta > 0 && delta <= 2.5) {
                      latestRealTickCallbackRef.current?.(delta, dur);
                    }
                  }
                  lastRealPlayTimeRef.current = exact;
                } else {
                  lastRealPlayTimeRef.current = null;
                }
              }
            }}
            onPause={() => {
              lastRealPlayTimeRef.current = null;
              if (videoRef.current && onPlaybackProgress) {
                const exact = videoRef.current.currentTime || 0;
                const dur = Number.isFinite(videoRef.current.duration) ? videoRef.current.duration : 0;
                if (dur > 0) {
                  onPlaybackProgress(exact, dur, { forceFlush: true });
                }
              }
            }}
            onEnded={() => {
              if (videoRef.current && onPlaybackProgress) {
                const dur = Number.isFinite(videoRef.current.duration)
                  ? videoRef.current.duration
                  : videoRef.current.currentTime || 0;
                if (dur > 0) {
                  onPlaybackProgress(dur, dur, { forceFlush: true, ended: true });
                }
              }
            }}
            aria-label={title}
            className={videoCueClasses}
          >
            {subtitleTracks.map((track) => {
              const resolvedSrc = track.src || generatedTrackBlobUrls[String(track.id)] || '';
              if (!resolvedSrc) {
                return null;
              }
              return (
                <track
                  key={track.id}
                  kind="subtitles"
                  src={resolvedSrc}
                  srcLang={track.lang}
                  label={track.label}
                  default={Boolean(track.isDefault)}
                />
              );
            })}
          </video>

          {useControlledOverlay && activeOverlayCues.length > 0 && (
            <div
              aria-live="off"
              className="pointer-events-none absolute inset-x-3 bottom-12 sm:bottom-14 z-10 flex flex-col items-center justify-end gap-1 text-center"
            >
              <div
                dir={activeSubDir}
                className={
                  subtitleAppearance.backgroundMode === 'hardsub'
                    ? `bg-black text-white px-5 py-2.5 rounded-md min-w-[68%] max-w-[94%] shadow-lg border border-white/10 ${overlaySizeClass}`
                    : `bg-slate-950/75 text-white px-3.5 py-1.5 rounded-md max-w-[90%] shadow-md ${overlaySizeClass}`
                }
              >
                {activeOverlayCues.map((cue) => (
                  <div key={`cue-${cue.index}`} className="space-y-0.5">
                    {cue.text.split('\n').map((line, lIdx) =>
                      renderSafeSubtitleLine(
                        normalizeBidiCueText(line, activeSubDir),
                        lIdx,
                      ),
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {streamNoticeKey && (
          <div
            role="status"
            className="px-4 py-2 text-xs text-[var(--color-muted)] bg-[var(--color-surface)] border-t border-[var(--color-border)]"
          >
            {t(streamNoticeKey as Parameters<typeof t>[0])}
          </div>
        )}

        {!dismissedResumeBanner &&
          typeof resumePositionSeconds === 'number' &&
          resumePositionSeconds >= 5 &&
          initialSeekSource !== 'url' && (
            <div
              role="region"
              aria-label={t('educator47.resume.bannerAria')}
              className="px-4 py-2.5 bg-[var(--color-surface)] border-t border-[var(--color-border)] flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <span className="font-medium text-[var(--color-text)] tabular-nums-strict">
                {t('educator47.resume.availableLabel', {
                  time: toPersianDigits(formatTimestampClock(resumePositionSeconds)),
                })}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleResumeFromSaved}
                  className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 font-semibold rounded-[var(--radius-control)] bg-[var(--color-primary-button)] text-[var(--color-on-primary)] whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="tabular-nums-strict">
                    {t('educator47.resume.continueFrom', {
                      time: toPersianDigits(formatTimestampClock(resumePositionSeconds)),
                    })}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleRestartVideo}
                  className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 font-medium rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] text-[var(--color-text)] border border-[var(--color-border)] hover:border-[var(--color-border-strong)] whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t('educator47.resume.playFromStart')}</span>
                </button>
              </div>
            </div>
          )}

        <div className="px-4 py-3 bg-[var(--color-surface-alt)] border-t border-[var(--color-border)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--color-muted)] min-w-0">
            {streamModeText && (
              <span className="font-semibold text-[var(--color-primary)] whitespace-nowrap shrink-0">
                {streamModeText}
              </span>
            )}
            {streamModeText && (fileName || sizeParts) && <span aria-hidden="true">·</span>}
            {fileName && (
              <span dir="ltr" className="font-mono text-[var(--color-text)] truncate max-w-[220px]">
                {fileName}
              </span>
            )}
            {fileName && sizeParts && <span aria-hidden="true">·</span>}
            {sizeParts && (
              <span className="tabular-nums-strict">
                {t(`contentDetail.sizeUnit.${sizeParts.unit}`, { value: sizeParts.value })}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {showAdaptiveQualityControls && (
              <div
                className="flex flex-wrap items-center gap-1.5"
                role="group"
                aria-label={t('contentDetail.player.qualityLabel')}
              >
                <span className="inline-flex items-center gap-1 text-xs text-[var(--color-muted)] whitespace-nowrap shrink-0">
                  <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{t('contentDetail.player.qualityLabel')}:</span>
                </span>
                <button
                  type="button"
                  aria-pressed={qualityPref === 'auto'}
                  onClick={() => handleSelectAdaptiveQuality('auto', -1)}
                  className={`min-h-[34px] px-2.5 py-1 text-xs font-medium rounded-[var(--radius-control)] border transition-colors tabular-nums-strict whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-primary)] ${
                    qualityPref === 'auto'
                      ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                      : 'bg-[var(--color-surface)] text-[var(--color-text)] border-[var(--color-border)] hover:border-[var(--color-border-strong)]'
                  }`}
                >
                  {qualityPref === 'auto' && autoResolvedLabel
                    ? t('contentDetail.player.qualityAutoActive', { quality: autoResolvedLabel })
                    : t('contentDetail.player.qualityAuto')}
                </button>
                {hlsLevels.map((lvl) => {
                  const active =
                    qualityPref !== 'auto' &&
                    qualityPref.toLowerCase() === lvl.label.toLowerCase();
                  return (
                    <button
                      key={`hls-q-${lvl.hlsLevelIndex}`}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleSelectAdaptiveQuality(lvl.label, lvl.hlsLevelIndex)}
                      className={`min-h-[34px] px-2.5 py-1 text-xs font-medium rounded-[var(--radius-control)] border transition-colors tabular-nums-strict whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-primary)] ${
                        active
                          ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                          : 'bg-[var(--color-surface)] text-[var(--color-text)] border-[var(--color-border)] hover:border-[var(--color-border-strong)]'
                      }`}
                    >
                      {lvl.label}
                    </button>
                  );
                })}
              </div>
            )}

            {showProgressiveQualityControls && (
              <div
                className="flex flex-wrap items-center gap-1.5"
                role="group"
                aria-label={t('contentDetail.player.qualityLabel')}
              >
                <span className="inline-flex items-center gap-1 text-xs text-[var(--color-muted)] whitespace-nowrap shrink-0">
                  <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{t('contentDetail.player.qualityLabel')}:</span>
                </span>
                <button
                  type="button"
                  aria-pressed={qualityPref === 'auto'}
                  onClick={() => handleSelectProgressiveQuality('auto')}
                  className={`min-h-[34px] px-2.5 py-1 text-xs font-medium rounded-[var(--radius-control)] border transition-colors tabular-nums-strict whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-primary)] ${
                    qualityPref === 'auto'
                      ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                      : 'bg-[var(--color-surface)] text-[var(--color-text)] border-[var(--color-border)] hover:border-[var(--color-border-strong)]'
                  }`}
                >
                  {qualityPref === 'auto' && autoResolvedLabel
                    ? t('contentDetail.player.qualityAutoActive', { quality: autoResolvedLabel })
                    : t('contentDetail.player.qualityAuto')}
                </button>
                {qualityRenditions.map((rendition) => {
                  const active =
                    qualityPref !== 'auto' &&
                    qualityPref.toLowerCase() === rendition.label.toLowerCase();
                  return (
                    <button
                      key={`prog-q-${rendition.id}`}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleSelectProgressiveQuality(rendition.label)}
                      className={`min-h-[34px] px-2.5 py-1 text-xs font-medium rounded-[var(--radius-control)] border transition-colors tabular-nums-strict whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-primary)] ${
                        active
                          ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                          : 'bg-[var(--color-surface)] text-[var(--color-text)] border-[var(--color-border)] hover:border-[var(--color-border-strong)]'
                      }`}
                    >
                      {rendition.label}
                    </button>
                  );
                })}
              </div>
            )}

            {subtitleTracks.length > 0 && (
              <div
                className="flex flex-wrap items-center gap-1.5"
                role="group"
                aria-label={t('contentDetail.player.subtitleLabel')}
              >
                <span className="inline-flex items-center gap-1 text-xs text-[var(--color-muted)] whitespace-nowrap shrink-0">
                  <Captions className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{t('contentDetail.player.subtitleLabel')}:</span>
                </span>
                <button
                  type="button"
                  aria-pressed={activeSubtitleId === 'off'}
                  onClick={handleSelectSubtitleOff}
                  className={`min-h-[34px] px-2.5 py-1 text-xs font-medium rounded-[var(--radius-control)] border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-primary)] ${
                    activeSubtitleId === 'off'
                      ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                      : 'bg-[var(--color-surface)] text-[var(--color-text)] border-[var(--color-border)] hover:border-[var(--color-border-strong)]'
                  }`}
                >
                  {t('contentDetail.player.subtitleOff')}
                </button>
                {subtitleTracks.map((track) => {
                  const active = activeSubtitleId === String(track.id);
                  return (
                    <button
                      key={track.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleSelectSubtitleTrack(track)}
                      className={`min-h-[34px] px-2.5 py-1 text-xs font-medium rounded-[var(--radius-control)] border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-primary)] ${
                        active
                          ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                          : 'bg-[var(--color-surface)] text-[var(--color-text)] border-[var(--color-border)] hover:border-[var(--color-border-strong)]'
                      }`}
                    >
                      {track.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  aria-expanded={showSubtitleSettings}
                  onClick={() => setShowSubtitleSettings((prev) => !prev)}
                  title={t('contentDetail.player.subtitleSettingsTitle')}
                  className={`inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 text-xs font-medium rounded-[var(--radius-control)] border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-primary)] ${
                    showSubtitleSettings
                      ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                      : 'bg-[var(--color-surface)] text-[var(--color-text)] border-[var(--color-border)] hover:border-[var(--color-border-strong)]'
                  }`}
                >
                  <Settings2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{t('contentDetail.player.subtitleSettingsToggle')}</span>
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-[var(--color-muted)] whitespace-nowrap shrink-0">
                {t('contentDetail.player.speedLabel')}:
              </span>
              {SPEED_OPTIONS.map((rate) => {
                const active = playbackRate === rate;
                return (
                  <button
                    key={rate}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setPlaybackRate(rate)}
                    className={`min-h-[34px] px-2.5 py-1 text-xs font-medium rounded-[var(--radius-control)] border transition-colors tabular-nums-strict whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-primary)] ${
                      active
                        ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                        : 'bg-[var(--color-surface)] text-[var(--color-text)] border-[var(--color-border)] hover:border-[var(--color-border-strong)]'
                    }`}
                  >
                    {t('contentDetail.player.speedOption', { rate: toPersianDigits(rate) })}
                  </button>
                );
              })}
            </div>

            {shareRouteHash && (
              <button
                type="button"
                onClick={() => void handleCopyTimestampLink()}
                className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 text-xs font-semibold rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] transition-colors whitespace-nowrap shrink-0 tabular-nums-strict"
              >
                {copiedTimestampFeedback ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[var(--color-success-text)] shrink-0" aria-hidden="true" />
                    <span className="text-[var(--color-success-text)]">
                      {t('educator47.timestamp.copied')}
                    </span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      {t('educator47.timestamp.copyAtMoment', {
                        time: toPersianDigits(formatTimestampClock(currentTimeSec)),
                      })}
                    </span>
                  </>
                )}
              </button>
            )}

            {onAddTimestampBookmark && (
              <button
                type="button"
                onClick={() =>
                  onAddTimestampBookmark(Math.floor(videoRef.current?.currentTime ?? 0))
                }
                className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 text-xs font-semibold rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-primary)] border border-[var(--color-primary)]/40 hover:bg-[var(--color-primary-button)] hover:text-[var(--color-on-primary)] transition-colors whitespace-nowrap shrink-0"
              >
                <BookmarkPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{t('study.timestamp.bookmarkMoment')}</span>
              </button>
            )}
          </div>
        </div>

        {subtitleTracks.length > 0 && showSubtitleSettings && (
          <div className="px-4 py-2.5 bg-[var(--color-surface)] border-t border-[var(--color-border)] flex flex-wrap items-center justify-between gap-3">
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label={t('contentDetail.player.subtitleFontSizeLabel')}
            >
              <span className="text-xs text-[var(--color-muted)] whitespace-nowrap shrink-0">
                {t('contentDetail.player.subtitleFontSizeLabel')}:
              </span>
              {(['sm', 'md', 'lg'] as const).map((size) => {
                const active = subtitleAppearance.fontSize === size;
                const key =
                  size === 'sm'
                    ? 'contentDetail.player.subtitleSizeSm'
                    : size === 'lg'
                      ? 'contentDetail.player.subtitleSizeLg'
                      : 'contentDetail.player.subtitleSizeMd';
                return (
                  <button
                    key={size}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleUpdateSubtitleAppearance({ fontSize: size })}
                    className={`min-h-[32px] px-2.5 py-1 text-xs font-medium rounded-[var(--radius-control)] border transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                        : 'bg-[var(--color-surface-alt)] text-[var(--color-text)] border-[var(--color-border)] hover:border-[var(--color-border-strong)]'
                    }`}
                  >
                    {t(key)}
                  </button>
                );
              })}
            </div>

            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label={t('contentDetail.player.subtitleBgLabel')}
            >
              <span className="text-xs text-[var(--color-muted)] whitespace-nowrap shrink-0">
                {t('contentDetail.player.subtitleBgLabel')}:
              </span>
              {(['transparent', 'hardsub'] as const).map((mode) => {
                const active = subtitleAppearance.backgroundMode === mode;
                const key =
                  mode === 'hardsub'
                    ? 'contentDetail.player.subtitleBgHardsub'
                    : 'contentDetail.player.subtitleBgTransparent';
                return (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleUpdateSubtitleAppearance({ backgroundMode: mode })}
                    className={`min-h-[32px] px-2.5 py-1 text-xs font-medium rounded-[var(--radius-control)] border transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                        : 'bg-[var(--color-surface-alt)] text-[var(--color-text)] border-[var(--color-border)] hover:border-[var(--color-border-strong)]'
                    }`}
                  >
                    {t(key)}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {timestampMarkers.length > 0 && (
          <div className="px-4 py-2 bg-[var(--color-surface)] border-t border-[var(--color-border)] flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-[var(--color-muted)] whitespace-nowrap">
              {t('study.timestamp.savedMoments')}:
            </span>
            {timestampMarkers.map((marker) => (
              <button
                key={marker.id}
                type="button"
                onClick={() => {
                  const videoEl = videoRef.current;
                  if (videoEl) {
                    try {
                      videoEl.currentTime = marker.seconds;
                    } catch {
                      // Ignore seek error before ready
                    }
                  }
                }}
                title={marker.label}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] text-[var(--color-text)] border border-[var(--color-border)] hover:border-[var(--color-primary)] transition-colors tabular-nums-strict max-w-[200px]"
              >
                <span dir="ltr" className="font-mono text-[var(--color-primary)] shrink-0">
                  {formatStudyTimestamp(marker.seconds)}
                </span>
                {marker.label && <span className="truncate">{marker.label}</span>}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (embedUrl) {
    return (
      <div className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)] overflow-hidden shadow-[var(--shadow-card)]">
        <div className="aspect-video w-full bg-black">
          <iframe
            src={embedUrl}
            title={title}
            allowFullScreen
            loading="lazy"
            referrerPolicy="no-referrer"
            sandbox="allow-scripts allow-same-origin allow-presentation"
            className="w-full h-full border-0"
          />
        </div>
        {externalUrl && (
          <div className="px-4 py-2.5 bg-[var(--color-surface-alt)] border-t border-[var(--color-border)] flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[var(--color-muted)]">
              {t('contentDetail.player.externalHostLabel')}
            </span>
            <a
              href={externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-[var(--color-primary)] hover:underline underline-offset-4 whitespace-nowrap"
            >
              <span>{t('contentDetail.player.externalCta')}</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>
        )}
      </div>
    );
  }

  if (externalUrl) {
    return (
      <div className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <Film className="w-6 h-6 text-[var(--color-primary)] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1 min-w-0">
            <p className="text-sm font-semibold text-[var(--color-text)]">
              {t('contentDetail.player.externalHostLabel')}
            </p>
            <p dir="ltr" className="text-xs font-mono text-[var(--color-muted)] truncate">
              {externalUrl}
            </p>
          </div>
        </div>
        <a
          href={externalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-semibold rounded-[var(--radius-control)] bg-[var(--color-primary-button)] text-[var(--color-on-primary)] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
        >
          <span>{t('contentDetail.player.externalCta')}</span>
          <ExternalLink className="w-4 h-4" aria-hidden="true" />
        </a>
      </div>
    );
  }

  return (
    <div className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] p-6 text-center text-sm text-[var(--color-muted)]">
      {t('contentDetail.player.noMedia')}
    </div>
  );
}
