import {
  HandHeart,
  HeartHandshake,
  Save,
  Settings,
  Wallet,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AdminCulturalVowRow,
  CulturalVowSkillKey,
  CulturalVowWorkflowStatus,
} from '../../../core/services/audienceParticipationService';
import { useAuth } from '../../auth/AuthContext';
import { Alert, Button, Tag, type TagVariant } from '../../components/ui';
import type { ResourceKey } from '../../resources/fa';
import {
  formatJalaliDateTimePersian,
  formatNumber,
  toPersianDigits,
} from '../../resources/formatters';
import { t } from '../../resources/i18n';
import { navigateToHash } from '../../router/HashRouter';
import { appContainer } from '../../services/appContainer';
import { AdminLayout } from '../AdminLayout';

export interface AdminCulturalVowPageProps {
  currentRoute: string;
}

type CulturalVowAdminTab = 'participation' | 'donation';
type StatusFilterValue = 'all' | CulturalVowWorkflowStatus;

function getVowStatusVariant(status: CulturalVowWorkflowStatus): TagVariant {
  if (status === 'completed' || status === 'accepted') return 'success';
  if (status === 'in_review') return 'warning';
  return 'neutral';
}

function getVowStatusLabelKey(status: CulturalVowWorkflowStatus): ResourceKey {
  return `admin.participation.vowStatus.${status}` as ResourceKey;
}

function getSkillLabelKey(skill: CulturalVowSkillKey): ResourceKey {
  return `culturalVow.skill.${skill}` as ResourceKey;
}

function getRowStatus(row: AdminCulturalVowRow): CulturalVowWorkflowStatus {
  return row.kind === 'donation'
    ? row.donation?.vowStatus ?? 'new'
    : row.participation?.vowStatus ?? 'new';
}

