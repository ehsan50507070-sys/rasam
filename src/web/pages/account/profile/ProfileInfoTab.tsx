import { KeyRound, Mail, Plus, Smartphone } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { DISPLAY_NAME_MAX_LENGTH } from '../../../../core/services/authService';
import { resolveThemeKey } from '../../../../core/services/themeService';
import { useAuth } from '../../../auth/AuthContext';
import { Alert, Button, FormField } from '../../../components/ui';
import { useAge } from '../../../context/AgeContext';
import { formatAgeGroupWithRange } from '../../../resources/ageGroupFormatters';
import type { ResourceKey } from '../../../resources/fa';
import { formatJalaliDatePersian, toPersianDigits } from '../../../resources/formatters';
import { t } from '../../../resources/i18n';
import { navigateToHash } from '../../../router/HashRouter';
import { appContainer } from '../../../services/appContainer';
import { ThemeManager } from '../../../theme/ThemeManager';
import { AddEmailModal, AddPhoneModal } from './AccountContactModals';
import type { ProfileTabUserProps } from './types';

export function ProfileInfoTab({ currentUser }: ProfileTabUserProps) {
  const { refreshAuthState } = useAuth();
  const { activeAgeGroups, effectiveAgeGroup, refreshAgeGroups } = useAge();

  const [displayName, setDisplayName] = useState<string>(currentUser.displayName);
  const [selectedAgeGroupId, setSelectedAgeGroupId] = useState<string>(() => {
    const preferredId =
      currentUser.ageGroupId ??
      effectiveAgeGroup?.id ??
      (activeAgeGroups[0]?.id ?? null);
    return preferredId !== null ? String(preferredId) : '';
  });
  const [isSavingProfile, setIsSavingProfile] = useState<boolean>(false);
  const [profileSuccessMsg, setProfileSuccessMsg] = useState<string | null>(null);
  const [profileErrorMsg, setProfileErrorMsg] = useState<string | null>(null);
  const [contactSuccessMsg, setContactSuccessMsg] = useState<string | null>(null);
  const [isAddPhoneOpen, setIsAddPhoneOpen] = useState<boolean>(false);
  const [isAddEmailOpen, setIsAddEmailOpen] = useState<boolean>(false);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    setDisplayName(currentUser.displayName);
    const preferredId =
      currentUser.ageGroupId ??
      effectiveAgeGroup?.id ??
      (activeAgeGroups[0]?.id ?? null);
    if (preferredId !== null) {
      setSelectedAgeGroupId(String(preferredId));
    }
  }, [currentUser, effectiveAgeGroup, activeAgeGroups]);

  const hasPasswordAuth = Boolean(currentUser.passwordHash && currentUser.passwordSalt);
  const registeredPhone = currentUser.phoneNumber ?? currentUser.mobile ?? null;
  const roleLabel = t(`profile.role.${currentUser.role}` as ResourceKey);

  const handlePhoneLinked = async (normalizedPhone: string) => {
    await refreshAuthState();
    if (isMountedRef.current) {
      setContactSuccessMsg(
        t('profile.contact.phoneLinkedSuccess', {
          phone: toPersianDigits(normalizedPhone),
        }),
      );
    }
  };

  const handleEmailLinked = async () => {
    await refreshAuthState();
    if (isMountedRef.current) {
      setContactSuccessMsg(
        hasPasswordAuth
          ? t('profile.contact.emailLinkedSuccess')
          : `${t('profile.contact.emailLinkedSuccess')} ${t('profile.contact.emailLinkedSetPasswordHint')}`,
      );
    }
  };

  const handleSaveProfile = async (event: FormEvent) => {
    event.preventDefault();
    setProfileSuccessMsg(null);
    setProfileErrorMsg(null);
    setIsSavingProfile(true);
    try {
      const parsedAgeId = Number(selectedAgeGroupId);
      const res = await appContainer.profileService.updateProfileAsync(currentUser, {
        displayName,
        ageGroupId: parsedAgeId,
      });
      if (!isMountedRef.current) {
        return;
      }
      if (!res.ok) {
        setProfileErrorMsg(t(`profile.info.error.${res.errorCode}` as ResourceKey));
        return;
      }

      appContainer.agePreferenceStorage.setAgeKey(res.ageGroup.key);
      ThemeManager.setTheme(resolveThemeKey(res.ageGroup.themeKey), false);
      await refreshAuthState();
      await refreshAgeGroups();

      if (isMountedRef.current) {
        setProfileSuccessMsg(
          t('profile.info.savedSuccess', { ageName: res.ageGroup.name }),
        );
      }
    } finally {
      if (isMountedRef.current) {
        setIsSavingProfile(false);
      }
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <section className="lg:col-span-5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[16px] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-4">
        <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
          {t('profile.info.accountDetailsTitle')}
        </h2>

        {contactSuccessMsg && (
          <Alert
            variant="success"
            message={contactSuccessMsg}
            onDismiss={() => setContactSuccessMsg(null)}
          />
        )}

        <dl className="divide-y divide-[var(--border-subtle)] text-xs sm:text-sm">
          <div className="py-3 flex flex-wrap items-center justify-between gap-2.5">
            <dt className="text-[var(--text-secondary)]">{t('profile.info.emailLabel')}</dt>
            <dd className="flex flex-wrap items-center justify-end gap-2 ms-auto">
              {currentUser.email ? (
                <span
                  dir="ltr"
                  className="font-medium text-[var(--text-primary)] break-all text-end"
                >
                  {currentUser.email}
                </span>
              ) : (
                <>
                  <span className="font-medium text-[var(--text-muted)]">
                    {t('profile.info.notRegistered')}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setContactSuccessMsg(null);
                      setIsAddEmailOpen(true);
                    }}
                    className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 text-xs font-semibold rounded-[10px] border border-[var(--brand-primary)]/35 bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] hover:bg-[var(--brand-primary)] hover:text-[var(--brand-on-primary)] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)]"
                  >
                    <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{t('profile.contact.addEmailButton')}</span>
                  </button>
                </>
              )}
            </dd>
          </div>

          <div className="py-3 flex flex-wrap items-center justify-between gap-2.5">
            <dt className="text-[var(--text-secondary)]">{t('profile.info.phoneLabel')}</dt>
            <dd className="flex flex-wrap items-center justify-end gap-2 ms-auto">
              {registeredPhone ? (
                <span
                  dir="ltr"
                  className="font-medium text-[var(--text-primary)] tabular-nums-strict text-end"
                >
                  {toPersianDigits(registeredPhone)}
                </span>
              ) : (
                <>
                  <span className="font-medium text-[var(--text-muted)]">
                    {t('profile.info.notRegistered')}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setContactSuccessMsg(null);
                      setIsAddPhoneOpen(true);
                    }}
                    className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 text-xs font-semibold rounded-[10px] border border-[var(--brand-primary)]/35 bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] hover:bg-[var(--brand-primary)] hover:text-[var(--brand-on-primary)] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)]"
                  >
                    <Smartphone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <Plus className="w-3 h-3 -ms-0.5 shrink-0" aria-hidden="true" />
                    <span>{t('profile.contact.addPhoneButton')}</span>
                  </button>
                </>
              )}
            </dd>
          </div>

          <div className="py-3 flex items-center justify-between gap-3">
            <dt className="text-[var(--text-secondary)]">{t('profile.info.roleLabel')}</dt>
            <dd className="font-semibold text-[var(--text-primary)]">{roleLabel}</dd>
          </div>

          <div className="py-3 flex items-center justify-between gap-3">
            <dt className="text-[var(--text-secondary)]">{t('profile.info.joinedAtLabel')}</dt>
            <dd className="font-medium text-[var(--text-primary)] tabular-nums-strict">
              {formatJalaliDatePersian(currentUser.createdAt)}
            </dd>
          </div>
        </dl>

        {(hasPasswordAuth || Boolean(currentUser.email)) && (
          <div className="pt-2 border-t border-[var(--border-subtle)]">
            <Button
              type="button"
              variant="outline"
              onClick={() => navigateToHash('/account/change-password')}
              startIcon={<KeyRound className="w-4 h-4" />}
              className="w-full"
            >
              {hasPasswordAuth
                ? t('profile.info.changePasswordButton')
                : t('profile.contact.setPasswordButton')}
            </Button>
          </div>
        )}
      </section>

      <AddPhoneModal
        open={isAddPhoneOpen}
        currentUser={currentUser}
        onClose={() => setIsAddPhoneOpen(false)}
        onLinked={handlePhoneLinked}
      />

      <AddEmailModal
        open={isAddEmailOpen}
        currentUser={currentUser}
        onClose={() => setIsAddEmailOpen(false)}
        onLinked={handleEmailLinked}
      />

      <section className="lg:col-span-7 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[16px] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-5">
        <div className="space-y-1">
          <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
            {t('profile.info.editTitle')}
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
            {t('profile.info.editSubtitle')}
          </p>
        </div>

        {profileSuccessMsg && (
          <Alert
            variant="success"
            message={profileSuccessMsg}
            onDismiss={() => setProfileSuccessMsg(null)}
          />
        )}

        {profileErrorMsg && (
          <Alert
            variant="error"
            message={profileErrorMsg}
            onDismiss={() => setProfileErrorMsg(null)}
          />
        )}

        <form onSubmit={handleSaveProfile} className="space-y-4">
          <FormField
            id="profile-display-name"
            label={t('profile.info.displayNameLabel')}
            value={displayName}
            onChange={(value) => {
              setDisplayName(value);
              setProfileErrorMsg(null);
            }}
            placeholder={t('profile.info.displayNamePlaceholder')}
            hint={t('profile.info.displayNameCounter', {
              count: toPersianDigits(displayName.trim().length),
            })}
            error={
              displayName.trim().length > DISPLAY_NAME_MAX_LENGTH
                ? t('profile.info.error.INVALID_DISPLAY_NAME')
                : undefined
            }
            required
          />

          <FormField
            id="profile-age-group"
            label={t('profile.info.ageGroupLabel')}
            kind="select"
            value={selectedAgeGroupId}
            onChange={(value) => {
              setSelectedAgeGroupId(value);
              setProfileErrorMsg(null);
            }}
            options={activeAgeGroups.map((group) => ({
              value: String(group.id),
              label: formatAgeGroupWithRange(group),
            }))}
            required
          />

          <div className="pt-2 flex flex-wrap items-center justify-end gap-3">
            <Button
              type="submit"
              variant="primary"
              className="w-full sm:w-auto"
              disabled={isSavingProfile || displayName.trim().length > DISPLAY_NAME_MAX_LENGTH}
            >
              {isSavingProfile
                ? t('profile.info.savingButton')
                : t('profile.info.saveButton')}
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}

export default ProfileInfoTab;
