import { ArrowLeft, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { HeroSlide } from '../../core/domain/layout';
import type { AgeGroup } from '../../core/domain/taxonomy';
import { toPersianDigits } from '../resources/formatters';
import { t } from '../resources/i18n';
import { appContainer } from '../services/appContainer';

export interface HeroSliderProps {
  slides: readonly HeroSlide[];
  ageGroups: readonly AgeGroup[];
}

export function HeroSlider({ slides, ageGroups }: HeroSliderProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [slideImageUrls, setSlideImageUrls] = useState<Record<number, string>>({});

  useEffect(() => {
    setActiveIndex(0);
  }, [slides.length]);

  useEffect(() => {
    if (slides.length <= 1 || isPaused) {
      return;
    }
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [slides.length, isPaused]);

  useEffect(() => {
    let active = true;
    const createdUrls: string[] = [];

    const loadSlideImages = async () => {
      const nextUrls: Record<number, string> = {};
      await Promise.all(
        slides.map(async (slide) => {
          if (!slide.imageKey) {
            return;
          }
          const res = await appContainer.fileUploadService.openPublicMediaAsync(
            slide.imageKey,
          );
          if (!active || !res.ok || !res.bytes || !res.metadata) {
            return;
          }
          const copy = new Uint8Array(res.bytes.byteLength);
          copy.set(res.bytes);
          const blob = new Blob([copy.buffer], { type: res.metadata.mimeType });
          const objectUrl = URL.createObjectURL(blob);
          createdUrls.push(objectUrl);
          nextUrls[slide.id] = objectUrl;
        }),
      );

      if (active) {
        setSlideImageUrls(nextUrls);
      }
    };

    void loadSlideImages();

    return () => {
      active = false;
      for (const url of createdUrls) {
        URL.revokeObjectURL(url);
      }
    };
  }, [slides]);

  if (slides.length === 0) {
    return null;
  }

  const safeIndex = activeIndex < slides.length ? activeIndex : 0;

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % slides.length);
  };

  return (
    <section
      aria-label={t('home.slider.ariaLabel')}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      className="relative overflow-hidden rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-card)]"
    >
      <div className="relative grid min-h-[250px] sm:min-h-[300px] lg:min-h-[340px]">
        {slides.map((slide, idx) => {
          const isCurrent = idx === safeIndex;
          const isBefore = idx < safeIndex;
          const imageUrl = slideImageUrls[slide.id];
          const targetAgeGroup =
            slide.ageGroupId !== null
              ? ageGroups.find((g) => g.id === slide.ageGroupId)
              : undefined;
          const isInternalLink = slide.linkUrl.startsWith('#/');

          const slideTransformClass = isCurrent
            ? 'opacity-100 translate-x-0 z-10 pointer-events-auto'
            : isBefore
              ? 'opacity-0 rtl:translate-x-4 ltr:-translate-x-4 z-0 pointer-events-none'
              : 'opacity-0 rtl:-translate-x-4 ltr:translate-x-4 z-0 pointer-events-none';

          return (
            <div
              key={slide.id}
              aria-hidden={!isCurrent}
              className={`rassam-hero-slide col-start-1 row-start-1 relative flex flex-col justify-between p-5 sm:p-8 lg:p-10 ${
                slides.length > 1 ? 'pb-16 sm:pb-16 lg:pb-16' : ''
              } ${slideTransformClass}`}
            >
              {/* Background Layer: Uploaded Public Image or Subtle Theme Surface Accent */}
              {imageUrl ? (
                <>
                  <img
                    src={imageUrl}
                    alt={slide.title}
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-l ltr:bg-gradient-to-r from-[var(--color-surface)]/95 via-[var(--color-surface)]/80 to-[var(--color-surface)]/35"
                  />
                </>
              ) : (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-bl ltr:bg-gradient-to-br from-[var(--color-surface-alt)] via-[var(--color-surface)] to-[var(--color-surface-alt)]"
                />
              )}

              {/* Foreground Slide Content */}
              <div className="relative z-10 max-w-2xl space-y-3 sm:space-y-4">
                {targetAgeGroup && (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-control)] bg-[var(--color-surface)]/90 border border-[var(--color-border)] text-xs font-semibold text-[var(--color-primary)]">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{t('home.slider.ageTargetBadge', { age: targetAgeGroup.name })}</span>
                  </div>
                )}

                {idx === 0 ? (
                  <h1 className="text-xl sm:text-3xl lg:text-4xl font-bold text-[var(--color-text)] leading-tight tracking-tight text-balance">
                    {slide.title}
                  </h1>
                ) : (
                  <h2 className="text-xl sm:text-3xl lg:text-4xl font-bold text-[var(--color-text)] leading-tight tracking-tight text-balance">
                    {slide.title}
                  </h2>
                )}

                {slide.subtitle && (
                  <p className="text-sm sm:text-base text-[var(--color-muted)] leading-relaxed max-w-xl">
                    {slide.subtitle}
                  </p>
                )}
              </div>

              {/* Slide CTA Action */}
              <div className="relative z-10 mt-6 pt-2">
                <a
                  href={slide.linkUrl}
                  tabIndex={isCurrent ? 0 : -1}
                  target={isInternalLink ? undefined : '_blank'}
                  rel={isInternalLink ? undefined : 'noopener noreferrer'}
                  className="inline-flex items-center gap-2 min-h-[42px] px-4 sm:px-5 py-2 rounded-[var(--radius-control)] bg-[var(--color-primary)] text-[var(--color-on-primary)] text-sm font-semibold hover:opacity-90 transition-opacity focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
                >
                  <span>{t('home.slider.ctaLabel')}</span>
                  <ArrowLeft className="w-4 h-4 shrink-0 ltr:rotate-180" aria-hidden="true" />
                </a>
              </div>
            </div>
          );
        })}

        {/* Persistent Slider Navigation Controls */}
        {slides.length > 1 && (
          <div className="absolute bottom-4 end-5 sm:end-8 lg:end-10 z-20 flex items-center gap-2 sm:gap-3">
            <div
              className="flex items-center gap-1.5"
              role="tablist"
              aria-label={t('home.slider.ariaLabel')}
            >
              {slides.map((slide, idx) => {
                const isCurrent = idx === safeIndex;
                return (
                  <button
                    key={slide.id}
                    type="button"
                    role="tab"
                    aria-selected={isCurrent}
                    aria-label={t('home.slider.dotAria', {
                      index: toPersianDigits(idx + 1),
                    })}
                    onClick={() => setActiveIndex(idx)}
                    className={`h-2.5 rounded-full transition-all duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)] ${
                      isCurrent
                        ? 'w-7 bg-[var(--color-primary)]'
                        : 'w-2.5 bg-[var(--color-border-strong)] hover:bg-[var(--color-muted)]'
                    }`}
                  />
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePrev}
                aria-label={t('home.slider.prevAria')}
                className="inline-flex items-center justify-center w-9 h-9 rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)]/90 text-[var(--color-text)] hover:bg-[var(--color-surface-alt)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-primary)]"
              >
                <ChevronRight className="w-4 h-4 ltr:rotate-180" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleNext}
                aria-label={t('home.slider.nextAria')}
                className="inline-flex items-center justify-center w-9 h-9 rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)]/90 text-[var(--color-text)] hover:bg-[var(--color-surface-alt)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-primary)]"
              >
                <ChevronLeft className="w-4 h-4 ltr:rotate-180" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
