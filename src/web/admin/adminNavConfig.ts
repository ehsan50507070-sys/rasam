import type { AppUser } from '../../core/domain/auth';
import type { PermissionKey } from '../../core/domain/permissions';
import type { ResourceKey } from '../resources/fa';

export type AdminAccessRequirement =
  | 'shell'
  | 'superadmin'
  | PermissionKey
  | readonly PermissionKey[];

export type AdminNavGroupId =
  | 'overview'
  | 'content'
  | 'moderation'
  | 'users'
  | 'system';

export interface AdminNavGroupSpec {
  id: AdminNavGroupId;
  labelKey: ResourceKey;
  itemIds: readonly string[];
}

export const ADMIN_NAV_GROUPS: readonly AdminNavGroupSpec[] = [
  {
    id: 'overview',
    labelKey: 'admin.sidebar.group.overview',
    itemIds: ['home', 'dashboard'],
  },
  {
    id: 'content',
    labelKey: 'admin.sidebar.group.content',
    itemIds: ['content', 'collections', 'portals', 'taxonomy', 'layout'],
  },
  {
    id: 'moderation',
    labelKey: 'admin.sidebar.group.moderation',
    itemIds: [
      'moderation-desk',
      'polls',
      'requests',
      'comments',
      'expert-qa',
      'cultural-vow',
      'club',
    ],
  },
  {
    id: 'users',
    labelKey: 'admin.sidebar.group.users',
    itemIds: ['users', 'staff'],
  },
  {
    id: 'system',
    labelKey: 'admin.sidebar.group.system',
    itemIds: ['link-health', 'settings', 'storage-test', 'backup'],
  },
] as const;

export interface AdminRouteSpec {
  id: string;
  path: string;
  hash: string;
  labelKey: ResourceKey;
  requirement: AdminAccessRequirement;
  /** Independent 1-to-1 section permission key (null/undefined for shell overview and SuperAdmin-only staff page) */
  sectionPermissionKey?: PermissionKey;
  permissionDescKey?: ResourceKey;
  isPlaceholder?: boolean;
}

export interface AdminPermissionGroupSpec {
  id: AdminNavGroupId;
  labelKey: ResourceKey;
  permissions: readonly PermissionKey[];
}

export const ADMIN_PERMISSION_GROUPS: readonly AdminPermissionGroupSpec[] = [
  {
    id: 'overview',
    labelKey: 'admin.sidebar.group.overview',
    permissions: ['dashboard.view'],
  },
  {
    id: 'content',
    labelKey: 'admin.sidebar.group.content',
    permissions: [
      'content.manage',
      'collections.manage',
      'portals.manage',
      'taxonomy.manage',
      'layout.manage',
    ],
  },
  {
    id: 'moderation',
    labelKey: 'admin.sidebar.group.moderation',
    permissions: [
      'moderation.manage',
      'polls.manage',
      'requests.manage',
      'comments.moderate',
      'expert_qa.manage',
      'cultural_vow.manage',
      'club.manage',
    ],
  },
  {
    id: 'users',
    labelKey: 'admin.sidebar.group.users',
    permissions: ['users.manage'],
  },
  {
    id: 'system',
    labelKey: 'admin.sidebar.group.system',
    permissions: [
      'link_health.manage',
      'settings.manage',
      'storage_test.manage',
      'backup.manage',
    ],
  },
] as const;

