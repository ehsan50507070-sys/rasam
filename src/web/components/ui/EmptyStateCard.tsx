import React from 'react';

export interface EmptyStateCardProps {
  /** Icon rendered inside a soft 56x56 circular badge */
  icon: React.ReactNode;
  /** Optional larger custom illustration (e.g. lazy-loaded ChildMascot) replacing the circular icon badge */
  illustration?: React.ReactNode;
  /** Primary empty-state heading */
  title: string;
  /** Concise supporting message */
  subtitle?: string;
  /** Primary / secondary action buttons */
  actions?: React.ReactNode;
  /** Visual tone for the circular icon badge */
  tone?: 'brand' | 'accent';
  /** Tighter vertical padding for embedded tab panels */
  compact?: boolean;
  /** Optional extra container classes */
  className?: string;
  /** Optional data-testid attribute */
  testId?: string;
}

/**
 * Unified empty-state and gate card across public catalogs, portals,
 * bookmarks, and participation lists.
 */
export function EmptyStateCard({
  icon,
  illustration,
  title,
  subtitle,
  actions,
  tone = 'brand',
  compact = false,
  className,
  testId,
}: EmptyStateCardProps) {
  return (
    <div
      data-testid={testId}
      className={[
        'bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[var(--radius-card,16px)] shadow-[var(--shadow-card)] text-center flex flex-col items-center justify-center',
        compact ? 'px-5 py-9 sm:px-6 sm:py-10' : 'px-6 py-12 sm:px-8 sm:py-14',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {illustration ? (
        <div className="mb-4 flex items-center justify-center">{illustration}</div>
      ) : (
        <div
          className={[
            'w-14 h-14 mx-auto rounded-full flex items-center justify-center shrink-0 mb-4 [&>svg]:w-6 [&>svg]:h-6',
            tone === 'accent'
              ? 'bg-[var(--brand-accent-soft)] text-[var(--brand-accent)]'
              : 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]',
          ].join(' ')}
          aria-hidden="true"
        >
          {icon}
        </div>
      )}
      <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)] leading-snug">
        {title}
      </h2>
      {subtitle && (
        <p className="mt-2 text-sm text-[var(--text-secondary)] leading-relaxed max-w-md mx-auto">
          {subtitle}
        </p>
      )}
      {actions && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          {actions}
        </div>
      )}
    </div>
  );
}
