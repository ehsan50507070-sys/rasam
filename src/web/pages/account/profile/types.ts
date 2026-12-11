import type { AppUser } from '../../../../core/domain/auth';

export const PROFILE_TAB_IDS = [
  'info',
  'bookmarks',
  'study',
  'downloads',
  'requests',
  'personalization',
  'danger',
] as const;

export type ProfileTabId = (typeof PROFILE_TAB_IDS)[number];

export function extractProfileTabFromRoute(currentRoute: string): ProfileTabId {
  const qIndex = currentRoute.indexOf('?');
  if (qIndex === -1) {
    return 'info';
  }
  const params = new URLSearchParams(currentRoute.slice(qIndex + 1));
  const raw = params.get('tab');
  if (raw && (PROFILE_TAB_IDS as readonly string[]).includes(raw)) {
    return raw as ProfileTabId;
  }
  return 'info';
}

export interface ProfileTabUserProps {
  currentUser: AppUser;
}

export interface ProfileBookmarksTabProps extends ProfileTabUserProps {
  onBookmarksCountChange?: (count: number) => void;
}
