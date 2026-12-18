import { HeartHandshake, Puzzle, Save } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  DEFAULT_CULTURAL_VOW_FINANCE_CONFIG,
  EXTENSION_CULTURAL_VOW_ENABLED_KEY,
  EXTENSION_TRUSTED_CHANNELS_ENABLED_KEY,
  type CulturalVowFinanceConfig,
  type ExtensionModuleFlags,
  type ExtensionToggleKey,
} from '../../../core/services/extensionSettingsService';
import { useAuth } from '../../auth/AuthContext';
import { Alert, Button, FormField, Tag } from '../../components/ui';
import type { ResourceKey } from '../../resources/fa';
import { t } from '../../resources/i18n';
import { appContainer } from '../../services/appContainer';

export function AdminExtensionModulesPanel() {
  const { currentUser } = useAuth();
  const [flags, setFlags] = useState<ExtensionModuleFlags>({
    trustedChannelsEnabled: true,
    culturalVowEnabled: true,
  });
  const [adminEitaaUrl, setAdminEitaaUrl] = useState('');
  const [financeConfig, setFinanceConfig] = useState<CulturalVowFinanceConfig>({
    ...DEFAULT_CULTURAL_VOW_FINANCE_CONFIG,
  });

  const [isSavingEitaa, setIsSavingEitaa] = useState(false);
  const [isSavingFinance, setIsSavingFinance] = useState(false);
  const [extFeedback, setExtFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);
  const [financeFeedback, setFinanceFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);

  const loadAll = useCallback(async () => {
    await appContainer.ensureInitializedAtStartup();
    const [loadedFlags, loadedEitaa, loadedFinance] = await Promise.all([
      appContainer.extensionSettingsService.getPublicExtensionFlagsAsync(),
      appContainer.extensionSettingsService.getPublicAdminEitaaUrlAsync(),
      appContainer.extensionSettingsService.getPublicCulturalVowFinanceConfigAsync(),
    ]);
    setFlags(loadedFlags);
    setAdminEitaaUrl(loadedEitaa);
    setFinanceConfig(loadedFinance);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleToggleExtension = async (
    key: ExtensionToggleKey,
    nextValue: boolean,
    labelKey: ResourceKey,
  ) => {
    setExtFeedback(null);
    const res =
      await appContainer.extensionSettingsService.setExtensionFlagAsync(
        currentUser,
        key,
        nextValue,
      );
    if (!res.ok || !res.data) {
      setExtFeedback({
        variant: 'error',
        message: res.messageKey
          ? t(res.messageKey as ResourceKey)
          : t('admin.forbidden.title'),
      });
      return;
    }
    setFlags(res.data);
    window.dispatchEvent(new CustomEvent('meraj:extensions-changed'));
    setExtFeedback({
      variant: 'success',
      message: t('admin.extensions.flagUpdated', { name: t(labelKey) }),
    });
  };

  const handleSaveEitaa = async (event: FormEvent) => {
    event.preventDefault();
    setExtFeedback(null);
    setIsSavingEitaa(true);
    try {
      const res =
        await appContainer.extensionSettingsService.saveAdminEitaaUrlAsync(
          currentUser,
          adminEitaaUrl,
        );
      if (!res.ok) {
        setExtFeedback({
          variant: 'error',
          message: res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('admin.extensions.error.invalidHttpsUrl'),
        });
        return;
      }
      setAdminEitaaUrl(res.data ?? '');
      window.dispatchEvent(new CustomEvent('meraj:extensions-changed'));
      setExtFeedback({
        variant: 'success',
        message: t('admin.extensions.eitaa.saved'),
      });
    } finally {
      setIsSavingEitaa(false);
    }
  };

  const handleSaveFinance = async (event: FormEvent) => {
    event.preventDefault();
    setFinanceFeedback(null);
    setIsSavingFinance(true);
    try {
      const res =
        await appContainer.extensionSettingsService.saveCulturalVowFinanceConfigAsync(
          currentUser,
          financeConfig,
        );
      if (!res.ok || !res.data) {
        setFinanceFeedback({
          variant: 'error',
          message: res.messageKey
            ? t(res.messageKey as ResourceKey)
            : t('admin.extensions.error.invalidHttpsUrl'),
        });
        return;
      }
      setFinanceConfig(res.data);
      window.dispatchEvent(new CustomEvent('meraj:extensions-changed'));
      setFinanceFeedback({
        variant: 'success',
        message: t('admin.culturalVowFinance.saved'),
      });
    } finally {
      setIsSavingFinance(false);
    }
  };

  const extensionToggleItems: Array<{
    key: ExtensionToggleKey;
    enabled: boolean;
    nameKey: ResourceKey;
    descKey: ResourceKey;
  }> = [
    {
      key: EXTENSION_TRUSTED_CHANNELS_ENABLED_KEY,
      enabled: flags.trustedChannelsEnabled,
      nameKey: 'admin.extensions.trustedChannels.name',
      descKey: 'admin.extensions.trustedChannels.desc',
    },
    {
      key: EXTENSION_CULTURAL_VOW_ENABLED_KEY,
      enabled: flags.culturalVowEnabled,
      nameKey: 'admin.extensions.culturalVow.name',
      descKey: 'admin.extensions.culturalVow.desc',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Card 1: Extension Modules + Admin Eitaa URL */}
      <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-5">
        <div className="space-y-1 pb-4 border-b border-[var(--color-border)]">
          <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)] flex items-center gap-2">
            <Puzzle
              className="w-5 h-5 text-[var(--color-primary)] shrink-0"
              aria-hidden="true"
            />
            <span>{t('admin.extensions.title')}</span>
          </h2>
          <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
            {t('admin.extensions.subtitle')}
          </p>
        </div>

        {extFeedback && (
          <Alert
            variant={extFeedback.variant}
            message={extFeedback.message}
            onDismiss={() => setExtFeedback(null)}
          />
        )}

        <ul className="divide-y divide-[var(--color-border)]">
          {extensionToggleItems.map((item) => (
            <li
              key={item.key}
              className="py-3.5 flex flex-wrap items-center justify-between gap-4"
            >
              <div className="space-y-0.5 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-[var(--color-text)]">
                    {t(item.nameKey)}
                  </span>
                  <code
                    dir="ltr"
                    className="text-[11px] font-mono text-[var(--color-muted)] bg-[var(--color-surface-alt)] px-1.5 py-0.5 rounded"
                  >
                    {item.key}
                  </code>
                </div>
                <p className="text-xs text-[var(--color-muted)]">
                  {t(item.descKey)}
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <Tag
                  label={
                    item.enabled
                      ? t('admin.settings.flagEnabled')
                      : t('admin.settings.flagDisabled')
                  }
                  variant={item.enabled ? 'success' : 'neutral'}
                />
                <button
                  type="button"
                  role="switch"
                  aria-checked={item.enabled}
                  aria-label={t('admin.settings.flagToggleAria', {
                    name: t(item.nameKey),
                  })}
                  onClick={() =>
                    void handleToggleExtension(
                      item.key,
                      !item.enabled,
                      item.nameKey,
                    )
                  }
                  className={`relative inline-flex h-7 w-12 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)] ${
                    item.enabled
                      ? 'bg-[var(--color-primary-button)] border-transparent'
                      : 'bg-[var(--color-surface-alt)] border-[var(--color-border-strong)]'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                      item.enabled ? '-translate-x-6' : '-translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </li>
          ))}
        </ul>

        {/* Admin Eitaa URL for Submit Content Shortcut */}
        <form
          onSubmit={(e) => void handleSaveEitaa(e)}
          className="pt-4 border-t border-[var(--color-border)] space-y-3"
        >
          <div className="space-y-1.5">
            <label
              htmlFor="admin-extension-eitaa-url"
              className="block text-sm font-medium text-[var(--color-text)]"
            >
              {t('admin.extensions.eitaa.title')}
            </label>
            <input
              id="admin-extension-eitaa-url"
              type="url"
              dir="ltr"
              value={adminEitaaUrl}
              onChange={(e) => setAdminEitaaUrl(e.target.value)}
              placeholder={t('admin.extensions.eitaa.placeholder')}
              className="w-full min-h-[42px] rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] placeholder:text-[var(--color-muted)] border border-[var(--color-border-strong)] px-3.5 py-2 text-sm text-left focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-primary)]"
            />
            <p className="text-xs text-[var(--color-muted)]">
              {t('admin.extensions.eitaa.hint')}
            </p>
          </div>
          <div className="flex justify-end">
            <Button
              type="submit"
              variant="secondary"
              size="sm"
              disabled={isSavingEitaa}
              startIcon={<Save className="w-4 h-4" />}
            >
              {t('admin.extensions.eitaa.saveButton')}
            </Button>
          </div>
        </form>
      </section>

      {/* Card 2: Cultural Vow Financial Support Settings */}
      <section className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-5">
        <div className="space-y-1 pb-4 border-b border-[var(--color-border)]">
          <h2 className="text-base sm:text-lg font-bold text-[var(--color-text)] flex items-center gap-2">
            <HeartHandshake
              className="w-5 h-5 text-[var(--color-primary)] shrink-0"
              aria-hidden="true"
            />
            <span>{t('admin.culturalVowFinance.title')}</span>
          </h2>
          <p className="text-xs sm:text-sm text-[var(--color-muted)] leading-relaxed">
            {t('admin.culturalVowFinance.subtitle')}
          </p>
        </div>

        {financeFeedback && (
          <Alert
            variant={financeFeedback.variant}
            message={financeFeedback.message}
            onDismiss={() => setFinanceFeedback(null)}
          />
        )}

        <form onSubmit={(e) => void handleSaveFinance(e)} className="space-y-4">
          <FormField
            id="vow-finance-desc"
            label={t('admin.culturalVowFinance.field.description')}
            kind="textarea"
            rows={3}
            value={financeConfig.description}
            onChange={(v) =>
              setFinanceConfig((prev) => ({ ...prev, description: v }))
            }
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="vow-finance-card"
                className="block text-sm font-medium text-[var(--color-text)]"
              >
                {t('admin.culturalVowFinance.field.cardNumber')}
              </label>
              <input
                id="vow-finance-card"
                type="text"
                dir="ltr"
                value={financeConfig.cardNumber}
                onChange={(e) =>
                  setFinanceConfig((prev) => ({
                    ...prev,
                    cardNumber: e.target.value,
                  }))
                }
                placeholder="6037-9975-...."
                className="w-full min-h-[42px] rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] placeholder:text-[var(--color-muted)] border border-[var(--color-border-strong)] px-3.5 py-2 text-sm text-left font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="vow-finance-sheba"
                className="block text-sm font-medium text-[var(--color-text)]"
              >
                {t('admin.culturalVowFinance.field.shebaNumber')}
              </label>
              <input
                id="vow-finance-sheba"
                type="text"
                dir="ltr"
                value={financeConfig.shebaNumber}
                onChange={(e) =>
                  setFinanceConfig((prev) => ({
                    ...prev,
                    shebaNumber: e.target.value,
                  }))
                }
                placeholder="IR..."
                className="w-full min-h-[42px] rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] placeholder:text-[var(--color-muted)] border border-[var(--color-border-strong)] px-3.5 py-2 text-sm text-left font-mono"
              />
            </div>

            <FormField
              id="vow-finance-holder"
              label={t('admin.culturalVowFinance.field.accountHolder')}
              value={financeConfig.accountHolder}
              onChange={(v) =>
                setFinanceConfig((prev) => ({ ...prev, accountHolder: v }))
              }
            />

            <div className="space-y-1.5">
              <label
                htmlFor="vow-finance-gateway"
                className="block text-sm font-medium text-[var(--color-text)]"
              >
                {t('admin.culturalVowFinance.field.gatewayUrl')}
              </label>
              <input
                id="vow-finance-gateway"
                type="url"
                dir="ltr"
                value={financeConfig.officialGatewayUrl}
                onChange={(e) =>
                  setFinanceConfig((prev) => ({
                    ...prev,
                    officialGatewayUrl: e.target.value,
                  }))
                }
                placeholder="https://..."
                className="w-full min-h-[42px] rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text)] placeholder:text-[var(--color-muted)] border border-[var(--color-border-strong)] px-3.5 py-2 text-sm text-left"
              />
            </div>
          </div>

          <div className="pt-1 flex justify-end">
            <Button
              type="submit"
              variant="primary"
              disabled={isSavingFinance}
              startIcon={<Save className="w-4 h-4" />}
            >
              {t('admin.culturalVowFinance.saveButton')}
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}
