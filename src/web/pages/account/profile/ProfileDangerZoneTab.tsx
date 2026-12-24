import { AlertTriangle, ShieldAlert, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useAuth } from '../../../auth/AuthContext';
import { Alert, Button, FormField, Modal } from '../../../components/ui';
import type { ResourceKey } from '../../../resources/fa';
import { toPersianDigits } from '../../../resources/formatters';
import { t } from '../../../resources/i18n';
import { navigateToHash } from '../../../router/HashRouter';
import { appContainer } from '../../../services/appContainer';
import type { ProfileTabUserProps } from './types';

export function ProfileDangerZoneTab({ currentUser }: ProfileTabUserProps) {
  const { refreshAuthState } = useAuth();
  const [isLastSuperAdmin, setIsLastSuperAdmin] = useState<boolean>(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState<boolean>(false);
  const [deletePassword, setDeletePassword] = useState<string>('');
  const [deleteOtpCode, setDeleteOtpCode] = useState<string>('');
  const [otpCooldownSeconds, setOtpCooldownSeconds] = useState<number>(0);
  const [otpSentNotice, setOtpSentNotice] = useState<string | null>(null);
  const [isSendingOtp, setIsSendingOtp] = useState<boolean>(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState<boolean>(false);
  const [deleteErrorMsg, setDeleteErrorMsg] = useState<string | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Check SuperAdmin last-admin rule lazily
  useEffect(() => {
    let active = true;
    if (currentUser.role !== 'SuperAdmin') {
      setIsLastSuperAdmin(false);
      return;
    }
    void (async () => {
      await appContainer.ensureInitializedAtStartup();
      const users = await appContainer.authRepository.getAllUsers();
      const activeCount = users.filter(
        (u) => u.role === 'SuperAdmin' && u.isActive && !u.isDeleted,
      ).length;
      if (active) {
        setIsLastSuperAdmin(activeCount <= 1);
      }
    })();
    return () => {
      active = false;
    };
  }, [currentUser]);

  // OTP countdown timer inside delete confirmation modal
  useEffect(() => {
    if (otpCooldownSeconds <= 0) {
      return;
    }
    const timer = window.setInterval(() => {
      setOtpCooldownSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [otpCooldownSeconds]);

  const hasPasswordAuth = Boolean(currentUser.passwordHash && currentUser.passwordSalt);

  const openDeleteModal = () => {
    setDeletePassword('');
    setDeleteOtpCode('');
    setOtpSentNotice(null);
    setDeleteErrorMsg(null);
    setIsDeleteModalOpen(true);
  };

  const handleRequestDeleteOtp = async () => {
    if (!currentUser.phoneNumber && !currentUser.normalizedPhoneNumber) {
      return;
    }
    const targetPhone = currentUser.phoneNumber ?? currentUser.normalizedPhoneNumber ?? '';
    setDeleteErrorMsg(null);
    setOtpSentNotice(null);
    setIsSendingOtp(true);
    try {
      const res = await appContainer.otpService.requestOtp(targetPhone);
      if (!isMountedRef.current) {
        return;
      }
      if (!res.ok) {
        if (res.errorCode === 'OTP_COOLDOWN' && res.remainingSeconds) {
          setOtpCooldownSeconds(res.remainingSeconds);
          setDeleteErrorMsg(
            t('auth.otp.error.cooldown', {
              seconds: toPersianDigits(res.remainingSeconds),
            }),
          );
          return;
        }
        setDeleteErrorMsg(
          t((res.messageKey ?? 'auth.otp.error.invalidFormat') as ResourceKey),
        );
        return;
      }
      setOtpCooldownSeconds(res.data?.cooldownSeconds ?? 60);
      setOtpSentNotice(t('profile.danger.otpSentSuccess'));
    } finally {
      if (isMountedRef.current) {
        setIsSendingOtp(false);
      }
    }
  };

  const handleConfirmDeleteAccount = async (event: FormEvent) => {
    event.preventDefault();
    if (isDeletingAccount) {
      return;
    }
    setDeleteErrorMsg(null);
    setIsDeletingAccount(true);
    try {
      const confirmation = hasPasswordAuth
        ? { password: deletePassword }
        : { otpCode: deleteOtpCode };

      const res = await appContainer.profileService.deleteAccountAsync(
        currentUser,
        confirmation,
      );

      if (!isMountedRef.current) {
        return;
      }

      if (!res.ok) {
        setDeleteErrorMsg(t(`profile.danger.error.${res.errorCode}` as ResourceKey));
        return;
      }

      setIsDeleteModalOpen(false);
      appContainer.guestAffinityStorage.clearGuestAffinities();
      await refreshAuthState();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('meraj:bookmarks-changed'));
        window.dispatchEvent(new CustomEvent('meraj:personalization-changed'));
      }
      navigateToHash('/?accountDeleted=1');
    } finally {
      if (isMountedRef.current) {
        setIsDeletingAccount(false);
      }
    }
  };

  return (
    <>
      <section className="bg-[var(--bg-surface)] border border-[var(--color-error-border)] rounded-[16px] shadow-[var(--shadow-card)] p-5 sm:p-7 space-y-5">
        <div className="flex items-start gap-3">
          <ShieldAlert
            className="w-6 h-6 text-[var(--color-error-text)] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-bold text-[var(--color-error-text)]">
              {t('profile.danger.title')}
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              {t('profile.danger.subtitle')}
            </p>
          </div>
        </div>

        <ul className="space-y-2.5 text-xs sm:text-sm text-[var(--text-primary)] bg-[var(--color-error-bg)] border border-[var(--color-error-border)] rounded-[12px] p-4 sm:p-5 list-disc ps-8 leading-relaxed">
          <li>{t('profile.danger.consequence1')}</li>
          <li>{t('profile.danger.consequence2')}</li>
          <li>{t('profile.danger.consequence3')}</li>
          <li>{t('profile.danger.consequence4')}</li>
        </ul>

        {isLastSuperAdmin && (
          <Alert
            variant="warning"
            message={t('profile.danger.lastSuperAdminWarning')}
          />
        )}

        <div className="pt-1 flex justify-end">
          <Button
            type="button"
            variant="danger"
            className="w-full sm:w-auto"
            disabled={isLastSuperAdmin}
            onClick={openDeleteModal}
            startIcon={<Trash2 className="w-4 h-4" />}
          >
            {t('profile.danger.requestDeleteButton')}
          </Button>
        </div>
      </section>

      {/* Delete Confirmation Modal */}
      <Modal
        open={isDeleteModalOpen}
        onClose={() => {
          if (!isDeletingAccount) {
            setIsDeleteModalOpen(false);
          }
        }}
        title={t('profile.danger.modalTitle')}
        closeOnBackdrop={!isDeletingAccount}
      >
        <form onSubmit={handleConfirmDeleteAccount} className="space-y-4">
          <div className="flex items-start gap-2.5 p-3 rounded-[var(--radius-control)] bg-[var(--color-error-bg)] border border-[var(--color-error-border)] text-xs sm:text-sm text-[var(--color-error-text)]">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="leading-relaxed">{t('profile.danger.modalWarning')}</p>
          </div>

          {deleteErrorMsg && (
            <Alert
              variant="error"
              message={deleteErrorMsg}
              onDismiss={() => setDeleteErrorMsg(null)}
            />
          )}

          {otpSentNotice && (
            <Alert
              variant="info"
              message={otpSentNotice}
              onDismiss={() => setOtpSentNotice(null)}
            />
          )}

          {hasPasswordAuth ? (
            <FormField
              id="delete-account-password"
              label={t('profile.danger.passwordLabel')}
              type="password"
              value={deletePassword}
              onChange={(value) => {
                setDeletePassword(value);
                setDeleteErrorMsg(null);
              }}
              placeholder={t('profile.danger.passwordPlaceholder')}
              required
            />
          ) : (
            <div className="space-y-3">
              <div className="p-3 rounded-[var(--radius-control)] bg-[var(--color-surface-alt)] border border-[var(--color-border)] space-y-2.5">
                <p className="text-xs font-semibold text-[var(--color-text)]">
                  {t('profile.danger.otpSectionTitle')}
                </p>
                {currentUser.phoneNumber && (
                  <p className="text-xs text-[var(--color-muted)] tabular-nums-strict">
                    {t('profile.danger.otpPhoneLabel', {
                      phone: toPersianDigits(currentUser.phoneNumber),
                    })}
                  </p>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={isSendingOtp || otpCooldownSeconds > 0}
                  onClick={() => void handleRequestDeleteOtp()}
                >
                  {otpCooldownSeconds > 0
                    ? t('profile.danger.sendOtpCooldown', {
                        seconds: toPersianDigits(otpCooldownSeconds),
                      })
                    : t('profile.danger.sendOtpButton')}
                </Button>
              </div>

              <FormField
                id="delete-account-otp"
                label={t('profile.danger.otpCodeLabel')}
                value={deleteOtpCode}
                onChange={(value) => {
                  setDeleteOtpCode(value);
                  setDeleteErrorMsg(null);
                }}
                placeholder={t('profile.danger.otpCodePlaceholder')}
                required
              />
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center justify-end gap-2 border-t border-[var(--color-border)]">
            <Button
              type="button"
              variant="outline"
              disabled={isDeletingAccount}
              onClick={() => setIsDeleteModalOpen(false)}
            >
              {t('profile.danger.cancelButton')}
            </Button>
            <Button
              type="submit"
              variant="danger"
              disabled={
                isDeletingAccount ||
                (hasPasswordAuth
                  ? deletePassword.trim().length === 0
                  : deleteOtpCode.trim().length < 6)
              }
            >
              {isDeletingAccount
                ? t('profile.danger.deletingButton')
                : t('profile.danger.confirmDeleteButton')}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

export default ProfileDangerZoneTab;
