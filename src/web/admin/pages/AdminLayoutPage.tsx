import { FileText, Image as ImageIcon, Layers, Megaphone } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { RouteLoadingFallback } from '../../components/RouteLoadingFallback';
import { Alert } from '../../components/ui';
import { t } from '../../resources/i18n';
import { AdminLayout } from '../AdminLayout';
import type { LayoutFeedback, LayoutTabKey } from './layout/types';

export interface AdminLayoutPageProps {
  currentRoute: string;
}

const LayoutHeroSlidesTab = lazy(() => import('./layout/LayoutHeroSlidesTab'));
const LayoutHomeShelvesTab = lazy(() => import('./layout/LayoutHomeShelvesTab'));
const LayoutStaticPagesTab = lazy(() => import('./layout/LayoutStaticPagesTab'));
const LayoutAnnouncementsTab = lazy(() => import('./layout/LayoutAnnouncementsTab'));

export function AdminLayoutPage({ currentRoute }: AdminLayoutPageProps) {
  const [activeTab, setActiveTab] = useState<LayoutTabKey>('slides');
  const [feedback, setFeedback] = useState<LayoutFeedback | null>(null);

  return (
    <AdminLayout currentRoute={currentRoute}>
      <div className="space-y-6">
        <header className="space-y-2 border-b border-[var(--color-border)] pb-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--color-primary)]">
            <Layers className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('admin.nav.layout')}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-[var(--color-text)]">
            {t('admin.layout.title')}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--color-muted)]">
            {t('admin.layout.subtitle')}
          </p>
        </header>

        {feedback && (
          <Alert
            variant={feedback.variant}
            message={feedback.message}
            onDismiss={() => setFeedback(null)}
          />
        )}

        {/* Navigation Tabs */}
        <div
          role="tablist"
          aria-label={t('admin.layout.tabs.ariaLabel')}
          className="flex flex-wrap gap-2 border-b border-[var(--color-border)] pb-3"
        >
          {(
            [
              { key: 'slides', label: t('admin.layout.tab.slides'), icon: ImageIcon },
              { key: 'shelves', label: t('admin.layout.tab.shelves'), icon: Layers },
              { key: 'pages', label: t('admin.layout.tab.pages'), icon: FileText },
              {
                key: 'announcements',
                label: t('admin.layout.tab.announcements'),
                icon: Megaphone,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const isSelected = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => {
                  setActiveTab(tab.key);
                  setFeedback(null);
                }}
                className={`inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-[var(--radius-control)] text-xs sm:text-sm font-semibold border transition-colors ${
                  isSelected
                    ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                    : 'bg-[var(--color-surface)] text-[var(--color-text)] border-[var(--color-border)] hover:bg-[var(--color-surface-alt)]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <Suspense fallback={<RouteLoadingFallback compact />}>
          {activeTab === 'slides' && <LayoutHeroSlidesTab onFeedback={setFeedback} />}
          {activeTab === 'shelves' && <LayoutHomeShelvesTab onFeedback={setFeedback} />}
          {activeTab === 'pages' && <LayoutStaticPagesTab onFeedback={setFeedback} />}
          {activeTab === 'announcements' && (
            <LayoutAnnouncementsTab onFeedback={setFeedback} />
          )}
        </Suspense>
      </div>
    </AdminLayout>
  );
}
