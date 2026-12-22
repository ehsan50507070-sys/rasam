import type { ClubWheelSegment } from '../../../core/services/clubBackendAdapter';

export interface ClubWheelSvgProps {
  segments: readonly ClubWheelSegment[];
  rotationDeg: number;
  isSpinning: boolean;
  /** Optional pixel max-width (defaults to 320) */
  size?: number;
  /** Optional label for empty state when < 2 active segments */
  emptyLabel?: string;
  /** Fires when the CSS rotation transition completes */
  onSpinTransitionEnd?: () => void;
}

const VIEW_SIZE = 360;
const CX = VIEW_SIZE / 2;
const CY = VIEW_SIZE / 2;
const OUTER_BEZEL_R = 164;
const WHEEL_R = 150;
const RIM_DOT_R = 157;
const HUB_R = 26;

function polarToCartesian(cx: number, cy: number, radius: number, clockwiseFromTopDeg: number) {
  const rad = ((clockwiseFromTopDeg - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

function describeSlicePath(
  cx: number,
  cy: number,
  radius: number,
  startDeg: number,
  endDeg: number,
): string {
  const start = polarToCartesian(cx, cy, radius, startDeg);
  const end = polarToCartesian(cx, cy, radius, endDeg);
  const sweepDeg = endDeg - startDeg;
  const largeArcFlag = sweepDeg > 180 ? 1 : 0;
  return [
    `M ${cx} ${cy}`,
    `L ${start.x.toFixed(2)} ${start.y.toFixed(2)}`,
    `A ${radius} ${radius} 0 ${largeArcFlag} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function getContrastingTextColor(hexColor: string): string {
  const normalized = hexColor.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) {
    return '#ffffff';
  }
  const r = Number.parseInt(normalized.slice(0, 2), 16) / 255;
  const g = Number.parseInt(normalized.slice(2, 4), 16) / 255;
  const b = Number.parseInt(normalized.slice(4, 6), 16) / 255;
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.56 ? '#0f172a' : '#ffffff';
}

function truncateSliceLabel(label: string, maxChars: number): string {
  const clean = label.trim();
  if (clean.length <= maxChars) {
    return clean;
  }
  return `${clean.slice(0, Math.max(2, maxChars - 1))}…`;
}

/** Default clockwise wheel spin duration (ms) */
export const CLUB_WHEEL_SPIN_DURATION_MS = 4200;
/** Reduced-motion fallback spin duration (ms) */
export const CLUB_WHEEL_REDUCED_SPIN_DURATION_MS = 220;

/**
 * Computes the next cumulative clockwise rotation (in degrees) so that
 * `segments[segmentIndex]` lands under the fixed 12-o'clock pointer.
 *
 * `jitterRatio` (optional, clamped to [-1, 1], default 0) adds a realistic landing
 * offset strictly within ±20% of the slice angle so it never crosses a slice border.
 */
export function computeWheelTargetRotation(
  currentRotationDeg: number,
  segmentIndex: number,
  segmentCount: number,
  extraFullTurns = 5,
  jitterRatio = 0,
): number {
  if (segmentCount < 2 || segmentIndex < 0 || segmentIndex >= segmentCount) {
    return currentRotationDeg;
  }
  const sliceAngle = 360 / segmentCount;
  const clampedJitter = Number.isFinite(jitterRatio)
    ? Math.max(-1, Math.min(1, jitterRatio))
    : 0;
  const jitterDeg = clampedJitter * sliceAngle * 0.2;
  const targetAngleInSlice = (segmentIndex + 0.5) * sliceAngle + jitterDeg;
  const desiredMod = (360 - (((targetAngleInSlice % 360) + 360) % 360)) % 360;
  const currentMod = ((currentRotationDeg % 360) + 360) % 360;
  const deltaForward = (desiredMod - currentMod + 360) % 360;
  return (
    currentRotationDeg +
    360 * Math.max(1, Math.floor(extraFullTurns)) +
    deltaForward
  );
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function ClubWheelSvg({
  segments,
  rotationDeg,
  isSpinning,
  size = 320,
  emptyLabel,
  onSpinTransitionEnd,
}: ClubWheelSvgProps) {
  // Must match backend adapter filter (isActive && weight > 0) so segmentIndex aligns 100%
  const activeSegments = segments.filter((s) => s.isActive && s.weight > 0);
  const count = activeSegments.length;
  const reducedMotion = prefersReducedMotion();
  const rimDotCount = 24;

  const transitionStyle = isSpinning
    ? reducedMotion
      ? `transform ${CLUB_WHEEL_REDUCED_SPIN_DURATION_MS}ms ease-out`
      : `transform ${CLUB_WHEEL_SPIN_DURATION_MS}ms cubic-bezier(0.12, 0.82, 0.18, 1)`
    : 'none';

  return (
    <div
      className="relative mx-auto select-none aspect-square w-full"
      style={{ maxWidth: `${size}px` }}
    >
      {/* Fixed 12-o'clock pointer — strictly OUTSIDE the rotating disc */}
      <svg
        viewBox={`0 0 ${VIEW_SIZE} ${VIEW_SIZE}`}
        className="pointer-events-none absolute inset-0 z-20 w-full h-full"
        aria-hidden="true"
      >
        <defs>
          <filter
            id="club-wheel-pointer-shadow"
            x="-30%"
            y="-30%"
            width="160%"
            height="160%"
          >
            <feDropShadow
              dx="0"
              dy="2"
              stdDeviation="2.5"
              floodColor="#0f172a"
              floodOpacity="0.38"
            />
          </filter>
        </defs>
        <g filter="url(#club-wheel-pointer-shadow)">
          <path
            d={`M ${CX - 14} 5 L ${CX + 14} 5 L ${CX} 37 Z`}
            fill="#d97706"
            stroke="#ffffff"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <circle cx={CX} cy={13} r={3.5} fill="#ffffff" />
        </g>
      </svg>

      {/* Stable rotating disc container (never remounted via changing key) */}
      <div
        className="wheel-rotator w-full h-full"
        style={{
          transform: `rotate(${rotationDeg}deg)`,
          transition: transitionStyle,
          willChange: 'transform',
        }}
        onTransitionEnd={(e) => {
          if (e.propertyName === 'transform' && onSpinTransitionEnd) {
            onSpinTransitionEnd();
          }
        }}
      >
        <svg
          viewBox={`0 0 ${VIEW_SIZE} ${VIEW_SIZE}`}
          className="w-full h-full drop-shadow-sm"
          role="img"
          aria-label={emptyLabel ?? 'گردونه شانس کلاب رسام'}
        >
          {/* Outer metallic/neutral frame */}
          <circle
            cx={CX}
            cy={CY}
            r={OUTER_BEZEL_R}
            fill="#1e293b"
            stroke="#d97706"
            strokeWidth="4"
          />

          {/* Decorative rim lights */}
          {Array.from({ length: rimDotCount }).map((_, idx) => {
            const pos = polarToCartesian(
              CX,
              CY,
              RIM_DOT_R,
              (360 / rimDotCount) * idx,
            );
            return (
              <circle
                key={`rim-dot-${idx}`}
                cx={pos.x}
                cy={pos.y}
                r={idx % 2 === 0 ? 3 : 2}
                fill={idx % 2 === 0 ? '#fbbf24' : '#e2e8f0'}
                opacity={0.9}
              />
            );
          })}

          {count < 2 ? (
            <>
              <circle
                cx={CX}
                cy={CY}
                r={WHEEL_R}
                fill="#f1f5f9"
                stroke="#cbd5e1"
                strokeWidth="2"
              />
              <text
                x={CX}
                y={CY - 4}
                textAnchor="middle"
                fill="#475569"
                fontSize="13"
                fontWeight="700"
              >
                {emptyLabel ?? 'حداقل ۲ خانه فعال نیاز است'}
              </text>
            </>
          ) : (
            <>
              {activeSegments.map((seg, idx) => {
                const sliceAngle = 360 / count;
                const startDeg = idx * sliceAngle;
                const endDeg = (idx + 1) * sliceAngle;
                const midDeg = startDeg + sliceAngle / 2;
                const textColor = getContrastingTextColor(seg.colorHex);
                const haloColor =
                  textColor === '#ffffff'
                    ? 'rgba(15, 23, 42, 0.35)'
                    : 'rgba(255, 255, 255, 0.45)';
                const useRadialText = count > 7;
                const fontSize = count <= 6 ? 13 : count <= 8 ? 11.5 : 10;
                const maxChars = count <= 6 ? 14 : count <= 8 ? 12 : 11;
                const displayLabel = truncateSliceLabel(seg.label, maxChars);

                return (
                  <g key={seg.id}>
                    <path
                      d={describeSlicePath(CX, CY, WHEEL_R, startDeg, endDeg)}
                      fill={seg.colorHex}
                      stroke="#ffffff"
                      strokeWidth="2"
                    />
                    {useRadialText ? (
                      <g transform={`rotate(${midDeg - 90} ${CX} ${CY})`}>
                        <text
                          x={CX + WHEEL_R * 0.61}
                          y={CY}
                          textAnchor="middle"
                          dominantBaseline="central"
                          fill={textColor}
                          stroke={haloColor}
                          strokeWidth="2.2"
                          paintOrder="stroke"
                          fontSize={fontSize}
                          fontWeight="700"
                          fontFamily="inherit"
                        >
                          {displayLabel}
                        </text>
                      </g>
                    ) : (
                      <g transform={`rotate(${midDeg} ${CX} ${CY})`}>
                        <text
                          x={CX}
                          y={CY - WHEEL_R * 0.65}
                          textAnchor="middle"
                          dominantBaseline="central"
                          fill={textColor}
                          stroke={haloColor}
                          strokeWidth="2.4"
                          paintOrder="stroke"
                          fontSize={fontSize}
                          fontWeight="700"
                          fontFamily="inherit"
                        >
                          {displayLabel}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}

              {/* Center hub medallion */}
              <circle
                cx={CX}
                cy={CY}
                r={HUB_R}
                fill="#ffffff"
                stroke="#d97706"
                strokeWidth="4"
              />
              <circle cx={CX} cy={CY} r={12} fill="#0f766e" />
              <circle cx={CX} cy={CY} r={4} fill="#fbbf24" />
            </>
          )}
        </svg>
      </div>
    </div>
  );
}

