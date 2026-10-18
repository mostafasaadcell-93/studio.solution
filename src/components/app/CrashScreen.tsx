import type { ErrorBoundaryProps } from 'expo-router';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import i18n from '@/i18n';
import { colors } from '@/theme/tokens';

/**
 * Shown instead of a blank screen when a screen crashes. Kept dependency-free (no fonts,
 * providers or design-system components) because it may render outside the app's providers.
 */
export function CrashScreen({ error, retry }: ErrorBoundaryProps) {
  const [busy, setBusy] = useState(false);
  const t = (k: string) => i18n.t(k);
  const rtl = i18n.language === 'ar';
  console.error('[crash]', error?.message, error?.stack?.split('\n').slice(0, 4).join(' | '));
  return (
    <View style={{ flex: 1, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 14 }}>
      <View style={{ width: 56, height: 56, borderRadius: 28, borderWidth: 3, borderColor: colors.amber, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: colors.amber }} />
      </View>
      <Text style={{ fontSize: 22, fontWeight: '700', color: colors.ink, textAlign: 'center' }}>{t('crash.title')}</Text>
      <Text style={{ fontSize: 15, color: colors.ink2, textAlign: 'center', writingDirection: rtl ? 'rtl' : 'ltr' }}>{t('crash.body')}</Text>
      {__DEV__ ? <Text style={{ fontSize: 12, color: colors.danger, textAlign: 'center' }} numberOfLines={4}>{error.message}</Text> : null}
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={async () => {
          setBusy(true);
          await retry();
          setBusy(false);
        }}
        style={{ marginTop: 8, backgroundColor: colors.ink, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 28, opacity: busy ? 0.6 : 1 }}
      >
        <Text style={{ color: colors.surface, fontSize: 16, fontWeight: '600' }}>{t('crash.retry')}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => router.replace('/')} style={{ padding: 10 }}>
        <Text style={{ color: colors.ink2, fontSize: 15, fontWeight: '600' }}>{t('crash.home')}</Text>
      </Pressable>
    </View>
  );
}
