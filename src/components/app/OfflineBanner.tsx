import { onlineManager } from '@tanstack/react-query';
import * as Network from 'expo-network';
import { WifiOff } from 'lucide-react-native';
import { useEffect } from 'react';
import { Platform, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/ui';
import { colors } from '@/theme/tokens';

// Pause data fetching while offline and refetch when the connection comes back.
if (Platform.OS !== 'web') {
  onlineManager.setEventListener((setOnline) => {
    const sub = Network.addNetworkStateListener((s) => setOnline(s.isConnected !== false && s.isInternetReachable !== false));
    return () => sub.remove();
  });
}

/** Thin banner at the top while the phone has no internet. */
export function OfflineBanner() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const net = Network.useNetworkState();
  const offline = net.isConnected === false || net.isInternetReachable === false;

  useEffect(() => {
    if (Platform.OS === 'web') onlineManager.setOnline(!offline);
  }, [offline]);

  if (!offline) return null;
  return (
    <View
      accessibilityRole="alert"
      style={{ position: 'absolute', top: insets.top + 6, start: 16, end: 16, zIndex: 100, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 14, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 4 }}
    >
      <WifiOff size={16} color={colors.warning} />
      <Text variant="captionStrong" style={{ flex: 1 }}>{t('offline.banner')}</Text>
    </View>
  );
}
