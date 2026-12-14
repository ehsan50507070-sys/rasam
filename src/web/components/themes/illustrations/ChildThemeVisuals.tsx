interface ChildThemeVisualsProps {
  className?: string;
}

/**
 * Stage 48 Lazy-Loaded Paper-cut Storybook Illustration for Child Environment (4–9 years).
 * Pure inline SVG: open storybook with turning pages & growing green sprouts,
 * smiling sun behind layered fluffy clouds, colorful paper rockets along curved dotted trails
 * with golden stars, and soft mint rolling hills.
 * Strictly CSP-safe: zero external URLs, zero scripts, zero foreignObject.
 */
export default function ChildThemeVisuals({ className = '' }: ChildThemeVisualsProps) {
  return (
    <svg
      viewBox="0 0 360 156"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={`rassam-theme-svg ${className}`.trim()}
    >
      <defs>
        <linearGradient id="rassamChildSky" x1="0" y1="0" x2="360" y2="156" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E0F2FE" stopOpacity="0.65" />
          <stop offset="60%" stopColor="#FEF3C7" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#D1FAE5" stopOpacity="0.5" />
        </linearGradient>
        <linearGradient id="rassamChildHillBack" x1="0" y1="100" x2="360" y2="156" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A7F3D0" />
          <stop offset="100%" stopColor="#6EE7B7" />
        </linearGradient>
        <linearGradient id="rassamChildHillFront" x1="0" y1="114" x2="360" y2="156" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#86EFAC" />
          <stop offset="100%" stopColor="#34D399" />
        </linearGradient>
        <linearGradient id="rassamChildSun" x1="258" y1="12" x2="306" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
      </defs>

      {/* Soft storybook backdrop */}
      <rect x="4" y="4" width="352" height="148" rx="20" fill="url(#rassamChildSky)" />

      {/* Warm smiling sun peeking behind layered clouds */}
      <g transform="translate(278 36)">
        <circle cx="0" cy="0" r="24" fill="url(#rassamChildSun)" opacity="0.22" />
        <circle cx="0" cy="0" r="17" fill="url(#rassamChildSun)" />
        <circle cx="-5" cy="-2" r="1.7" fill="#78350F" />
        <circle cx="5" cy="-2" r="1.7" fill="#78350F" />
        <path
          d="M-5 4 C-2 7.5 2 7.5 5 4"
          stroke="#78350F"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <circle cx="-8.5" cy="1.5" r="2" fill="#FB923C" opacity="0.45" />
        <circle cx="8.5" cy="1.5" r="2" fill="#FB923C" opacity="0.45" />
      </g>

      {/* Paper-cut layered fluffy clouds */}
      <g>
        <path
          d="M236 60 H322 C330 60 335 55 335 49 C335 43.5 330.5 39.5 324.5 39 C322.5 31.5 315.5 27 307.5 28 C302 22 292 22 286 28 C280 26.5 273 30 271 36.5 C265 37 260 41.5 260 47.5 C260 49 260.4 50.5 261 52 H236 Z"
          fill="#FFFFFF"
          opacity="0.96"
        />
        <path
          d="M28 54 H96 C103 54 108 49.5 108 44 C108 39 104 35.5 98.5 35 C96.5 29 90.5 25.5 84 26.5 C79.5 21.5 71 21.5 66 26.5 C61 25.5 55.5 28.5 54 33.5 C49 34 45 37.8 45 43 C45 44.3 45.4 45.5 46 46.5 H28 Z"
          fill="#FFFFFF"
          opacity="0.9"
        />
      </g>

      {/* Curved dotted flight trails */}
      <path
        d="M52 108 C88 74, 128 34, 174 36"
        stroke="#0284C7"
        strokeWidth="2"
        strokeDasharray="4 5"
        strokeLinecap="round"
        opacity="0.65"
      />
      <path
        d="M232 98 C258 76, 286 68, 314 78"
        stroke="#D97706"
        strokeWidth="1.8"
        strokeDasharray="4 5"
        strokeLinecap="round"
        opacity="0.6"
      />

      {/* Colorful paper rocket #1 (top center-left) */}
      <g transform="translate(174 34) rotate(-14)">
        <path d="M18 0 L-12 -10 L-6 0 L-12 10 Z" fill="#F97316" />
        <path d="M18 0 L-6 0 L-12 10 Z" fill="#EA580C" />
        <path d="M18 0 L-5 -2 L-8 4 Z" fill="#FDBA74" opacity="0.85" />
      </g>

      {/* Colorful paper rocket #2 (right mid) */}
      <g transform="translate(314 78) rotate(16)">
        <path d="M14 0 L-10 -8 L-5 0 L-10 8 Z" fill="#0EA5E9" />
        <path d="M14 0 L-5 0 L-10 8 Z" fill="#0369A1" />
      </g>

      {/* Golden stars */}
      <path
        d="M124 22 L126.5 27.5 L132.5 28.2 L128 32.2 L129.2 38 L124 35 L118.8 38 L120 32.2 L115.5 28.2 L121.5 27.5 Z"
        fill="#FBBF24"
      />
      <path
        d="M222 24 L224 28.2 L228.5 28.8 L225.2 31.8 L226 36.2 L222 34 L218 36.2 L218.8 31.8 L215.5 28.8 L220 28.2 Z"
        fill="#F59E0B"
      />
      <circle cx="148" cy="54" r="3" fill="#38BDF8" opacity="0.7" />
      <circle cx="242" cy="48" r="2.6" fill="#FBBF24" opacity="0.85" />

      {/* Mint paper-cut rolling hills */}
      <path
        d="M4 126 C64 96, 134 100, 198 122 C258 142, 310 104, 356 118 V152 H4 Z"
        fill="url(#rassamChildHillBack)"
        opacity="0.75"
      />
      <path
        d="M4 134 C76 112, 152 132, 232 122 C288 115, 326 124, 356 130 V152 H4 Z"
        fill="url(#rassamChildHillFront)"
        opacity="0.88"
      />

      {/* Open Paper-cut Storybook with layered turning pages & growing green sprouts */}
      <g transform="translate(132 72)">
        {/* Book shadow */}
        <ellipse cx="48" cy="60" rx="52" ry="8" fill="#065F46" opacity="0.16" />
        {/* Book cover base */}
        <path
          d="M2 50 C18 44, 36 44, 48 52 C60 44, 78 44, 94 50 L90 58 C76 53, 60 53, 48 60 C36 53, 20 53, 6 58 Z"
          fill="#0369A1"
        />
        {/* Left layered pages */}
        <path
          d="M8 46 C22 40, 36 41, 48 49 V16 C36 9, 22 9, 10 14 Z"
          fill="#FFFBEB"
          stroke="#E7D8BE"
          strokeWidth="1.2"
        />
        <path
          d="M14 42 C26 37, 38 38, 48 46 V13 C38 7, 26 7, 16 11 Z"
          fill="#FFFFFF"
          stroke="#F1E7D2"
          strokeWidth="1"
        />
        {/* Right layered pages */}
        <path
          d="M88 46 C74 40, 60 41, 48 49 V16 C60 9, 74 9, 86 14 Z"
          fill="#FFFBEB"
          stroke="#E7D8BE"
          strokeWidth="1.2"
        />
        <path
          d="M82 42 C70 37, 58 38, 48 46 V13 C58 7, 70 7, 80 11 Z"
          fill="#FFFFFF"
          stroke="#F1E7D2"
          strokeWidth="1"
        />
        {/* Page text lines */}
        <path d="M22 22 H40 M22 28 H38 M22 34 H36" stroke="#CBD5E1" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M56 22 H74 M56 28 H72 M56 34 H70" stroke="#CBD5E1" strokeWidth="1.5" strokeLinecap="round" />

        {/* Growing green sprouts emerging from book spine */}
        <path d="M48 44 C48 28, 47 16, 48 2" stroke="#15803D" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M48 20 C36 18, 30 9, 36 3 C44 4, 48 12, 48 20 Z" fill="#22C55E" />
        <path d="M48 15 C60 12, 66 3, 59 -3 C52 -1, 48 7, 48 15 Z" fill="#4ADE80" />
        <circle cx="48" cy="-1" r="3" fill="#FBBF24" />
      </g>
    </svg>
  );
}

/**
 * Lightweight inline paper-cut corner badge for Child environment cards.
 * Zero external URLs, aria-hidden="true", focusable="false".
 */
export function ChildCardCornerBadge({ className = '' }: ChildThemeVisualsProps) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={`rassam-theme-svg ${className}`.trim()}
    >
      <circle cx="18" cy="18" r="16" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="1.5" />
      <path
        d="M18 8 L20.6 13.8 L27 14.5 L22.2 18.8 L23.5 25 L18 21.8 L12.5 25 L13.8 18.8 L9 14.5 L15.4 13.8 Z"
        fill="#F59E0B"
      />
    </svg>
  );
}
