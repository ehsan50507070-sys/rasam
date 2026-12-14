/**
 * Stage 48 Lazy Visual Chunk: Youth & Adult Environment (16+ years)
 * Pure React Inline SVG (CSP-safe, zero external URLs, zero scripts, aria-hidden).
 */
export function YouthThemeVisuals({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 180 104"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={`rassam-theme-decorative-svg w-full h-full ${className}`.trim()}
    >
      {/* Quiet ivory-gold editorial frame */}
      <rect x="8" y="10" width="164" height="84" rx="10" fill="#EAE4D3" fillOpacity="0.58" />

      {/* Delicate Persian-inspired geometric girih lattice (low opacity) */}
      <g stroke="#1E3A5F" strokeOpacity="0.22" strokeWidth="1.2">
        <polygon points="48,22 64,38 48,54 32,38" />
        <polygon points="48,54 64,70 48,86 32,70" />
        <polygon points="132,22 148,38 132,54 116,38" />
        <polygon points="132,54 148,70 132,86 116,70" />
        <line x1="20" y1="54" x2="160" y2="54" strokeDasharray="3 4" />
      </g>

      {/* Architectural pointed arch */}
      <path
        d="M66 84V48C66 34 78 24 90 20C102 24 114 34 114 48V84"
        fill="#FFFFFF"
        fillOpacity="0.9"
        stroke="#1E3A5F"
        strokeWidth="2"
      />

      {/* Minimal scholarly pen nib */}
      <path
        d="M90 32L100 54L90 74L80 54L90 32Z"
        fill="#1E3A5F"
        fillOpacity="0.12"
        stroke="#1E3A5F"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <line x1="90" y1="32" x2="90" y2="56" stroke="#B45309" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="90" cy="57" r="2.4" fill="#B45309" />

      {/* Fine warm gold accent rules */}
      <line x1="72" y1="84" x2="108" y2="84" stroke="#B45309" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export default YouthThemeVisuals;
