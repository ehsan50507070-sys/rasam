export const ALL_PERMISSION_KEYS = [
  'dashboard.view',
  'content.manage',
  'taxonomy.manage',
  'requests.manage',
  'comments.moderate',
  'users.manage',
  'layout.manage',
  'portals.manage',
  'settings.manage',
  'backup.manage',
] as const;

export const EXTENDED_PERMISSION_KEYS = [
  'collections.manage',
  'moderation.manage',
  'polls.manage',
  'cultural_vow.manage',
  'expert_qa.manage',
  'club.manage',
  'link_health.manage',
  'storage_test.manage',
] as const;

export const ALL_SECTION_PERMISSION_KEYS = [
  ...ALL_PERMISSION_KEYS,
  ...EXTENDED_PERMISSION_KEYS,
] as const;

export type CorePermissionKey = (typeof ALL_PERMISSION_KEYS)[number];
export type ExtendedPermissionKey = (typeof EXTENDED_PERMISSION_KEYS)[number];
export type PermissionKey = (typeof ALL_SECTION_PERMISSION_KEYS)[number];

export interface StaffPermission {
  id?: number;
  userId: number;
  permissionKey: PermissionKey;
  /** ISO 8601 UTC timestamp */
  grantedAt: string;
  grantedById: number | null;
}
