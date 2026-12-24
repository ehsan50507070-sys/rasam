import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  Image as ImageIcon,
  Layers,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  COLLECTION_KINDS,
  type CollectionKind,
  type CollectionStatus,
} from '../../../core/domain/collections';
import { ContentStatus, type ContentItem } from '../../../core/domain/content';
import {
  getCanonicalDisplayAgeGroups,
  type AgeGroup,
} from '../../../core/domain/taxonomy';
import type {
  AdminCollectionListEntry,
  CollectionValidationErrorCode,
} from '../../../core/services/collectionService';
import { useAuth } from '../../auth/AuthContext';
import { Alert, Button, Modal } from '../../components/ui';
import { useLocale } from '../../context/LocaleContext';
import type { ResourceKey } from '../../resources/fa';
import { formatDate, formatNumber } from '../../resources/formatters';
import { t } from '../../resources/i18n';
import { appContainer } from '../../services/appContainer';
import { AdminLayout } from '../AdminLayout';

export interface AdminCollectionsPageProps {
  currentRoute: string;
}

interface EditorStepRow {
  contentId: number;
  title: string;
  slug: string;
  format: ContentItem['format'];
  status: ContentStatus;
  sectionTitle: string;
  stepNote: string;
}

interface CollectionEditorState {
  id: number | null;
  title: string;
  slug: string;
  summary: string;
  editorialIntro: string;
  kind: CollectionKind;
  status: CollectionStatus;
  coverImageKey: string | null;
  isFeatured: boolean;
  ageGroupIds: number[];
  steps: EditorStepRow[];
}

function createEmptyEditorState(): CollectionEditorState {
  return {
    id: null,
    title: '',
    slug: '',
    summary: '',
    editorialIntro: '',
    kind: 'Dossier',
    status: ContentStatus.Draft,
    coverImageKey: null,
    isFeatured: false,
    ageGroupIds: [],
    steps: [],
  };
}

function mapErrorCodeToMessage(code?: CollectionValidationErrorCode): string {
  if (!code) {
    return t('admin.collections.error.generic');
  }
  const key = `admin.collections.error.${code}` as ResourceKey;
  return t(key);
}

