import { useEffect, useState, type CSSProperties } from 'react';
import { useAgeVisualTheme } from '../themes/AgeThemeController';

export interface ChildSparkleBurstProps {
  /** Incrementing nonce (> 0) that triggers a short non-blocking burst */
  burstKey: number;
}

interface SparkleParticle {
  id: number;
  tx: string;
  ty: string;
  color: string;
  kind: 'star' | 'dot';
}

const SPARKLE_PARTICLES: readonly SparkleParticle[] = [
  { id: 1, tx: '-20px', ty: '-18px', color: '#F59E0B', kind: 'star' },
  { id: 2, tx: '20px', ty: '-16px', color: '#0891B2', kind: 'star' },
  { id: 3, tx: '0px', ty: '-24px', color: '#EC4899', kind: 'dot' },
  { id: 4, tx: '-22px', ty: '12px', color: '#16A34A', kind: 'dot' },
  { id: 5, tx: '21px', ty: '14px', color: '#8B5CF6', kind: 'star' },
];

/**
 * Lightweight Child-mode-only celebratory sparkle burst (pure CSS keyframes + tiny inline SVG).
 * Strictly pointer-events: none so it never blocks clicks or causes horizontal overflow.
 */
export function ChildSparkleBurst({ burstKey }: ChildSparkleBurstProps) {
  const { activeAgeTheme } = useAgeVisualTheme();
  const [visibleKey, setVisibleKey] = useState(0);

  useEffect(() => {
    if (burstKey <= 0 || activeAgeTheme !== 'child') {
      return;
    }
    setVisibleKey(burstKey);
    const timer = window.setTimeout(() => {
      setVisibleKey(0);
    }, 560);
    return () => window.clearTimeout(timer);
  }, [burstKey, activeAgeTheme]);

  if (activeAgeTheme !== 'child' || visibleKey === 0) {
    return null;
  }

  return (
    <span
      key={visibleKey}
      aria-hidden="true"
      data-testid="child-sparkle-burst"
      className="rassam-sparkle-layer"
    >
      {SPARKLE_PARTICLES.map((particle) => {
        const style = {
          '--sparkle-tx': particle.tx,
          '--sparkle-ty': particle.ty,
          color: particle.color,
        } as CSSProperties;

        return (
          <span key={particle.id} className="rassam-sparkle-dot" style={style}>
            {particle.kind === 'star' ? (
              <svg viewBox="0 0 12 12" fill="currentColor" className="w-full h-full">
                <path d="M6 0.5L7.4 4.4L11.5 6L7.4 7.6L6 11.5L4.6 7.6L0.5 6L4.6 4.4L6 0.5Z" />
              </svg>
            ) : (
              <svg viewBox="0 0 10 10" fill="currentColor" className="w-full h-full">
                <circle cx="5" cy="5" r="3.4" />
              </svg>
            )}
          </span>
        );
      })}
    </span>
  );
}
