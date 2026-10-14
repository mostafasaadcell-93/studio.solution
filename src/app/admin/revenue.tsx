import { useQuery } from '@tanstack/react-query';
import { Platform } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Text } from '@/components/ui';
import { PageTitle, Panel, Table } from '@/features/admin/ui';
import { formatUsd } from '@/lib/money';
import { rpc } from '@/lib/supabase';

type Row = { month: string; revenue: string; booked_value: string; bookings: number };

export default function AdminRevenue() {
  const { t } = useTranslation();
  const q = useQuery({ queryKey: ['admin', 'revenue'], queryFn: () => rpc<Row[]>('admin_revenue_monthly') });

  const exportCsv = () => {
    const csv = ['month,platform_revenue_usd,booked_value_usd,bookings', ...(q.data ?? []).map((r) => `${r.month.slice(0, 7)},${r.revenue},${r.booked_value},${r.bookings}`)].join('\n');
    if (Platform.OS === 'web') {
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'creative-hub-revenue.csv';
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  return (
    <>
      <PageTitle title={t('admin.revenue')} sub={t('admin.revenueSub')} right={<Button label={t('admin.exportCsv')} variant="secondary" onPress={exportCsv} />} />
      <Panel title={t('admin.byMonth')}>
        <Table
          rows={q.data ?? []}
          keyOf={(r) => r.month}
          columns={[
            { key: 'm', label: t('admin.month'), render: (r) => <Text variant="bodyStrong" ltr>{r.month.slice(0, 7)}</Text> },
            { key: 'r', label: t('admin.yourRevenue'), render: (r) => <Text variant="bodyStrong" color="success" ltr>{formatUsd(r.revenue)}</Text> },
            { key: 'b', label: t('admin.bookedValue'), render: (r) => <Text variant="body" ltr>{formatUsd(r.booked_value)}</Text> },
            { key: 'n', label: t('admin.bookings'), render: (r) => <Text variant="body" ltr>{String(r.bookings)}</Text> },
          ]}
        />
      </Panel>
    </>
  );
}
