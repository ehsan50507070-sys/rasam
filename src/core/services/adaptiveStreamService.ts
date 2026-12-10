import {
  ContentFileKind,
  VIDEO_QUALITY_LABELS,
  type AdaptiveStreamProtocol,
  type ContentFile,
  type VideoQualityLabel,
} from '../domain/content';

export interface AdaptiveQualityLevel {
  id: string;
  label: string;
  height: number | null;
  bandwidthKbps: number | null;
  url: string;
}

export interface NetworkConnectionHint {
  effectiveType?: string;
  downlinkMbps?: number;
  saveData?: boolean;
}

export interface ResolvedVideoPlaybackSources {
  streamManifestFile: ContentFile | null;
  progressiveRenditions: ContentFile[];
  subtitleFiles: ContentFile[];
}

export function normalizeVideoQualityLabel(
  value?: string | null,
): VideoQualityLabel | null {
  if (!value || typeof value !== 'string') {
    return null;
  }
  const normalized = value.trim().toLowerCase();
  if ((VIDEO_QUALITY_LABELS as readonly string[]).includes(normalized)) {
    return normalized as VideoQualityLabel;
  }
  return null;
}

export function parseQualityHeight(label?: string | null): number | null {
  if (!label) {
    return null;
  }
  const match = label.trim().match(/^(\d{3,4})p$/i);
  if (!match) {
    return null;
  }
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function formatHeightAsQualityLabel(height: number | null): string {
  if (typeof height === 'number' && Number.isFinite(height) && height > 0) {
    return `${Math.round(height)}p`;
  }
  return 'auto';
}

export function detectStreamProtocol(
  urlOrFileName: string,
  mimeType?: string | null,
): AdaptiveStreamProtocol {
  const cleanUrl = (urlOrFileName ?? '').trim().toLowerCase().split(/[?#]/)[0] ?? '';
  const cleanMime = (mimeType ?? '').trim().toLowerCase();

  if (
    cleanUrl.endsWith('.m3u8') ||
    cleanMime.includes('mpegurl') ||
    cleanMime.includes('vnd.apple.mpegurl')
  ) {
    return 'hls';
  }

  if (
    cleanUrl.endsWith('.mpd') ||
    cleanMime.includes('dash+xml')
  ) {
    return 'dash';
  }

  return 'progressive';
}

function parseHlsAttributes(attrString: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const regex = /([A-Z0-9-]+)=("([^"]*)"|[^,]*)/gi;
  let match: RegExpExecArray | null = regex.exec(attrString);
  while (match) {
    const key = match[1].toUpperCase();
    const val = (match[3] !== undefined ? match[3] : match[2] ?? '').trim();
    attrs[key] = val;
    match = regex.exec(attrString);
  }
  return attrs;
}

function resolvePlaylistVariantUrl(rawUri: string, baseUrl?: string): string {
  const trimmed = rawUri.trim();
  if (!trimmed) {
    return '';
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  if (baseUrl && baseUrl.trim().length > 0) {
    try {
      return new URL(trimmed, baseUrl).toString();
    } catch {
      return trimmed;
    }
  }
  return trimmed;
}

function sortQualityLevelsDesc(levels: AdaptiveQualityLevel[]): AdaptiveQualityLevel[] {
  return [...levels].sort((a, b) => {
    const hA = a.height ?? -1;
    const hB = b.height ?? -1;
    if (hA !== hB) {
      return hB - hA;
    }
    const bwA = a.bandwidthKbps ?? -1;
    const bwB = b.bandwidthKbps ?? -1;
    return bwB - bwA;
  });
}

/**
 * Parses an HLS Master Playlist (#EXTM3U / #EXT-X-STREAM-INF) into sorted quality levels
 * (highest resolution/bandwidth to lowest).
 */
export function parseHlsMasterPlaylist(
  manifestText: string,
  baseUrl?: string,
): AdaptiveQualityLevel[] {
  const normalized = (manifestText ?? '')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');

  const lines = normalized.split('\n').map((line) => line.trim());
  const levels: AdaptiveQualityLevel[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (!line.toUpperCase().startsWith('#EXT-X-STREAM-INF:')) {
      continue;
    }

    const attrPart = line.slice('#EXT-X-STREAM-INF:'.length);
    const attrs = parseHlsAttributes(attrPart);

    // Find next non-empty, non-comment URI line
    let variantUri = '';
    for (let j = i + 1; j < lines.length; j += 1) {
      const candidate = lines[j];
      if (!candidate) {
        continue;
      }
      if (candidate.startsWith('#')) {
        if (candidate.toUpperCase().startsWith('#EXT-X-STREAM-INF:')) {
          break;
        }
        continue;
      }
      variantUri = candidate;
      i = j;
      break;
    }

    if (!variantUri) {
      continue;
    }

    let height: number | null = null;
    if (attrs.RESOLUTION) {
      const resMatch = attrs.RESOLUTION.match(/^\d+x(\d+)$/i);
      if (resMatch) {
        const parsedH = Number.parseInt(resMatch[1], 10);
        if (Number.isFinite(parsedH) && parsedH > 0) {
          height = parsedH;
        }
      }
    }

    const rawBw = attrs['AVERAGE-BANDWIDTH'] ?? attrs.BANDWIDTH;
    let bandwidthKbps: number | null = null;
    if (rawBw) {
      const bwBps = Number.parseInt(rawBw, 10);
      if (Number.isFinite(bwBps) && bwBps > 0) {
        bandwidthKbps = Math.round(bwBps / 1000);
      }
    }

    const explicitName = attrs.NAME?.trim();
    const label =
      explicitName ||
      (height !== null
        ? `${height}p`
        : bandwidthKbps !== null
          ? `${bandwidthKbps} kbps`
          : `Track ${levels.length + 1}`);

    const resolvedUrl = resolvePlaylistVariantUrl(variantUri, baseUrl);
    levels.push({
      id: `hls-${levels.length}-${height ?? bandwidthKbps ?? 'v'}`,
      label,
      height,
      bandwidthKbps,
      url: resolvedUrl,
    });
  }

  return sortQualityLevelsDesc(levels);
}

function readXmlAttr(tagSource: string, attrName: string): string | null {
  const re = new RegExp(`\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i');
  const match = tagSource.match(re);
  if (!match) {
    return null;
  }
  return (match[1] ?? match[2] ?? '').trim();
}

/**
 * Safely extracts video <Representation> quality tiers from a DASH (.mpd) manifest
 * using regex attribute extraction (never invokes an XML parser that could evaluate entities).
 */
export function parseDashManifest(mpdText: string): AdaptiveQualityLevel[] {
  const cleaned = (mpdText ?? '').replace(/^\uFEFF/, '');
  if (!cleaned || /<!\s*entity\b|<!\s*doctype\b/i.test(cleaned)) {
    return [];
  }

  const levels: AdaptiveQualityLevel[] = [];
  const repRegex = /<Representation\b([^>]*?)(?:\/>|>([\s\S]*?)<\/Representation>)/gi;
  let match: RegExpExecArray | null = repRegex.exec(cleaned);

  while (match) {
    const attrText = match[1] ?? '';
    const innerBody = match[2] ?? '';

    const mimeType = (readXmlAttr(attrText, 'mimeType') ?? '').toLowerCase();
    const rawHeight = readXmlAttr(attrText, 'height');
    const rawBandwidth = readXmlAttr(attrText, 'bandwidth');
    const repId = readXmlAttr(attrText, 'id') ?? `dash-${levels.length}`;

    // Skip explicitly audio/text representations
    const isNonVideoMime =
      mimeType.startsWith('audio/') ||
      mimeType.startsWith('text/') ||
      mimeType.startsWith('application/');

    const parsedHeight = rawHeight ? Number.parseInt(rawHeight, 10) : NaN;
    const height =
      Number.isFinite(parsedHeight) && parsedHeight > 0 ? parsedHeight : null;

    if (isNonVideoMime || (height === null && !mimeType.startsWith('video/'))) {
      match = repRegex.exec(cleaned);
      continue;
    }

    const parsedBw = rawBandwidth ? Number.parseInt(rawBandwidth, 10) : NaN;
    const bandwidthKbps =
      Number.isFinite(parsedBw) && parsedBw > 0 ? Math.round(parsedBw / 1000) : null;

    const baseUrlMatch = innerBody.match(/<BaseURL\b[^>]*>([^<]+)<\/BaseURL>/i);
    const url = baseUrlMatch?.[1]?.trim() ?? '';

    const label =
      height !== null
        ? `${height}p`
        : bandwidthKbps !== null
          ? `${bandwidthKbps} kbps`
          : repId;

    levels.push({
      id: `dash-${repId}`,
      label,
      height,
      bandwidthKbps,
      url,
    });

    match = repRegex.exec(cleaned);
  }

  return sortQualityLevelsDesc(levels);
}

/**
 * Chooses the optimal initial quality level index from a quality list (highest -> lowest or arbitrary order)
 * based on browser network hints (Save-Data, effectiveType, downlinkMbps).
 */
export function pickRecommendedQualityIndex(
  levels: readonly AdaptiveQualityLevel[],
  networkHint?: NetworkConnectionHint,
): number {
  if (levels.length === 0) {
    return -1;
  }
  if (levels.length === 1) {
    return 0;
  }

  const indexed = levels.map((level, index) => ({
    index,
    height: level.height ?? parseQualityHeight(level.label) ?? 0,
    bandwidthKbps: level.bandwidthKbps ?? 0,
  }));

  const sortedLowToHigh = [...indexed].sort(
    (a, b) => a.height - b.height || a.bandwidthKbps - b.bandwidthKbps,
  );
  const sortedHighToLow = [...sortedLowToHigh].reverse();

  const lowestIdx = sortedLowToHigh[0].index;

  const effectiveType = (networkHint?.effectiveType ?? '').trim().toLowerCase();
  const downlinkMbps =
    typeof networkHint?.downlinkMbps === 'number' && Number.isFinite(networkHint.downlinkMbps)
      ? networkHint.downlinkMbps
      : undefined;
  const saveData = Boolean(networkHint?.saveData);

  // Constrained / Save-Data / 2G -> lowest available quality
  if (saveData || effectiveType === 'slow-2g' || effectiveType === '2g') {
    return lowestIdx;
  }

  // 3G or slow downlink (< 1.5 Mbps) -> highest tier <= 480p (or lowest)
  if (effectiveType === '3g' || (downlinkMbps !== undefined && downlinkMbps < 1.5)) {
    const match480 = sortedHighToLow.find((item) => item.height > 0 && item.height <= 480);
    return match480 ? match480.index : lowestIdx;
  }

  // Moderate connection (< 4 Mbps) -> highest tier <= 720p (or lowest)
  if (downlinkMbps !== undefined && downlinkMbps < 4) {
    const match720 = sortedHighToLow.find((item) => item.height > 0 && item.height <= 720);
    return match720 ? match720.index : lowestIdx;
  }

  // Fast / unknown connection -> highest tier <= 1080p default cap (or highest available if only >1080p)
  const capped1080 = sortedHighToLow.find((item) => item.height > 0 && item.height <= 1080);
  if (capped1080) {
    return capped1080.index;
  }
  return sortedHighToLow[0].index;
}

/**
 * Separates content files into adaptive stream manifest, progressive video renditions (sorted by quality height descending),
 * and subtitle tracks.
 */
export function resolveVideoPlaybackSources(
  files: readonly ContentFile[],
): ResolvedVideoPlaybackSources {
  const streamManifestFile =
    files.find((f) => f.kind === ContentFileKind.StreamManifest) ?? null;

  const subtitleFiles = files.filter((f) => f.kind === ContentFileKind.Subtitle);

  const mainFiles = files.filter((f) => f.kind === ContentFileKind.Main);
  const progressiveRenditions = [...mainFiles].sort((a, b) => {
    const hA = parseQualityHeight(a.qualityLabel) ?? -1;
    const hB = parseQualityHeight(b.qualityLabel) ?? -1;
    if (hA !== hB) {
      return hB - hA;
    }
    const bwA = a.bandwidthKbps ?? -1;
    const bwB = b.bandwidthKbps ?? -1;
    if (bwA !== bwB) {
      return bwB - bwA;
    }
    return a.sortOrder - b.sortOrder || a.id - b.id;
  });

  return {
    streamManifestFile,
    progressiveRenditions,
    subtitleFiles,
  };
}
