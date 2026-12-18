import type { OfficialChannelPlatform } from '../../core/services/officialChannelsService';

interface OfficialChannelIconProps {
  platform: OfficialChannelPlatform;
  className?: string;
}

/**
 * Crisp inline SVG icons for official messenger and social channels.
 * Zero external CDN dependencies; CSP-safe and automatically adapts to all 3 color themes via currentColor.
 */
export function OfficialChannelIcon({
  platform,
  className = 'w-4 h-4 shrink-0',
}: OfficialChannelIconProps) {
  switch (platform) {
    case 'eitaa':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
          focusable="false"
        >
          <path d="M21 11.5a8.5 8.5 0 0 1-12.6 7.4L4 20l1.2-4.2A8.5 8.5 0 1 1 21 11.5Z" />
          <path d="M9.5 11.5h5" />
          <path d="M9.5 8.5h4" />
          <path d="M9.5 14.5h3.5" />
        </svg>
      );

    case 'bale':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
          focusable="false"
        >
          <path d="M12 3a8.5 8.5 0 0 0-8.5 8.5c0 1.8.6 3.5 1.5 4.8L4 21l4.8-1a8.5 8.5 0 1 0 3.2-17Z" />
          <path d="m8.8 12.2 2.2 2.2 4.4-4.8" />
        </svg>
      );

    case 'rubika':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
          focusable="false"
        >
          <path d="M12 2.8 20 7.4v9.2L12 21.2 4 16.6V7.4L12 2.8Z" />
          <path d="M12 12 20 7.4" />
          <path d="M12 12v9.2" />
          <path d="M12 12 4 7.4" />
        </svg>
      );

    case 'soroush':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
          focusable="false"
        >
          <path d="M19.5 6.5c-2.6 0-4.6 1.5-5.8 3.6-1.4-1.3-3.5-2-5.7-1.6-2.4.4-4 2.3-4 4.6 0 2.7 2.4 4.9 5.5 4.9 3.6 0 6.5-2.6 7.8-6.2.8-2.2 1.8-3.8 3.2-4.7" />
          <circle cx="15.5" cy="7.2" r="1.1" fill="currentColor" stroke="none" />
        </svg>
      );

    case 'aparat':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
          focusable="false"
        >
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="7.5" r="1.6" />
          <circle cx="16.5" cy="12" r="1.6" />
          <circle cx="12" cy="16.5" r="1.6" />
          <circle cx="7.5" cy="12" r="1.6" />
          <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
        </svg>
      );

    case 'telegram':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
          focusable="false"
        >
          <path d="M21 4.5 3.4 11.4c-.7.3-.7 1.2 0 1.5l4.4 1.5 1.8 5.3c.2.6 1 .7 1.4.2l2.6-3 4.5 3.3c.6.4 1.4.1 1.6-.6L22 5.6c.2-.8-.3-1.4-1-1.1Z" />
          <path d="m8 14.3 9.5-6.6" />
        </svg>
      );

    case 'instagram':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
          focusable="false"
        >
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.2" cy="6.8" r="1" fill="currentColor" stroke="none" />
        </svg>
      );

    case 'youtube':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
          focusable="false"
        >
          <rect x="2.5" y="5.5" width="19" height="13" rx="3.5" />
          <polygon points="10 9.5 15.5 12 10 14.5 10 9.5" fill="currentColor" stroke="none" />
        </svg>
      );

    case 'website':
    default:
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
          focusable="false"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18" />
          <path d="M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18Z" />
        </svg>
      );
  }
}
