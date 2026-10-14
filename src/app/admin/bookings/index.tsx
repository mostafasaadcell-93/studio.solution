import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { BookingStatusPill } from '@/components/app/bits';
import { Chip, SearchField, Text } from '@/components/ui';
import { PageTitle, Panel, Table, useAdminPeople } from '@/features/admin/ui';
import { useReference } from '@/features/reference/hooks';
import { formatDate } from '@/lib/dates';
import { formatUsd } from '@/lib/money';
import { must, supabase } from '@/lib/supabase';
import type { Booking, BookingStatus } from '@/lib/types';

const STATUSES: (BookingStatus | 'all')[] = ['all', 'confirmed', 'paid_in_full', 'awaiting_confirmation', 'disputed', 'completed', 'cancelled_by_client', 'cancelled_by_creative', 'cancelled_unpaid_balance'];

export default function AdminBookings() {
  const { t } = useTranslation();
  const ref = useReference();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<(typeof STATUSES)[number]>('all');

  const q = useQuery({
    queryKey: ['admin', 'bookings', search, status],
    queryFn: async () => {
      let query = supabase.from('bookings').select('*').neq('status', 'awaiting_deposit').order('created_at', { ascending: false }).limit(100);
      if (status !== 'all') query = query.eq('status', status);
      const s = search.trim();
      if (s) {
        if (/^ch-?\d+/i.test(s)) query = query.ilike('code', `%${s.replace(/^ch-?/i, '')}%`);
        else {
          const digits = s.replace(/\D/g, '');
          const [byName, byPhone] = await Promise.all([
            supabase.from('profiles').select('id').ilike('full_name', `%${s}%`).limit(50),
            digits.length >= 5 ? supabase.from('private_contacts').select('user_id').ilike('phone_e164', `%${digits}%`).limit(50) : Promise.resolve({ data: [], error: null }),
          ]);
          const ids = [...((byName.data ?? []) as { id: string }[]).map((x) => x.id), ...((byPhone.data ?? []) as { user_id: string }[]).map((x) => x.user_id)];
          if (!ids.length) return [];
          query = query.or(`client_id.in.(${ids.join(',')}),creative_id.in.(${ids.join(',')})`);
        }
      }
      return must(await query) as Booking[];
    },
  });
  const people = useAdminPeople((q.data ?? []).flatMap((b) => [b.client_id, b.creative_id]));

  return (
    <>
      <PageTitle title={t('admin.bookings')} />
      <View style={{ maxWidth: 520 }}>
        <SearchField value={search} onChangeText={setSearch} onClear={() => setSearch('')} placeholder={t('admin.searchBookings')} />
      </View>
      <ScrollView horizontal contentContainerStyle={{ gap: 8 }}>
        {STATUSES.map((s) => <Chip key={s} compact label={s === 'all' ? t('explore.all') : t(`bookingStatus.${s}`)} selected={status === s} onPress={() => setStatus(s)} />)}
      </ScrollView>
      <Panel title={t('admin.resultsN', { count: q.data?.length ?? 0 })}>
        <Table
          rows={q.data ?? []}
          keyOf={(b) => b.id}
          onRowPress={(b) => router.push(`/admin/bookings/${b.id}`)}
          columns={[
            { key: 'code', label: t('admin.code'), flex: 0.8, render: (b) => <Text variant="bodyStrong" ltr>{b.code}</Text> },
            { key: 'job', label: t('admin.job'), flex: 1.4, render: (b) => <Text variant="body">{`${ref.eventName(b.event_type_id) || ref.categoryName(b.category_id)} · ${formatDate(b.job_date)}`}</Text> },
            { key: 'client', label: t('admin.client'), render: (b) => <Text variant="body">{people?.get(b.client_id)?.full_name ?? '…'}</Text> },
            { key: 'creative', label: t('admin.creative'), render: (b) => <Text variant="body">{people?.get(b.creative_id)?.full_name ?? '…'}</Text> },
            { key: 'price', label: t('booking.price'), flex: 0.7, render: (b) => <Text variant="bodyStrong" ltr>{formatUsd(b.price_usd)}</Text> },
            { key: 'status', label: t('admin.status'), render: (b) => <BookingStatusPill status={b.status} /> },
          ]}
        />
      </Panel>
    </>
  );
}
