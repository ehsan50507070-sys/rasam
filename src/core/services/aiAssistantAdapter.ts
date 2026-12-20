import {
  DEFAULT_AI_DAILY_QUOTA_PER_USER,
  MAX_AI_DAILY_QUOTA_PER_USER,
  MIN_AI_DAILY_QUOTA_PER_USER,
  type ChannelAgeGroupKey,
} from './extensionSettingsService';

export type AiAdapterMode = 'stub_disabled' | 'backend_http';

export interface AiAssistantStatus {
  mode: AiAdapterMode;
  isEnabled: boolean;
  providerLabel: string;
  dailyQuotaPerUser: number;
  messageKey: string;
}

export interface AiQuestionRequest {
  contentId: string;
  question: string;
  language: 'fa' | 'en';
  ageGroup: ChannelAgeGroupKey | 'all';
  /** Optional clip transcript / subtitle / book excerpt for backend RAG */
  contextExcerpt?: string;
  userId?: number | null;
}

export interface AiQuotaCheckResult {
  allowed: boolean;
  remainingToday: number;
  dailyLimit: number;
  reasonCode: 'ADAPTER_DISABLED' | 'QUOTA_EXCEEDED' | 'OK';
}

export interface AiQuestionCitation {
  label: string;
  timestampSec?: number;
}

export interface AiQuestionResponse {
  ok: boolean;
  statusCode: 200 | 400 | 401 | 429 | 501;
  answerText?: string;
  citations?: AiQuestionCitation[];
  errorCode?: string;
  messageKey: string;
  quota?: AiQuotaCheckResult;
}

/**
 * Modular AI Content Assistant contract (Ports & Adapters).
 *
 * Frontend NEVER stores any LLM API keys or secrets.
 * In the future Chabokan backend phase, replace `OfflineStubAiAdapter` with an
 * HTTP adapter calling authenticated backend endpoints (e.g. POST /api/ai/ask-content)
 * that enforce server-side RAG grounding, child safety, and per-user daily quotas.
 */
export interface AiAssistantAdapter {
  readonly mode: AiAdapterMode;
  getStatus(dailyQuotaPerUser?: number): AiAssistantStatus;
  checkQuota(
    userId: number | null,
    dailyQuotaPerUser?: number,
  ): Promise<AiQuotaCheckResult>;
  askAboutContent(
    request: AiQuestionRequest,
    dailyQuotaPerUser?: number,
  ): Promise<AiQuestionResponse>;
}

function clampDailyQuota(value?: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_AI_DAILY_QUOTA_PER_USER;
  }
  const intVal = Math.floor(value);
  if (intVal < MIN_AI_DAILY_QUOTA_PER_USER) {
    return MIN_AI_DAILY_QUOTA_PER_USER;
  }
  if (intVal > MAX_AI_DAILY_QUOTA_PER_USER) {
    return MAX_AI_DAILY_QUOTA_PER_USER;
  }
  return intVal;
}

/**
 * Default client-only offline stub adapter.
 * Zero network calls, zero API keys, safe under strict CSP.
 */
export class OfflineStubAiAdapter implements AiAssistantAdapter {
  public readonly mode = 'stub_disabled' as const;

  public getStatus(dailyQuotaPerUser?: number): AiAssistantStatus {
    return {
      mode: this.mode,
      isEnabled: false,
      providerLabel: 'Chabokan Backend AI (Planned)',
      dailyQuotaPerUser: clampDailyQuota(dailyQuotaPerUser),
      messageKey: 'expertQa.ai.unavailableNotice',
    };
  }

  public async checkQuota(
    _userId: number | null,
    dailyQuotaPerUser?: number,
  ): Promise<AiQuotaCheckResult> {
    return {
      allowed: false,
      remainingToday: 0,
      dailyLimit: clampDailyQuota(dailyQuotaPerUser),
      reasonCode: 'ADAPTER_DISABLED',
    };
  }

  public async askAboutContent(
    request: AiQuestionRequest,
    dailyQuotaPerUser?: number,
  ): Promise<AiQuestionResponse> {
    const quota = await this.checkQuota(request.userId ?? null, dailyQuotaPerUser);
    return {
      ok: false,
      statusCode: 501,
      errorCode: 'AI_ASSISTANT_OFFLINE_STUB',
      messageKey: 'expertQa.ai.unavailableNotice',
      quota,
    };
  }
}