export const ADMIN_ROUTES: readonly AdminRouteSpec[] = [
  {
    id: 'home',
    path: '/admin',
    hash: '#/admin',
    labelKey: 'admin.nav.home',
    requirement: 'shell',
  },
  {
    id: 'dashboard',
    path: '/admin/dashboard',
    hash: '#/admin/dashboard',
    labelKey: 'admin.nav.dashboard',
    requirement: 'dashboard.view',
    sectionPermissionKey: 'dashboard.view',
    permissionDescKey: 'permissions.dashboard.view.desc',
  },
  {
    id: 'content',
    path: '/admin/content',
    hash: '#/admin/content',
    labelKey: 'admin.nav.content',
    requirement: 'content.manage',
    sectionPermissionKey: 'content.manage',
    permissionDescKey: 'permissions.content.manage.desc',
  },
  {
    id: 'moderation-desk',
    path: '/admin/moderation-desk',
    hash: '#/admin/moderation-desk',
    labelKey: 'admin.nav.moderationDesk',
    requirement: 'content.manage',
    sectionPermissionKey: 'moderation.manage',
    permissionDescKey: 'permissions.moderation.manage.desc',
  },
  {
    id: 'polls',
    path: '/admin/polls',
    hash: '#/admin/polls',
    labelKey: 'admin.nav.polls',
    requirement: ['content.manage', 'settings.manage'],
    sectionPermissionKey: 'polls.manage',
    permissionDescKey: 'permissions.polls.manage.desc',
  },
  {
    id: 'collections',
    path: '/admin/collections',
    hash: '#/admin/collections',
    labelKey: 'admin.nav.collections',
    requirement: 'content.manage',
    sectionPermissionKey: 'collections.manage',
    permissionDescKey: 'permissions.collections.manage.desc',
  },
  {
    id: 'link-health',
    path: '/admin/link-health',
    hash: '#/admin/link-health',
    labelKey: 'admin.nav.linkHealth',
    requirement: 'content.manage',
    sectionPermissionKey: 'link_health.manage',
    permissionDescKey: 'permissions.link_health.manage.desc',
  },
  {
    id: 'taxonomy',
    path: '/admin/taxonomy',
    hash: '#/admin/taxonomy',
    labelKey: 'admin.nav.taxonomy',
    requirement: 'taxonomy.manage',
    sectionPermissionKey: 'taxonomy.manage',
    permissionDescKey: 'permissions.taxonomy.manage.desc',
  },
  {
    id: 'requests',
    path: '/admin/requests',
    hash: '#/admin/requests',
    labelKey: 'admin.nav.requests',
    requirement: 'requests.manage',
    sectionPermissionKey: 'requests.manage',
    permissionDescKey: 'permissions.requests.manage.desc',
  },
  {
    id: 'cultural-vow',
    path: '/admin/cultural-vow',
    hash: '#/admin/cultural-vow',
    labelKey: 'admin.nav.culturalVow',
    requirement: ['requests.manage', 'settings.manage'],
    sectionPermissionKey: 'cultural_vow.manage',
    permissionDescKey: 'permissions.cultural_vow.manage.desc',
  },
  {
    id: 'expert-qa',
    path: '/admin/expert-qa',
    hash: '#/admin/expert-qa',
    labelKey: 'admin.nav.expertQa',
    requirement: ['requests.manage', 'comments.moderate'],
    sectionPermissionKey: 'expert_qa.manage',
    permissionDescKey: 'permissions.expert_qa.manage.desc',
  },
  {
    id: 'club',
    path: '/admin/club',
    hash: '#/admin/club',
    labelKey: 'admin.nav.club',
    requirement: ['settings.manage', 'requests.manage'],
    sectionPermissionKey: 'club.manage',
    permissionDescKey: 'permissions.club.manage.desc',
  },
  {
    id: 'comments',
    path: '/admin/comments',
    hash: '#/admin/comments',
    labelKey: 'admin.nav.comments',
    requirement: 'comments.moderate',
    sectionPermissionKey: 'comments.moderate',
    permissionDescKey: 'permissions.comments.moderate.desc',
  },
  {
    id: 'users',
    path: '/admin/users',
    hash: '#/admin/users',
    labelKey: 'admin.nav.users',
    requirement: 'users.manage',
    sectionPermissionKey: 'users.manage',
    permissionDescKey: 'permissions.users.manage.desc',
  },
  {
    id: 'layout',
    path: '/admin/layout',
    hash: '#/admin/layout',
    labelKey: 'admin.nav.layout',
    requirement: 'layout.manage',
    sectionPermissionKey: 'layout.manage',
    permissionDescKey: 'permissions.layout.manage.desc',
  },
  {
    id: 'portals',
    path: '/admin/portals',
    hash: '#/admin/portals',
    labelKey: 'admin.nav.portals',
    requirement: 'portals.manage',
    sectionPermissionKey: 'portals.manage',
    permissionDescKey: 'permissions.portals.manage.desc',
  },
  {
    id: 'settings',
    path: '/admin/settings',
    hash: '#/admin/settings',
    labelKey: 'admin.nav.settings',
    requirement: 'settings.manage',
    sectionPermissionKey: 'settings.manage',
    permissionDescKey: 'permissions.settings.manage.desc',
  },
  {
    id: 'storage-test',
    path: '/admin/storage-test',
    hash: '#/admin/storage-test',
    labelKey: 'admin.nav.storageTest',
    requirement: ['content.manage', 'settings.manage'],
    sectionPermissionKey: 'storage_test.manage',
    permissionDescKey: 'permissions.storage_test.manage.desc',
  },
  {
    id: 'backup',
    path: '/admin/backup',
    hash: '#/admin/backup',
    labelKey: 'admin.nav.backup',
    requirement: 'backup.manage',
    sectionPermissionKey: 'backup.manage',
    permissionDescKey: 'permissions.backup.manage.desc',
  },
  {
    id: 'staff',
    path: '/admin/staff',
    hash: '#/admin/staff',
    labelKey: 'admin.nav.staff',
    requirement: 'superadmin',
    permissionDescKey: 'admin.home.superAdminSectionDesc',
  },
] as const;

