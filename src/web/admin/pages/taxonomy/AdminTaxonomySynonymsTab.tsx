import { BookOpenText, Edit3, Plus, Power, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { SearchSynonymGroup } from '../../../../core/domain/searchEnhancements';
import { parseSynonymTermsInput } from '../../../../core/services/searchSynonymService';
import { useAuth } from '../../../auth/AuthContext';
import { Alert, Button, FormField, Modal, Tag } from '../../../components/ui';
import type { ResourceKey } from '../../../resources/fa';
import { toPersianDigits } from '../../../resources/formatters';
import { t } from '../../../resources/i18n';
import { appContainer } from '../../../services/appContainer';

export interface AdminTaxonomySynonymsTabProps {
  onCountChange?: (count: number) => void;
}

export default function AdminTaxonomySynonymsTab({
  onCountChange,
}: AdminTaxonomySynonymsTabProps) {
  const { currentUser } = useAuth();
  const [groups, setGroups] = useState<SearchSynonymGroup[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [newTermsText, setNewTermsText] = useState<string>('');
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  const [editModal, setEditModal] = useState<{
    id: number;
    termsText: string;
    enabled: boolean;
  } | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<SearchSynonymGroup | null>(null);

  const loadSynonyms = useCallback(async () => {
    setIsLoading(true);
    try {
      await appContainer.ensureInitializedAtStartup();
      const res = await appContainer.searchSynonymService.listAdminSynonymGroupsAsync(
        currentUser,
      );
      if (res.ok && res.data) {
        setGroups(res.data);
        onCountChange?.(res.data.length);
      } else {
        setFeedback({
          variant: 'error',
          message: t((res.messageKey ?? 'admin.taxonomy.synonyms.error.notFound') as ResourceKey),
        });
      }
    } finally {
      setIsLoading(false);
    }
  }, [currentUser, onCountChange]);

  useEffect(() => {
    void loadSynonyms();
  }, [loadSynonyms]);

  const handleCreateGroup = async (event: FormEvent) => {
    event.preventDefault();
    const parsedTerms = parseSynonymTermsInput(newTermsText);
    if (parsedTerms.length < 2) {
      setFeedback({
        variant: 'error',
        message: t('admin.taxonomy.synonyms.error.minTwoTerms'),
      });
      return;
    }

    setIsSaving(true);
    setFeedback(null);
    try {
      const res = await appContainer.searchSynonymService.createSynonymGroupAsync(currentUser, {
        terms: parsedTerms,
        enabled: true,
      });
      if (!res.ok || !res.data) {
        setFeedback({
          variant: 'error',
          message: t(
            (res.messageKey ?? 'admin.taxonomy.synonyms.error.minTwoTerms') as ResourceKey,
          ),
        });
        return;
      }
      setNewTermsText('');
      setFeedback({
        variant: 'success',
        message: t('admin.taxonomy.synonyms.feedback.created'),
      });
      await loadSynonyms();
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveEdit = async (event: FormEvent) => {
    event.preventDefault();
    if (!editModal) return;

    const parsedTerms = parseSynonymTermsInput(editModal.termsText);
    if (parsedTerms.length < 2) {
      setFeedback({
        variant: 'error',
        message: t('admin.taxonomy.synonyms.error.minTwoTerms'),
      });
      return;
    }

    setIsSaving(true);
    setFeedback(null);
    try {
      const res = await appContainer.searchSynonymService.updateSynonymGroupAsync(
        currentUser,
        editModal.id,
        {
          terms: parsedTerms,
          enabled: editModal.enabled,
        },
      );
      if (!res.ok) {
        setFeedback({
          variant: 'error',
          message: t(
            (res.messageKey ?? 'admin.taxonomy.synonyms.error.notFound') as ResourceKey,
          ),
        });
        return;
      }
      setEditModal(null);
      setFeedback({
        variant: 'success',
        message: t('admin.taxonomy.synonyms.feedback.updated'),
      });
      await loadSynonyms();
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleEnabled = async (group: SearchSynonymGroup) => {
    setIsSaving(true);
    setFeedback(null);
    try {
      const res = await appContainer.searchSynonymService.toggleSynonymGroupAsync(
        currentUser,
        group.id,
        !group.enabled,
      );
      if (!res.ok) {
        setFeedback({
          variant: 'error',
          message: t(
            (res.messageKey ?? 'admin.taxonomy.synonyms.error.notFound') as ResourceKey,
          ),
        });
        return;
      }
      setFeedback({
        variant: 'success',
        message: t('admin.taxonomy.synonyms.feedback.toggled'),
      });
      await loadSynonyms();
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsSaving(true);
    setFeedback(null);
    try {
      const res = await appContainer.searchSynonymService.deleteSynonymGroupAsync(
        currentUser,
        deleteTarget.id,
      );
      if (!res.ok) {
        setFeedback({
          variant: 'error',
          message: t(
            (res.messageKey ?? 'admin.taxonomy.synonyms.error.notFound') as ResourceKey,
          ),
        });
        setDeleteTarget(null);
        return;
      }
      setDeleteTarget(null);
      setFeedback({
        variant: 'success',
        message: t('admin.taxonomy.synonyms.feedback.deleted'),
      });
      await loadSynonyms();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="space-y-4">
      {feedback && (
        <Alert
          variant={feedback.variant}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      )}

      {/* Header & Create Form */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)] flex items-center gap-2">
            <BookOpenText
              className="w-5 h-5 text-[var(--color-primary)] shrink-0"
              aria-hidden="true"
            />
            <span>{t('admin.taxonomy.synonyms.title')}</span>
          </h2>
          <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
            {t('admin.taxonomy.synonyms.subtitle')}
          </p>
        </div>

        <form onSubmit={handleCreateGroup} className="flex flex-col sm:flex-row sm:items-end gap-3">
          <div className="flex-1 min-w-0">
            <FormField
              id="new-synonym-terms"
              label={t('admin.taxonomy.synonyms.termsLabel')}
              value={newTermsText}
              onChange={setNewTermsText}
              placeholder={t('admin.taxonomy.synonyms.termsPlaceholder')}
              hint={t('admin.taxonomy.synonyms.termsHint')}
            />
          </div>
          <Button
            type="submit"
            variant="primary"
            disabled={isSaving || !newTermsText.trim()}
            startIcon={<Plus className="w-4 h-4" />}
            className="min-h-[42px] whitespace-nowrap shrink-0 sm:mb-[22px]"
          >
            {t('admin.taxonomy.synonyms.addButton')}
          </Button>
        </form>
      </div>

      {/* Synonym Groups List */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-3">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--color-border)]">
          <h3 className="text-sm sm:text-base font-bold text-[var(--color-text)] tabular-nums-strict">
            {t('admin.taxonomy.synonyms.listHeading', {
              count: toPersianDigits(groups.length),
            })}
          </h3>
        </div>

        {isLoading ? (
          <p className="py-6 text-center text-sm text-[var(--color-muted)]">
            {t('admin.taxonomy.synonyms.loading')}
          </p>
        ) : groups.length === 0 ? (
          <p className="py-6 text-center text-sm text-[var(--color-muted)]">
            {t('admin.taxonomy.synonyms.empty')}
          </p>
        ) : (
          <ul className="space-y-2.5">
            {groups.map((group) => (
              <li
                key={group.id}
                className={`rounded-[var(--radius-control)] border border-[var(--color-border)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  group.enabled ? 'bg-[var(--color-surface)]' : 'bg-[var(--color-surface-alt)] opacity-75'
                }`}
              >
                <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {group.terms.map((term) => (
                      <Tag key={term} label={term} variant={group.enabled ? 'accent' : 'neutral'} />
                    ))}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-[var(--color-muted)]">
                    <Tag
                      label={
                        group.enabled
                          ? t('admin.taxonomy.common.active')
                          : t('admin.taxonomy.common.inactive')
                      }
                      variant={group.enabled ? 'success' : 'warning'}
                    />
                    <span className="tabular-nums-strict">
                      {t('admin.taxonomy.synonyms.termsCountBadge', {
                        count: toPersianDigits(group.terms.length),
                      })}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    startIcon={<Edit3 className="w-3.5 h-3.5" />}
                    onClick={() =>
                      setEditModal({
                        id: group.id,
                        termsText: group.terms.join('، '),
                        enabled: group.enabled,
                      })
                    }
                  >
                    {t('admin.taxonomy.common.edit')}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isSaving}
                    startIcon={<Power className="w-3.5 h-3.5" />}
                    onClick={() => void handleToggleEnabled(group)}
                  >
                    {group.enabled
                      ? t('admin.taxonomy.topics.deactivateAction')
                      : t('admin.taxonomy.topics.activateAction')}
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    disabled={isSaving}
                    startIcon={<Trash2 className="w-3.5 h-3.5" />}
                    onClick={() => setDeleteTarget(group)}
                  >
                    {t('admin.taxonomy.common.delete')}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Edit Synonym Group Modal */}
      <Modal
        open={editModal !== null}
        onClose={() => setEditModal(null)}
        title={t('admin.taxonomy.synonyms.editTitle')}
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setEditModal(null)}>
              {t('admin.taxonomy.common.cancel')}
            </Button>
            <Button
              type="submit"
              form="edit-synonym-group-form"
              variant="primary"
              disabled={isSaving}
            >
              {t('admin.taxonomy.common.save')}
            </Button>
          </div>
        }
      >
        {editModal && (
          <form id="edit-synonym-group-form" onSubmit={handleSaveEdit} className="space-y-4">
            <FormField
              id="edit-synonym-terms"
              label={t('admin.taxonomy.synonyms.termsLabel')}
              value={editModal.termsText}
              onChange={(value) => setEditModal((prev) => (prev ? { ...prev, termsText: value } : null))}
              placeholder={t('admin.taxonomy.synonyms.termsPlaceholder')}
              hint={t('admin.taxonomy.synonyms.termsHint')}
            />
            <label className="inline-flex items-center gap-2 text-sm text-[var(--color-text)] cursor-pointer">
              <input
                type="checkbox"
                checked={editModal.enabled}
                onChange={(e) =>
                  setEditModal((prev) => (prev ? { ...prev, enabled: e.target.checked } : null))
                }
                className="w-4 h-4 accent-[var(--color-primary)]"
              />
              <span>{t('admin.taxonomy.synonyms.enabledLabel')}</span>
            </label>
          </form>
        )}
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title={t('admin.taxonomy.synonyms.deleteTitle')}
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)}>
              {t('admin.taxonomy.common.cancel')}
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={isSaving}
              onClick={() => void handleConfirmDelete()}
            >
              {t('admin.taxonomy.common.delete')}
            </Button>
          </div>
        }
      >
        {deleteTarget && (
          <p className="text-sm text-[var(--color-text)] leading-relaxed">
            {t('admin.taxonomy.synonyms.deleteConfirm', {
              terms: deleteTarget.terms.join('، '),
            })}
          </p>
        )}
      </Modal>
    </section>
  );
}
