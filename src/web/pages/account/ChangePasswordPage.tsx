import { useState, type FormEvent } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { Alert, Button, FormField } from '../../components/ui';
import { MainLayout } from '../../layouts/MainLayout';
import type { ResourceKey } from '../../resources/fa';
import { t } from '../../resources/i18n';
import { navigateToHash } from '../../router/HashRouter';
import { appContainer } from '../../services/appContainer';

interface ChangePasswordPageProps {
  currentRoute: string;
}

export function ChangePasswordPage({ currentRoute }: ChangePasswordPageProps) {
  const { currentUser, refreshAuthState, logout } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [completedAsInitialSetup, setCompletedAsInitialSetup] = useState(false);

  const hasPasswordAuth = Boolean(currentUser?.passwordHash && currentUser?.passwordSalt);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!currentUser) {
      return;
    }

    setErrorMessage(null);

    if (newPassword !== confirmPassword) {
      setErrorMessage(t('auth.error.passwordMismatch'));
      return;
    }

    setIsSubmitting(true);
    try {
      const isInitial = !hasPasswordAuth;
      const result = isInitial
        ? await appContainer.authService.setInitialPassword({
            userId: currentUser.id,
            newPassword,
          })
        : await appContainer.authService.changePassword({
            userId: currentUser.id,
            currentPassword,
            newPassword,
          });

      if (!result.ok) {
        setErrorMessage(
          t(
            (result.messageKey ??
              (isInitial
                ? 'auth.error.passwordTooShort'
                : 'auth.error.currentPasswordInvalid')) as ResourceKey,
          ),
        );
        return;
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setCompletedAsInitialSetup(isInitial);
      setIsSuccess(true);
      await refreshAuthState();
    } finally {
      setIsSubmitting(false);
    }
  };

  const isInitialPasswordView = isSuccess ? completedAsInitialSetup : !hasPasswordAuth;

  return (
    <MainLayout currentRoute={currentRoute}>
      <div className="max-w-lg mx-auto px-4 py-8 sm:py-12">
        <section className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[16px] shadow-[var(--shadow-card)] p-6 sm:p-8 space-y-6">
          <div className="space-y-1.5 border-b border-[var(--border-subtle)] pb-4">
            <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)]">
              {isInitialPasswordView
                ? t('auth.setPassword.title')
                : t('auth.change.title')}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              {isInitialPasswordView
                ? t('auth.setPassword.subtitle')
                : t('auth.change.subtitle')}
            </p>
          </div>

          {!currentUser ? (
            <div className="space-y-4">
              <Alert variant="warning" message={t('auth.change.loginRequired')} />
              <Button variant="primary" onClick={() => navigateToHash('/account/login')}>
                {t('auth.confirm.goToLogin')}
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              {currentUser.mustChangePassword && (
                <Alert
                  variant="warning"
                  title={t('auth.change.mustChangeTitle')}
                  message={t('auth.change.mustChangeBody')}
                />
              )}

              {isSuccess ? (
                <div className="space-y-4">
                  <Alert
                    variant="success"
                    title={
                      completedAsInitialSetup
                        ? t('auth.setPassword.successTitle')
                        : t('auth.change.successTitle')
                    }
                    message={
                      completedAsInitialSetup
                        ? t('auth.setPassword.successBody')
                        : t('auth.change.successBody')
                    }
                  />
                  <Button
                    variant="primary"
                    className="w-full sm:w-auto"
                    onClick={() => navigateToHash('/account/profile')}
                  >
                    {t('auth.change.backToProfile')}
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                  {errorMessage && <Alert variant="error" message={errorMessage} />}

                  {hasPasswordAuth && (
                    <FormField
                      id="change-current-password"
                      type="password"
                      label={t('auth.field.currentPasswordLabel')}
                      value={currentPassword}
                      onChange={setCurrentPassword}
                      required
                    />
                  )}

                  <FormField
                    id="change-new-password"
                    type="password"
                    label={t('auth.field.newPasswordLabel')}
                    value={newPassword}
                    onChange={setNewPassword}
                    placeholder={t('auth.field.passwordPlaceholder')}
                    required
                  />

                  <FormField
                    id="change-confirm-password"
                    type="password"
                    label={t('auth.field.confirmPasswordLabel')}
                    value={confirmPassword}
                    onChange={setConfirmPassword}
                    placeholder={t('auth.field.passwordPlaceholder')}
                    required
                  />

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <Button
                      type="submit"
                      variant="primary"
                      className="w-full sm:w-auto"
                      disabled={isSubmitting}
                    >
                      {isSubmitting
                        ? t('auth.change.submitting')
                        : hasPasswordAuth
                          ? t('auth.change.submit')
                          : t('auth.setPassword.submit')}
                    </Button>

                    {currentUser.mustChangePassword ? (
                      <Button
                        variant="outline"
                        className="w-full sm:w-auto"
                        onClick={() => void logout()}
                      >
                        {t('layout.header.logoutAction')}
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full sm:w-auto"
                        onClick={() => navigateToHash('/account/profile')}
                      >
                        {t('profile.contact.cancelButton')}
                      </Button>
                    )}
                  </div>
                </form>
              )}
            </div>
          )}
        </section>
      </div>
    </MainLayout>
  );
}
