import 'react-native-url-polyfill/auto';

import { Fraunces_600SemiBold } from '@expo-google-fonts/fraunces';
import { IBMPlexSansArabic_400Regular, IBMPlexSansArabic_600SemiBold } from '@expo-google-fonts/ibm-plex-sans-arabic';
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { CrashScreen } from '@/components/app/CrashScreen';
import { OfflineBanner } from '@/components/app/OfflineBanner';
import { ToastProvider } from '@/components/ui';
import { UpdateGate } from '@/features/app/UpdateGate';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { useAuthDeepLinks } from '@/features/auth/useAuthDeepLinks';
import { PushManager } from '@/features/push/PushManager';
import { initLanguage } from '@/i18n';
import { colors } from '@/theme/tokens';

SplashScreen.preventAutoHideAsync().catch(() => {});

/** A crash in any screen shows a friendly retry screen instead of a blank one. */
export const ErrorBoundary = CrashScreen;

function AuthLinks() {
  useAuthDeepLinks();
  return null;
}

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000 } },
});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Fraunces_600SemiBold,
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    IBMPlexSansArabic_400Regular,
    IBMPlexSansArabic_600SemiBold,
  });
  const [i18nReady, setI18nReady] = useState(false);

  useEffect(() => {
    initLanguage().finally(() => setI18nReady(true));
  }, []);

  const ready = (fontsLoaded || !!fontError) && i18nReady;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.paper }}>
      <KeyboardProvider>
        <SafeAreaProvider>
          <QueryClientProvider client={queryClient}>
            <BottomSheetModalProvider>
              <ToastProvider>
                <StatusBar style="dark" />
                <AuthProvider>
                  <PushManager />
                  <AuthLinks />
                  <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.paper } }}>
                    <Stack.Screen name="location-picker" options={{ presentation: 'modal' }} />
                  </Stack>
                  <OfflineBanner />
                  <UpdateGate />
                </AuthProvider>
              </ToastProvider>
            </BottomSheetModalProvider>
          </QueryClientProvider>
        </SafeAreaProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}
