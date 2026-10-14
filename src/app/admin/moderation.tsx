import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button, Segmented, StatusPill, Text } from '@/components/ui';
import { LinkText, PageTitle, Panel, Table, useAdminPeople } from '@/features/admin/ui';
import { formatDateTime } from '@/lib/dates';
import { must, rpc, supabase } from '@/lib/supabase';

type Flag = { id: string; user_id: string; rule: string; source: string; excerpt: string; action: string; removed: boolean; created_at: string };
type Report = { id: string; reporter_id: string; target_user_id: string; reason: string; details: string; status: string; created_at: string };

export default function AdminModeration() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [tab, setTab] = useState<'flags' | 'reports'>('flags');
  const flags = useQuery({ queryKey: ['admin', 'flags', 'all'], queryFn: async () => must(await supabase.from('moderation_flags').select('*').order('created_at', { ascending: false }).limit(200)) as Flag[] });
  const reports = useQuery({ queryKey: ['admin', 'reports'], queryFn: async () => must(await supabase.from('reports').select('*').order('created_at', { ascending: false }).limit(200)) as Report[] });
  const people = useAdminPeople([...(flags.data ?? []).map((f) => f.user_id), ...(reports.data ?? []).flatMap((r) => [r.reporter_id, r.target_user_id])]);
  return (
    <>
      <PageTitle title={t('admin.moderation')} />
      <Segmented options={[{ value: 'flags', label: t('admin.flags') }, { value: 'reports', label: t('admin.reports') }]} value={tab} onChange={setTab} />
      {tab === 'flags' ? (
        <Panel title={t('admin.resultsN', { count: flags.data?.length ?? 0 })} sub={t('admin.flagsSub')}>
          <Table
            rows={flags.data ?? []}
            keyOf={(f) => f.id}
            onRowPress={(f) => router.push(`/admin/users/${f.user_id}`)}
            columns={[
              { key: 'u', label: t('admin.user'), render: (f) => <Text variant="bodyStrong">{people?.get(f.user_id)?.full_name ?? '…'}</Text> },
              { key: 'r', label: t('admin.rule'), render: (f) => <Text variant="body">{t(`rule.${f.rule}`)}</Text> },
              { key: 's', label: t('admin.where'), flex: 0.8, render: (f) => <Text variant="caption">{t(`source.${f.source}`, { defaultValue: f.source })}</Text> },
              { key: 'e', label: t('admin.excerpt'), flex: 2, render: (f) => <Text variant="caption" color="ink2" numberOfLines={2}>{f.excerpt}</Text> },
              { key: 'a', label: t('admin.action'), flex: 0.7, render: (f) => <StatusPill tone={f.action === 'strike' ? 'disputed' : 'balanceDue'} label={f.action === 'strike' ? t('admin.strike') : t('admin.warning')} /> },
              { key: 'w', label: t('admin.when'), render: (f) => <Text variant="caption" color="ink2">{formatDateTime(f.created_at)}</Text> },
            ]}
          />
        </Panel>
      ) : (
        <Panel title={t('admin.resultsN', { count: reports.data?.length ?? 0 })}>
          <Table
            rows={reports.data ?? []}
            keyOf={(r) => r.id}
            columns={[
              { key: 't', label: t('admin.reported'), render: (r) => <LinkText onPress={() => router.push(`/admin/users/${r.target_user_id}`)}>{people?.get(r.target_user_id)?.full_name ?? '…'}</LinkText> },
              { key: 'b', label: t('admin.by'), render: (r) => <Text variant="body">{people?.get(r.reporter_id)?.full_name ?? '…'}</Text> },
              { key: 'r', label: t('admin.reason'), render: (r) => <Text variant="body">{t(`report.${r.reason}`)}</Text> },
              { key: 'd', label: t('admin.details'), flex: 2, render: (r) => <Text variant="caption" color="ink2" numberOfLines={2}>{r.details}</Text> },
              { key: 'x', label: '', render: (r) => (r.status === 'open' ? <Button label={t('admin.close')} size="sm" variant="secondary" onPress={() => rpc('close_report', { p_report: r.id }).then(() => qc.invalidateQueries())} /> : <StatusPill tone="cancelled" label={t('admin.closed')} />) },
            ]}
          />
        </Panel>
      )}
    </>
  );
}
