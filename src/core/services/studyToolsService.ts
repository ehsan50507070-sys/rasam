import type { IClock } from '../abstractions/IClock';
import type { IContentRepository } from '../abstractions/contentRepository';
import type { ILogger } from '../abstractions/ILogger';
import type { IStudyRepository } from '../abstractions/studyRepository';
import type { AppUser } from '../domain/auth';
import { ContentStatus } from '../domain/content';
import {
  HIGHLIGHT_COLORS,
  type HighlightColor,
  type StudyEntry,
  type StudyEntryKind,
} from '../domain/study';
import type { AgeGroup } from '../domain/taxonomy';
import { isContentAllowedForAgeGroup } from './ageRuleService';

export const MAX_STUDY_QUOTE_LENGTH = 800;
export const MAX_STUDY_NOTE_LENGTH = 4000;

export type StudyErrorCode =
  | 'INVALID_ACTOR'
  | 'INVALID_CONTENT'
  | 'QUOTE_REQUIRED'
  | 'NOTE_REQUIRED'
  | 'INVALID_TIMESTAMP'
  | 'NOT_FOUND'
  | 'FORBIDDEN';

export type StudyEntryMutationResult =
  | { ok: true; entry: StudyEntry }
  | { ok: false; statusCode: 400 | 401 | 403 | 404; errorCode: StudyErrorCode };

export type StudyEntryDeleteResult =
  | { ok: true }
  | { ok: false; statusCode: 401 | 403 | 404; errorCode: StudyErrorCode };

export interface CreateStudyEntryInput {
  contentId: number;
  contentSlug?: string;
  contentTitle?: string;
  kind: StudyEntryKind;
  quoteText?: string | null;
  noteText?: string | null;
  highlightColor?: HighlightColor;
  timestampSeconds?: number | null;
}

export interface UpdateStudyEntryPatch {
  noteText?: string;
  highlightColor?: HighlightColor;
  quoteText?: string | null;
}

export interface ExportStudyOptions {
  documentTitle?: string;
  language?: 'fa' | 'en';
}

export function resolveStudyActorKey(
  currentUser: AppUser | null,
  visitorId?: string | null,
): string | null {
  if (currentUser && currentUser.isActive && !currentUser.isDeleted) {
    return `user:${currentUser.id}`;
  }
  const cleanVisitor = (visitorId ?? '').trim();
  if (cleanVisitor.length > 0) {
    return `guest:${cleanVisitor}`;
  }
  return null;
}

export function normalizeHighlightColor(raw?: string | null): HighlightColor {
  if (raw && (HIGHLIGHT_COLORS as readonly string[]).includes(raw)) {
    return raw as HighlightColor;
  }
  return 'yellow';
}

export function sanitizeStudyPlainText(
  raw: string | null | undefined,
  maxLength: number,
): string {
  if (typeof raw !== 'string') {
    return '';
  }
  const withoutScripts = raw
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>/g, ' ');
  const cleaned = withoutScripts
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (cleaned.length <= maxLength) {
    return cleaned;
  }
  return cleaned.slice(0, maxLength).trim();
}

