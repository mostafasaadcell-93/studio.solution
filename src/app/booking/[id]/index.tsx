import { router, useLocalSearchParams } from 'expo-router';
import { CircleAlert, MessageCircle, Phone, ShieldCheck, Star } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { BookingStatusPill, Countdown, Photo } from '@/components/app/bits';
import { ErrorState, KeyValue, LoadingState, Screen } from '@/components/app/Screen';
import { Avatar, Button, Card, Divider, Notice, PressableScale, ScreenHeader, Text, Timeline, type TimelineStep } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { useBooking, useCreativePublic, usePeople, useRefreshMarket, type BookingDetail } from '@/features/market/api';
import { jobLine, jobTitle } from '@/features/market/format';
import { startPayment } from '@/features/payments/startPayment';
import { useReference } from '@/features/reference/hooks';
import { addDaysIso, daysUntil, formatDate, formatTime, todayBeirut } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import { formatUsd } from '@/lib/money';
import { formatPhone } from '@/lib/phone';
import { publicUrl } from '@/lib/storage';
import { rpc } from '@/lib/supabase';
import { colors, radius } from '@/theme/tokens';

/** 08-booking */
export default function BookingScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId } = useAuth();
  const q = useBooking(id);
  const ref = useReference();
  const refresh = useRefreshMarket();
  const b = q.data?.booking;
  const isClient = b?.client_id === userId;
  const otherId = b ? (isClient ? b.creative_id : b.client_id) : undefined;
  const people = usePeople([otherId]);
  const creative = useCreativePublic(b?.creative_id);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (q.isLoading || ref.isLoading) return <Screen><LoadingState /></Screen>;
  if (q.error || !q.data || !b) return <Screen><ErrorState error={q.error} onRetry={() => q.refetch()} /></Screen>;

  const d = q.data;
  const other = people.get(otherId!);
  const otherName = other?.display_name ?? '';
  const first = otherName.split(' ')[0];
  const paid = d.payments.filter((p) => p.status === 'succeeded').reduce((s, p) => s + Number(p.amount_usd), 0);
  const price = Number(b.price_usd);
  const unlocked = !!b.contact_unlocked_at;
  const cancelled = b.status.startsWith('cancelled') || b.status === 'expired_unpaid_deposit';
  const freeCancelUntil = addDaysIso(b.job_date, -ref.setting('free_cancel_days_before', 14));
  const canCancel = b.status === 'confirmed' || b.status === 'paid_in_full';
  const canDispute = isClient && ['paid_in_full', 'awaiting_confirmation'].includes(b.status) && b.job_date <= todayBeirut();
  const balanceDays = daysUntil(b.balance_due_date);

  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
      await refresh();
      await q.refetch();
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen
      header={<ScreenHeader title={t('booking.title', { code: b.code })} onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} />}
      onRefresh={() => q.refetch()}
      refreshing={q.isRefetching}
    >
      <Card style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <Photo path={creative.data?.portfolio[0]?.storage_path} seed={b.creative_id} style={{ width: 56, height: 56, borderRadius: 14 }} />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'space-between' }}>
            <Text variant="bodyStrong" style={{ flexShrink: 1 }}>{otherName}</Text>
            <BookingStatusPill status={b.status} balanceDue={b.status === 'confirmed' && balanceDays <= 7} />
          </View>
          <Text variant="caption" color="ink2">{jobTitle(b, ref)}</Text>
          <Text variant="caption" color="ink2">{jobLine(b, ref, t)}</Text>
        </View>
      </Card>

      {b.status === 'disputed' ? <Notice tone="danger" icon={CircleAlert} title={t('booking.disputedTitle')} body={t('booking.disputedBody')} action={<Button label={t('booking.view')} size="sm" variant="secondary" onPress={() => router.push(`/booking/${b.id}/dispute`)} />} /> : null}
      {cancelled ? <CancelledNotice d={d} isClient={isClient} /> : null}

      {unlocked && !cancelled ? (
        <View style={{ backgroundColor: colors.successSoft, borderRadius: radius.card, padding: 16, gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <ShieldCheck size={18} color={colors.success} />
            <Text variant="label" style={{ color: colors.success, fontFamily: 'PlusJakartaSans_700Bold' }}>{t('booking.contactUnlocked')}</Text>
          </View>
          {d.otherPhone ? <Text variant="title" ltr style={{ fontSize: 22 }}>{formatPhone(d.otherPhone)}</Text> : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button label={t('booking.call')} icon={Phone} variant="secondary" style={{ flex: 1 }} fullWidth disabled={!d.otherPhone} onPress={() => Linking.openURL(`tel:${d.otherPhone}`)} />
            <Button label={t('booking.chat')} icon={MessageCircle} style={{ flex: 1 }} fullWidth onPress={() => router.push(`/chat/${b.id}`)} />
          </View>
        </View>
      ) : null}

      {!cancelled ? (
        <Card style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <Text variant="heading">{t('booking.payment')}</Text>
            <Text variant="caption" color="ink2" ltr>
              <Text variant="bodyStrong" ltr>{formatUsd(paid)}</Text>
              {` ${t('booking.ofPaid', { total: formatUsd(price) })}`}
            </Text>
          </View>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.sand, overflow: 'hidden' }}>
            <View style={{ width: `${Math.min(100, (paid / price) * 100)}%`, height: 8, backgroundColor: colors.success }} />
          </View>
          <Text variant="caption" color="ink2">
            {b.status === 'completed' || b.status === 'resolved' ? t('booking.released') : t('booking.heldSafely')}
          </Text>
          {!isClient ? (
            <>
              <Divider />
              <KeyValue label={t('booking.price')} value={formatUsd(b.price_usd)} />
              <KeyValue label={t('booking.fee', { pct: Math.round(Number(b.commission_rate) * 100) })} value={`−${formatUsd(b.commission_usd)}`} />
              <KeyValue strong label={t('booking.youReceive')} value={formatUsd(b.creative_share_usd)} color="success" />
            </>
          ) : null}
          {isClient && b.status === 'confirmed' ? (
            <View style={{ gap: 6 }}>
              <Button label={t('booking.payBalance', { amount: formatUsd(b.balance_usd) })} size="lg" fullWidth loading={busy === 'pay'} onPress={() => run('pay', () => startPayment({ bookingId: b.id }))} />
              <Text variant="captionStrong" color="amberText" align="center">{t('booking.dueBy', { date: formatDate(b.balance_due_date) })}</Text>
            </View>
          ) : null}
          {!isClient && b.status === 'confirmed' ? <Text variant="caption" color="ink2">{t('booking.clientBalanceDue', { date: formatDate(b.balance_due_date) })}</Text> : null}
        </Card>
      ) : null}

      {isClient && b.status === 'awaiting_confirmation' ? (
        <Card style={{ gap: 10 }}>
          <Text variant="heading">{t('booking.confirmTitle')}</Text>
          <Text variant="body" color="ink2">{t('booking.confirmBody', { name: first })}</Text>
          {b.auto_confirm_at ? <Countdown to={b.auto_confirm_at} kind="left" /> : null}
          <Button label={t('booking.confirmDone')} size="lg" fullWidth loading={busy === 'confirm'} onPress={() => run('confirm', () => rpc('confirm_booking', { p_booking: b.id }))} />
        </Card>
      ) : null}
      {!isClient && b.status === 'paid_in_full' && b.work_mode === 'remote' ? (
        <Card style={{ gap: 10 }}>
          <Text variant="heading">{t('booking.deliverTitle')}</Text>
          <Text variant="body" color="ink2">{t('booking.deliverBody')}</Text>
          <Button label={t('booking.markDelivered')} size="lg" fullWidth loading={busy === 'deliver'} onPress={() => run('deliver', () => rpc('mark_delivered', { p_booking: b.id }))} />
        </Card>
      ) : null}
      {!isClient && b.status === 'awaiting_confirmation' && b.auto_confirm_at ? (
        <Notice tone="info" title={t('booking.waitingClient')} body={t('booking.autoReleases')} action={<Countdown to={b.auto_confirm_at} kind="left" />} />
      ) : null}
      {isClient && b.status === 'completed' && !d.review ? (
        <Button label={t('booking.leaveReview')} icon={Star} size="lg" variant="secondary" fullWidth onPress={() => router.push(`/booking/${b.id}/review`)} />
      ) : null}

      <View style={{ gap: 12 }}>
        <Text variant="heading">{t('booking.progress')}</Text>
        <Timeline steps={progressSteps(d, isClient, first, t, ref.setting('auto_confirm_hours', 72))} />
      </View>

      {!cancelled ? (
        <Card padded={false}>
          {canDispute ? (
            <ActionRow label={t('booking.report')} sub={t('booking.reportSub')} onPress={() => router.push(`/booking/${b.id}/dispute`)} />
          ) : null}
          {d.dispute && !canDispute ? <ActionRow label={t('booking.dispute')} onPress={() => router.push(`/booking/${b.id}/dispute`)} /> : null}
          {canCancel ? (
            <>
              {canDispute || d.dispute ? <Divider /> : null}
              <ActionRow
                danger
                label={t('booking.cancel')}
                sub={isClient ? (daysUntil(b.job_date) >= ref.setting('free_cancel_days_before', 14) ? t('booking.cancelEarly', { date: formatDate(freeCancelUntil) }) : t('booking.cancelLate')) : t('booking.cancelCreative')}
                onPress={() => router.push(`/booking/${b.id}/cancel`)}
              />
            </>
          ) : null}
        </Card>
      ) : null}
      {error ? <Notice tone="danger" title={error} /> : null}
      {other ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, justifyContent: 'center' }}>
          <Avatar name={otherName} id={otherId} uri={publicUrl('avatars', other.avatar_path)} size={38} />
          <Text variant="caption" color="ink3">{isClient ? t('booking.bookedWith', { name: otherName }) : t('booking.bookedBy', { name: otherName })}</Text>
        </View>
      ) : null}
    </Screen>
  );
}

