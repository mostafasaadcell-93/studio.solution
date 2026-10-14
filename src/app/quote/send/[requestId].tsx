import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { Plus, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Countdown, QuoteStatusPill, RequestStatusPill } from '@/components/app/bits';
import { ContactSafeTextField, useContactFilter } from '@/components/app/ContactSafeTextField';
import { ErrorState, KeyValue, LoadingState, Screen } from '@/components/app/Screen';
import { Avatar, BottomBar, Button, Card, Chip, Divider, IconButton, Notice, ScreenHeader, Segmented, Sheet, Text, TextField, useToast } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { usePeople, useRefreshMarket, useRequest } from '@/features/market/api';
import { jobLine, jobTitle } from '@/features/market/format';
import { useReference } from '@/features/reference/hooks';
import { formatDate } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import { centsToUsd, formatUsd, previewSplit } from '@/lib/money';
import { publicUrl } from '@/lib/storage';
import { must, rpc, supabase } from '@/lib/supabase';
import { colors } from '@/theme/tokens';

const DELIVERY = [7, 14, 21, 30, 45];
const DECLINE = ['unavailable', 'not_my_service', 'budget_too_low', 'too_far', 'other'] as const;

/** 11-send-quote (creative). Also shows a sent quote and lets the creative withdraw it. */
export default function SendQuote() {
  const { t } = useTranslation();
  const { requestId, decline: openDecline } = useLocalSearchParams<{ requestId: string; decline?: string }>();
  const { userId } = useAuth();
  const q = useRequest(requestId);
  const ref = useReference();
  const toast = useToast();
  const refresh = useRefreshMarket();
  const people = usePeople([q.data?.client_id]);
  const declineRef = useRef<BottomSheetModal>(null);

  const client = useQuery({
    queryKey: ['client-summary', q.data?.client_id],
    enabled: !!q.data?.client_id,
    queryFn: () => rpc<{ member_since: string; bookings: number; with_me: number }>('client_summary', { p_client: q.data!.client_id }),
  });
  const pkg = useQuery({
    queryKey: ['package', q.data?.package_id],
    enabled: !!q.data?.package_id,
    queryFn: async () => must(await supabase.from('packages').select('title,price_usd,deliverables,hours').eq('id', q.data!.package_id!).single()) as { title: string; price_usd: string; deliverables: string[]; hours: number | null },
  });

  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const [price, setPrice] = useState('');
  const [items, setItems] = useState<string[]>([]);
  const [newItem, setNewItem] = useState('');
  const [delivery, setDelivery] = useState(21);
  const [note, setNote] = useState('');
  const [valid, setValid] = useState<24 | 48 | 72>(48);
  const [reason, setReason] = useState<(typeof DECLINE)[number]>('unavailable');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const filter = useContactFilter([note, newItem, ...items]);

  useEffect(() => {
    if (!q.data) return;
    setAnswers(Object.fromEntries(q.data.question_ids.map((id) => [id, true])));
    if (q.data.hours) setItems((x) => (x.length ? x : [t('sendQuote.coverageItem', { count: q.data!.hours })]));
  }, [q.data, t]);
  useEffect(() => {
    if (pkg.data) {
      setPrice((p) => p || String(Number(pkg.data!.price_usd)));
      setItems((x) => [...new Set([...x, ...pkg.data!.deliverables])]);
    }
  }, [pkg.data]);
  useEffect(() => {
    if (openDecline === '1' && q.data?.status === 'pending') setTimeout(() => declineRef.current?.present(), 400);
  }, [openDecline, q.data?.status]);

  if (q.isLoading || ref.isLoading) return <Screen><LoadingState /></Screen>;
  if (q.error || !q.data) return <Screen><ErrorState error={q.error} onRetry={() => q.refetch()} /></Screen>;

  const r = q.data;
  const clientName = people.get(r.client_id)?.display_name ?? '';
  const first = clientName.split(' ')[0];
  const sent = r.quotes.find((x) => x.status === 'sent') ?? r.quotes.find((x) => x.status === 'accepted');
  const editable = r.status === 'pending' && new Date(r.expires_at) > new Date() && r.creative_id === userId;
  const returning = (client.data?.with_me ?? 0) > 0;
  const rate = returning ? ref.setting('repeat_commission_rate', 0.05) : ref.setting('commission_rate', 0.1);
  const priceNum = Number(price || 0);
  const split = priceNum >= 10 ? previewSplit(priceNum, 0.3, rate) : null; // preview only — the server snapshots the real rate

  const run = async (key: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
      await refresh();
      toast.show(done);
      router.back();
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setBusy(null);
    }
  };

  const send = () =>
    run(
      'send',
      async () => {
        const res = await rpc<{ ok: boolean; error?: string }>('send_quote', {
          p_request_id: r.id,
          p_price: priceNum,
          p_answers: answers,
          p_included: items.map((x) => x.trim()).filter(Boolean),
          p_delivery_days: delivery,
          p_note: note.trim(),
          p_valid_hours: valid,
        });
        if (!res.ok) throw new Error(res.error);
      },
      t('dev.toastText'),
    );

  const budget = r.budget_min_usd || r.budget_max_usd
    ? t('sendQuote.budget', { range: `$${Number(r.budget_min_usd ?? 0).toLocaleString('en-US')}${r.budget_max_usd ? ` – ${Number(r.budget_max_usd).toLocaleString('en-US')}` : '+'}` })
    : t('request.noBudget');

  return (
    <Screen
      header={<ScreenHeader title={editable ? t('sendQuote.title') : t('sendQuote.request')} onBack={() => (router.canGoBack() ? router.back() : router.replace('/requests'))} />}
      footer={
        editable ? (
          <BottomBar>
            <Button label={split ? t('sendQuote.send', { price: formatUsd(price) }) : t('sendQuote.sendNoPrice')} size="lg" fullWidth loading={busy === 'send'} disabled={!split || filter.blocked || priceNum > 100000} onPress={send} />
            <Button label={t('today.decline')} variant="ghost" fullWidth onPress={() => declineRef.current?.present()} style={{ alignSelf: 'center' }} />
          </BottomBar>
        ) : sent?.status === 'sent' ? (
          <BottomBar>
            <Button label={t('sendQuote.withdraw')} variant="secondary" size="lg" fullWidth loading={busy === 'withdraw'} onPress={() => run('withdraw', () => rpc('withdraw_quote', { p_quote_id: sent.id }), t('sendQuote.withdrawn'))} />
          </BottomBar>
        ) : null
      }
    >
      <Card style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Avatar name={clientName || '…'} id={r.client_id} uri={publicUrl('avatars', people.get(r.client_id)?.avatar_path)} size={42} />
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong">{`${clientName} · ${jobTitle(r, ref)}`}</Text>
            <Text variant="caption" color="ink2">
              {client.data ? t('sendQuote.memberSince', { year: client.data.member_since.slice(0, 4), count: client.data.bookings }) : ' '}
            </Text>
          </View>
          {editable ? <Countdown to={r.expires_at} kind="reply" /> : <RequestStatusPill status={r.status} />}
        </View>
        <Divider />
        <Text variant="body">{jobLine(r, ref, t, { year: true })}</Text>
        {r.work_mode === 'on_site' ? <Text variant="caption" color="ink2">{`${ref.cityName(r.city_id)}, ${ref.governorateName(r.governorate_id)}`}</Text> : null}
        {r.work_mode === 'remote' && r.deliverables ? (
          <Text variant="caption" color="ink2">{`${ref.projectName(r.project_type_id)} · ${t('request.quantityN', { count: r.deliverables.quantity ?? 1 })} · ${(r.deliverables.formats ?? []).map((f) => t(`formats.${f}`)).join(', ')}`}</Text>
        ) : null}
        <Text variant="caption" color="ink2">{`${budget} · ${pkg.data ? pkg.data.title : t('request.custom')}`}</Text>
      </Card>

      {sent && !editable ? (
        <Card style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text variant="heading">{t('sendQuote.yourQuote')}</Text>
            <QuoteStatusPill status={sent.status} />
          </View>
          <Text variant="money" ltr>{formatUsd(sent.price_usd)}</Text>
          {sent.status === 'sent' ? <Countdown to={sent.valid_until} kind="expires" /> : null}
          {sent.included_items.map((x, i) => <Text key={i} variant="body">{`✓ ${x}`}</Text>)}
          {sent.note ? <Text variant="caption" color="ink2">{sent.note}</Text> : null}
        </Card>
      ) : null}

      {editable ? (
        <>
          {r.question_ids.length ? (
            <View style={{ gap: 10 }}>
              <Text variant="heading">{t('sendQuote.questions', { name: first })}</Text>
              <Card padded={false}>
                {r.question_ids.map((qid, i) => (
                  <View key={qid}>
                    {i > 0 ? <Divider /> : null}
                    <View style={{ flexDirection: 'row', alignItems: 'center', padding: 14, gap: 10 }}>
                      <Text variant="body" style={{ flex: 1 }}>{ref.questionText(qid)}</Text>
                      <Segmented compact options={[{ value: 'yes', label: t('common.yes') }, { value: 'no', label: t('common.no') }]} value={answers[qid] ? 'yes' : 'no'} onChange={(v) => setAnswers((a) => ({ ...a, [qid]: v === 'yes' }))} />
                    </View>
                  </View>
                ))}
              </Card>
            </View>
          ) : null}

          <View style={{ gap: 10 }}>
            <Text variant="heading">{t('sendQuote.yourPrice')}</Text>
            <TextField label={t('wizard.price')} prefix="$" ltr keyboardType="number-pad" value={price} onChangeText={(v) => setPrice(v.replace(/\D/g, '').slice(0, 6))} />
            {split ? (
              <Card>
                <KeyValue label={t('sendQuote.clientPays', { name: first })} value={formatUsd(price)} />
                <KeyValue label={t('booking.fee', { pct: Math.round(rate * 100) })} value={`−${formatUsd(centsToUsd(split.commission))}`} />
                <Divider style={{ marginVertical: 4 }} />
                <KeyValue strong label={t('booking.youReceive')} value={formatUsd(centsToUsd(split.creativeShare))} color="success" />
                <Text variant="caption" color="ink3">{returning ? t('sendQuote.returningApplied') : t('sendQuote.returningNote')}</Text>
              </Card>
            ) : null}
          </View>

          <View style={{ gap: 10 }}>
            <Text variant="heading">{t('quote.included')}</Text>
            <Card padded={false}>
              {items.map((it, i) => (
                <View key={`${it}-${i}`}>
                  {i > 0 ? <Divider /> : null}
                  <View style={{ flexDirection: 'row', alignItems: 'center', paddingStart: 14, paddingEnd: 6, minHeight: 50, gap: 8 }}>
                    <Text variant="body" style={{ flex: 1 }}>{`✓  ${it}`}</Text>
                    <IconButton icon={X} size={36} accessibilityLabel={t('common.delete')} onPress={() => setItems((x) => x.filter((_, k) => k !== i))} />
                  </View>
                </View>
              ))}
            </Card>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}>
                <ContactSafeTextField label={t('sendQuote.addItem')} value={newItem} onChangeText={setNewItem} maxLength={80} onSubmitEditing={() => newItem.trim() && !filter.blocked && (setItems((x) => [...x, newItem.trim()]), setNewItem(''))} />
              </View>
              <IconButton icon={Plus} size={56} filled accessibilityLabel={t('sendQuote.addItem')} onPress={() => newItem.trim() && !filter.blocked && (setItems((x) => [...x, newItem.trim()]), setNewItem(''))} />
            </View>
            <Text variant="overline" color="ink3">{t('sendQuote.deliveryIn')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {DELIVERY.map((d) => <Chip key={d} compact label={t('sendQuote.days', { count: d })} selected={delivery === d} onPress={() => setDelivery(d)} />)}
            </View>
          </View>

          <View style={{ gap: 8 }}>
            <ContactSafeTextField label={t('sendQuote.note')} value={note} onChangeText={setNote} maxLength={200} maxLengthCounter multiline placeholder={t('sendQuote.notePlaceholder')} />
            <Text variant="caption" color="ink3">{t('sendQuote.filterHelper', { name: first })}</Text>
          </View>

          <View style={{ gap: 8 }}>
            <Text variant="overline" color="ink3">{t('sendQuote.validFor')}</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {([24, 48, 72] as const).map((h) => <Chip key={h} label={t('common.hours', { count: h })} selected={valid === h} onPress={() => setValid(h)} />)}
            </View>
          </View>
          <Text variant="caption" color="ink3">{t('sendQuote.jobOn', { date: formatDate(r.job_date, { year: true }) })}</Text>
        </>
      ) : null}
      {error ? <Notice tone="danger" title={error} /> : null}

      <Sheet ref={declineRef} title={t('sendQuote.declineTitle')}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {DECLINE.map((d) => <Chip key={d} label={t(`declineReason.${d}`)} selected={reason === d} onPress={() => setReason(d)} />)}
        </View>
        <Button
          label={t('today.decline')}
          fullWidth
          loading={busy === 'decline'}
          onPress={() => {
            declineRef.current?.dismiss();
            run('decline', () => rpc('decline_request', { p_request_id: r.id, p_reason: reason }), t('sendQuote.declined'));
          }}
        />
      </Sheet>
      <View style={{ height: 1, backgroundColor: colors.paper }} />
    </Screen>
  );
}