export function formatStudyTimestamp(seconds: number | null | undefined): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) {
    return '00:00';
  }
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function exportStudyEntriesAsMarkdown(
  entries: readonly StudyEntry[],
  options?: ExportStudyOptions,
): string {
  const isFa = (options?.language ?? 'fa') === 'fa';
  const heading =
    options?.documentTitle?.trim() ||
    (isFa ? 'یادداشت‌ها و هایلایت‌های مطالعه' : 'Study Notes & Highlights');

  if (entries.length === 0) {
    return `# ${heading}\n`;
  }

  const groups = new Map<number, { title: string; slug: string; items: StudyEntry[] }>();
  for (const entry of entries) {
    const existing = groups.get(entry.contentId);
    if (existing) {
      existing.items.push(entry);
    } else {
      groups.set(entry.contentId, {
        title: entry.contentTitle || `#${entry.contentId}`,
        slug: entry.contentSlug,
        items: [entry],
      });
    }
  }

  const lines: string[] = [`# ${heading}`, ''];

  for (const group of groups.values()) {
    lines.push(`## ${group.title}`);
    if (group.slug) {
      lines.push(`- ${isFa ? 'شناسه محتوا' : 'Slug'}: \`${group.slug}\``);
    }
    lines.push('');

    for (const item of group.items) {
      const kindLabel =
        item.kind === 'highlight'
          ? isFa
            ? 'هایلایت'
            : 'Highlight'
          : item.kind === 'timestamp'
            ? isFa
              ? 'نشانک زمان'
              : 'Timestamp'
            : isFa
              ? 'یادداشت'
              : 'Note';

      const timeBadge =
        item.kind === 'timestamp' && item.timestampSeconds !== null
          ? ` [${formatStudyTimestamp(item.timestampSeconds)}]`
          : '';

      lines.push(`### ${kindLabel}${timeBadge}`);
      if (item.quoteText) {
        const quoted = item.quoteText
          .split('\n')
          .map((line) => `> ${line}`)
          .join('\n');
        lines.push(quoted);
        lines.push('');
      }
      if (item.noteText) {
        lines.push(item.noteText);
        lines.push('');
      }
    }
  }

  return `${lines.join('\n').trim()}\n`;
}

