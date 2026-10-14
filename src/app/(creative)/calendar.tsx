import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { MonthGrid } from '@/components/app/DatePicker';
import { Screen } from '@/components/app/Screen';
import { Button, Card, Notice, Text } from '@/components/ui';
import { BookingRow } from '@/features/market/BookingRow';
import { useAuth } from '@/features/auth/AuthProvider';
import { useMyBookings, usePeople } from '@/features/market/api';
import { isActive } from '@/features/market/format';
import { formatDate, todayBeirut } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import { must, supabase } from '@/lib/supabase';
import { colors } from '@/theme/tokens';

/** Month view: booked days, manual blocks, tap a day for its jobs. */
export default function CalendarScreen() {
  const { t } = useTranslation();
  const { userId } = useAuth();
  const qc = useQueryClient();
  const today = todayBeirut();
  const [month, setMonth] = useState({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 });
  const [day, setDay] = useState<string>(today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bookings = useMyBookings('creative');
  const people = usePeople((bookings.data ?? []).map((b) => b.client_id));
  const blocks = useQuery({
    queryKey: ['blocks', userId],
    enabled: !!userId,
    queryFn: async () => must(await supabase.from('availability_blocks').select('id,date,source').eq('creative_id', userId!).eq('source', 'manual')) as { id: string; date: string }[],
  });

  const marks = useMemo(() => {
    const m: Record<string, { dot?: string; fill?: string; strike?: boolean }> = {};
    for (const b of blocks.data ?? []) m[b.date] = { fill: colors.sand, strike: true };
    for (const b of bookings.data ?? []) {
      if (!isActive(b) && b.status !== 'completed') continue;
      m[b.job_date] = { ...m[b.job_date], dot: b.status === 'completed' ? colors.success : b.status === 'confirmed' ? colors.warning : colors.amber };
    }
    return m;
  }, [blocks.data, bookings.data]);

  const dayJobs = (bookings.data ?? []).filter((b) => b.job_date === day);
  const block = (blocks.data ?? []).find((b) => b.date === day);

  const toggleBlock = async () => {
    setBusy(true);
    setError(null);
    try {
      if (block) must(await supabase.from('availability_blocks').delete().eq('id', block.id));
      else must(await supabase.from('availability_blocks').insert({ creative_id: userId!, date: day, source: 'manual' }));
      await qc.invalidateQueries({ queryKey: ['blocks', userId] });
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen onRefresh={() => Promise.all([bookings.refetch(), blocks.refetch()])} refreshing={bookings.isRefetching}>
      <Text variant="title">{t('ctabs.calendar')}</Text>
      <Card>
        <MonthGrid month={month} onMonthChange={setMonth} selected={day} onSelect={setDay} marks={marks} />
      </Card>
      <View style={{ flexDirection: 'row', gap: 16, flexWrap: 'wrap' }}>
        <Legend color={colors.amber} label={t('calendar.paid')} />
        <Legend color={colors.warning} label={t('calendar.balanceDue')} />
        <Legend color={colors.success} label={t('calendar.done')} />
        <Legend color={colors.lineStrong} label={t('calendar.blocked')} square />
      </View>
      <View style={{ gap: 10 }}>
        <Text variant="heading">{formatDate(day, { year: true })}</Text>
        {dayJobs.length ? (
          dayJobs.map((b) => <BookingRow key={b.id} b={b} name={people.get(b.client_id)?.display_name ?? ''} avatar={people.get(b.client_id)?.avatar_path} otherId={b.client_id} amountLabel={undefined} />)
        ) : (
          <Text variant="body" color="ink2">{block ? t('calendar.dayBlocked') : t('calendar.free')}</Text>
        )}
        {day >= today && !dayJobs.some(isActive) ? (
          <Button label={block ? t('calendar.unblock') : t('calendar.block')} variant="secondary" loading={busy} onPress={toggleBlock} />
        ) : null}
        {error ? <Notice tone="danger" title={error} /> : null}
      </View>
    </Screen>
  );
}

function Legend({ color, label, square }: { color: string; label: string; square?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: square ? 12 : 8, height: square ? 12 : 8, borderRadius: square ? 3 : 4, backgroundColor: color }} />
      <Text variant="caption" color="ink2">{label}</Text>
    </View>
  );
}
