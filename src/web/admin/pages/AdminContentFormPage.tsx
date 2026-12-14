import { Suspense, lazy } from 'react';
import {
  Archive,
  ArrowRight,
  CheckCircle2,
  History,
  RotateCcw,
  Save,
  Sparkles,
} from 'lucide-react';
import { ContentStatus } from '../../../core/domain/content';
import { MAX_CHANGE_NOTE_LENGTH } from '../../../core/services/contentRevisionService';
import { RouteLoadingFallback } from '../../components/RouteLoadingFallback';
import { Alert, Button, Tag } from '../../components/ui';
import type { ResourceKey } from '../../resources/fa';
import { toPersianDigits } from '../../resources/formatters';
import { t } from '../../resources/i18n';
import { navigateToHash } from '../../router/HashRouter';
import { AdminLayout } from '../AdminLayout';
import { DuplicateWarningCard } from '../components/DuplicateWarningCard';
import { ContentFormModals } from './contentForm/ContentFormModals';
import { type FormTabKey } from './contentForm/types';
import { useAdminContentForm } from './contentForm/useAdminContentForm';

const LazyContentFormBasicTab = lazy(
  () => import('./contentForm/ContentFormBasicTab'),
);
const LazyContentFormFilesTab = lazy(
  () => import('./contentForm/ContentFormFilesTab'),
);
const LazyAdminContentSubtitlesSection = lazy(
  () => import('./contentForm/AdminContentSubtitlesSection'),
);
const LazyContentFormSourcesTab = lazy(
  () => import('./contentForm/ContentFormSourcesTab'),
);
const LazyContentFormTaxonomyTab = lazy(
  () => import('./contentForm/ContentFormTaxonomyTab'),
);
const LazyContentFormAudienceTab = lazy(
  () => import('./contentForm/ContentFormAudienceTab'),
);

export interface AdminContentFormPageProps {
  currentRoute: string;
  contentId?: number;
}

const TABS: ReadonlyArray<{ id: FormTabKey; labelKey: ResourceKey }> = [
  { id: 'basic', labelKey: 'admin.content.form.tab.basic' },
  { id: 'files', labelKey: 'admin.content.form.tab.files' },
  { id: 'subtitles', labelKey: 'admin.content.form.tab.subtitles' },
  { id: 'sources', labelKey: 'admin.content.form.tab.sources' },
  { id: 'taxonomy', labelKey: 'admin.content.form.tab.taxonomy' },
  { id: 'audience', labelKey: 'admin.content.form.tab.audience' },
];

