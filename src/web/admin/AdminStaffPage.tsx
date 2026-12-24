import {
  Edit3,
  KeyRound,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserCog,
  UserMinus,
  UserPlus,
  UserX,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type { AppUser } from '../../core/domain/auth';
import {
  ALL_SECTION_PERMISSION_KEYS,
  type PermissionKey,
} from '../../core/domain/permissions';
import type { StaffAccountWithPermissions } from '../../core/services/staffManagementService';
import { useAuth } from '../auth/AuthContext';
import {
  Alert,
  Button,
  FormField,
  Modal,
  Table,
  Tag,
  type TableColumn,
} from '../components/ui';
import { toPersianDigits } from '../resources/formatters';
import type { ResourceKey } from '../resources/fa';
import { t } from '../resources/i18n';
import { navigateToHash } from '../router/HashRouter';
import { appContainer } from '../services/appContainer';
import { AdminLayout } from './AdminLayout';
import {
  ADMIN_PERMISSION_GROUPS,
  ADMIN_ROUTES,
  getPermissionDescKey,
  getPermissionLabelKey,
} from './adminNavConfig';

interface AdminStaffPageProps {
  currentRoute: string;
}

type AddStaffModalMode = 'create' | 'promote';

const TOTAL_ASSIGNABLE_SECTIONS = ALL_SECTION_PERMISSION_KEYS.length;
const TOTAL_SUPERADMIN_SECTIONS = ADMIN_ROUTES.filter((r) => r.id !== 'home').length;

function readPromoteUserIdFromHash(): number | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const rawHash = window.location.hash || '';
  const queryIndex = rawHash.indexOf('?');
  if (queryIndex === -1) {
    return null;
  }
  const params = new URLSearchParams(rawHash.slice(queryIndex + 1));
  const raw = params.get('promoteUserId');
  if (!raw) {
    return null;
  }
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function AdminStaffPage({ currentRoute }: AdminStaffPageProps) {
  const { currentUser } = useAuth();
  const [items, setItems] = useState<StaffAccountWithPermissions[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error' | 'info';
    title?: string;
    message: string;
    tempPassword?: string;
  } | null>(null);

  // Add / Promote Staff Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [addMode, setAddMode] = useState<AddStaffModalMode>('create');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [selectedPermissions, setSelectedPermissions] = useState<PermissionKey[]>([]);
  const [createError, setCreateError] = useState<string | null>(null);
  const [isSubmittingCreate, setIsSubmittingCreate] = useState(false);

  // Promote mode state
  const [promoteSearch, setPromoteSearch] = useState('');
  const [promotableMembers, setPromotableMembers] = useState<AppUser[]>([]);
  const [isLoadingMembers, setIsLoadingMembers] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState<number | null>(null);

  // Edit Permissions Modal
  const [editingTarget, setEditingTarget] = useState<StaffAccountWithPermissions | null>(null);
  const [editPermissions, setEditPermissions] = useState<PermissionKey[]>([]);
  const [editError, setEditError] = useState<string | null>(null);
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);

  // Edit Staff Details Modal
  const [editingDetailsTarget, setEditingDetailsTarget] =
    useState<StaffAccountWithPermissions | null>(null);
  const [editDetailName, setEditDetailName] = useState('');
  const [editDetailEmail, setEditDetailEmail] = useState('');
  const [editDetailPhone, setEditDetailPhone] = useState('');
  const [editDetailsError, setEditDetailsError] = useState<string | null>(null);
  const [isSubmittingDetails, setIsSubmittingDetails] = useState(false);

  // Demote / Permanent Delete confirmation modals
  const [demoteTarget, setDemoteTarget] = useState<StaffAccountWithPermissions | null>(null);
  const [isSubmittingDemote, setIsSubmittingDemote] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<StaffAccountWithPermissions | null>(null);
  const [isSubmittingDelete, setIsSubmittingDelete] = useState(false);

  const activeSuperAdminCount = useMemo(
    () =>
      items.filter(
        (item) => item.user.role === 'SuperAdmin' && item.user.isActive && !item.user.isDeleted,
      ).length,
    [items],
  );

  const loadStaff = useCallback(async () => {
    setIsLoading(true);
    try {
      const result = await appContainer.staffManagementService.listStaffAccounts(currentUser);
      if (result.ok && result.items) {
        setItems(result.items);
      }
    } finally {
      setIsLoading(false);
    }
  }, [currentUser]);

  const loadPromotableMembers = useCallback(
    async (query: string) => {
      setIsLoadingMembers(true);
      try {
        const res = await appContainer.staffManagementService.listPromotableMembers(
          currentUser,
          query,
        );
        if (res.ok && res.items) {
          setPromotableMembers(res.items);
        } else {
          setPromotableMembers([]);
        }
      } finally {
        setIsLoadingMembers(false);
      }
    },
    [currentUser],
  );

  useEffect(() => {
    void loadStaff();
  }, [loadStaff]);

  // Reload member list whenever modal is open in promote mode or search changes
  useEffect(() => {
    if (!createOpen || addMode !== 'promote') {
      return;
    }
    void loadPromotableMembers(promoteSearch);
  }, [createOpen, addMode, promoteSearch, loadPromotableMembers]);

  // Deep-link from AdminUsersPage: #/admin/staff?promoteUserId=<id>
  useEffect(() => {
    const promoteUserId = readPromoteUserIdFromHash();
    if (!promoteUserId) {
      return;
    }
    setAddMode('promote');
    setPromoteSearch('');
    setSelectedMemberId(promoteUserId);
    setSelectedPermissions([]);
    setCreateError(null);
    setCreateOpen(true);
    navigateToHash('/admin/staff', { replace: true });
  }, [currentRoute]);

  const togglePermissionInList = (
    list: PermissionKey[],
    key: PermissionKey,
  ): PermissionKey[] =>
    list.includes(key) ? list.filter((item) => item !== key) : [...list, key];

  const handleOpenCreate = (initialMode: AddStaffModalMode = 'create') => {
    setAddMode(initialMode);
    setDisplayName('');
    setEmail('');
    setPhoneNumber('');
    setPromoteSearch('');
    setSelectedMemberId(null);
    setSelectedPermissions([]);
    setCreateError(null);
    setCreateOpen(true);
  };

  const handleSwitchAddMode = (mode: AddStaffModalMode) => {
    setAddMode(mode);
    setCreateError(null);
  };

  const handleCreateOrPromoteSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setCreateError(null);

    if (addMode === 'promote') {
      if (!selectedMemberId) {
        setCreateError(t('admin.staff.promote.selectMemberRequired'));
        return;
      }
      setIsSubmittingCreate(true);
      try {
        const res = await appContainer.staffManagementService.promoteMemberToStaff(
          currentUser,
          selectedMemberId,
          selectedPermissions,
        );
        if (!res.ok || !res.item) {
          setCreateError(
            res.messageKey ? t(res.messageKey as ResourceKey) : t('admin.forbidden.title'),
          );
          return;
        }
        setCreateOpen(false);
        setSelectedMemberId(null);
        setFeedback({
          variant: 'success',
          message: t('admin.staff.feedback.promoted', {
            name: res.item.user.displayName,
          }),
        });
        await loadStaff();
      } finally {
        setIsSubmittingCreate(false);
      }
      return;
    }

    setIsSubmittingCreate(true);
    try {
      const res = await appContainer.staffManagementService.createStaffAccount(currentUser, {
        displayName,
        email,
        phoneNumber,
        permissions: selectedPermissions,
      });

      if (!res.ok || !res.item) {
        setCreateError(
          res.messageKey ? t(res.messageKey as ResourceKey) : t('admin.forbidden.title'),
        );
        return;
      }

      setCreateOpen(false);
      if (res.tempPassword && res.item.user.email) {
        setFeedback({
          variant: 'success',
          title: t('admin.staff.tempPasswordAlertTitle'),
          message: t('admin.staff.tempPasswordAlertBody', {
            email: res.item.user.email,
          }),
          tempPassword: res.tempPassword,
        });
      } else {
        setFeedback({
          variant: 'success',
          message: t('admin.staff.tempPasswordPhoneCreated'),
        });
      }
      await loadStaff();
    } finally {
      setIsSubmittingCreate(false);
    }
  };

  const handleOpenEditPermissions = (row: StaffAccountWithPermissions) => {
    setEditingTarget(row);
    setEditPermissions([...row.permissions]);
    setEditError(null);
  };

  const handleSavePermissions = async () => {
    if (!editingTarget) return;
    setEditError(null);
    setIsSubmittingEdit(true);

    try {
      const res = await appContainer.staffManagementService.updateStaffPermissions(
        currentUser,
        editingTarget.user.id,
        editPermissions,
      );
      if (!res.ok) {
        setEditError(
          res.messageKey ? t(res.messageKey as ResourceKey) : t('admin.forbidden.title'),
        );
        return;
      }

      setEditingTarget(null);
      setFeedback({
        variant: 'success',
        message: t('admin.staff.feedback.permissionsUpdated'),
      });
      await loadStaff();
    } finally {
      setIsSubmittingEdit(false);
    }
  };

  const handleOpenEditDetails = (row: StaffAccountWithPermissions) => {
    setEditingDetailsTarget(row);
    setEditDetailName(row.user.displayName);
    setEditDetailEmail(row.user.email ?? '');
    setEditDetailPhone(row.user.phoneNumber ?? '');
    setEditDetailsError(null);
  };

  const handleSaveDetails = async (event: FormEvent) => {
    event.preventDefault();
    if (!editingDetailsTarget) return;
    setEditDetailsError(null);
    setIsSubmittingDetails(true);

    try {
      const res = await appContainer.staffManagementService.updateStaffDetails(
        currentUser,
        editingDetailsTarget.user.id,
        {
          displayName: editDetailName,
          email: editDetailEmail,
          phoneNumber: editDetailPhone,
        },
      );
      if (!res.ok) {
        setEditDetailsError(
          res.messageKey ? t(res.messageKey as ResourceKey) : t('admin.forbidden.title'),
        );
        return;
      }

      setEditingDetailsTarget(null);
      setFeedback({
        variant: 'success',
        message: t('admin.staff.feedback.detailsUpdated'),
      });
      await loadStaff();
    } finally {
      setIsSubmittingDetails(false);
    }
  };

  const handleToggleActive = async (row: StaffAccountWithPermissions) => {
    const res = await appContainer.staffManagementService.toggleStaffActive(
      currentUser,
      row.user.id,
      !row.user.isActive,
    );
    if (!res.ok) {
      setFeedback({
        variant: 'error',
        message: res.messageKey ? t(res.messageKey as ResourceKey) : t('admin.forbidden.title'),
      });
      return;
    }

    setFeedback({
      variant: 'success',
      message: t('admin.staff.feedback.statusUpdated'),
    });
    await loadStaff();
  };

  const handleConfirmDemote = async () => {
    if (!demoteTarget) return;
    setIsSubmittingDemote(true);
    try {
      const res = await appContainer.staffManagementService.demoteStaffToMember(
        currentUser,
        demoteTarget.user.id,
      );
      if (!res.ok) {
        setFeedback({
          variant: 'error',
          message: res.messageKey ? t(res.messageKey as ResourceKey) : t('admin.forbidden.title'),
        });
      } else {
        setFeedback({
          variant: 'success',
          message: t('admin.staff.feedback.demoted', {
            name: demoteTarget.user.displayName,
          }),
        });
        await loadStaff();
      }
      setDemoteTarget(null);
    } finally {
      setIsSubmittingDemote(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsSubmittingDelete(true);
    try {
      const res = await appContainer.staffManagementService.deleteStaffAccountPermanently(
        currentUser,
        deleteTarget.user.id,
      );
      if (!res.ok) {
        setFeedback({
          variant: 'error',
          message: res.messageKey ? t(res.messageKey as ResourceKey) : t('admin.forbidden.title'),
        });
      } else {
        setFeedback({
          variant: 'success',
          message: t('admin.staff.feedback.deleted', {
            name: deleteTarget.user.displayName,
          }),
        });
        await loadStaff();
      }
      setDeleteTarget(null);
    } finally {
      setIsSubmittingDelete(false);
    }
  };

  const columns: TableColumn<StaffAccountWithPermissions>[] = [
    {
      key: 'displayName',
      header: t('admin.staff.col.displayName'),
      render: (row) => (
        <div className="space-y-0.5">
          <p className="font-semibold text-[var(--color-text)]">{row.user.displayName}</p>
          {row.user.id === currentUser?.id && (
            <span className="text-[11px] text-[var(--color-primary)]">
              {t('admin.staff.protectedSelfHint')}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'contact',
      header: t('admin.staff.col.contact'),
      render: (row) => (
        <div
          dir="ltr"
          className="font-mono text-xs text-[var(--color-muted)] space-y-0.5 text-left"
        >
          {row.user.email && <p>{row.user.email}</p>}
          {row.user.phoneNumber && <p>{row.user.phoneNumber}</p>}
        </div>
      ),
    },
    {
      key: 'role',
      header: t('admin.staff.col.role'),
      render: (row) => (
        <Tag
          label={
            row.user.role === 'SuperAdmin'
              ? t('admin.role.SuperAdmin')
              : t('admin.role.Staff')
          }
          variant={row.user.role === 'SuperAdmin' ? 'accent' : 'primary'}
        />
      ),
    },
    {
      key: 'permissions',
      header: t('admin.staff.col.permissions'),
      render: (row) => {
        if (row.user.role === 'SuperAdmin') {
          return (
            <Tag
              label={t('admin.staff.allPermissionsTag', {
                count: toPersianDigits(TOTAL_SUPERADMIN_SECTIONS),
              })}
              variant="success"
            />
          );
        }
        if (row.permissions.length === 0) {
          return <Tag label={t('admin.staff.noPermissionsTag')} variant="warning" />;
        }
        return (
          <div className="flex flex-wrap gap-1.5 max-w-xs">
            <Tag
              label={t('admin.staff.permissionsOfTotalTag', {
                count: toPersianDigits(row.permissions.length),
                total: toPersianDigits(TOTAL_ASSIGNABLE_SECTIONS),
              })}
              variant="primary"
            />
            {row.permissions.slice(0, 3).map((perm) => (
              <Tag key={perm} label={t(getPermissionLabelKey(perm))} variant="neutral" />
            ))}
          </div>
        );
      },
    },
    {
      key: 'status',
      header: t('admin.staff.col.status'),
      render: (row) => (
        <Tag
          label={
            row.user.isActive
              ? t('admin.staff.statusActive')
              : t('admin.staff.statusInactive')
          }
          variant={row.user.isActive ? 'success' : 'warning'}
        />
      ),
    },
    {
      key: 'actions',
      header: t('admin.staff.col.actions'),
      render: (row) => {
        const isSelf = row.user.id === currentUser?.id;
        const isLastActiveSuperAdmin =
          row.user.role === 'SuperAdmin' && row.user.isActive && activeSuperAdminCount <= 1;
        const canRunDestructive = !isSelf && !isLastActiveSuperAdmin;

        return (
          <div className="flex flex-wrap items-center gap-1.5">
            {row.user.role === 'Staff' && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleOpenEditPermissions(row)}
                startIcon={<KeyRound className="w-3.5 h-3.5" />}
              >
                {t('admin.staff.editPermissionsAction')}
              </Button>
            )}
            {!isSelf && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleOpenEditDetails(row)}
                startIcon={<UserCog className="w-3.5 h-3.5" />}
              >
                {t('admin.staff.editDetailsAction')}
              </Button>
            )}
            {canRunDestructive && (
              <>
                <Button
                  variant={row.user.isActive ? 'secondary' : 'primary'}
                  size="sm"
                  onClick={() => void handleToggleActive(row)}
                  startIcon={
                    row.user.isActive ? (
                      <UserX className="w-3.5 h-3.5" />
                    ) : (
                      <UserCheck className="w-3.5 h-3.5" />
                    )
                  }
                >
                  {row.user.isActive
                    ? t('admin.staff.deactivateAction')
                    : t('admin.staff.activateAction')}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setDemoteTarget(row)}
                  startIcon={<UserMinus className="w-3.5 h-3.5" />}
                >
                  {t('admin.staff.demoteAction')}
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => setDeleteTarget(row)}
                  startIcon={<Trash2 className="w-3.5 h-3.5" />}
                >
                  {t('admin.staff.deleteAction')}
                </Button>
              </>
            )}
          </div>
        );
      },
    },
  ];

  const renderPermissionChecklist = (
    selected: PermissionKey[],
    onChange: (next: PermissionKey[]) => void,
    idPrefix: string,
  ) => (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-[var(--color-text)]">
            {t('admin.staff.field.permissionsLabel')}
          </span>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[var(--brand-primary-soft)] text-[var(--color-primary)] text-[11px] font-semibold tabular-nums-strict">
            {t('admin.staff.permissionsSelectedCounter', {
              count: toPersianDigits(selected.length),
              total: toPersianDigits(TOTAL_ASSIGNABLE_SECTIONS),
            })}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onChange([...ALL_SECTION_PERMISSION_KEYS])}
          >
            {t('admin.staff.field.selectAll')}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onChange([])}
          >
            {t('admin.staff.field.clearAll')}
          </Button>
        </div>
      </div>

      <div className="space-y-4 max-h-72 overflow-y-auto p-1">
        {ADMIN_PERMISSION_GROUPS.map((group) => {
          const groupSelectedCount = group.permissions.filter((k) =>
            selected.includes(k),
          ).length;

          return (
            <div key={group.id} className="space-y-2">
              <div className="flex items-center justify-between gap-2 px-1">
                <h4 className="text-xs font-bold text-[var(--color-muted)]">
                  {t(group.labelKey)}
                </h4>
                <span className="text-[11px] text-[var(--color-muted)] tabular-nums-strict">
                  {toPersianDigits(groupSelectedCount)} /{' '}
                  {toPersianDigits(group.permissions.length)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {group.permissions.map((key) => {
                  const checked = selected.includes(key);
                  const inputId = `${idPrefix}-${key}`;
                  return (
                    <label
                      key={key}
                      htmlFor={inputId}
                      className={`flex items-start gap-2.5 p-2.5 rounded-[var(--radius-control)] border cursor-pointer transition-colors ${
                        checked
                          ? 'border-[var(--color-primary)] bg-[var(--brand-primary-soft)]/50'
                          : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-alt)]'
                      }`}
                    >
                      <input
                        id={inputId}
                        type="checkbox"
                        checked={checked}
                        onChange={() => onChange(togglePermissionInList(selected, key))}
                        className="mt-1 w-4 h-4 accent-[var(--color-primary)] shrink-0"
                      />
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-xs font-semibold text-[var(--color-text)]">
                          {t(getPermissionLabelKey(key))}
                        </p>
                        <p className="text-[11px] text-[var(--color-muted)] leading-snug">
                          {t(getPermissionDescKey(key))}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <AdminLayout currentRoute={currentRoute}>
      <div className="space-y-6">
        <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <h1 className="text-xl sm:text-2xl font-bold text-[var(--color-text)] flex items-center gap-2">
              <ShieldCheck
                className="w-6 h-6 text-[var(--color-primary)] shrink-0"
                aria-hidden="true"
              />
              <span>{t('admin.staff.title')}</span>
            </h1>
            <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
              {t('admin.staff.subtitle')}
            </p>
          </div>

          <Button
            variant="primary"
            onClick={() => handleOpenCreate('create')}
            startIcon={<UserPlus className="w-4 h-4" />}
          >
            {t('admin.staff.createButton')}
          </Button>
        </section>

        {feedback && (
          <div className="space-y-2">
            <Alert
              variant={feedback.variant}
              title={feedback.title}
              message={feedback.message}
              onDismiss={() => setFeedback(null)}
            />
            {feedback.tempPassword && (
              <div className="p-4 rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs sm:text-sm font-semibold text-[var(--color-text)]">
                  {t('setup.tempPasswordLabel')}:
                </span>
                <code
                  dir="ltr"
                  className="px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] font-mono text-sm font-bold text-[var(--color-primary)] select-all"
                >
                  {feedback.tempPassword}
                </code>
              </div>
            )}
          </div>
        )}

        <Table
          columns={columns}
          rows={isLoading ? [] : items}
          getRowKey={(row) => String(row.user.id)}
        />
      </div>

      {/* Add / Promote Staff Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={t('admin.staff.modal.createTitle')}
      >
        <form onSubmit={(e) => void handleCreateOrPromoteSubmit(e)} className="space-y-4">
          {/* 2-Mode Switcher */}
          <div
            role="tablist"
            className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-1 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={addMode === 'create'}
              onClick={() => handleSwitchAddMode('create')}
              className={`px-3 py-2 rounded-[var(--radius-control)] text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                addMode === 'create'
                  ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] shadow-sm'
                  : 'text-[var(--color-text)] hover:bg-[var(--color-surface)]'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t('admin.staff.modal.modeCreate')}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={addMode === 'promote'}
              onClick={() => handleSwitchAddMode('promote')}
              className={`px-3 py-2 rounded-[var(--radius-control)] text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                addMode === 'promote'
                  ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)] shadow-sm'
                  : 'text-[var(--color-text)] hover:bg-[var(--color-surface)]'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t('admin.staff.modal.modePromote')}</span>
            </button>
          </div>

          {createError && <Alert variant="error" message={createError} />}

          {addMode === 'create' ? (
            <>
              <FormField
                id="staff-create-displayName"
                label={t('admin.staff.field.displayName')}
                value={displayName}
                onChange={setDisplayName}
                placeholder={t('admin.staff.field.displayNamePlaceholder')}
                required
              />

              <FormField
                id="staff-create-email"
                label={t('admin.staff.field.email')}
                type="email"
                value={email}
                onChange={setEmail}
                placeholder={t('admin.staff.field.emailPlaceholder')}
              />

              <FormField
                id="staff-create-phone"
                label={t('admin.staff.field.phone')}
                value={phoneNumber}
                onChange={setPhoneNumber}
                placeholder={t('admin.staff.field.phonePlaceholder')}
                hint={t('admin.staff.field.contactHint')}
              />
            </>
          ) : (
            <div className="space-y-3">
              <div className="relative">
                <FormField
                  id="staff-promote-search"
                  label={t('admin.staff.promote.searchLabel')}
                  type="search"
                  value={promoteSearch}
                  onChange={setPromoteSearch}
                  placeholder={t('admin.staff.promote.searchPlaceholder')}
                />
              </div>

              <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)]/50 max-h-44 overflow-y-auto divide-y divide-[var(--color-border)]">
                {isLoadingMembers ? (
                  <p className="p-3 text-xs text-[var(--color-muted)] text-center">
                    {t('admin.staff.promote.loadingMembers')}
                  </p>
                ) : promotableMembers.length === 0 ? (
                  <div className="p-4 text-xs text-[var(--color-muted)] flex items-center justify-center gap-2">
                    <Search className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{t('admin.staff.promote.noMembers')}</span>
                  </div>
                ) : (
                  promotableMembers.map((member) => {
                    const isSelected = selectedMemberId === member.id;
                    return (
                      <button
                        key={member.id}
                        type="button"
                        onClick={() => setSelectedMemberId(member.id)}
                        className={`w-full px-3 py-2.5 text-start flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[var(--brand-primary-soft)] text-[var(--color-text)]'
                            : 'hover:bg-[var(--color-surface)] text-[var(--color-text)]'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate">{member.displayName}</p>
                          <p
                            dir="ltr"
                            className="text-[11px] font-mono text-[var(--color-muted)] truncate text-left"
                          >
                            {[member.email, member.phoneNumber].filter(Boolean).join(' • ')}
                          </p>
                        </div>
                        <span
                          className={`w-4 h-4 rounded-full border-2 shrink-0 flex items-center justify-center ${
                            isSelected
                              ? 'border-[var(--color-primary)] bg-[var(--color-primary)]'
                              : 'border-[var(--color-border-strong)]'
                          }`}
                          aria-hidden="true"
                        >
                          {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              <p className="text-[11px] text-[var(--color-muted)] leading-relaxed">
                {t('admin.staff.promote.selectedHint')}
              </p>
            </div>
          )}

          {renderPermissionChecklist(
            selectedPermissions,
            setSelectedPermissions,
            addMode === 'create' ? 'create-perm' : 'promote-perm',
          )}

          <div className="pt-2 flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setCreateOpen(false)}
            >
              {t('admin.staff.modal.cancel')}
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={isSubmittingCreate || (addMode === 'promote' && !selectedMemberId)}
            >
              {addMode === 'promote'
                ? t('admin.staff.promote.submit')
                : t('admin.staff.modal.submitCreate')}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Staff Permissions Modal */}
      <Modal
        open={editingTarget !== null}
        onClose={() => setEditingTarget(null)}
        title={t('admin.staff.modal.editTitle', {
          name: editingTarget?.user.displayName ?? '',
        })}
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setEditingTarget(null)}
            >
              {t('admin.staff.modal.cancel')}
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={isSubmittingEdit}
              onClick={() => void handleSavePermissions()}
            >
              {t('admin.staff.modal.submitSave')}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {editError && <Alert variant="error" message={editError} />}
          {renderPermissionChecklist(editPermissions, setEditPermissions, 'edit-perm')}
        </div>
      </Modal>

      {/* Edit Staff Details Modal */}
      <Modal
        open={editingDetailsTarget !== null}
        onClose={() => setEditingDetailsTarget(null)}
        title={t('admin.staff.modal.editDetailsTitle', {
          name: editingDetailsTarget?.user.displayName ?? '',
        })}
      >
        <form onSubmit={(e) => void handleSaveDetails(e)} className="space-y-4">
          {editDetailsError && <Alert variant="error" message={editDetailsError} />}

          <FormField
            id="staff-edit-displayName"
            label={t('admin.staff.field.displayName')}
            value={editDetailName}
            onChange={setEditDetailName}
            placeholder={t('admin.staff.field.displayNamePlaceholder')}
            required
          />

          <FormField
            id="staff-edit-email"
            label={t('admin.staff.field.email')}
            type="email"
            value={editDetailEmail}
            onChange={setEditDetailEmail}
            placeholder={t('admin.staff.field.emailPlaceholder')}
          />

          <FormField
            id="staff-edit-phone"
            label={t('admin.staff.field.phone')}
            value={editDetailPhone}
            onChange={setEditDetailPhone}
            placeholder={t('admin.staff.field.phonePlaceholder')}
            hint={t('admin.staff.field.editContactHint')}
          />

          <div className="pt-2 flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setEditingDetailsTarget(null)}
            >
              {t('admin.staff.modal.cancel')}
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={isSubmittingDetails}
              startIcon={<Edit3 className="w-3.5 h-3.5" />}
            >
              {t('admin.staff.modal.submitSaveDetails')}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Demote Staff to Member Confirm Modal */}
      <Modal
        open={demoteTarget !== null}
        onClose={() => setDemoteTarget(null)}
        title={t('admin.staff.confirm.demoteTitle')}
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setDemoteTarget(null)}
            >
              {t('admin.staff.modal.cancel')}
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={isSubmittingDemote}
              onClick={() => void handleConfirmDemote()}
            >
              {t('admin.staff.confirm.demoteSubmit')}
            </Button>
          </>
        }
      >
        <p className="text-sm text-[var(--color-text)] leading-relaxed">
          {t('admin.staff.confirm.demoteBody', {
            name: demoteTarget?.user.displayName ?? '',
          })}
        </p>
      </Modal>

      {/* Permanent Hard Delete Confirm Modal */}
      <Modal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title={t('admin.staff.confirm.deleteTitle')}
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setDeleteTarget(null)}
            >
              {t('admin.staff.modal.cancel')}
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={isSubmittingDelete}
              onClick={() => void handleConfirmDelete()}
            >
              {t('admin.staff.confirm.deleteSubmit')}
            </Button>
          </>
        }
      >
        <p className="text-sm text-[var(--color-text)] leading-relaxed">
          {t('admin.staff.confirm.deleteBody', {
            name: deleteTarget?.user.displayName ?? '',
          })}
        </p>
      </Modal>
    </AdminLayout>
  );
}
