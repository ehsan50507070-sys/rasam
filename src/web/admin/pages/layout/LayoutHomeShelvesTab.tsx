import {
  ArrowDown,
  ArrowUp,
  Edit3,
  Eye,
  EyeOff,
  Plus,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  HOME_SHELF_TYPES,
  MAX_HOME_SHELF_TITLE,
  type HomeShelf,
  type HomeShelfType,
} from '../../../../core/domain/layout';
import type { Topic } from '../../../../core/domain/taxonomy';
import type { TopicTreeNode } from '../../../../core/services/taxonomyService';
import { useAuth } from '../../../auth/AuthContext';
import {
  Alert,
  Button,
  FormField,
  Modal,
  Tag,
  type SelectOption,
} from '../../../components/ui';
import type { ResourceKey } from '../../../resources/fa';
import { toPersianDigits } from '../../../resources/formatters';
import { t } from '../../../resources/i18n';
import { appContainer } from '../../../services/appContainer';
import {
  buildTopicTreeNodes,
  flattenTopicTree,
  type LayoutTabSharedProps,
} from './types';

interface ShelfModalState {
  mode: 'create' | 'edit';
  editingId?: number;
  title: string;
  type: HomeShelfType;
  topicId: string;
  sortOrder: string;
  isVisible: boolean;
}

