import type { AdvisoryPoll, PollResponse } from '../domain/polls';

export interface IPollRepository {
  getAllPollsAsync(): Promise<AdvisoryPoll[]>;
  getPollByIdAsync(id: string): Promise<AdvisoryPoll | null>;
  savePollAsync(poll: AdvisoryPoll): Promise<AdvisoryPoll>;
  deletePollAsync(id: string): Promise<void>;

  getAllResponsesAsync(): Promise<PollResponse[]>;
  getResponsesByPollIdAsync(pollId: string): Promise<PollResponse[]>;
  getResponsesByContentIdAsync(contentId: string): Promise<PollResponse[]>;
  getResponseByIdAsync(id: string): Promise<PollResponse | null>;
  getResponseByCompositeAsync(
    pollId: string,
    contentId: string,
    voterKey: string,
  ): Promise<PollResponse | null>;
  saveResponseAsync(response: PollResponse): Promise<PollResponse>;
}
