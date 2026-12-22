import { Edit3, Plus, Save, Sparkles, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { AppUser } from '../../../../core/domain/auth';
import {
  SUGGESTED_CLUB_WHEEL_SEGMENTS,
  isWheelSegmentExhausted,
  normalizeStoreDeliveryType,
  parseClubUniqueCodesList,
  type ClubStoreDeliveryType,
  type ClubWheelConfig,
  type ClubWheelRewardType,
  type ClubWheelSegment,
} from '../../../../core/services/clubBackendAdapter';
import { CLUB_STATE_CHANGED_EVENT } from '../../../components/club/ClubRewardToast';
import { ClubWheelSvg } from '../../../components/club/ClubWheelSvg';
import { Alert, Button, Tag } from '../../../components/ui';
import type { ResourceKey } from '../../../resources/fa';
import { toPersianDigits } from '../../../resources/formatters';
import { t } from '../../../resources/i18n';
import { appContainer } from '../../../services/appContainer';
import {
  AdminPrizeDeliveryFields,
  createEmptyAdminPrizeDeliveryDraft,
  draftToPrizeDeliveryPayload,
  prizeDeliveryConfigToDraft,
  type AdminPrizeDeliveryDraft,
} from './AdminPrizeDeliveryFields';

export interface AdminClubWheelTabProps {
  currentUser: AppUser | null;
  config: ClubWheelConfig;
  onReload: () => Promise<void>;
}

const PRESET_SEGMENT_COLORS = [
  '#0f766e',
  '#b45309',
  '#0369a1',
  '#047857',
  '#7c2d12',
  '#64748b',
  '#4338ca',
  '#be123c',
] as const;

interface SegmentDraftForm {
  editingId?: string;
  label: string;
  rewardType: ClubWheelRewardType;
  coinAmount: string;
  prizeTitle: string;
  delivery: AdminPrizeDeliveryDraft;
  weight: string;
  colorHex: string;
  isActive: boolean;
}

const EMPTY_SEGMENT_FORM: SegmentDraftForm = {
  label: '',
  rewardType: 'coins',
  coinAmount: '10',
  prizeTitle: '',
  delivery: createEmptyAdminPrizeDeliveryDraft(),
  weight: '15',
  colorHex: PRESET_SEGMENT_COLORS[0],
  isActive: true,
};

function getDeliveryBadgeKey(deliveryType?: ClubStoreDeliveryType): ResourceKey {
  const normalized = normalizeStoreDeliveryType(deliveryType);
  if (normalized === 'instant_code') return 'club.store.deliveryBadge.instantCode';
  if (normalized === 'instant_file') return 'club.store.deliveryBadge.instantFile';
  return 'club.store.deliveryBadge.manualDelivery';
}

function getDeliveryBadgeVariant(
  deliveryType?: ClubStoreDeliveryType,
): 'success' | 'accent' | 'neutral' {
  const normalized = normalizeStoreDeliveryType(deliveryType);
  if (normalized === 'instant_code') return 'success';
  if (normalized === 'instant_file') return 'accent';
  return 'neutral';
}

function cloneWheelConfig(src: ClubWheelConfig): ClubWheelConfig {
  return {
    ...src,
    segments: src.segments.map((s) => ({
      ...s,
      ...(s.uniqueCodes ? { uniqueCodes: [...s.uniqueCodes] } : {}),
    })),
  };
}

export function AdminClubWheelTab({
  currentUser,
  config,
  onReload,
}: AdminClubWheelTabProps) {
  const [draft, setDraft] = useState<ClubWheelConfig>(() => cloneWheelConfig(config));
  const [segForm, setSegForm] = useState<SegmentDraftForm>(EMPTY_SEGMENT_FORM);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    setDraft(cloneWheelConfig(config));
  }, [config]);

  const activeWeightSum = useMemo(() => {
    return draft.segments
      .filter((s) => s.isActive && s.weight > 0)
      .reduce((acc, s) => acc + Math.max(0, s.weight), 0);
  }, [draft.segments]);

  const activeCount = useMemo(
    () => draft.segments.filter((s) => s.isActive && s.weight > 0).length,
    [draft.segments],
  );

  const handleLoadSuggestedTemplate = () => {
    setDraft((prev) => ({
      ...prev,
      segments: SUGGESTED_CLUB_WHEEL_SEGMENTS.map((seg, idx) => ({
        ...seg,
        id: `seg_${Date.now()}_${idx}`,
      })),
    }));
    setFeedback({
      variant: 'success',
      message: t('admin.club.wheel.templateLoadedNotice'),
    });
  };

  const handleAddOrUpdateSegment = (event: FormEvent) => {
    event.preventDefault();
    setFeedback(null);
    const label = segForm.label.trim();
    if (!label) {
      setFeedback({
        variant: 'error',
        message: t('admin.club.wheel.error.invalidConfig'),
      });
      return;
    }
    const weight = Number.parseInt(segForm.weight, 10);
    if (!Number.isInteger(weight) || weight < 1 || weight > 100) {
      setFeedback({
        variant: 'error',
        message: t('admin.club.wheel.error.invalidConfig'),
      });
      return;
    }

    const coinAmount =
      segForm.rewardType === 'coins'
        ? Number.parseInt(segForm.coinAmount, 10)
        : undefined;
    if (
      segForm.rewardType === 'coins' &&
      (!Number.isInteger(coinAmount) || (coinAmount ?? 0) < 1)
    ) {
      setFeedback({
        variant: 'error',
        message: t('admin.club.wheel.error.invalidConfig'),
      });
      return;
    }

    const prizeTitle =
      segForm.rewardType === 'custom_prize'
        ? segForm.prizeTitle.trim() || label
        : undefined;

    let deliveryPayload = {};
    if (segForm.rewardType === 'custom_prize') {
      const d = segForm.delivery;
      if (d.deliveryType === 'instant_code') {
        if (d.codeMode === 'single_shared' && d.sharedCode.trim().length < 2) {
          setFeedback({
            variant: 'error',
            message: t('admin.club.store.error.invalidSharedCode'),
          });
          return;
        }
        if (
          d.codeMode === 'unique_pool' &&
          !segForm.editingId &&
          parseClubUniqueCodesList(d.uniqueCodesText).length < 1
        ) {
          setFeedback({
            variant: 'error',
            message: t('admin.club.store.error.invalidUniqueCodes'),
          });
          return;
        }
      } else if (d.deliveryType === 'instant_file') {
        if (!d.digitalFileId.trim() && !d.digitalExternalUrl.trim()) {
          setFeedback({
            variant: 'error',
            message: t('admin.club.store.error.missingDigitalAsset'),
          });
          return;
        }
      }
      deliveryPayload = draftToPrizeDeliveryPayload(d);
    }

    const nextSeg: ClubWheelSegment = {
      id:
        segForm.editingId ??
        `seg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label,
      rewardType: segForm.rewardType,
      coinAmount,
      prizeTitle,
      ...deliveryPayload,
      weight,
      colorHex: segForm.colorHex,
      isActive: segForm.isActive,
    };

    setDraft((prev) => ({
      ...prev,
      segments: segForm.editingId
        ? prev.segments.map((s) => (s.id === segForm.editingId ? nextSeg : s))
        : [...prev.segments, nextSeg],
    }));

    const nextColor =
      PRESET_SEGMENT_COLORS[
        (draft.segments.length + 1) % PRESET_SEGMENT_COLORS.length
      ];
    setSegForm({
      ...EMPTY_SEGMENT_FORM,
      delivery: createEmptyAdminPrizeDeliveryDraft(),
      colorHex: nextColor,
    });
  };

  const handleEditSegment = (seg: ClubWheelSegment) => {
    setSegForm({
      editingId: seg.id,
      label: seg.label,
      rewardType: seg.rewardType,
      coinAmount: String(seg.coinAmount ?? 10),
      prizeTitle: seg.prizeTitle ?? '',
      delivery: prizeDeliveryConfigToDraft(seg),
      weight: String(seg.weight),
      colorHex: seg.colorHex,
      isActive: seg.isActive,
    });
  };

  const handleToggleSegmentActive = (segId: string) => {
    setDraft((prev) => ({
      ...prev,
      segments: prev.segments.map((s) =>
        s.id === segId ? { ...s, isActive: !s.isActive } : s,
      ),
    }));
  };

  const handleRemoveSegment = (segId: string) => {
    setDraft((prev) => ({
      ...prev,
      segments: prev.segments.filter((s) => s.id !== segId),
    }));
    if (segForm.editingId === segId) {
      setSegForm(EMPTY_SEGMENT_FORM);
    }
  };

  const handleSaveWheelConfig = async () => {
    setIsSaving(true);
    setFeedback(null);
    try {
      const res = await appContainer.clubService.saveWheelConfigAsync(
        currentUser,
        draft,
      );
      if (!res.ok || !res.data) {
        setFeedback({
          variant: 'error',
          message: res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('admin.club.wheel.error.invalidConfig'),
        });
        return;
      }
      setDraft(cloneWheelConfig(res.data));
      window.dispatchEvent(new CustomEvent(CLUB_STATE_CHANGED_EVENT));
      setFeedback({
        variant: 'success',
        message: t('admin.club.wheel.saved'),
      });
      await onReload();
    } finally {
      setIsSaving(false);
    }
  };

  const updatePolicyInt = (
    key: 'freeSpinsPerDay' | 'paidSpinCoinCost' | 'maxPaidSpinsPerDay',
    raw: string,
  ) => {
    const val = raw.trim() === '' ? 0 : Number.parseInt(raw, 10);
    setDraft((prev) => ({
      ...prev,
      [key]: Number.isFinite(val) ? val : 0,
    }));
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <Alert
          variant={feedback.variant}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      )}

      {/* Spin Policy Section */}
      <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--color-border)]">
          <div className="space-y-1">
            <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
              {t('admin.club.wheel.policyTitle')}
            </h2>
            <p className="text-xs text-[var(--color-muted)]">
              {t('admin.club.wheel.policySubtitle')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              startIcon={<Sparkles className="w-4 h-4" />}
              onClick={handleLoadSuggestedTemplate}
            >
              {t('admin.club.wheel.loadTemplateButton')}
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={isSaving}
              startIcon={<Save className="w-4 h-4" />}
              onClick={() => void handleSaveWheelConfig()}
            >
              {t('admin.club.wheel.saveButton')}
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
          <label className="inline-flex items-center gap-2 min-h-[40px] text-xs sm:text-sm font-semibold text-[var(--color-text)] cursor-pointer">
            <input
              type="checkbox"
              checked={draft.enabled}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, enabled: e.target.checked }))
              }
            />
            <span>{t('admin.club.wheel.field.enabled')}</span>
          </label>

          <div className="space-y-1.5">
            <label
              htmlFor="club-wheel-free-spins"
              className="block text-xs font-medium text-[var(--color-text)]"
            >
              {t('admin.club.wheel.field.freeSpinsPerDay')}
            </label>
            <input
              id="club-wheel-free-spins"
              type="number"
              dir="ltr"
              min={0}
              max={20}
              value={draft.freeSpinsPerDay}
              onChange={(e) => updatePolicyInt('freeSpinsPerDay', e.target.value)}
              className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-sm font-mono tabular-nums-strict"
            />
          </div>

          <label className="inline-flex items-center gap-2 min-h-[40px] text-xs sm:text-sm font-semibold text-[var(--color-text)] cursor-pointer">
            <input
              type="checkbox"
              checked={draft.paidSpinEnabled}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  paidSpinEnabled: e.target.checked,
                }))
              }
            />
            <span>{t('admin.club.wheel.field.paidSpinEnabled')}</span>
          </label>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1.5">
              <label
                htmlFor="club-wheel-paid-cost"
                className="block text-[11px] font-medium text-[var(--color-text)]"
              >
                {t('admin.club.wheel.field.paidSpinCoinCost')}
              </label>
              <input
                id="club-wheel-paid-cost"
                type="number"
                dir="ltr"
                min={1}
                max={10000}
                disabled={!draft.paidSpinEnabled}
                value={draft.paidSpinCoinCost}
                onChange={(e) => updatePolicyInt('paidSpinCoinCost', e.target.value)}
                className="w-full min-h-[40px] px-2.5 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-sm font-mono tabular-nums-strict disabled:opacity-50"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="club-wheel-paid-max"
                className="block text-[11px] font-medium text-[var(--color-text)]"
              >
                {t('admin.club.wheel.field.maxPaidSpinsPerDay')}
              </label>
              <input
                id="club-wheel-paid-max"
                type="number"
                dir="ltr"
                min={1}
                max={50}
                disabled={!draft.paidSpinEnabled}
                value={draft.maxPaidSpinsPerDay}
                onChange={(e) => updatePolicyInt('maxPaidSpinsPerDay', e.target.value)}
                className="w-full min-h-[40px] px-2.5 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-sm font-mono tabular-nums-strict disabled:opacity-50"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Segments Editor + Live Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-5">
          {/* Add/Edit Segment Form */}
          <form
            onSubmit={handleAddOrUpdateSegment}
            className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--color-border)]">
              <h3 className="text-sm font-bold text-[var(--color-text)]">
                {segForm.editingId
                  ? t('admin.club.wheel.segmentFormEditTitle')
                  : t('admin.club.wheel.segmentFormAddTitle')}
              </h3>
              {segForm.editingId && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  startIcon={<X className="w-3.5 h-3.5" />}
                  onClick={() => setSegForm(EMPTY_SEGMENT_FORM)}
                >
                  {t('common.cancel')}
                </Button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label
                  htmlFor="club-seg-label"
                  className="block text-xs font-medium text-[var(--color-text)]"
                >
                  {t('admin.club.wheel.seg.label')}
                </label>
                <input
                  id="club-seg-label"
                  type="text"
                  required
                  maxLength={40}
                  value={segForm.label}
                  onChange={(e) =>
                    setSegForm((prev) => ({ ...prev, label: e.target.value }))
                  }
                  placeholder={t('admin.club.wheel.seg.labelPlaceholder')}
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="club-seg-type"
                  className="block text-xs font-medium text-[var(--color-text)]"
                >
                  {t('admin.club.wheel.seg.rewardType')}
                </label>
                <select
                  id="club-seg-type"
                  value={segForm.rewardType}
                  onChange={(e) =>
                    setSegForm((prev) => ({
                      ...prev,
                      rewardType: e.target.value as ClubWheelRewardType,
                    }))
                  }
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-sm"
                >
                  <option value="coins">{t('admin.club.wheel.type.coins')}</option>
                  <option value="custom_prize">
                    {t('admin.club.wheel.type.custom_prize')}
                  </option>
                  <option value="extra_spin">
                    {t('admin.club.wheel.type.extra_spin')}
                  </option>
                  <option value="empty">{t('admin.club.wheel.type.empty')}</option>
                </select>
              </div>

              {segForm.rewardType === 'coins' && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="club-seg-coins"
                    className="block text-xs font-medium text-[var(--color-text)]"
                  >
                    {t('admin.club.wheel.seg.coinAmount')}
                  </label>
                  <input
                    id="club-seg-coins"
                    type="number"
                    dir="ltr"
                    min={1}
                    max={50000}
                    required
                    value={segForm.coinAmount}
                    onChange={(e) =>
                      setSegForm((prev) => ({ ...prev, coinAmount: e.target.value }))
                    }
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-sm font-mono tabular-nums-strict"
                  />
                </div>
              )}

              {segForm.rewardType === 'custom_prize' && (
                <>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="club-seg-prize"
                      className="block text-xs font-medium text-[var(--color-text)]"
                    >
                      {t('admin.club.wheel.seg.prizeTitle')}
                    </label>
                    <input
                      id="club-seg-prize"
                      type="text"
                      maxLength={120}
                      value={segForm.prizeTitle}
                      onChange={(e) =>
                        setSegForm((prev) => ({ ...prev, prizeTitle: e.target.value }))
                      }
                      placeholder={t('admin.club.wheel.seg.prizePlaceholder')}
                      className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-sm"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <AdminPrizeDeliveryFields
                      currentUser={currentUser}
                      idPrefix="admin-wheel-seg"
                      value={segForm.delivery}
                      onChange={(nextDelivery) =>
                        setSegForm((prev) => ({ ...prev, delivery: nextDelivery }))
                      }
                    />
                  </div>
                </>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="club-seg-weight"
                  className="block text-xs font-medium text-[var(--color-text)]"
                >
                  {t('admin.club.wheel.seg.weight')}
                </label>
                <input
                  id="club-seg-weight"
                  type="number"
                  dir="ltr"
                  min={1}
                  max={100}
                  required
                  value={segForm.weight}
                  onChange={(e) =>
                    setSegForm((prev) => ({ ...prev, weight: e.target.value }))
                  }
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border-strong)] text-sm font-mono tabular-nums-strict"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <span className="block text-xs font-medium text-[var(--color-text)]">
                  {t('admin.club.wheel.seg.color')}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {PRESET_SEGMENT_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setSegForm((prev) => ({ ...prev, colorHex: hex }))}
                      className={`w-7 h-7 rounded-[var(--radius-control)] border-2 transition-transform ${
                        segForm.colorHex.toLowerCase() === hex.toLowerCase()
                          ? 'border-[var(--color-text)] scale-110'
                          : 'border-transparent'
                      }`}
                      style={{ backgroundColor: hex }}
                      aria-label={hex}
                    />
                  ))}
                  <input
                    type="color"
                    value={segForm.colorHex}
                    onChange={(e) =>
                      setSegForm((prev) => ({ ...prev, colorHex: e.target.value }))
                    }
                    className="w-9 h-7 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-transparent cursor-pointer"
                    aria-label={t('admin.club.wheel.seg.color')}
                  />
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-[var(--color-border)] flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--color-text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={segForm.isActive}
                  onChange={(e) =>
                    setSegForm((prev) => ({ ...prev, isActive: e.target.checked }))
                  }
                />
                <span>{t('admin.club.store.field.isActive')}</span>
              </label>

              <Button
                type="submit"
                variant="outline"
                size="sm"
                startIcon={
                  segForm.editingId ? (
                    <Save className="w-3.5 h-3.5" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )
                }
              >
                {segForm.editingId
                  ? t('admin.club.wheel.updateSegmentButton')
                  : t('admin.club.wheel.addSegmentButton')}
              </Button>
            </div>
          </form>

          {/* Segments List */}
          <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--color-border)]">
              <h3 className="text-sm font-bold text-[var(--color-text)]">
                {t('admin.club.wheel.segmentsListTitle')}
              </h3>
              <span className="text-xs text-[var(--color-muted)] tabular-nums-strict">
                {toPersianDigits(draft.segments.length)}
              </span>
            </div>

            {draft.segments.length === 0 ? (
              <p className="py-6 text-center text-xs sm:text-sm text-[var(--color-muted)]">
                {t('admin.club.wheel.emptySegments')}
              </p>
            ) : (
              <div className="space-y-2.5">
                {draft.segments.map((seg) => {
                  const pct =
                    seg.isActive && activeWeightSum > 0
                      ? ((seg.weight / activeWeightSum) * 100).toFixed(1)
                      : '0.0';
                  const exhausted = isWheelSegmentExhausted(seg);
                  const remainingUnique =
                    seg.rewardType === 'custom_prize' &&
                    seg.deliveryType === 'instant_code' &&
                    seg.codeMode === 'unique_pool'
                      ? parseClubUniqueCodesList(seg.uniqueCodes).length
                      : null;
                  return (
                    <article
                      key={seg.id}
                      className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-alt)]/50 p-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-4 h-8 rounded-sm shrink-0 border border-black/10"
                          style={{ backgroundColor: seg.colorHex }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-bold text-[var(--color-text)]">
                              {seg.label}
                            </span>
                            <Tag
                              label={t(`admin.club.wheel.type.${seg.rewardType}` as ResourceKey)}
                              variant={seg.isActive ? 'neutral' : 'warning'}
                            />
                            {seg.rewardType === 'custom_prize' && (
                              <Tag
                                label={t(getDeliveryBadgeKey(seg.deliveryType))}
                                variant={getDeliveryBadgeVariant(seg.deliveryType)}
                              />
                            )}
                            {exhausted && (
                              <Tag
                                label={t('admin.club.wheel.codesExhaustedBadge')}
                                variant="warning"
                              />
                            )}
                          </div>
                          <p className="text-[11px] text-[var(--color-muted)] tabular-nums-strict">
                            {seg.rewardType === 'coins'
                              ? `+${toPersianDigits(seg.coinAmount ?? 0)} ${t('club.unit.coin')}`
                              : seg.rewardType === 'custom_prize'
                                ? seg.prizeTitle || seg.label
                                : seg.rewardType === 'extra_spin'
                                  ? t('admin.club.wheel.type.extra_spin')
                                  : t('admin.club.wheel.type.empty')}{' '}
                            {remainingUnique !== null
                              ? `• ${t('admin.club.store.uniqueCodesCount', { count: toPersianDigits(remainingUnique) })} `
                              : ''}
                            • {t('admin.club.wheel.weightLabel', { weight: toPersianDigits(seg.weight) })}{' '}
                            • {t('admin.club.wheel.chanceLabel', { percent: toPersianDigits(pct) })}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleToggleSegmentActive(seg.id)}
                        >
                          {seg.isActive
                            ? t('admin.club.store.deactivateButton')
                            : t('admin.club.store.activateButton')}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          startIcon={<Edit3 className="w-3.5 h-3.5" />}
                          onClick={() => handleEditSegment(seg)}
                        >
                          {t('common.edit')}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          startIcon={<Trash2 className="w-3.5 h-3.5" />}
                          onClick={() => handleRemoveSegment(seg.id)}
                        >
                          {t('common.delete')}
                        </Button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Live Wheel Preview Column */}
        <aside className="lg:col-span-5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 space-y-4 lg:sticky lg:top-6">
          <div className="space-y-1 pb-2 border-b border-[var(--color-border)]">
            <h3 className="text-sm font-bold text-[var(--color-text)]">
              {t('admin.club.wheel.livePreviewTitle')}
            </h3>
            <p className="text-xs text-[var(--color-muted)] tabular-nums-strict">
              {t('admin.club.wheel.livePreviewMeta', {
                active: toPersianDigits(activeCount),
                weight: toPersianDigits(activeWeightSum),
              })}
            </p>
          </div>

          <ClubWheelSvg
            segments={draft.segments}
            rotationDeg={0}
            isSpinning={false}
            size={285}
            emptyLabel={t('admin.club.wheel.previewNeedTwo')}
          />

          <p className="text-[11px] text-[var(--color-muted)] text-center leading-relaxed">
            {t('admin.club.wheel.saveReminderNote')}
          </p>
        </aside>
      </div>
    </div>
  );
}