export function findAdminRouteSpec(normalizedPath: string): AdminRouteSpec | null {
  const lower = normalizedPath.toLowerCase();
  const exact = ADMIN_ROUTES.find((item) => item.path.toLowerCase() === lower);
  if (exact) {
    return exact;
  }
  if (
    lower === '/admin/content/new' ||
    lower === '/admin/content/smart-import' ||
    /^\/admin\/content\/edit\/\d+$/.test(lower)
  ) {
    return ADMIN_ROUTES.find((item) => item.id === 'content') ?? null;
  }
  return null;
}

export function canSeeAdminNavItem(
  user: AppUser | null,
  userPermissions: readonly PermissionKey[],
  requirement: AdminAccessRequirement,
): boolean {
  if (!user || !user.isActive) {
    return false;
  }
  if (user.role === 'Member') {
    return false;
  }
  if (requirement === 'shell') {
    return true;
  }
  if (user.role === 'SuperAdmin') {
    return true;
  }
  if (requirement === 'superadmin') {
    return false;
  }
  if (Array.isArray(requirement)) {
    return requirement.some((key) => userPermissions.includes(key));
  }
  return userPermissions.includes(requirement as PermissionKey);
}

export function canAccessAdminRouteSpec(
  user: AppUser | null,
  userPermissions: readonly PermissionKey[],
  spec: AdminRouteSpec,
): boolean {
  if (!user || !user.isActive || user.role === 'Member') {
    return false;
  }
  if (spec.requirement === 'shell') {
    return true;
  }
  if (user.role === 'SuperAdmin') {
    return true;
  }
  if (spec.requirement === 'superadmin') {
    return false;
  }
  if (spec.sectionPermissionKey) {
    return userPermissions.includes(spec.sectionPermissionKey);
  }
  return canSeeAdminNavItem(user, userPermissions, spec.requirement);
}

export function getPermissionLabelKey(key: PermissionKey): ResourceKey {
  return `permissions.${key}.label` as ResourceKey;
}

export function getPermissionDescKey(key: PermissionKey): ResourceKey {
  return `permissions.${key}.desc` as ResourceKey;
}
