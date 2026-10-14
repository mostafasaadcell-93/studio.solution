import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { CircleCheck, CircleX } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/app/Screen';
import { Button, Text } from '@/components/ui';
import { useRefreshMarket } from '@/features/market/api';
import { haptic } from '@/lib/haptics';
import { formatUsd } from '@/lib/money';
import { must, supabase } from '@/lib/supabase';
import type { Payment } from '@/lib/types';
import { colors } from '@/theme/tokens';

/**
 * Deep-link target after checkout: "Confirming payment…". Polls (and listens on
 * Realtime) until the SERVER marks the payment succeeded/failed. Never trusts the redirect.
 */
export default function PaymentReturn() {
  const { t } = useTranslation();
  const { paymentId } = useLocalSearchParams<{ paymentId: string }>();
  const refresh = useRefreshMarket();
  const [timedOut, setTimedOut] = useState(false);
  const [scale] = useState(() => new Animated.Value(0.6));
  const started = useRef(Date.now());

  const q = useQuery({
    queryKey: ['payment-return', paymentId],
    enabled: !!paymentId,
    refetchInterval: (query) => (query.state.data?.payment.status === 'pending' && !timedOut ? 3000 : false),
    queryFn: async () => {
      const payment = must(await supabase.from('payments').select('*').eq('id', paymentId).single()) as Payment;
      const booking = must(await supabase.from('bookings').select('id,status,quote_id').eq('id', payment.booking_id).single()) as { id: string; status: string; quote_id: string };
      return { payment, booking };
    },
  });

  useEffect(() => {
    if (!paymentId) return;
    const ch = supabase
      .channel(`pay-${paymentId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'payments', filter: `id=eq.${paymentId}` }, () => q.refetch())
      .subscribe();
    const timer = setInterval(() => Date.now() - started.current > 60_000 && setTimedOut(true), 5000);
    return () => {
      supabase.removeChannel(ch);
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paymentId]);

  const status = q.data?.payment.status;
  const ok = status === 'succeeded' && ['confirmed', 'paid_in_full'].includes(q.data?.booking.status ?? '');

  useEffect(() => {
    if (status && status !== 'pending') {
      refresh();
      if (ok) {
        haptic('success');
        Animated.spring(scale, { toValue: 1, useNativeDriver: true, bounciness: 8 }).start();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, ok]);

  const pending = !status || status === 'pending';

  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: 14, paddingTop: 80 }}>
        {pending ? (
          <>
            <ActivityIndicator size="large" color={colors.ink} />
            <Text variant="title" align="center">{t('payReturn.confirming')}</Text>
            <Text variant="body" color="ink2" align="center">{timedOut ? t('payReturn.slow') : t('payReturn.wait')}</Text>
          </>
        ) : ok ? (
          <>
            <Animated.View style={{ transform: [{ scale }] }}>
              <CircleCheck size={72} color={colors.success} strokeWidth={1.6} />
            </Animated.View>
            <Text variant="title" align="center">{q.data?.payment.kind === 'deposit' ? t('payReturn.booked') : t('payReturn.balancePaid')}</Text>
            <Text variant="body" color="ink2" align="center">
              {t('payReturn.okBody', { amount: formatUsd(q.data!.payment.amount_usd) })}
            </Text>
          </>
        ) : (
          <>
            <CircleX size={72} color={colors.danger} strokeWidth={1.6} />
            <Text variant="title" align="center">{status === 'succeeded' ? t('payReturn.refunded') : t('payReturn.failed')}</Text>
            <Text variant="body" color="ink2" align="center">{status === 'succeeded' ? t('payReturn.refundedBody') : t('payReturn.failedBody')}</Text>
          </>
        )}
      </View>
      <View style={{ gap: 10 }}>
        {ok || (status === 'succeeded' && q.data) ? (
          <Button label={t('payReturn.viewBooking')} size="lg" fullWidth onPress={() => router.replace(`/booking/${q.data!.booking.id}`)} />
        ) : null}
        {!pending && !ok && status !== 'succeeded' && q.data ? (
          <Button
            label={t('common.retry')}
            size="lg"
            fullWidth
            onPress={() => (q.data!.payment.kind === 'deposit' ? router.replace(`/quote/${q.data!.booking.quote_id}`) : router.replace(`/booking/${q.data!.booking.id}`))}
          />
        ) : null}
        {pending && timedOut ? <Button label={t('payReturn.checkLater')} variant="secondary" fullWidth onPress={() => router.replace('/')} /> : null}
      </View>
    </Screen>
  );
}
