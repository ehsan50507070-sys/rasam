/**
 * Stage 48 Lazy Visual Chunk: Teen Environment (10–15 years)
 * Pure React Inline SVG (CSP-safe, zero external URLs, zero scripts, aria-hidden).
 */
export function TeenThemeVisuals({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 180 104"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={`rassam-theme-decorative-svg w-full h-full ${className}`.trim()}
    >
      {/* Clean geometric discovery frame */}
      <rect x="8" y="10" width="164" height="84" rx="16" fill="#E0E7FF" fillOpacity="0.72" />

      {/* Exploratory orbital arcs */}
      <ellipse
        cx="90"
        cy="52"
        rx="58"
        ry="24"
        transform="rotate(-14 90 52)"
        stroke="#4338CA"
        strokeOpacity="0.28"
        strokeWidth="1.8"
        strokeDasharray="6 5"
      />
      <ellipse
        cx="90"
        cy="52"
        rx="42"
        ry="16"
        transform="rotate(18 90 52)"
        stroke="#0D9488"
        strokeOpacity="0.4"
        strokeWidth="1.8"
      />

      {/* Central compass emblem */}
      <circle cx="90" cy="52" r="22" fill="#FFFFFF" stroke="#4338CA" strokeWidth="2.4" />
      <circle cx="90" cy="52" r="16" stroke="#C7D2FE" strokeWidth="1.5" />
      <polygon points="90,34 95,52 90,56 85,52" fill="#4338CA" />
      <polygon points="90,70 95,52 90,48 85,52" fill="#0D9488" />
      <circle cx="90" cy="52" r="3" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.5" />

      {/* Geometric sparks & nodes */}
      <path d="M36 30L39 36L45 39L39 42L36 48L33 42L27 39L33 36L36 30Z" fill="#0D9488" />
      <rect x="138" y="24" width="12" height="12" rx="3" transform="rotate(20 144 30)" fill="#4338CA" fillOpacity="0.85" />
      <circle cx="146" cy="72" r="5" fill="#0D9488" fillOpacity="0.85" />
      <circle cx="34" cy="74" r="4" fill="#4338CA" fillOpacity="0.6" />
    </svg>
  );
}

export default TeenThemeVisuals;