function ActionRow({ label, sub, onPress, danger }: { label: string; sub?: string; onPress: () => void; danger?: boolean }) {
  return (
    <PressableScale accessibilityRole="button" onPress={onPress} style={{ padding: 16, gap: 2 }}>
      <Text variant="bodyStrong" color={danger ? 'danger' : 'ink'}>{label}</Text>
      {sub ? <Text variant="caption" color="ink2">{sub}</Text> : null}
    </PressableScale>
  );
}

function CancelledNotice({ d, isClient }: { d: BookingDetail; isClient: boolean }) {
  const { t } = useTranslation();
  const ev = [...d.events].reverse().find((e) => e.type === 'cancelled' || e.type === 'payment_refunded');
  const data = (ev?.data ?? {}) as { refund?: number; creative?: number; amount?: number };
  const refund = Number(data.refund ?? data.amount ?? 0);
  const body = isClient
    ? refund > 0 ? t('booking.refundOwed', { amount: formatUsd(refund) }) : t('booking.noRefund')
    : Number(data.creative ?? 0) > 0 ? t('booking.youKeep', { amount: formatUsd(Number(data.creative)) }) : undefined;
  return <Notice tone="warning" title={t(`bookingStatus.${d.booking.status}`)} body={body} />;
}

function progressSteps(d: BookingDetail, isClient: boolean, other: string, t: (k: string, o?: Record<string, unknown>) => string, autoHours: number): TimelineStep[] {
  const b = d.booking;
  const at = (type: string) => d.events.find((e) => e.type === type)?.created_at?.slice(0, 10);
  const order = ['confirmed', 'paid_in_full', 'awaiting_confirmation', 'completed'];
  const stage = b.status === 'disputed' || b.status === 'resolved' ? 3 : order.indexOf(b.status);
  const state = (n: number): TimelineStep['state'] => (stage > n ? 'done' : stage === n ? 'current' : 'upcoming');
  const remote = b.work_mode === 'remote';
  return [
    { title: t('booking.stepRequest'), subtitle: formatDate(b.created_at.slice(0, 10)), state: 'done' },
    { title: t('booking.stepQuote', { price: formatUsd(b.price_usd) }), subtitle: formatDate((at('deposit_started') ?? b.created_at).slice(0, 10)), state: 'done' },
    { title: t('booking.stepDeposit', { amount: formatUsd(b.deposit_usd) }), subtitle: b.contact_unlocked_at ? `${formatDate(b.contact_unlocked_at.slice(0, 10))} · ${t('booking.contactUnlockedShort')}` : undefined, state: b.contact_unlocked_at ? 'done' : 'current' },
    { title: isClient ? t('booking.stepBalance', { amount: formatUsd(b.balance_usd) }) : t('booking.stepBalanceCreative', { amount: formatUsd(b.balance_usd) }), subtitle: stage > 0 ? formatDate(at('balance_paid')) : t('booking.dueShort', { date: formatDate(b.balance_due_date) }), state: state(0) },
    { title: remote ? t('booking.stepDelivery') : t('booking.stepEvent'), subtitle: remote ? t('booking.dueShort', { date: formatDate(b.job_date) }) : `${formatDate(b.job_date)} · ${formatTime(b.start_time)}`, state: state(1) },
    { title: isClient ? t('booking.stepConfirm') : t('booking.stepClientConfirms'), subtitle: t('booking.withinHours', { h: autoHours }), state: state(2) },
    { title: isClient ? t('booking.stepPaid', { name: other }) : t('booking.stepYouPaid'), subtitle: isClient ? t('booking.thenReview') : formatUsd(b.creative_share_usd), state: b.status === 'completed' || b.status === 'resolved' ? 'done' : 'upcoming' },
  ];
}
