import type { AdaptiveStreamProtocol } from '../../../core/domain/content';
import { formatHeightAsQualityLabel } from '../../../core/services/adaptiveStreamService';

export interface LiveAdaptiveLevel {
  hlsLevelIndex: number;
  label: string;
  height: number | null;
  bandwidthKbps: number | null;
}

export interface AttachAdaptiveStreamOptions {
  videoEl: HTMLVideoElement;
  streamUrl: string;
  protocol: AdaptiveStreamProtocol;
  preferredQuality?: string;
  disableInternalSubtitles?: boolean;
  onLevelsReady?: (levels: LiveAdaptiveLevel[]) => void;
  onActiveLevelChange?: (level: LiveAdaptiveLevel | null) => void;
  onFallbackToProgressive?: () => void;
  onError?: (reason: string) => void;
}

export interface AdaptiveStreamController {
  setLevel(hlsLevelIndex: number): void;
  setSubtitleTrack(trackIndex: number): void;
  destroy(): void;
}

interface HlsMinimalLevel {
  height?: number;
  bitrate?: number;
  name?: string;
}

interface HlsMinimalInstance {
  currentLevel: number;
  subtitleTrack?: number;
  levels: HlsMinimalLevel[];
  attachMedia(media: HTMLMediaElement): void;
  loadSource(url: string): void;
  on(event: string, listener: (event: string, data: Record<string, unknown>) => void): void;
  startLoad(): void;
  recoverMediaError(): void;
  destroy(): void;
}

function buildLiveLevelsFromHls(rawLevels: readonly HlsMinimalLevel[]): LiveAdaptiveLevel[] {
  const mapped: LiveAdaptiveLevel[] = rawLevels.map((lvl, idx) => {
    const height =
      typeof lvl.height === 'number' && Number.isFinite(lvl.height) && lvl.height > 0
        ? Math.round(lvl.height)
        : null;
    const bandwidthKbps =
      typeof lvl.bitrate === 'number' && Number.isFinite(lvl.bitrate) && lvl.bitrate > 0
        ? Math.round(lvl.bitrate / 1000)
        : null;
    const explicitName = typeof lvl.name === 'string' && lvl.name.trim() ? lvl.name.trim() : null;
    const label =
      explicitName ??
      (height !== null
        ? formatHeightAsQualityLabel(height)
        : bandwidthKbps !== null
          ? `${bandwidthKbps} kbps`
          : `#${idx + 1}`);

    return {
      hlsLevelIndex: idx,
      label,
      height,
      bandwidthKbps,
    };
  });

  // Sort highest -> lowest quality while preserving each level's original hlsLevelIndex
  return mapped.sort((a, b) => {
    const hA = a.height ?? -1;
    const hB = b.height ?? -1;
    if (hA !== hB) {
      return hB - hA;
    }
    return (b.bandwidthKbps ?? -1) - (a.bandwidthKbps ?? -1);
  });
}

function findPreferredHlsLevelIndex(
  levels: readonly LiveAdaptiveLevel[],
  preferredQuality?: string,
): number {
  const pref = (preferredQuality ?? 'auto').trim().toLowerCase();
  if (!pref || pref === 'auto') {
    return -1;
  }
  const exact = levels.find((lvl) => lvl.label.trim().toLowerCase() === pref);
  return exact ? exact.hlsLevelIndex : -1;
}

/**
 * Lazily attaches an adaptive stream (HLS / DASH) to an HTMLVideoElement.
 * `hls.js` is NEVER imported statically; it is loaded on-demand via dynamic `import('hls.js')`
 * solely when playing an HLS stream in browsers without native HLS support.
 */
