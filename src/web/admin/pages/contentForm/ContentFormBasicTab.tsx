import {
  Bold,
  Eye,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link2,
  List,
  Quote,
  Trash2,
} from 'lucide-react';
import type { ContentFormat } from '../../../../core/domain/content';
import {
  BOOK_AUTHOR_MAX_LENGTH,
  BOOK_KEY_EXCERPTS_MAX_LENGTH,
  BOOK_STUDIO_NOTE_MAX_LENGTH,
  FILM_AGE_RATING_NOTE_MAX_LENGTH,
  type FilmKind,
} from '../../../../core/domain/portals';
import {
  CONTENT_SUMMARY_MAX_LENGTH,
  CONTENT_TITLE_MAX_LENGTH,
} from '../../../../core/services/contentPublishValidator';
import {
  formatDurationSeconds,
  parseDurationToSeconds,
} from '../../../../core/services/contentIdentityService';
import { normalizeContentLanguageCode } from '../../../../core/services/subtitleService';
import {
  Button,
  FormField,
  JalaliDatePicker,
  SanitizedHtmlPreview,
} from '../../../components/ui';
import { toPersianDigits } from '../../../resources/formatters';
import { t } from '../../../resources/i18n';
import { AdminTranslationLinkerCard } from '../../components/AdminTranslationLinkerCard';
import type { ContentFormBasicTabProps } from './types';

