import { Languages } from 'lucide-react';
import {
  resolveTranslationContentHash,
  type PublicContentTranslationItem,
} from '../../core/services/contentTranslationService';
import { useAuth } from '../auth/AuthContext';
import { t } from '../resources/i18n';
import { navigateToHash } from '../router/HashRouter';

export interface ContentTranslationsBarProps {
  translations: readonly PublicContentTranslationItem[];
}

export function ContentTranslationsBar({
  translations,
}: ContentTranslationsBarProps) {
  const { isFilmsEnabled, isBooksEnabled } = useAuth();

  if (translations.length === 0) {
    return null;
  }

  return (
    <nav
      aria-label={t('contentDetail.translations.ariaLabel')}
      className="flex flex-wrap items-center gap-x-2.5 gap-y-2 pt-2 text-xs sm:text-sm"
    >
      <span className="inline-flex items-center gap-1.5 text-[var(--color-muted)] font-medium whitespace-nowrap shrink-0">
        <Languages className="w-4 h-4 text-[var(--color-primary)] shrink-0" aria-hidden="true" />
        <span>{t('contentDetail.translations.label')}:</span>
      </span>

      <div className="flex flex-wrap items-center gap-1.5">
        {translations.map((sibling) => {
          const targetHash = resolveTranslationContentHash(sibling, {
            isFilmsEnabled,
            isBooksEnabled,
          });
          return (
            <a
              key={sibling.contentId}
              href={targetHash}
              title={sibling.title}
              onClick={(event) => {
                event.preventDefault();
                navigateToHash(targetHash);
              }}
              className="inline-flex items-center min-h-[34px] px-3 py-1 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] text-[var(--color-text)] text-xs font-semibold hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
            >
              {sibling.languageLabel}
            </a>
          );
        })}
      </div>
    </nav>
  );
}
