import { ExternalLink, Languages, Link2, Search, Unlink } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ContentStatus, type ContentFormat } from '../../../core/domain/content';
import type {
  AdminContentTranslationItem,
  LinkableContentOption,
} from '../../../core/services/contentTranslationService';
import { useAuth } from '../../auth/AuthContext';
import { Alert, Button } from '../../components/ui';
import type { ResourceKey } from '../../resources/fa';
import { formatNumber } from '../../resources/formatters';
import { t } from '../../resources/i18n';
import { navigateToHash } from '../../router/HashRouter';
import { appContainer } from '../../services/appContainer';

export interface AdminTranslationLinkerCardProps {
  contentId: number | undefined;
  contentFormat: ContentFormat;
}

function getStatusLabelKey(status: ContentStatus): ResourceKey {
  switch (status) {
    case ContentStatus.Published:
      return 'content.status.Published';
    case ContentStatus.Archived:
      return 'content.status.Archived';
    case ContentStatus.Draft:
    default:
      return 'content.status.Draft';
  }
}

export function AdminTranslationLinkerCard({
  contentId,
  contentFormat,
}: AdminTranslationLinkerCardProps) {
  const { currentUser } = useAuth();

  const [linkedItems, setLinkedItems] = useState<AdminContentTranslationItem[]>([]);
  const [isLoadingLinked, setIsLoadingLinked] = useState<boolean>(false);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<LinkableContentOption[]>([]);
  const [hasSearched, setHasSearched] = useState<boolean>(false);
  const [isSearching, setIsSearching] = useState<boolean>(false);

  const [busyContentId, setBusyContentId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  const loadLinkedTranslations = useCallback(async () => {
    if (!contentId || !currentUser) {
      setLinkedItems([]);
      return;
    }
    setIsLoadingLinked(true);
    try {
      const res =
        await appContainer.contentTranslationService.getAdminTranslationsForContentAsync(
          currentUser,
          contentId,
        );
      if (res.ok && res.data) {
        setLinkedItems(res.data);
      }
    } finally {
      setIsLoadingLinked(false);
    }
  }, [contentId, currentUser]);

  useEffect(() => {
    void loadLinkedTranslations();
    setSearchResults([]);
    setHasSearched(false);
    setFeedback(null);
  }, [loadLinkedTranslations]);

  const handleSearch = async () => {
    if (!contentId || !currentUser) {
      return;
    }
    setIsSearching(true);
    setFeedback(null);
    try {
      const res =
        await appContainer.contentTranslationService.searchLinkableContentAsync(
          currentUser,
          contentId,
          searchQuery,
          contentFormat,
        );
      if (res.ok && res.data) {
        setSearchResults(res.data);
        setHasSearched(true);
      } else {
        setFeedback({
          type: 'error',
          text: t((res.messageKey as ResourceKey) ?? 'admin.translations.error.generic'),
        });
      }
    } finally {
      setIsSearching(false);
    }
  };

  const handleLink = async (targetContentId: number) => {
    if (!contentId || !currentUser) {
      return;
    }
    setBusyContentId(targetContentId);
    setFeedback(null);
    try {
      const res =
        await appContainer.contentTranslationService.linkContentTranslationsAsync(
          currentUser,
          contentId,
          targetContentId,
        );
      if (!res.ok) {
        setFeedback({
          type: 'error',
          text: t((res.messageKey as ResourceKey) ?? 'admin.translations.error.generic'),
        });
        return;
      }
      setLinkedItems(res.data ?? []);
      setSearchResults((prev) => prev.filter((item) => item.contentId !== targetContentId));
      setFeedback({ type: 'success', text: t('admin.translations.feedback.linked') });
    } finally {
      setBusyContentId(null);
    }
  };

  const handleUnlink = async (targetContentId: number) => {
    if (!contentId || !currentUser) {
      return;
    }
    setBusyContentId(targetContentId);
    setFeedback(null);
    try {
      const res =
        await appContainer.contentTranslationService.unlinkContentTranslationAsync(
          currentUser,
          targetContentId,
        );
      if (!res.ok) {
        setFeedback({
          type: 'error',
          text: t((res.messageKey as ResourceKey) ?? 'admin.translations.error.generic'),
        });
        return;
      }
      await loadLinkedTranslations();
      setFeedback({ type: 'success', text: t('admin.translations.feedback.unlinked') });
    } finally {
      setBusyContentId(null);
    }
  };

  return (
    <section className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-5">
      <div className="space-y-1">
        <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)] flex items-center gap-2">
          <Languages className="w-4 h-4 text-[var(--color-primary)] shrink-0" aria-hidden="true" />
          <span>{t('admin.translations.sectionTitle')}</span>
        </h2>
        <p className="text-xs text-[var(--color-muted)] leading-relaxed">
          {t('admin.translations.sectionHint')}
        </p>
      </div>

      {!contentId ? (
        <p className="text-xs sm:text-sm text-[var(--color-muted)] py-3 px-4 rounded-[var(--radius-control)] border border-dashed border-[var(--color-border)] bg-[var(--color-surface-alt)]">
          {t('admin.translations.saveFirstHint')}
        </p>
      ) : (
        <div className="space-y-5">
          {feedback && (
            <Alert
              variant={feedback.type === 'success' ? 'success' : 'error'}
              message={feedback.text}
              onDismiss={() => setFeedback(null)}
            />
          )}

          {/* Currently Linked Translations */}
          <div className="space-y-2.5">
            <h3 className="text-xs sm:text-sm font-bold text-[var(--color-text)]">
              {t('admin.translations.linkedListTitle', {
                count: formatNumber(linkedItems.length),
              })}
            </h3>

            {isLoadingLinked ? (
              <p className="text-xs text-[var(--color-muted)]">
                {t('admin.translations.searching')}
              </p>
            ) : linkedItems.length === 0 ? (
              <p className="text-xs text-[var(--color-muted)] py-3 px-4 rounded-[var(--radius-control)] border border-dashed border-[var(--color-border)]">
                {t('admin.translations.emptyLinked')}
              </p>
            ) : (
              <ul className="divide-y divide-[var(--color-border)] border border-[var(--color-border)] rounded-[var(--radius-control)]">
                {linkedItems.map((sibling) => (
                  <li
                    key={sibling.contentId}
                    className="p-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-semibold text-[var(--color-text)] truncate">
                        {sibling.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--color-muted)]">
                        <span className="font-semibold text-[var(--color-primary)]">
                          {sibling.languageLabel} ({sibling.languageCode})
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{t(getStatusLabelKey(sibling.status))}</span>
                        <span aria-hidden="true">·</span>
                        <span>{t(`content.format.${sibling.format}` as ResourceKey)}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => navigateToHash(`/admin/content/edit/${sibling.contentId}`)}
                        startIcon={<ExternalLink className="w-3.5 h-3.5" />}
                      >
                        {t('admin.translations.editSiblingLink')}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="danger"
                        disabled={busyContentId === sibling.contentId}
                        onClick={() => void handleUnlink(sibling.contentId)}
                        startIcon={<Unlink className="w-3.5 h-3.5" />}
                      >
                        {t('admin.translations.unlinkButton')}
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Search & Link New Sibling */}
          <div className="pt-4 border-t border-[var(--color-border)] space-y-3">
            <label
              htmlFor="translation-linker-search"
              className="block text-xs sm:text-sm font-bold text-[var(--color-text)]"
            >
              {t('admin.translations.searchLabel')}
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                id="translation-linker-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleSearch();
                  }
                }}
                placeholder={t('admin.translations.searchPlaceholder')}
                className="flex-1 min-h-[42px] rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] px-3.5 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-primary)]"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isSearching}
                onClick={() => void handleSearch()}
                startIcon={<Search className="w-4 h-4" />}
              >
                {isSearching
                  ? t('admin.translations.searching')
                  : t('admin.translations.searchButton')}
              </Button>
            </div>

            {hasSearched && (
              <div>
                {searchResults.length === 0 ? (
                  <p className="text-xs text-[var(--color-muted)] py-3 text-center border border-dashed border-[var(--color-border)] rounded-[var(--radius-control)]">
                    {t('admin.translations.noMatches')}
                  </p>
                ) : (
                  <ul className="divide-y divide-[var(--color-border)] border border-[var(--color-border)] rounded-[var(--radius-control)] max-h-64 overflow-y-auto">
                    {searchResults.map((option) => (
                      <li
                        key={option.contentId}
                        className="p-3 flex flex-wrap items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-sm font-medium text-[var(--color-text)] truncate">
                            {option.title}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--color-muted)]">
                            <span className="font-semibold text-[var(--color-primary)]">
                              {option.languageLabel} ({option.languageCode})
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{t(`content.format.${option.format}` as ResourceKey)}</span>
                            <span aria-hidden="true">·</span>
                            <span>{t(getStatusLabelKey(option.status))}</span>
                            {option.isSameFormat && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-medium text-[var(--color-text)]">
                                  {t('admin.translations.sameFormatHint')}
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busyContentId === option.contentId}
                          onClick={() => void handleLink(option.contentId)}
                          startIcon={<Link2 className="w-3.5 h-3.5" />}
                        >
                          {busyContentId === option.contentId
                            ? t('admin.translations.linking')
                            : t('admin.translations.linkButton')}
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
