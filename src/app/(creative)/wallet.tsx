import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { router } from 'expo-router';
import { ArrowDownLeft, ArrowUpRight, Hourglass } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Share, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { BookingStatusPill } from '@/components/app/bits';
import { Screen } from '@/components/app/Screen';
import { Button, Card, DarkCard, Divider, EmptyState, Notice, PressableScale, Sheet, Skeleton, Text, TextField, useToast } from '@/components/ui';
import { useMyBookings, usePeople, useRefreshMarket } from '@/features/market/api';
import { isActive, jobTitle } from '@/features/market/format';
import { useReference } from '@/features/reference/hooks';
import { usePayouts, useWallet, useWalletActivity, type Activity } from '@/features/wallet/api';
import { addDaysIso, formatDate } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import { formatUsd } from '@/lib/money';
import { maskPhone } from '@/lib/phone';
import { rpc } from '@/lib/supabase';
import { colors } from '@/theme/tokens';

/** 12-wallet */
export default function WalletScreen() {
  const { t } = useTranslation();
  const ref = useReference();
  const toast = useToast();
  const refresh = useRefreshMarket();
  const wallet = useWallet();
  const activity = useWalletActivity();
  const payouts = usePayouts();
  const bookings = useMyBookings('creative');
  const held = (bookings.data ?? []).filter(isActive);
  const people = usePeople(held.map((b) => b.client_id));
  const sheet = useRef<BottomSheetModal>(null);
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const w = wallet.data;
  const processing = (payouts.data ?? []).find((p) => p.status === 'requested');
  const autoHours = ref.setting('auto_confirm_hours', 72);

  const withdraw = async () => {
    setBusy(true);
    setError(null);
    try {
      await rpc('request_payout', { p_amount: Number(amount) });
      sheet.current?.dismiss();
      await refresh();
      await payouts.refetch();
      toast.show(t('wallet.requested'));
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setBusy(false);
    }
  };

  const statement = () => {
    const rows = (activity.data ?? []).map((a) => [a.created_at.slice(0, 10), a.entry_type, a.booking_code ?? '', a.amount_usd].join(','));
    Share.share({ title: 'creative-hub-statement.csv', message: ['date,type,booking,amount_usd', ...rows].join('\n') });
  };

  return (
    <Screen onRefresh={() => Promise.all([wallet.refetch(), activity.refetch(), payouts.refetch(), bookings.refetch()])} refreshing={wallet.isRefetching}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text variant="title">{t('wallet.title')}</Text>
        <PressableScale accessibilityRole="button" onPress={statement} hitSlop={10}>
          <Text variant="label" color="amberText">{t('wallet.statements')}</Text>
        </PressableScale>
      </View>

      <DarkCard style={{ gap: 14 }}>
        <Text variant="caption" color="inkOnDark2">{t('wallet.available')}</Text>
        {wallet.isLoading ? <Skeleton width={160} height={46} /> : <Text variant="moneyLg" color="inkOnDark" ltr>{formatUsd(w?.available ?? 0)}</Text>}
        <Button
          label={t('wallet.withdrawToWhish')}
          variant="accent"
          size="lg"
          fullWidth
          disabled={!w || w.available < w.min_payout || !!processing}
          onPress={() => {
            setAmount(String(Math.floor(w?.available ?? 0)));
            setError(null);
            sheet.current?.present();
          }}
        />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text variant="caption" color="inkOnDark2" ltr>{`Whish · ${maskPhone(w?.whish_phone) || '—'}`}</Text>
          <PressableScale accessibilityRole="link" onPress={() => router.push({ pathname: '/onboarding/creative/payout', params: { mode: 'edit' } })}>
            <Text variant="captionStrong" color="amberOnDark">{t('wallet.change')}</Text>
          </PressableScale>
        </View>
        {w && w.available < w.min_payout ? <Text variant="caption" color="inkOnDark2">{t('wallet.minimum', { amount: formatUsd(w.min_payout) })}</Text> : null}
      </DarkCard>

      {processing ? <Notice tone="info" icon={Hourglass} title={t('wallet.processing', { amount: formatUsd(processing.amount_usd) })} body={t('wallet.processingBody')} /> : null}
      {(payouts.data ?? []).filter((p) => p.status === 'rejected').slice(0, 1).map((p) => (
        <Notice key={p.id} tone="danger" title={t('wallet.rejected', { amount: formatUsd(p.amount_usd) })} body={p.reject_reason ?? undefined} />
      ))}

      <View style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text variant="heading">{t('wallet.held')}</Text>
          <Text variant="heading" ltr>{formatUsd(w?.held ?? 0)}</Text>
        </View>
        <Text variant="caption" color="ink2">{t('wallet.heldBody', { h: autoHours })}</Text>
        {held.length ? (
          <Card padded={false}>
            {held.map((b, i) => (
              <View key={b.id}>
                {i > 0 ? <Divider /> : null}
                <PressableScale onPress={() => router.push(`/booking/${b.id}`)} style={{ padding: 14, flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text variant="bodyStrong">{`${jobTitle(b, ref)} · ${people.get(b.client_id)?.display_name ?? ''}`}</Text>
                    <Text variant="caption" color="ink2">
                      {b.status === 'confirmed'
                        ? t('wallet.balanceDueOn', { date: formatDate(b.job_date), due: formatDate(b.balance_due_date) })
                        : t('wallet.releasesOn', { date: formatDate(b.job_date), release: formatDate(b.auto_confirm_at?.slice(0, 10) ?? addDaysIso(b.job_date, Math.ceil(autoHours / 24))) })}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <Text variant="bodyStrong" ltr>{formatUsd(b.status === 'confirmed' ? Number(b.deposit_usd) * (1 - Number(b.commission_rate)) : b.creative_share_usd)}</Text>
                    <BookingStatusPill status={b.status} />
                  </View>
                </PressableScale>
              </View>
            ))}
          </Card>
        ) : (
          <Text variant="body" color="ink3">{t('wallet.nothingHeld')}</Text>
        )}
      </View>

      <View style={{ gap: 10 }}>
        <Text variant="heading">{t('wallet.activity')}</Text>
        {activity.data?.length ? (
          <Card padded={false}>
            {activity.data.filter((a) => a.account === 'creative_available').map((a, i) => <ActivityRow key={a.id} a={a} first={i === 0} />)}
          </Card>
        ) : (
          <EmptyState title={t('wallet.noActivity')} />
        )}
      </View>

      <Sheet ref={sheet} title={t('wallet.withdrawToWhish')}>
        <TextField label={t('wallet.amount')} prefix="$" ltr keyboardType="decimal-pad" value={amount} onChangeText={(v) => setAmount(v.replace(/[^\d.]/g, ''))} />
        <Button label={t('wallet.withdrawAll', { amount: formatUsd(w?.available ?? 0) })} variant="ghost" size="sm" onPress={() => setAmount(String(w?.available ?? 0))} />
        <Text variant="caption" color="ink2" ltr>{`${t('wallet.to')} Whish · ${maskPhone(w?.whish_phone)}`}</Text>
        {error ? <Notice tone="danger" title={error} /> : null}
        <Button label={t('wallet.confirmWithdraw', { amount: formatUsd(Number(amount) || 0) })} fullWidth size="lg" loading={busy} disabled={!Number(amount)} onPress={withdraw} />
      </Sheet>
    </Screen>
  );
}

function ActivityRow({ a, first }: { a: Activity; first: boolean }) {
  const { t } = useTranslation();
  const amount = Number(a.amount_usd);
  const incoming = amount > 0;
  return (
    <View>
      {!first ? <Divider /> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
        <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: incoming ? colors.successSoft : colors.sand, alignItems: 'center', justifyContent: 'center' }}>
          {incoming ? <ArrowDownLeft size={18} color={colors.success} /> : <ArrowUpRight size={18} color={colors.ink2} />}
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong">{t(`ledger.${a.entry_type}`, { defaultValue: a.entry_type })}</Text>
          <Text variant="caption" color="ink2">{[a.booking_code, formatDate(a.created_at.slice(0, 10), { weekday: false })].filter(Boolean).join(' · ')}</Text>
        </View>
        <Text variant="bodyStrong" color={incoming ? 'success' : 'ink'} ltr>{formatUsd(amount, { signed: true })}</Text>
      </View>
    </View>
  );
}
