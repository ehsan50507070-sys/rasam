import { ArrowLeft, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { HeroSlide } from '../../core/domain/layout';
import type { AgeGroup } from '../../core/domain/taxonomy';
import { toPersianDigits } from '../resources/formatters';
import { t } from '../resources/i18n';
import { appContainer } from '../services/appContainer';
import { useAgeVisualTheme } from './themes/AgeThemeController';

export interface HeroSliderProps {
  slides: readonly HeroSlide[];
  ageGroups: readonly AgeGroup[];
}

export function HeroSlider({ slides, ageGroups }: HeroSliderProps) {
  const { activeAgeTheme } = useAgeVisualTheme();
  const isChildMode = activeAgeTheme === 'child';
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [timerResetNonce, setTimerResetNonce] = useState(0);
  const [slideImageUrls, setSlideImageUrls] = useState<Record<number, string>>({});

  useEffect(() => {
    setActiveIndex(0);
    setTimerResetNonce((n) => n + 1);
  }, [slides.length]);

  useEffect(() => {
    if (slides.length <= 1 || isPaused) {
      return;
    }
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [slides.length, isPaused, timerResetNonce]);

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
    setTimerResetNonce((n) => n + 1);
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % slides.length);
    setTimerResetNonce((n) => n + 1);
  };

  const handleSelectSlide = (idx: number) => {
    setActiveIndex(idx);
    setTimerResetNonce((n) => n + 1);
  };

  return (
    <section
      aria-label={t('home.slider.ariaLabel')}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsPaused(false);
        }
      }}
      className={`relative overflow-hidden bg-[var(--bg-surface,var(--color-surface))] shadow-[var(--shadow-card)] ${
        isChildMode
          ? 'rounded-[26px] border-2 border-[var(--border-strong,var(--color-border))]'
          : 'rounded-[20px] border border-[var(--border-subtle,var(--color-border))]'
      }`}
    >
      <div className="relative grid min-h-[250px] sm:min-h-[300px] lg:min-h-[340px] overflow-hidden">
        {/* Stationary Background Layer: Gradient & Decorative SVGs stay fixed during transitions */}
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-0 z-0 bg-[image:var(--hero-bg)] overflow-hidden"
        >
          {isChildMode ? (
            /* Stage 5-A: Gentle paper-craft clouds & twinkling stars (non-image background only) */
            <svg
              viewBox="0 0 460 320"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="pointer-events-none select-none absolute inset-y-0 end-0 w-64 sm:w-96 lg:w-[440px] h-full ltr:-scale-x-100"
            >
              {/* Warm sunlit paper circle */}
              <circle cx="332" cy="84" r="46" fill="#F59E0B" fillOpacity="0.16" />
              <circle cx="332" cy="84" r="28" fill="#FCD34D" fillOpacity="0.22" />
              {/* Layered paper-craft cloud 1 */}
              <path
                d="M210 248H418C434 248 446 236 446 221C446 207 435 196 421 195C416 172 396 156 372 156C352 156 335 167 327 184C321 180 314 178 306 178C287 178 272 192 270 210C266 208 261 207 256 207C238 207 224 221 224 238C224 242 225 245 226 248H210Z"
                fill="var(--brand-primary, #0E7490)"
                fillOpacity="0.10"
              />
              {/* Layered paper-craft cloud 2 */}
              <path
                d="M118 286H296C309 286 320 276 320 264C320 252 311 243 299 242C295 224 279 211 259 211C242 211 227 221 221 236C215 233 209 232 202 232C185 232 171 245 170 261C154 261 142 272 142 286H118Z"
                fill="var(--brand-accent, #C86D2D)"
                fillOpacity="0.10"
              />
              {/* Gentle paper-craft stars */}
              <path
                d="M226 66L230 76L240 80L230 84L226 94L222 84L212 80L222 76L226 66Z"
                fill="#F59E0B"
                fillOpacity="0.45"
              />
              <path
                d="M168 122L171 129L178 132L171 135L168 142L165 135L158 132L165 129L168 122Z"
                fill="var(--brand-primary, #0E7490)"
                fillOpacity="0.35"
              />
              <path
                d="M398 118L400.5 124.5L407 127L400.5 129.5L398 136L395.5 129.5L389 127L395.5 124.5L398 118Z"
                fill="var(--brand-accent, #C86D2D)"
                fillOpacity="0.38"
              />
            </svg>
          ) : (
            /* Soft Rassam boteh-inspired curved decorative arcs (no heavy tile pattern) */
            <svg
              viewBox="0 0 420 360"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="pointer-events-none select-none absolute -bottom-10 end-2 sm:end-6 lg:end-10 w-52 h-44 sm:w-80 sm:h-68 lg:w-[390px] lg:h-[330px] ltr:-scale-x-100"
            >
              <path
                d="M320 318C236 318 168 258 168 178C168 106 226 42 308 32C264 68 242 122 246 178C250 236 280 282 320 318Z"
                fill="var(--brand-primary, #0E7490)"
                fillOpacity="0.11"
              />
              <path
                d="M286 300C214 294 156 238 156 164C156 96 206 38 278 24"
                stroke="var(--brand-primary, #0E7490)"
                strokeOpacity="0.14"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <path
                d="M254 274C198 260 156 212 158 154C160 100 198 56 250 42C222 72 208 112 212 156C216 202 232 242 254 274Z"
                fill="var(--brand-accent, #C86D2D)"
                fillOpacity="0.09"
              />
              <circle
                cx="126"
                cy="118"
                r="52"
                stroke="var(--brand-accent, #C86D2D)"
                strokeOpacity="0.13"
                strokeWidth="1.75"
              />
              <circle
                cx="126"
                cy="118"
                r="26"
                fill="var(--brand-primary, #0E7490)"
                fillOpacity="0.08"
              />
              <path
                d="M72 246C114 226 168 232 206 266C240 296 290 312 346 302"
                stroke="var(--brand-accent, #C86D2D)"
                strokeOpacity="0.12"
                strokeWidth="1.75"
                strokeLinecap="round"
              />
            </svg>
          )}
        </div>

        {slides.map((slide, idx) => {
          const isCurrent = idx === safeIndex;
          const isBefore = idx < safeIndex;
          const imageUrl = slideImageUrls[slide.id];
          const targetAgeGroup =
            slide.ageGroupId !== null
              ? ageGroups.find((g) => g.id === slide.ageGroupId)
              : undefined;
          const isInternalLink = slide.linkUrl.startsWith('#/');
          const slideState = isCurrent ? 'active' : isBefore ? 'prev' : 'next';

          return (
            <div
              key={slide.id}
              aria-hidden={!isCurrent}
              data-slide-state={slideState}
              className={`rassam-hero-slide col-start-1 row-start-1 relative flex flex-col justify-between p-5 sm:p-8 lg:p-10 ${
                slides.length > 1 ? 'pb-16 sm:pb-16 lg:pb-16' : ''
              }`}
            >
              {/* Slide-specific Uploaded Public Image (crossfades smoothly over stationary backdrop) */}
              {imageUrl && (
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
              )}

              {/* Foreground Slide Content */}
              <div className="relative z-10 max-w-2xl space-y-3 sm:space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center px-3 py-1 rounded-full bg-[var(--brand-accent-soft,#FDF1E7)] text-[var(--brand-accent,#C86D2D)] text-[11px] sm:text-xs font-semibold">
                    {t('home.slider.eyebrow')}
                  </span>
                  {targetAgeGroup && (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--bg-surface,var(--color-surface))]/90 border border-[var(--border-subtle,var(--color-border))] text-xs font-semibold text-[var(--brand-primary,var(--color-primary))]">
                      <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{t('home.slider.ageTargetBadge', { age: targetAgeGroup.name })}</span>
                    </div>
                  )}
                </div>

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
                  className={`rassam-btn-tactile inline-flex items-center gap-2 bg-[var(--color-primary)] text-[var(--color-on-primary)] text-sm font-semibold hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)] ${
                    isChildMode
                      ? 'min-h-[46px] px-5 sm:px-6 py-2.5 rounded-full font-bold shadow-sm'
                      : 'min-h-[42px] px-4 sm:px-5 py-2 rounded-[var(--radius-control)]'
                  }`}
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
                    onClick={() => handleSelectSlide(idx)}
                    className={`rassam-hero-dot h-2.5 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)] ${
                      isCurrent
                        ? 'w-7 bg-[var(--color-primary)]'
                        : 'w-2.5 bg-[var(--color-border-strong)] hover:bg-[var(--color-muted)]'
                    }`}
                  />
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrev}
                aria-label={t('home.slider.prevAria')}
                className={`rassam-btn-tactile inline-flex items-center justify-center border border-[var(--border-subtle,var(--color-border))] bg-[var(--bg-surface,var(--color-surface))]/95 text-[var(--text-primary,var(--color-text))] hover:bg-[var(--bg-surface-muted,var(--color-surface-alt))] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--brand-primary,var(--color-primary))] ${
                  isChildMode
                    ? 'w-11 h-11 rounded-full shadow-sm'
                    : 'w-9 h-9 rounded-[var(--radius-control)]'
                }`}
              >
                <ChevronRight
                  className={`${isChildMode ? 'w-5 h-5' : 'w-4 h-4'} ltr:rotate-180`}
                  aria-hidden="true"
                />
              </button>
              <button
                type="button"
                onClick={handleNext}
                aria-label={t('home.slider.nextAria')}
                className={`rassam-btn-tactile inline-flex items-center justify-center border border-[var(--border-subtle,var(--color-border))] bg-[var(--bg-surface,var(--color-surface))]/95 text-[var(--text-primary,var(--color-text))] hover:bg-[var(--bg-surface-muted,var(--color-surface-alt))] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--brand-primary,var(--color-primary))] ${
                  isChildMode
                    ? 'w-11 h-11 rounded-full shadow-sm'
                    : 'w-9 h-9 rounded-[var(--radius-control)]'
                }`}
              >
                <ChevronLeft
                  className={`${isChildMode ? 'w-5 h-5' : 'w-4 h-4'} ltr:rotate-180`}
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
