import { useEffect, useState } from 'react';
import type { OfficialChannelPlatform } from '../../core/services/officialChannelsService';

export interface PlatformIconProps {
  platform: OfficialChannelPlatform;
  /** Optional admin-uploaded custom raster icon (validated data:image/png|webp|jpeg;base64,...) */
  customIconDataUrl?: string | null;
  className?: string;
}

const SAFE_RENDER_ICON_PREFIX = /^data:image\/(?:png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/;

export function isRenderableCustomIconDataUrl(
  raw: string | null | undefined,
): raw is string {
  if (!raw || typeof raw !== 'string') {
    return false;
  }
  const trimmed = raw.trim();
  return trimmed.length > 32 && SAFE_RENDER_ICON_PREFIX.test(trimmed);
}

/**
 * Distinct, offline inline SVG icons for all 9 supported platforms.
 * Zero external CDN dependencies; CSP-safe and automatically adapts to all 3 color themes.
 * Automatically renders a validated admin custom icon (object-cover) with seamless fallback to the platform SVG.
 */
export function PlatformIcon({
  platform,
  customIconDataUrl,
  className = 'w-4 h-4 shrink-0',
}: PlatformIconProps) {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [customIconDataUrl]);

  if (!imageFailed && isRenderableCustomIconDataUrl(customIconDataUrl)) {
    return (
      <img
        src={customIconDataUrl.trim()}
        alt=""
        aria-hidden="true"
        loading="lazy"
        decoding="async"
        onError={() => setImageFailed(true)}
        className={`${className} object-cover rounded-[4px]`}
      />
    );
  }

  switch (platform) {
    case 'eitaa':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className={className}
          aria-hidden="true"
          focusable="false"
        >
          <rect
            x="2.2"
            y="2.2"
            width="19.6"
            height="19.6"
            rx="5.6"
            stroke="currentColor"
            strokeWidth="1.8"
          />
          <path
            d="M16.8 8.3c-1.7-1.1-4.1-1.3-6.1-.4-2.1.9-3.4 2.9-3.1 5 .3 2.3 2.5 4 5.2 4 1.8 0 3.4-.6 4.4-1.6"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <path
            d="M8.5 12.1h6.8c.5 0 .9-.4.9-.9 0-1.1-.8-2.2-2.2-2.6"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'bale':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className={className}
          aria-hidden="true"
          focusable="false"
        >
          <path
            d="M12 2.8a8.8 8.8 0 0 0-8.8 8.8c0 2 .7 3.9 1.8 5.4l-1.3 4 4.2-1.2A8.8 8.8 0 1 0 12 2.8Z"
            stroke="currentColor"
            strokeWidth="1.85"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="m8.2 12.2 2.5 2.6 5.2-5.4"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'rubika':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className={className}
          aria-hidden="true"
          focusable="false"
        >
          <path
            d="M12 2.6 20.1 7.3v9.4L12 21.4 3.9 16.7V7.3L12 2.6Z"
            stroke="currentColor"
            strokeWidth="1.85"
            strokeLinejoin="round"
          />
          <path
            d="M12 12 20.1 7.3M12 12v9.4M12 12 3.9 7.3"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="12" r="1.4" fill="currentColor" />
        </svg>
      );

    case 'soroush':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className={className}
          aria-hidden="true"
          focusable="false"
        >
          <path
            d="M20.2 6.2c-2.8 0-4.9 1.5-6.2 3.7-1.5-1.4-3.7-2.2-6-1.7-2.5.5-4.2 2.5-4.2 4.9 0 2.9 2.6 5.2 6 5.2 3.9 0 7-2.8 8.4-6.7.8-2.3 1.8-4 3.2-4.8"
            stroke="currentColor"
            strokeWidth="1.85"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M9.6 13.6c1.5.5 3.1.1 4.2-1.1"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
          <circle cx="15.8" cy="7.2" r="1.15" fill="currentColor" />
        </svg>
      );

    case 'aparat':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className={className}
          aria-hidden="true"
          focusable="false"
        >
          <circle
            cx="12"
            cy="12"
            r="9.2"
            stroke="currentColor"
            strokeWidth="1.8"
          />
          <circle cx="12" cy="7.2" r="1.7" fill="currentColor" />
          <circle cx="16.8" cy="12" r="1.7" fill="currentColor" />
          <circle cx="12" cy="16.8" r="1.7" fill="currentColor" />
          <circle cx="7.2" cy="12" r="1.7" fill="currentColor" />
          <circle cx="12" cy="12" r="1.15" fill="currentColor" />
        </svg>
      );

    case 'telegram':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className={className}
          aria-hidden="true"
          focusable="false"
        >
          <path
            d="M21 4.4 3.3 11.4c-.7.3-.7 1.2 0 1.5l4.4 1.5 1.8 5.4c.2.6 1 .7 1.4.2l2.6-3 4.6 3.3c.6.4 1.4.1 1.6-.6L22 5.5c.2-.8-.3-1.4-1-1.1Z"
            stroke="currentColor"
            strokeWidth="1.85"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="m8 14.3 9.7-6.8"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'instagram':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className={className}
          aria-hidden="true"
          focusable="false"
        >
          <rect
            x="2.8"
            y="2.8"
            width="18.4"
            height="18.4"
            rx="5.2"
            stroke="currentColor"
            strokeWidth="1.85"
          />
          <circle
            cx="12"
            cy="12"
            r="4.1"
            stroke="currentColor"
            strokeWidth="1.85"
          />
          <circle cx="17.3" cy="6.8" r="1.15" fill="currentColor" />
        </svg>
      );

    case 'youtube':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className={className}
          aria-hidden="true"
          focusable="false"
        >
          <rect
            x="2.4"
            y="5.2"
            width="19.2"
            height="13.6"
            rx="3.8"
            stroke="currentColor"
            strokeWidth="1.85"
          />
          <polygon points="10,9.1 16,12 10,14.9" fill="currentColor" />
        </svg>
      );

    case 'website':
    default:
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className={className}
          aria-hidden="true"
          focusable="false"
        >
          <circle
            cx="12"
            cy="12"
            r="9"
            stroke="currentColor"
            strokeWidth="1.85"
          />
          <path
            d="M3.2 12h17.6"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <path
            d="M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18Z"
            stroke="currentColor"
            strokeWidth="1.75"
          />
        </svg>
      );
  }
}
