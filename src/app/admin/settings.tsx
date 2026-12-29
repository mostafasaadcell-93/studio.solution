import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { Button, Notice, Text } from '@/components/ui';
import { PageTitle, Panel, Table, useInputModal } from '@/features/admin/ui';
import { useReference } from '@/features/reference/hooks';
import { rpc } from '@/lib/supabase';

const KEYS: { key: string; kind: 'pct' | 'num' | 'text' | 'bool' }[] = [
  { key: 'commission_rate', kind: 'pct' },
  { key: 'repeat_commission_rate', kind: 'pct' },
  { key: 'deposit_rate', kind: 'pct' },
  { key: 'balance_due_days_before', kind: 'num' },
  { key: 'auto_confirm_hours', kind: 'num' },
  { key: 'free_cancel_days_before', kind: 'num' },
  { key: 'cancel_fee_rate', kind: 'pct' },
  { key: 'request_expiry_hours', kind: 'num' },
  { key: 'max_open_requests', kind: 'num' },
  { key: 'deposit_payment_window_minutes', kind: 'num' },
  { key: 'min_payout_usd', kind: 'num' },
  { key: 'strikes_to_suspend', kind: 'num' },
  { key: 'payment_provider', kind: 'text' },
  { key: 'allow_mock_payments', kind: 'bool' },
  { key: 'min_app_version', kind: 'text' },
  { key: 'store_url_ios', kind: 'text' },
  { key: 'store_url_android', kind: 'text' },
];

const TEXT_HINT: Record<string, string> = {
  payment_provider: 'mock / whish',
  min_app_version: '1.0.0',
  store_url_ios: 'https://apps.apple.com/app/…',
  store_url_android: 'https://play.google.com/store/apps/details?id=com.clienttalentlink.app',
};

export default function AdminSettings() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const ref = useReference();
  const modal = useInputModal();
  const s = ref.ref?.settings ?? {};
  const show = (k: (typeof KEYS)[number]) => (k.kind === 'pct' ? `${Math.round(Number(s[k.key]) * 1000) / 10}%` : String(s[k.key] ?? ''));

  return (
    <>
      <PageTitle title={t('admin.settings')} sub={t('admin.settingsSub')} />
      <Notice tone="warning" title={t('admin.settingsWarn')} body={t('admin.settingsWarnBody')} />
      <Panel title={t('admin.platformRules')}>
        <Table
          rows={KEYS}
          keyOf={(k) => k.key}
          columns={[
            { key: 'n', label: t('admin.rule'), flex: 2, render: (k) => <Text variant="bodyStrong">{t(`settings.${k.key}`)}</Text> },
            { key: 'v', label: t('admin.value'), render: (k) => <Text variant="body" ltr>{show(k)}</Text> },
            {
              key: 'x',
              label: '',
              render: (k) => (
                <Button
                  label={t('common.edit')}
                  size="sm"
                  variant="secondary"
                  onPress={() =>
                    modal.ask({
                      title: t(`settings.${k.key}`),
                      label: k.kind === 'pct' ? t('admin.enterPercent') : k.kind === 'bool' ? 'true / false' : k.kind === 'text' ? TEXT_HINT[k.key] ?? t('admin.value') : t('admin.value'),
                      initial: k.kind === 'pct' ? String(Math.round(Number(s[k.key]) * 1000) / 10) : String(s[k.key] ?? ''),
                      onSubmit: async (v) => {
                        const value = k.kind === 'pct' ? Number(v) / 100 : k.kind === 'num' ? Number(v) : k.kind === 'bool' ? v === 'true' : v;
                        await rpc('update_setting', { p_key: k.key, p_value: value });
                        await qc.invalidateQueries({ queryKey: ['reference'] });
                      },
                    })
                  }
                />
              ),
            },
          ]}
        />
      </Panel>
      {modal.node}
    </>
  );
}