export function LayoutHomeShelvesTab({ onFeedback }: LayoutTabSharedProps) {
  const { currentUser } = useAuth();
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [shelves, setShelves] = useState<HomeShelf[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [topicTree, setTopicTree] = useState<TopicTreeNode[]>([]);
  const [shelfModal, setShelfModal] = useState<ShelfModalState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; label: string } | null>(
    null,
  );
  const isMountedRef = useRef(true);

  const loadShelves = useCallback(async () => {
    if (!currentUser) {
      return;
    }
    setIsLoading(true);
    try {
      await appContainer.ensureInitializedAtStartup();
      const [shelvesRes, loadedTopics] = await Promise.all([
        appContainer.layoutManagementService.listHomeShelvesAdmin(currentUser),
        appContainer.taxonomyRepository.getAllTopics(),
      ]);

      if (!isMountedRef.current) {
        return;
      }

      if (shelvesRes.ok && shelvesRes.data) {
        setShelves(shelvesRes.data);
      }
      setTopics(loadedTopics);
      setTopicTree(buildTopicTreeNodes(loadedTopics));
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }, [currentUser]);

  useEffect(() => {
    isMountedRef.current = true;
    void loadShelves();
    return () => {
      isMountedRef.current = false;
    };
  }, [loadShelves]);

  const topicById = useMemo(
    () => new Map<number, Topic>(topics.map((item) => [item.id, item])),
    [topics],
  );

  const flattenedTopics = useMemo(
    () => flattenTopicTree(topicTree),
    [topicTree],
  );

  const shelfTypeOptions: SelectOption[] = useMemo(
    () =>
      HOME_SHELF_TYPES.map((type) => ({
        value: type,
        label: t(`admin.layout.shelves.type.${type}` as ResourceKey),
      })),
    [],
  );

  const topicSelectOptions: SelectOption[] = useMemo(
    () => [
      { value: '', label: t('admin.layout.shelves.topicPlaceholder') },
      ...flattenedTopics.map((item) => ({
        value: String(item.id),
        label: item.label,
      })),
    ],
    [flattenedTopics],
  );

  const openCreateShelf = () => {
    onFeedback(null);
    const nextSort = shelves.reduce((max, s) => Math.max(max, s.sortOrder), 0) + 1;
    setShelfModal({
      mode: 'create',
      title: '',
      type: 'Latest',
      topicId: flattenedTopics[0] ? String(flattenedTopics[0].id) : '',
      sortOrder: String(nextSort),
      isVisible: true,
    });
  };

  const openEditShelf = (shelf: HomeShelf) => {
    onFeedback(null);
    setShelfModal({
      mode: 'edit',
      editingId: shelf.id,
      title: shelf.title,
      type: shelf.type,
      topicId: shelf.topicId !== null ? String(shelf.topicId) : '',
      sortOrder: String(shelf.sortOrder),
      isVisible: shelf.isVisible,
    });
  };

  const handleSaveShelf = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentUser || !shelfModal) {
      return;
    }
    setIsSaving(true);
    onFeedback(null);
    try {
      const parsedTopic =
        shelfModal.type === 'ByTopic' && shelfModal.topicId.trim() !== ''
          ? Number.parseInt(shelfModal.topicId, 10)
          : null;
      const parsedSort = Number.parseInt(shelfModal.sortOrder, 10);

      const res = await appContainer.layoutManagementService.saveHomeShelf(currentUser, {
        id: shelfModal.editingId,
        title: shelfModal.title,
        type: shelfModal.type,
        topicId: parsedTopic,
        sortOrder: Number.isFinite(parsedSort) && parsedSort >= 0 ? parsedSort : undefined,
        isVisible: shelfModal.isVisible,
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

      setShelfModal(null);
      onFeedback({
        variant: 'success',
        message: t('admin.layout.feedback.shelfSaved'),
      });
      await loadShelves();
    } finally {
      if (isMountedRef.current) {
        setIsSaving(false);
      }
    }
  };

  const handleMoveShelf = async (id: number, direction: 'up' | 'down') => {
    if (!currentUser) {
      return;
    }
    setIsSaving(true);
    onFeedback(null);
    try {
      const res = await appContainer.layoutManagementService.moveHomeShelf(
        currentUser,
        id,
        direction,
      );
      if (!isMountedRef.current) {
        return;
      }
      if (res.ok) {
        onFeedback({
          variant: 'success',
          message: t('admin.layout.feedback.shelfReordered'),
        });
        await loadShelves();
      }
    } finally {
      if (isMountedRef.current) {
        setIsSaving(false);
      }
    }
  };

  const handleToggleShelf = async (shelf: HomeShelf) => {
    if (!currentUser) {
      return;
    }
    setIsSaving(true);
    onFeedback(null);
    try {
      const res = await appContainer.layoutManagementService.toggleHomeShelfVisible(
        currentUser,
        shelf.id,
        !shelf.isVisible,
      );
      if (!isMountedRef.current) {
        return;
      }
      if (res.ok) {
        onFeedback({
          variant: 'success',
          message: t('admin.layout.feedback.shelfSaved'),
        });
        await loadShelves();
      }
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
      const res = await appContainer.layoutManagementService.deleteHomeShelf(
        currentUser,
        deleteTarget.id,
      );
      if (!isMountedRef.current) {
        return;
      }
      if (res.ok) {
        onFeedback({
          variant: 'success',
          message: t('admin.layout.feedback.shelfDeleted'),
        });
      }
      setDeleteTarget(null);
      await loadShelves();
    } finally {
      if (isMountedRef.current) {
        setIsSaving(false);
      }
    }
  };

  return (
    <>
      <section className="space-y-4">
        <Alert variant="info" message={t('admin.layout.shelves.stage20Note')} />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)] tabular-nums-strict">
            {t('admin.layout.shelves.sectionTitle', {
              count: toPersianDigits(shelves.length),
            })}
          </h2>
          <Button
            variant="primary"
            onClick={openCreateShelf}
            startIcon={<Plus className="w-4 h-4" />}
          >
            {t('admin.layout.shelves.addButton')}
          </Button>
        </div>

        {isLoading ? (
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-6 text-center text-sm text-[var(--color-muted)]">
            {t('home.page.loading')}
          </div>
        ) : shelves.length === 0 ? (
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-8 text-center space-y-2">
            <h3 className="text-base font-bold text-[var(--color-text)]">
              {t('admin.layout.shelves.emptyTitle')}
            </h3>
            <p className="text-xs sm:text-sm text-[var(--color-muted)]">
              {t('admin.layout.shelves.emptyBody')}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {shelves.map((shelf, idx) => {
              const topicName =
                shelf.topicId !== null
                  ? topicById.get(shelf.topicId)?.name ?? ''
                  : '';
              return (
                <div
                  key={shelf.id}
                  className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Tag
                        label={
                          shelf.isVisible
                            ? t('admin.layout.shelves.visibleBadge')
                            : t('admin.layout.shelves.hiddenBadge')
                        }
                        variant={shelf.isVisible ? 'success' : 'warning'}
                      />
                      <Tag
                        label={t(
                          `admin.layout.shelves.type.${shelf.type}` as ResourceKey,
                        )}
                        variant="primary"
                      />
                      {shelf.type === 'Personalized' && (
                        <Tag
                          label={t('admin.layout.shelves.stage20Badge')}
                          variant="warning"
                        />
                      )}
                      {topicName && (
                        <Tag
                          label={t('admin.layout.shelves.topicBadge', {
                            name: topicName,
                          })}
                          variant="neutral"
                        />
                      )}
                      <Tag
                        label={t('admin.layout.slides.sortBadge', {
                          order: toPersianDigits(shelf.sortOrder),
                        })}
                        variant="accent"
                      />
                    </div>

                    <h3 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
                      {shelf.title}
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isSaving || idx === 0}
                      onClick={() => void handleMoveShelf(shelf.id, 'up')}
                      startIcon={<ArrowUp className="w-3.5 h-3.5" />}
                    >
                      {t('admin.layout.slides.moveUp')}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isSaving || idx === shelves.length - 1}
                      onClick={() => void handleMoveShelf(shelf.id, 'down')}
                      startIcon={<ArrowDown className="w-3.5 h-3.5" />}
                    >
                      {t('admin.layout.slides.moveDown')}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isSaving}
                      onClick={() => void handleToggleShelf(shelf)}
                      startIcon={
                        shelf.isVisible ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )
                      }
                    >
                      {shelf.isVisible
                        ? t('admin.layout.shelves.hideAction')
                        : t('admin.layout.shelves.showAction')}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isSaving}
                      onClick={() => openEditShelf(shelf)}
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
                          id: shelf.id,
                          label: shelf.title,
                        })
                      }
                      startIcon={<Trash2 className="w-3.5 h-3.5" />}
                    >
                      {t('admin.layout.slides.deleteButton')}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Home Shelf Create/Edit Modal */}
      {shelfModal && (
        <Modal
          open
          onClose={() => !isSaving && setShelfModal(null)}
          title={
            shelfModal.mode === 'create'
              ? t('admin.layout.shelves.modalCreateTitle')
              : t('admin.layout.shelves.modalEditTitle')
          }
        >
          <form onSubmit={(e) => void handleSaveShelf(e)} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="home-shelf-title"
                className="block text-sm font-medium text-[var(--color-text)]"
              >
                {t('admin.layout.shelves.titleLabel')}
              </label>
              <input
                id="home-shelf-title"
                type="text"
                required
                maxLength={MAX_HOME_SHELF_TITLE}
                value={shelfModal.title}
                onChange={(e) =>
                  setShelfModal((prev) =>
                    prev ? { ...prev, title: e.target.value } : null,
                  )
                }
                placeholder={t('admin.layout.shelves.titlePlaceholder')}
                className="w-full min-h-[42px] px-3 py-2 text-sm rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-primary)]"
              />
            </div>

            <FormField
              id="home-shelf-type"
              kind="select"
              label={t('admin.layout.shelves.typeLabel')}
              value={shelfModal.type}
              onChange={(value) =>
                setShelfModal((prev) =>
                  prev
                    ? {
                        ...prev,
                        type: value as HomeShelfType,
                        topicId:
                          value === 'ByTopic'
                            ? prev.topicId ||
                              (flattenedTopics[0] ? String(flattenedTopics[0].id) : '')
                            : '',
                      }
                    : null,
                )
              }
              options={shelfTypeOptions}
            />

            {shelfModal.type === 'ByTopic' && (
              <FormField
                id="home-shelf-topic"
                kind="select"
                label={t('admin.layout.shelves.topicLabel')}
                value={shelfModal.topicId}
                onChange={(value) =>
                  setShelfModal((prev) =>
                    prev ? { ...prev, topicId: value } : null,
                  )
                }
                options={topicSelectOptions}
              />
            )}

            <FormField
              id="home-shelf-sort"
              kind="input"
              type="text"
              label={t('admin.layout.shelves.sortOrderLabel')}
              value={shelfModal.sortOrder}
              onChange={(value) =>
                setShelfModal((prev) =>
                  prev ? { ...prev, sortOrder: value } : null,
                )
              }
            />

            <label className="flex items-center gap-2.5 text-sm text-[var(--color-text)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={shelfModal.isVisible}
                onChange={(e) =>
                  setShelfModal((prev) =>
                    prev ? { ...prev, isVisible: e.target.checked } : null,
                  )
                }
                className="w-4 h-4 accent-[var(--color-primary)]"
              />
              <span>{t('admin.layout.shelves.isVisibleLabel')}</span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
              <Button
                type="button"
                variant="outline"
                disabled={isSaving}
                onClick={() => setShelfModal(null)}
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
              {t('admin.layout.confirmDeleteShelf')}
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

export default LayoutHomeShelvesTab;
