import { router, useLocalSearchParams } from 'expo-router';
import { Check, X } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Countdown, Photo, QuoteStatusPill } from '@/components/app/bits';
import { ErrorState, KeyValue, LoadingState, Screen } from '@/components/app/Screen';
import { BottomBar, Button, Card, DarkCard, Divider, Notice, ScreenHeader, Text } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { useCreativePublic, usePeople, useQuote, useRefreshMarket } from '@/features/market/api';
import { jobLine, jobTitle } from '@/features/market/format';
import { startPayment } from '@/features/payments/startPayment';
import { useReference } from '@/features/reference/hooks';
import { addDaysIso, formatDate, formatDateTime } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import { formatUsd, previewSplit, centsToUsd } from '@/lib/money';
import { rpc } from '@/lib/supabase';
import { colors } from '@/theme/tokens';

/** 07-quote — client reviews a quote and pays the deposit. */
export default function QuoteScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId } = useAuth();
  const q = useQuote(id);
  const ref = useReference();
  const refresh = useRefreshMarket();
  const creativeId = q.data?.quote.creative_id;
  const people = usePeople([creativeId]);
  const creative = useCreativePublic(creativeId);
  const [paying, setPaying] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (q.isLoading || ref.isLoading) return <Screen><LoadingState /></Screen>;
  if (q.error || !q.data) return <Screen><ErrorState error={q.error} onRetry={() => q.refetch()} /></Screen>;

  const { quote, request, booking } = q.data;
  const name = people.get(quote.creative_id)?.display_name ?? '';
  const first = name.split(' ')[0];
  const isClient = quote.client_id === userId;
  const depositRate = ref.setting('deposit_rate', 0.3);
  const split = previewSplit(quote.price_usd, depositRate); // preview; server computes the real amounts
  const balanceDue = addDaysIso(request.job_date, -ref.setting('balance_due_days_before', 3));
  const freeCancelUntil = addDaysIso(request.job_date, -ref.setting('free_cancel_days_before', 14));
  const expired = new Date(quote.valid_until) < new Date();
  const payable = isClient && quote.status === 'sent' && !expired;
  const asked = request.question_ids;

  const pay = async () => {
    setPaying(true);
    setError(null);
    try {
      await startPayment({ quoteId: quote.id });
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setPaying(false);
    }
  };

  const decline = async () => {
    setDeclining(true);
    try {
      await rpc('decline_quote', { p_quote_id: quote.id });
      await refresh();
      router.back();
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setDeclining(false);
    }
  };

  return (
    <Screen
      header={<ScreenHeader title={t('quote.title')} onBack={() => (router.canGoBack() ? router.back() : router.replace('/bookings'))} />}
      footer={
        payable ? (
          <BottomBar helper={t('quote.confirmInWhish')}>
            <Button label={t('quote.payDeposit', { amount: formatUsd(centsToUsd(split.deposit)) })} size="lg" fullWidth loading={paying} onPress={pay} />
            <Button label={t('quote.decline')} variant="ghost" fullWidth loading={declining} onPress={decline} style={{ alignSelf: 'center' }} />
          </BottomBar>
        ) : booking && booking.status !== 'awaiting_deposit' ? (
          <BottomBar>
            <Button label={t('quote.openBooking')} size="lg" fullWidth onPress={() => router.replace(`/booking/${booking.id}`)} />
          </BottomBar>
        ) : null
      }
    >
      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text variant="moneyLg" ltr>{formatUsd(quote.price_usd)}</Text>
          {quote.status === 'sent' ? <Countdown to={quote.valid_until} kind="expires" /> : <QuoteStatusPill status={quote.status} />}
        </View>
        <Text variant="caption" color="ink2">{t('quote.fromSent', { name, when: formatDateTime(quote.created_at) })}</Text>
      </View>

      <Card style={{ gap: 14 }}>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <Photo path={creative.data?.portfolio[0]?.storage_path} seed={quote.creative_id} style={{ width: 52, height: 52, borderRadius: 12 }} />
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong">{`${jobTitle(request, ref)} · ${formatDate(request.job_date, { year: true })}`}</Text>
            <Text variant="caption" color="ink2">{jobLine(request, ref, t)}</Text>
          </View>
        </View>
        <Divider />
        <Text variant="overline" color="ink3">{t('quote.included')}</Text>
        <View style={{ gap: 8 }}>
          {quote.included_items.map((it, i) => <Line key={`i${i}`} ok text={it} />)}
          {asked.map((qid) => (
            <Line key={qid} ok={!!quote.question_answers[qid]} text={ref.questionText(qid)} tag={t('quote.youAsked')} />
          ))}
          {quote.delivery_days != null ? <Line ok text={t('quote.deliveryIn', { count: quote.delivery_days })} /> : null}
        </View>
        {quote.note ? (
          <View style={{ backgroundColor: colors.surfaceTint, borderRadius: 14, padding: 12, gap: 4, borderWidth: 1, borderColor: colors.lineSoft }}>
            <Text variant="overline" color="ink3">{t('quote.noteFrom', { name: first })}</Text>
            <Text variant="body">{quote.note}</Text>
          </View>
        ) : null}
      </Card>

      <Card>
        <KeyValue label={t('quote.total')} value={formatUsd(quote.price_usd)} />
        <KeyValue strong label={t('quote.depositToday')} sub={t('quote.depositSub', { pct: Math.round(depositRate * 100) })} value={formatUsd(centsToUsd(split.deposit))} />
        <KeyValue label={t('quote.balance')} sub={t('quote.balanceSub', { date: formatDate(balanceDue) })} value={formatUsd(centsToUsd(split.balance))} />
        <Text variant="captionStrong" color="success" style={{ marginTop: 4 }}>{t('quote.noFees')}</Text>
      </Card>

      <DarkCard style={{ gap: 12 }}>
        <Text variant="heading" color="inkOnDark">{t('quote.protectedTitle')}</Text>
        <View style={{ gap: 8 }}>
          {[t('quote.p1'), t('quote.p2'), t('quote.p3')].map((s, i) => (
            <View key={s} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: colors.darkRaised, alignItems: 'center', justifyContent: 'center' }}>
                <Text variant="captionStrong" color="amberOnDark">{String(i + 1)}</Text>
              </View>
              <Text variant="body" color="inkOnDark">{s}</Text>
            </View>
          ))}
        </View>
      </DarkCard>

      <Text variant="caption" color="ink2">
        {t('quote.policy', { date: formatDate(freeCancelUntil), name: first })}
      </Text>
      {expired && quote.status === 'sent' ? <Notice tone="warning" title={t('quote.expired')} /> : null}
      {error ? <Notice tone="danger" title={error} /> : null}
    </Screen>
  );
}

function Line({ ok, text, tag }: { ok: boolean; text: string; tag?: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
      {ok ? <Check size={17} color={colors.success} strokeWidth={2.4} /> : <X size={17} color={colors.ink3} strokeWidth={2.4} />}
      <Text variant="body" color={ok ? 'ink' : 'ink3'} style={{ flex: 1 }}>
        {text}
        {tag ? <Text variant="caption" color="amberText">{`  · ${tag}`}</Text> : null}
      </Text>
    </View>
  );
}
