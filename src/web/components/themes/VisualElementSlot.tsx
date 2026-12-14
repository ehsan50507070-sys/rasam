import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import type {
  VisualElementRecord,
  VisualPlacementSlot,
} from '../../../core/domain/visualElements';
import {
  getMatchingVisualElements,
  resolvePublicPageFilterKey,
} from '../../../core/services/visualElementsService';
import { useThemeSync } from './ThemeSyncController';
import {
  acquireVisualElementUrl,
  releaseVisualElementUrl,
} from './visualElementUrlCache';

export interface VisualElementSlotProps {
  slot: VisualPlacementSlot;
  className?: string;
  /** Optional filter to render only elements with or without replaceDefaultIllustration */
  onlyReplaceDefault?: boolean;
  /** Optional override elements (used inside Admin Live Preview Simulator) */
  previewElements?: readonly VisualElementRecord[];
}

function VisualElementImage({ element }: { element: VisualElementRecord }) {
  const [url, setUrl] = useState<string | null>(null);
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    setBroken(false);
    const nextUrl = acquireVisualElementUrl(element.id, element.updatedAt, element.blob);
    setUrl(nextUrl);
    return () => {
      releaseVisualElementUrl(element.id, element.updatedAt);
    };
  }, [element.id, element.updatedAt, element.blob]);

  if (!url || broken) {
    return null;
  }

  const isDecorative = element.altText.trim().length === 0;
  const animClass =
    element.animation === 'gentle_float'
      ? 'rassam-ve-anim-gentle_float'
      : element.animation === 'gentle_wave'
        ? 'rassam-ve-anim-gentle_wave'
        : '';

  const imgStyle: CSSProperties =
    element.displayMode === 'banner'
      ? {
          width: '100%',
          maxHeight: `${element.maxHeightPx}px`,
          objectFit: element.objectFit,
          opacity: element.opacity,
          transform: element.rotationDeg ? `rotate(${element.rotationDeg}deg)` : undefined,
        }
      : {
          width: `${element.sizePx}px`,
          maxWidth: '100%',
          height: 'auto',
          objectFit: element.objectFit,
          opacity: element.opacity,
          transform: element.rotationDeg ? `rotate(${element.rotationDeg}deg)` : undefined,
        };

  return (
    <div className={animClass}>
      <img
        src={url}
        alt={isDecorative ? '' : element.altText}
        aria-hidden={isDecorative ? 'true' : undefined}
        loading="lazy"
        decoding="async"
        draggable={false}
        onError={() => setBroken(true)}
        style={imgStyle}
        className={element.displayMode === 'banner' ? 'rounded-[var(--radius-card)]' : ''}
      />
    </div>
  );
}

function getAnchorJustifyClass(anchor: VisualElementRecord['anchor']): string {
  switch (anchor) {
    case 'start':
      return 'justify-start';
    case 'end':
      return 'justify-end';
    case 'center':
    default:
      return 'justify-center';
  }
}

/**
 * Non-intrusive renderer for all 11 admin-managed Visual Elements placement slots.
 * Enforces pointer-events: none, user-select: none, logical RTL/LTR alignment,
 * overflow-x: clip safety, silent broken-image handling, and strict non-public isolation.
 */
export function VisualElementSlot({
  slot,
  className = '',
  onlyReplaceDefault,
  previewElements,
}: VisualElementSlotProps) {
  const {
    visualElements,
    routeScope,
    currentHashRoute,
    viewportWidth,
    activeAgeTheme,
    isDarkTheme,
  } = useThemeSync();

  const matched = useMemo(() => {
    if (previewElements) {
      return [...previewElements];
    }
    const pageFilter = resolvePublicPageFilterKey(currentHashRoute);
    const list = getMatchingVisualElements(visualElements, {
      routeScope,
      slot,
      pageFilter,
      viewportWidth,
      activeAgeTheme,
      isDarkTheme,
    });
    if (onlyReplaceDefault === true) {
      return list.filter((item) => item.replaceDefaultIllustration);
    }
    if (onlyReplaceDefault === false) {
      return list.filter((item) => !item.replaceDefaultIllustration);
    }
    return list;
  }, [
    previewElements,
    visualElements,
    routeScope,
    slot,
    currentHashRoute,
    viewportWidth,
    activeAgeTheme,
    isDarkTheme,
    onlyReplaceDefault,
  ]);

  if (matched.length === 0) {
    return null;
  }

  // Special corner overlay slots (floating viewport corner or content card corner)
  if (slot === 'viewport_floating_corner') {
    const primary = matched[0];
    const cornerStyle: CSSProperties = {
      position: 'fixed',
      insetBlockEnd: `${primary.offsetY}px`,
      ...(primary.anchor === 'start'
        ? { insetInlineStart: `${primary.offsetX}px` }
        : primary.anchor === 'center'
          ? { insetInlineStart: '50%', transform: 'translateX(-50%)' }
          : { insetInlineEnd: `${primary.offsetX}px` }),
    };

    return (
      <div
        data-visual-slot={slot}
        className={`rassam-ve-layer rassam-ve-floating-root ${className}`.trim()}
      >
        <div style={cornerStyle}>
          <VisualElementImage element={primary} />
        </div>
      </div>
    );
  }

  if (slot === 'content_bank_card_corner') {
    const primary = matched[0];
    const cornerStyle: CSSProperties = {
      position: 'absolute',
      insetBlockStart: `${primary.offsetY}px`,
      ...(primary.anchor === 'start'
        ? { insetInlineStart: `${primary.offsetX}px` }
        : primary.anchor === 'center'
          ? { insetInlineStart: '50%', transform: 'translateX(-50%)' }
          : { insetInlineEnd: `${primary.offsetX}px` }),
      zIndex: 10,
    };

    return (
      <div
        data-visual-slot={slot}
        style={cornerStyle}
        className={`rassam-ve-layer ${className}`.trim()}
      >
        <VisualElementImage element={primary} />
      </div>
    );
  }

  return (
    <div
      data-visual-slot={slot}
      className={`rassam-ve-layer w-full overflow-x-clip flex flex-col gap-2 ${className}`.trim()}
    >
      {matched.map((item) => {
        const wrapperStyle: CSSProperties = {
          paddingInlineStart: item.anchor === 'start' ? `${item.offsetX}px` : undefined,
          paddingInlineEnd: item.anchor === 'end' ? `${item.offsetX}px` : undefined,
          paddingBlockStart: `${item.offsetY}px`,
          paddingBlockEnd: `${Math.round(item.offsetY / 2)}px`,
        };
        return (
          <div
            key={item.id}
            style={wrapperStyle}
            className={`w-full flex items-center ${getAnchorJustifyClass(item.anchor)}`}
          >
            <VisualElementImage element={item} />
          </div>
        );
      })}
    </div>
  );
}
