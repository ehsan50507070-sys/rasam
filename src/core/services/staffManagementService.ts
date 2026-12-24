import type { IAdminRepository } from '../abstractions/adminRepository';
import type { IClock } from '../abstractions/IClock';
import type { ILogger } from '../abstractions/ILogger';
import type { IPasswordHasher } from '../abstractions/passwordHasher';
import type { AppUser } from '../domain/auth';
import type { PermissionKey } from '../domain/permissions';
import {
  DISPLAY_NAME_MAX_LENGTH,
  isValidEmail,
  normalizeEmail,
} from './authService';
import { normalizeDigits, normalizeIranMobile } from './identifierService';
import {
  filterValidPermissionKeys,
  PermissionPolicyService,
} from './permissionPolicyService';

export interface StaffAccountWithPermissions {
  user: AppUser;
  permissions: PermissionKey[];
}

export interface CreateStaffInput {
  displayName: string;
  email?: string;
  phoneNumber?: string;
  permissions: readonly string[];
}

export interface UpdateStaffDetailsInput {
  displayName: string;
  email?: string;
  phoneNumber?: string;
}

export type StaffActionErrorCode =
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'INVALID_DISPLAY_NAME'
  | 'MISSING_CONTACT'
  | 'INVALID_EMAIL'
  | 'INVALID_PHONE'
  | 'EMAIL_ALREADY_EXISTS'
  | 'PHONE_ALREADY_EXISTS'
  | 'TARGET_NOT_FOUND'
  | 'INVALID_TARGET_ROLE'
  | 'CANNOT_DEACTIVATE_SELF'
  | 'CANNOT_DEMOTE_SELF'
  | 'CANNOT_DELETE_SELF'
  | 'LAST_SUPERADMIN'
  | 'CANNOT_MODIFY_DELETED_USER'
  | 'DELETE_NOT_SUPPORTED';

export interface StaffListResult {
  ok: boolean;
  statusCode: 200 | 403 | 404;
  items?: StaffAccountWithPermissions[];
  errorCode?: StaffActionErrorCode;
  messageKey?: string;
}

export interface PromotableMemberListResult {
  ok: boolean;
  statusCode: 200 | 403 | 404;
  items?: AppUser[];
  errorCode?: StaffActionErrorCode;
  messageKey?: string;
}

export interface CreateStaffResult {
  ok: boolean;
  statusCode: 200 | 400 | 403 | 404;
  item?: StaffAccountWithPermissions;
  tempPassword?: string;
  errorCode?: StaffActionErrorCode;
  messageKey?: string;
}

export interface StaffMutationResult {
  ok: boolean;
  statusCode: 200 | 400 | 403 | 404;
  item?: StaffAccountWithPermissions;
  errorCode?: StaffActionErrorCode;
  messageKey?: string;
}

function generateSecureTemporaryPassword(
  passwordHasher: IPasswordHasher,
  length = 12,
): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
  const raw = passwordHasher.generateSecureRandomToken(length * 2);
  let output = '';

  for (let i = 0; i < length; i += 1) {
    const code = raw.charCodeAt(i % raw.length) + i * 17;
    output += alphabet[code % alphabet.length];
  }

  return output;
}

export class StaffManagementService {
  private readonly repository: IAdminRepository;
  private readonly passwordHasher: IPasswordHasher;
  private readonly clock: IClock;
  private readonly logger: ILogger;
  private readonly policyService: PermissionPolicyService;

  constructor(
    repository: IAdminRepository,
    passwordHasher: IPasswordHasher,
    clock: IClock,
    logger: ILogger,
    policyService: PermissionPolicyService,
  ) {
    this.repository = repository;
    this.passwordHasher = passwordHasher;
    this.clock = clock;
    this.logger = logger;
    this.policyService = policyService;
  }

  private async hasOtherActiveSuperAdmin(excludeUserId: number): Promise<boolean> {
    const allUsers = await this.repository.getAllUsers();
    return allUsers.some(
      (u) => u.role === 'SuperAdmin' && u.isActive && !u.isDeleted && u.id !== excludeUserId,
    );
  }

