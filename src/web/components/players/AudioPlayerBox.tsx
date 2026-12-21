import {
  BookmarkPlus,
  Check,
  ExternalLink,
  Headphones,
  Link2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  buildTimestampedContentUrl,
  clampSeekTargetSeconds,
  copyTextToClipboardSafe,
  formatTimestampClock,
} from '../../../core/services/mediaTimestampService';
import { formatStudyTimestamp } from '../../../core/services/studyToolsService';
import {
  formatFileSizeParts,
  formatMediaSecondsPersian,
  toPersianDigits,
} from '../../resources/formatters';
import { t } from '../../resources/i18n';
import type { MediaTimestampMarker } from './VideoPlayerBox';

export interface AudioPlayerBoxProps {
  blobUrl: string | null;
  externalUrl: string | null;
  title: string;
  fileName?: string;
  sizeBytes?: number | null;
  isLoading: boolean;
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

export function AudioPlayerBox({
  blobUrl,
  externalUrl,
  title,
  fileName,
  sizeBytes,
  isLoading,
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
}: AudioPlayerBoxProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const initialSeekAppliedKeyRef = useRef<string | null>(null);
  const latestProgressCallbackRef = useRef(onPlaybackProgress);
  latestProgressCallbackRef.current = onPlaybackProgress;
  const latestRealTickCallbackRef = useRef(onRealPlaybackTick);
  latestRealTickCallbackRef.current = onRealPlaybackTick;
  const lastRealPlayTimeRef = useRef<number | null>(null);
  const latestPlaybackSnapshotRef = useRef<{ pos: number; dur: number }>({ pos: 0, dur: 0 });

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [copiedTimestampFeedback, setCopiedTimestampFeedback] = useState(false);
  const [dismissedResumeBanner, setDismissedResumeBanner] = useState(false);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setDismissedResumeBanner(false);
    initialSeekAppliedKeyRef.current = null;
    lastRealPlayTimeRef.current = null;
  }, [blobUrl, contentId]);

  const applyInitialSeekIfReady = useCallback(
    (audioEl: HTMLAudioElement) => {
      if (
        typeof initialSeekSeconds !== 'number' ||
        !Number.isFinite(initialSeekSeconds) ||
        initialSeekSeconds <= 0
      ) {
        return;
      }
      if (audioEl.readyState < 1) {
        return;
      }
      const seekKey = `${contentId ?? ''}:${initialSeekSeconds}:${blobUrl ?? ''}`;
      if (initialSeekAppliedKeyRef.current === seekKey) {
        return;
      }
      initialSeekAppliedKeyRef.current = seekKey;
      const clamped = clampSeekTargetSeconds(initialSeekSeconds, audioEl.duration);
      if (clamped > 0) {
        try {
          audioEl.currentTime = clamped;
          setCurrentTime(clamped);
          onTimeChange?.(Math.floor(clamped));
        } catch {
          // Ignore seek errors
        }
      }
    },
    [initialSeekSeconds, contentId, blobUrl, onTimeChange],
  );

  useEffect(() => {
    const audioEl = audioRef.current;
    if (audioEl && audioEl.readyState >= 1) {
      applyInitialSeekIfReady(audioEl);
    }
  }, [applyInitialSeekIfReady]);

  useEffect(() => {
    const flushNow = () => {
      const cb = latestProgressCallbackRef.current;
      if (!cb) return;
      const el = audioRef.current;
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

  const handleCopyTimestampLink = useCallback(async () => {
    if (!shareRouteHash) return;
    const sec = Math.floor(audioRef.current?.currentTime ?? currentTime);
    const fullUrl = buildTimestampedContentUrl(shareRouteHash, sec);
    const copied = await copyTextToClipboardSafe(fullUrl);
    if (copied) {
      setCopiedTimestampFeedback(true);
      window.setTimeout(() => setCopiedTimestampFeedback(false), 2400);
    }
  }, [shareRouteHash, currentTime]);

  const handleResumeFromSaved = useCallback(() => {
    const audioEl = audioRef.current;
    if (!audioEl || !resumePositionSeconds || resumePositionSeconds <= 0) return;
    const target = clampSeekTargetSeconds(resumePositionSeconds, audioEl.duration);
    try {
      audioEl.currentTime = target;
      setCurrentTime(target);
      void audioEl.play().then(() => setIsPlaying(true)).catch(() => {});
    } catch {
      // Ignore seek errors
    }
    setDismissedResumeBanner(true);
  }, [resumePositionSeconds]);

  const handleRestartAudio = useCallback(() => {
    const audioEl = audioRef.current;
    if (audioEl) {
      try {
        audioEl.currentTime = 0;
        setCurrentTime(0);
        void audioEl.play().then(() => setIsPlaying(true)).catch(() => {});
      } catch {
        // Ignore seek errors
      }
    }
    setDismissedResumeBanner(true);
    onRestartFromBeginning?.();
  }, [onRestartFromBeginning]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, blobUrl]);

  useEffect(() => {
    if (!seekRequest || !audioRef.current) {
      return;
    }
    const audioEl = audioRef.current;
    const safeSec = Math.max(0, seekRequest.seconds);
    const clamped =
      Number.isFinite(audioEl.duration) && audioEl.duration > 0
        ? Math.min(safeSec, Math.max(0, audioEl.duration - 0.1))
        : safeSec;
    try {
      audioEl.currentTime = clamped;
      setCurrentTime(clamped);
    } catch {
      // Ignore seek errors before metadata is ready
    }
  }, [seekRequest?.nonce]);

  useEffect(() => {
    if (
      typeof seekToSeconds !== 'number' ||
      !Number.isFinite(seekToSeconds) ||
      seekToSeconds < 0 ||
      !audioRef.current
    ) {
      return;
    }
    const audioEl = audioRef.current;
    const clamped =
      Number.isFinite(audioEl.duration) && audioEl.duration > 0
        ? Math.min(seekToSeconds, Math.max(0, audioEl.duration - 0.1))
        : seekToSeconds;
    try {
      audioEl.currentTime = clamped;
      setCurrentTime(clamped);
    } catch {
      // Ignore seek errors before metadata is ready
    }
  }, [seekToSeconds]);

  const sizeParts = formatFileSizeParts(sizeBytes);

  const handleTogglePlay = async () => {
    const audio = audioRef.current;
    if (!audio) {
      return;
    }
    if (audio.paused) {
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  };

  const handleSeekOffset = (deltaSeconds: number) => {
    const audio = audioRef.current;
    if (!audio) {
      return;
    }
    const target = Math.max(
      0,
      Math.min(audio.currentTime + deltaSeconds, Number.isFinite(audio.duration) ? audio.duration : 0),
    );
    audio.currentTime = target;
    setCurrentTime(target);
  };

  const handleSliderChange = (value: string) => {
    const audio = audioRef.current;
    const nextSec = Number(value);
    if (!audio || !Number.isFinite(nextSec)) {
      return;
    }
    audio.currentTime = nextSec;
    setCurrentTime(nextSec);
  };

  if (isLoading) {
    return (
      <div className="rounded-[var(--radius-card)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] p-6 text-center text-sm text-[var(--color-muted)]">
        {t('contentDetail.player.loading')}
      </div>
    );
  }

  if (blobUrl) {
    return (
      <div className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:p-6 space-y-4 shadow-[var(--shadow-card)]">
        <audio
          ref={audioRef}
          src={blobUrl}
          preload="metadata"
          onLoadedMetadata={() => {
            if (audioRef.current) {
              if (Number.isFinite(audioRef.current.duration)) {
                setDuration(audioRef.current.duration);
              }
              applyInitialSeekIfReady(audioRef.current);
            }
          }}
          onSeeking={() => {
            lastRealPlayTimeRef.current = null;
          }}
          onSeeked={() => {
            lastRealPlayTimeRef.current = null;
          }}
          onTimeUpdate={() => {
            if (audioRef.current) {
              const el = audioRef.current;
              const exact = el.currentTime || 0;
              const dur = Number.isFinite(el.duration) ? el.duration : 0;
              setCurrentTime(exact);
              latestPlaybackSnapshotRef.current = { pos: exact, dur };
              onTimeChange?.(Math.floor(exact));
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
          onEnded={() => {
            lastRealPlayTimeRef.current = null;
            setIsPlaying(false);
            if (audioRef.current && onPlaybackProgress) {
              const dur = Number.isFinite(audioRef.current.duration)
                ? audioRef.current.duration
                : audioRef.current.currentTime || 0;
              if (dur > 0) {
                onPlaybackProgress(dur, dur, { forceFlush: true, ended: true });
              }
            }
          }}
          onPause={() => {
            lastRealPlayTimeRef.current = null;
            setIsPlaying(false);
            if (audioRef.current && onPlaybackProgress) {
              const exact = audioRef.current.currentTime || 0;
              const dur = Number.isFinite(audioRef.current.duration) ? audioRef.current.duration : 0;
              if (dur > 0) {
                onPlaybackProgress(exact, dur, { forceFlush: true });
              }
            }
          }}
          onPlay={() => setIsPlaying(true)}
        />

        {!dismissedResumeBanner &&
          typeof resumePositionSeconds === 'number' &&
          resumePositionSeconds >= 5 &&
          initialSeekSource !== 'url' && (
            <div
              role="region"
              aria-label={t('educator47.resume.bannerAria')}
              className="px-3.5 py-2.5 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] flex flex-wrap items-center justify-between gap-2 text-xs"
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
                  onClick={handleRestartAudio}
                  className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 font-medium rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border)] hover:border-[var(--color-border-strong)] whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t('educator47.resume.playFromStart')}</span>
                </button>
              </div>
            </div>
          )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] flex items-center justify-center shrink-0">
              <Headphones className="w-5 h-5 text-[var(--color-primary)]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-[var(--color-text)] truncate">{title}</p>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--color-muted)]">
                {fileName && (
                  <span dir="ltr" className="font-mono truncate max-w-[200px]">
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
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-[var(--color-muted)]">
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
                  className={`min-h-[34px] px-2.5 py-1 text-xs font-medium rounded-[var(--radius-control)] border transition-colors tabular-nums-strict whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                      : 'bg-[var(--color-surface-alt)] text-[var(--color-text)] border-[var(--color-border)] hover:border-[var(--color-border-strong)]'
                  }`}
                >
                  {t('contentDetail.player.speedOption', { rate: toPersianDigits(rate) })}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrubber & Time Readout */}
        <div className="space-y-2">
          <input
            type="range"
            min={0}
            max={duration > 0 ? duration : 0}
            step={0.5}
            value={Math.min(currentTime, duration || 0)}
            onChange={(e) => handleSliderChange(e.target.value)}
            aria-label={t('contentDetail.player.seekAria')}
            dir="ltr"
            className="w-full accent-[var(--color-primary)] cursor-pointer h-2 rounded-lg"
          />
          <div className="flex items-center justify-between text-xs text-[var(--color-muted)] tabular-nums-strict">
            <span>{formatMediaSecondsPersian(currentTime)}</span>
            <span>{formatMediaSecondsPersian(duration)}</span>
          </div>
        </div>

        {/* Primary Transport Controls */}
        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
          <button
            type="button"
            onClick={() => void handleTogglePlay()}
            aria-label={isPlaying ? t('contentDetail.player.pause') : t('contentDetail.player.play')}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2 text-sm font-semibold rounded-[var(--radius-control)] bg-[var(--color-primary-button)] text-[var(--color-on-primary)] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
          >
            {isPlaying ? (
              <Pause className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Play className="w-4 h-4" aria-hidden="true" />
            )}
            <span>
              {isPlaying ? t('contentDetail.player.pause') : t('contentDetail.player.play')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleSeekOffset(-15)}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs sm:text-sm font-medium rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] text-[var(--color-text)] border border-[var(--color-border)] hover:border-[var(--color-border-strong)] whitespace-nowrap shrink-0"
          >
            <RotateCw className="w-4 h-4" aria-hidden="true" />
            <span>{t('contentDetail.player.backward15')}</span>
          </button>

          <button
            type="button"
            onClick={() => handleSeekOffset(15)}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs sm:text-sm font-medium rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] text-[var(--color-text)] border border-[var(--color-border)] hover:border-[var(--color-border-strong)] whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>{t('contentDetail.player.forward15')}</span>
          </button>

          {shareRouteHash && (
            <button
              type="button"
              onClick={() => void handleCopyTimestampLink()}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] text-[var(--color-text)] border border-[var(--color-border)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] transition-colors whitespace-nowrap shrink-0 tabular-nums-strict"
            >
              {copiedTimestampFeedback ? (
                <>
                  <Check className="w-4 h-4 text-[var(--color-success-text)]" aria-hidden="true" />
                  <span className="text-[var(--color-success-text)]">
                    {t('educator47.timestamp.copied')}
                  </span>
                </>
              ) : (
                <>
                  <Link2 className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {t('educator47.timestamp.copyAtMoment', {
                      time: toPersianDigits(formatTimestampClock(currentTime)),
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
                onAddTimestampBookmark(Math.floor(audioRef.current?.currentTime ?? currentTime))
              }
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] text-[var(--color-primary)] border border-[var(--color-primary)]/40 hover:bg-[var(--color-primary-button)] hover:text-[var(--color-on-primary)] transition-colors whitespace-nowrap shrink-0"
            >
              <BookmarkPlus className="w-4 h-4" aria-hidden="true" />
              <span>{t('study.timestamp.bookmarkMoment')}</span>
            </button>
          )}
        </div>

        {timestampMarkers.length > 0 && (
          <div className="pt-3 border-t border-[var(--color-border)] flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-[var(--color-muted)] whitespace-nowrap">
              {t('study.timestamp.savedMoments')}:
            </span>
            {timestampMarkers.map((marker) => (
              <button
                key={marker.id}
                type="button"
                onClick={() => {
                  const audioEl = audioRef.current;
                  if (audioEl) {
                    try {
                      audioEl.currentTime = marker.seconds;
                      setCurrentTime(marker.seconds);
                    } catch {
                      // Ignore seek error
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

  if (externalUrl) {
    return (
      <div className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <Headphones className="w-6 h-6 text-[var(--color-primary)] shrink-0 mt-0.5" aria-hidden="true" />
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
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-semibold rounded-[var(--radius-control)] bg-[var(--color-primary-button)] text-[var(--color-on-primary)] whitespace-nowrap shrink-0"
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