export function exportStudyEntriesAsPlainText(
  entries: readonly StudyEntry[],
  options?: ExportStudyOptions,
): string {
  const isFa = (options?.language ?? 'fa') === 'fa';
  const heading =
    options?.documentTitle?.trim() ||
    (isFa ? 'یادداشت‌ها و هایلایت‌های مطالعه' : 'Study Notes & Highlights');

  if (entries.length === 0) {
    return `${heading}\n`;
  }

  const lines: string[] = [heading, '='.repeat(Math.min(heading.length, 48)), ''];
  for (const item of entries) {
    const timePart =
      item.kind === 'timestamp' && item.timestampSeconds !== null
        ? ` [${formatStudyTimestamp(item.timestampSeconds)}]`
        : '';
    lines.push(`[${item.contentTitle || `#${item.contentId}`}]${timePart}`);
    if (item.quoteText) {
      lines.push(`"${item.quoteText}"`);
    }
    if (item.noteText) {
      lines.push(item.noteText);
    }
    lines.push('---');
  }
  return `${lines.join('\n').trim()}\n`;
}

export class StudyToolsService {
  private readonly studyRepository: IStudyRepository;
  private readonly contentRepository: IContentRepository;
  private readonly clock: IClock;
  private readonly logger?: ILogger;

  constructor(params: {
    studyRepository: IStudyRepository;
    contentRepository: IContentRepository;
    clock: IClock;
    logger?: ILogger;
  }) {
    this.studyRepository = params.studyRepository;
    this.contentRepository = params.contentRepository;
    this.clock = params.clock;
    this.logger = params.logger;
  }

  public async createEntryAsync(
    actorKey: string | null,
    input: CreateStudyEntryInput,
  ): Promise<StudyEntryMutationResult> {
    const cleanActor = (actorKey ?? '').trim();
    if (!cleanActor) {
      return { ok: false, statusCode: 401, errorCode: 'INVALID_ACTOR' };
    }
    if (!Number.isInteger(input.contentId) || input.contentId <= 0) {
      return { ok: false, statusCode: 400, errorCode: 'INVALID_CONTENT' };
    }

    const quoteText = sanitizeStudyPlainText(input.quoteText, MAX_STUDY_QUOTE_LENGTH);
    const noteText = sanitizeStudyPlainText(input.noteText, MAX_STUDY_NOTE_LENGTH);

    if (input.kind === 'highlight' && quoteText.length === 0) {
      return { ok: false, statusCode: 400, errorCode: 'QUOTE_REQUIRED' };
    }
    if (input.kind === 'note' && noteText.length === 0) {
      return { ok: false, statusCode: 400, errorCode: 'NOTE_REQUIRED' };
    }

    let normalizedTimestamp: number | null = null;
    if (input.kind === 'timestamp') {
      if (
        typeof input.timestampSeconds !== 'number' ||
        !Number.isFinite(input.timestampSeconds) ||
        input.timestampSeconds < 0
      ) {
        return { ok: false, statusCode: 400, errorCode: 'INVALID_TIMESTAMP' };
      }
      normalizedTimestamp = Math.floor(input.timestampSeconds);
    }

    const dbItem = await this.contentRepository.getContentItemById(input.contentId);
    const contentSlug =
      dbItem?.slug ?? sanitizeStudyPlainText(input.contentSlug, 200);
    const contentTitle =
      dbItem?.title ?? sanitizeStudyPlainText(input.contentTitle, 240);

    const nowIso = this.clock.nowUtcIso();
    const created = await this.studyRepository.createEntry({
      actorKey: cleanActor,
      contentId: input.contentId,
      contentSlug,
      contentTitle,
      kind: input.kind,
      quoteText: quoteText.length > 0 ? quoteText : null,
      noteText,
      highlightColor: normalizeHighlightColor(input.highlightColor),
      timestampSeconds: normalizedTimestamp,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    this.logger?.info('STUDY_ENTRY_CREATED', {
      entryId: created.id,
      contentId: created.contentId,
      kind: created.kind,
    });

    return { ok: true, entry: created };
  }

  public async createHighlightAsync(
    actorKey: string | null,
    input: {
      contentId: number;
      contentSlug?: string;
      contentTitle?: string;
      quoteText: string;
      noteText?: string | null;
      highlightColor?: HighlightColor;
    },
  ): Promise<StudyEntryMutationResult> {
    return this.createEntryAsync(actorKey, {
      ...input,
      kind: 'highlight',
    });
  }

  public async createNoteAsync(
    actorKey: string | null,
    input: {
      contentId: number;
      contentSlug?: string;
      contentTitle?: string;
      noteText: string;
      quoteText?: string | null;
      highlightColor?: HighlightColor;
    },
  ): Promise<StudyEntryMutationResult> {
    return this.createEntryAsync(actorKey, {
      ...input,
      kind: 'note',
    });
  }

  public async createTimestampBookmarkAsync(
    actorKey: string | null,
    input: {
      contentId: number;
      contentSlug?: string;
      contentTitle?: string;
      timestampSeconds: number;
      noteText?: string | null;
      quoteText?: string | null;
    },
  ): Promise<StudyEntryMutationResult> {
    return this.createEntryAsync(actorKey, {
      ...input,
      kind: 'timestamp',
    });
  }

  public async updateEntryAsync(
    actorKey: string | null,
    entryId: number,
    patch: UpdateStudyEntryPatch,
  ): Promise<StudyEntryMutationResult> {
    const cleanActor = (actorKey ?? '').trim();
    if (!cleanActor) {
      return { ok: false, statusCode: 401, errorCode: 'INVALID_ACTOR' };
    }

    const existing = await this.studyRepository.getEntryById(entryId);
    if (!existing) {
      return { ok: false, statusCode: 404, errorCode: 'NOT_FOUND' };
    }

    if (existing.actorKey !== cleanActor) {
      this.logger?.warn('STUDY_ENTRY_UPDATE_FORBIDDEN', {
        entryId,
        contentId: existing.contentId,
      });
      return { ok: false, statusCode: 403, errorCode: 'FORBIDDEN' };
    }

    const nextNote =
      patch.noteText !== undefined
        ? sanitizeStudyPlainText(patch.noteText, MAX_STUDY_NOTE_LENGTH)
        : existing.noteText;
    const nextQuote =
      patch.quoteText !== undefined
        ? sanitizeStudyPlainText(patch.quoteText, MAX_STUDY_QUOTE_LENGTH) || null
        : existing.quoteText;
    const nextColor =
      patch.highlightColor !== undefined
        ? normalizeHighlightColor(patch.highlightColor)
        : existing.highlightColor;

    if (existing.kind === 'note' && nextNote.length === 0) {
      return { ok: false, statusCode: 400, errorCode: 'NOTE_REQUIRED' };
    }
    if (existing.kind === 'highlight' && !nextQuote) {
      return { ok: false, statusCode: 400, errorCode: 'QUOTE_REQUIRED' };
    }

    const updated = await this.studyRepository.updateEntry({
      ...existing,
      quoteText: nextQuote,
      noteText: nextNote,
      highlightColor: nextColor,
      updatedAt: this.clock.nowUtcIso(),
    });

    return { ok: true, entry: updated };
  }

  public async deleteEntryAsync(
    actorKey: string | null,
    entryId: number,
  ): Promise<StudyEntryDeleteResult> {
    const cleanActor = (actorKey ?? '').trim();
    if (!cleanActor) {
      return { ok: false, statusCode: 401, errorCode: 'INVALID_ACTOR' };
    }

    const existing = await this.studyRepository.getEntryById(entryId);
    if (!existing) {
      return { ok: false, statusCode: 404, errorCode: 'NOT_FOUND' };
    }

    if (existing.actorKey !== cleanActor) {
      this.logger?.warn('STUDY_ENTRY_DELETE_FORBIDDEN', {
        entryId,
        contentId: existing.contentId,
      });
      return { ok: false, statusCode: 403, errorCode: 'FORBIDDEN' };
    }

    await this.studyRepository.deleteEntry(entryId);
    return { ok: true };
  }

  public async listEntriesForContentAsync(
    actorKey: string | null,
    contentId: number,
  ): Promise<StudyEntry[]> {
    const cleanActor = (actorKey ?? '').trim();
    if (!cleanActor || !Number.isInteger(contentId) || contentId <= 0) {
      return [];
    }
    const list = await this.studyRepository.getEntriesByActorAndContent(
      cleanActor,
      contentId,
    );
    return [...list].sort(
      (a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.id - a.id,
    );
  }

  public async listAllEntriesForActorAsync(
    actorKey: string | null,
    activeAgeGroup: AgeGroup | null,
    searchQuery?: string,
  ): Promise<StudyEntry[]> {
    const cleanActor = (actorKey ?? '').trim();
    if (!cleanActor) {
      return [];
    }

    const [entries, contentItems, allAgeLinks, offlinePacks] = await Promise.all([
      this.studyRepository.getEntriesByActor(cleanActor),
      this.contentRepository.getAllContentItems(),
      this.contentRepository.getAllContentAgeGroups(),
      this.studyRepository.getAllOfflinePacks(),
    ]);

    const itemById = new Map(contentItems.map((it) => [it.id, it]));
    const packByContentId = new Map(offlinePacks.map((p) => [p.contentId, p]));
    const ageIdsByContentId = new Map<number, number[]>();
    for (const link of allAgeLinks) {
      const bucket = ageIdsByContentId.get(link.contentId);
      if (bucket) {
        bucket.push(link.ageGroupId);
      } else {
        ageIdsByContentId.set(link.contentId, [link.ageGroupId]);
      }
    }

    const needle = (searchQuery ?? '').trim().toLowerCase();

    const filtered = entries.filter((entry) => {
      const item = itemById.get(entry.contentId);
      if (item) {
        if (item.status !== ContentStatus.Published) {
          return false;
        }
        const ageIds = ageIdsByContentId.get(entry.contentId) ?? [];
        if (!isContentAllowedForAgeGroup(ageIds, activeAgeGroup)) {
          return false;
        }
      } else {
        const pack = packByContentId.get(entry.contentId);
        if (pack && !isContentAllowedForAgeGroup(pack.ageGroupIds, activeAgeGroup)) {
          return false;
        }
      }

      if (!needle) {
        return true;
      }

      const haystack = [
        entry.contentTitle,
        entry.quoteText ?? '',
        entry.noteText,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(needle);
    });

    return filtered.sort(
      (a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.id - a.id,
    );
  }

  public exportEntriesAsMarkdown(
    entries: readonly StudyEntry[],
    options?: ExportStudyOptions,
  ): string {
    return exportStudyEntriesAsMarkdown(entries, options);
  }

  public exportEntriesAsPlainText(
    entries: readonly StudyEntry[],
    options?: ExportStudyOptions,
  ): string {
    return exportStudyEntriesAsPlainText(entries, options);
  }

  public exportEntriesAsText(
    entries: readonly StudyEntry[],
    options?: ExportStudyOptions,
  ): string {
    return exportStudyEntriesAsPlainText(entries, options);
  }
}
