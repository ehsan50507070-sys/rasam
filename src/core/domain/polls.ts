import type { ContentFormat } from './content';

export type PollType = 'yes_no' | 'descriptive';
export type PollScope = 'all' | 'format' | 'content';
export type PollChoice = 'yes' | 'no';

export const POLL_TITLE_MAX_LENGTH = 120;
export const POLL_QUESTION_MAX_LENGTH = 250;
export const POLL_LABEL_MAX_LENGTH = 40;
export const POLL_PLACEHOLDER_MAX_LENGTH = 160;
export const POLL_RESPONSE_MIN_LENGTH = 3;
export const POLL_RESPONSE_MAX_LENGTH = 1000;
export const POLL_SUBMIT_COOLDOWN_MS = 3000;

/**
 * Admin-configurable advisory poll definition stored in IndexedDB `polls`.
 * Strictly advisory: responses NEVER mutate content status, impactTier, or trash state.
 */
export interface AdvisoryPoll {
  id: string;
  /** Internal title shown to admins */
  title: string;
  /** Public question shown to visitors (max 250 chars) */
  question: string;
  type: PollType;
  isActive: boolean;
  scope: PollScope;
  /** Required when scope === 'format' */
  targetFormat?: ContentFormat;
  /** Required when scope === 'content' (stringified content ID) */
  targetContentId?: string;
  /** Optional custom button labels for yes_no polls (defaults: بله / خیر) */
  yesLabel?: string;
  noLabel?: string;
  /** Optional placeholder hint for descriptive polls */
  placeholder?: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

/**
 * Individual user response stored in IndexedDB `pollResponses`.
 * Uniqueness enforced on (pollId, contentId, voterKey).
 */
export interface PollResponse {
  id: string;
  pollId: string;
  contentId: string;
  /** Logged-in `user:<id>` or persistent anonymous `anon:<uuid>` */
  voterKey: string;
  /** Required for yes_no polls */
  choice?: PollChoice;
  /** Required for descriptive polls (plain text, 3..1000 chars) */
  text?: string;
  createdAt: string;
  /** Moderator read/reviewed marker (non-destructive) */
  isReviewedByAdmin: boolean;
}

/**
 * Aggregated poll summary for a single content item (batch-loaded in Moderation Desk).
 */
export interface ContentPollSummary {
  contentId: string;
  totalResponses: number;
  yesCount: number;
  noCount: number;
  descriptiveCount: number;
  unreviewedCount: number;
}

/**
 * Aggregated metrics for a single poll definition in AdminPollsPage.
 */
export interface PollStatsSummary {
  pollId: string;
  totalResponses: number;
  yesCount: number;
  noCount: number;
  yesPercent: number;
  noPercent: number;
  descriptiveCount: number;
  unreviewedCount: number;
}
