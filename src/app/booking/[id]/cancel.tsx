import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ErrorState, KeyValue, LoadingState, Screen } from '@/components/app/Screen';
import { BottomBar, Button, Card, Chip, Notice, ScreenHeader, Text, useToast } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { useBooking, useRefreshMarket } from '@/features/market/api';
import { errorMessage } from '@/lib/errors';
import { formatUsd } from '@/lib/money';
import { rpc } from '@/lib/supabase';

type Split = { paid: number; refund: number; creative: number; platform: number; policy: string; days_before: number };
const REASONS = ['plans_changed', 'found_other', 'date_moved', 'emergency', 'other'] as const;

/** Shows the exact amounts from the server BEFORE confirming. */
export default function CancelBooking() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId } = useAuth();
  const toast = useToast();
  const refresh = useRefreshMarket();
  const booking = useBooking(id);
  const preview = useQuery({ queryKey: ['cancel-preview', id], queryFn: () => rpc<Split>('preview_cancellation', { p_booking: id }) });
  const [reason, setReason] = useState<(typeof REASONS)[number]>('plans_changed');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (preview.isLoading || booking.isLoading) return <Screen><LoadingState rows={2} /></Screen>;
  if (preview.error || !preview.data || !booking.data) return <Screen header={<ScreenHeader title={t('booking.cancel')} onBack={() => router.back()} />}><ErrorState error={preview.error} onRetry={() => preview.refetch()} /></Screen>;

  const s = preview.data;
  const isCreative = booking.data.booking.creative_id === userId;

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await rpc('cancel_booking', { p_booking: id, p_reason: reason });
      await refresh();
      toast.show(t('cancel.done'));
      router.back();
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      header={<ScreenHeader title={t('booking.cancel')} onBack={() => router.back()} />}
      footer={
        <BottomBar>
          <Button label={t('cancel.confirm')} variant="primary" size="lg" fullWidth loading={busy} onPress={confirm} />
          <Button label={t('cancel.keep')} variant="ghost" fullWidth onPress={() => router.back()} style={{ alignSelf: 'center' }} />
        </BottomBar>
      }
    >
      <Text variant="title">{t('cancel.title')}</Text>
      <Text variant="body" color="ink2">{t(`cancel.policy_${s.policy}`, { days: s.days_before })}</Text>
      <Card>
        <KeyValue label={t('cancel.paidSoFar')} value={formatUsd(s.paid)} />
        {isCreative ? (
          <>
            <KeyValue strong label={t('cancel.clientGetsBack')} value={formatUsd(s.refund)} />
            <KeyValue label={t('cancel.youGet')} value={formatUsd(s.creative)} />
          </>
        ) : (
          <>
            <KeyValue strong label={t('cancel.youGetBack')} value={formatUsd(s.refund)} color="success" />
            {s.creative > 0 ? <KeyValue label={t('cancel.creativeKeeps')} value={formatUsd(s.creative + s.platform)} /> : null}
            {s.policy === 'early' && s.platform > 0 ? <KeyValue label={t('cancel.fee')} value={formatUsd(s.platform)} /> : null}
          </>
        )}
      </Card>
      {isCreative ? <Notice tone="danger" title={t('cancel.strikeTitle')} body={t('cancel.strikeBody')} /> : null}
      {s.refund > 0 ? <Notice tone="info" title={t('cancel.refundHow')} /> : null}
      <View style={{ gap: 8 }}>
        <Text variant="overline" color="ink3">{t('cancel.reason')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {REASONS.map((r) => <Chip key={r} compact label={t(`cancel.reason_${r}`)} selected={reason === r} onPress={() => setReason(r)} />)}
        </View>
      </View>
      {error ? <Notice tone="danger" title={error} /> : null}
    </Screen>
  );
}
