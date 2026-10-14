import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button, Segmented, StatusPill, Text } from '@/components/ui';
import { LinkText, PageTitle, Panel, Table, useAdminPeople, useInputModal } from '@/features/admin/ui';
import { formatDateTime } from '@/lib/dates';
import { formatUsd } from '@/lib/money';
import { formatPhone } from '@/lib/phone';
import { must, rpc, supabase } from '@/lib/supabase';

type Refund = { id: string; booking_id: string; client_id: string; amount_usd: string; reason: string; status: string; whish_reference: string | null; created_at: string; bookings: { code: string } };

export default function AdminRefunds() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const modal = useInputModal();
  const [status, setStatus] = useState<'pending' | 'sent'>('pending');
  const q = useQuery({
    queryKey: ['admin', 'refunds', status],
    queryFn: async () => must(await supabase.from('refunds').select('*, bookings(code)').eq('status', status).order('created_at').limit(200)) as Refund[],
  });
  const people = useAdminPeople((q.data ?? []).map((r) => r.client_id));
  return (
    <>
      <PageTitle title={t('admin.refunds')} sub={t('admin.refundHow')} />
      <Segmented options={[{ value: 'pending', label: t('admin.toSend') }, { value: 'sent', label: t('payoutStatus.sent') }]} value={status} onChange={setStatus} />
      <Panel title={t('admin.resultsN', { count: q.data?.length ?? 0 })}>
        <Table
          rows={q.data ?? []}
          keyOf={(r) => r.id}
          columns={[
            { key: 'b', label: t('admin.code'), flex: 0.7, render: (r) => <LinkText onPress={() => router.push(`/admin/bookings/${r.booking_id}`)}>{r.bookings.code}</LinkText> },
            { key: 'c', label: t('admin.client'), render: (r) => <Text variant="bodyStrong">{people?.get(r.client_id)?.full_name ?? '…'}</Text> },
            { key: 'p', label: t('admin.whishNumber'), render: (r) => <Text variant="body" ltr>{formatPhone(people?.get(r.client_id)?.phone)}</Text> },
            { key: 'a', label: t('wallet.amount'), flex: 0.7, render: (r) => <Text variant="bodyStrong" ltr>{formatUsd(r.amount_usd)}</Text> },
            { key: 'r', label: t('admin.reason'), render: (r) => <Text variant="caption" color="ink2">{t(`ledger.${r.reason}`, { defaultValue: r.reason })}</Text> },
            { key: 't', label: t('admin.when'), render: (r) => <Text variant="caption" color="ink2">{formatDateTime(r.created_at)}</Text> },
            {
              key: 'x', label: '', render: (r) =>
                r.status === 'pending'
                  ? <Button label={t('admin.markSent')} size="sm" onPress={() => modal.ask({ title: t('admin.markSent'), label: t('admin.whishReference'), onSubmit: (v) => rpc('mark_refund_sent', { p_id: r.id, p_reference: v }).then(() => qc.invalidateQueries()) })} />
                  : <StatusPill tone="released" label={r.whish_reference ?? ''} />,
            },
          ]}
        />
      </Panel>
      {modal.node}
    </>
  );
}
