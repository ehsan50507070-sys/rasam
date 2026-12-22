export enum ContentRequestStatus {
  Submitted = 1,
  InProgress = 2,
  Done = 3,
  Rejected = 4,
}

export type ParticipationRecordType =
  | 'content_request'
  | 'content_submission'
  | 'channel_suggestion'
  | 'cultural_vow_participation'
  | 'cultural_vow_donation'
  | 'expert_qa'
  | 'expert_faq'
  | 'club_ledger'
  | 'club_daily_streak'
  | 'club_order'
  | 'club_wheel_spin'
  | 'club_lottery_ticket'
  | 'club_sms_campaign';

export interface ContentRequestItem {
  id: number;
  userId: number;
  title: string;
  description: string;
  link: string | null;
  status: ContentRequestStatus;
  adminNote: string | null;
  linkedContentId: number | null;
  createdAt: string;
  updatedAt: string;
  /**
   * Optional record discriminator (UX Pack 2).
   * Undefined or 'content_request' denotes a classic user content request,
   * preserving 100% compatibility with existing IndexedDB v35 records and backups.
   */
  recordType?: ParticipationRecordType;
  /** Optional serialized JSON metadata for participation/vow records */
  payloadJson?: string | null;
}

export function isStandardContentRequest(
  item: Pick<ContentRequestItem, 'recordType'>,
): boolean {
  return !item.recordType || item.recordType === 'content_request';
}
