import { ArrowLeft } from 'lucide-react';
import { ALL_SECTION_PERMISSION_KEYS } from '../../core/domain/permissions';
import { useAuth } from '../auth/AuthContext';
import { Alert, Button } from '../components/ui';
import { toPersianDigits } from '../resources/formatters';
import { t } from '../resources/i18n';
import { navigateToHash } from '../router/HashRouter';
import { AdminLayout, renderAdminNavIcon } from './AdminLayout';
import { ADMIN_ROUTES, canAccessAdminRouteSpec } from './adminNavConfig';

interface AdminHomePageProps {
  currentRoute: string;
}

export function AdminHomePage({ currentRoute }: AdminHomePageProps) {
  const {
    currentUser,
    userPermissions,
    isCommentsEnabled,
    isContentRequestsEnabled,
  } = useAuth();

  const sectionCards = ADMIN_ROUTES.filter(
    (item) =>
      item.id !== 'home' &&
      !(item.id === 'comments' && !isCommentsEnabled) &&
      !(item.id === 'requests' && !isContentRequestsEnabled) &&
      canAccessAdminRouteSpec(currentUser, userPermissions, item),
  );

  const isSuperAdmin = currentUser?.role === 'SuperAdmin';
  const activeCount = isSuperAdmin
    ? sectionCards.length
    : userPermissions.length;
  const totalSections = isSuperAdmin
    ? sectionCards.length
    : ALL_SECTION_PERMISSION_KEYS.length;

  return (
    <AdminLayout currentRoute={currentRoute}>
      <div className="space-y-6">
        <section className="rounded-2xl border border-[var(--color-border)] bg-[image:var(--rassam-banner-bg)] shadow-[var(--shadow-card)] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold text-[var(--color-text)] tracking-tight">
                {t('admin.home.title', {
                  name: currentUser?.displayName ?? '',
                })}
              </h1>
              <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed max-w-2xl">
                {t('admin.home.subtitle')}
              </p>
            </div>

            <span className="inline-flex items-center px-3 py-1.5 rounded-full bg-[var(--brand-primary-soft)] text-[var(--color-primary)] border border-[var(--color-primary)]/20 text-xs font-semibold tabular-nums-strict whitespace-nowrap">
              {isSuperAdmin
                ? t('admin.home.fullAccessLabel', {
                    count: toPersianDigits(activeCount),
                  })
                : t('admin.home.activePermissionsOfTotalLabel', {
                    count: toPersianDigits(activeCount),
                    total: toPersianDigits(totalSections),
                  })}
            </span>
          </div>
        </section>

        {sectionCards.length === 0 ? (
          <Alert
            variant="warning"
            title={t('admin.home.noPermissionsTitle')}
            message={t('admin.home.noPermissionsBody')}
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {sectionCards.map((item) => (
              <section
                key={item.id}
                className="group rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] shadow-[var(--shadow-card)] p-5 flex flex-col justify-between gap-4 transition-all duration-200 hover:border-[var(--color-primary)]/50 hover:-translate-y-0.5"
              >
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[var(--brand-primary-soft)] text-[var(--color-primary)] shrink-0 transition-transform duration-200 group-hover:scale-105"
                    >
                      {renderAdminNavIcon(item.id, 'w-5 h-5 shrink-0')}
                    </span>
                    <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)] leading-snug">
                      {t(item.labelKey)}
                    </h2>
                  </div>
                  {item.permissionDescKey && (
                    <p className="text-xs sm:text-[13px] text-[var(--color-muted)] leading-relaxed">
                      {t(item.permissionDescKey)}
                    </p>
                  )}
                </div>

                <div className="pt-1">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigateToHash(item.path)}
                    className="group-hover:border-[var(--color-primary)] group-hover:text-[var(--color-primary)] group-hover:bg-[var(--brand-primary-soft)]/50 transition-colors"
                    endIcon={
                      <ArrowLeft className="w-3.5 h-3.5 transition-transform duration-200 group-hover:-translate-x-0.5 ltr:rotate-180 ltr:group-hover:translate-x-0.5" />
                    }
                  >
                    {t('admin.home.openSection')}
                  </Button>
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
