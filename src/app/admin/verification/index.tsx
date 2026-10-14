import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Segmented, Text } from '@/components/ui';
import { PageTitle, Panel, Table, useAdminPeople } from '@/features/admin/ui';
import { useReference } from '@/features/reference/hooks';
import { formatDateTime } from '@/lib/dates';
import { must, supabase } from '@/lib/supabase';

type Row = { user_id: string; base_city_id: string | null; submitted_at: string | null; verification_status: string; headline: string };

export default function AdminVerification() {
  const { t } = useTranslation();
  const ref = useReference();
  const [status, setStatus] = useState<'pending' | 'approved' | 'rejected' | 'draft'>('pending');
  const q = useQuery({
    queryKey: ['admin', 'verification', status],
    queryFn: async () => must(await supabase.from('creative_profiles').select('user_id,base_city_id,submitted_at,verification_status,headline').eq('verification_status', status).order('submitted_at', { ascending: true }).limit(200)) as Row[],
  });
  const people = useAdminPeople((q.data ?? []).map((r) => r.user_id));
  return (
    <>
      <PageTitle title={t('admin.verification')} />
      <Segmented
        options={(['pending', 'approved', 'rejected', 'draft'] as const).map((s) => ({ value: s, label: t(`account.verification_${s}`) }))}
        value={status}
        onChange={setStatus}
      />
      <Panel title={t('admin.resultsN', { count: q.data?.length ?? 0 })}>
        <Table
          rows={q.data ?? []}
          keyOf={(r) => r.user_id}
          onRowPress={(r) => router.push(`/admin/verification/${r.user_id}`)}
          columns={[
            { key: 'n', label: t('admin.creative'), render: (r) => <Text variant="bodyStrong">{people?.get(r.user_id)?.full_name ?? '…'}</Text> },
            { key: 'h', label: t('wizard.headline'), flex: 1.5, render: (r) => <Text variant="body" numberOfLines={1}>{r.headline}</Text> },
            { key: 'c', label: t('wizard.baseCity'), render: (r) => <Text variant="body">{ref.cityName(r.base_city_id)}</Text> },
            { key: 's', label: t('admin.submitted'), render: (r) => <Text variant="caption" color="ink2">{r.submitted_at ? formatDateTime(r.submitted_at) : '—'}</Text> },
          ]}
        />
      </Panel>
    </>
  );
}