  public async listStaffAccounts(actor: AppUser | null): Promise<StaffListResult> {
    const auth = this.policyService.authorizeSuperAdminOnly(actor, '#/admin/staff');
    if (!auth.allowed) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey: auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    const allUsers = await this.repository.getAllUsers();
    const staffAndAdmins = allUsers
      .filter((u) => (u.role === 'SuperAdmin' || u.role === 'Staff') && !u.isDeleted)
      .sort((a, b) => {
        if (a.role !== b.role) {
          return a.role === 'SuperAdmin' ? -1 : 1;
        }
        return a.id - b.id;
      });

    const items: StaffAccountWithPermissions[] = await Promise.all(
      staffAndAdmins.map(async (user) => ({
        user,
        permissions: await this.policyService.getUserSectionPermissions(user),
      })),
    );

    return {
      ok: true,
      statusCode: 200,
      items,
    };
  }

  public async listPromotableMembers(
    actor: AppUser | null,
    search?: string,
  ): Promise<PromotableMemberListResult> {
    const auth = this.policyService.authorizeSuperAdminOnly(actor, '#/admin/staff');
    if (!auth.allowed) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey: auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    const allUsers = await this.repository.getAllUsers();
    const query = normalizeDigits((search ?? '').trim()).toLowerCase();

    const members = allUsers
      .filter((u) => u.role === 'Member' && u.isActive && !u.isDeleted)
      .filter((u) => {
        if (!query) {
          return true;
        }
        const hay = normalizeDigits(
          `${u.displayName} ${u.email ?? ''} ${u.phoneNumber ?? ''}`,
        ).toLowerCase();
        return hay.includes(query);
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id);

    return {
      ok: true,
      statusCode: 200,
      items: members,
    };
  }

  public async promoteMemberToStaff(
    actor: AppUser | null,
    targetUserId: number,
    permissions: readonly string[],
  ): Promise<StaffMutationResult> {
    const auth = this.policyService.authorizeSuperAdminOnly(actor, '#/admin/staff');
    if (!auth.allowed || !actor) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey: auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    const target = await this.repository.getUserById(targetUserId);
    if (!target) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'TARGET_NOT_FOUND',
        messageKey: 'admin.staff.error.targetNotFound',
      };
    }

