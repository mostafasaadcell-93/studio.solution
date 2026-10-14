import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useContactFilter } from '@/components/app/ContactSafeTextField';
import { ErrorState, LoadingState, Screen } from '@/components/app/Screen';
import { BottomBar, Button, Card, Chip, Notice, ScreenHeader, StatusPill, Text, TextField, useToast } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { useBooking, useRefreshMarket } from '@/features/market/api';
import { formatDateTime } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import { formatUsd } from '@/lib/money';
import { rpc } from '@/lib/supabase';

const REASONS = ['no_show', 'late', 'not_as_agreed', 'not_delivered', 'other'] as const;

/** Client opens a dispute; creative adds their side; both see the outcome. */
export default function DisputeScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId } = useAuth();
  const toast = useToast();
  const refresh = useRefreshMarket();
  const q = useBooking(id);
  const [reason, setReason] = useState<(typeof REASONS)[number] | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const filter = useContactFilter(text);

  if (q.isLoading) return <Screen><LoadingState rows={2} /></Screen>;
  if (q.error || !q.data) return <Screen><ErrorState error={q.error} onRetry={() => q.refetch()} /></Screen>;
  const { booking: b, dispute } = q.data;
  const isClient = b.client_id === userId;

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      if (!dispute) await rpc('open_dispute', { p_booking: b.id, p_reason: reason, p_description: text.trim() });
      else await rpc('respond_dispute', { p_dispute: dispute.id, p_response: text.trim() });
      await refresh();
      await q.refetch();
      toast.show(t('dispute.sent'));
      setText('');
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setBusy(false);
    }
  };

  const canOpen = isClient && !dispute;
  const canRespond = !isClient && dispute?.status === 'open' && !dispute.creative_response;
  const valid = text.trim().length >= 10 && !filter.blocked && (dispute || reason);

  return (
    <Screen
      header={<ScreenHeader title={dispute ? t('booking.dispute') : t('booking.report')} onBack={() => router.back()} />}
      footer={
        canOpen || canRespond ? (
          <BottomBar>
            <Button label={canOpen ? t('dispute.open') : t('dispute.respond')} size="lg" fullWidth loading={busy} disabled={!valid} onPress={submit} />
          </BottomBar>
        ) : null
      }
    >
      {dispute ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text variant="title">{t(`dispute.reason_${dispute.reason}`)}</Text>
            <StatusPill tone={dispute.status === 'open' ? 'disputed' : 'released'} label={t(`dispute.status_${dispute.status}`)} />
          </View>
          <Card style={{ gap: 6 }}>
            <Text variant="overline" color="ink3">{t('dispute.clientSide')}</Text>
            <Text variant="body">{dispute.description}</Text>
            <Text variant="caption" color="ink3">{formatDateTime(dispute.created_at)}</Text>
          </Card>
          <Card style={{ gap: 6 }}>
            <Text variant="overline" color="ink3">{t('dispute.creativeSide')}</Text>
            <Text variant="body" color={dispute.creative_response ? 'ink' : 'ink3'}>{dispute.creative_response ?? t('dispute.noResponse')}</Text>
          </Card>
          {dispute.status === 'resolved' ? (
            <Notice tone="success" title={t('dispute.resolved', { amount: formatUsd(dispute.client_refund_usd ?? 0) })} body={dispute.admin_note ?? undefined} />
          ) : (
            <Notice tone="info" title={t('dispute.frozenTitle')} body={t('dispute.frozenBody')} />
          )}
        </>
      ) : (
        <>
          <Text variant="body" color="ink2">{t('dispute.intro')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {REASONS.map((r) => <Chip key={r} label={t(`dispute.reason_${r}`)} selected={reason === r} onPress={() => setReason(r)} />)}
          </View>
        </>
      )}
      {canOpen || canRespond ? (
        <TextField
          label={canOpen ? t('dispute.whatHappened') : t('dispute.yourSide')}
          value={text}
          onChangeText={setText}
          multiline
          maxLength={1000}
          maxLengthCounter
          error={filter.message}
          helper={text.trim().length < 10 ? t('dispute.min') : undefined}
        />
      ) : null}
      {error ? <Notice tone="danger" title={error} /> : null}
    </Screen>
  );
}
