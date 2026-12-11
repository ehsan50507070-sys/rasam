import {
  BookOpen,
  ExternalLink,
  Film as FilmIcon,
  Gamepad2,
  Plus,
} from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { RouteLoadingFallback } from '../../components/RouteLoadingFallback';
import { Alert, Button } from '../../components/ui';
import { t } from '../../resources/i18n';
import { navigateToHash } from '../../router/HashRouter';
import { AdminLayout } from '../AdminLayout';
import type { PortalsFeedback, PortalsTabKey } from './portals/types';

export interface AdminPortalsPageProps {
  currentRoute: string;
}

const PortalsFilmsTab = lazy(() => import('./portals/PortalsFilmsTab'));
const PortalsBooksTab = lazy(() => import('./portals/PortalsBooksTab'));
const PortalsGamesTab = lazy(() => import('./portals/PortalsGamesTab'));

export function AdminPortalsPage({ currentRoute }: AdminPortalsPageProps) {
  const { isFilmsEnabled, isBooksEnabled, isGamesEnabled } = useAuth();
  const [activeTab, setActiveTab] = useState<PortalsTabKey>('films');
  const [feedback, setFeedback] = useState<PortalsFeedback | null>(null);
  const [createGameToken, setCreateGameToken] = useState(0);

  return (
    <AdminLayout currentRoute={currentRoute}>
      <div className="space-y-6">
        <header className="pb-5 border-b border-[var(--color-border)] flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <h1 className="text-xl sm:text-2xl font-bold text-[var(--color-text)]">
              {t('admin.portals.title')}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
              {t('admin.portals.subtitle')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeTab === 'films' ? (
              <>
                {isFilmsEnabled && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigateToHash('/films')}
                    startIcon={<ExternalLink className="w-4 h-4" />}
                  >
                    {t('admin.portals.films.openShowcase')}
                  </Button>
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => navigateToHash('/admin/content/new')}
                  startIcon={<Plus className="w-4 h-4" />}
                >
                  {t('admin.portals.films.addNewContentFilm')}
                </Button>
              </>
            ) : activeTab === 'books' ? (
              <>
                {isBooksEnabled && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigateToHash('/books')}
                    startIcon={<ExternalLink className="w-4 h-4" />}
                  >
                    {t('admin.portals.books.openShowcase')}
                  </Button>
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => navigateToHash('/admin/content/new')}
                  startIcon={<Plus className="w-4 h-4" />}
                >
                  {t('admin.portals.books.addNewContentBook')}
                </Button>
              </>
            ) : (
              <>
                {isGamesEnabled && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigateToHash('/games')}
                    startIcon={<ExternalLink className="w-4 h-4" />}
                  >
                    {t('admin.portals.games.openShowcase')}
                  </Button>
                )}
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setCreateGameToken((prev) => prev + 1)}
                  startIcon={<Plus className="w-4 h-4" />}
                >
                  {t('admin.portals.games.addNewGameButton')}
                </Button>
              </>
            )}
          </div>
        </header>

        {/* Portals Tabs */}
        <div
          role="tablist"
          aria-label={t('admin.portals.tabs.ariaLabel')}
          className="flex flex-wrap gap-2 border-b border-[var(--color-border)] pb-3"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'films'}
            onClick={() => {
              setActiveTab('films');
              setFeedback(null);
            }}
            className={`inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-[var(--radius-control)] border transition-colors whitespace-nowrap ${
              activeTab === 'films'
                ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                : 'bg-[var(--color-surface)] text-[var(--color-text)] border-[var(--color-border)] hover:bg-[var(--color-surface-alt)]'
            }`}
          >
            <FilmIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('admin.portals.tab.films')}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'books'}
            onClick={() => {
              setActiveTab('books');
              setFeedback(null);
            }}
            className={`inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-[var(--radius-control)] border transition-colors whitespace-nowrap ${
              activeTab === 'books'
                ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                : 'bg-[var(--color-surface)] text-[var(--color-text)] border-[var(--color-border)] hover:bg-[var(--color-surface-alt)]'
            }`}
          >
            <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('admin.portals.tab.books')}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'games'}
            onClick={() => {
              setActiveTab('games');
              setFeedback(null);
            }}
            className={`inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-[var(--radius-control)] border transition-colors whitespace-nowrap ${
              activeTab === 'games'
                ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                : 'bg-[var(--color-surface)] text-[var(--color-text)] border-[var(--color-border)] hover:bg-[var(--color-surface-alt)]'
            }`}
          >
            <Gamepad2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('admin.portals.tab.games')}</span>
          </button>
        </div>

        {feedback && (
          <Alert
            variant={feedback.variant}
            message={feedback.message}
            onDismiss={() => setFeedback(null)}
          />
        )}

        <Suspense fallback={<RouteLoadingFallback compact />}>
          {activeTab === 'films' && (
            <PortalsFilmsTab currentRoute={currentRoute} onFeedback={setFeedback} />
          )}
          {activeTab === 'books' && (
            <PortalsBooksTab currentRoute={currentRoute} onFeedback={setFeedback} />
          )}
          {activeTab === 'games' && (
            <PortalsGamesTab
              currentRoute={currentRoute}
              onFeedback={setFeedback}
              createRequestToken={createGameToken}
            />
          )}
        </Suspense>
      </div>
    </AdminLayout>
  );
}
