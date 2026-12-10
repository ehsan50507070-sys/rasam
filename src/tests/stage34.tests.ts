import {
  ContentFileKind,
  FileStorageType,
  type ContentFile,
} from '../core/domain/content';
import {
  detectStreamProtocol,
  parseDashManifest,
  parseHlsMasterPlaylist,
  pickRecommendedQualityIndex,
  resolveVideoPlaybackSources,
} from '../core/services/adaptiveStreamService';
import { validateForPublish } from '../core/services/contentPublishValidator';
import { validateUploadedFile } from '../core/services/fileValidationService';
import { validateCspPolicy } from '../core/services/securityAuditService';
import { envConfig } from '../infrastructure/config/envConfig';
import { assert, assertEqual, type UnitTestCase } from './testRunner';

const STAGE34_UPDATED_CSP =
  "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob: data: https:; font-src 'self' data:; connect-src 'self' blob: data: https:; frame-src 'self' blob: https://www.aparat.com https://aparat.com; object-src 'self' blob:; base-uri 'self'";

function utf8(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

export const stage34Tests: UnitTestCase[] = [
  {
    id: 'stage34-manifest-file-validation-and-xss-xxe-guards',
    nameKey: 'tests.stage34.manifestValidationAndSecurity.name',
    descriptionKey: 'tests.stage34.manifestValidationAndSecurity.desc',
    run: async () => {
      const validM3u8 = [
        '#EXTM3U',
        '#EXT-X-VERSION:3',
        '#EXT-X-STREAM-INF:BANDWIDTH=2800000,RESOLUTION=1280x720',
        '720p/index.m3u8',
      ].join('\n');

      const validM3u8Res = validateUploadedFile({
        originalFileName: 'master.m3u8',
        bytes: utf8(validM3u8),
        visibility: 'private',
      });
      assert(validM3u8Res.isValid, 'Valid #EXTM3U manifest must pass validation');
      assertEqual(validM3u8Res.category, 'stream', 'm3u8 category must be stream');
      assertEqual(
        validM3u8Res.detectedMimeType,
        'application/vnd.apple.mpegurl',
        'm3u8 MIME type must match application/vnd.apple.mpegurl',
      );

      const validMpd = `<?xml version="1.0" encoding="UTF-8"?>
<MPD xmlns="urn:mpeg:dash:schema:mpd:2011" type="static">
  <Period>
    <AdaptationSet mimeType="video/mp4">
      <Representation id="1" mimeType="video/mp4" height="720" bandwidth="2500000" />
    </AdaptationSet>
  </Period>
</MPD>`;

      const validMpdRes = validateUploadedFile({
        originalFileName: 'stream.mpd',
        bytes: utf8(validMpd),
        visibility: 'private',
      });
      assert(validMpdRes.isValid, 'Valid <MPD> manifest must pass validation');
      assertEqual(validMpdRes.category, 'stream', 'mpd category must be stream');
      assertEqual(
        validMpdRes.detectedMimeType,
        'application/dash+xml',
        'mpd MIME type must match application/dash+xml',
      );

      const xssM3u8 = '#EXTM3U\n#EXTINF:5,<script>alert(1)</script>\nseg0.ts\n';
      const xssRes = validateUploadedFile({
        originalFileName: 'evil.m3u8',
        bytes: utf8(xssM3u8),
        visibility: 'private',
      });
      assert(!xssRes.isValid, 'm3u8 containing <script> must be rejected');
      assertEqual(
        xssRes.errorCode,
        'FILE_SIGNATURE_MISMATCH',
        'XSS m3u8 payload must fail with FILE_SIGNATURE_MISMATCH',
      );

      const xxeMpd = `<?xml version="1.0"?>
<!DOCTYPE foo [ <!ENTITY xxe SYSTEM "file:///etc/passwd"> ]>
<MPD><Period>&xxe;</Period></MPD>`;
      const xxeRes = validateUploadedFile({
        originalFileName: 'xxe.mpd',
        bytes: utf8(xxeMpd),
        visibility: 'private',
      });
      assert(!xxeRes.isValid, 'mpd containing <!ENTITY / <!DOCTYPE must be rejected');
      assertEqual(
        xxeRes.errorCode,
        'FILE_SIGNATURE_MISMATCH',
        'XXE mpd payload must fail with FILE_SIGNATURE_MISMATCH',
      );

      const invalidHeaderM3u8 = validateUploadedFile({
        originalFileName: 'not-hls.m3u8',
        bytes: utf8('JUST RANDOM TEXT'),
        visibility: 'private',
      });
      assert(!invalidHeaderM3u8.isValid, 'm3u8 missing #EXTM3U header must be rejected');
      assertEqual(
        invalidHeaderM3u8.errorCode,
        'FILE_SIGNATURE_MISMATCH',
        'Invalid m3u8 header must fail with FILE_SIGNATURE_MISMATCH',
      );
    },
  },
  {
    id: 'stage34-manifest-parsing-and-network-quality-picker',
    nameKey: 'tests.stage34.manifestParsingAndQualityPicker.name',
    descriptionKey: 'tests.stage34.manifestParsingAndQualityPicker.desc',
    run: async () => {
      assertEqual(
        detectStreamProtocol('https://cdn.meraj.local/v1/master.m3u8?token=abc'),
        'hls',
        '.m3u8 URL must resolve to hls',
      );
      assertEqual(
        detectStreamProtocol('https://cdn.meraj.local/v1/manifest.mpd'),
        'dash',
        '.mpd URL must resolve to dash',
      );
      assertEqual(
        detectStreamProtocol('https://cdn.meraj.local/v1/video.mp4'),
        'progressive',
        '.mp4 URL must resolve to progressive',
      );

      const hlsMaster = [
        '#EXTM3U',
        '#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=640x360',
        'low/index.m3u8',
        '#EXT-X-STREAM-INF:BANDWIDTH=5200000,RESOLUTION=1920x1080',
        'high/index.m3u8',
        '#EXT-X-STREAM-INF:BANDWIDTH=1400000,RESOLUTION=854x480',
        'mid/index.m3u8',
        '#EXT-X-STREAM-INF:BANDWIDTH=2800000,RESOLUTION=1280x720',
        'hd/index.m3u8',
      ].join('\n');

      const hlsLevels = parseHlsMasterPlaylist(
        hlsMaster,
        'https://media.meraj.local/videos/lesson1/master.m3u8',
      );
      assertEqual(hlsLevels.length, 4, 'HLS master playlist must parse 4 levels');
      assertEqual(hlsLevels[0].label, '1080p', 'Highest HLS level must be 1080p first');
      assertEqual(hlsLevels[0].bandwidthKbps, 5200, '1080p bandwidth must be 5200 kbps');
      assertEqual(
        hlsLevels[0].url,
        'https://media.meraj.local/videos/lesson1/high/index.m3u8',
        'Relative variant URL must resolve against baseUrl',
      );
      assertEqual(hlsLevels[3].label, '360p', 'Lowest HLS level must be 360p last');

      const dashMpd = `<?xml version="1.0"?>
<MPD type="static">
  <Period>
    <AdaptationSet mimeType="video/mp4">
      <Representation id="v360" mimeType="video/mp4" height="360" bandwidth="750000" />
      <Representation id="v720" mimeType="video/mp4" height="720" bandwidth="2600000" />
      <Representation id="v1080" mimeType="video/mp4" height="1080" bandwidth="5000000" />
    </AdaptationSet>
    <AdaptationSet mimeType="audio/mp4">
      <Representation id="a1" mimeType="audio/mp4" bandwidth="128000" />
    </AdaptationSet>
  </Period>
</MPD>`;

      const dashLevels = parseDashManifest(dashMpd);
      assertEqual(dashLevels.length, 3, 'DASH parser must extract only 3 video representations');
      assertEqual(dashLevels[0].label, '1080p', 'First DASH level must be 1080p');
      assertEqual(dashLevels[1].label, '720p', 'Second DASH level must be 720p');
      assertEqual(dashLevels[2].label, '360p', 'Third DASH level must be 360p');

      const saveDataIdx = pickRecommendedQualityIndex(hlsLevels, { saveData: true });
      assertEqual(
        hlsLevels[saveDataIdx].label,
        '360p',
        'saveData=true must pick lowest available quality (360p)',
      );

      const slow2gIdx = pickRecommendedQualityIndex(hlsLevels, { effectiveType: '2g' });
      assertEqual(
        hlsLevels[slow2gIdx].label,
        '360p',
        '2g connection must pick lowest available quality (360p)',
      );

      const threeGIdx = pickRecommendedQualityIndex(hlsLevels, {
        effectiveType: '3g',
        downlinkMbps: 1.2,
      });
      assertEqual(
        hlsLevels[threeGIdx].label,
        '480p',
        '3g / <1.5 Mbps connection must pick highest quality <= 480p',
      );

      const mediumIdx = pickRecommendedQualityIndex(hlsLevels, {
        effectiveType: '4g',
        downlinkMbps: 2.8,
      });
      assertEqual(
        hlsLevels[mediumIdx].label,
        '720p',
        '<4 Mbps downlink must pick highest quality <= 720p',
      );

      const fast4gIdx = pickRecommendedQualityIndex(hlsLevels, {
        effectiveType: '4g',
        downlinkMbps: 18,
      });
      assertEqual(
        hlsLevels[fast4gIdx].label,
        '1080p',
        'Fast 4g connection must pick 1080p',
      );
    },
  },
  {
    id: 'stage34-publish-validator-stream-manifest-rule',
    nameKey: 'tests.stage34.publishValidatorStreamManifest.name',
    descriptionKey: 'tests.stage34.publishValidatorStreamManifest.desc',
    run: async () => {
      const baseInput = {
        item: {
          title: 'مستند کیهان‌شناسی تطبیقی',
          summary: 'پخش ویدیوی آموزشی با استریم تطبیقی HLS.',
          body: null,
          format: 'Video' as const,
          thumbnailKey: 'public/thumb-cosmos.jpg',
        },
        topicIds: [1],
        sources: [{ title: 'بایگانی علمی معراج', url: 'https://meraj.local/source' }],
      };

      const streamOnlyVideo = validateForPublish({
        ...baseInput,
        files: [
          {
            kind: ContentFileKind.StreamManifest,
            storageType: FileStorageType.External,
            storageKey: null,
            externalUrl: 'https://stream.meraj.local/cosmos/master.m3u8',
          },
        ],
      });
      assert(
        streamOnlyVideo.isValid,
        'Video with valid StreamManifest must pass publish validation without separate progressive Main file',
      );

      const streamOnlyFilm = validateForPublish({
        ...baseInput,
        item: { ...baseInput.item, format: 'Film' },
        files: [
          {
            kind: ContentFileKind.StreamManifest,
            storageType: FileStorageType.Local,
            storageKey: 'private/film-master.m3u8',
            externalUrl: null,
          },
        ],
      });
      assert(
        streamOnlyFilm.isValid,
        'Film with valid StreamManifest must pass publish validation',
      );

      const subtitleOnlyVideo = validateForPublish({
        ...baseInput,
        files: [
          {
            kind: ContentFileKind.Subtitle,
            storageType: FileStorageType.Local,
            storageKey: 'private/sub-fa.vtt',
            externalUrl: null,
          },
        ],
      });
      assert(!subtitleOnlyVideo.isValid, 'Subtitle-only Video must still fail publish validation');
      assert(
        subtitleOnlyVideo.errors.some((e) => e.code === 'MAIN_FILE_REQUIRED'),
        'Subtitle-only Video must produce MAIN_FILE_REQUIRED error',
      );
    },
  },
  {
    id: 'stage34-playback-source-resolution-csp-and-config',
    nameKey: 'tests.stage34.playbackSourcesCspAndConfig.name',
    descriptionKey: 'tests.stage34.playbackSourcesCspAndConfig.desc',
    run: async () => {
      const files: ContentFile[] = [
        {
          id: 1,
          contentId: 50,
          kind: ContentFileKind.Subtitle,
          storageType: FileStorageType.Local,
          storageKey: 'private/fa.vtt',
          externalUrl: null,
          originalFileName: 'fa.vtt',
          mimeType: 'text/vtt',
          sizeBytes: 1200,
          isDownloadable: false,
          sortOrder: 1,
          subtitleLang: 'fa',
          subtitleLabel: 'فارسی',
          isDefaultTrack: true,
        },
        {
          id: 2,
          contentId: 50,
          kind: ContentFileKind.Main,
          storageType: FileStorageType.Local,
          storageKey: 'private/video-360p.mp4',
          externalUrl: null,
          originalFileName: 'video-360p.mp4',
          mimeType: 'video/mp4',
          sizeBytes: 10_000_000,
          isDownloadable: true,
          sortOrder: 2,
          qualityLabel: '360p',
          bandwidthKbps: 800,
        },
        {
          id: 3,
          contentId: 50,
          kind: ContentFileKind.StreamManifest,
          storageType: FileStorageType.External,
          storageKey: null,
          externalUrl: 'https://stream.meraj.local/v50/master.m3u8',
          originalFileName: 'master.m3u8',
          mimeType: 'application/vnd.apple.mpegurl',
          sizeBytes: null,
          isDownloadable: false,
          sortOrder: 3,
          streamProtocol: 'hls',
        },
        {
          id: 4,
          contentId: 50,
          kind: ContentFileKind.Main,
          storageType: FileStorageType.Local,
          storageKey: 'private/video-1080p.mp4',
          externalUrl: null,
          originalFileName: 'video-1080p.mp4',
          mimeType: 'video/mp4',
          sizeBytes: 45_000_000,
          isDownloadable: true,
          sortOrder: 4,
          qualityLabel: '1080p',
          bandwidthKbps: 5000,
        },
        {
          id: 5,
          contentId: 50,
          kind: ContentFileKind.Main,
          storageType: FileStorageType.Local,
          storageKey: 'private/video-720p.mp4',
          externalUrl: null,
          originalFileName: 'video-720p.mp4',
          mimeType: 'video/mp4',
          sizeBytes: 24_000_000,
          isDownloadable: true,
          sortOrder: 5,
          qualityLabel: '720p',
          bandwidthKbps: 2600,
        },
      ];

      const resolved = resolveVideoPlaybackSources(files);
      assert(resolved.streamManifestFile !== null, 'StreamManifest file must be separated');
      assertEqual(resolved.streamManifestFile?.id, 3, 'StreamManifest id must be 3');
      assertEqual(resolved.subtitleFiles.length, 1, 'Subtitle files must be separated');
      assertEqual(resolved.subtitleFiles[0].id, 1, 'Subtitle file id must be 1');
      assertEqual(
        resolved.progressiveRenditions.length,
        3,
        'Progressive renditions must include all 3 Main files',
      );
      assertEqual(
        resolved.progressiveRenditions.map((f) => f.qualityLabel).join(','),
        '1080p,720p,360p',
        'Progressive renditions must be sorted from highest to lowest quality',
      );

      const cspResult = validateCspPolicy(STAGE34_UPDATED_CSP);
      assert(
        cspResult.isValid,
        `Updated Stage 34 CSP policy must pass validateCspPolicy without issues: ${cspResult.issues.join(', ')}`,
      );
      assert(
        (cspResult.directives['media-src'] ?? []).includes('https:'),
        'CSP media-src must include https:',
      );
      assert(
        (cspResult.directives['connect-src'] ?? []).includes('https:'),
        'CSP connect-src must include https:',
      );

      assert(envConfig.stageNumber >= 34, 'envConfig.stageNumber must be >= 34');
      assert(envConfig.totalStages >= 34, 'envConfig.totalStages must be >= 34');
      assertEqual(envConfig.databaseVersion, 23, 'envConfig.databaseVersion must stay 23');
    },
  },
];
