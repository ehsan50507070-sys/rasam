import { Suspense, lazy, useEffect, useState } from 'react';
import { ChildSparkleBurst } from './ChildSparkleBurst';

const LazyChildMascotSvg = lazy(() => import('./ChildMascotSvg'));

export interface ChildMascotProps {
  variant?: 'empty' | 'greeting';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-14 h-14 sm:w-16 sm:h-16',
  md: 'w-20 h-20 sm:w-24 sm:h-24',
  lg: 'w-24 h-24 sm:w-28 sm:h-28',
};

/**
 * Lazy-loaded Child Mode mascot wrapper (zero impact on non-child initial bundle,
 * fixed container dimensions for CLS = 0).
 * Stage 5-B: Gentle continuous float + joyful wiggle & sparkle on hover/click.
 */
export function ChildMascot({
  variant = 'empty',
  size = 'lg',
  className = '',
}: ChildMascotProps) {
  const sizeClass = SIZE_CLASSES[size];
  const [joyActive, setJoyActive] = useState(false);
  const [sparkleNonce, setSparkleNonce] = useState(0);

  useEffect(() => {
    if (!joyActive) {
      return;
    }
    const timer = window.setTimeout(() => {
      setJoyActive(false);
    }, 540);
    return () => window.clearTimeout(timer);
  }, [joyActive]);

  const handleTapMascot = () => {
    setJoyActive(true);
    setSparkleNonce((n) => n + 1);
  };

  return (
    <div
      onClick={handleTapMascot}
      data-testid="child-mascot"
      className={`rassam-mascot-interactive relative inline-flex items-center justify-center shrink-0 select-none ${
        joyActive ? 'rassam-mascot-joy-active' : ''
      } ${sizeClass} ${className}`}
      aria-hidden="true"
    >
      <div className="rassam-mascot-float w-full h-full">
        <div className="rassam-mascot-body w-full h-full">
          <Suspense
            fallback={
              <div
                className={`${sizeClass} rounded-full bg-[var(--brand-primary-soft)] opacity-50`}
              />
            }
          >
            <LazyChildMascotSvg variant={variant} className="w-full h-full" />
          </Suspense>
        </div>
      </div>
      <ChildSparkleBurst burstKey={sparkleNonce} />
    </div>
  );
}
