import { Edit3, ExternalLink, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  MAX_STATIC_PAGE_SLUG,
  MAX_STATIC_PAGE_TITLE,
  type StaticPage,
} from '../../../../core/domain/layout';
import { useAuth } from '../../../auth/AuthContext';
import { Button, FormField, Modal, Tag } from '../../../components/ui';
import type { ResourceKey } from '../../../resources/fa';
import { toPersianDigits } from '../../../resources/formatters';
import { t } from '../../../resources/i18n';
import { appContainer } from '../../../services/appContainer';
import type { LayoutTabSharedProps } from './types';

interface PageModalState {
  mode: 'create' | 'edit';
  editingId?: number;
  title: string;
  slug: string;
  body: string;
  showInFooter: boolean;
  sortOrder: string;
}

export function LayoutStaticPagesTab({ onFeedback }: LayoutTabSharedProps) {
  const { currentUser } = useAuth();
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [pages, setPages] = useState<StaticPage[]>([]);
  const [pageModal, setPageModal] = useState<PageModalState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; label: string } | null>(
    null,
  );
  const isMountedRef = useRef(true);

  const loadPages = useCallback(async () => {
    if (!currentUser) {
      return;
    }
    setIsLoading(true);
    try {
      await appContainer.ensureInitializedAtStartup();
      const pagesRes =
        await appContainer.layoutManagementService.listStaticPagesAdmin(currentUser);
      if (!isMountedRef.current) {
        return;
      }
      if (pagesRes.ok && pagesRes.data) {
        setPages(pagesRes.data);
      }
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }, [currentUser]);

  useEffect(() => {
    isMountedRef.current = true;
    void loadPages();
    return () => {
      isMountedRef.current = false;
    };
  }, [loadPages]);

  const openCreatePage = () => {
    onFeedback(null);
    const nextSort = pages.reduce((max, p) => Math.max(max, p.sortOrder), 0) + 1;
    setPageModal({
      mode: 'create',
      title: '',
      slug: '',
      body: '',
      showInFooter: true,
      sortOrder: String(nextSort),
    });
  };

  const openEditPage = (page: StaticPage) => {
    onFeedback(null);
    setPageModal({
      mode: 'edit',
      editingId: page.id,
      title: page.title,
      slug: page.slug,
      body: page.body,
      showInFooter: page.showInFooter,
      sortOrder: String(page.sortOrder),
    });
  };

  const handleSavePage = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentUser || !pageModal) {
      return;
    }
    setIsSaving(true);
    onFeedback(null);
    try {
      const parsedSort = Number.parseInt(pageModal.sortOrder, 10);
      const res = await appContainer.layoutManagementService.saveStaticPage(currentUser, {
        id: pageModal.editingId,
        title: pageModal.title,
        slug: pageModal.slug,
        body: pageModal.body,
        showInFooter: pageModal.showInFooter,
        sortOrder: Number.isFinite(parsedSort) && parsedSort >= 0 ? parsedSort : undefined,
      });

      if (!isMountedRef.current) {
        return;
      }

      if (!res.ok) {
        onFeedback({
          variant: 'error',
          message: t((res.messageKey ?? 'admin.layout.error.notFound') as ResourceKey),
        });
        return;
      }

      setPageModal(null);
      window.dispatchEvent(new Event('meraj:footer-pages-changed'));
      onFeedback({
        variant: 'success',
        message: t('admin.layout.feedback.pageSaved'),
      });
      await loadPages();
    } finally {
      if (isMountedRef.current) {
        setIsSaving(false);
      }
    }
  };

  const handleConfirmDelete = async () => {
    if (!currentUser || !deleteTarget) {
      return;
    }
    setIsSaving(true);
    onFeedback(null);
    try {
      const res = await appContainer.layoutManagementService.deleteStaticPage(
        currentUser,
        deleteTarget.id,
      );
      if (!isMountedRef.current) {
        return;
      }
      if (res.ok) {
        window.dispatchEvent(new Event('meraj:footer-pages-changed'));
        onFeedback({
          variant: 'success',
          message: t('admin.layout.feedback.pageDeleted'),
        });
      }
      setDeleteTarget(null);
      await loadPages();
    } finally {
      if (isMountedRef.current) {
        setIsSaving(false);
      }
    }
  };

  return (
    <>
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)] tabular-nums-strict">
            {t('admin.layout.pages.sectionTitle', {
              count: toPersianDigits(pages.length),
            })}
          </h2>
          <Button
            variant="primary"
            onClick={openCreatePage}
            startIcon={<Plus className="w-4 h-4" />}
          >
            {t('admin.layout.pages.addButton')}
          </Button>
        </div>

        {isLoading ? (
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-6 text-center text-sm text-[var(--color-muted)]">
            {t('home.page.loading')}
          </div>
        ) : pages.length === 0 ? (
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-8 text-center space-y-2">
            <h3 className="text-base font-bold text-[var(--color-text)]">
              {t('admin.layout.pages.emptyTitle')}
            </h3>
            <p className="text-xs sm:text-sm text-[var(--color-muted)]">
              {t('admin.layout.pages.emptyBody')}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {pages.map((page) => (
              <div
                key={page.id}
                className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Tag
                      label={
                        page.showInFooter
                          ? t('admin.layout.pages.inFooterBadge')
                          : t('admin.layout.pages.notInFooterBadge')
                      }
                      variant={page.showInFooter ? 'success' : 'neutral'}
                    />
                    <Tag
                      label={t('admin.layout.slides.sortBadge', {
                        order: toPersianDigits(page.sortOrder),
                      })}
                      variant="accent"
                    />
                  </div>

                  <h3 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
                    {page.title}
                  </h3>

                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span className="text-[var(--color-muted)]">
                      {t('admin.layout.pages.slugLabel')}:
                    </span>
                    <span dir="ltr" className="font-mono text-[var(--color-primary)]">
                      {`#/p/${page.slug}`}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <a
                    href={`#/p/${encodeURIComponent(page.slug)}`}
                    className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1.5 rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-xs font-medium text-[var(--color-text)] hover:bg-[var(--color-surface-alt)] transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t('admin.layout.pages.previewLink')}</span>
                  </a>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={isSaving}
                    onClick={() => openEditPage(page)}
                    startIcon={<Edit3 className="w-3.5 h-3.5" />}
                  >
                    {t('admin.layout.slides.editButton')}
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    disabled={isSaving}
                    onClick={() =>
                      setDeleteTarget({
                        id: page.id,
                        label: page.title,
                      })
                    }
                    startIcon={<Trash2 className="w-3.5 h-3.5" />}
                  >
                    {t('admin.layout.slides.deleteButton')}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Static Page Create/Edit Modal */}
      {pageModal && (
        <Modal
          open
          onClose={() => !isSaving && setPageModal(null)}
          title={
            pageModal.mode === 'create'
              ? t('admin.layout.pages.modalCreateTitle')
              : t('admin.layout.pages.modalEditTitle')
          }
        >
          <form onSubmit={(e) => void handleSavePage(e)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="static-page-title"
                  className="block text-sm font-medium text-[var(--color-text)]"
                >
                  {t('admin.layout.pages.titleLabel')}
                </label>
                <input
                  id="static-page-title"
                  type="text"
                  required
                  maxLength={MAX_STATIC_PAGE_TITLE}
                  value={pageModal.title}
                  onChange={(e) =>
                    setPageModal((prev) =>
                      prev ? { ...prev, title: e.target.value } : null,
                    )
                  }
                  placeholder={t('admin.layout.pages.titlePlaceholder')}
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-primary)]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="static-page-slug"
                  className="block text-sm font-medium text-[var(--color-text)]"
                >
                  {t('admin.layout.pages.slugInputLabel')}
                </label>
                <input
                  id="static-page-slug"
                  type="text"
                  dir="ltr"
                  maxLength={MAX_STATIC_PAGE_SLUG}
                  value={pageModal.slug}
                  onChange={(e) =>
                    setPageModal((prev) =>
                      prev ? { ...prev, slug: e.target.value } : null,
                    )
                  }
                  placeholder={t('admin.layout.pages.slugPlaceholder')}
                  className="w-full min-h-[42px] px-3 py-2 text-sm font-mono text-left rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-primary)]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="static-page-body"
                className="block text-sm font-medium text-[var(--color-text)]"
              >
                {t('admin.layout.pages.bodyLabel')}
              </label>
              <textarea
                id="static-page-body"
                rows={8}
                required
                value={pageModal.body}
                onChange={(e) =>
                  setPageModal((prev) =>
                    prev ? { ...prev, body: e.target.value } : null,
                  )
                }
                placeholder={t('admin.layout.pages.bodyPlaceholder')}
                className="w-full px-3 py-2 text-sm leading-relaxed rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-primary)]"
              />
              <p className="text-xs text-[var(--color-muted)]">
                {t('admin.layout.pages.bodySanitizeHint')}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <FormField
                id="static-page-sort"
                kind="input"
                type="text"
                label={t('admin.layout.pages.sortOrderLabel')}
                value={pageModal.sortOrder}
                onChange={(value) =>
                  setPageModal((prev) =>
                    prev ? { ...prev, sortOrder: value } : null,
                  )
                }
              />

              <label className="flex items-center gap-2.5 text-sm text-[var(--color-text)] cursor-pointer select-none sm:pt-6">
                <input
                  type="checkbox"
                  checked={pageModal.showInFooter}
                  onChange={(e) =>
                    setPageModal((prev) =>
                      prev ? { ...prev, showInFooter: e.target.checked } : null,
                    )
                  }
                  className="w-4 h-4 accent-[var(--color-primary)]"
                />
                <span>{t('admin.layout.pages.showInFooterLabel')}</span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
              <Button
                type="button"
                variant="outline"
                disabled={isSaving}
                onClick={() => setPageModal(null)}
              >
                {t('admin.layout.cancelButton')}
              </Button>
              <Button type="submit" variant="primary" disabled={isSaving}>
                {isSaving
                  ? t('admin.layout.savingButton')
                  : t('admin.layout.saveButton')}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <Modal
          open
          onClose={() => !isSaving && setDeleteTarget(null)}
          title={deleteTarget.label}
        >
          <div className="space-y-4">
            <p className="text-sm text-[var(--color-text)] leading-relaxed">
              {t('admin.layout.confirmDeletePage')}
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--color-border)]">
              <Button
                variant="outline"
                disabled={isSaving}
                onClick={() => setDeleteTarget(null)}
              >
                {t('admin.layout.cancelButton')}
              </Button>
              <Button
                variant="danger"
                disabled={isSaving}
                onClick={() => void handleConfirmDelete()}
              >
                {t('admin.layout.slides.deleteButton')}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

export default LayoutStaticPagesTab;
