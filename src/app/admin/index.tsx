import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { TriangleAlert, X } from 'lucide-react-native';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Avatar, Button, Divider, IconButton, PressableScale, StatusPill, Text } from '@/components/ui';
import { useOverview } from '@/features/admin/api';
import { Kpi, LinkText, PageTitle, Panel, Table, useAdminPeople, useInputModal } from '@/features/admin/ui';
import { useReference } from '@/features/reference/hooks';
import { useLanguage } from '@/i18n';
import { formatDateTime } from '@/lib/dates';
import { formatUsd } from '@/lib/money';
import { formatPhone } from '@/lib/phone';
import { must, rpc, supabase } from '@/lib/supabase';
import type { PayoutRequest } from '@/lib/types';
import { colors } from '@/theme/tokens';

/** 13-admin overview */
export default function AdminOverview() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const qc = useQueryClient();
  const ref = useReference();
  const ov = useOverview();
  const modal = useInputModal();
  const refreshAll = () => qc.invalidateQueries();

  const payouts = useQuery({ queryKey: ['admin', 'payouts', 'requested'], queryFn: async () => must(await supabase.from('payout_requests').select('*').eq('status', 'requested').order('created_at').limit(6)) as PayoutRequest[] });
  const disputes = useQuery({ queryKey: ['admin', 'disputes', 'open'], queryFn: async () => must(await supabase.from('disputes').select('*, bookings(code,category_id,event_type_id,price_usd)').eq('status', 'open').order('created_at').limit(5)) as { id: string; booking_id: string; reason: string; description: string; created_at: string; bookings: { code: string; category_id: string; event_type_id: string | null; price_usd: string } }[] });
  const verifications = useQuery({ queryKey: ['admin', 'verification', 'pending'], queryFn: async () => must(await supabase.from('creative_profiles').select('user_id,base_city_id,submitted_at').eq('verification_status', 'pending').order('submitted_at').limit(5)) as { user_id: string; base_city_id: string | null; submitted_at: string }[] });
  const flags = useQuery({ queryKey: ['admin', 'flags', 'recent'], queryFn: async () => must(await supabase.from('moderation_flags').select('*').order('created_at', { ascending: false }).limit(5)) as { id: string; user_id: string; rule: string; source: string; action: string; created_at: string }[] });
  const settings = ref.ref?.settings ?? {};
  const people = useAdminPeople([...(payouts.data ?? []).map((p) => p.creative_id), ...(verifications.data ?? []).map((v) => v.user_id), ...(flags.data ?? []).map((f) => f.user_id)]);

  const o = ov.data;
  const growth = o && o.booked_value_prev > 0 ? Math.round(((o.booked_value - o.booked_value_prev) / o.booked_value_prev) * 100) : null;
  const month = new Intl.DateTimeFormat(language === 'ar' ? 'ar-LB-u-nu-latn' : 'en-GB', { month: 'long', year: 'numeric' }).format(new Date());

  return (
    <>
      <PageTitle title={t('admin.overview')} sub={t('admin.overviewSub', { month })} />
      <View style={{ flexDirection: 'row', gap: 16, flexWrap: 'wrap' }}>
        <Kpi label={t('admin.bookedValue')} value={formatUsd(o?.booked_value ?? 0)} sub={growth !== null ? t('admin.vsLastMonth', { pct: `${growth >= 0 ? '+' : ''}${growth}%` }) : undefined} />
        <Kpi dark label={t('admin.yourRevenue')} value={formatUsd(o?.revenue ?? 0)} sub={t('admin.keptInWhish')} />
        <Kpi label={t('admin.heldInEscrow')} value={formatUsd(o?.held_in_escrow ?? 0)} sub={t('admin.acrossBookings', { count: o?.held_bookings ?? 0 })} />
        <Kpi label={t('admin.activeBookings')} value={String(o?.active_bookings ?? 0)} sub={t('admin.jobsThisWeek', { count: o?.jobs_this_week ?? 0 })} />
      </View>

      <View style={{ flexDirection: 'row', gap: 20, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <View style={{ flex: 1.4, minWidth: 520, gap: 20 }}>
          <Panel title={t('admin.payoutRequests')} sub={t('admin.payoutHow')} action={<LinkText onPress={() => router.navigate('/admin/payouts')}>{t('common.seeAll')}</LinkText>}>
            <Table
              rows={payouts.data ?? []}
              keyOf={(p) => p.id}
              columns={[
                { key: 'c', label: t('admin.creative'), flex: 1.3, render: (p) => <Text variant="bodyStrong">{people?.get(p.creative_id)?.full_name ?? '…'}</Text> },
                { key: 'a', label: t('wallet.amount'), render: (p) => <Text variant="bodyStrong" ltr>{formatUsd(p.amount_usd)}</Text> },
                { key: 'w', label: t('admin.whishNumber'), flex: 1.3, render: (p) => <Text variant="body" ltr>{formatPhone(p.whish_phone_e164)}</Text> },
                { key: 'r', label: t('admin.requested'), render: (p) => <Text variant="caption" color="ink2">{formatDateTime(p.created_at)}</Text> },
                { key: 'x', label: '', flex: 1.2, render: (p) => <Button label={t('admin.markSent')} size="sm" onPress={() => modal.ask({ title: t('admin.markSent'), label: t('admin.whishReference'), onSubmit: (v) => rpc('mark_payout_sent', { p_id: p.id, p_reference: v }).then(refreshAll) })} /> },
              ]}
            />
          </Panel>

          <Panel title={t('admin.openDisputes')} action={<LinkText onPress={() => router.navigate('/admin/disputes')}>{t('common.seeAll')}</LinkText>}>
            {(disputes.data ?? []).length === 0 ? <Text variant="body" color="ink3" style={{ padding: 20 }}>{t('admin.empty')}</Text> : null}
            {(disputes.data ?? []).map((d, i) => (
              <View key={d.id}>
                {i > 0 ? <Divider /> : null}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 14 }}>
                  <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: colors.dangerSoft, alignItems: 'center', justifyContent: 'center' }}>
                    <TriangleAlert size={18} color={colors.danger} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text variant="bodyStrong">{`${d.bookings.code} · ${ref.eventName(d.bookings.event_type_id) || ref.categoryName(d.bookings.category_id)}`}</Text>
                    <Text variant="caption" color="ink2" numberOfLines={1}>{`${t(`dispute.reason_${d.reason}`)} · ${d.description}`}</Text>
                  </View>
                  <Text variant="bodyStrong" ltr>{formatUsd(d.bookings.price_usd)}</Text>
                  <Button label={t('admin.review')} size="sm" variant="secondary" onPress={() => router.push(`/admin/disputes/${d.id}`)} />
                </View>
              </View>
            ))}
          </Panel>
        </View>

        <View style={{ flex: 1, minWidth: 380, gap: 20 }}>
          <Panel title={t('admin.waitingVerification')} action={<LinkText onPress={() => router.navigate('/admin/verification')}>{t('admin.allN', { count: o?.pending_verifications ?? 0 })}</LinkText>}>
            {(verifications.data ?? []).length === 0 ? <Text variant="body" color="ink3" style={{ padding: 20 }}>{t('admin.empty')}</Text> : null}
            {(verifications.data ?? []).map((v, i) => {
              const p = people?.get(v.user_id);
              return (
                <View key={v.user_id}>
                  {i > 0 ? <Divider /> : null}
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 12 }}>
                    <Avatar name={p?.full_name ?? '…'} id={v.user_id} size={42} />
                    <PressableScale style={{ flex: 1 }} onPress={() => router.push(`/admin/verification/${v.user_id}`)}>
                      <Text variant="bodyStrong">{p?.full_name ?? ''}</Text>
                      <Text variant="caption" color="ink2">{ref.cityName(v.base_city_id)}</Text>
                    </PressableScale>
                    <IconButton icon={X} size={38} accessibilityLabel={t('admin.reject')} onPress={() => modal.ask({ title: t('admin.reject'), label: t('admin.reason'), onSubmit: (r) => rpc('review_creative', { p_creative: v.user_id, p_approve: false, p_reason: r }).then(refreshAll) })} />
                    <Button label={t('admin.approve')} size="sm" onPress={() => rpc('review_creative', { p_creative: v.user_id, p_approve: true }).then(refreshAll)} />
                  </View>
                </View>
              );
            })}
          </Panel>

          <Panel title={t('admin.flagged')} action={<LinkText onPress={() => router.navigate('/admin/moderation')}>{t('common.seeAll')}</LinkText>}>
            {(flags.data ?? []).map((f, i) => (
              <View key={f.id}>
                {i > 0 ? <Divider /> : null}
                <View style={{ paddingHorizontal: 20, paddingVertical: 12, gap: 4 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <Text variant="bodyStrong" style={{ flex: 1 }}>{`${people?.get(f.user_id)?.full_name ?? '…'} · ${t(`rule.${f.rule}`)}`}</Text>
                    <StatusPill tone={f.action === 'strike' ? 'disputed' : 'balanceDue'} label={f.action === 'strike' ? t('admin.strikeN', { n: people?.get(f.user_id)?.strikes ?? 1 }) : t('admin.warning')} />
                  </View>
                  <Text variant="caption" color="ink2">{`${t(`source.${f.source}`, { defaultValue: f.source })} · ${formatDateTime(f.created_at)}`}</Text>
                </View>
              </View>
            ))}
            {(flags.data ?? []).length === 0 ? <Text variant="body" color="ink3" style={{ padding: 20 }}>{t('admin.empty')}</Text> : null}
          </Panel>

          <Panel title={t('admin.platformRules')} action={<LinkText onPress={() => router.navigate('/admin/settings')}>{t('common.edit')}</LinkText>}>
            <View style={{ paddingHorizontal: 20, paddingBottom: 16, gap: 6 }}>
              {[
                ['commission_rate', '%'], ['repeat_commission_rate', '%'], ['deposit_rate', '%'], ['balance_due_days_before', 'd'],
                ['auto_confirm_hours', 'h'], ['free_cancel_days_before', 'd'], ['payment_provider', ''],
              ].map(([k, unit]) => (
                <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text variant="body" color="ink2">{t(`settings.${k}`)}</Text>
                  <Text variant="bodyStrong" ltr>{unit === '%' ? `${Math.round(Number(settings[k]) * 100)}%` : `${String(settings[k] ?? '')}${unit ? ` ${unit}` : ''}`}</Text>
                </View>
              ))}
            </View>
          </Panel>
        </View>
      </View>
      {modal.node}
    </>
  );
}