export function AdminCulturalVowPage({
  currentRoute,
}: AdminCulturalVowPageProps) {
  const { currentUser } = useAuth();
  const [rows, setRows] = useState<AdminCulturalVowRow[]>([]);
  const [activeTab, setActiveTab] =
    useState<CulturalVowAdminTab>('participation');
  const [statusFilter, setStatusFilter] = useState<StatusFilterValue>('all');
  const [isPublicEnabled, setIsPublicEnabled] = useState<boolean>(true);
  const [isLoading, setIsLoading] = useState(true);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);
  const [drafts, setDrafts] = useState<
    Record<number, { status: CulturalVowWorkflowStatus; note: string }>
  >({});

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [vowsRes, flags] = await Promise.all([
        appContainer.audienceParticipationService.listAdminCulturalVowsAsync(
          currentUser,
        ),
        appContainer.extensionSettingsService.getPublicExtensionFlagsAsync(),
      ]);
      setIsPublicEnabled(flags.culturalVowEnabled);
      if (vowsRes.ok && vowsRes.data) {
        setRows(vowsRes.data);
        const init: Record<
          number,
          { status: CulturalVowWorkflowStatus; note: string }
        > = {};
        for (const r of vowsRes.data) {
          init[r.id] = {
            status: getRowStatus(r),
            note: r.adminNote ?? '',
          };
        }
        setDrafts(init);
      } else {
        setRows([]);
      }
    } finally {
      setIsLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    void loadData();
    const onExtensionsChanged = () => {
      void loadData();
    };
    window.addEventListener('meraj:extensions-changed', onExtensionsChanged);
    return () => {
      window.removeEventListener(
        'meraj:extensions-changed',
        onExtensionsChanged,
      );
    };
  }, [loadData]);

  const handleSave = async (id: number) => {
    const draft = drafts[id];
    if (!draft) return;
    setFeedback(null);
    const res =
      await appContainer.audienceParticipationService.updateCulturalVowByAdminAsync(
        currentUser,
        id,
        { vowStatus: draft.status, adminNote: draft.note },
      );
    if (!res.ok) {
      setFeedback({
        variant: 'error',
        message: res.messageKey
          ? t(res.messageKey as ResourceKey)
          : t('admin.forbidden.title'),
      });
      return;
    }
    let successMessage = t('admin.participation.vow.saved');
    const targetRow = rows.find((r) => r.id === id);
    if (
      targetRow &&
      targetRow.kind === 'participation' &&
      (draft.status === 'accepted' || draft.status === 'completed') &&
      targetRow.userId > 0
    ) {
      try {
        const coinRes =
          await appContainer.clubService.grantApprovedNonFinancialVowRewardAsync(
            currentUser,
            {
              vowId: targetRow.id,
              vowKind: 'participation',
              targetUserId: targetRow.userId,
              targetUserDisplayName:
                targetRow.participation?.fullName || `#${targetRow.userId}`,
              vowTitle: targetRow.title,
            },
          );
        if (coinRes.ok && coinRes.data?.granted && coinRes.data.coinsGranted > 0) {
          successMessage = `${successMessage} — ${t('admin.club.grantConfirmedNote', {
            coins: toPersianDigits(coinRes.data.coinsGranted),
          })}`;
        }
      } catch {
        // Non-fatal: vow status update itself succeeded
      }
    }

    setFeedback({
      variant: 'success',
      message: successMessage,
    });
    await loadData();
  };

  const summary = useMemo(() => {
    let participationCount = 0;
    let donationCount = 0;
    let newCount = 0;
    let totalDonationToman = 0;

    for (const row of rows) {
      if (row.kind === 'donation') {
        donationCount += 1;
        totalDonationToman += row.donation?.amountToman ?? 0;
      } else {
        participationCount += 1;
      }
      if (getRowStatus(row) === 'new') {
        newCount += 1;
      }
    }

    return {
      total: rows.length,
      participationCount,
      donationCount,
      newCount,
      totalDonationToman,
    };
  }, [rows]);

  const visibleRows = useMemo(
    () =>
      rows.filter((row) => {
        if (row.kind !== activeTab) {
          return false;
        }
        if (statusFilter !== 'all' && getRowStatus(row) !== statusFilter) {
          return false;
        }
        return true;
      }),
    [rows, activeTab, statusFilter],
  );

  return (
    <AdminLayout currentRoute={currentRoute}>
      <div className="space-y-6">
        {/* Page Header + Finance Settings Shortcut */}
        <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <HeartHandshake
                className="w-5 h-5 text-[var(--color-primary)] shrink-0"
                aria-hidden="true"
              />
              <h1 className="text-lg sm:text-xl font-bold text-[var(--color-text)] truncate">
                {t('admin.culturalVowPage.title')}
              </h1>
              <Tag
                label={toPersianDigits(summary.total)}
                variant="primary"
              />
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              startIcon={<Settings className="w-4 h-4" />}
              onClick={() => navigateToHash('/admin/settings')}
            >
              {t('admin.culturalVowPage.financeSettingsShortcut')}
            </Button>
          </div>

          <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
            {t('admin.culturalVowPage.subtitle')}
          </p>
        </section>

        {/* Non-blocking notice if public Cultural Vow module is disabled */}
        {!isPublicEnabled && (
          <Alert
            variant="warning"
            title={t('admin.culturalVowPage.disabledBannerTitle')}
            message={t('admin.culturalVowPage.disabledBannerBody')}
          />
        )}

        {/* Summary KPI Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-4">
            <p className="text-xs font-medium text-[var(--color-muted)]">
              {t('admin.culturalVowPage.kpi.total')}
            </p>
            <p className="mt-2 text-2xl font-bold text-[var(--color-text)] tabular-nums-strict">
              {toPersianDigits(summary.total)}
            </p>
          </div>
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-4">
            <p className="text-xs font-medium text-[var(--color-muted)]">
              {t('admin.culturalVowPage.kpi.participation')}
            </p>
            <p className="mt-2 text-2xl font-bold text-[var(--color-text)] tabular-nums-strict">
              {toPersianDigits(summary.participationCount)}
            </p>
          </div>
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-4">
            <p className="text-xs font-medium text-[var(--color-muted)]">
              {t('admin.culturalVowPage.kpi.donation')}
            </p>
            <p className="mt-2 text-2xl font-bold text-[var(--color-text)] tabular-nums-strict">
              {toPersianDigits(summary.donationCount)}
            </p>
          </div>
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-4">
            <p className="text-xs font-medium text-[var(--color-muted)]">
              {t('admin.culturalVowPage.kpi.newPending')}
            </p>
            <p className="mt-2 text-2xl font-bold text-[var(--color-primary)] tabular-nums-strict">
              {toPersianDigits(summary.newCount)}
            </p>
          </div>
        </section>

        {feedback && (
          <Alert
            variant={feedback.variant}
            message={feedback.message}
            onDismiss={() => setFeedback(null)}
          />
        )}

        {/* Tabs + Status Filter Toolbar */}
        <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label={t('admin.culturalVowPage.title')}
            className="flex flex-wrap items-center gap-2"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'participation'}
              onClick={() => setActiveTab('participation')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-[var(--radius-control)] text-xs sm:text-sm font-semibold transition-colors ${
                activeTab === 'participation'
                  ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)]'
                  : 'text-[var(--color-text)] hover:bg-[var(--color-surface-alt)] border border-[var(--color-border)]'
              }`}
            >
              <HandHeart className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t('admin.culturalVowPage.tab.participation')}</span>
              <span className="text-[11px] opacity-85 tabular-nums-strict">
                ({toPersianDigits(summary.participationCount)})
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'donation'}
              onClick={() => setActiveTab('donation')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-[var(--radius-control)] text-xs sm:text-sm font-semibold transition-colors ${
                activeTab === 'donation'
                  ? 'bg-[var(--color-primary-button)] text-[var(--color-on-primary)]'
                  : 'text-[var(--color-text)] hover:bg-[var(--color-surface-alt)] border border-[var(--color-border)]'
              }`}
            >
              <Wallet className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t('admin.culturalVowPage.tab.donation')}</span>
              <span className="text-[11px] opacity-85 tabular-nums-strict">
                ({toPersianDigits(summary.donationCount)})
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="admin-vow-status-filter"
              className="text-xs font-medium text-[var(--color-muted)] whitespace-nowrap"
            >
              {t('requests.admin.filter.statusLabel')}
            </label>
            <select
              id="admin-vow-status-filter"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as StatusFilterValue)
              }
              className="min-h-[38px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-xs sm:text-sm"
            >
              <option value="all">{t('requests.admin.filter.statusAll')}</option>
              <option value="new">{t('admin.participation.vowStatus.new')}</option>
              <option value="in_review">
                {t('admin.participation.vowStatus.in_review')}
              </option>
              <option value="accepted">
                {t('admin.participation.vowStatus.accepted')}
              </option>
              <option value="completed">
                {t('admin.participation.vowStatus.completed')}
              </option>
            </select>
          </div>
        </section>

        {/* Entries List */}
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="h-28 rounded-[var(--radius-card)] bg-[var(--color-surface)] border border-[var(--color-border)] animate-pulse"
              />
            ))}
          </div>
        ) : visibleRows.length === 0 ? (
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] p-8 text-center text-sm text-[var(--color-muted)]">
            {t('admin.participation.vow.empty')}
          </div>
        ) : (
          <div className="space-y-3">
            {visibleRows.map((row) => {
              const currentStatus = getRowStatus(row);
              const draft = drafts[row.id] ?? {
                status: currentStatus,
                note: row.adminNote ?? '',
              };

              return (
                <article
                  key={row.id}
                  className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-4 sm:p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Tag
                          label={
                            row.kind === 'donation'
                              ? t('admin.participation.vow.kindDonation')
                              : t('admin.participation.vow.kindParticipation')
                          }
                          variant={
                            row.kind === 'donation' ? 'primary' : 'neutral'
                          }
                        />
                        <Tag
                          label={t(getVowStatusLabelKey(currentStatus))}
                          variant={getVowStatusVariant(currentStatus)}
                        />
                        <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
                          {row.kind === 'donation'
                            ? row.donation?.donorName || row.title
                            : row.participation?.fullName || row.title}
                        </h2>
                      </div>

                      {row.kind === 'participation' && row.participation && (
                        <div className="space-y-1.5 text-xs text-[var(--color-muted)]">
                          <p>
                            {t('admin.participation.submissions.contactLabel')}:{' '}
                            <strong className="text-[var(--color-text)]">
                              {row.participation.contactInfo}
                            </strong>
                            {row.participation.availability && (
                              <> • {row.participation.availability}</>
                            )}
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {row.participation.skills.map((skill) => (
                              <Tag
                                key={skill}
                                label={t(getSkillLabelKey(skill))}
                                variant="neutral"
                              />
                            ))}
                          </div>
                          {row.participation.notes && (
                            <p className="text-[var(--color-text)] whitespace-pre-wrap pt-1">
                              {row.participation.notes}
                            </p>
                          )}
                        </div>
                      )}

                      {row.kind === 'donation' && row.donation && (
                        <div className="space-y-1 text-xs text-[var(--color-muted)]">
                          <p className="font-semibold text-[var(--color-text)] tabular-nums-strict">
                            {t('admin.participation.vow.amountLabel', {
                              amount: formatNumber(
                                row.donation.amountToman.toLocaleString('en-US'),
                              ),
                            })}{' '}
                            • {t('admin.participation.vow.trackingLabel')}:{' '}
                            <code dir="ltr" className="font-mono">
                              {toPersianDigits(row.donation.trackingCode)}
                            </code>
                          </p>
                          {row.donation.intentionNote && (
                            <p className="text-[var(--color-text)] whitespace-pre-wrap">
                              {row.donation.intentionNote}
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    <span className="text-[11px] text-[var(--color-muted)] tabular-nums-strict shrink-0">
                      {formatJalaliDateTimePersian(row.createdAt)}
                    </span>
                  </div>

                  <div className="pt-3 border-t border-[var(--color-border)] grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                    <div className="md:col-span-3">
                      <select
                        value={draft.status}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [row.id]: {
                              ...draft,
                              status: e.target
                                .value as CulturalVowWorkflowStatus,
                            },
                          }))
                        }
                        className="w-full min-h-[38px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-xs sm:text-sm"
                      >
                        <option value="new">
                          {t('admin.participation.vowStatus.new')}
                        </option>
                        <option value="in_review">
                          {t('admin.participation.vowStatus.in_review')}
                        </option>
                        <option value="accepted">
                          {t('admin.participation.vowStatus.accepted')}
                        </option>
                        <option value="completed">
                          {t('admin.participation.vowStatus.completed')}
                        </option>
                      </select>
                    </div>
                    <div className="md:col-span-6">
                      <input
                        type="text"
                        value={draft.note}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [row.id]: { ...draft, note: e.target.value },
                          }))
                        }
                        placeholder={t(
                          'admin.participation.submissions.notePlaceholder',
                        )}
                        className="w-full min-h-[38px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] placeholder:text-[var(--color-muted)] border border-[var(--color-border-strong)] text-xs sm:text-sm"
                      />
                    </div>
                    <div className="md:col-span-3 flex justify-end">
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        startIcon={<Save className="w-3.5 h-3.5" />}
                        onClick={() => void handleSave(row.id)}
                      >
                        {t('admin.participation.submissions.saveReview')}
                      </Button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
