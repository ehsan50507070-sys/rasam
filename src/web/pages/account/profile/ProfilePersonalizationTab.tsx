import { SlidersHorizontal, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { PersonalizationStatus } from '../../../../core/domain/personalization';
import { useAuth } from '../../../auth/AuthContext';
import { Alert, Button, Modal, Tag } from '../../../components/ui';
import { toPersianDigits } from '../../../resources/formatters';
import { t } from '../../../resources/i18n';
import { appContainer } from '../../../services/appContainer';
import type { ProfileTabUserProps } from './types';

export function ProfilePersonalizationTab({ currentUser }: ProfileTabUserProps) {
  const { refreshAuthState } = useAuth();
  const [personalizationStatus, setPersonalizationStatus] =
    useState<PersonalizationStatus | null>(null);
  const [isLoadingPersonalization, setIsLoadingPersonalization] =
    useState<boolean>(true);
  const [isUpdatingPersonalization, setIsUpdatingPersonalization] =
    useState<boolean>(false);
  const [personalizationFeedback, setPersonalizationFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);
  const [isClearPersonalizationModalOpen, setIsClearPersonalizationModalOpen] =
    useState<boolean>(false);
  const [isClearingPersonalization, setIsClearingPersonalization] =
    useState<boolean>(false);

  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const loadPersonalization = async () => {
      setIsLoadingPersonalization(true);
      try {
        await appContainer.ensureInitializedAtStartup();
        const status =
          await appContainer.personalizationService.getPersonalizationStatusAsync(
            currentUser,
          );
        if (active) {
          setPersonalizationStatus(status);
        }
      } finally {
        if (active) {
          setIsLoadingPersonalization(false);
        }
      }
    };

    void loadPersonalization();

    const handlePersonalizationChanged = () => {
      void loadPersonalization();
    };
    window.addEventListener(
      'meraj:personalization-changed',
      handlePersonalizationChanged,
    );
    return () => {
      active = false;
      window.removeEventListener(
        'meraj:personalization-changed',
        handlePersonalizationChanged,
      );
    };
  }, [currentUser]);

  const handleToggleUserPersonalization = async () => {
    if (isUpdatingPersonalization) {
      return;
    }
    setPersonalizationFeedback(null);
    setIsUpdatingPersonalization(true);
    try {
      const nextEnabled = !(
        personalizationStatus?.userEnabled ?? currentUser.personalizationEnabled
      );
      const res =
        await appContainer.personalizationService.setUserPersonalizationEnabledAsync(
          currentUser,
          nextEnabled,
        );
      if (!isMountedRef.current) {
        return;
      }
      if (res.ok) {
        await refreshAuthState();
        const updatedStatus =
          await appContainer.personalizationService.getPersonalizationStatusAsync(
            res.user ?? currentUser,
          );
        if (!isMountedRef.current) {
          return;
        }
        setPersonalizationStatus(updatedStatus);
        setPersonalizationFeedback({
          variant: 'success',
          message: nextEnabled
            ? t('profile.personalization.toggleSuccessOn')
            : t('profile.personalization.toggleSuccessOff'),
        });
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('meraj:personalization-changed'));
        }
      }
    } finally {
      if (isMountedRef.current) {
        setIsUpdatingPersonalization(false);
      }
    }
  };

  const handleConfirmClearPersonalization = async () => {
    if (isClearingPersonalization) {
      return;
    }
    setPersonalizationFeedback(null);
    setIsClearingPersonalization(true);
    try {
      const res =
        await appContainer.personalizationService.clearPersonalizationHistoryAsync(
          currentUser,
        );
      if (!isMountedRef.current) {
        return;
      }
      if (res.ok) {
        setIsClearPersonalizationModalOpen(false);
        const updatedStatus =
          await appContainer.personalizationService.getPersonalizationStatusAsync(
            currentUser,
          );
        if (!isMountedRef.current) {
          return;
        }
        setPersonalizationStatus(updatedStatus);
        setPersonalizationFeedback({
          variant: 'success',
          message: t('profile.personalization.clearSuccess', {
            count: toPersianDigits(res.deletedTopicsCount),
          }),
        });
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('meraj:personalization-changed'));
        }
      }
    } finally {
      if (isMountedRef.current) {
        setIsClearingPersonalization(false);
      }
    }
  };

  return (
    <>
      <section className="space-y-5">
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <SlidersHorizontal
                className="w-5 h-5 text-[var(--color-primary)] shrink-0"
                aria-hidden="true"
              />
              <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)]">
                {t('profile.personalization.title')}
              </h2>
            </div>
            <Tag
              label={
                personalizationStatus && !personalizationStatus.globalEnabled
                  ? t('profile.personalization.statusGlobalOff')
                  : (personalizationStatus?.effectiveEnabled ??
                        currentUser.personalizationEnabled)
                    ? t('profile.personalization.statusActive')
                    : t('profile.personalization.statusInactive')
              }
              variant={
                personalizationStatus && !personalizationStatus.globalEnabled
                  ? 'warning'
                  : (personalizationStatus?.effectiveEnabled ??
                        currentUser.personalizationEnabled)
                    ? 'success'
                    : 'neutral'
              }
            />
          </div>

          <p className="text-sm text-[var(--color-muted)] leading-relaxed max-w-2xl">
            {t('profile.personalization.desc')}
          </p>

          {personalizationFeedback && (
            <Alert
              variant={personalizationFeedback.variant}
              message={personalizationFeedback.message}
              onDismiss={() => setPersonalizationFeedback(null)}
            />
          )}

          {personalizationStatus && !personalizationStatus.globalEnabled && (
            <Alert
              variant="warning"
              message={t('profile.personalization.globalDisabledNotice')}
            />
          )}

          <div className="p-4 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 min-w-0 flex-1">
              <p className="text-sm font-semibold text-[var(--color-text)]">
                {t('profile.personalization.toggleLabel')}
              </p>
              <p className="text-xs text-[var(--color-muted)] leading-relaxed">
                {(personalizationStatus?.userEnabled ??
                  currentUser.personalizationEnabled)
                  ? t('profile.personalization.toggleOnHint')
                  : t('profile.personalization.toggleOffHint')}
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={
                personalizationStatus?.userEnabled ??
                currentUser.personalizationEnabled
              }
              aria-label={t('profile.personalization.toggleSwitchAria')}
              disabled={
                isUpdatingPersonalization ||
                (personalizationStatus !== null &&
                  !personalizationStatus.globalEnabled)
              }
              onClick={() => void handleToggleUserPersonalization()}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)] ${
                personalizationStatus !== null &&
                !personalizationStatus.globalEnabled
                  ? 'bg-[var(--color-surface)] border-[var(--color-border)] opacity-60 cursor-not-allowed'
                  : (personalizationStatus?.userEnabled ??
                        currentUser.personalizationEnabled)
                    ? 'bg-[var(--color-primary-button)] border-transparent'
                    : 'bg-[var(--color-surface)] border-[var(--color-border-strong)]'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                  (personalizationStatus?.userEnabled ??
                    currentUser.personalizationEnabled)
                    ? '-translate-x-6'
                    : '-translate-x-1'
                }`}
              />
            </button>
          </div>

          <p className="text-xs text-[var(--color-muted)] tabular-nums-strict">
            {t('profile.personalization.thresholdHint', {
              min: toPersianDigits(
                personalizationStatus?.minViewsThreshold ?? 3,
              ),
            })}
          </p>
        </div>

        {/* Top Root Topics Affinity List */}
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-7 space-y-4">
          <h3 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
            {t('profile.personalization.topTopicsTitle')}
          </h3>

          {isLoadingPersonalization ? (
            <p className="text-xs sm:text-sm text-[var(--color-muted)]">
              {t('profile.loading')}
            </p>
          ) : !personalizationStatus ||
            personalizationStatus.topTopics.length === 0 ? (
            <div className="p-5 rounded-[var(--radius-control)] border border-dashed border-[var(--color-border-strong)] text-center space-y-1.5">
              <p className="text-sm font-semibold text-[var(--color-text)]">
                {t('profile.personalization.topTopicsEmptyTitle')}
              </p>
              <p className="text-xs text-[var(--color-muted)] max-w-md mx-auto leading-relaxed">
                {t('profile.personalization.topTopicsEmptyBody')}
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {personalizationStatus.topTopics.map((topicScore) => {
                const threshold = Math.max(
                  1,
                  personalizationStatus.minViewsThreshold,
                );
                const pct = Math.min(
                  100,
                  Math.round((topicScore.viewCount / threshold) * 100),
                );
                const qualified = topicScore.viewCount >= threshold;
                return (
                  <li
                    key={topicScore.rootTopicId}
                    className="p-3.5 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)] space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[var(--color-text)]">
                          {topicScore.rootTopicName}
                        </span>
                        {qualified && (
                          <Tag
                            label={t('profile.personalization.topicQualifiedBadge')}
                            variant="success"
                          />
                        )}
                      </div>
                      <span className="text-xs font-medium text-[var(--color-muted)] tabular-nums-strict">
                        {qualified
                          ? t('profile.personalization.topicScoreLabel', {
                              count: toPersianDigits(topicScore.viewCount),
                            })
                          : t('profile.personalization.topicProgressLabel', {
                              count: toPersianDigits(topicScore.viewCount),
                              min: toPersianDigits(threshold),
                            })}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--color-surface)] border border-[var(--color-border)] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          qualified
                            ? 'bg-[var(--color-primary)]'
                            : 'bg-[var(--color-accent)]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Clear Personalization History Section */}
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-7 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 min-w-0 flex-1">
            <h3 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
              {t('profile.personalization.clearTitle')}
            </h3>
            <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
              {t('profile.personalization.clearDesc')}
            </p>
          </div>
          <Button
            type="button"
            variant="danger"
            size="sm"
            disabled={
              isClearingPersonalization ||
              !personalizationStatus ||
              personalizationStatus.topTopics.length === 0
            }
            onClick={() => setIsClearPersonalizationModalOpen(true)}
            startIcon={<Trash2 className="w-4 h-4" />}
          >
            {isClearingPersonalization
              ? t('profile.personalization.clearingButton')
              : t('profile.personalization.clearButton')}
          </Button>
        </div>
      </section>

      {/* Clear Personalization History Confirmation Modal */}
      <Modal
        open={isClearPersonalizationModalOpen}
        onClose={() => {
          if (!isClearingPersonalization) {
            setIsClearPersonalizationModalOpen(false);
          }
        }}
        title={t('profile.personalization.clearModalTitle')}
        closeOnBackdrop={!isClearingPersonalization}
      >
        <div className="space-y-4">
          <p className="text-sm text-[var(--color-text)] leading-relaxed">
            {t('profile.personalization.clearModalBody')}
          </p>

          <div className="pt-2 flex flex-wrap items-center justify-end gap-2 border-t border-[var(--color-border)]">
            <Button
              type="button"
              variant="outline"
              disabled={isClearingPersonalization}
              onClick={() => setIsClearPersonalizationModalOpen(false)}
            >
              {t('profile.personalization.clearModalCancel')}
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={isClearingPersonalization}
              onClick={() => void handleConfirmClearPersonalization()}
            >
              {isClearingPersonalization
                ? t('profile.personalization.clearingButton')
                : t('profile.personalization.clearModalConfirm')}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}

export default ProfilePersonalizationTab;
