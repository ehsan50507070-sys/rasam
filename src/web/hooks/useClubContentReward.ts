import { useCallback, useEffect, useRef } from 'react';
import type { AppUser } from '../../core/domain/auth';
import type { ContentFormat } from '../../core/domain/content';
import type { ClubRulesConfig } from '../../core/services/clubBackendAdapter';
import { isClubMediaFormat } from '../../core/services/clubService';
import { emitClubCoinEarnedToast } from '../components/club/ClubRewardToast';
import { appContainer } from '../services/appContainer';

export interface UseClubContentRewardParams {
  contentId: number | string | null | undefined;
  contentTitle: string | null | undefined;
  format: ContentFormat | null | undefined;
  currentUser: AppUser | null;
  /** True only when an HTML5 <video> or <audio> player with real duration/timeupdate is active */
  hasPlayableMediaElement: boolean;
}

/**
 * Anti-cheat Club Coin Reward Hook for all content formats:
 * - Video / Film / Audio (with playable element): tracks real cumulative played seconds
 *   reported by the player (seeking/scrubbing is excluded) and claims once
 *   (cumulativePlayed / duration) * 100 >= rules.minMediaWatchPercent.
 * - Article / Book / PDF / Image / Presentation (or external media links/embeds without duration):
 *   counts active visible dwell seconds (pauses when tab is hidden) and claims once
 *   activeSeconds >= rules.minNonMediaViewSeconds.
 */
export function useClubContentReward({
  contentId,
  contentTitle,
  format,
  currentUser,
  hasPlayableMediaElement,
}: UseClubContentRewardParams): {
  onRealPlaybackTick: (playedDeltaSeconds: number, durationSeconds: number) => void;
} {
  const rulesRef = useRef<ClubRulesConfig | null>(null);
  const clubEnabledRef = useRef<boolean>(false);
  const cumulativePlayedRef = useRef<number>(0);
  const activeSecondsRef = useRef<number>(0);
  const claimAttemptedRef = useRef<boolean>(false);

  const userRef = useRef<AppUser | null>(currentUser);
  userRef.current = currentUser;
  const titleRef = useRef<string>(contentTitle ?? '');
  titleRef.current = contentTitle ?? '';

  const contentIdStr = contentId !== null && contentId !== undefined ? String(contentId).trim() : '';
  const isMedia = format ? isClubMediaFormat(format) : false;
  const useMediaPlaybackMode = isMedia && hasPlayableMediaElement;

  const triggerClaimAsync = useCallback(
    async (params: { watchedPercent?: number; activeSeconds?: number }) => {
      if (claimAttemptedRef.current || !clubEnabledRef.current) {
        return;
      }
      const user = userRef.current;
      if (!user || !user.isActive || !contentIdStr || !format) {
        return;
      }
      claimAttemptedRef.current = true;
      try {
        const res = await appContainer.clubService.claimContentRewardAsync(user, {
          contentId: contentIdStr,
          contentTitle: titleRef.current || `#${contentIdStr}`,
          format,
          watchedPercent: params.watchedPercent,
          activeSeconds: params.activeSeconds,
          isExternalMediaWithoutDuration: isMedia && !hasPlayableMediaElement,
        });
        if (res.ok && res.data?.granted && res.data.coinsGranted > 0) {
          emitClubCoinEarnedToast({
            coins: res.data.coinsGranted,
            balance: res.data.balance,
            activityType: 'content_view',
            title: titleRef.current || undefined,
          });
        }
      } catch {
        // Silent failure — never disrupt content viewing
      }
    },
    [contentIdStr, format, isMedia, hasPlayableMediaElement],
  );

  // Load club enable flag + rules, and run active-visibility dwell timer when not in HTML5 media playback mode
  useEffect(() => {
    cumulativePlayedRef.current = 0;
    activeSecondsRef.current = 0;
    claimAttemptedRef.current = false;
    clubEnabledRef.current = false;
    rulesRef.current = null;

    if (!currentUser || !currentUser.isActive || !contentIdStr || !format) {
      return;
    }

    let cancelled = false;
    let timerId: number | null = null;

    const init = async () => {
      try {
        const enabled = await appContainer.clubService.isClubModuleEnabledAsync();
        if (cancelled || !enabled) {
          return;
        }
        const rules = await appContainer.clubService.getRulesConfigAsync();
        if (cancelled) {
          return;
        }
        clubEnabledRef.current = true;
        rulesRef.current = rules;

        if (rules.contentViewCoins <= 0) {
          return;
        }

        if (!useMediaPlaybackMode) {
          timerId = window.setInterval(() => {
            if (cancelled || claimAttemptedRef.current) {
              if (timerId !== null) {
                window.clearInterval(timerId);
                timerId = null;
              }
              return;
            }
            if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
              return;
            }
            activeSecondsRef.current += 1;
            const currentRules = rulesRef.current;
            if (
              currentRules &&
              activeSecondsRef.current >= currentRules.minNonMediaViewSeconds
            ) {
              if (timerId !== null) {
                window.clearInterval(timerId);
                timerId = null;
              }
              void triggerClaimAsync({ activeSeconds: activeSecondsRef.current });
            }
          }, 1000);
        }
      } catch {
        // Ignore transient init errors
      }
    };

    void init();

    return () => {
      cancelled = true;
      if (timerId !== null) {
        window.clearInterval(timerId);
        timerId = null;
      }
    };
  }, [currentUser?.id, currentUser?.isActive, contentIdStr, format, useMediaPlaybackMode, triggerClaimAsync]);

  const onRealPlaybackTick = useCallback(
    (playedDeltaSeconds: number, durationSeconds: number) => {
      if (
        !useMediaPlaybackMode ||
        claimAttemptedRef.current ||
        !clubEnabledRef.current ||
        !rulesRef.current
      ) {
        return;
      }
      if (
        !Number.isFinite(playedDeltaSeconds) ||
        playedDeltaSeconds <= 0 ||
        playedDeltaSeconds > 3 ||
        !Number.isFinite(durationSeconds) ||
        durationSeconds <= 0
      ) {
        return;
      }
      cumulativePlayedRef.current += playedDeltaSeconds;
      const watchedPercent = (cumulativePlayedRef.current / durationSeconds) * 100;
      if (watchedPercent >= rulesRef.current.minMediaWatchPercent) {
        void triggerClaimAsync({ watchedPercent });
      }
    },
    [useMediaPlaybackMode, triggerClaimAsync],
  );

  return { onRealPlaybackTick };
}
