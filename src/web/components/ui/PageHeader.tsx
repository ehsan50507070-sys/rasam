import React from 'react';

export interface PageHeaderProps {
  /** Small eyebrow label above the title */
  eyebrow: string;
  /** Optional small icon inside the eyebrow pill */
  eyebrowIcon?: React.ReactNode;
  /** Accent tone for the eyebrow pill */
  tone?: 'brand' | 'accent';
  /** Main page title */
  title: string;
  /** Short editorial description below the title */
  subtitle?: string;
  /** Optional secondary metadata line or badges below the subtitle */
  meta?: React.ReactNode;
  /** Optional trailing slot (action buttons, summary counter, etc.) */
  trailing?: React.ReactNode;
  /** Optional extra container classes */
  className?: string;
  /** Optional title element heading level */
  headingId?: string;
}

/**
 * Unified open editorial page header for public inner pages & portals.
 * Renders directly on --bg-page with a hairline bottom divider (no heavy white box).
 */
export function PageHeader({
  eyebrow,
  eyebrowIcon,
  tone = 'brand',
  title,
  subtitle,
  meta,
  trailing,
  className,
  headingId,
}: PageHeaderProps) {
  return (
    <header
      className={[
        'pb-5 sm:pb-6 border-b border-[var(--border-subtle)] flex flex-col gap-4 md:flex-row md:items-end md:justify-between',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="space-y-2.5 min-w-0 max-w-3xl">
        <span
          className={[
            'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold leading-none w-fit',
            tone === 'accent'
              ? 'bg-[var(--brand-accent-soft)] text-[var(--brand-accent)]'
              : 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]',
          ].join(' ')}
        >
          {eyebrowIcon && (
            <span className="inline-flex items-center shrink-0 [&>svg]:w-3.5 [&>svg]:h-3.5">
              {eyebrowIcon}
            </span>
          )}
          <span>{eyebrow}</span>
        </span>
        <h1
          id={headingId}
          className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--text-primary)] leading-snug"
        >
          {title}
        </h1>
        {subtitle && (
          <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed max-w-2xl">
            {subtitle}
          </p>
        )}
        {meta && (
          <div className="pt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
            {meta}
          </div>
        )}
      </div>
      {trailing && (
        <div className="shrink-0 flex flex-wrap items-center gap-2.5">
          {trailing}
        </div>
      )}
    </header>
  );
}
