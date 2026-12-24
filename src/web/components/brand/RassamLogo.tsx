export interface RassamLogoProps {
  /** Square size in pixels (defaults to 32) */
  size?: number;
  className?: string;
  /** Set true when adjacent visible brand text already names the logo */
  decorative?: boolean;
  ariaLabel?: string;
}

/**
 * Official Rassam SVG brand mark.
 * Automatically adapts the center lapis drop (`#182B49` -> `#E2E8F0`) on `html[data-theme="dark"]`
 * via `--rassam-logo-ink` defined in `src/web/styles/tokens.css`.
 */
export function RassamLogo({
  size = 32,
  className = '',
  decorative = false,
  ariaLabel = 'نشان رسام',
}: RassamLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 100 100"
      width={size}
      height={size}
      fill="none"
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : ariaLabel}
      aria-hidden={decorative ? true : undefined}
      className={`shrink-0 ${className}`.trim()}
    >
      <path
        d="M47.6 78.7C48.3 79.1 48.1 80.2 47.0 80.2C36.5 79.5 24.2 68.0 24.2 53.5C24.2 34.0 42.0 10.0 59.5 10.0C68.5 10.0 72.9 14.5 72.9 20.6C72.9 25.5 69.5 29.3 66.0 29.7C65.1 29.8 64.9 29.0 65.5 28.4C67.2 26.8 67.8 25.0 67.7 23.0C67.5 19.2 64.5 17.0 59.8 17.0C47.5 17.0 33.1 36.5 33.1 53.5C33.1 66.0 39.5 74.8 47.6 78.7Z"
        fill="#0E7490"
      />
      <path
        d="M47.6 29.4C42.5 35.5 37.9 44.5 37.9 54.5C37.9 67.2 44.8 75.6 53.2 75.6C59.5 75.6 63.0 71.2 63.0 64.8C63.0 57.5 58.2 52.5 54.5 47.5C50.8 42.5 48.2 36.5 48.9 29.8C49.0 28.8 48.2 28.6 47.6 29.4Z"
        fill="var(--rassam-logo-ink, #182B49)"
      />
      <path
        d="M59.8 20.7C57.6 22.8 56.4 25.8 56.6 29.2C56.9 34.5 61.5 39.0 66.5 44.5C71.5 50.0 75.8 56.5 75.8 64.5C75.8 79.0 65.0 90.0 51.2 90.0C39.2 90.0 30.5 83.0 26.0 72.8C25.6 72.0 26.4 71.5 27.1 72.3C32.5 78.6 40.5 82.9 49.5 82.9C60.2 82.9 67.5 75.5 67.5 65.2C67.5 57.5 63.5 53.0 59.5 48.0C55.5 43.0 52.0 37.5 52.2 31.0C52.4 25.5 55.5 21.8 58.8 19.9C59.6 19.4 60.4 20.1 59.8 20.7Z"
        fill="#C86D2D"
      />
    </svg>
  );
}
