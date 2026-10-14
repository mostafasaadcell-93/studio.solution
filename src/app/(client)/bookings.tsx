import { router } from 'expo-router';
import { CalendarCheck, Inbox } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { BookingStatusPill, Countdown, RequestStatusPill } from '@/components/app/bits';
import { QueryView, Screen } from '@/components/app/Screen';
import { Avatar, Button, Card, EmptyState, PressableScale, Segmented, Text } from '@/components/ui';
import { useMyBookings, useMyRequests, usePeople, useRefreshMarket } from '@/features/market/api';
import { isActive, jobLine, jobTitle } from '@/features/market/format';
import { useReference } from '@/features/reference/hooks';
import { daysUntil } from '@/lib/dates';
import { formatUsd } from '@/lib/money';
import { publicUrl } from '@/lib/storage';
import { rpc } from '@/lib/supabase';
import type { Booking } from '@/lib/types';
import { colors } from '@/theme/tokens';

type Seg = 'requests' | 'upcoming' | 'past';

export default function ClientBookings() {
  const { t } = useTranslation();
  const [seg, setSeg] = useState<Seg>('requests');
  const requests = useMyRequests('client');
  const bookings = useMyBookings('client');
  const ref = useReference();
  const refresh = useRefreshMarket();
  const people = usePeople([...(requests.data ?? []).map((r) => r.creative_id), ...(bookings.data ?? []).map((b) => b.creative_id)]);

  const openRequests = useMemo(
    () => (requests.data ?? []).filter((r) => ['pending', 'quoted', 'declined', 'expired', 'date_unavailable'].includes(r.status)).slice(0, 40),
    [requests.data],
  );
  const upcoming = (bookings.data ?? []).filter(isActive);
  const past = (bookings.data ?? []).filter((b) => !isActive(b)).reverse();

  return (
    <Screen onRefresh={refresh} refreshing={requests.isRefetching || bookings.isRefetching}>
      <Text variant="title">{t('tabs.bookings')}</Text>
      <Segmented
        options={[
          { value: 'requests', label: t('bookings.requests') },
          { value: 'upcoming', label: t('bookings.upcoming') },
          { value: 'past', label: t('bookings.past') },
        ]}
        value={seg}
        onChange={setSeg}
      />

      {seg === 'requests' ? (
        <QueryView query={requests}>
          {() =>
            openRequests.length === 0 ? (
              <EmptyState icon={Inbox} title={t('bookings.noRequests')} body={t('bookings.noRequestsBody')} actionLabel={t('tabs.explore')} onAction={() => router.navigate('/explore')} />
            ) : (
              <View style={{ gap: 12 }}>
                {openRequests.map((r) => {
                  const quote = r.quotes.find((q) => q.status === 'sent');
                  const who = people.get(r.creative_id);
                  return (
                    <PressableScale
                      key={r.id}
                      accessibilityRole="button"
                      disabled={!quote}
                      onPress={() => quote && router.push(`/quote/${quote.id}`)}
                    >
                      <Card style={{ gap: 10, borderColor: quote ? colors.ink : colors.line, borderWidth: quote ? 1.5 : 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                          <Avatar name={who?.display_name ?? '…'} id={r.creative_id} uri={publicUrl('avatars', who?.avatar_path)} size={42} />
                          <View style={{ flex: 1 }}>
                            <Text variant="bodyStrong">{who?.display_name ?? ''}</Text>
                            <Text variant="caption" color="ink2">{`${jobTitle(r, ref)} · ${jobLine(r, ref, t, { hours: false })}`}</Text>
                          </View>
                          <RequestStatusPill status={r.status} />
                        </View>
                        {quote ? (
                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                            <Text variant="heading" ltr>{formatUsd(quote.price_usd)}</Text>
                            <Countdown to={quote.valid_until} kind="expires" />
                          </View>
                        ) : r.status === 'pending' ? (
                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                            <Countdown to={r.expires_at} kind="left" />
                            <Button label={t('bookings.cancelRequest')} variant="ghost" size="sm" onPress={async () => { await rpc('cancel_request', { p_request_id: r.id }); refresh(); }} />
                          </View>
                        ) : r.decline_reason ? (
                          <Text variant="caption" color="ink2">{t(`declineReason.${r.decline_reason}`)}</Text>
                        ) : null}
                        {quote ? <Text variant="label" color="amberText">{t('bookings.reviewQuote')}</Text> : null}
                      </Card>
                    </PressableScale>
                  );
                })}
              </View>
            )
          }
        </QueryView>
      ) : (
        <QueryView query={bookings}>
          {() => {
            const list = seg === 'upcoming' ? upcoming : past;
            if (!list.length) return <EmptyState icon={CalendarCheck} title={seg === 'upcoming' ? t('bookings.noUpcoming') : t('bookings.noPast')} />;
            return (
              <View style={{ gap: 12 }}>
                {list.map((b) => (
                  <BookingRow key={b.id} b={b} name={people.get(b.creative_id)?.display_name ?? ''} avatar={people.get(b.creative_id)?.avatar_path} />
                ))}
              </View>
            );
          }}
        </QueryView>
      )}
    </Screen>
  );
}

export function BookingRow({ b, name, avatar, amountLabel, otherId }: { b: Booking; name: string; avatar?: string | null; amountLabel?: string; otherId?: string }) {
  const { t } = useTranslation();
  const ref = useReference();
  const balanceDue = b.status === 'confirmed' && daysUntil(b.balance_due_date) <= 7;
  return (
    <PressableScale accessibilityRole="button" onPress={() => router.push(`/booking/${b.id}`)}>
      <Card style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Avatar name={name || '…'} id={otherId ?? b.creative_id} uri={publicUrl('avatars', avatar)} size={42} />
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong">{name}</Text>
            <Text variant="caption" color="ink2">{`${jobTitle(b, ref)} · ${jobLine(b, ref, t, { hours: false })}`}</Text>
          </View>
          <BookingStatusPill status={b.status} balanceDue={balanceDue} />
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text variant="caption" color="ink3" ltr>{b.code}</Text>
          <Text variant="bodyStrong" ltr>{amountLabel ?? formatUsd(b.price_usd)}</Text>
        </View>
      </Card>
    </PressableScale>
  );
}
