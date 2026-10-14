import { Redirect, router, Slot, usePathname, type Href } from 'expo-router';
import { ArrowUpRight, Banknote, CalendarDays, CircleCheck, Flag, LayoutGrid, RotateCcw, Settings, ShieldAlert, Users } from 'lucide-react-native';
import { Platform, ScrollView, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { EmptyState, Logo, PressableScale, Text } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { useOverview } from '@/features/admin/api';
import { colors, radius } from '@/theme/tokens';

/** Web-only admin area with the dark sidebar from 13-admin. */
export default function AdminLayout() {
  const { t } = useTranslation();
  const { profile, loading, session } = useAuth();
  const path = usePathname();
  const ov = useOverview();

  if (Platform.OS !== 'web') return <Redirect href="/" />;
  if (!loading && (!session || !profile?.is_admin)) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.paper }}>
        <EmptyState title={t('admin.onlyAdmins')} body={t('admin.onlyAdminsBody')} actionLabel={t('auth.signIn')} onAction={() => router.replace('/sign-in')} />
      </View>
    );
  }

  const nav: { href: string; label: string; icon: typeof LayoutGrid; count?: number; tone?: 'danger' | 'amber' }[] = [
    { href: '/admin', label: t('admin.overview'), icon: LayoutGrid },
    { href: '/admin/bookings', label: t('admin.bookings'), icon: CalendarDays },
    { href: '/admin/disputes', label: t('admin.disputes'), icon: Flag, count: ov.data?.open_disputes, tone: 'danger' },
    { href: '/admin/verification', label: t('admin.verification'), icon: CircleCheck, count: ov.data?.pending_verifications, tone: 'amber' },
    { href: '/admin/payouts', label: t('admin.payouts'), icon: ArrowUpRight, count: ov.data?.payout_requests, tone: 'amber' },
    { href: '/admin/refunds', label: t('admin.refunds'), icon: RotateCcw, count: ov.data?.refunds_pending, tone: 'amber' },
    { href: '/admin/users', label: t('admin.users'), icon: Users },
    { href: '/admin/moderation', label: t('admin.moderation'), icon: ShieldAlert, count: ov.data?.open_reports },
    { href: '/admin/revenue', label: t('admin.revenue'), icon: Banknote },
    { href: '/admin/settings', label: t('admin.settings'), icon: Settings },
  ];

  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.paper, minWidth: 1100 }}>
      <View style={{ width: 248, backgroundColor: colors.ink, padding: 16, gap: 6 }}>
        <View style={{ paddingHorizontal: 10, paddingVertical: 18 }}>
          <Logo onDark />
          <Text variant="caption" color="inkOnDark2" style={{ marginStart: 38 }}>{t('admin.title')}</Text>
        </View>
        {nav.map((n) => {
          const active = n.href === '/admin' ? path === '/admin' : path.startsWith(n.href);
          const Icon = n.icon;
          return (
            <PressableScale
              key={n.href}
              accessibilityRole="link"
              onPress={() => router.navigate(n.href as Href)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, height: 44, borderRadius: 12, backgroundColor: active ? colors.darkRaised : 'transparent' }}
            >
              <Icon size={19} color={active ? colors.inkOnDark : colors.inkOnDark2} strokeWidth={1.8} />
              <Text variant="label" color={active ? 'inkOnDark' : 'inkOnDark2'} style={{ flex: 1, fontFamily: active ? 'PlusJakartaSans_700Bold' : undefined }}>{n.label}</Text>
              {n.count ? (
                <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: n.tone === 'danger' ? colors.danger : colors.amber }}>
                  <Text style={{ fontSize: 11.5, fontFamily: 'PlusJakartaSans_700Bold', color: n.tone === 'danger' ? colors.surface : colors.ink }} ltr>{String(n.count)}</Text>
                </View>
              ) : null}
            </PressableScale>
          );
        })}
        <View style={{ flex: 1 }} />
        <PressableScale onPress={() => router.navigate('/')} style={{ padding: 12, borderRadius: radius.input }}>
          <Text variant="caption" color="inkOnDark2">{t('admin.backToApp')}</Text>
        </PressableScale>
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 40, gap: 24, maxWidth: 1240 }}>
        <Slot />
      </ScrollView>
    </View>
  );
}
