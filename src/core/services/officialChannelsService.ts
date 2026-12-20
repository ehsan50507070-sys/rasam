import type { IAdminRepository } from '../abstractions/adminRepository';
import type { ILogger } from '../abstractions/ILogger';
import type { AppUser } from '../domain/auth';
import { PermissionPolicyService } from './permissionPolicyService';
import { validateCustomIconDataUrl } from './platformIconService';

export const OFFICIAL_CHANNELS_SETTING_KEY = 'Site.OfficialChannels' as const;

export const OFFICIAL_CHANNEL_PLATFORMS = [
  'eitaa',
  'bale',
  'rubika',
  'soroush',
  'aparat',
  'telegram',
  'instagram',
  'youtube',
  'website',
] as const;

export type OfficialChannelPlatform = (typeof OFFICIAL_CHANNEL_PLATFORMS)[number];

export interface OfficialChannelItem {
  id: string;
  platform: OfficialChannelPlatform;
  title: string;
  url: string;
  isActive: boolean;
  sortOrder: number;
  /** Optional validated raster data URL (PNG/WebP/JPEG, <= 96x96) uploaded by admin */
  customIconDataUrl?: string;
}

export interface OfficialChannelInput {
  id?: string;
  platform: string;
  title: string;
  url: string;
  isActive: boolean;
  sortOrder?: number;
  customIconDataUrl?: string | null;
}

export interface OfficialChannelsListResult {
  ok: boolean;
  statusCode: 200 | 403 | 404;
  items?: OfficialChannelItem[];
  messageKey?: string;
}

export interface SaveOfficialChannelsResult {
  ok: boolean;
  statusCode: 200 | 400 | 403 | 404;
  items?: OfficialChannelItem[];
  messageKey?: string;
  errorCode?:
    | 'NOT_FOUND'
    | 'FORBIDDEN'
    | 'INVALID_PLATFORM'
    | 'INVALID_TITLE'
    | 'INVALID_URL'
    | 'INVALID_CUSTOM_ICON';
}

export function isValidOfficialChannelPlatform(
  value: string,
): value is OfficialChannelPlatform {
  return (OFFICIAL_CHANNEL_PLATFORMS as readonly string[]).includes(value);
}

/**
 * Strictly validates that an official channel URL uses HTTPS only.
 * Rejects javascript:, data:, http:, ftp:, relative URLs, whitespace/control chars, and invalid hosts.
 */
export function validateOfficialChannelUrl(rawUrl: string): {
  valid: boolean;
  normalizedUrl: string;
} {
  if (typeof rawUrl !== 'string') {
    return { valid: false, normalizedUrl: '' };
  }

  const trimmed = rawUrl.trim();
  if (trimmed.length < 10 || trimmed.length > 500) {
    return { valid: false, normalizedUrl: '' };
  }

  // Reject control characters or embedded whitespace
  if (/[\u0000-\u001f\u007f\s]/.test(trimmed)) {
    return { valid: false, normalizedUrl: '' };
  }

  // Fast explicit protocol check before URL parsing
  if (!/^https:\/\//i.test(trimmed)) {
    return { valid: false, normalizedUrl: '' };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { valid: false, normalizedUrl: '' };
    }
    if (!parsed.hostname || !parsed.hostname.includes('.') || parsed.hostname.startsWith('.') || parsed.hostname.endsWith('.')) {
      return { valid: false, normalizedUrl: '' };
    }
    if (parsed.username || parsed.password) {
      return { valid: false, normalizedUrl: '' };
    }
    return { valid: true, normalizedUrl: parsed.toString() };
  } catch {
    return { valid: false, normalizedUrl: '' };
  }
}

