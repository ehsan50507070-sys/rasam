import { CheckCircle2, Info, MessageSquareText, Send, ThumbsDown, ThumbsUp } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  ContentStatus,
  isContentSoftDeleted,
  type ContentItem,
} from '../../../core/domain/content';
import {
  POLL_RESPONSE_MAX_LENGTH,
  POLL_RESPONSE_MIN_LENGTH,
  type AdvisoryPoll,
  type PollChoice,
  type PollResponse,
} from '../../../core/domain/polls';
import { resolveVoterKey } from '../../../core/services/pollService';
import { useAuth } from '../../auth/AuthContext';
import type { ResourceKey } from '../../resources/fa';
import { formatNumber } from '../../resources/formatters';
import { t } from '../../resources/i18n';
import { appContainer } from '../../services/appContainer';
import { Alert, Button } from '../ui';

export interface ContentAdvisoryPollBoxProps {
  content: Pick<ContentItem, 'id' | 'format' | 'status' | 'deletedAt'>;
}

export function ContentAdvisoryPollBox({ content }: ContentAdvisoryPollBoxProps) {
  const { currentUser } = useAuth();
  const voterKey = useMemo(() => resolveVoterKey(currentUser), [currentUser]);

  const [polls, setPolls] = useState<AdvisoryPoll[]>([]);
  const [responsesByPoll, setResponsesByPoll] = useState<Record<string, PollResponse>>({});
  const [draftTextByPoll, setDraftTextByPoll] = useState<Record<string, string>>({});
  const [submittingPollId, setSubmittingPollId] = useState<string | null>(null);
  const [errorByPoll, setErrorByPoll] = useState<Record<string, string>>({});
  const [successByPoll, setSuccessByPoll] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);

  const isEligible =
    content.status === ContentStatus.Published && !isContentSoftDeleted(content);

  useEffect(() => {
    let active = true;
    if (!isEligible) {
      setPolls([]);
      setResponsesByPoll({});
      setLoading(false);
      return;
    }

    setLoading(true);
    void (async () => {
      try {
        const [activePolls, existingResponses] = await Promise.all([
          appContainer.pollService.getActivePollsForContent(content),
          appContainer.pollService.getVoterResponsesForContentAsync(content.id, voterKey),
        ]);
        if (!active) {
          return;
        }
        setPolls(activePolls);
        setResponsesByPoll(existingResponses);
        setErrorByPoll({});
        setSuccessByPoll({});
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [content.id, content.format, content.status, content.deletedAt, isEligible, voterKey]);

  if (!isEligible || loading || polls.length === 0) {
    return null;
  }

  const handleSubmitYesNo = async (poll: AdvisoryPoll, choice: PollChoice) => {
    if (submittingPollId || responsesByPoll[poll.id]) {
      return;
    }
    setSubmittingPollId(poll.id);
    setErrorByPoll((prev) => ({ ...prev, [poll.id]: '' }));

    try {
      const result = await appContainer.pollService.submitPollResponse({
        pollId: poll.id,
        contentId: content.id,
        voterKey,
        choice,
      });

      if (!result.ok || !result.data) {
        const msgKey = (result.messageKey || 'polls46.error.invalidInput') as ResourceKey;
        setErrorByPoll((prev) => ({ ...prev, [poll.id]: t(msgKey) }));
        if (result.errorCode === 'DUPLICATE_VOTE') {
          const refreshed = await appContainer.pollService.getVoterResponsesForContentAsync(
            content.id,
            voterKey,
          );
          setResponsesByPoll(refreshed);
        }
        return;
      }

      setResponsesByPoll((prev) => ({ ...prev, [poll.id]: result.data! }));
      setSuccessByPoll((prev) => ({ ...prev, [poll.id]: true }));
    } finally {
      setSubmittingPollId(null);
    }
  };

  const handleSubmitDescriptive = async (poll: AdvisoryPoll) => {
    if (submittingPollId || responsesByPoll[poll.id]) {
      return;
    }
    const rawText = (draftTextByPoll[poll.id] ?? '').trim();
    if (rawText.length < POLL_RESPONSE_MIN_LENGTH) {
      setErrorByPoll((prev) => ({
        ...prev,
        [poll.id]: t('polls46.error.textTooShort'),
      }));
      return;
    }
    if (rawText.length > POLL_RESPONSE_MAX_LENGTH) {
      setErrorByPoll((prev) => ({
        ...prev,
        [poll.id]: t('polls46.error.textTooLong'),
      }));
      return;
    }

    setSubmittingPollId(poll.id);
    setErrorByPoll((prev) => ({ ...prev, [poll.id]: '' }));

    try {
      const result = await appContainer.pollService.submitPollResponse({
        pollId: poll.id,
        contentId: content.id,
        voterKey,
        text: rawText,
      });

      if (!result.ok || !result.data) {
        const msgKey = (result.messageKey || 'polls46.error.invalidInput') as ResourceKey;
        setErrorByPoll((prev) => ({ ...prev, [poll.id]: t(msgKey) }));
        if (result.errorCode === 'DUPLICATE_VOTE') {
          const refreshed = await appContainer.pollService.getVoterResponsesForContentAsync(
            content.id,
            voterKey,
          );
          setResponsesByPoll(refreshed);
        }
        return;
      }

      setResponsesByPoll((prev) => ({ ...prev, [poll.id]: result.data! }));
      setSuccessByPoll((prev) => ({ ...prev, [poll.id]: true }));
      setDraftTextByPoll((prev) => ({ ...prev, [poll.id]: '' }));
    } finally {
      setSubmittingPollId(null);
    }
  };

  return (
    <section
      aria-label={t('polls46.boxTitle')}
      className="rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-2.5">
          <MessageSquareText
            className="w-5 h-5 text-[var(--brand-primary)] shrink-0"
            aria-hidden="true"
          />
          <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
            {t('polls46.boxTitle')}
          </h2>
        </div>
        <p className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
          <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{t('polls46.advisoryNotice')}</span>
        </p>
      </div>

      <div className="divide-y divide-[var(--border-subtle)]">
        {polls.map((poll) => {
          const existing = responsesByPoll[poll.id];
          const isSubmitting = submittingPollId === poll.id;
          const errorMessage = errorByPoll[poll.id];
          const justSubmitted = Boolean(successByPoll[poll.id]);
          const draftText = draftTextByPoll[poll.id] ?? '';
          const yesLabel = poll.yesLabel?.trim() || t('polls46.defaultYesLabel');
          const noLabel = poll.noLabel?.trim() || t('polls46.defaultNoLabel');
          const placeholderText =
            poll.placeholder?.trim() || t('polls46.defaultPlaceholder');

          return (
            <div key={poll.id} className="py-4 first:pt-0 last:pb-0 space-y-3">
              <div className="space-y-1">
                <p className="text-xs font-medium text-[var(--text-muted)]">
                  {poll.title}
                </p>
                <p className="text-sm sm:text-base font-semibold text-[var(--text-primary)] leading-relaxed">
                  {poll.question}
                </p>
              </div>

              {existing ? (
                <div className="rounded-[12px] border border-[var(--color-success-border)] bg-[var(--color-success-bg)] px-4 py-3 space-y-1.5">
                  <div className="flex items-center gap-2 text-sm font-medium text-[var(--color-success-text)]">
                    <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      {justSubmitted
                        ? t('polls46.submitSuccess')
                        : t('polls46.alreadySubmitted')}
                    </span>
                  </div>
                  {poll.type === 'yes_no' && existing.choice && (
                    <p className="text-xs text-[var(--text-secondary)]">
                      {t('polls46.yourRecordedAnswer')}{' '}
                      <span className="font-semibold text-[var(--text-primary)]">
                        {existing.choice === 'yes' ? yesLabel : noLabel}
                      </span>
                    </p>
                  )}
                  {poll.type === 'descriptive' && existing.text && (
                    <p className="text-xs text-[var(--text-primary)] whitespace-pre-wrap break-words leading-relaxed">
                      {existing.text}
                    </p>
                  )}
                </div>
              ) : poll.type === 'yes_no' ? (
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    aria-pressed="false"
                    onClick={() => void handleSubmitYesNo(poll, 'yes')}
                    className="inline-flex items-center gap-2 min-h-[40px] rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] hover:bg-[var(--brand-primary-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)]/30 transition-colors disabled:opacity-50"
                  >
                    <ThumbsUp className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{yesLabel}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    aria-pressed="false"
                    onClick={() => void handleSubmitYesNo(poll, 'no')}
                    className="inline-flex items-center gap-2 min-h-[40px] rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:border-[var(--brand-accent)] hover:text-[var(--brand-accent)] hover:bg-[var(--brand-accent-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-accent)]/30 transition-colors disabled:opacity-50"
                  >
                    <ThumbsDown className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{noLabel}</span>
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSubmitDescriptive(poll);
                  }}
                  className="space-y-2.5"
                >
                  <label htmlFor={`poll-input-${poll.id}`} className="sr-only">
                    {poll.question}
                  </label>
                  <textarea
                    id={`poll-input-${poll.id}`}
                    rows={3}
                    maxLength={POLL_RESPONSE_MAX_LENGTH}
                    value={draftText}
                    disabled={isSubmitting}
                    placeholder={placeholderText}
                    onChange={(e) => {
                      setDraftTextByPoll((prev) => ({
                        ...prev,
                        [poll.id]: e.target.value,
                      }));
                      if (errorByPoll[poll.id]) {
                        setErrorByPoll((prev) => ({ ...prev, [poll.id]: '' }));
                      }
                    }}
                    className="w-full rounded-[var(--radius-control)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--brand-primary)]/20 focus:border-[var(--brand-primary)] resize-y"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-[var(--text-muted)] tabular-nums">
                      {t('polls46.charCount', {
                        count: formatNumber(draftText.trim().length),
                        max: formatNumber(POLL_RESPONSE_MAX_LENGTH),
                      })}
                    </span>
                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
                      disabled={isSubmitting || draftText.trim().length < POLL_RESPONSE_MIN_LENGTH}
                      startIcon={<Send className="w-3.5 h-3.5" />}
                    >
                      {isSubmitting ? t('polls46.saving') : t('polls46.submitButton')}
                    </Button>
                  </div>
                </form>
              )}

              {errorMessage && (
                <Alert variant="error" message={errorMessage} />
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
