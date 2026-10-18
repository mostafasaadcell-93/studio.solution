import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { BookingStatusPill } from '@/components/app/bits';
import { Button, StatusPill, Text } from '@/components/ui';
import { LinkText, PageTitle, Panel, Table, useAdminPeople, useInputModal } from '@/features/admin/ui';
import { formatDate, formatDateTime } from '@/lib/dates';
import { formatUsd } from '@/lib/money';
import { formatPhone } from '@/lib/phone';
import { must, rpc, supabase } from '@/lib/supabase';
import type { Booking } from '@/lib/types';

type Flag = { id: string; rule: string; source: string; excerpt: string; action: string; removed: boolean; created_at: string };

export default function AdminUserDetail() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const modal = useInputModal();
  const people = useAdminPeople([id]);
  const p = people?.get(id);
  const flags = useQuery({ queryKey: ['admin', 'flags', id], queryFn: async () => must(await supabase.from('moderation_flags').select('*').eq('user_id', id).order('created_at', { ascending: false })) as Flag[] });
  const bookings = useQuery({ queryKey: ['admin', 'user-bookings', id], queryFn: async () => must(await supabase.from('bookings').select('*').or(`client_id.eq.${id},creative_id.eq.${id}`).order('created_at', { ascending: false }).limit(50)) as Booking[] });
  const done = () => qc.invalidateQueries();
  if (!p) return <Text variant="body">{t('common.loading')}</Text>;

  return (
    <>
      <PageTitle
        title={p.full_name}
        sub={`${t(`auth.role${p.role === 'client' ? 'Client' : 'Creative'}`)} · ${formatPhone(p.phone)} · ${t('admin.joinedOn', { date: formatDate(p.created_at.slice(0, 10), { year: true }) })}`}
        right={
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <StatusPill tone={p.status === 'active' ? 'confirmed' : 'disputed'} label={t(`userStatus.${p.status}`)} />
            {p.status === 'active' ? (
              <>
                <Button label={t('admin.suspend')} variant="secondary" size="sm" onPress={() => modal.ask({ title: t('admin.suspend'), label: t('admin.note'), onSubmit: (n) => rpc('set_user_status', { p_user: id, p_status: 'suspended', p_note: n }).then(done) })} />
                <Button label={t('admin.ban')} variant="destructive" size="sm" onPress={() => modal.ask({ title: t('admin.ban'), label: t('admin.note'), onSubmit: (n) => rpc('set_user_status', { p_user: id, p_status: 'banned', p_note: n }).then(done) })} />
              </>
            ) : p.status !== 'deleted' ? (
              <Button label={t('admin.reactivate')} size="sm" onPress={() => modal.ask({ title: t('admin.reactivate'), label: t('admin.note'), required: false, onSubmit: (n) => rpc('set_user_status', { p_user: id, p_status: 'active', p_note: n }).then(done) })} />
            ) : null}
          </View>
        }
      />
      {p.role === 'creative' ? <LinkText onPress={() => router.push(`/admin/verification/${id}`)}>{t('admin.openVerification')}</LinkText> : null}
      <Panel
        title={t('admin.strikesN', { count: p.strikes })}
        sub={t('admin.strikesSub')}
        action={<Button label={t('admin.addStrike')} size="sm" variant="secondary" onPress={() => modal.ask({ title: t('admin.addStrike'), label: t('admin.addStrikeNote'), onSubmit: (n) => rpc('admin_add_strike', { p_user: id, p_note: n }).then(done) })} />}
      >
        <Table
          rows={flags.data ?? []}
          keyOf={(f) => f.id}
          columns={[
            { key: 'w', label: t('admin.when'), render: (f) => <Text variant="caption" color="ink2">{formatDateTime(f.created_at)}</Text> },
            { key: 'r', label: t('admin.rule'), render: (f) => <Text variant="body">{t(`rule.${f.rule}`)}</Text> },
            { key: 'e', label: t('admin.excerpt'), flex: 2, render: (f) => <Text variant="caption" color="ink2" numberOfLines={2}>{f.excerpt}</Text> },
            { key: 'a', label: t('admin.action'), flex: 0.7, render: (f) => <StatusPill tone={f.removed ? 'cancelled' : f.action === 'strike' ? 'disputed' : 'balanceDue'} label={f.removed ? t('admin.removed') : f.action === 'strike' ? t('admin.strike') : t('admin.warning')} /> },
            { key: 'x', label: '', flex: 0.8, render: (f) => (!f.removed ? <Button label={t('admin.remove')} size="sm" variant="ghost" onPress={() => rpc('remove_strike', { p_flag: f.id }).then(done)} /> : null) },
          ]}
        />
      </Panel>
      <Panel title={t('admin.bookings')}>
        <Table
          rows={bookings.data ?? []}
          keyOf={(b) => b.id}
          onRowPress={(b) => router.push(`/admin/bookings/${b.id}`)}
          columns={[
            { key: 'c', label: t('admin.code'), render: (b) => <Text variant="bodyStrong" ltr>{b.code}</Text> },
            { key: 'd', label: t('request.date'), render: (b) => <Text variant="body">{formatDate(b.job_date)}</Text> },
            { key: 'p', label: t('booking.price'), render: (b) => <Text variant="bodyStrong" ltr>{formatUsd(b.price_usd)}</Text> },
            { key: 's', label: t('admin.status'), render: (b) => <BookingStatusPill status={b.status} /> },
          ]}
        />
      </Panel>
      {modal.node}
    </>
  );
}
