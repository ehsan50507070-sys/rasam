import type { IPollRepository } from '../../core/abstractions/pollRepository';
import type { AdvisoryPoll, PollResponse } from '../../core/domain/polls';
import { IndexedDbDataStore } from './IndexedDbDataStore';
import { STORE_NAMES } from './migrations';

export class IndexedDbPollRepository implements IPollRepository {
  private readonly store: IndexedDbDataStore;

  constructor(store: IndexedDbDataStore) {
    this.store = store;
  }

  public async getAllPollsAsync(): Promise<AdvisoryPoll[]> {
    const items = await this.store.getAll<AdvisoryPoll>(STORE_NAMES.POLLS);
    return items.sort(
      (a, b) =>
        a.sortOrder - b.sortOrder ||
        Date.parse(b.createdAt) - Date.parse(a.createdAt) ||
        a.id.localeCompare(b.id),
    );
  }

  public async getPollByIdAsync(id: string): Promise<AdvisoryPoll | null> {
    if (!id.trim()) return null;
    return this.store.getByKey<AdvisoryPoll>(STORE_NAMES.POLLS, id.trim());
  }

  public async savePollAsync(poll: AdvisoryPoll): Promise<AdvisoryPoll> {
    const normalized: AdvisoryPoll = {
      ...poll,
      id: poll.id.trim(),
      title: poll.title.trim(),
      question: poll.question.trim(),
      targetContentId: poll.targetContentId?.trim() || undefined,
    };
    await this.store.putRecord(STORE_NAMES.POLLS, normalized);
    return normalized;
  }

  public async deletePollAsync(id: string): Promise<void> {
    await this.store.deleteByKey(STORE_NAMES.POLLS, id);
  }

  public async getAllResponsesAsync(): Promise<PollResponse[]> {
    const items = await this.store.getAll<PollResponse>(STORE_NAMES.POLL_RESPONSES);
    return items.sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || a.id.localeCompare(b.id),
    );
  }

  public async getResponsesByPollIdAsync(pollId: string): Promise<PollResponse[]> {
    const normalized = pollId.trim();
    if (!normalized) return [];
    try {
      const rows = await this.store.getAllByIndex<PollResponse>(
        STORE_NAMES.POLL_RESPONSES,
        'pollId',
        normalized,
      );
      return rows.sort(
        (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || a.id.localeCompare(b.id),
      );
    } catch {
      const all = await this.getAllResponsesAsync();
      return all.filter((r) => r.pollId === normalized);
    }
  }

  public async getResponsesByContentIdAsync(contentId: string): Promise<PollResponse[]> {
    const normalized = contentId.trim();
    if (!normalized) return [];
    try {
      const rows = await this.store.getAllByIndex<PollResponse>(
        STORE_NAMES.POLL_RESPONSES,
        'contentId',
        normalized,
      );
      return rows.sort(
        (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || a.id.localeCompare(b.id),
      );
    } catch {
      const all = await this.getAllResponsesAsync();
      return all.filter((r) => r.contentId === normalized);
    }
  }

  public async getResponseByIdAsync(id: string): Promise<PollResponse | null> {
    if (!id.trim()) return null;
    return this.store.getByKey<PollResponse>(STORE_NAMES.POLL_RESPONSES, id.trim());
  }

  public async getResponseByCompositeAsync(
    pollId: string,
    contentId: string,
    voterKey: string,
  ): Promise<PollResponse | null> {
    const p = pollId.trim();
    const c = contentId.trim();
    const v = voterKey.trim();
    if (!p || !c || !v) return null;
    try {
      const found = await this.store.getByIndex<PollResponse>(
        STORE_NAMES.POLL_RESPONSES,
        'by_poll_content_voter',
        [p, c, v],
      );
      if (found) return found;
    } catch {
      // Fallback scan when compound index isn't present in an older DB
    }
    const byPoll = await this.getResponsesByPollIdAsync(p);
    return byPoll.find((r) => r.contentId === c && r.voterKey === v) ?? null;
  }

  public async saveResponseAsync(response: PollResponse): Promise<PollResponse> {
    const normalized: PollResponse = {
      ...response,
      id: response.id.trim(),
      pollId: response.pollId.trim(),
      contentId: response.contentId.trim(),
      voterKey: response.voterKey.trim(),
      isReviewedByAdmin: Boolean(response.isReviewedByAdmin),
    };
    await this.store.putRecord(STORE_NAMES.POLL_RESPONSES, normalized);
    return normalized;
  }
}
