import { BookmarkPlus, Captions, ExternalLink, Film, SlidersHorizontal } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AdaptiveStreamProtocol } from '../../../core/domain/content';
import {
  detectStreamProtocol,
  parseQualityHeight,
  pickRecommendedQualityIndex,
  type AdaptiveQualityLevel,
  type NetworkConnectionHint,
} from '../../../core/services/adaptiveStreamService';
import { formatStudyTimestamp } from '../../../core/services/studyToolsService';
import { formatFileSizeParts, toPersianDigits } from '../../resources/formatters';
import { getActiveLanguage, t } from '../../resources/i18n';
import {
  attachAdaptiveStreamAsync,
  type AdaptiveStreamController,
  type LiveAdaptiveLevel,
} from './adaptiveStreamLoader';

export const SUBTITLE_PREF_STORAGE_KEY = 'rassam_subtitle_pref_v1';
export const VIDEO_QUALITY_PREF_STORAGE_KEY = 'rassam_video_quality_pref_v1';

export interface VideoSubtitleTrack {
  id: number | string;
  lang: string;
  label: string;
  src: string;
  isDefault?: boolean;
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

function resolveInitialSubtitleTrackId(tracks: readonly VideoSubtitleTrack[]): string {
  if (tracks.length === 0) {
    return 'off';
  }
  const savedPref = readSavedPref(SUBTITLE_PREF_STORAGE_KEY);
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
  const defaultTrack = tracks.find((track) => Boolean(track.isDefault));
  if (defaultTrack) {
    return String(defaultTrack.id);
  }
  const uiLang = getActiveLanguage();
  const uiMatch = tracks.find(
    (track) => track.lang.toLowerCase() === uiLang.toLowerCase(),
  );
  if (uiMatch) {
    return String(uiMatch.id);
  }
  return 'off';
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
}: VideoPlayerBoxProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const adaptiveControllerRef = useRef<AdaptiveStreamController | null>(null);
  const pendingSwitchRef = useRef<{
    time: number;
    wasPlaying: boolean;
    rate: number;
  } | null>(null);

  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [activeSubtitleId, setActiveSubtitleId] = useState<string>(() =>
    resolveInitialSubtitleTrackId(subtitleTracks),
  );
  const [qualityPref, setQualityPref] = useState<string>(
    () => readSavedPref(VIDEO_QUALITY_PREF_STORAGE_KEY) || 'auto',
  );
  const [hlsLevels, setHlsLevels] = useState<LiveAdaptiveLevel[]>([]);
  const [activeAutoLabel, setActiveAutoLabel] = useState<string | null>(null);
  const [fellBackToProgressive, setFellBackToProgressive] = useState<boolean>(false);
  const [streamNoticeKey, setStreamNoticeKey] = useState<string | null>(null);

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
        .map((track) => `${track.id}:${track.lang}:${track.isDefault ? '1' : '0'}:${track.src}`)
        .join('|'),
    [subtitleTracks],
  );

  useEffect(() => {
    setActiveSubtitleId(resolveInitialSubtitleTrackId(subtitleTracks));
  }, [trackSignature]);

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

    for (let i = 0; i < videoEl.textTracks.length; i += 1) {
      const textTrack = videoEl.textTracks[i];
      if (!textTrack) {
        continue;
      }
      textTrack.mode = i === targetIndex ? 'showing' : 'disabled';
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
      }
    }
    applyTextTrackModes();
  }, [applyTextTrackModes, playbackRate]);

  const handleSelectSubtitleOff = () => {
    setActiveSubtitleId('off');
    writeSavedPref(SUBTITLE_PREF_STORAGE_KEY, 'off');
  };

  const handleSelectSubtitleTrack = (track: VideoSubtitleTrack) => {
    setActiveSubtitleId(String(track.id));
    writeSavedPref(SUBTITLE_PREF_STORAGE_KEY, track.lang);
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

    return (
      <div className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)] overflow-hidden shadow-[var(--shadow-card)]">
        <div className="aspect-video w-full bg-black">
          <video
            ref={videoRef}
            src={isAdaptiveActive ? undefined : effectiveProgressiveSrc ?? undefined}
            controls
            crossOrigin="anonymous"
            preload="metadata"
            playsInline
            onLoadedMetadata={handleLoadedMetadata}
            onTimeUpdate={() => {
              if (videoRef.current && onTimeChange) {
                onTimeChange(Math.floor(videoRef.current.currentTime || 0));
              }
            }}
            aria-label={title}
            className="w-full h-full object-contain"
          >
            {subtitleTracks.map((track) => (
              <track
                key={track.id}
                kind="subtitles"
                src={track.src}
                srcLang={track.lang}
                label={track.label}
                default={Boolean(track.isDefault)}
              />
            ))}
          </video>
        </div>

        {streamNoticeKey && (
          <div
            role="status"
            className="px-4 py-2 text-xs text-[var(--color-muted)] bg-[var(--color-surface)] border-t border-[var(--color-border)]"
          >
            {t(streamNoticeKey as Parameters<typeof t>[0])}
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
