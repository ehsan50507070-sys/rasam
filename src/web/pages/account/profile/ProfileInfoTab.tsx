import { KeyRound } from 'lucide-react';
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
  const roleLabel = t(`profile.role.${currentUser.role}` as ResourceKey);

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
      <section className="lg:col-span-5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-4">
        <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)]">
          {t('profile.info.accountDetailsTitle')}
        </h2>

        <dl className="divide-y divide-[var(--color-border)] text-xs sm:text-sm">
          <div className="py-3 flex items-center justify-between gap-3">
            <dt className="text-[var(--color-muted)]">{t('profile.info.emailLabel')}</dt>
            <dd
              dir={currentUser.email ? 'ltr' : 'rtl'}
              className="font-medium text-[var(--color-text)] break-all text-left"
            >
              {currentUser.email ?? t('profile.info.notRegistered')}
            </dd>
          </div>

          <div className="py-3 flex items-center justify-between gap-3">
            <dt className="text-[var(--color-muted)]">{t('profile.info.phoneLabel')}</dt>
            <dd
              dir={currentUser.phoneNumber ? 'ltr' : 'rtl'}
              className="font-medium text-[var(--color-text)] tabular-nums-strict text-left"
            >
              {currentUser.phoneNumber
                ? toPersianDigits(currentUser.phoneNumber)
                : t('profile.info.notRegistered')}
            </dd>
          </div>

          <div className="py-3 flex items-center justify-between gap-3">
            <dt className="text-[var(--color-muted)]">{t('profile.info.roleLabel')}</dt>
            <dd className="font-semibold text-[var(--color-text)]">{roleLabel}</dd>
          </div>

          <div className="py-3 flex items-center justify-between gap-3">
            <dt className="text-[var(--color-muted)]">{t('profile.info.joinedAtLabel')}</dt>
            <dd className="font-medium text-[var(--color-text)] tabular-nums-strict">
              {formatJalaliDatePersian(currentUser.createdAt)}
            </dd>
          </div>
        </dl>

        {hasPasswordAuth && (
          <div className="pt-2 border-t border-[var(--color-border)]">
            <Button
              type="button"
              variant="outline"
              onClick={() => navigateToHash('/account/change-password')}
              startIcon={<KeyRound className="w-4 h-4" />}
              className="w-full"
            >
              {t('profile.info.changePasswordButton')}
            </Button>
          </div>
        )}
      </section>

      <section className="lg:col-span-7 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-5">
        <div className="space-y-1">
          <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)]">
            {t('profile.info.editTitle')}
          </h2>
          <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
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