    if (target.isDeleted === true) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'CANNOT_MODIFY_DELETED_USER',
        messageKey: 'admin.staff.error.cannotModifyDeletedUser',
      };
    }

    if (target.role !== 'Member' || !target.isActive) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_TARGET_ROLE',
        messageKey: 'admin.staff.error.onlyMembersPromotable',
      };
    }

    const updatedUser: AppUser = {
      ...target,
      role: 'Staff',
    };
    await this.repository.updateUser(updatedUser);

    const validKeys = filterValidPermissionKeys(permissions);
    const nowIso = this.clock.nowUtcIso();
    await this.repository.replaceStaffPermissions(
      updatedUser.id,
      validKeys.map((permissionKey) => ({
        userId: updatedUser.id,
        permissionKey,
        grantedAt: nowIso,
        grantedById: actor.id,
      })),
    );

    this.logger.info('ADMIN_MEMBER_PROMOTED_TO_STAFF', {
      actorId: actor.id,
      targetUserId: updatedUser.id,
      permissions: validKeys,
    });

    return {
      ok: true,
      statusCode: 200,
      item: {
        user: updatedUser,
        permissions: validKeys,
      },
    };
  }

  public async createStaffAccount(
    actor: AppUser | null,
    input: CreateStaffInput,
  ): Promise<CreateStaffResult> {
    const auth = this.policyService.authorizeSuperAdminOnly(actor, '#/admin/staff');
    if (!auth.allowed || !actor) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey: auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    const trimmedDisplayName = (input.displayName ?? '').trim();
    if (
      trimmedDisplayName.length === 0 ||
      trimmedDisplayName.length > DISPLAY_NAME_MAX_LENGTH
    ) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_DISPLAY_NAME',
        messageKey: 'auth.error.invalidDisplayName',
      };
    }

    const rawEmail = (input.email ?? '').trim();
    const rawPhone = (input.phoneNumber ?? '').trim();
    if (!rawEmail && !rawPhone) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'MISSING_CONTACT',
        messageKey: 'admin.staff.error.missingContact',
      };
    }

    let email: string | null = null;
    let normalizedEmail: string | null = null;
    if (rawEmail) {
      if (!isValidEmail(rawEmail)) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'INVALID_EMAIL',
          messageKey: 'auth.error.invalidEmail',
        };
      }
      email = rawEmail;
      normalizedEmail = normalizeEmail(rawEmail);
      const existingEmail = await this.repository.getUserByNormalizedEmail(normalizedEmail);
      if (existingEmail) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'EMAIL_ALREADY_EXISTS',
          messageKey: 'auth.error.emailAlreadyExists',
        };
      }
    }

    let phoneNumber: string | null = null;
    let normalizedPhoneNumber: string | null = null;
    if (rawPhone) {
      const normalized = normalizeIranMobile(rawPhone);
      if (!normalized) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'INVALID_PHONE',
          messageKey: 'auth.error.invalidPhone',
        };
      }
      phoneNumber = normalized;
      normalizedPhoneNumber = normalized;
      const existingPhone = await this.repository.getUserByNormalizedPhoneNumber(
        normalizedPhoneNumber,
      );
      if (existingPhone) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'PHONE_ALREADY_EXISTS',
          messageKey: 'auth.otp.error.phoneAlreadyExists',
        };
      }
    }

    let tempPassword: string | undefined;
    let passwordHash: string | null = null;
    let passwordSalt: string | null = null;
    let mustChangePassword = false;

    if (normalizedEmail) {
      tempPassword = generateSecureTemporaryPassword(this.passwordHasher, 12);
      const hashed = await this.passwordHasher.hashPassword(tempPassword);
      passwordHash = hashed.hash;
      passwordSalt = hashed.salt;
      mustChangePassword = true;
    }

    const nowIso = this.clock.nowUtcIso();
    const createdUser = await this.repository.createUser({
      email,
      normalizedEmail,
      emailConfirmed: normalizedEmail !== null,
      phoneNumber,
      normalizedPhoneNumber,
      phoneNumberConfirmed: normalizedPhoneNumber !== null,
      passwordHash,
      passwordSalt,
      displayName: trimmedDisplayName,
      ageGroupId: null,
      personalizationEnabled: true,
      mustChangePassword,
      isActive: true,
      role: 'Staff',
      failedLoginCount: 0,
      lockoutEnd: null,
      createdAt: nowIso,
      lastLoginAt: null,
    });

    const validKeys = filterValidPermissionKeys(input.permissions);
    await this.repository.replaceStaffPermissions(
      createdUser.id,
      validKeys.map((permissionKey) => ({
        userId: createdUser.id,
        permissionKey,
        grantedAt: nowIso,
        grantedById: actor.id,
      })),
    );

    this.logger.info('ADMIN_STAFF_CREATED', {
      actorId: actor.id,
      targetUserId: createdUser.id,
      permissions: validKeys,
    });

    return {
      ok: true,
      statusCode: 200,
      item: {
        user: createdUser,
        permissions: validKeys,
      },
      tempPassword,
    };
  }

  public async updateStaffDetails(
    actor: AppUser | null,
    targetUserId: number,
    input: UpdateStaffDetailsInput,
  ): Promise<StaffMutationResult> {
    const auth = this.policyService.authorizeSuperAdminOnly(actor, '#/admin/staff');
    if (!auth.allowed || !actor) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey: auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    const target = await this.repository.getUserById(targetUserId);
    if (!target) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'TARGET_NOT_FOUND',
        messageKey: 'admin.staff.error.targetNotFound',
      };
    }

    if (target.isDeleted === true) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'CANNOT_MODIFY_DELETED_USER',
        messageKey: 'admin.staff.error.cannotModifyDeletedUser',
      };
    }

    if (target.role !== 'Staff' && target.role !== 'SuperAdmin') {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_TARGET_ROLE',
        messageKey: 'admin.staff.error.invalidRoleTarget',
      };
    }

    const trimmedDisplayName = (input.displayName ?? '').trim();
    if (
      trimmedDisplayName.length === 0 ||
      trimmedDisplayName.length > DISPLAY_NAME_MAX_LENGTH
    ) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_DISPLAY_NAME',
        messageKey: 'auth.error.invalidDisplayName',
      };
    }

    const rawEmail = (input.email ?? '').trim();
    const rawPhone = (input.phoneNumber ?? '').trim();
    if (!rawEmail && !rawPhone) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'MISSING_CONTACT',
        messageKey: 'admin.staff.error.missingContact',
      };
    }

    let email: string | null = null;
    let normalizedEmail: string | null = null;
    if (rawEmail) {
      if (!isValidEmail(rawEmail)) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'INVALID_EMAIL',
          messageKey: 'auth.error.invalidEmail',
        };
      }
      email = rawEmail;
      normalizedEmail = normalizeEmail(rawEmail);
      const existingEmail = await this.repository.getUserByNormalizedEmail(normalizedEmail);
      if (existingEmail && existingEmail.id !== target.id) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'EMAIL_ALREADY_EXISTS',
          messageKey: 'admin.staff.error.duplicateEmail',
        };
      }
    }

    let phoneNumber: string | null = null;
    let normalizedPhoneNumber: string | null = null;
    if (rawPhone) {
      const normalized = normalizeIranMobile(rawPhone);
      if (!normalized) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'INVALID_PHONE',
          messageKey: 'auth.error.invalidPhone',
        };
      }
      phoneNumber = normalized;
      normalizedPhoneNumber = normalized;
      const existingPhone = await this.repository.getUserByNormalizedPhoneNumber(
        normalizedPhoneNumber,
      );
      if (existingPhone && existingPhone.id !== target.id) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'PHONE_ALREADY_EXISTS',
          messageKey: 'admin.staff.error.duplicatePhone',
        };
      }
    }

    const updatedUser: AppUser = {
      ...target,
      displayName: trimmedDisplayName,
      email,
      normalizedEmail,
      emailConfirmed: normalizedEmail !== null,
      phoneNumber,
      normalizedPhoneNumber,
      phoneNumberConfirmed: normalizedPhoneNumber !== null,
    };
    await this.repository.updateUser(updatedUser);

    this.logger.info('ADMIN_STAFF_DETAILS_UPDATED', {
      actorId: actor.id,
      targetUserId: updatedUser.id,
    });

    return {
      ok: true,
      statusCode: 200,
      item: {
        user: updatedUser,
        permissions: await this.policyService.getUserSectionPermissions(updatedUser),
      },
    };
  }

  public async updateStaffPermissions(
    actor: AppUser | null,
    staffUserId: number,
    permissions: readonly string[],
  ): Promise<StaffMutationResult> {
    const auth = this.policyService.authorizeSuperAdminOnly(actor, '#/admin/staff');
    if (!auth.allowed || !actor) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey: auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    const target = await this.repository.getUserById(staffUserId);
    if (!target) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'TARGET_NOT_FOUND',
        messageKey: 'admin.staff.error.targetNotFound',
      };
    }

    if (target.isDeleted === true) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'CANNOT_MODIFY_DELETED_USER',
        messageKey: 'admin.staff.error.cannotModifyDeletedUser',
      };
    }

    if (target.role !== 'Staff') {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_TARGET_ROLE',
        messageKey: 'admin.staff.error.onlyStaffPermissionsEditable',
      };
    }

    const validKeys = filterValidPermissionKeys(permissions);
    const nowIso = this.clock.nowUtcIso();

    await this.repository.replaceStaffPermissions(
      target.id,
      validKeys.map((permissionKey) => ({
        userId: target.id,
        permissionKey,
        grantedAt: nowIso,
        grantedById: actor.id,
      })),
    );

    this.logger.info('ADMIN_STAFF_PERMISSIONS_UPDATED', {
      actorId: actor.id,
      targetUserId: target.id,
      permissions: validKeys,
    });

    return {
      ok: true,
      statusCode: 200,
      item: {
        user: target,
        permissions: validKeys,
      },
    };
  }

  public async toggleStaffActive(
    actor: AppUser | null,
    targetUserId: number,
    isActive: boolean,
  ): Promise<StaffMutationResult> {
    const auth = this.policyService.authorizeSuperAdminOnly(actor, '#/admin/staff');
    if (!auth.allowed || !actor) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey: auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    const target = await this.repository.getUserById(targetUserId);
    if (!target) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'TARGET_NOT_FOUND',
        messageKey: 'admin.staff.error.targetNotFound',
      };
    }

    if (target.isDeleted === true) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'CANNOT_MODIFY_DELETED_USER',
        messageKey: 'admin.staff.error.cannotModifyDeletedUser',
      };
    }

    if (target.role !== 'Staff' && target.role !== 'SuperAdmin') {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_TARGET_ROLE',
        messageKey: 'admin.staff.error.invalidRoleTarget',
      };
    }

    if (!isActive && actor.id === target.id) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'CANNOT_DEACTIVATE_SELF',
        messageKey: 'admin.staff.error.cannotDeactivateSelf',
      };
    }

    if (!isActive && target.role === 'SuperAdmin') {
      const hasOther = await this.hasOtherActiveSuperAdmin(target.id);
      if (!hasOther) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'LAST_SUPERADMIN',
          messageKey: 'admin.staff.error.lastSuperAdmin',
        };
      }
    }

    const updatedUser: AppUser = {
      ...target,
      isActive,
    };
    await this.repository.updateUser(updatedUser);

    if (!isActive) {
      await this.repository.deleteSessionsByUserId(updatedUser.id);
    }

    this.logger.info('ADMIN_STAFF_STATUS_CHANGED', {
      actorId: actor.id,
      targetUserId: updatedUser.id,
      isActive,
    });

    return {
      ok: true,
      statusCode: 200,
      item: {
        user: updatedUser,
        permissions: await this.policyService.getUserSectionPermissions(updatedUser),
      },
    };
  }

  public async demoteStaffToMember(
    actor: AppUser | null,
    targetUserId: number,
  ): Promise<StaffMutationResult> {
    const auth = this.policyService.authorizeSuperAdminOnly(actor, '#/admin/staff');
    if (!auth.allowed || !actor) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey: auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    const target = await this.repository.getUserById(targetUserId);
    if (!target) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'TARGET_NOT_FOUND',
        messageKey: 'admin.staff.error.targetNotFound',
      };
    }

    if (target.isDeleted === true) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'CANNOT_MODIFY_DELETED_USER',
        messageKey: 'admin.staff.error.cannotModifyDeletedUser',
      };
    }

    if (target.role !== 'Staff' && target.role !== 'SuperAdmin') {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_TARGET_ROLE',
        messageKey: 'admin.staff.error.invalidRoleTarget',
      };
    }

    if (actor.id === target.id) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'CANNOT_DEMOTE_SELF',
        messageKey: 'admin.staff.error.cannotDemoteSelf',
      };
    }

    if (target.role === 'SuperAdmin') {
      const hasOther = await this.hasOtherActiveSuperAdmin(target.id);
      if (!hasOther) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'LAST_SUPERADMIN',
          messageKey: 'admin.staff.error.lastSuperAdmin',
        };
      }
    }

    await this.repository.replaceStaffPermissions(target.id, []);

    const updatedUser: AppUser = {
      ...target,
      role: 'Member',
    };
    await this.repository.updateUser(updatedUser);
    await this.repository.deleteSessionsByUserId(updatedUser.id);

    this.logger.info('ADMIN_STAFF_DEMOTED_TO_MEMBER', {
      actorId: actor.id,
      targetUserId: updatedUser.id,
      previousRole: target.role,
    });

    return {
      ok: true,
      statusCode: 200,
      item: {
        user: updatedUser,
        permissions: [],
      },
    };
  }

  public async deleteStaffAccountPermanently(
    actor: AppUser | null,
    targetUserId: number,
  ): Promise<StaffMutationResult> {
    const auth = this.policyService.authorizeSuperAdminOnly(actor, '#/admin/staff');
    if (!auth.allowed || !actor) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey: auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    if (typeof this.repository.deleteUser !== 'function') {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'DELETE_NOT_SUPPORTED',
        messageKey: 'admin.staff.error.deleteNotSupported',
      };
    }

    const target = await this.repository.getUserById(targetUserId);
    if (!target) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'TARGET_NOT_FOUND',
        messageKey: 'admin.staff.error.targetNotFound',
      };
    }

    if (target.role !== 'Staff' && target.role !== 'SuperAdmin') {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_TARGET_ROLE',
        messageKey: 'admin.staff.error.invalidRoleTarget',
      };
    }

    if (actor.id === target.id) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'CANNOT_DELETE_SELF',
        messageKey: 'admin.staff.error.cannotDeleteSelf',
      };
    }

    if (target.role === 'SuperAdmin') {
      const hasOther = await this.hasOtherActiveSuperAdmin(target.id);
      if (!hasOther) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'LAST_SUPERADMIN',
          messageKey: 'admin.staff.error.lastSuperAdmin',
        };
      }
    }

    await this.repository.replaceStaffPermissions(target.id, []);
    await this.repository.deleteSessionsByUserId(target.id);
    await this.repository.deleteUser(target.id);

    this.logger.info('ADMIN_STAFF_DELETED_PERMANENTLY', {
      actorId: actor.id,
      targetUserId: target.id,
      previousRole: target.role,
    });

    return {
      ok: true,
      statusCode: 200,
      item: {
        user: target,
        permissions: [],
      },
    };
  }
}