export function AdminContentFormPage({
  currentRoute,
  contentId,
}: AdminContentFormPageProps) {
  const form = useAdminContentForm({ currentRoute, contentId });

  return (
    <AdminLayout currentRoute={currentRoute}>
      <div className="space-y-6">
        {/* Top Action Bar */}
        <header className="pb-5 border-b border-[var(--color-border)] flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-bold text-[var(--color-text)] truncate">
                {form.editingId !== undefined
                  ? t('admin.content.form.editTitle', {
                      title: form.title || form.slug || String(form.editingId),
                    })
                  : t('admin.content.form.createTitle')}
              </h1>
              <Tag label={t(form.statusInfo.labelKey)} variant={form.statusInfo.variant} />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {form.editingId === undefined && (
              <Button
                variant="outline"
                onClick={() => navigateToHash('/admin/content/smart-import')}
                startIcon={<Sparkles className="w-4 h-4" />}
              >
                {t('admin.content.list.smartImportAction')}
              </Button>
            )}

            {form.editingId !== undefined && (
              <Button
                variant="outline"
                disabled={form.isLoading}
                onClick={form.openRevisionHistory}
                startIcon={<History className="w-4 h-4" />}
              >
                {form.revisionCount > 0
                  ? t('admin.content.form.historyButtonWithCount', {
                      count: toPersianDigits(form.revisionCount),
                    })
                  : t('admin.content.form.historyButton')}
              </Button>
            )}

            <Button
              variant="ghost"
              onClick={() => navigateToHash('/admin/content')}
              startIcon={<ArrowRight className="w-4 h-4" />}
            >
              {t('admin.content.form.backToList')}
            </Button>

            <Button
              variant="secondary"
              disabled={
                form.isSaving ||
                form.isPublishing ||
                form.isLoading ||
                form.isDuplicateSaveBlocked
              }
              onClick={() => void form.handleSave()}
              startIcon={<Save className="w-4 h-4" />}
            >
              {form.isSaving
                ? t('admin.content.form.saving')
                : form.editingId !== undefined
                  ? t('admin.content.form.saveChanges')
                  : t('admin.content.form.saveDraft')}
            </Button>

            {form.status !== ContentStatus.Published && (
              <Button
                variant="primary"
                disabled={
                  form.isSaving ||
                  form.isPublishing ||
                  form.isLoading ||
                  form.isDuplicateSaveBlocked
                }
                onClick={() => void form.handlePublish()}
                startIcon={<CheckCircle2 className="w-4 h-4" />}
              >
                {form.isPublishing
                  ? t('admin.content.form.publishing')
                  : t('admin.content.form.publish')}
              </Button>
            )}

            {form.editingId !== undefined && form.status !== ContentStatus.Archived && (
              <Button
                variant="outline"
                disabled={form.isSaving || form.isPublishing || form.isArchiving}
                onClick={form.openArchiveModal}
                startIcon={<Archive className="w-4 h-4" />}
              >
                {t('admin.content.form.archive')}
              </Button>
            )}

            {form.editingId !== undefined && form.status === ContentStatus.Archived && (
              <Button
                variant="outline"
                disabled={form.isSaving || form.isPublishing}
                onClick={() => void form.handleRestore()}
                startIcon={<RotateCcw className="w-4 h-4" />}
              >
                {t('admin.content.form.restore')}
              </Button>
            )}
          </div>
        </header>

        {/* Optional Revision Change Note Bar */}
        {!form.isLoading && (
          <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-2.5">
            <label
              htmlFor="content-revision-change-note"
              className="text-xs font-semibold text-[var(--color-text)] shrink-0"
            >
              {t('admin.content.form.changeNoteLabel')}
            </label>
            <input
              id="content-revision-change-note"
              type="text"
              maxLength={MAX_CHANGE_NOTE_LENGTH}
              value={form.changeNote}
              onChange={(e) => form.setChangeNote(e.target.value)}
              placeholder={t('admin.content.form.changeNotePlaceholder')}
              className="flex-1 rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-1.5 text-xs sm:text-sm text-[var(--color-text)]"
            />
          </div>
        )}

        {/* Smart Import Prefill Notice & Remaining Suggestions */}
        {form.smartImportPrefilled && (
          <div className="space-y-2">
            <Alert
              variant="info"
              message={t('admin.smartImport.formPrefilledBanner')}
              onDismiss={form.dismissSmartImportNotice}
            />
            {form.remainingSuggestions &&
              (form.remainingSuggestions.missingTopics.length > 0 ||
                form.remainingSuggestions.missingTags.length > 0 ||
                form.remainingSuggestions.missingPersons.length > 0) && (
                <div className="rounded-[var(--radius-control)] border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] px-4 py-3 text-xs sm:text-sm text-[var(--color-warning-text)] space-y-1.5">
                  <p className="font-bold">
                    {t('admin.smartImport.formRemainingSuggestionsTitle')}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {form.remainingSuggestions.missingTopics.map((item) => (
                      <Tag
                        key={`rem-topic-${item.rawText}`}
                        label={
                          item.parentName
                            ? t('admin.smartImport.suggestions.topicWithParent', {
                                parent: item.parentName,
                                name: item.name,
                              })
                            : item.name
                        }
                        variant="warning"
                      />
                    ))}
                    {form.remainingSuggestions.missingTags.map((item) => (
                      <Tag
                        key={`rem-tag-${item.name}`}
                        label={item.name}
                        variant="warning"
                      />
                    ))}
                    {form.remainingSuggestions.missingPersons.map((item) => (
                      <Tag
                        key={`rem-person-${item.name}`}
                        label={item.name}
                        variant="warning"
                      />
                    ))}
                  </div>
                </div>
              )}
          </div>
        )}

        {/* Stage 45 Duplicate Content Detection & SuperAdmin Override Card */}
        {!form.isLoading && form.duplicateCheck?.isBlocked && (
          <DuplicateWarningCard
            duplicateCheck={form.duplicateCheck}
            canOverride={form.canOverrideDuplicate}
            overrideConfirmed={form.duplicateOverrideConfirmed}
            onOverrideConfirmedChange={form.setDuplicateOverrideConfirmed}
            overrideNote={form.duplicateOverrideNote}
            onOverrideNoteChange={form.setDuplicateOverrideNote}
            onRestoredFromTrash={() => {
              void form.recheckDuplicates();
            }}
          />
        )}

        {/* Feedback & Validation Checklist Errors */}
        {form.feedback && (
          <div className="space-y-2">
            <Alert
              variant={form.feedback.variant}
              title={form.feedback.title}
              message={form.feedback.message}
              onDismiss={form.dismissFeedback}
            />
            {form.validationErrors.length > 0 && (
              <div className="rounded-[var(--radius-control)] border border-[var(--color-error-border)] bg-[var(--color-error-bg)] px-4 py-3 text-xs sm:text-sm text-[var(--color-error-text)]">
                <ul className="list-disc pr-5 space-y-1">
                  {form.validationErrors.map((err) => (
                    <li key={`${err.field}-${err.code}`}>{t(err.messageKey as ResourceKey)}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {form.isLoading ? (
          <div className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)] p-8 text-center text-sm text-[var(--color-muted)]">
            {t('admin.content.form.loading')}
          </div>
        ) : (
          <div className="space-y-6">
            {/* Tabs Navigation (Subtitles tab shown conditionally for video/film clips) */}
            <div
              role="tablist"
              aria-label={t('admin.content.form.tabsAriaLabel')}
              className="flex flex-wrap gap-2 border-b border-[var(--color-border)] pb-3"
            >
              {TABS.filter((tab) => tab.id !== 'subtitles' || form.showSubtitlesTab).map((tab) => {
                const isActive = form.activeTab === tab.id;
                const hasError = form.errorTabsSet.has(tab.id);
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => form.setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-[var(--radius-control)] border transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] border-transparent'
                        : 'bg-[var(--color-surface)] text-[var(--color-text)] border-[var(--color-border)] hover:bg-[var(--color-surface-alt)]'
                    }`}
                  >
                    <span>
                      {tab.id === 'subtitles' && form.subtitleCount > 0
                        ? `${t(tab.labelKey)} (${toPersianDigits(form.subtitleCount)})`
                        : t(tab.labelKey)}
                    </span>
                    {hasError && (
                      <span className="px-1.5 py-0.5 text-[10px] rounded bg-[var(--color-error-bg)] text-[var(--color-error-text)] border border-[var(--color-error-border)]">
                        {t('admin.content.form.tabHasErrorBadge')}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <Suspense fallback={<RouteLoadingFallback compact />}>
              {form.activeTab === 'basic' && (
                <LazyContentFormBasicTab {...form.basicTabProps} />
              )}
              {form.activeTab === 'files' && (
                <LazyContentFormFilesTab {...form.filesTabProps} />
              )}
              {form.activeTab === 'subtitles' && form.showSubtitlesTab && (
                <LazyAdminContentSubtitlesSection {...form.subtitlesTabProps} />
              )}
              {form.activeTab === 'sources' && (
                <LazyContentFormSourcesTab {...form.sourcesTabProps} />
              )}
              {form.activeTab === 'taxonomy' && (
                <LazyContentFormTaxonomyTab {...form.taxonomyTabProps} />
              )}
              {form.activeTab === 'audience' && (
                <LazyContentFormAudienceTab {...form.audienceTabProps} />
              )}
            </Suspense>
          </div>
        )}
      </div>

      <ContentFormModals {...form.modalsProps} />
    </AdminLayout>
  );
}

export default AdminContentFormPage;