function generateChannelId(index: number): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `ch_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `ch_${Date.now().toString(36)}_${index}`;
}

export function parseOfficialChannelsJson(rawValue: string | null | undefined): OfficialChannelItem[] {
  if (!rawValue || typeof rawValue !== 'string') {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(rawValue);
    if (!Array.isArray(parsed)) {
      return [];
    }
    const items: OfficialChannelItem[] = [];
    for (let i = 0; i < parsed.length; i += 1) {
      const entry = parsed[i];
      if (!entry || typeof entry !== 'object') {
        continue;
      }
      const record = entry as Record<string, unknown>;
      const platform = typeof record.platform === 'string' ? record.platform.trim() : '';
      const title = typeof record.title === 'string' ? record.title.trim() : '';
      const urlRaw = typeof record.url === 'string' ? record.url.trim() : '';
      const urlCheck = validateOfficialChannelUrl(urlRaw);

      if (
        !isValidOfficialChannelPlatform(platform) ||
        title.length < 2 ||
        title.length > 80 ||
        !urlCheck.valid
      ) {
        continue;
      }

      const id =
        typeof record.id === 'string' && record.id.trim().length > 0
          ? record.id.trim().slice(0, 64)
          : generateChannelId(i);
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
        title,
        url: urlCheck.normalizedUrl,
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

export function serializeOfficialChannels(items: readonly OfficialChannelItem[]): string {
  const normalized = items.map((item, index) => ({
    id: item.id,
    platform: item.platform,
    title: item.title.trim(),
    url: item.url.trim(),
    isActive: Boolean(item.isActive),
    sortOrder: index,
    ...(item.customIconDataUrl ? { customIconDataUrl: item.customIconDataUrl } : {}),
  }));
  return JSON.stringify(normalized);
}

export class OfficialChannelsService {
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

  public async listPublicActiveChannelsAsync(): Promise<OfficialChannelItem[]> {
    const setting = await this.repository.getSiteSettingByKey(OFFICIAL_CHANNELS_SETTING_KEY);
    const all = parseOfficialChannelsJson(setting?.value);
    return all.filter((item) => item.isActive);
  }

  public async listAdminChannelsAsync(
    actor: AppUser | null,
  ): Promise<OfficialChannelsListResult> {
    const auth = await this.policyService.authorizePermission(
      actor,
      'settings.manage',
      '#/admin/settings',
    );
    if (!auth.allowed) {
      return {
        ok: false,
        statusCode: auth.statusCode,
        messageKey: auth.statusCode === 404 ? 'notFound.title' : 'admin.officialChannels.error.forbidden',
      };
    }

    const setting = await this.repository.getSiteSettingByKey(OFFICIAL_CHANNELS_SETTING_KEY);
    return {
      ok: true,
      statusCode: 200,
      items: parseOfficialChannelsJson(setting?.value),
    };
  }

  public async saveChannelsAsync(
    actor: AppUser | null,
    inputs: readonly OfficialChannelInput[],
  ): Promise<SaveOfficialChannelsResult> {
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
        messageKey: auth.statusCode === 404 ? 'notFound.title' : 'admin.officialChannels.error.forbidden',
      };
    }

    const validated: OfficialChannelItem[] = [];
    for (let i = 0; i < inputs.length; i += 1) {
      const input = inputs[i];
      const platform = typeof input.platform === 'string' ? input.platform.trim() : '';
      if (!isValidOfficialChannelPlatform(platform)) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'INVALID_PLATFORM',
          messageKey: 'admin.officialChannels.error.invalidPlatform',
        };
      }

      const title = typeof input.title === 'string' ? input.title.trim() : '';
      if (title.length < 2 || title.length > 80) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'INVALID_TITLE',
          messageKey: 'admin.officialChannels.error.invalidTitle',
        };
      }

      const urlCheck = validateOfficialChannelUrl(input.url);
      if (!urlCheck.valid) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'INVALID_URL',
          messageKey: 'admin.officialChannels.error.invalidUrl',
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

      const id =
        typeof input.id === 'string' && input.id.trim().length > 0
          ? input.id.trim().slice(0, 64)
          : generateChannelId(i);

      validated.push({
        id,
        platform,
        title,
        url: urlCheck.normalizedUrl,
        isActive: Boolean(input.isActive),
        sortOrder: i,
        ...(iconCheck.normalized ? { customIconDataUrl: iconCheck.normalized } : {}),
      });
    }

    await this.repository.upsertSiteSettings([
      {
        key: OFFICIAL_CHANNELS_SETTING_KEY,
        value: serializeOfficialChannels(validated),
      },
    ]);

    this.logger.info('ADMIN_OFFICIAL_CHANNELS_UPDATED', {
      actorId: actor.id,
      totalChannels: validated.length,
      activeChannels: validated.filter((c) => c.isActive).length,
    });

    return {
      ok: true,
      statusCode: 200,
      items: validated,
    };
  }
}
