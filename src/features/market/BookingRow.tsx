import { router } from 'expo-router';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { BookingStatusPill } from '@/components/app/bits';
import { Avatar, Card, PressableScale, Text } from '@/components/ui';
import { jobLine, jobTitle } from '@/features/market/format';
import { useReference } from '@/features/reference/hooks';
import { daysUntil } from '@/lib/dates';
import { formatUsd } from '@/lib/money';
import { publicUrl } from '@/lib/storage';
import type { Booking } from '@/lib/types';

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