export function ContentFormBasicTab({
  editingId,
  title,
  onTitleChange,
  slug,
  onSlugChange,
  summary,
  onSummaryChange,
  format,
  onFormatChange,
  formatOptions,
  languageCode,
  onLanguageCodeChange,
  languageOptions,
  readWatchMinutes,
  onReadWatchMinutesChange,
  isFeatured,
  onIsFeaturedChange,
  publishedDate,
  onPublishedDateChange,
  durationInput,
  onDurationInputChange,
  productionYear,
  onProductionYearChange,
  speakerName,
  onSpeakerNameChange,
  reviewDueDate,
  onReviewDueDateChange,
  bookAuthor,
  onBookAuthorChange,
  bookPublisher,
  onBookPublisherChange,
  bookPublishYear,
  onBookPublishYearChange,
  bookPages,
  onBookPagesChange,
  bookKeyExcerpts,
  onBookKeyExcerptsChange,
  bookStudioNote,
  onBookStudioNoteChange,
  filmKind,
  onFilmKindChange,
  filmKindOptions,
  filmReleaseYear,
  onFilmReleaseYearChange,
  filmRuntimeMinutes,
  onFilmRuntimeMinutesChange,
  filmAgeRatingNote,
  onFilmAgeRatingNoteChange,
  filmIsWeeklyPick,
  onFilmIsWeeklyPickChange,
  thumbnailKey,
  thumbnailPreviewUrl,
  isUploadingThumb,
  thumbFileInputRef,
  onPickThumbnail,
  onRemoveThumbnail,
  body,
  onBodyChange,
  showBodyPreview,
  onToggleBodyPreview,
  bodyTextareaRef,
  onInsertHtmlSnippet,
  onOpenLinkModal,
}: ContentFormBasicTabProps) {
  const parsedDurationResult = durationInput.trim()
    ? parseDurationToSeconds(durationInput)
    : null;
  const parsedDurationSec =
    parsedDurationResult && parsedDurationResult.valid && parsedDurationResult.seconds !== null
      ? parsedDurationResult.seconds
      : null;

  return (
    <>
      <section className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-1">
            <FormField
              id="content-title"
              label={t('admin.content.field.title')}
              value={title}
              onChange={onTitleChange}
              placeholder={t('admin.content.field.titlePlaceholder')}
              required
            />
            <p
              className={`text-xs tabular-nums-strict ${
                title.trim().length > CONTENT_TITLE_MAX_LENGTH
                  ? 'text-[var(--color-error-text)] font-semibold'
                  : 'text-[var(--color-muted)]'
              }`}
            >
              {t('admin.content.field.titleCounter', {
                count: toPersianDigits(title.trim().length),
              })}
            </p>
          </div>

          <FormField
            id="content-slug"
            label={t('admin.content.field.slug')}
            value={slug}
            onChange={onSlugChange}
            placeholder={t('admin.content.field.slugPlaceholder')}
          />
        </div>

        <div className="space-y-1">
          <FormField
            id="content-summary"
            label={t('admin.content.field.summary')}
            kind="textarea"
            rows={3}
            value={summary}
            onChange={onSummaryChange}
            placeholder={t('admin.content.field.summaryPlaceholder')}
            required
          />
          <p
            className={`text-xs tabular-nums-strict ${
              summary.trim().length > CONTENT_SUMMARY_MAX_LENGTH
                ? 'text-[var(--color-error-text)] font-semibold'
                : 'text-[var(--color-muted)]'
            }`}
          >
            {t('admin.content.field.summaryCounter', {
              count: toPersianDigits(summary.trim().length),
            })}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 items-start">
          <FormField
            id="content-format"
            label={t('admin.content.field.format')}
            kind="select"
            value={format}
            onChange={(val) => onFormatChange(val as ContentFormat)}
            options={formatOptions}
          />

          <FormField
            id="content-language-code"
            label={t('admin.content.field.languageCode')}
            kind="select"
            value={languageCode}
            onChange={(val) => onLanguageCodeChange(normalizeContentLanguageCode(val))}
            options={languageOptions}
            hint={t('admin.content.field.languageCodeHint')}
          />

          <FormField
            id="content-minutes"
            label={t('admin.content.field.minutes')}
            value={readWatchMinutes}
            onChange={onReadWatchMinutesChange}
            placeholder={t('admin.content.field.minutesPlaceholder')}
          />

          <div className="pt-7">
            <label className="inline-flex items-center gap-2.5 text-sm font-medium text-[var(--color-text)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isFeatured}
                onChange={(e) => onIsFeaturedChange(e.target.checked)}
                className="w-4 h-4 accent-[var(--color-primary)]"
              />
              <span>{t('admin.content.field.isFeatured')}</span>
            </label>
          </div>
        </div>

        {/* Stage 42: Supplementary Content Identity Fields (شناسنامه تکمیلی اثر) */}
        <div className="p-4 sm:p-5 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] space-y-4">
          <div className="space-y-0.5">
            <h2 className="text-sm font-bold text-[var(--color-text)]">
              {t('admin.content.identity.sectionTitle')}
            </h2>
            <p className="text-xs text-[var(--color-muted)]">
              {t('admin.content.identity.sectionSubtitle')}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-start">
            <JalaliDatePicker
              id="content-published-date"
              label={t('admin.content.field.publishedDate')}
              value={publishedDate}
              onChange={onPublishedDateChange}
              placeholder={t('admin.content.field.publishedDatePlaceholder')}
              allowClear
              minYear={1300}
              maxYear={1450}
            />

            <div className="space-y-1">
              <FormField
                id="content-duration-seconds"
                label={t('admin.content.field.durationSeconds')}
                value={durationInput}
                onChange={onDurationInputChange}
                placeholder={t('admin.content.field.durationSecondsPlaceholder')}
              />
              {durationInput.trim().length > 0 && (
                <p
                  className={`text-xs tabular-nums-strict ${
                    parsedDurationSec !== null
                      ? 'text-[var(--color-success-text)]'
                      : 'text-[var(--color-error-text)] font-medium'
                  }`}
                >
                  {parsedDurationSec !== null
                    ? t('admin.content.field.durationPreview', {
                        formatted: formatDurationSeconds(parsedDurationSec, true),
                      })
                    : t('admin.content.error.invalidDuration')}
                </p>
              )}
            </div>

            <FormField
              id="content-production-year"
              label={t('admin.content.field.productionYear')}
              value={productionYear}
              onChange={onProductionYearChange}
              placeholder={t('admin.content.field.productionYearPlaceholder')}
            />

            <FormField
              id="content-speaker-name"
              label={t('admin.content.field.speakerName')}
              value={speakerName}
              onChange={onSpeakerNameChange}
              placeholder={t('admin.content.field.speakerNamePlaceholder')}
            />

            <JalaliDatePicker
              id="content-review-due-date"
              label={t('admin.content.field.reviewDueDate')}
              value={reviewDueDate}
              onChange={onReviewDueDateChange}
              placeholder={t('admin.content.field.reviewDueDatePlaceholder')}
              allowClear
              minYear={1400}
              maxYear={1450}
            />
          </div>
        </div>

        {format === 'Book' && (
          <div className="p-4 sm:p-5 rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface-alt)] space-y-4">
            <div className="space-y-1">
              <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
                {t('admin.content.book.sectionTitle')}
              </h2>
              <p className="text-xs text-[var(--color-muted)]">
                {t('admin.content.book.sectionSubtitle')}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <FormField
                  id="content-book-author"
                  label={t('admin.content.book.authorLabel')}
                  value={bookAuthor}
                  onChange={onBookAuthorChange}
                  placeholder={t('admin.content.book.authorPlaceholder')}
                  required
                />
                <p
                  className={`text-xs tabular-nums-strict ${
                    bookAuthor.trim().length > BOOK_AUTHOR_MAX_LENGTH
                      ? 'text-[var(--color-error-text)] font-semibold'
                      : 'text-[var(--color-muted)]'
                  }`}
                >
                  {t('admin.content.book.authorCounter', {
                    count: toPersianDigits(bookAuthor.trim().length),
                  })}
                </p>
              </div>

              <FormField
                id="content-book-publisher"
                label={t('admin.content.book.publisherLabel')}
                value={bookPublisher}
                onChange={onBookPublisherChange}
                placeholder={t('admin.content.book.publisherPlaceholder')}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                id="content-book-publish-year"
                label={t('admin.content.book.publishYearLabel')}
                value={bookPublishYear}
                onChange={onBookPublishYearChange}
                placeholder={t('admin.content.book.publishYearPlaceholder')}
              />

              <FormField
                id="content-book-pages"
                label={t('admin.content.book.pagesLabel')}
                value={bookPages}
                onChange={onBookPagesChange}
                placeholder={t('admin.content.book.pagesPlaceholder')}
              />
            </div>

            <div className="space-y-1">
              <FormField
                id="content-book-key-excerpts"
                label={t('admin.content.book.keyExcerptsLabel')}
                kind="textarea"
                rows={3}
                value={bookKeyExcerpts}
                onChange={onBookKeyExcerptsChange}
                placeholder={t('admin.content.book.keyExcerptsPlaceholder')}
              />
              <p
                className={`text-xs tabular-nums-strict ${
                  bookKeyExcerpts.trim().length > BOOK_KEY_EXCERPTS_MAX_LENGTH
                    ? 'text-[var(--color-error-text)] font-semibold'
                    : 'text-[var(--color-muted)]'
                }`}
              >
                {t('admin.content.book.keyExcerptsCounter', {
                  count: toPersianDigits(bookKeyExcerpts.trim().length),
                })}
              </p>
            </div>

            <div className="space-y-1">
              <FormField
                id="content-book-studio-note"
                label={t('admin.content.book.studioNoteLabel')}
                kind="textarea"
                rows={3}
                value={bookStudioNote}
                onChange={onBookStudioNoteChange}
                placeholder={t('admin.content.book.studioNotePlaceholder')}
              />
              <p
                className={`text-xs tabular-nums-strict ${
                  bookStudioNote.trim().length > BOOK_STUDIO_NOTE_MAX_LENGTH
                    ? 'text-[var(--color-error-text)] font-semibold'
                    : 'text-[var(--color-muted)]'
                }`}
              >
                {t('admin.content.book.studioNoteCounter', {
                  count: toPersianDigits(bookStudioNote.trim().length),
                })}
              </p>
            </div>
          </div>
        )}

        {format === 'Film' && (
          <div className="p-4 sm:p-5 rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface-alt)] space-y-4">
            <div className="space-y-1">
              <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
                {t('admin.content.film.sectionTitle')}
              </h2>
              <p className="text-xs text-[var(--color-muted)]">
                {t('admin.content.film.sectionSubtitle')}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <FormField
                id="content-film-kind"
                label={t('admin.content.film.kindLabel')}
                kind="select"
                value={filmKind}
                onChange={(val) => onFilmKindChange(val as FilmKind)}
                options={filmKindOptions}
              />

              <FormField
                id="content-film-year"
                label={t('admin.content.film.releaseYearLabel')}
                value={filmReleaseYear}
                onChange={onFilmReleaseYearChange}
                placeholder={t('admin.content.film.releaseYearPlaceholder')}
              />

              <FormField
                id="content-film-runtime"
                label={t('admin.content.film.runtimeMinutesLabel')}
                value={filmRuntimeMinutes}
                onChange={onFilmRuntimeMinutesChange}
                placeholder={t('admin.content.film.runtimeMinutesPlaceholder')}
              />
            </div>

            <div className="space-y-1">
              <FormField
                id="content-film-age-note"
                label={t('admin.content.film.ageRatingNoteLabel')}
                kind="textarea"
                rows={2}
                value={filmAgeRatingNote}
                onChange={onFilmAgeRatingNoteChange}
                placeholder={t('admin.content.film.ageRatingNotePlaceholder')}
              />
              <p
                className={`text-xs tabular-nums-strict ${
                  filmAgeRatingNote.trim().length > FILM_AGE_RATING_NOTE_MAX_LENGTH
                    ? 'text-[var(--color-error-text)] font-semibold'
                    : 'text-[var(--color-muted)]'
                }`}
              >
                {t('admin.content.film.ageRatingNoteCounter', {
                  count: toPersianDigits(filmAgeRatingNote.trim().length),
                })}
              </p>
            </div>

            <div className="space-y-1">
              <label className="inline-flex items-center gap-2.5 text-sm font-medium text-[var(--color-text)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={filmIsWeeklyPick}
                  onChange={(e) => onFilmIsWeeklyPickChange(e.target.checked)}
                  className="w-4 h-4 accent-[var(--color-primary)]"
                />
                <span>{t('admin.content.film.weeklyPickLabel')}</span>
              </label>
              <p className="text-xs text-[var(--color-muted)] leading-relaxed">
                {t('admin.content.film.weeklyPickHint')}
              </p>
            </div>
          </div>
        )}

        {/* Thumbnail Uploader (Public IFileStorage) */}
        <div className="p-4 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm font-semibold text-[var(--color-text)]">
              {t('admin.content.field.thumbnail')}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={thumbFileInputRef}
                type="file"
                accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                onChange={(e) => void onPickThumbnail(e)}
                className="hidden"
              />
              <Button
                size="sm"
                variant="secondary"
                disabled={isUploadingThumb}
                onClick={() => thumbFileInputRef.current?.click()}
                startIcon={<ImagePlus className="w-4 h-4" />}
              >
                {thumbnailKey
                  ? t('admin.content.field.thumbnailChange')
                  : t('admin.content.field.thumbnailPick')}
              </Button>

              {thumbnailKey && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={onRemoveThumbnail}
                  startIcon={<Trash2 className="w-4 h-4" />}
                >
                  {t('admin.content.field.thumbnailRemove')}
                </Button>
              )}
            </div>
          </div>

          {thumbnailPreviewUrl ? (
            <div className="w-48 aspect-video rounded-[var(--radius-control)] overflow-hidden border border-[var(--color-border)] bg-[var(--color-surface)]">
              <img
                src={thumbnailPreviewUrl}
                alt={title || t('admin.content.field.thumbnail')}
                className="w-full h-full object-cover"
              />
            </div>
          ) : (
            <p className="text-xs text-[var(--color-muted)]">
              {t('admin.content.field.thumbnailMissing')}
            </p>
          )}
        </div>

        {/* Article HTML Editor with Toolbar & Sanitized Preview */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <label
                htmlFor="content-body-editor"
                className="block text-sm font-semibold text-[var(--color-text)]"
              >
                {t('admin.content.field.body')}
              </label>
              <p className="text-xs text-[var(--color-muted)] mt-0.5">
                {t('admin.content.field.bodyHint')}
              </p>
            </div>

            <Button
              size="sm"
              variant={showBodyPreview ? 'primary' : 'outline'}
              onClick={onToggleBodyPreview}
              startIcon={<Eye className="w-4 h-4" />}
            >
              {t('admin.content.editor.togglePreview')}
            </Button>
          </div>

          <div
            role="toolbar"
            aria-label={t('admin.content.editor.toolbarLabel')}
            className="flex flex-wrap items-center gap-1.5 p-2 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)]"
          >
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onInsertHtmlSnippet('<h2>', '</h2>', t('admin.content.editor.btnH2'))}
              startIcon={<Heading2 className="w-3.5 h-3.5" />}
            >
              {t('admin.content.editor.btnH2')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onInsertHtmlSnippet('<h3>', '</h3>', t('admin.content.editor.btnH3'))}
              startIcon={<Heading3 className="w-3.5 h-3.5" />}
            >
              {t('admin.content.editor.btnH3')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                onInsertHtmlSnippet('<strong>', '</strong>', t('admin.content.editor.btnBold'))
              }
              startIcon={<Bold className="w-3.5 h-3.5" />}
            >
              {t('admin.content.editor.btnBold')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                onInsertHtmlSnippet('<em>', '</em>', t('admin.content.editor.btnItalic'))
              }
              startIcon={<Italic className="w-3.5 h-3.5" />}
            >
              {t('admin.content.editor.btnItalic')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                onInsertHtmlSnippet(
                  '<ul>\n  <li>',
                  '</li>\n</ul>',
                  t('admin.content.editor.btnList'),
                )
              }
              startIcon={<List className="w-3.5 h-3.5" />}
            >
              {t('admin.content.editor.btnList')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                onInsertHtmlSnippet(
                  '<blockquote>',
                  '</blockquote>',
                  t('admin.content.editor.btnQuote'),
                )
              }
              startIcon={<Quote className="w-3.5 h-3.5" />}
            >
              {t('admin.content.editor.btnQuote')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={onOpenLinkModal}
              startIcon={<Link2 className="w-3.5 h-3.5" />}
            >
              {t('admin.content.editor.btnLink')}
            </Button>
          </div>

          <textarea
            ref={bodyTextareaRef}
            id="content-body-editor"
            rows={10}
            value={body}
            onChange={(e) => onBodyChange(e.target.value)}
            className="w-full rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] px-3.5 py-2.5 text-sm leading-relaxed focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-primary)]"
          />

          {showBodyPreview && (
            <div className="p-4 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] space-y-2">
              <p className="text-xs font-semibold text-[var(--color-muted)]">
                {t('admin.content.editor.previewTitle')}
              </p>
              <div className="p-4 rounded-[var(--radius-control)] bg-[var(--color-surface)] border border-[var(--color-border)] text-sm text-[var(--color-text)]">
                <SanitizedHtmlPreview html={body} />
              </div>
            </div>
          )}
        </div>
      </section>

      <AdminTranslationLinkerCard contentId={editingId} contentFormat={format} />
    </>
  );
}

export default ContentFormBasicTab;