export async function attachAdaptiveStreamAsync(
  options: AttachAdaptiveStreamOptions,
): Promise<AdaptiveStreamController> {
  const {
    videoEl,
    streamUrl,
    protocol,
    preferredQuality = 'auto',
    disableInternalSubtitles = false,
    onLevelsReady,
    onActiveLevelChange,
    onFallbackToProgressive,
    onError,
  } = options;

  let destroyed = false;
  let hlsInstance: HlsMinimalInstance | null = null;
  let cleanupNativeListeners: (() => void) | null = null;
  let recoveryAttempted = false;

  const controller: AdaptiveStreamController = {
    setLevel(hlsLevelIndex: number) {
      if (destroyed || !hlsInstance) {
        return;
      }
      hlsInstance.currentLevel = hlsLevelIndex;
    },
    setSubtitleTrack(trackIndex: number) {
      if (destroyed || !hlsInstance) {
        return;
      }
      try {
        hlsInstance.subtitleTrack = trackIndex;
      } catch {
        // Ignore if hls instance does not expose subtitleTrack setter
      }
    },
    destroy() {
      if (destroyed) {
        return;
      }
      destroyed = true;
      if (cleanupNativeListeners) {
        cleanupNativeListeners();
        cleanupNativeListeners = null;
      }
      if (hlsInstance) {
        try {
          hlsInstance.destroy();
        } catch {
          // Ignore teardown errors on detached elements
        }
        hlsInstance = null;
      }
    },
  };

  if (protocol === 'dash') {
    const canNativeDash =
      typeof videoEl.canPlayType === 'function' &&
      Boolean(videoEl.canPlayType('application/dash+xml'));

    if (canNativeDash) {
      const handleNativeError = () => {
        if (destroyed) return;
        onError?.('dash_playback_error');
        onFallbackToProgressive?.();
      };
      videoEl.addEventListener('error', handleNativeError);
      cleanupNativeListeners = () => {
        videoEl.removeEventListener('error', handleNativeError);
      };
      videoEl.src = streamUrl;
      return controller;
    }

    onError?.('dash_unsupported');
    onFallbackToProgressive?.();
    return controller;
  }

  if (protocol === 'hls') {
    const canNativeHls =
      typeof videoEl.canPlayType === 'function' &&
      Boolean(videoEl.canPlayType('application/vnd.apple.mpegurl'));

    if (canNativeHls) {
      const handleNativeError = () => {
        if (destroyed) return;
        onError?.('hls_native_error');
        onFallbackToProgressive?.();
      };
      videoEl.addEventListener('error', handleNativeError);
      cleanupNativeListeners = () => {
        videoEl.removeEventListener('error', handleNativeError);
      };
      videoEl.src = streamUrl;
      return controller;
    }

    try {
      const hlsModule = await import('hls.js');
      if (destroyed) {
        return controller;
      }

      const HlsCtor = hlsModule.default;
      if (!HlsCtor || typeof HlsCtor.isSupported !== 'function' || !HlsCtor.isSupported()) {
        onError?.('hls_unsupported');
        onFallbackToProgressive?.();
        return controller;
      }

      const hls = new HlsCtor({
        enableWorker: true,
        lowLatencyMode: false,
        capLevelToPlayerSize: true,
      }) as unknown as HlsMinimalInstance;

      hlsInstance = hls;
      let sortedLevels: LiveAdaptiveLevel[] = [];

      hls.on(HlsCtor.Events.MANIFEST_PARSED, () => {
        if (destroyed) return;
        sortedLevels = buildLiveLevelsFromHls(hls.levels ?? []);
        onLevelsReady?.(sortedLevels);
        const targetIdx = findPreferredHlsLevelIndex(sortedLevels, preferredQuality);
        hls.currentLevel = targetIdx;
        if (disableInternalSubtitles) {
          try {
            hls.subtitleTrack = -1;
          } catch {
            // Ignore when stream has no internal subtitle tracks
          }
        }
      });

      hls.on(HlsCtor.Events.LEVEL_SWITCHED, (_event, data) => {
        if (destroyed) return;
        const levelNum = typeof data.level === 'number' ? data.level : -1;
        const matched =
          sortedLevels.find((lvl) => lvl.hlsLevelIndex === levelNum) ?? null;
        onActiveLevelChange?.(matched);
      });

      hls.on(HlsCtor.Events.ERROR, (_event, data) => {
        if (destroyed) return;
        const isFatal = Boolean(data.fatal);
        if (!isFatal) {
          return;
        }
        const errorType = String(data.type ?? '');
        if (!recoveryAttempted) {
          recoveryAttempted = true;
          if (errorType === HlsCtor.ErrorTypes.NETWORK_ERROR) {
            hls.startLoad();
            return;
          }
          if (errorType === HlsCtor.ErrorTypes.MEDIA_ERROR) {
            hls.recoverMediaError();
            return;
          }
        }
        controller.destroy();
        onError?.(String(data.details ?? 'hls_fatal_error'));
        onFallbackToProgressive?.();
      });

      hls.attachMedia(videoEl);
      hls.loadSource(streamUrl);
      return controller;
    } catch {
      if (!destroyed) {
        onError?.('hls_load_failed');
        onFallbackToProgressive?.();
      }
      return controller;
    }
  }

  // Progressive fallback if attachAdaptiveStreamAsync is ever invoked directly with 'progressive'
  videoEl.src = streamUrl;
  return controller;
}
