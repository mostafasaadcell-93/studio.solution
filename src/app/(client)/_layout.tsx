import { Redirect, Tabs } from 'expo-router';
import { Bookmark, Compass, House, MessageCircle, User } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import { TabBar } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { useBadges } from '@/features/market/api';

export default function ClientTabs() {
  const { t } = useTranslation();
  const { session, profile, loading } = useAuth();
  const badges = useBadges().data;
  if (!loading && (!session || (profile && profile.role !== 'client'))) return <Redirect href="/" />;

  const items = [
    { key: 'home', label: t('tabs.home'), icon: House },
    { key: 'explore', label: t('tabs.explore'), icon: Compass },
    { key: 'bookings', label: t('tabs.bookings'), icon: Bookmark, badge: (badges?.quotes_to_review ?? 0) + (badges?.to_confirm ?? 0) + (badges?.balance_due ?? 0) || undefined },
    { key: 'messages', label: t('tabs.messages'), icon: MessageCircle, badge: badges?.unread_messages || undefined },
    { key: 'profile', label: t('tabs.profile'), icon: User },
  ];

  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={({ state, navigation }) => (
        <TabBar items={items} activeKey={state.routes[state.index].name} onSelect={(k) => navigation.navigate(k)} />
      )}
    >
      <Tabs.Screen name="home" />
      <Tabs.Screen name="explore" />
      <Tabs.Screen name="bookings" />
      <Tabs.Screen name="messages" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
