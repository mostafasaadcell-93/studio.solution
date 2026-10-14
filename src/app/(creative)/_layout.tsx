import { Redirect, Tabs } from 'expo-router';
import { CalendarDays, Inbox, LayoutDashboard, MessageCircle, Wallet } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import { TabBar } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { useBadges } from '@/features/market/api';

export default function CreativeTabs() {
  const { t } = useTranslation();
  const { session, profile, creative, loading } = useAuth();
  const badges = useBadges().data;
  if (!loading && (!session || (profile && profile.role !== 'creative'))) return <Redirect href="/" />;
  if (!loading && creative && creative.verification_status !== 'approved') return <Redirect href="/" />;

  const items = [
    { key: 'today', label: t('ctabs.today'), icon: LayoutDashboard },
    { key: 'requests', label: t('ctabs.requests'), icon: Inbox, badge: badges?.new_requests || undefined },
    { key: 'calendar', label: t('ctabs.calendar'), icon: CalendarDays },
    { key: 'inbox', label: t('ctabs.inbox'), icon: MessageCircle, badge: badges?.unread_messages || undefined },
    { key: 'wallet', label: t('ctabs.wallet'), icon: Wallet },
  ];

  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={({ state, navigation }) => <TabBar items={items} activeKey={state.routes[state.index].name} onSelect={(k) => navigation.navigate(k)} />}
    >
      <Tabs.Screen name="today" />
      <Tabs.Screen name="requests" />
      <Tabs.Screen name="calendar" />
      <Tabs.Screen name="inbox" />
      <Tabs.Screen name="wallet" />
    </Tabs>
  );
}
