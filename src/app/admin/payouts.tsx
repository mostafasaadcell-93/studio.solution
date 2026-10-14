import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Segmented, StatusPill, Text } from '@/components/ui';
import { PageTitle, Panel, Table, useAdminPeople, useInputModal } from '@/features/admin/ui';
import { formatDateTime } from '@/lib/dates';
import { formatUsd } from '@/lib/money';
import { formatPhone } from '@/lib/phone';
import { must, rpc, supabase } from '@/lib/supabase';
import type { PayoutRequest } from '@/lib/types';

export default function AdminPayouts() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const modal = useInputModal();
  const [status, setStatus] = useState<'requested' | 'sent' | 'rejected'>('requested');
  const q = useQuery({
    queryKey: ['admin', 'payouts', status],
    queryFn: async () => must(await supabase.from('payout_requests').select('*').eq('status', status).order('created_at', { ascending: status === 'requested' }).limit(200)) as PayoutRequest[],
  });
  const people = useAdminPeople((q.data ?? []).map((p) => p.creative_id));
  const done = () => qc.invalidateQueries();
  return (
    <>
      <PageTitle title={t('admin.payouts')} sub={t('admin.payoutHow')} />
      <Segmented options={(['requested', 'sent', 'rejected'] as const).map((s) => ({ value: s, label: t(`payoutStatus.${s}`) }))} value={status} onChange={setStatus} />
      <Panel title={t('admin.resultsN', { count: q.data?.length ?? 0 })}>
        <Table
          rows={q.data ?? []}
          keyOf={(p) => p.id}
          columns={[
            { key: 'c', label: t('admin.creative'), render: (p) => <Text variant="bodyStrong">{people?.get(p.creative_id)?.full_name ?? '…'}</Text> },
            { key: 'a', label: t('wallet.amount'), flex: 0.7, render: (p) => <Text variant="bodyStrong" ltr>{formatUsd(p.amount_usd)}</Text> },
            { key: 'w', label: t('admin.whishNumber'), render: (p) => <Text variant="body" ltr>{formatPhone(p.whish_phone_e164)}</Text> },
            { key: 't', label: t('admin.requested'), render: (p) => <Text variant="caption" color="ink2">{formatDateTime(p.created_at)}</Text> },
            {
              key: 'x',
              label: status === 'requested' ? '' : t('admin.reference'),
              flex: 1.5,
              render: (p) =>
                status === 'requested' ? (
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Button label={t('admin.markSent')} size="sm" onPress={() => modal.ask({ title: t('admin.markSent'), label: t('admin.whishReference'), onSubmit: (v) => rpc('mark_payout_sent', { p_id: p.id, p_reference: v }).then(done) })} />
                    <Button label={t('admin.reject')} size="sm" variant="ghost" onPress={() => modal.ask({ title: t('admin.reject'), label: t('admin.reason'), onSubmit: (v) => rpc('reject_payout', { p_id: p.id, p_reason: v }).then(done) })} />
                  </View>
                ) : (
                  <StatusPill tone={p.status === 'sent' ? 'released' : 'cancelled'} label={p.whish_reference ?? p.reject_reason ?? ''} />
                ),
            },
          ]}
        />
      </Panel>
      {modal.node}
    </>
  );
}
