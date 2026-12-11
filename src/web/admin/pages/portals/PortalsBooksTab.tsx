import {
  BookOpen,
  Edit3,
  ExternalLink,
  Plus,
  Search,
  Settings,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ContentStatus } from '../../../../core/domain/content';
import {
  BOOK_AUTHOR_MAX_LENGTH,
  BOOK_KEY_EXCERPTS_MAX_LENGTH,
  BOOK_STUDIO_NOTE_MAX_LENGTH,
  type AdminBookListItem,
} from '../../../../core/domain/portals';
import { useAuth } from '../../../auth/AuthContext';
import {
  Alert,
  Button,
  FormField,
  Modal,
  Table,
  Tag,
  type TableColumn,
} from '../../../components/ui';
import type { ResourceKey } from '../../../resources/fa';
import { toPersianDigits } from '../../../resources/formatters';
import { t } from '../../../resources/i18n';
import { navigateToHash } from '../../../router/HashRouter';
import { appContainer } from '../../../services/appContainer';
import { getContentStatusVariant, type PortalsTabSharedProps } from './types';

export function PortalsBooksTab({ currentRoute, onFeedback }: PortalsTabSharedProps) {
  const { currentUser, isBooksEnabled } = useAuth();
  const [bookSearchQuery, setBookSearchQuery] = useState('');
  const [books, setBooks] = useState<AdminBookListItem[]>([]);
  const [isLoadingBooks, setIsLoadingBooks] = useState(true);

  // Quick edit Book modal state
  const [editingBookRow, setEditingBookRow] = useState<AdminBookListItem | null>(null);
  const [modalBookAuthor, setModalBookAuthor] = useState('');
  const [modalBookPublisher, setModalBookPublisher] = useState('');
  const [modalBookPublishYear, setModalBookPublishYear] = useState('');
  const [modalBookPages, setModalBookPages] = useState('');
  const [modalBookKeyExcerpts, setModalBookKeyExcerpts] = useState('');
  const [modalBookStudioNote, setModalBookStudioNote] = useState('');
  const [bookModalError, setBookModalError] = useState<string | null>(null);
  const [isSavingBookModal, setIsSavingBookModal] = useState(false);

  const isMountedRef = useRef(true);
  const loadRequestIdRef = useRef(0);

  const loadBooks = useCallback(async () => {
    const requestId = ++loadRequestIdRef.current;
    setIsLoadingBooks(true);
    try {
      const res = await appContainer.bookPortalService.listAdminBooksAsync(
        currentUser,
        bookSearchQuery,
      );
      if (!isMountedRef.current || requestId !== loadRequestIdRef.current) {
        return;
      }
      if (res.ok && res.data) {
        setBooks(res.data);
      } else {
        setBooks([]);
        if (res.messageKey) {
          onFeedback({
            variant: 'error',
            message: t(res.messageKey as ResourceKey),
          });
        }
      }
    } finally {
      if (isMountedRef.current && requestId === loadRequestIdRef.current) {
        setIsLoadingBooks(false);
      }
    }
  }, [currentUser, bookSearchQuery, onFeedback]);

  useEffect(() => {
    isMountedRef.current = true;
    void loadBooks();
    return () => {
      isMountedRef.current = false;
    };
  }, [loadBooks]);

  const openQuickEditBookModal = (row: AdminBookListItem) => {
    setEditingBookRow(row);
    setModalBookAuthor(row.bookInfo.author);
    setModalBookPublisher(row.bookInfo.publisher ?? '');
    setModalBookPublishYear(
      row.bookInfo.publishYear !== null ? String(row.bookInfo.publishYear) : '',
    );
    setModalBookPages(
      row.bookInfo.pages !== null ? String(row.bookInfo.pages) : '',
    );
    setModalBookKeyExcerpts(row.bookInfo.keyExcerpts ?? '');
    setModalBookStudioNote(row.bookInfo.studioNote ?? '');
    setBookModalError(null);
  };

  const handleSaveBookQuickEdit = async () => {
    if (!editingBookRow) return;
    setIsSavingBookModal(true);
    setBookModalError(null);
    try {
      const res = await appContainer.bookPortalService.upsertBookInfoAsync(
        currentUser,
        {
          contentId: editingBookRow.item.id,
          author: modalBookAuthor,
          publisher: modalBookPublisher,
          publishYear: modalBookPublishYear,
          pages: modalBookPages,
          keyExcerpts: modalBookKeyExcerpts,
          studioNote: modalBookStudioNote,
        },
        {
          sourceContext: 'portals',
          routePath: currentRoute,
        },
      );
      if (!isMountedRef.current) {
        return;
      }
      if (!res.ok) {
        setBookModalError(
          res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('admin.portals.book.error.authorRequired'),
        );
        return;
      }
      const savedTitle = editingBookRow.item.title;
      setEditingBookRow(null);
      await loadBooks();
      if (!isMountedRef.current) {
        return;
      }
      onFeedback({
        variant: 'success',
        message: t('admin.portals.books.feedback.bookInfoSaved', {
          title: savedTitle,
        }),
      });
    } finally {
      if (isMountedRef.current) {
        setIsSavingBookModal(false);
      }
    }
  };

  const bookColumns: TableColumn<AdminBookListItem>[] = [
    {
      key: 'title',
      header: t('admin.portals.books.col.title'),
      render: (row) => (
        <div className="space-y-1 min-w-[200px]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[var(--color-text)]">{row.item.title}</span>
            {row.item.isFeatured && (
              <Tag label={t('admin.portals.books.featuredBadge')} variant="primary" />
            )}
          </div>
          <p className="text-xs text-[var(--color-muted)]">
            {row.primaryTopicName ?? t('catalog.generalTopic')}
          </p>
        </div>
      ),
    },
    {
      key: 'authorAndPublisher',
      header: t('admin.portals.books.col.authorAndPublisher'),
      render: (row) => (
        <div className="space-y-1 text-xs sm:text-sm max-w-xs">
          <p className="font-semibold text-[var(--color-text)]">
            {row.bookInfo.author.trim().length > 0
              ? row.bookInfo.author
              : t('admin.portals.books.unsetValue')}
          </p>
          <p className="text-xs text-[var(--color-muted)]">
            {row.bookInfo.publisher ?? t('admin.portals.books.unsetValue')}
          </p>
        </div>
      ),
    },
    {
      key: 'yearAndPages',
      header: t('admin.portals.books.col.yearAndPages'),
      render: (row) => (
        <div className="space-y-1 text-xs tabular-nums-strict">
          <p className="font-medium text-[var(--color-text)]">
            {row.bookInfo.publishYear !== null
              ? t('admin.portals.books.yearLabel', {
                  year: toPersianDigits(row.bookInfo.publishYear),
                })
              : t('admin.portals.books.unsetValue')}
          </p>
          <p className="text-[var(--color-muted)]">
            {row.bookInfo.pages !== null
              ? t('admin.portals.books.pagesLabel', {
                  pages: toPersianDigits(row.bookInfo.pages),
                })
              : t('admin.portals.books.unsetValue')}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: t('admin.portals.books.col.status'),
      render: (row) => (
        <Tag
          label={t(`content.status.${row.item.status}` as ResourceKey)}
          variant={getContentStatusVariant(row.item.status)}
        />
      ),
    },
    {
      key: 'actions',
      header: t('admin.portals.books.col.actions'),
      render: (row) => (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => openQuickEditBookModal(row)}
            startIcon={<Edit3 className="w-3.5 h-3.5" />}
          >
            {t('admin.portals.books.quickEditAction')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => navigateToHash(`/admin/content/edit/${row.item.id}`)}
          >
            {t('admin.portals.books.editFullContentAction')}
          </Button>
          {row.item.status === ContentStatus.Published && isBooksEnabled && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                navigateToHash(`/books/${encodeURIComponent(row.item.slug)}`)
              }
              startIcon={<ExternalLink className="w-3.5 h-3.5" />}
            >
              {t('admin.portals.books.previewBookAction')}
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <div className="space-y-5">
        {/* Book Feature Flag Card */}
        <section className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs sm:text-sm font-semibold text-[var(--color-muted)]">
              {t('admin.portals.books.flagLabel')}
            </span>
            <Tag
              label={
                isBooksEnabled
                  ? t('admin.portals.books.flagEnabled')
                  : t('admin.portals.books.flagDisabled')
              }
              variant={isBooksEnabled ? 'success' : 'warning'}
            />
          </div>
          <p className="text-xs text-[var(--color-muted)] leading-relaxed">
            {t('admin.portals.books.infoNote')}
          </p>
          <div className="pt-1 flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigateToHash('/admin/settings')}
              startIcon={<Settings className="w-3.5 h-3.5" />}
            >
              {t('admin.portals.books.openSettings')}
            </Button>
          </div>
        </section>

        {/* Book Search Input */}
        <div className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <label htmlFor="admin-portals-books-search" className="sr-only">
            {t('admin.portals.books.searchLabel')}
          </label>
          <div className="relative max-w-md">
            <Search
              className="w-4 h-4 text-[var(--color-muted)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="admin-portals-books-search"
              type="search"
              value={bookSearchQuery}
              onChange={(e) => setBookSearchQuery(e.target.value)}
              placeholder={t('admin.portals.books.searchPlaceholder')}
              className="w-full min-h-[42px] pr-9 pl-3 py-2 text-xs sm:text-sm rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] text-[var(--color-text)] focus:outline-2 focus:outline-[var(--color-primary)]"
            />
          </div>
        </div>

        {/* Books Table */}
        {isLoadingBooks ? (
          <div className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)] p-8 text-center text-sm text-[var(--color-muted)]">
            {t('admin.portals.books.loading')}
          </div>
        ) : books.length === 0 ? (
          <div className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)] p-8 text-center space-y-3">
            <BookOpen className="w-10 h-10 text-[var(--color-muted)] mx-auto" aria-hidden="true" />
            <h2 className="text-base font-bold text-[var(--color-text)]">
              {t('admin.portals.books.emptyTitle')}
            </h2>
            <p className="text-xs sm:text-sm text-[var(--color-muted)] max-w-md mx-auto">
              {t('admin.portals.books.emptyBody')}
            </p>
            <Button
              variant="primary"
              size="sm"
              onClick={() => navigateToHash('/admin/content/new')}
              startIcon={<Plus className="w-4 h-4" />}
            >
              {t('admin.portals.books.addNewContentBook')}
            </Button>
          </div>
        ) : (
          <Table
            columns={bookColumns}
            rows={books}
            getRowKey={(row) => String(row.item.id)}
          />
        )}
      </div>

      {/* Quick Edit BookInfo Modal */}
      <Modal
        open={Boolean(editingBookRow)}
        onClose={() => {
          if (!isSavingBookModal) setEditingBookRow(null);
        }}
        title={
          editingBookRow
            ? t('admin.portals.books.modal.title', { title: editingBookRow.item.title })
            : ''
        }
        footer={
          <>
            <Button
              variant="ghost"
              disabled={isSavingBookModal}
              onClick={() => setEditingBookRow(null)}
            >
              {t('admin.portals.books.modal.cancel')}
            </Button>
            <Button
              variant="primary"
              disabled={isSavingBookModal}
              onClick={() => void handleSaveBookQuickEdit()}
            >
              {isSavingBookModal
                ? t('admin.portals.books.modal.saving')
                : t('admin.portals.books.modal.save')}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {bookModalError && <Alert variant="error" message={bookModalError} />}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <FormField
                id="modal-book-author"
                label={t('admin.content.book.authorLabel')}
                value={modalBookAuthor}
                onChange={setModalBookAuthor}
                placeholder={t('admin.content.book.authorPlaceholder')}
                required
              />
              <p
                className={`text-xs tabular-nums-strict ${
                  modalBookAuthor.trim().length > BOOK_AUTHOR_MAX_LENGTH
                    ? 'text-[var(--color-error-text)] font-semibold'
                    : 'text-[var(--color-muted)]'
                }`}
              >
                {t('admin.content.book.authorCounter', {
                  count: toPersianDigits(modalBookAuthor.trim().length),
                })}
              </p>
            </div>

            <FormField
              id="modal-book-publisher"
              label={t('admin.content.book.publisherLabel')}
              value={modalBookPublisher}
              onChange={setModalBookPublisher}
              placeholder={t('admin.content.book.publisherPlaceholder')}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              id="modal-book-year"
              label={t('admin.content.book.publishYearLabel')}
              value={modalBookPublishYear}
              onChange={setModalBookPublishYear}
              placeholder={t('admin.content.book.publishYearPlaceholder')}
            />
            <FormField
              id="modal-book-pages"
              label={t('admin.content.book.pagesLabel')}
              value={modalBookPages}
              onChange={setModalBookPages}
              placeholder={t('admin.content.book.pagesPlaceholder')}
            />
          </div>

          <div className="space-y-1">
            <FormField
              id="modal-book-excerpts"
              label={t('admin.content.book.keyExcerptsLabel')}
              kind="textarea"
              rows={3}
              value={modalBookKeyExcerpts}
              onChange={setModalBookKeyExcerpts}
              placeholder={t('admin.content.book.keyExcerptsPlaceholder')}
            />
            <p
              className={`text-xs tabular-nums-strict ${
                modalBookKeyExcerpts.trim().length > BOOK_KEY_EXCERPTS_MAX_LENGTH
                  ? 'text-[var(--color-error-text)] font-semibold'
                  : 'text-[var(--color-muted)]'
              }`}
            >
              {t('admin.content.book.keyExcerptsCounter', {
                count: toPersianDigits(modalBookKeyExcerpts.trim().length),
              })}
            </p>
          </div>

          <div className="space-y-1">
            <FormField
              id="modal-book-studio-note"
              label={t('admin.content.book.studioNoteLabel')}
              kind="textarea"
              rows={2}
              value={modalBookStudioNote}
              onChange={setModalBookStudioNote}
              placeholder={t('admin.content.book.studioNotePlaceholder')}
            />
            <p
              className={`text-xs tabular-nums-strict ${
                modalBookStudioNote.trim().length > BOOK_STUDIO_NOTE_MAX_LENGTH
                  ? 'text-[var(--color-error-text)] font-semibold'
                  : 'text-[var(--color-muted)]'
              }`}
            >
              {t('admin.content.book.studioNoteCounter', {
                count: toPersianDigits(modalBookStudioNote.trim().length),
              })}
            </p>
          </div>
        </div>
      </Modal>
    </>
  );
}

export default PortalsBooksTab;
