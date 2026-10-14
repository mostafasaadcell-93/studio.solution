import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Notice, Text } from '@/components/ui';
import { SplitForm } from '@/features/admin/SplitForm';
import { LinkText, PageTitle, Panel, useAdminPeople } from '@/features/admin/ui';
import { formatDateTime } from '@/lib/dates';
import { formatUsd } from '@/lib/money';
import { formatPhone } from '@/lib/phone';
import { must, rpc, supabase } from '@/lib/supabase';
import type { Booking, Dispute } from '@/lib/types';

export default function AdminDisputeDetail() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['admin', 'dispute', id],
    queryFn: async () => {
      const d = must(await supabase.from('disputes').select('*, bookings(*)').eq('id', id).single()) as Dispute & { bookings: Booking };
      const money = await rpc<Record<string, number>>('admin_booking_money', { p_booking: d.booking_id });
      return { d, b: d.bookings, held: Number(money.held) };
    },
  });
  const people = useAdminPeople([q.data?.b.client_id, q.data?.b.creative_id]);
  if (!q.data) return <Text variant="body">{t('common.loading')}</Text>;
  const { d, b, held } = q.data;
  const client = people?.get(b.client_id);
  const creative = people?.get(b.creative_id);

  return (
    <>
      <PageTitle title={`${b.code} · ${t(`dispute.reason_${d.reason}`)}`} sub={formatDateTime(d.created_at)} right={<LinkText onPress={() => router.push(`/admin/bookings/${b.id}`)}>{t('admin.openBooking')}</LinkText>} />
      <View style={{ flexDirection: 'row', gap: 20, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <View style={{ flex: 1.3, minWidth: 480, gap: 20 }}>
          <Panel title={t('dispute.clientSide')} sub={`${client?.full_name ?? ''} · ${formatPhone(client?.phone)}`}>
            <Text variant="body" style={{ paddingHorizontal: 20, paddingBottom: 18 }}>{d.description}</Text>
          </Panel>
          <Panel title={t('dispute.creativeSide')} sub={`${creative?.full_name ?? ''} · ${formatPhone(creative?.phone)}`}>
            <Text variant="body" color={d.creative_response ? 'ink' : 'ink3'} style={{ paddingHorizontal: 20, paddingBottom: 18 }}>{d.creative_response ?? t('dispute.noResponse')}</Text>
          </Panel>
        </View>
        <View style={{ flex: 1, minWidth: 380, gap: 20 }}>
          <Panel title={t('admin.resolve')} sub={t('admin.priceHeld', { price: formatUsd(b.price_usd), held: formatUsd(held) })}>
            <View style={{ paddingHorizontal: 20, paddingBottom: 20 }}>
              {d.status === 'open' ? (
                <SplitForm
                  held={held}
                  commissionRate={Number(b.commission_rate)}
                  label={t('admin.splitHeld')}
                  onSubmit={(refund, note) => rpc('resolve_dispute', { p_dispute: d.id, p_client_refund: refund, p_note: note }).then(() => qc.invalidateQueries())}
                />
              ) : (
                <Notice tone="success" title={t('dispute.resolved', { amount: formatUsd(d.client_refund_usd ?? 0) })} body={d.admin_note ?? undefined} />
              )}
            </View>
          </Panel>
        </View>
      </View>
    </>
  );
}
