import type { IAdminRepository } from '../abstractions/adminRepository';
import type { ILogger } from '../abstractions/ILogger';
import type { AppUser } from '../domain/auth';
import {
  isValidOfficialChannelPlatform,
  validateOfficialChannelUrl,
  type OfficialChannelPlatform,
} from './officialChannelsService';
import { PermissionPolicyService } from './permissionPolicyService';
import { validateCustomIconDataUrl } from './platformIconService';

export const EXTENSION_TRUSTED_CHANNELS_ENABLED_KEY =
  'Extension.TrustedChannelsEnabled' as const;
export const EXTENSION_CULTURAL_VOW_ENABLED_KEY =
  'Extension.CulturalVowEnabled' as const;
export const EXTENSION_EXPERT_QA_ENABLED_KEY =
  'Extension.ExpertQaEnabled' as const;
export const EXTENSION_AI_ASSISTANT_PLACEHOLDER_ENABLED_KEY =
  'Extension.AiAssistantPlaceholderEnabled' as const;
export const EXTENSION_AI_DAILY_QUOTA_PER_USER_KEY =
  'Extension.AiDailyQuotaPerUser' as const;
export const EXTENSION_CLUB_MODULE_ENABLED_KEY =
  'Extension.ClubModuleEnabled' as const;
export const EXTENSION_CLUB_RULES_CONFIG_KEY =
  'Extension.Club.RulesConfig' as const;
export const EXTENSION_CLUB_STORE_ENABLED_KEY =
  'Extension.Club.StoreEnabled' as const;
export const EXTENSION_CLUB_STORE_ITEMS_KEY =
  'Extension.Club.StoreItems' as const;
export const EXTENSION_CLUB_WHEEL_CONFIG_KEY =
  'Extension.Club.WheelConfig' as const;
export const EXTENSION_CLUB_LOTTERIES_KEY =
  'Extension.Club.Lotteries' as const;
export const EXTENSION_ADMIN_EITAA_URL_KEY = 'Extension.AdminEitaaUrl' as const;
export const EXTENSION_TRUSTED_CHANNELS_KEY = 'Extension.TrustedChannels' as const;
export const CULTURAL_VOW_FINANCE_CONFIG_KEY = 'CulturalVow.FinanceConfig' as const;

export const DEFAULT_AI_DAILY_QUOTA_PER_USER = 3;
export const MIN_AI_DAILY_QUOTA_PER_USER = 1;
export const MAX_AI_DAILY_QUOTA_PER_USER = 50;

export type ExtensionToggleKey =
  | typeof EXTENSION_TRUSTED_CHANNELS_ENABLED_KEY
  | typeof EXTENSION_CULTURAL_VOW_ENABLED_KEY
  | typeof EXTENSION_EXPERT_QA_ENABLED_KEY
  | typeof EXTENSION_AI_ASSISTANT_PLACEHOLDER_ENABLED_KEY
  | typeof EXTENSION_CLUB_MODULE_ENABLED_KEY;

export type ChannelAgeGroupKey = 'child' | 'teen' | 'youth';

export const CHANNEL_AGE_GROUP_KEYS: readonly ChannelAgeGroupKey[] = [
  'child',
  'teen',
  'youth',
] as const;

export type TrustedChannelAgeKey = 'all' | ChannelAgeGroupKey;

export const TRUSTED_CHANNEL_AGE_KEYS: readonly TrustedChannelAgeKey[] = [
  'all',
  'child',
  'teen',
  'youth',
] as const;

export interface ExtensionModuleFlags {
  trustedChannelsEnabled: boolean;
  culturalVowEnabled: boolean;
  expertQaEnabled: boolean;
  aiAssistantPlaceholderEnabled: boolean;
  aiDailyQuotaPerUser: number;
  clubModuleEnabled: boolean;
}

export interface TrustedChannelItem {
  id: string;
  platform: OfficialChannelPlatform;
  name: string;
  url: string;
  topic: string;
  /** Canonical multi-select age groups (1..3 items in order child, teen, youth) */
  ageGroups: ChannelAgeGroupKey[];
  /** Legacy single-value projection ('all' when multiple, or the single key) */
  ageGroupKey: TrustedChannelAgeKey;
  description: string;
  isActive: boolean;
  sortOrder: number;
  /** Optional validated raster data URL (PNG/WebP/JPEG, <= 96x96) uploaded by admin */
  customIconDataUrl?: string;
}

