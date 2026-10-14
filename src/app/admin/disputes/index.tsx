import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Segmented, StatusPill, Text } from '@/components/ui';
import { PageTitle, Panel, Table } from '@/features/admin/ui';
import { formatDateTime } from '@/lib/dates';
import { formatUsd } from '@/lib/money';
import { must, supabase } from '@/lib/supabase';

type Row = { id: string; reason: string; description: string; status: string; created_at: string; client_refund_usd: string | null; bookings: { code: string; price_usd: string } };

export default function AdminDisputes() {
  const { t } = useTranslation();
  const [status, setStatus] = useState<'open' | 'resolved'>('open');
  const q = useQuery({
    queryKey: ['admin', 'disputes', status],
    queryFn: async () => must(await supabase.from('disputes').select('*, bookings(code,price_usd)').eq('status', status).order('created_at', { ascending: status === 'open' }).limit(100)) as Row[],
  });
  return (
    <>
      <PageTitle title={t('admin.disputes')} />
      <Segmented options={[{ value: 'open', label: t('dispute.status_open') }, { value: 'resolved', label: t('dispute.status_resolved') }]} value={status} onChange={setStatus} />
      <Panel title={t('admin.resultsN', { count: q.data?.length ?? 0 })}>
        <Table
          rows={q.data ?? []}
          keyOf={(d) => d.id}
          onRowPress={(d) => router.push(`/admin/disputes/${d.id}`)}
          columns={[
            { key: 'b', label: t('admin.code'), flex: 0.7, render: (d) => <Text variant="bodyStrong" ltr>{d.bookings.code}</Text> },
            { key: 'r', label: t('admin.reason'), render: (d) => <Text variant="body">{t(`dispute.reason_${d.reason}`)}</Text> },
            { key: 'd', label: t('admin.details'), flex: 2, render: (d) => <Text variant="caption" color="ink2" numberOfLines={2}>{d.description}</Text> },
            { key: 'p', label: t('booking.price'), flex: 0.6, render: (d) => <Text variant="bodyStrong" ltr>{formatUsd(d.bookings.price_usd)}</Text> },
            { key: 't', label: t('admin.opened'), render: (d) => <Text variant="caption" color="ink2">{formatDateTime(d.created_at)}</Text> },
            { key: 's', label: t('admin.status'), flex: 0.7, render: (d) => <StatusPill tone={d.status === 'open' ? 'disputed' : 'released'} label={t(`dispute.status_${d.status}`)} /> },
          ]}
        />
      </Panel>
    </>
  );
}