export function AdminCollectionsPage({
  currentRoute,
}: AdminCollectionsPageProps) {
  const { currentUser } = useAuth();
  const { language } = useLocale();

  const [entries, setEntries] = useState<AdminCollectionListEntry[]>([]);
  const [allContent, setAllContent] = useState<ContentItem[]>([]);
  const [ageGroups, setAgeGroups] = useState<AgeGroup[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const [searchFilter, setSearchFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<CollectionStatus | 'all'>('all');
  const [kindFilter, setKindFilter] = useState<CollectionKind | 'all'>('all');

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [editorOpen, setEditorOpen] = useState<boolean>(false);
  const [editorState, setEditorState] = useState<CollectionEditorState>(
    createEmptyEditorState,
  );
  const [editorError, setEditorError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isUploadingCover, setIsUploadingCover] = useState<boolean>(false);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string | null>(null);
  const coverPreviewUrlRef = useRef<string | null>(null);

  const [contentSearchQuery, setContentSearchQuery] = useState<string>('');
  const [deleteTarget, setDeleteTarget] =
    useState<AdminCollectionListEntry | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const loadData = useCallback(async () => {
    if (!currentUser) {
      return;
    }
    setIsLoading(true);
    try {
      await appContainer.ensureInitializedAtStartup();
      const [listRes, contentItems, allAges] = await Promise.all([
        appContainer.collectionService.listAdminCollectionsAsync(currentUser, {
          status: statusFilter,
          kind: kindFilter,
          search: searchFilter,
        }),
        appContainer.contentRepository.getAllContentItems(),
        appContainer.taxonomyRepository.getAllAgeGroups(),
      ]);

      if (listRes.ok) {
        setEntries(listRes.items);
      }
      setAllContent(
        [...contentItems].sort(
          (a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.id - a.id,
        ),
      );
      setAgeGroups(getCanonicalDisplayAgeGroups(allAges));
    } finally {
      setIsLoading(false);
    }
  }, [currentUser, statusFilter, kindFilter, searchFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData, language]);

  // Resolve cover preview URL whenever coverImageKey changes
  useEffect(() => {
    let active = true;
    const key = editorState.coverImageKey;

    const resolvePreview = async () => {
      if (!key) {
        if (coverPreviewUrlRef.current) {
          URL.revokeObjectURL(coverPreviewUrlRef.current);
          coverPreviewUrlRef.current = null;
        }
        setCoverPreviewUrl(null);
        return;
      }

      try {
        const file = await appContainer.fileStorage.openReadAsync(key);
        if (!file || !active) {
          return;
        }
        const copy = new Uint8Array(file.bytes.byteLength);
        copy.set(file.bytes);
        const blob = new Blob([copy.buffer], {
          type: file.metadata.mimeType || 'image/jpeg',
        });
        const nextUrl = URL.createObjectURL(blob);
        if (!active) {
          URL.revokeObjectURL(nextUrl);
          return;
        }
        if (coverPreviewUrlRef.current) {
          URL.revokeObjectURL(coverPreviewUrlRef.current);
        }
        coverPreviewUrlRef.current = nextUrl;
        setCoverPreviewUrl(nextUrl);
      } catch {
        setCoverPreviewUrl(null);
      }
    };

    void resolvePreview();

    return () => {
      active = false;
    };
  }, [editorState.coverImageKey]);

  useEffect(() => {
    return () => {
      if (coverPreviewUrlRef.current) {
        URL.revokeObjectURL(coverPreviewUrlRef.current);
        coverPreviewUrlRef.current = null;
      }
    };
  }, []);

  const handleOpenCreate = () => {
    setEditorState(createEmptyEditorState());
    setEditorError(null);
    setContentSearchQuery('');
    setEditorOpen(true);
  };

  const handleOpenEdit = async (collectionId: number) => {
    if (!currentUser) {
      return;
    }
    setEditorError(null);
    setContentSearchQuery('');
    const detailRes =
      await appContainer.collectionService.getAdminCollectionDetailAsync(
        currentUser,
        collectionId,
      );
    if (!detailRes.ok) {
      setFeedback({
        type: 'error',
        text: t('admin.collections.error.COLLECTION_NOT_FOUND'),
      });
      return;
    }

    const { collection, steps } = detailRes.data;
    setEditorState({
      id: collection.id,
      title: collection.title,
      slug: collection.slug,
      summary: collection.summary,
      editorialIntro: collection.editorialIntro ?? '',
      kind: collection.kind,
      status: collection.status,
      coverImageKey: collection.coverImageKey,
      isFeatured: collection.isFeatured,
      ageGroupIds: [...collection.ageGroupIds],
      steps: steps.map((s) => ({
        contentId: s.item.contentId,
        title: s.content?.title ?? `#${s.item.contentId}`,
        slug: s.content?.slug ?? '',
        format: s.content?.format ?? 'Article',
        status: s.content?.status ?? ContentStatus.Draft,
        sectionTitle: s.item.sectionTitle ?? '',
        stepNote: s.item.stepNote ?? '',
      })),
    });
    setEditorOpen(true);
  };

  const handleCoverUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !currentUser) {
      return;
    }

    setIsUploadingCover(true);
    setEditorError(null);
    try {
      const buffer = await file.arrayBuffer();
      const uploadRes = await appContainer.fileUploadService.uploadFileAsync(
        currentUser,
        {
          originalFileName: file.name,
          bytes: new Uint8Array(buffer),
          visibility: 'public',
        },
        {
          allowedPermissions: ['collections.manage', 'content.manage'],
          routePath: '#/admin/collections',
        },
      );
      if (!uploadRes.ok || !uploadRes.metadata) {
        setEditorError(
          uploadRes.messageKey
            ? t(uploadRes.messageKey as ResourceKey)
            : t('admin.collections.error.coverUploadFailed'),
        );
        return;
      }
      setEditorState((prev) => ({
        ...prev,
        coverImageKey: uploadRes.metadata!.storageKey,
      }));
    } catch {
      setEditorError(t('admin.collections.error.coverUploadFailed'));
    } finally {
      setIsUploadingCover(false);
    }
  };

  const handleToggleAgeGroup = (ageGroupId: number) => {
    setEditorState((prev) => {
      const exists = prev.ageGroupIds.includes(ageGroupId);
      return {
        ...prev,
        ageGroupIds: exists
          ? prev.ageGroupIds.filter((id) => id !== ageGroupId)
          : [...prev.ageGroupIds, ageGroupId],
      };
    });
  };

  const selectedContentIds = useMemo(
    () => new Set(editorState.steps.map((s) => s.contentId)),
    [editorState.steps],
  );

  const filteredContentMatches = useMemo(() => {
    const q = appContainer.searchNormalizer.normalize(contentSearchQuery);
    const list = q
      ? allContent.filter((item) => {
          const hay = appContainer.searchNormalizer.normalize(
            `${item.title} ${item.slug}`,
          );
          return hay.includes(q);
        })
      : allContent;
    return list.slice(0, 8);
  }, [allContent, contentSearchQuery]);

  const handleAddStep = (content: ContentItem) => {
    if (selectedContentIds.has(content.id)) {
      return;
    }
    setEditorState((prev) => ({
      ...prev,
      steps: [
        ...prev.steps,
        {
          contentId: content.id,
          title: content.title,
          slug: content.slug,
          format: content.format,
          status: content.status,
          sectionTitle: '',
          stepNote: '',
        },
      ],
    }));
  };

  const handleMoveStep = (index: number, delta: -1 | 1) => {
    setEditorState((prev) => {
      const targetIndex = index + delta;
      if (targetIndex < 0 || targetIndex >= prev.steps.length) {
        return prev;
      }
      const nextSteps = [...prev.steps];
      const [moved] = nextSteps.splice(index, 1);
      nextSteps.splice(targetIndex, 0, moved);
      return { ...prev, steps: nextSteps };
    });
  };

  const handleUpdateStepField = (
    index: number,
    field: 'sectionTitle' | 'stepNote',
    value: string,
  ) => {
    setEditorState((prev) => {
      const nextSteps = prev.steps.map((step, idx) =>
        idx === index ? { ...step, [field]: value } : step,
      );
      return { ...prev, steps: nextSteps };
    });
  };

  const handleRemoveStep = (index: number) => {
    setEditorState((prev) => ({
      ...prev,
      steps: prev.steps.filter((_, idx) => idx !== index),
    }));
  };

  const handleSaveCollection = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!currentUser || isSaving) {
      return;
    }

    setIsSaving(true);
    setEditorError(null);
    try {
      const res = await appContainer.collectionService.saveCollectionAsync(
        currentUser,
        {
          id: editorState.id,
          title: editorState.title,
          slug: editorState.slug,
          summary: editorState.summary,
          editorialIntro: editorState.editorialIntro,
          kind: editorState.kind,
          status: editorState.status,
          coverImageKey: editorState.coverImageKey,
          isFeatured: editorState.isFeatured,
          ageGroupIds: editorState.ageGroupIds,
          items: editorState.steps.map((step) => ({
            contentId: step.contentId,
            sectionTitle: step.sectionTitle || null,
            stepNote: step.stepNote || null,
          })),
        },
      );

      if (!res.ok) {
        setEditorError(mapErrorCodeToMessage(res.errorCode));
        return;
      }

      setEditorOpen(false);
      setFeedback({
        type: 'success',
        text: t('admin.collections.feedback.saved'),
      });
      window.dispatchEvent(new CustomEvent('meraj:collections-changed'));
      await loadData();
    } finally {
      setIsSaving(false);
    }
  };

  const handleQuickPublish = async (entry: AdminCollectionListEntry) => {
    if (!currentUser || isSaving) {
      return;
    }
    setIsSaving(true);
    try {
      const detailRes = await appContainer.collectionService.getAdminCollectionDetailAsync(
        currentUser,
        entry.collection.id,
      );
      if (!detailRes.ok) {
        setFeedback({
          type: 'error',
          text: t('admin.collections.error.COLLECTION_NOT_FOUND'),
        });
        return;
      }
      const { collection, steps } = detailRes.data;
      const res = await appContainer.collectionService.saveCollectionAsync(currentUser, {
        id: collection.id,
        title: collection.title,
        slug: collection.slug,
        summary: collection.summary,
        editorialIntro: collection.editorialIntro,
        kind: collection.kind,
        status: ContentStatus.Published,
        coverImageKey: collection.coverImageKey,
        isFeatured: collection.isFeatured,
        ageGroupIds: collection.ageGroupIds,
        items: steps.map((step) => ({
          contentId: step.item.contentId,
          sectionTitle: step.item.sectionTitle,
          stepNote: step.item.stepNote,
        })),
      });
      if (!res.ok) {
        setFeedback({
          type: 'error',
          text: mapErrorCodeToMessage(res.errorCode),
        });
        return;
      }
      setFeedback({
        type: 'success',
        text: t('admin.collections.feedback.published'),
      });
      window.dispatchEvent(new CustomEvent('meraj:collections-changed'));
      await loadData();
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!currentUser || !deleteTarget || isDeleting) {
      return;
    }
    setIsDeleting(true);
    try {
      const res = await appContainer.collectionService.deleteCollectionAsync(
        currentUser,
        deleteTarget.collection.id,
      );
      if (res.ok) {
        setFeedback({
          type: 'success',
          text: t('admin.collections.feedback.deleted'),
        });
        setDeleteTarget(null);
        window.dispatchEvent(new CustomEvent('meraj:collections-changed'));
        await loadData();
      }
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <AdminLayout currentRoute={currentRoute}>
      <div className="space-y-6">
        {/* Page Header */}
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-lg sm:text-2xl font-bold text-[var(--color-text)] flex items-center gap-2">
              <Layers className="w-5 h-5 text-[var(--color-primary)] shrink-0" aria-hidden="true" />
              <span>{t('admin.collections.title')}</span>
            </h1>
            <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed max-w-2xl">
              {t('admin.collections.subtitle')}
            </p>
          </div>

          {!editorOpen && (
            <Button
              variant="primary"
              size="md"
              onClick={handleOpenCreate}
              startIcon={<Plus className="w-4 h-4" />}
            >
              {t('admin.collections.newButton')}
            </Button>
          )}
        </div>

        {feedback && (
          <Alert
            variant={feedback.type === 'success' ? 'success' : 'error'}
            message={feedback.text}
            onDismiss={() => setFeedback(null)}
          />
        )}

        {/* Editor View (Metadata + Interactive Step Builder) */}
        {editorOpen ? (
          <form
            onSubmit={handleSaveCollection}
            className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-6"
          >
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-[var(--color-border)]">
              <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)]">
                {editorState.id
                  ? t('admin.collections.editor.editTitle')
                  : t('admin.collections.editor.createTitle')}
              </h2>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setEditorOpen(false)}
                startIcon={<X className="w-4 h-4" />}
              >
                {t('admin.collections.cancelButton')}
              </Button>
            </div>

            {editorError && (
              <Alert
                variant="error"
                message={editorError}
                onDismiss={() => setEditorError(null)}
              />
            )}

            {/* Section 1: Metadata */}
            <div className="space-y-4">
              <h3 className="text-sm font-bold text-[var(--color-text)]">
                {t('admin.collections.editor.metadataSection')}
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="col-title"
                    className="block text-xs font-semibold text-[var(--color-text)]"
                  >
                    {t('admin.collections.editor.titleLabel')} *
                  </label>
                  <input
                    id="col-title"
                    type="text"
                    maxLength={200}
                    required
                    value={editorState.title}
                    onChange={(e) =>
                      setEditorState((prev) => ({
                        ...prev,
                        title: e.target.value,
                      }))
                    }
                    placeholder={t('admin.collections.editor.titlePlaceholder')}
                    className="w-full min-h-[42px] px-3 text-sm bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] rounded-[var(--radius-control)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="col-slug"
                    className="block text-xs font-semibold text-[var(--color-text)]"
                  >
                    {t('admin.collections.editor.slugLabel')}
                  </label>
                  <input
                    id="col-slug"
                    type="text"
                    maxLength={220}
                    value={editorState.slug}
                    onChange={(e) =>
                      setEditorState((prev) => ({
                        ...prev,
                        slug: e.target.value,
                      }))
                    }
                    placeholder={t('admin.collections.editor.slugPlaceholder')}
                    className="w-full min-h-[42px] px-3 text-sm bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] rounded-[var(--radius-control)]"
                  />
                  <p className="text-xs text-[var(--color-muted)]">
                    {t('admin.collections.editor.slugHint')}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="col-kind"
                    className="block text-xs font-semibold text-[var(--color-text)]"
                  >
                    {t('admin.collections.editor.kindLabel')}
                  </label>
                  <select
                    id="col-kind"
                    value={editorState.kind}
                    onChange={(e) =>
                      setEditorState((prev) => ({
                        ...prev,
                        kind: e.target.value as CollectionKind,
                      }))
                    }
                    className="w-full min-h-[42px] px-3 text-sm bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] rounded-[var(--radius-control)]"
                  >
                    {COLLECTION_KINDS.map((kind) => (
                      <option key={kind} value={kind}>
                        {t(`collections.kind.${kind}` as ResourceKey)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="col-status"
                    className="block text-xs font-semibold text-[var(--color-text)]"
                  >
                    {t('admin.collections.editor.statusLabel')}
                  </label>
                  <select
                    id="col-status"
                    value={editorState.status}
                    onChange={(e) =>
                      setEditorState((prev) => ({
                        ...prev,
                        status: Number(e.target.value) as CollectionStatus,
                      }))
                    }
                    className="w-full min-h-[42px] px-3 text-sm bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] rounded-[var(--radius-control)]"
                  >
                    <option value={ContentStatus.Draft}>
                      {t('collections.status.1')}
                    </option>
                    <option value={ContentStatus.Published}>
                      {t('collections.status.2')}
                    </option>
                    <option value={ContentStatus.Archived}>
                      {t('collections.status.3')}
                    </option>
                  </select>
                  <p className="text-xs text-[var(--color-muted)]">
                    {t('admin.collections.editor.statusPublishHint')}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="col-summary"
                  className="block text-xs font-semibold text-[var(--color-text)]"
                >
                  {t('admin.collections.editor.summaryLabel')}
                </label>
                <textarea
                  id="col-summary"
                  rows={3}
                  maxLength={600}
                  value={editorState.summary}
                  onChange={(e) =>
                    setEditorState((prev) => ({
                      ...prev,
                      summary: e.target.value,
                    }))
                  }
                  placeholder={t('admin.collections.editor.summaryPlaceholder')}
                  className="w-full p-3 text-sm bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] rounded-[var(--radius-control)]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="col-intro"
                  className="block text-xs font-semibold text-[var(--color-text)]"
                >
                  {t('admin.collections.editor.introLabel')}
                </label>
                <textarea
                  id="col-intro"
                  rows={4}
                  value={editorState.editorialIntro}
                  onChange={(e) =>
                    setEditorState((prev) => ({
                      ...prev,
                      editorialIntro: e.target.value,
                    }))
                  }
                  placeholder={t('admin.collections.editor.introPlaceholder')}
                  className="w-full p-3 text-sm bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] rounded-[var(--radius-control)]"
                />
                <p className="text-xs text-[var(--color-muted)]">
                  {t('admin.collections.editor.introHint')}
                </p>
              </div>

              {/* Cover Upload & Age Groups & Featured */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-[var(--color-text)]">
                    {t('admin.collections.editor.coverLabel')}
                  </span>

                  <div className="flex items-center gap-3">
                    {coverPreviewUrl ? (
                      <img
                        src={coverPreviewUrl}
                        alt={editorState.title || 'cover'}
                        referrerPolicy="no-referrer"
                        className="w-24 h-16 object-cover rounded-[var(--radius-control)] border border-[var(--color-border)]"
                      />
                    ) : (
                      <div className="w-24 h-16 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] flex items-center justify-center">
                        <ImageIcon className="w-5 h-5 text-[var(--color-muted)]" aria-hidden="true" />
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-medium rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text)] hover:bg-[var(--color-surface-alt)] cursor-pointer">
                        <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>
                          {isUploadingCover
                            ? t('admin.collections.editor.coverUploading')
                            : t('admin.collections.editor.coverUploadButton')}
                        </span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          disabled={isUploadingCover}
                          onChange={(e) => void handleCoverUpload(e)}
                          className="sr-only"
                        />
                      </label>

                      {editorState.coverImageKey && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setEditorState((prev) => ({
                              ...prev,
                              coverImageKey: null,
                            }))
                          }
                        >
                          {t('admin.collections.editor.coverRemoveButton')}
                        </Button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <span className="block text-xs font-semibold text-[var(--color-text)]">
                    {t('admin.collections.editor.ageGroupsLabel')}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {ageGroups.map((ag) => {
                      const checked = editorState.ageGroupIds.includes(ag.id);
                      return (
                        <label
                          key={ag.id}
                          className={`inline-flex items-center gap-2 min-h-[38px] px-3 py-1.5 text-xs rounded-[var(--radius-control)] border cursor-pointer transition-colors ${
                            checked
                              ? 'bg-[var(--color-surface-alt)] border-[var(--color-primary)] text-[var(--color-text)] font-semibold'
                              : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-muted)]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleAgeGroup(ag.id)}
                            className="accent-[var(--color-primary)]"
                          />
                          <span>{ag.name}</span>
                        </label>
                      );
                    })}
                  </div>
                  <p className="text-xs text-[var(--color-muted)]">
                    {t('admin.collections.editor.ageGroupsHint')}
                  </p>

                  <label className="inline-flex items-center gap-2 pt-1 text-xs sm:text-sm font-medium text-[var(--color-text)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editorState.isFeatured}
                      onChange={(e) =>
                        setEditorState((prev) => ({
                          ...prev,
                          isFeatured: e.target.checked,
                        }))
                      }
                      className="accent-[var(--color-primary)]"
                    />
                    <span>{t('admin.collections.editor.featuredLabel')}</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Section 2: Interactive Step Builder */}
            <div className="pt-5 border-t border-[var(--color-border)] space-y-4">
              <div className="space-y-1">
                <h3 className="text-sm sm:text-base font-bold text-[var(--color-text)] tabular-nums-strict">
                  {t('admin.collections.editor.stepsSection', {
                    count: formatNumber(editorState.steps.length),
                  })}
                </h3>
                <p className="text-xs text-[var(--color-muted)]">
                  {t('admin.collections.editor.stepsHint')}
                </p>
              </div>

              {/* Content Search Picker */}
              <div className="p-4 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] space-y-3">
                <label
                  htmlFor="step-content-search"
                  className="block text-xs font-semibold text-[var(--color-text)]"
                >
                  {t('admin.collections.editor.searchContentLabel')}
                </label>
                <div className="relative">
                  <Search
                    className="w-4 h-4 text-[var(--color-muted)] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="step-content-search"
                    type="text"
                    value={contentSearchQuery}
                    onChange={(e) => setContentSearchQuery(e.target.value)}
                    placeholder={t(
                      'admin.collections.editor.searchContentPlaceholder',
                    )}
                    className="w-full min-h-[40px] ps-9 pe-3 text-sm bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] rounded-[var(--radius-control)]"
                  />
                </div>

                {filteredContentMatches.length === 0 ? (
                  <p className="text-xs text-[var(--color-muted)] py-1">
                    {t('admin.collections.editor.noContentMatches')}
                  </p>
                ) : (
                  <ul className="divide-y divide-[var(--color-border)] bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-control)] max-h-60 overflow-y-auto">
                    {filteredContentMatches.map((content) => {
                      const alreadyAdded = selectedContentIds.has(content.id);
                      const formatKey =
                        `content.format.${content.format}` as ResourceKey;
                      const statusKey =
                        `collections.status.${content.status}` as ResourceKey;
                      return (
                        <li
                          key={content.id}
                          className="px-3 py-2.5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-medium text-[var(--color-text)] truncate">
                              {content.title}
                            </p>
                            <p className="text-xs text-[var(--color-muted)]">
                              {t(formatKey)} · {t(statusKey)}
                            </p>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant={alreadyAdded ? 'ghost' : 'secondary'}
                            disabled={alreadyAdded}
                            onClick={() => handleAddStep(content)}
                            startIcon={
                              alreadyAdded ? undefined : (
                                <Plus className="w-3.5 h-3.5" />
                              )
                            }
                          >
                            {alreadyAdded
                              ? t('admin.collections.editor.alreadyAdded')
                              : t('admin.collections.editor.addStepButton')}
                          </Button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* Ordered Steps List */}
              {editorState.steps.length === 0 ? (
                <div className="p-6 text-center rounded-[var(--radius-control)] border border-dashed border-[var(--color-border-strong)] text-xs sm:text-sm text-[var(--color-muted)]">
                  {t('admin.collections.editor.emptySteps')}
                </div>
              ) : (
                <ol className="space-y-3">
                  {editorState.steps.map((step, index) => {
                    const formatKey =
                      `content.format.${step.format}` as ResourceKey;
                    const statusKey =
                      `collections.status.${step.status}` as ResourceKey;
                    return (
                      <li
                        key={step.contentId}
                        className="p-4 rounded-[var(--radius-control)] bg-[var(--color-surface)] border border-[var(--color-border)] space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0 flex items-center gap-2.5">
                            <span className="shrink-0 w-7 h-7 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] inline-flex items-center justify-center text-xs font-bold text-[var(--color-text)] tabular-nums-strict">
                              {formatNumber(index + 1)}
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-[var(--color-text)] truncate">
                                {step.title}
                              </p>
                              <p className="text-xs text-[var(--color-muted)]">
                                {t(formatKey)} · {t(statusKey)}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={index === 0}
                              aria-label={t('admin.collections.editor.moveUp')}
                              onClick={() => handleMoveStep(index, -1)}
                              className="w-9 h-9 rounded-[var(--radius-control)] border border-[var(--color-border)] inline-flex items-center justify-center text-[var(--color-text)] hover:bg-[var(--color-surface-alt)] disabled:opacity-40"
                            >
                              <ArrowUp className="w-4 h-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={index === editorState.steps.length - 1}
                              aria-label={t('admin.collections.editor.moveDown')}
                              onClick={() => handleMoveStep(index, 1)}
                              className="w-9 h-9 rounded-[var(--radius-control)] border border-[var(--color-border)] inline-flex items-center justify-center text-[var(--color-text)] hover:bg-[var(--color-surface-alt)] disabled:opacity-40"
                            >
                              <ArrowDown className="w-4 h-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              aria-label={t(
                                'admin.collections.editor.removeStep',
                              )}
                              onClick={() => handleRemoveStep(index)}
                              className="w-9 h-9 rounded-[var(--radius-control)] border border-[var(--color-border)] inline-flex items-center justify-center text-[var(--color-danger)] hover:bg-[var(--color-error-bg)]"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <input
                            type="text"
                            maxLength={160}
                            value={step.sectionTitle}
                            onChange={(e) =>
                              handleUpdateStepField(
                                index,
                                'sectionTitle',
                                e.target.value,
                              )
                            }
                            placeholder={t(
                              'admin.collections.editor.sectionTitlePlaceholder',
                            )}
                            className="w-full min-h-[38px] px-3 text-xs sm:text-sm bg-[var(--color-surface-alt)] text-[var(--color-text)] border border-[var(--color-border)] rounded-[var(--radius-control)]"
                          />
                          <input
                            type="text"
                            maxLength={300}
                            value={step.stepNote}
                            onChange={(e) =>
                              handleUpdateStepField(
                                index,
                                'stepNote',
                                e.target.value,
                              )
                            }
                            placeholder={t(
                              'admin.collections.editor.stepNotePlaceholder',
                            )}
                            className="w-full min-h-[38px] px-3 text-xs sm:text-sm bg-[var(--color-surface-alt)] text-[var(--color-text)] border border-[var(--color-border)] rounded-[var(--radius-control)]"
                          />
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>

            {/* Save Footer */}
            <div className="pt-4 border-t border-[var(--color-border)] flex flex-wrap items-center justify-end gap-3">
              <Button
                type="button"
                variant="outline"
                size="md"
                onClick={() => setEditorOpen(false)}
              >
                {t('admin.collections.cancelButton')}
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="md"
                disabled={isSaving}
              >
                {isSaving
                  ? t('admin.collections.editor.savingButton')
                  : t('admin.collections.editor.saveButton')}
              </Button>
            </div>
          </form>
        ) : (
          /* List & Filters View */
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-5">
            {/* Filters */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="relative">
                <label htmlFor="admin-col-search" className="sr-only">
                  {t('admin.collections.filter.searchLabel')}
                </label>
                <Search
                  className="w-4 h-4 text-[var(--color-muted)] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="admin-col-search"
                  type="text"
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  placeholder={t('admin.collections.filter.searchPlaceholder')}
                  className="w-full min-h-[42px] ps-9 pe-3 text-sm bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] rounded-[var(--radius-control)]"
                />
              </div>

              <select
                value={kindFilter}
                onChange={(e) =>
                  setKindFilter(e.target.value as CollectionKind | 'all')
                }
                aria-label={t('admin.collections.col.kind')}
                className="w-full min-h-[42px] px-3 text-sm bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] rounded-[var(--radius-control)]"
              >
                <option value="all">
                  {t('admin.collections.filter.kindAll')}
                </option>
                {COLLECTION_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {t(`collections.kind.${kind}` as ResourceKey)}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(
                    e.target.value === 'all'
                      ? 'all'
                      : (Number(e.target.value) as CollectionStatus),
                  )
                }
                aria-label={t('admin.collections.col.status')}
                className="w-full min-h-[42px] px-3 text-sm bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] rounded-[var(--radius-control)]"
              >
                <option value="all">
                  {t('admin.collections.filter.statusAll')}
                </option>
                <option value={ContentStatus.Draft}>
                  {t('collections.status.1')}
                </option>
                <option value={ContentStatus.Published}>
                  {t('collections.status.2')}
                </option>
                <option value={ContentStatus.Archived}>
                  {t('collections.status.3')}
                </option>
              </select>
            </div>

            {isLoading ? (
              <p className="text-sm text-[var(--color-muted)] text-center py-8">
                {t('admin.collections.loading')}
              </p>
            ) : entries.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <p className="text-base font-semibold text-[var(--color-text)]">
                  {t('admin.collections.emptyTitle')}
                </p>
                <p className="text-xs sm:text-sm text-[var(--color-muted)] max-w-md mx-auto">
                  {t('admin.collections.emptyBody')}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-start border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[var(--color-border)] text-xs text-[var(--color-muted)]">
                      <th className="py-3 pe-3 font-semibold text-start">
                        {t('admin.collections.col.title')}
                      </th>
                      <th className="py-3 px-3 font-semibold text-start">
                        {t('admin.collections.col.kind')}
                      </th>
                      <th className="py-3 px-3 font-semibold text-start">
                        {t('admin.collections.col.status')}
                      </th>
                      <th className="py-3 px-3 font-semibold text-start">
                        {t('admin.collections.col.steps')}
                      </th>
                      <th className="py-3 px-3 font-semibold text-start">
                        {t('admin.collections.col.updatedAt')}
                      </th>
                      <th className="py-3 ps-3 font-semibold text-end">
                        {t('admin.collections.col.actions')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {entries.map((entry) => {
                      const { collection } = entry;
                      const kindKey =
                        `collections.kind.${collection.kind}` as ResourceKey;
                      const statusKey =
                        `collections.status.${collection.status}` as ResourceKey;
                      return (
                        <tr key={collection.id} className="align-middle">
                          <td className="py-3.5 pe-3">
                            <div className="space-y-0.5">
                              <p className="font-semibold text-[var(--color-text)]">
                                {collection.title}
                              </p>
                              <p className="text-xs text-[var(--color-muted)] font-mono">
                                {collection.slug}
                                {collection.isFeatured
                                  ? ` · ${t('collections.portal.featuredLabel')}`
                                  : ''}
                              </p>
                            </div>
                          </td>
                          <td className="py-3.5 px-3 text-xs sm:text-sm text-[var(--color-text)] whitespace-nowrap">
                            {t(kindKey)}
                          </td>
                          <td className="py-3.5 px-3 text-xs font-semibold whitespace-nowrap">
                            <span
                              className={
                                collection.status === ContentStatus.Published
                                  ? 'text-[var(--color-success-text)]'
                                  : 'text-[var(--color-muted)]'
                              }
                            >
                              {t(statusKey)}
                            </span>
                          </td>
                          <td className="py-3.5 px-3 text-xs text-[var(--color-muted)] whitespace-nowrap tabular-nums-strict">
                            {t('admin.collections.stepsSummary', {
                              published: formatNumber(entry.publishedItemCount),
                              total: formatNumber(entry.itemCount),
                            })}
                          </td>
                          <td className="py-3.5 px-3 text-xs text-[var(--color-muted)] whitespace-nowrap tabular-nums-strict">
                            {formatDate(collection.updatedAt)}
                          </td>
                          <td className="py-3.5 ps-3">
                            <div className="flex items-center justify-end gap-1.5">
                              {collection.status !== ContentStatus.Published && (
                                <Button
                                  variant="primary"
                                  size="sm"
                                  disabled={isSaving}
                                  onClick={() => void handleQuickPublish(entry)}
                                >
                                  {t('admin.collections.quickPublishButton')}
                                </Button>
                              )}

                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  void handleOpenEdit(collection.id)
                                }
                                startIcon={<Pencil className="w-3.5 h-3.5" />}
                              >
                                {t('admin.collections.editButton')}
                              </Button>

                              {collection.status ===
                                ContentStatus.Published && (
                                <a
                                  href={`#/collections/${encodeURIComponent(collection.slug)}`}
                                  className="inline-flex items-center justify-center w-9 h-9 rounded-[var(--radius-control)] border border-[var(--color-border)] text-[var(--color-text)] hover:bg-[var(--color-surface-alt)]"
                                  aria-label={t(
                                    'admin.collections.viewPublicButton',
                                  )}
                                  title={t(
                                    'admin.collections.viewPublicButton',
                                  )}
                                >
                                  <ExternalLink
                                    className="w-4 h-4"
                                    aria-hidden="true"
                                  />
                                </a>
                              )}

                              <button
                                type="button"
                                onClick={() => setDeleteTarget(entry)}
                                aria-label={t('admin.collections.deleteButton')}
                                className="inline-flex items-center justify-center w-9 h-9 rounded-[var(--radius-control)] border border-[var(--color-border)] text-[var(--color-danger)] hover:bg-[var(--color-error-bg)]"
                              >
                                <Trash2 className="w-4 h-4" aria-hidden="true" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Delete Confirmation Modal */}
        <Modal
          open={deleteTarget !== null}
          onClose={() => setDeleteTarget(null)}
          title={t('admin.collections.confirmDeleteTitle')}
        >
          <div className="space-y-5">
            <p className="text-sm text-[var(--color-text)] leading-relaxed">
              {deleteTarget
                ? t('admin.collections.confirmDeleteBody', {
                    title: deleteTarget.collection.title,
                  })
                : ''}
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setDeleteTarget(null)}
              >
                {t('admin.collections.cancelButton')}
              </Button>
              <Button
                variant="danger"
                size="sm"
                disabled={isDeleting}
                onClick={() => void handleConfirmDelete()}
              >
                {t('admin.collections.confirmDeleteAction')}
              </Button>
            </div>
          </div>
        </Modal>
      </div>
    </AdminLayout>
  );
}

export default AdminCollectionsPage;