export interface TrustedChannelInput {
  id?: string;
  platform: string;
  name: string;
  url: string;
  topic?: string;
  ageGroups?: readonly string[];
  ageGroupKey?: string;
  ageGroup?: string;
  description?: string;
  isActive: boolean;
  sortOrder?: number;
  customIconDataUrl?: string | null;
}

export interface CulturalVowFinanceConfig {
  description: string;
  cardNumber: string;
  shebaNumber: string;
  accountHolder: string;
  officialGatewayUrl: string;
}

export const DEFAULT_CULTURAL_VOW_FINANCE_CONFIG: Readonly<CulturalVowFinanceConfig> =
  Object.freeze({
    description:
      'حمایت‌های مالی شما صرف تولید، ترجمه، زیرنویس‌گذاری و گسترش رایگان محتوای تربیتی و آموزشی در بانک محتوای رسام می‌شود.',
    cardNumber: '',
    shebaNumber: '',
    accountHolder: '',
    officialGatewayUrl: '',
  });

export interface ExtensionServiceResult<T = undefined> {
  ok: boolean;
  statusCode: 200 | 400 | 403 | 404;
  data?: T;
  errorCode?: string;
  messageKey?: string;
}

export function deriveLegacyAgeGroupKey(
  ageGroups: readonly ChannelAgeGroupKey[],
): TrustedChannelAgeKey {
  if (ageGroups.length === 1) {
    return ageGroups[0];
  }
  return 'all';
}

/**
 * Normalizes either a multi-select `ageGroups` array or legacy single-value
 * `ageGroupKey`/`ageGroup` string into a deduplicated canonical array of
 * `'child' | 'teen' | 'youth'`.
 *
 * Backward-compatibility mapping:
 * - `'adult'` -> `'youth'`
 * - `'all'` or empty/missing -> `['child', 'teen', 'youth']`
 * - single key (e.g. `'teen'`) -> `['teen']`
 */
export function normalizeChannelAgeGroups(source: {
  ageGroups?: unknown;
  ageGroupKey?: unknown;
  ageGroup?: unknown;
}): ChannelAgeGroupKey[] {
  const collected = new Set<ChannelAgeGroupKey>();

  if (Array.isArray(source.ageGroups) && source.ageGroups.length > 0) {
    for (const rawItem of source.ageGroups) {
      if (typeof rawItem !== 'string') {
        continue;
      }
      const lower = rawItem.trim().toLowerCase();
      if (lower === 'child' || lower === 'teen' || lower === 'youth') {
        collected.add(lower);
      } else if (lower === 'adult') {
        collected.add('youth');
      } else if (lower === 'all') {
        collected.add('child');
        collected.add('teen');
        collected.add('youth');
      }
    }
    if (collected.size > 0) {
      return CHANNEL_AGE_GROUP_KEYS.filter((k) => collected.has(k));
    }
  }

  const legacyRaw =
    source.ageGroupKey !== undefined ? source.ageGroupKey : source.ageGroup;
  if (typeof legacyRaw === 'string') {
    const lower = legacyRaw.trim().toLowerCase();
    if (lower === 'child' || lower === 'teen' || lower === 'youth') {
      return [lower];
    }
    if (lower === 'adult') {
      return ['youth'];
    }
  }

  return [...CHANNEL_AGE_GROUP_KEYS];
}

/**
 * Child-safety rule (Zero Leak):
 * When the visitor's active age filter is strictly `'child'`, ONLY channels
 * that explicitly include `'child'` in their `ageGroups` may be shown.
 */
export function isTrustedChannelAllowedForAgeFilter(
  channel: Pick<TrustedChannelItem, 'ageGroups' | 'ageGroupKey'>,
  activeAgeKey: string | null | undefined,
): boolean {
  const normalizedActive = (activeAgeKey ?? '').trim().toLowerCase();
  if (normalizedActive !== 'child') {
    return true;
  }
  const groups = normalizeChannelAgeGroups(channel);
  return groups.includes('child');
}

