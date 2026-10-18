import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { BookingStatusPill } from '@/components/app/bits';
import { Button, Notice, Text } from '@/components/ui';
import { SplitForm } from '@/features/admin/SplitForm';
import { LinkText, PageTitle, Panel, Table, useAdminPeople, useInputModal } from '@/features/admin/ui';
import { useBooking } from '@/features/market/api';
import { jobLine, jobTitle } from '@/features/market/format';
import { useReference } from '@/features/reference/hooks';
import { formatDateTime } from '@/lib/dates';
import { formatUsd } from '@/lib/money';
import { formatPhone } from '@/lib/phone';
import { must, rpc, supabase } from '@/lib/supabase';

type Ledger = { id: number; txn_id: string; account: string; user_id: string | null; amount_usd: string; entry_type: string; created_at: string };

type ChatRow = { id: string; sender_id: string | null; kind: string; body: string | null; system_key: string | null; attachment_path: string | null; created_at: string };

export default function AdminBookingDetail() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const ref = useReference();
  const q = useBooking(id);
  const modal = useInputModal();
  const money = useQuery({ queryKey: ['admin', 'money', id], queryFn: () => rpc<Record<string, number>>('admin_booking_money', { p_booking: id }) });
  const chat = useQuery({
    queryKey: ['admin', 'chat', id],
    queryFn: async () => must(await supabase.from('messages').select('id,sender_id,kind,body,system_key,attachment_path,created_at').eq('booking_id', id).order('created_at').limit(500)) as ChatRow[],
  });
  const ledger = useQuery({ queryKey: ['admin', 'ledger', id], queryFn: async () => must(await supabase.from('ledger_entries').select('*').eq('booking_id', id).order('id')) as Ledger[] });
  const b = q.data?.booking;
  const people = useAdminPeople([b?.client_id, b?.creative_id]);
  const refresh = () => qc.invalidateQueries();
  if (!b) return <Text variant="body">{t('common.loading')}</Text>;
  const client = people?.get(b.client_id);
  const creative = people?.get(b.creative_id);
  const held = Number(money.data?.held ?? 0);
  const activeMoney = ['confirmed', 'paid_in_full', 'awaiting_confirmation', 'disputed'].includes(b.status);

  return (
    <>
      <PageTitle
        title={`${b.code}`}
        sub={`${jobTitle(b, ref)} · ${jobLine(b, ref, t, { year: true })}`}
        right={<View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><BookingStatusPill status={b.status} /><LinkText onPress={() => router.back()}>{t('common.back')}</LinkText></View>}
      />
      <View style={{ flexDirection: 'row', gap: 20, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <View style={{ flex: 1, minWidth: 420, gap: 20 }}>
          <Panel title={t('admin.parties')}>
            <View style={{ paddingHorizontal: 20, paddingBottom: 16, gap: 10 }}>
              <Text variant="body">{`${t('admin.client')}: ${client?.full_name ?? ''} · ${formatPhone(client?.phone)}`}</Text>
              <Text variant="body">{`${t('admin.creative')}: ${creative?.full_name ?? ''} · ${formatPhone(creative?.phone)}`}</Text>
              <LinkText onPress={() => router.push(`/admin/users/${b.creative_id}`)}>{t('admin.openCreative')}</LinkText>
            </View>
          </Panel>
          <Panel title={t('admin.money')}>
            <View style={{ paddingHorizontal: 20, paddingBottom: 16, gap: 6 }}>
              {[
                ['booking.price', b.price_usd], ['admin.paid', money.data?.paid], ['admin.held', money.data?.held], ['admin.releasedToCreative', money.data?.released],
                ['admin.refundedToClient', money.data?.refunded], ['admin.platform', money.data?.platform],
              ].map(([k, v]) => (
                <View key={k as string} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text variant="body" color="ink2">{t(k as string, { pct: '' })}</Text>
                  <Text variant="bodyStrong" ltr>{formatUsd(Number(v ?? 0))}</Text>
                </View>
              ))}
            </View>
          </Panel>
          <Panel title={t('admin.actions')}>
            <View style={{ paddingHorizontal: 20, paddingBottom: 16, gap: 10 }}>
              {activeMoney ? (
                <>
                  <SplitForm held={held} label={t('admin.cancelWithSplit')} onSubmit={(refund, note) => rpc('admin_cancel_booking', { p_booking: b.id, p_client_refund: refund, p_note: note }).then(refresh)} />
                  {held === Number(b.price_usd) ? <Button label={t('admin.forceComplete')} variant="secondary" onPress={() => modal.ask({ title: t('admin.forceComplete'), label: t('admin.note'), onSubmit: (note) => rpc('admin_force_complete', { p_booking: b.id, p_note: note }).then(refresh) })} /> : null}
                </>
              ) : <Text variant="caption" color="ink3">{t('admin.noActions')}</Text>}
              <Notice tone="info" title={t('admin.devTools')} body={t('admin.devToolsBody')} />
              <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                <Button label={t('admin.shiftDays')} size="sm" variant="ghost" onPress={() => modal.ask({ title: t('admin.shiftDays'), label: t('admin.days'), initial: '1', onSubmit: (v) => rpc('dev_shift_booking', { p_booking: b.id, p_days: Number(v) }).then(refresh) })} />
                <Button label={t('admin.runJobs')} size="sm" variant="ghost" onPress={() => rpc('dev_run_jobs').then(refresh)} />
              </View>
            </View>
          </Panel>
        </View>
        <View style={{ flex: 1.3, minWidth: 520, gap: 20 }}>
          <Panel title={t('booking.progress')}>
            <Table
              rows={q.data?.events ?? []}
              keyOf={(e) => String(e.id)}
              columns={[
                { key: 't', label: t('admin.when'), render: (e) => <Text variant="caption" color="ink2">{formatDateTime(e.created_at)}</Text> },
                { key: 'e', label: t('admin.event'), flex: 1.5, render: (e) => <Text variant="body">{t(`event.${e.type}`, { defaultValue: e.type })}</Text> },
                { key: 'd', label: '', flex: 1.5, render: (e) => <Text variant="caption" color="ink3" numberOfLines={2}>{Object.keys(e.data ?? {}).length ? JSON.stringify(e.data) : ''}</Text> },
              ]}
            />
          </Panel>
          <Panel title={t('admin.payments')}>
            <Table
              rows={q.data?.payments ?? []}
              keyOf={(p) => p.id}
              columns={[
                { key: 'k', label: t('admin.kind'), render: (p) => <Text variant="body">{t(`mockPay.${p.kind}`)}</Text> },
                { key: 'a', label: t('wallet.amount'), render: (p) => <Text variant="bodyStrong" ltr>{formatUsd(p.amount_usd)}</Text> },
                { key: 'p', label: t('admin.provider'), render: (p) => <Text variant="body">{p.provider}</Text> },
                { key: 's', label: t('admin.status'), render: (p) => <Text variant="body">{p.status}</Text> },
                { key: 't', label: t('admin.when'), render: (p) => <Text variant="caption" color="ink2">{formatDateTime(p.created_at)}</Text> },
              ]}
            />
          </Panel>
          <Panel title={t('admin.chat')} sub={t('admin.chatSub')}>
            {(chat.data ?? []).length === 0 ? (
              <Text variant="caption" color="ink2" style={{ padding: 20 }}>{t('admin.noChat')}</Text>
            ) : (
              <View style={{ paddingHorizontal: 20, paddingBottom: 16, gap: 8 }}>
                {(chat.data ?? []).map((m) => (
                  <View key={m.id} style={{ flexDirection: 'row', gap: 10 }}>
                    <Text variant="caption" color="ink3" style={{ width: 120 }}>{formatDateTime(m.created_at)}</Text>
                    <Text variant="captionStrong" style={{ width: 130 }} numberOfLines={1}>
                      {m.kind === 'system' ? t('admin.system') : m.sender_id === b.client_id ? client?.full_name ?? t('admin.client') : creative?.full_name ?? t('admin.creative')}
                    </Text>
                    <Text variant="caption" color={m.kind === 'system' ? 'ink2' : 'ink'} style={{ flex: 1 }}>
                      {m.kind === 'system' ? t(`system.${m.system_key}`, { defaultValue: m.system_key ?? '' }) : m.kind === 'image' ? `📷 ${t('chat.photo')}` : m.body}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </Panel>
          <Panel title={t('admin.ledger')} sub={t('admin.ledgerSub')}>
            <Table
              rows={ledger.data ?? []}
              keyOf={(l) => String(l.id)}
              columns={[
                { key: 'type', label: t('admin.event'), render: (l) => <Text variant="caption">{l.entry_type}</Text> },
                { key: 'acc', label: t('admin.account'), render: (l) => <Text variant="caption">{l.account}</Text> },
                { key: 'amt', label: t('wallet.amount'), flex: 0.7, render: (l) => <Text variant="captionStrong" color={Number(l.amount_usd) < 0 ? 'danger' : 'success'} ltr>{formatUsd(l.amount_usd, { signed: true })}</Text> },
                { key: 'txn', label: 'txn', flex: 0.6, render: (l) => <Text variant="caption" color="ink3">{l.txn_id.slice(0, 6)}</Text> },
              ]}
            />
          </Panel>
        </View>
      </View>
      {modal.node}
    </>
  );
}
