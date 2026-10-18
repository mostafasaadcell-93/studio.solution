import { router } from 'expo-router';
import { Bell, Lock } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { BookingStatusPill, Countdown } from '@/components/app/bits';
import { Screen } from '@/components/app/Screen';
import { Avatar, Button, Card, DarkCard, Divider, EmptyState, IconButton, PressableScale, SectionHeader, Skeleton, Switch, Text } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { useBadges, useMyBookings, useMyRequests, usePeople, useRefreshMarket, type RequestWithQuote } from '@/features/market/api';
import { isActive, jobTitle } from '@/features/market/format';
import { useReference } from '@/features/reference/hooks';
import { useWallet } from '@/features/wallet/api';
import { useLanguage } from '@/i18n';
import { beirutHour, daysUntil, formatTime } from '@/lib/dates';
import { formatUsd } from '@/lib/money';
import { publicUrl } from '@/lib/storage';
import { must, supabase } from '@/lib/supabase';
import { colors, radius } from '@/theme/tokens';

/** 10-creative-dashboard */
export default function Today() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { profile, creative, userId, refresh } = useAuth();
  const wallet = useWallet();
  const requests = useMyRequests('creative');
  const bookings = useMyBookings('creative');
  const badges = useBadges().data;
  const ref = useReference();
  const refreshMarket = useRefreshMarket();
  const [toggling, setToggling] = useState(false);

  const pending = (requests.data ?? []).filter((r) => r.status === 'pending' && new Date(r.expires_at) > new Date()).sort((a, b) => a.expires_at.localeCompare(b.expires_at));
  const upcoming = (bookings.data ?? []).filter(isActive).slice(0, 5);
  const people = usePeople([...pending.map((r) => r.client_id), ...upcoming.map((b) => b.client_id)]);
  const hour = beirutHour();
  const greeting = hour < 12 ? t('today.morning') : hour < 18 ? t('today.afternoon') : t('today.evening');
  const monthName = new Intl.DateTimeFormat(language === 'ar' ? 'ar-LB' : 'en-GB', { month: 'long' }).format(new Date());

  const setAccepting = async (v: boolean) => {
    setToggling(true);
    must(await supabase.from('creative_profiles').update({ accepting_requests: v }).eq('user_id', userId!));
    await refresh();
    setToggling(false);
  };

  return (
    <Screen onRefresh={() => Promise.all([wallet.refetch(), refreshMarket()])} refreshing={wallet.isRefetching}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <PressableScale accessibilityRole="button" accessibilityLabel={t('wizard.editProfile')} onPress={() => router.push('/edit-profile')}>
          <Avatar name={profile?.full_name ?? ''} id={userId ?? undefined} uri={publicUrl('avatars', profile?.avatar_path)} size={48} />
        </PressableScale>
        <View style={{ flex: 1 }}>
          <Text variant="caption" color="ink2">{greeting}</Text>
          <Text variant="title" style={{ fontSize: 24, lineHeight: 30 }}>{profile?.full_name.split(' ')[0]}</Text>
        </View>
        <View>
          <IconButton icon={Bell} accessibilityLabel={t('notifications.title')} onPress={() => router.push('/notifications')} />
          {badges?.notifications ? <View style={{ position: 'absolute', top: 8, end: 10, width: 9, height: 9, borderRadius: 5, backgroundColor: colors.amber }} /> : null}
        </View>
      </View>

      <DarkCard style={{ gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View>
            <Text variant="caption" color="inkOnDark2">{t('wallet.available')}</Text>
            {wallet.isLoading ? <Skeleton width={120} height={36} /> : <Text variant="money" color="inkOnDark" ltr>{formatUsd(wallet.data?.available ?? 0)}</Text>}
          </View>
          <Button label={t('wallet.withdraw')} variant="accent" size="md" onPress={() => router.navigate('/wallet')} />
        </View>
        <View style={{ height: 1, backgroundColor: colors.darkLine }} />
        <View style={{ flexDirection: 'row' }}>
          <View style={{ flex: 1, gap: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Lock size={12} color={colors.inkOnDark2} />
              <Text variant="caption" color="inkOnDark2">{t('wallet.held')}</Text>
            </View>
            <Text variant="heading" color="inkOnDark" ltr>{formatUsd(wallet.data?.held ?? 0)}</Text>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="caption" color="inkOnDark2">{t('today.earnedIn', { month: monthName })}</Text>
            <Text variant="heading" color="inkOnDark" ltr>{formatUsd(wallet.data?.earned_this_month ?? 0)}</Text>
          </View>
        </View>
      </DarkCard>

      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong">{t('dev.accepting')}</Text>
          <Text variant="caption" color="ink2">{creative?.accepting_requests ? t('dev.acceptingHint') : t('today.hidden')}</Text>
        </View>
        <Switch value={!!creative?.accepting_requests} onChange={setAccepting} disabled={toggling} accessibilityLabel={t('dev.accepting')} />
      </Card>

      <View style={{ gap: 12 }}>
        <SectionHeader title={pending.length ? t('today.newRequestsN', { count: pending.length }) : t('today.newRequests')} actionLabel={t('common.seeAll')} onAction={() => router.navigate('/requests')} />
        {requests.isLoading ? (
          <Skeleton height={180} radius={20} />
        ) : pending.length === 0 ? (
          <Card><EmptyState title={t('today.noRequests')} body={t('today.noRequestsBody')} /></Card>
        ) : (
          <>
            <UrgentRequest r={pending[0]} clientName={people.get(pending[0].client_id)?.display_name ?? ''} />
            {pending.length > 1 ? (
              <Card padded={false}>
                {pending.slice(1, 4).map((r, i) => (
                  <View key={r.id}>
                    {i > 0 ? <Divider /> : null}
                    <PressableScale onPress={() => router.push(`/quote/send/${r.id}`)} style={{ padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <View style={{ flex: 1 }}>
                        <Text variant="bodyStrong">{`${jobTitle(r, ref)} · ${shortDate(r.job_date, language)}`}</Text>
                        <Text variant="caption" color="ink2">{[ref.cityName(r.city_id), r.hours ? t('common.hours', { count: r.hours }) : null, budget(r)].filter(Boolean).join(' · ')}</Text>
                      </View>
                      <Countdown to={r.expires_at} kind="left" />
                    </PressableScale>
                  </View>
                ))}
              </Card>
            ) : null}
          </>
        )}
      </View>

      <View style={{ gap: 12 }}>
        <SectionHeader title={t('today.upcoming')} actionLabel={t('ctabs.calendar')} onAction={() => router.navigate('/calendar')} />
        {upcoming.length === 0 ? (
          <Text variant="body" color="ink2">{t('today.noUpcoming')}</Text>
        ) : (
          <Card padded={false}>
            {upcoming.map((b, i) => {
              const d = new Date(`${b.job_date}T12:00:00Z`);
              const loc = language === 'ar' ? 'ar-LB-u-nu-latn' : 'en-GB';
              return (
                <View key={b.id}>
                  {i > 0 ? <Divider /> : null}
                  <PressableScale onPress={() => router.push(`/booking/${b.id}`)} style={{ padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <View style={{ width: 50, borderRadius: 12, backgroundColor: colors.sand, alignItems: 'center', paddingVertical: 6 }}>
                      <Text variant="overline" color="ink2" style={{ fontSize: 10 }}>{new Intl.DateTimeFormat(loc, { weekday: 'short', timeZone: 'UTC' }).format(d)}</Text>
                      <Text variant="heading" ltr>{String(d.getUTCDate())}</Text>
                      <Text variant="overline" color="ink2" style={{ fontSize: 10 }}>{new Intl.DateTimeFormat(loc, { month: 'short', timeZone: 'UTC' }).format(d)}</Text>
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text variant="bodyStrong">{`${jobTitle(b, ref)} · ${people.get(b.client_id)?.display_name ?? ''}`}</Text>
                      <Text variant="caption" color="ink2">{[ref.cityName(b.city_id), formatTime(b.start_time), b.hours ? t('common.hours', { count: b.hours }) : null].filter(Boolean).join(' · ')}</Text>
                    </View>
                    <BookingStatusPill status={b.status} balanceDue={b.status === 'confirmed' && daysUntil(b.balance_due_date) <= 7} />
                  </PressableScale>
                </View>
              );
            })}
          </Card>
        )}
      </View>
    </Screen>
  );

  function budget(r: RequestWithQuote) {
    if (!r.budget_min_usd && !r.budget_max_usd) return null;
    if (!r.budget_min_usd) return t('explore.under', { n: Number(r.budget_max_usd).toLocaleString('en-US') });
    if (!r.budget_max_usd) return t('explore.over', { n: Number(r.budget_min_usd).toLocaleString('en-US') });
    return `$${Number(r.budget_min_usd).toLocaleString('en-US')} – ${Number(r.budget_max_usd).toLocaleString('en-US')}`;
  }
}

function shortDate(iso: string, language: string) {
  return new Intl.DateTimeFormat(language === 'ar' ? 'ar-LB-u-nu-latn' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
}

function UrgentRequest({ r, clientName }: { r: RequestWithQuote; clientName: string }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const ref = useReference();
  return (
    <Card style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <View style={{ backgroundColor: colors.sand, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 }}>
          <Text variant="captionStrong">{jobTitle(r, ref)}</Text>
        </View>
        <Countdown to={r.expires_at} kind="reply" />
      </View>
      <Text variant="heading">{`${clientName} · ${shortDate(r.job_date, language)}`}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 }}>
        {[
          r.work_mode === 'on_site' ? `${ref.cityName(r.city_id)}, ${ref.governorateName(r.governorate_id)}` : ref.projectName(r.project_type_id),
          r.work_mode === 'on_site' ? `${formatTime(r.start_time)} · ${t('common.hours', { count: r.hours ?? 0 })}` : t('request.quantityN', { count: r.deliverables?.quantity ?? 1 }),
          r.budget_min_usd || r.budget_max_usd ? `$${Number(r.budget_min_usd ?? 0).toLocaleString('en-US')}${r.budget_max_usd ? ` – ${Number(r.budget_max_usd).toLocaleString('en-US')}` : '+'}` : t('request.noBudget'),
          r.question_ids.length ? t('today.questions', { count: r.question_ids.length }) : null,
        ].filter(Boolean).map((x, i) => (
          <Text key={i} variant="caption" color="ink2" style={{ width: '50%' }}>{x}</Text>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button label={t('today.decline')} variant="secondary" style={{ flex: 1 }} fullWidth onPress={() => router.push({ pathname: '/quote/send/[requestId]', params: { requestId: r.id, decline: '1' } })} />
        <Button label={t('today.sendQuote')} style={{ flex: 1.4 }} fullWidth onPress={() => router.push(`/quote/send/${r.id}`)} />
      </View>
    </Card>
  );
}