export function filterTrustedChannelsForAgeContext(
  channels: readonly TrustedChannelItem[],
  activeAgeKey: string | null | undefined,
): TrustedChannelItem[] {
  return channels.filter((ch) =>
    isTrustedChannelAllowedForAgeFilter(ch, activeAgeKey),
  );
}

function generateTrustedChannelId(index: number): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `tc_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `tc_${Date.now().toString(36)}_${index}`;
}

export function parseExtensionBooleanSetting(
  rawValue: string | null | undefined,
  defaultValue: boolean,
): boolean {
  if (rawValue === null || rawValue === undefined) {
    return defaultValue;
  }
  const normalized = rawValue.trim().toLowerCase();
  if (normalized === '0' || normalized === 'false' || normalized === 'off') {
    return false;
  }
  if (normalized === '1' || normalized === 'true' || normalized === 'on') {
    return true;
  }
  return defaultValue;
}

export function parseAiDailyQuotaSetting(
  rawValue: string | null | undefined,
): number {
  if (rawValue === null || rawValue === undefined) {
    return DEFAULT_AI_DAILY_QUOTA_PER_USER;
  }
  const parsed = Number.parseInt(String(rawValue).trim(), 10);
  if (!Number.isFinite(parsed)) {
    return DEFAULT_AI_DAILY_QUOTA_PER_USER;
  }
  if (parsed < MIN_AI_DAILY_QUOTA_PER_USER) {
    return MIN_AI_DAILY_QUOTA_PER_USER;
  }
  if (parsed > MAX_AI_DAILY_QUOTA_PER_USER) {
    return MAX_AI_DAILY_QUOTA_PER_USER;
  }
  return parsed;
}

export function parseTrustedChannelsJson(
  rawValue: string | null | undefined,
): TrustedChannelItem[] {
  if (!rawValue || typeof rawValue !== 'string') {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(rawValue);
    if (!Array.isArray(parsed)) {
      return [];
    }
    const items: TrustedChannelItem[] = [];
    for (let i = 0; i < parsed.length; i += 1) {
      const entry = parsed[i];
      if (!entry || typeof entry !== 'object') {
        continue;
      }
      const record = entry as Record<string, unknown>;
      const platform =
        typeof record.platform === 'string' ? record.platform.trim() : '';
      const name = typeof record.name === 'string' ? record.name.trim() : '';
      const urlRaw = typeof record.url === 'string' ? record.url.trim() : '';
      const urlCheck = validateOfficialChannelUrl(urlRaw);

      if (
        !isValidOfficialChannelPlatform(platform) ||
        name.length < 2 ||
        name.length > 100 ||
        !urlCheck.valid
      ) {
        continue;
      }

      const id =
        typeof record.id === 'string' && record.id.trim().length > 0
          ? record.id.trim().slice(0, 64)
          : generateTrustedChannelId(i);
      const topic =
        typeof record.topic === 'string' ? record.topic.trim().slice(0, 80) : '';
      const description =
        typeof record.description === 'string'
          ? record.description.trim().slice(0, 400)
          : '';
      const ageGroups = normalizeChannelAgeGroups({
        ageGroups: record.ageGroups,
        ageGroupKey: record.ageGroupKey,
        ageGroup: record.ageGroup,
      });
      const ageGroupKey = deriveLegacyAgeGroupKey(ageGroups);
      const isActive = record.isActive !== false;
      const sortOrder =
        typeof record.sortOrder === 'number' && Number.isFinite(record.sortOrder)
          ? Math.max(0, Math.floor(record.sortOrder))
          : i;

      const iconCheck = validateCustomIconDataUrl(record.customIconDataUrl);
      const customIconDataUrl = iconCheck.valid ? iconCheck.normalized : undefined;

      items.push({
        id,
        platform,
        name,
        url: urlCheck.normalizedUrl,
        topic,
        ageGroups,
        ageGroupKey,
        description,
        isActive,
        sortOrder,
        ...(customIconDataUrl ? { customIconDataUrl } : {}),
      });
    }

    return items.sort((a, b) => a.sortOrder - b.sortOrder);
  } catch {
    return [];
  }
}

export function serializeTrustedChannels(
  items: readonly TrustedChannelItem[],
): string {
  return JSON.stringify(
    items.map((item, idx) => {
      const normalizedAgeGroups = normalizeChannelAgeGroups(item);
      return {
        id: item.id,
        platform: item.platform,
        name: item.name.trim(),
        url: item.url.trim(),
        topic: item.topic.trim(),
        ageGroups: normalizedAgeGroups,
        ageGroupKey: deriveLegacyAgeGroupKey(normalizedAgeGroups),
        description: item.description.trim(),
        isActive: Boolean(item.isActive),
        sortOrder: idx,
        ...(item.customIconDataUrl
          ? { customIconDataUrl: item.customIconDataUrl }
          : {}),
      };
    }),
  );
}

export function parseCulturalVowFinanceConfigJson(
  rawValue: string | null | undefined,
): CulturalVowFinanceConfig {
  if (!rawValue || typeof rawValue !== 'string') {
    return { ...DEFAULT_CULTURAL_VOW_FINANCE_CONFIG };
  }
  try {
    const parsed: unknown = JSON.parse(rawValue);
    if (!parsed || typeof parsed !== 'object') {
      return { ...DEFAULT_CULTURAL_VOW_FINANCE_CONFIG };
    }
    const record = parsed as Record<string, unknown>;
    const rawGateway =
      typeof record.officialGatewayUrl === 'string'
        ? record.officialGatewayUrl.trim()
        : '';
    const gatewayCheck = rawGateway
      ? validateOfficialChannelUrl(rawGateway)
      : { valid: true, normalizedUrl: '' };

    return {
      description:
        typeof record.description === 'string' && record.description.trim().length > 0
          ? record.description.trim().slice(0, 1200)
          : DEFAULT_CULTURAL_VOW_FINANCE_CONFIG.description,
      cardNumber:
        typeof record.cardNumber === 'string'
          ? record.cardNumber.trim().slice(0, 40)
          : '',
      shebaNumber:
        typeof record.shebaNumber === 'string'
          ? record.shebaNumber.trim().slice(0, 40)
          : '',
      accountHolder:
        typeof record.accountHolder === 'string'
          ? record.accountHolder.trim().slice(0, 120)
          : '',
      officialGatewayUrl: gatewayCheck.valid ? gatewayCheck.normalizedUrl : '',
    };
  } catch {
    return { ...DEFAULT_CULTURAL_VOW_FINANCE_CONFIG };
  }
}

export class ExtensionSettingsService {
  private readonly repository: IAdminRepository;
  private readonly policyService: PermissionPolicyService;
  private readonly logger: ILogger;

  constructor(
    repository: IAdminRepository,
    policyService: PermissionPolicyService,
    logger: ILogger,
  ) {
    this.repository = repository;
    this.policyService = policyService;
    this.logger = logger;
  }

  public async getPublicExtensionFlagsAsync(): Promise<ExtensionModuleFlags> {
    const [
      trustedSetting,
      vowSetting,
      expertQaSetting,
      aiPlaceholderSetting,
      aiQuotaSetting,
      clubSetting,
    ] = await Promise.all([
      this.repository.getSiteSettingByKey(EXTENSION_TRUSTED_CHANNELS_ENABLED_KEY),
      this.repository.getSiteSettingByKey(EXTENSION_CULTURAL_VOW_ENABLED_KEY),
      this.repository.getSiteSettingByKey(EXTENSION_EXPERT_QA_ENABLED_KEY),
      this.repository.getSiteSettingByKey(
        EXTENSION_AI_ASSISTANT_PLACEHOLDER_ENABLED_KEY,
      ),
      this.repository.getSiteSettingByKey(EXTENSION_AI_DAILY_QUOTA_PER_USER_KEY),
      this.repository.getSiteSettingByKey(EXTENSION_CLUB_MODULE_ENABLED_KEY),
    ]);
    return {
      trustedChannelsEnabled: parseExtensionBooleanSetting(
        trustedSetting?.value,
        true,
      ),
      culturalVowEnabled: parseExtensionBooleanSetting(vowSetting?.value, true),
      expertQaEnabled: parseExtensionBooleanSetting(expertQaSetting?.value, true),
      aiAssistantPlaceholderEnabled: parseExtensionBooleanSetting(
        aiPlaceholderSetting?.value,
        false,
      ),
      aiDailyQuotaPerUser: parseAiDailyQuotaSetting(aiQuotaSetting?.value),
      clubModuleEnabled: parseExtensionBooleanSetting(clubSetting?.value, false),
    };
  }

  public async setExtensionFlagAsync(
    actor: AppUser | null,
    key: ExtensionToggleKey,
    enabled: boolean,
  ): Promise<ExtensionServiceResult<ExtensionModuleFlags>> {
    const auth = await this.policyService.authorizePermission(
      actor,
      'settings.manage',
      '#/admin/settings',
    );
    if (!auth.allowed || !actor) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey:
          auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    if (
      key !== EXTENSION_TRUSTED_CHANNELS_ENABLED_KEY &&
      key !== EXTENSION_CULTURAL_VOW_ENABLED_KEY &&
      key !== EXTENSION_EXPERT_QA_ENABLED_KEY &&
      key !== EXTENSION_AI_ASSISTANT_PLACEHOLDER_ENABLED_KEY &&
      key !== EXTENSION_CLUB_MODULE_ENABLED_KEY
    ) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_EXTENSION_KEY',
        messageKey: 'admin.extensions.error.invalidKey',
      };
    }

    await this.repository.upsertSiteSettings([
      { key, value: enabled ? '1' : '0' },
    ]);

    this.logger.info('ADMIN_EXTENSION_FLAG_UPDATED', {
      actorId: actor.id,
      extensionKey: key,
      enabled,
    });

    const flags = await this.getPublicExtensionFlagsAsync();
    return { ok: true, statusCode: 200, data: flags };
  }

  public async saveAiDailyQuotaPerUserAsync(
    actor: AppUser | null,
    quotaInput: number,
  ): Promise<ExtensionServiceResult<ExtensionModuleFlags>> {
    const auth = await this.policyService.authorizePermission(
      actor,
      'settings.manage',
      '#/admin/settings',
    );
    if (!auth.allowed || !actor) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey:
          auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    if (
      !Number.isInteger(quotaInput) ||
      quotaInput < MIN_AI_DAILY_QUOTA_PER_USER ||
      quotaInput > MAX_AI_DAILY_QUOTA_PER_USER
    ) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_AI_QUOTA',
        messageKey: 'admin.extensions.aiQuota.errorRange',
      };
    }

    await this.repository.upsertSiteSettings([
      { key: EXTENSION_AI_DAILY_QUOTA_PER_USER_KEY, value: String(quotaInput) },
    ]);

    this.logger.info('ADMIN_EXTENSION_AI_QUOTA_UPDATED', {
      actorId: actor.id,
      dailyQuotaPerUser: quotaInput,
    });

    const flags = await this.getPublicExtensionFlagsAsync();
    return { ok: true, statusCode: 200, data: flags };
  }

  public async getPublicAdminEitaaUrlAsync(): Promise<string> {
    const setting = await this.repository.getSiteSettingByKey(
      EXTENSION_ADMIN_EITAA_URL_KEY,
    );
    const raw = setting?.value?.trim() ?? '';
    if (!raw) {
      return '';
    }
    const check = validateOfficialChannelUrl(raw);
    return check.valid ? check.normalizedUrl : '';
  }

  public async saveAdminEitaaUrlAsync(
    actor: AppUser | null,
    rawUrl: string,
  ): Promise<ExtensionServiceResult<string>> {
    const auth = await this.policyService.authorizePermission(
      actor,
      'settings.manage',
      '#/admin/settings',
    );
    if (!auth.allowed || !actor) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey:
          auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    const trimmed = (rawUrl ?? '').trim();
    if (trimmed.length === 0) {
      await this.repository.upsertSiteSettings([
        { key: EXTENSION_ADMIN_EITAA_URL_KEY, value: '' },
      ]);
      return { ok: true, statusCode: 200, data: '' };
    }

    const check = validateOfficialChannelUrl(trimmed);
    if (!check.valid) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'INVALID_URL',
        messageKey: 'admin.extensions.error.invalidHttpsUrl',
      };
    }

    await this.repository.upsertSiteSettings([
      { key: EXTENSION_ADMIN_EITAA_URL_KEY, value: check.normalizedUrl },
    ]);

    this.logger.info('ADMIN_EITAA_URL_UPDATED', {
      actorId: actor.id,
      configured: true,
    });

    return { ok: true, statusCode: 200, data: check.normalizedUrl };
  }

  public async getPublicCulturalVowFinanceConfigAsync(): Promise<CulturalVowFinanceConfig> {
    const setting = await this.repository.getSiteSettingByKey(
      CULTURAL_VOW_FINANCE_CONFIG_KEY,
    );
    return parseCulturalVowFinanceConfigJson(setting?.value);
  }

  public async saveCulturalVowFinanceConfigAsync(
    actor: AppUser | null,
    input: Partial<CulturalVowFinanceConfig>,
  ): Promise<ExtensionServiceResult<CulturalVowFinanceConfig>> {
    const auth = await this.policyService.authorizePermission(
      actor,
      'settings.manage',
      '#/admin/settings',
    );
    if (!auth.allowed || !actor) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey:
          auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    const rawGateway = (input.officialGatewayUrl ?? '').trim();
    let normalizedGateway = '';
    if (rawGateway.length > 0) {
      const check = validateOfficialChannelUrl(rawGateway);
      if (!check.valid) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'INVALID_GATEWAY_URL',
          messageKey: 'admin.extensions.error.invalidHttpsUrl',
        };
      }
      normalizedGateway = check.normalizedUrl;
    }

    const normalized: CulturalVowFinanceConfig = {
      description:
        (input.description ?? '').trim().slice(0, 1200) ||
        DEFAULT_CULTURAL_VOW_FINANCE_CONFIG.description,
      cardNumber: (input.cardNumber ?? '').trim().slice(0, 40),
      shebaNumber: (input.shebaNumber ?? '').trim().slice(0, 40),
      accountHolder: (input.accountHolder ?? '').trim().slice(0, 120),
      officialGatewayUrl: normalizedGateway,
    };

    await this.repository.upsertSiteSettings([
      {
        key: CULTURAL_VOW_FINANCE_CONFIG_KEY,
        value: JSON.stringify(normalized),
      },
    ]);

    this.logger.info('ADMIN_CULTURAL_VOW_FINANCE_UPDATED', {
      actorId: actor.id,
      hasGatewayUrl: Boolean(normalized.officialGatewayUrl),
    });

    return { ok: true, statusCode: 200, data: normalized };
  }

  public async listPublicTrustedChannelsAsync(): Promise<TrustedChannelItem[]> {
    const flags = await this.getPublicExtensionFlagsAsync();
    if (!flags.trustedChannelsEnabled) {
      return [];
    }
    const setting = await this.repository.getSiteSettingByKey(
      EXTENSION_TRUSTED_CHANNELS_KEY,
    );
    return parseTrustedChannelsJson(setting?.value).filter((c) => c.isActive);
  }

  public async listAdminTrustedChannelsAsync(
    actor: AppUser | null,
  ): Promise<ExtensionServiceResult<TrustedChannelItem[]>> {
    const auth = await this.policyService.authorizeAnyPermission(
      actor,
      ['requests.manage', 'settings.manage'],
      '#/admin/requests',
    );
    if (!auth.allowed) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey:
          auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    const setting = await this.repository.getSiteSettingByKey(
      EXTENSION_TRUSTED_CHANNELS_KEY,
    );
    return {
      ok: true,
      statusCode: 200,
      data: parseTrustedChannelsJson(setting?.value),
    };
  }

  public async saveTrustedChannelsAsync(
    actor: AppUser | null,
    inputs: readonly TrustedChannelInput[],
  ): Promise<ExtensionServiceResult<TrustedChannelItem[]>> {
    const auth = await this.policyService.authorizeAnyPermission(
      actor,
      ['requests.manage', 'settings.manage'],
      '#/admin/requests',
    );
    if (!auth.allowed || !actor) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        errorCode: auth.statusCode === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
        messageKey:
          auth.statusCode === 404 ? 'notFound.title' : 'admin.forbidden.title',
      };
    }

    const validated: TrustedChannelItem[] = [];
    for (let i = 0; i < inputs.length; i += 1) {
      const input = inputs[i];
      const platform = (input.platform ?? '').trim();
      if (!isValidOfficialChannelPlatform(platform)) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'INVALID_PLATFORM',
          messageKey: 'admin.officialChannels.error.invalidPlatform',
        };
      }
      const name = (input.name ?? '').trim();
      if (name.length < 2 || name.length > 100) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'INVALID_NAME',
          messageKey: 'admin.trustedChannels.error.invalidName',
        };
      }
      const urlCheck = validateOfficialChannelUrl(input.url);
      if (!urlCheck.valid) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'INVALID_URL',
          messageKey: 'admin.extensions.error.invalidHttpsUrl',
        };
      }

      const iconCheck = validateCustomIconDataUrl(input.customIconDataUrl);
      if (!iconCheck.valid) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'INVALID_CUSTOM_ICON',
          messageKey: 'admin.platformIcon.error.invalidImage',
        };
      }

      if (input.ageGroups !== undefined) {
        const explicitNormalized = input.ageGroups.filter((raw) => {
          const lower = String(raw ?? '').trim().toLowerCase();
          return (
            lower === 'child' ||
            lower === 'teen' ||
            lower === 'youth' ||
            lower === 'adult' ||
            lower === 'all'
          );
        });
        if (explicitNormalized.length === 0) {
          return {
            ok: false,
            statusCode: 400,
            errorCode: 'AGE_GROUPS_REQUIRED',
            messageKey: 'admin.trustedChannels.error.ageGroupsRequired',
          };
        }
      }

      const ageGroups = normalizeChannelAgeGroups({
        ageGroups: input.ageGroups,
        ageGroupKey: input.ageGroupKey,
        ageGroup: input.ageGroup,
      });

      const id =
        typeof input.id === 'string' && input.id.trim().length > 0
          ? input.id.trim().slice(0, 64)
          : generateTrustedChannelId(i);

      validated.push({
        id,
        platform,
        name,
        url: urlCheck.normalizedUrl,
        topic: (input.topic ?? '').trim().slice(0, 80),
        ageGroups,
        ageGroupKey: deriveLegacyAgeGroupKey(ageGroups),
        description: (input.description ?? '').trim().slice(0, 400),
        isActive: Boolean(input.isActive),
        sortOrder: i,
        ...(iconCheck.normalized ? { customIconDataUrl: iconCheck.normalized } : {}),
      });
    }

    await this.repository.upsertSiteSettings([
      {
        key: EXTENSION_TRUSTED_CHANNELS_KEY,
        value: serializeTrustedChannels(validated),
      },
    ]);

    this.logger.info('ADMIN_TRUSTED_CHANNELS_UPDATED', {
      actorId: actor.id,
      total: validated.length,
    });

    return { ok: true, statusCode: 200, data: validated };
  }

  public async appendTrustedChannelAsync(
    actor: AppUser | null,
    input: TrustedChannelInput,
  ): Promise<ExtensionServiceResult<TrustedChannelItem>> {
    const existingRes = await this.listAdminTrustedChannelsAsync(actor);
    if (!existingRes.ok || !existingRes.data) {
      return {
        ok: false,
        statusCode: existingRes.statusCode,
        errorCode: existingRes.errorCode,
        messageKey: existingRes.messageKey,
      };
    }

    const nextList: TrustedChannelInput[] = [
      ...existingRes.data,
      {
        ...input,
        id: input.id || generateTrustedChannelId(existingRes.data.length),
      },
    ];
    const savedRes = await this.saveTrustedChannelsAsync(actor, nextList);
    if (!savedRes.ok || !savedRes.data) {
      return {
        ok: false,
        statusCode: savedRes.statusCode,
        errorCode: savedRes.errorCode,
        messageKey: savedRes.messageKey,
      };
    }

    return {
      ok: true,
      statusCode: 200,
      data: savedRes.data[savedRes.data.length - 1],
    };
  }
}
