import { Suspense, lazy } from 'react';
import { Archive } from 'lucide-react';
import { Alert, Button, FormField, Modal } from '../../../components/ui';
import { t } from '../../../resources/i18n';
import type { ContentFormModalsProps } from './types';

const LazyContentRevisionHistoryModal = lazy(
  () => import('../../components/ContentRevisionHistoryModal'),
);

export function ContentFormModals({
  editingId,
  title,
  slug,
  linkModalOpen,
  onCloseLinkModal,
  linkUrlInput,
  onLinkUrlInputChange,
  linkTextInput,
  onLinkTextInputChange,
  linkModalError,
  onInsertSafeLink,
  archiveModalOpen,
  onCloseArchiveModal,
  isArchiving,
  onConfirmArchive,
  revisionHistoryOpen,
  onCloseRevisionHistory,
  onRolledBack,
}: ContentFormModalsProps) {
  return (
    <>
      {/* Insert Safe Link Modal */}
      <Modal
        open={linkModalOpen}
        onClose={onCloseLinkModal}
        title={t('admin.content.editor.btnLink')}
        footer={
          <>
            <Button variant="ghost" onClick={onCloseLinkModal}>
              {t('admin.content.common.cancel')}
            </Button>
            <Button variant="primary" onClick={onInsertSafeLink}>
              {t('admin.content.editor.linkInsertSubmit')}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {linkModalError && <Alert variant="error" message={linkModalError} />}
          <FormField
            id="editor-link-url"
            label={t('admin.content.editor.linkUrlLabel')}
            value={linkUrlInput}
            onChange={onLinkUrlInputChange}
            placeholder={t('admin.content.sources.urlPlaceholder')}
            required
          />
          <FormField
            id="editor-link-text"
            label={t('admin.content.editor.linkTextLabel')}
            value={linkTextInput}
            onChange={onLinkTextInputChange}
            placeholder={t('admin.content.editor.linkDefaultText')}
          />
        </div>
      </Modal>

      {/* Safe Archive Confirmation Modal */}
      <Modal
        open={archiveModalOpen}
        onClose={onCloseArchiveModal}
        title={t('admin.content.list.archiveConfirmTitle')}
        footer={
          <>
            <Button
              variant="ghost"
              disabled={isArchiving}
              onClick={onCloseArchiveModal}
            >
              {t('admin.content.common.cancel')}
            </Button>
            <Button
              variant="danger"
              disabled={isArchiving}
              onClick={() => void onConfirmArchive()}
              startIcon={<Archive className="w-4 h-4" />}
            >
              {t('admin.content.list.archiveConfirmSubmit')}
            </Button>
          </>
        }
      >
        <p className="text-sm text-[var(--color-text)] leading-relaxed">
          {t('admin.content.list.archiveConfirmBody', { title: title || slug })}
        </p>
      </Modal>

      {/* Lazy-loaded Revision History & Diff Modal (Stage 36) */}
      <Suspense fallback={null}>
        {revisionHistoryOpen && editingId !== undefined && (
          <LazyContentRevisionHistoryModal
            open={revisionHistoryOpen}
            contentId={editingId}
            contentTitle={title || slug || String(editingId)}
            onClose={onCloseRevisionHistory}
            onRolledBack={onRolledBack}
          />
        )}
      </Suspense>
    </>
  );
}

export default ContentFormModals;
