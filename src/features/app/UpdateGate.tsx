import { useQuery } from '@tanstack/react-query';
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { Download } from 'lucide-react-native';
import { Linking, Platform, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, LogoMark, Text } from '@/components/ui';
import { isSupabaseConfigured, rpc } from '@/lib/supabase';
import { isOutdated } from '@/lib/version';
import { colors } from '@/theme/tokens';

type AppConfig = { min_app_version: string; store_url_ios: string; store_url_android: string };

const STORE_FALLBACK = Platform.select({
  ios: 'https://apps.apple.com/search?term=Creative%20Hub',
  android: 'https://play.google.com/store/search?q=Creative%20Hub&c=apps',
  default: '',
});

/**
 * Blocks old app versions when the admin raises "Minimum app version" (admin → Settings).
 * Never blocks on the web, and never blocks if the check itself fails (offline etc.).
 */
export function UpdateGate() {
  const { t } = useTranslation();
  const q = useQuery({
    queryKey: ['app-config'],
    enabled: Platform.OS !== 'web' && isSupabaseConfigured,
    staleTime: 10 * 60_000,
    retry: false,
    queryFn: () => rpc<AppConfig>('app_config'),
  });
  const current = Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? null;
  if (!q.data || !isOutdated(current, q.data.min_app_version)) return null;

  const url = (Platform.OS === 'ios' ? q.data.store_url_ios : q.data.store_url_android) || STORE_FALLBACK;
  return (
    <View style={{ position: 'absolute', top: 0, bottom: 0, start: 0, end: 0, zIndex: 200, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 14 }}>
      <LogoMark size={56} />
      <Text variant="title" align="center">{t('update.title')}</Text>
      <Text variant="body" color="ink2" align="center">{t('update.body', { version: q.data.min_app_version })}</Text>
      <Button label={t('update.button')} icon={Download} size="lg" onPress={() => url && Linking.openURL(url)} />
      <Text variant="caption" color="ink3" align="center">{t('update.current', { version: current })}</Text>
    </View>
  );
}
