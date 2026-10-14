import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { FlaskConical } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ErrorState, LoadingState, Screen } from '@/components/app/Screen';
import { Button, Card, Notice, Text } from '@/components/ui';
import { useRefreshMarket } from '@/features/market/api';
import { haptic } from '@/lib/haptics';
import { errorMessage } from '@/lib/errors';
import { formatUsd } from '@/lib/money';
import { must, rpc, supabase } from '@/lib/supabase';
import type { Payment } from '@/lib/types';
import { colors } from '@/theme/tokens';

/**
 * DEV ONLY — stands in for the Whish checkout until credentials exist.
 * The server refuses mock payments once `allow_mock_payments` is false.
 */
export default function MockPay() {
  const { t } = useTranslation();
  const { paymentId } = useLocalSearchParams<{ paymentId: string }>();
  const refresh = useRefreshMarket();
  const [busy, setBusy] = useState<'pay' | 'fail' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ['payment', paymentId],
    queryFn: async () => must(await supabase.from('payments').select('*').eq('id', paymentId).single()) as Payment,
  });

  const act = async (succeed: boolean) => {
    setBusy(succeed ? 'pay' : 'fail');
    setError(null);
    try {
      const res = await rpc<{ ok: boolean; booking_id: string }>('mock_pay', { p_payment_id: paymentId, p_succeed: succeed });
      await refresh();
      if (succeed) haptic('success');
      router.replace({ pathname: '/payment-return', params: { paymentId } });
      void res;
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setBusy(null);
    }
  };

  if (q.isLoading) return <Screen><LoadingState rows={1} /></Screen>;
  if (q.error || !q.data) return <Screen><ErrorState error={q.error} /></Screen>;

  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: 10, paddingTop: 40 }}>
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.infoSoft, alignItems: 'center', justifyContent: 'center' }}>
          <FlaskConical size={28} color={colors.info} />
        </View>
        <Text variant="title" align="center">{t('mockPay.title')}</Text>
        <Text variant="body" color="ink2" align="center">{t('mockPay.body')}</Text>
      </View>
      <Card style={{ alignItems: 'center', gap: 6, paddingVertical: 24 }}>
        <Text variant="overline" color="ink3">{t(`mockPay.${q.data.kind}`)}</Text>
        <Text variant="moneyLg" ltr>{formatUsd(q.data.amount_usd)}</Text>
      </Card>
      <View style={{ gap: 10 }}>
        <Button label={t('mockPay.pay')} size="lg" fullWidth loading={busy === 'pay'} disabled={!!busy || q.data.status !== 'pending'} onPress={() => act(true)} />
        <Button label={t('mockPay.fail')} variant="secondary" size="lg" fullWidth loading={busy === 'fail'} disabled={!!busy || q.data.status !== 'pending'} onPress={() => act(false)} />
      </View>
      {q.data.status !== 'pending' ? <Notice tone="info" title={t('mockPay.already', { status: q.data.status })} /> : null}
      {error ? <Notice tone="danger" title={error} /> : null}
    </Screen>
  );
}
