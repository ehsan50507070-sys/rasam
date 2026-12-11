import {
  ArrowDown,
  ArrowUp,
  Edit3,
  Plus,
  Power,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  MAX_HERO_SLIDE_LINK_URL,
  MAX_HERO_SLIDE_SUBTITLE,
  MAX_HERO_SLIDE_TITLE,
  type HeroSlide,
} from '../../../../core/domain/layout';
import type { AgeGroup } from '../../../../core/domain/taxonomy';
import { useAuth } from '../../../auth/AuthContext';
import { Button, FormField, Modal, Tag } from '../../../components/ui';
import type { ResourceKey } from '../../../resources/fa';
import { toPersianDigits } from '../../../resources/formatters';
import { t } from '../../../resources/i18n';
import { appContainer } from '../../../services/appContainer';
import type { LayoutTabSharedProps } from './types';

interface SlideModalState {
  mode: 'create' | 'edit';
  editingId?: number;
  existingImageKey: string | null;
  title: string;
  subtitle: string;
  linkUrl: string;
  ageGroupId: string;
  sortOrder: string;
  isActive: boolean;
  uploadedImage: { originalFileName: string; bytes: Uint8Array } | null;
  previewUrl: string | null;
  removeImage: boolean;
}

export function LayoutHeroSlidesTab({ onFeedback }: LayoutTabSharedProps) {
  const { currentUser } = useAuth();
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [slides, setSlides] = useState<HeroSlide[]>([]);
  const [ageGroups, setAgeGroups] = useState<AgeGroup[]>([]);
  const [slideImageUrls, setSlideImageUrls] = useState<Record<number, string>>({});
  const [slideModal, setSlideModal] = useState<SlideModalState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; label: string } | null>(
    null,
  );

  const activeObjectUrlsRef = useRef<string[]>([]);
  const modalPreviewUrlRef = useRef<string | null>(null);
  const slideImageInputRef = useRef<HTMLInputElement | null>(null);
  const isMountedRef = useRef(true);

  const revokeLoadedUrls = useCallback(() => {
    for (const url of activeObjectUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    activeObjectUrlsRef.current = [];
  }, []);

  const revokeModalPreviewUrl = useCallback(() => {
    if (modalPreviewUrlRef.current) {
      URL.revokeObjectURL(modalPreviewUrlRef.current);
      modalPreviewUrlRef.current = null;
    }
  }, []);

  const closeSlideModal = useCallback(() => {
    revokeModalPreviewUrl();
    setSlideModal(null);
  }, [revokeModalPreviewUrl]);

  const loadSlides = useCallback(async () => {
    if (!currentUser) {
      return;
    }
    setIsLoading(true);
    try {
      await appContainer.ensureInitializedAtStartup();
      const [slidesRes, loadedAges] = await Promise.all([
        appContainer.layoutManagementService.listHeroSlidesAdmin(currentUser),
        appContainer.taxonomyRepository.getAllAgeGroups(),
      ]);

      if (!isMountedRef.current) {
        return;
      }

      if (slidesRes.ok && slidesRes.data) {
        setSlides(slidesRes.data);
        const createdUrls: string[] = [];
        const nextUrls: Record<number, string> = {};
        await Promise.all(
          slidesRes.data.map(async (slide) => {
            if (!slide.imageKey) {
              return;
            }
            const media = await appContainer.fileUploadService.openPublicMediaAsync(
              slide.imageKey,
            );
            if (!media.ok || !media.bytes || !media.metadata) {
              return;
            }
            const copy = new Uint8Array(media.bytes.byteLength);
            copy.set(media.bytes);
            const blob = new Blob([copy.buffer], { type: media.metadata.mimeType });
            const url = URL.createObjectURL(blob);
            createdUrls.push(url);
            nextUrls[slide.id] = url;
          }),
        );

        if (!isMountedRef.current) {
          for (const url of createdUrls) {
            URL.revokeObjectURL(url);
          }
          return;
        }

        revokeLoadedUrls();
        activeObjectUrlsRef.current = createdUrls;
        setSlideImageUrls(nextUrls);
      }

      setAgeGroups(
        loadedAges
          .filter((g) => g.isActive)
          .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id),
      );
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }, [currentUser, revokeLoadedUrls]);

  useEffect(() => {
    isMountedRef.current = true;
    void loadSlides();
    return () => {
      isMountedRef.current = false;
      revokeLoadedUrls();
      revokeModalPreviewUrl();
    };
  }, [loadSlides, revokeLoadedUrls, revokeModalPreviewUrl]);

  const ageGroupById = useMemo(
    () => new Map<number, AgeGroup>(ageGroups.map((g) => [g.id, g])),
    [ageGroups],
  );

  const openCreateSlide = () => {
    onFeedback(null);
    revokeModalPreviewUrl();
    const nextSort = slides.reduce((max, s) => Math.max(max, s.sortOrder), 0) + 1;
    setSlideModal({
      mode: 'create',
      existingImageKey: null,
      title: '',
      subtitle: '',
      linkUrl: '#/content',
      ageGroupId: '',
      sortOrder: String(nextSort),
      isActive: true,
      uploadedImage: null,
      previewUrl: null,
      removeImage: false,
    });
  };

  const openEditSlide = (slide: HeroSlide) => {
    onFeedback(null);
    revokeModalPreviewUrl();
    setSlideModal({
      mode: 'edit',
      editingId: slide.id,
      existingImageKey: slide.imageKey,
      title: slide.title,
      subtitle: slide.subtitle,
      linkUrl: slide.linkUrl,
      ageGroupId: slide.ageGroupId !== null ? String(slide.ageGroupId) : '',
      sortOrder: String(slide.sortOrder),
      isActive: slide.isActive,
      uploadedImage: null,
      previewUrl: slideImageUrls[slide.id] ?? null,
      removeImage: false,
    });
  };

  const handleSlideFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !slideModal) {
      return;
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!isMountedRef.current) {
      return;
    }
    revokeModalPreviewUrl();
    const previewUrl = URL.createObjectURL(file);
    modalPreviewUrlRef.current = previewUrl;
    setSlideModal((prev) =>
      prev
        ? {
            ...prev,
            uploadedImage: { originalFileName: file.name, bytes },
            previewUrl,
            removeImage: false,
          }
        : null,
    );
  };

  const handleSaveSlide = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentUser || !slideModal) {
      return;
    }
    setIsSaving(true);
    onFeedback(null);
    try {
      const parsedAge =
        slideModal.ageGroupId.trim() !== ''
          ? Number.parseInt(slideModal.ageGroupId, 10)
          : null;
      const parsedSort = Number.parseInt(slideModal.sortOrder, 10);

      const res = await appContainer.layoutManagementService.saveHeroSlide(currentUser, {
        id: slideModal.editingId,
        title: slideModal.title,
        subtitle: slideModal.subtitle,
        linkUrl: slideModal.linkUrl,
        ageGroupId: Number.isInteger(parsedAge) ? parsedAge : null,
        sortOrder: Number.isFinite(parsedSort) && parsedSort >= 0 ? parsedSort : undefined,
        isActive: slideModal.isActive,
        uploadedImage: slideModal.uploadedImage,
        removeImage: slideModal.removeImage,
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

      closeSlideModal();
      onFeedback({
        variant: 'success',
        message: t('admin.layout.feedback.slideSaved'),
      });
      await loadSlides();
    } finally {
      if (isMountedRef.current) {
        setIsSaving(false);
      }
    }
  };

  const handleMoveSlide = async (id: number, direction: 'up' | 'down') => {
    if (!currentUser) {
      return;
    }
    setIsSaving(true);
    onFeedback(null);
    try {
      const res = await appContainer.layoutManagementService.moveHeroSlide(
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
          message: t('admin.layout.feedback.slideReordered'),
        });
        await loadSlides();
      }
    } finally {
      if (isMountedRef.current) {
        setIsSaving(false);
      }
    }
  };

  const handleToggleSlide = async (slide: HeroSlide) => {
    if (!currentUser) {
      return;
    }
    setIsSaving(true);
    onFeedback(null);
    try {
      const res = await appContainer.layoutManagementService.toggleHeroSlideActive(
        currentUser,
        slide.id,
        !slide.isActive,
      );
      if (!isMountedRef.current) {
        return;
      }
      if (res.ok) {
        onFeedback({
          variant: 'success',
          message: t('admin.layout.feedback.slideSaved'),
        });
        await loadSlides();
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
      const res = await appContainer.layoutManagementService.deleteHeroSlide(
        currentUser,
        deleteTarget.id,
      );
      if (!isMountedRef.current) {
        return;
      }
      if (res.ok) {
        onFeedback({
          variant: 'success',
          message: t('admin.layout.feedback.slideDeleted'),
        });
      }
      setDeleteTarget(null);
      await loadSlides();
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
            {t('admin.layout.slides.sectionTitle', {
              count: toPersianDigits(slides.length),
            })}
          </h2>
          <Button
            variant="primary"
            onClick={openCreateSlide}
            startIcon={<Plus className="w-4 h-4" />}
          >
            {t('admin.layout.slides.addButton')}
          </Button>
        </div>

        {isLoading ? (
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-6 text-center text-sm text-[var(--color-muted)]">
            {t('home.page.loading')}
          </div>
        ) : slides.length === 0 ? (
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-8 text-center space-y-2">
            <h3 className="text-base font-bold text-[var(--color-text)]">
              {t('admin.layout.slides.emptyTitle')}
            </h3>
            <p className="text-xs sm:text-sm text-[var(--color-muted)]">
              {t('admin.layout.slides.emptyBody')}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {slides.map((slide, idx) => {
              const previewUrl = slideImageUrls[slide.id];
              const targetAge =
                slide.ageGroupId !== null
                  ? ageGroupById.get(slide.ageGroupId)?.name ??
                    t('admin.layout.slides.allAgesLabel')
                  : t('admin.layout.slides.allAgesLabel');

              return (
                <div
                  key={slide.id}
                  className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0 flex-1">
                    <div className="w-full sm:w-36 h-20 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] overflow-hidden shrink-0 flex items-center justify-center">
                      {previewUrl ? (
                        <img
                          src={previewUrl}
                          alt={slide.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-[11px] text-[var(--color-muted)] text-center px-2">
                          {t('admin.layout.slides.noImagePlaceholder')}
                        </span>
                      )}
                    </div>

                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Tag
                          label={
                            slide.isActive
                              ? t('admin.layout.slides.activeBadge')
                              : t('admin.layout.slides.inactiveBadge')
                          }
                          variant={slide.isActive ? 'success' : 'warning'}
                        />
                        <Tag label={targetAge} variant="neutral" />
                        <Tag
                          label={t('admin.layout.slides.sortBadge', {
                            order: toPersianDigits(slide.sortOrder),
                          })}
                          variant="accent"
                        />
                      </div>

                      <h3 className="text-sm sm:text-base font-bold text-[var(--color-text)] truncate">
                        {slide.title}
                      </h3>
                      {slide.subtitle && (
                        <p className="text-xs text-[var(--color-muted)] line-clamp-2">
                          {slide.subtitle}
                        </p>
                      )}
                      <p
                        dir="ltr"
                        className="text-xs font-mono text-[var(--color-primary)] truncate text-right"
                      >
                        {slide.linkUrl}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isSaving || idx === 0}
                      onClick={() => void handleMoveSlide(slide.id, 'up')}
                      startIcon={<ArrowUp className="w-3.5 h-3.5" />}
                    >
                      {t('admin.layout.slides.moveUp')}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isSaving || idx === slides.length - 1}
                      onClick={() => void handleMoveSlide(slide.id, 'down')}
                      startIcon={<ArrowDown className="w-3.5 h-3.5" />}
                    >
                      {t('admin.layout.slides.moveDown')}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isSaving}
                      onClick={() => void handleToggleSlide(slide)}
                      startIcon={<Power className="w-3.5 h-3.5" />}
                    >
                      {slide.isActive
                        ? t('admin.layout.slides.toggleDisable')
                        : t('admin.layout.slides.toggleEnable')}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isSaving}
                      onClick={() => openEditSlide(slide)}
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
                          id: slide.id,
                          label: slide.title,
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

      {/* Hero Slide Create/Edit Modal */}
      {slideModal && (
        <Modal
          open
          onClose={() => !isSaving && closeSlideModal()}
          title={
            slideModal.mode === 'create'
              ? t('admin.layout.slides.modalCreateTitle')
              : t('admin.layout.slides.modalEditTitle')
          }
        >
          <form onSubmit={(e) => void handleSaveSlide(e)} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="hero-slide-title"
                className="block text-sm font-medium text-[var(--color-text)]"
              >
                {t('admin.layout.slides.titleLabel')}
              </label>
              <input
                id="hero-slide-title"
                type="text"
                required
                maxLength={MAX_HERO_SLIDE_TITLE}
                value={slideModal.title}
                onChange={(e) =>
                  setSlideModal((prev) =>
                    prev ? { ...prev, title: e.target.value } : null,
                  )
                }
                placeholder={t('admin.layout.slides.titlePlaceholder')}
                className="w-full min-h-[42px] px-3 py-2 text-sm rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-primary)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="hero-slide-subtitle"
                className="block text-sm font-medium text-[var(--color-text)]"
              >
                {t('admin.layout.slides.subtitleLabel')}
              </label>
              <textarea
                id="hero-slide-subtitle"
                rows={2}
                maxLength={MAX_HERO_SLIDE_SUBTITLE}
                value={slideModal.subtitle}
                onChange={(e) =>
                  setSlideModal((prev) =>
                    prev ? { ...prev, subtitle: e.target.value } : null,
                  )
                }
                placeholder={t('admin.layout.slides.subtitlePlaceholder')}
                className="w-full px-3 py-2 text-sm rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-primary)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="hero-slide-link"
                className="block text-sm font-medium text-[var(--color-text)]"
              >
                {t('admin.layout.slides.linkLabel')}
              </label>
              <input
                id="hero-slide-link"
                type="text"
                dir="ltr"
                required
                maxLength={MAX_HERO_SLIDE_LINK_URL}
                value={slideModal.linkUrl}
                onChange={(e) =>
                  setSlideModal((prev) =>
                    prev ? { ...prev, linkUrl: e.target.value } : null,
                  )
                }
                placeholder={t('admin.layout.slides.linkPlaceholder')}
                className="w-full min-h-[42px] px-3 py-2 text-sm font-mono text-left rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-primary)]"
              />
              <p className="text-xs text-[var(--color-muted)]">
                {t('admin.layout.slides.linkHint')}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField
                id="hero-slide-age"
                kind="select"
                label={t('admin.layout.slides.ageGroupLabel')}
                value={slideModal.ageGroupId}
                onChange={(value) =>
                  setSlideModal((prev) =>
                    prev ? { ...prev, ageGroupId: value } : null,
                  )
                }
                options={[
                  { value: '', label: t('admin.layout.slides.ageGroupAllOption') },
                  ...ageGroups.map((g) => ({ value: String(g.id), label: g.name })),
                ]}
              />

              <FormField
                id="hero-slide-sort"
                kind="input"
                type="text"
                label={t('admin.layout.slides.sortOrderLabel')}
                value={slideModal.sortOrder}
                onChange={(value) =>
                  setSlideModal((prev) =>
                    prev ? { ...prev, sortOrder: value } : null,
                  )
                }
              />
            </div>

            <div className="space-y-2 p-3.5 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)]">
              <p className="text-sm font-medium text-[var(--color-text)]">
                {t('admin.layout.slides.imageLabel')}
              </p>
              {slideModal.previewUrl && !slideModal.removeImage && (
                <div className="w-full h-36 rounded-[var(--radius-control)] overflow-hidden border border-[var(--color-border)] bg-[var(--color-surface)]">
                  <img
                    src={slideModal.previewUrl}
                    alt={slideModal.title || t('admin.layout.slides.imageLabel')}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={slideImageInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => void handleSlideFileChange(e)}
                  className="hidden"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => slideImageInputRef.current?.click()}
                  startIcon={<Upload className="w-3.5 h-3.5" />}
                >
                  {t('admin.layout.slides.uploadImageButton')}
                </Button>
                {(slideModal.previewUrl || slideModal.existingImageKey) &&
                  !slideModal.removeImage && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        revokeModalPreviewUrl();
                        setSlideModal((prev) =>
                          prev
                            ? {
                                ...prev,
                                uploadedImage: null,
                                previewUrl: null,
                                removeImage: true,
                              }
                            : null,
                        );
                      }}
                      startIcon={<Trash2 className="w-3.5 h-3.5" />}
                    >
                      {t('admin.layout.slides.removeImageButton')}
                    </Button>
                  )}
              </div>
              <p className="text-xs text-[var(--color-muted)]">
                {t('admin.layout.slides.imageKeepHint')}
              </p>
            </div>

            <label className="flex items-center gap-2.5 text-sm text-[var(--color-text)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={slideModal.isActive}
                onChange={(e) =>
                  setSlideModal((prev) =>
                    prev ? { ...prev, isActive: e.target.checked } : null,
                  )
                }
                className="w-4 h-4 accent-[var(--color-primary)]"
              />
              <span>{t('admin.layout.slides.isActiveLabel')}</span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
              <Button
                type="button"
                variant="outline"
                disabled={isSaving}
                onClick={closeSlideModal}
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
              {t('admin.layout.confirmDeleteSlide')}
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

export default LayoutHeroSlidesTab;
