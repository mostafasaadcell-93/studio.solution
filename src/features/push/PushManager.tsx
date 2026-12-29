import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { useAuth } from '@/features/auth/AuthProvider';
import { routeFor } from '@/features/notifications/route';
import { supabase } from '@/lib/supabase';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

function toRoute(data?: Record<string, unknown>): Href {
  const route = typeof data?.route === 'string' ? data.route : '/notifications';
  return routeFor({ type: typeof data?.type === 'string' ? data.type : null, data: { route } }) ?? '/notifications';
}

/**
 * Registers the Expo push token after sign-in (asks permission once the user is
 * onboarded, not on first launch) and opens the right screen when a push is tapped.
 * Push needs a development/production build with an EAS projectId (see SETUP.md);
 * in Expo Go or on web this silently does nothing.
 */
// Expo Go can't receive remote pushes (Android) — skip registration there to avoid noisy errors.
const isExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

export function PushManager() {
  const { userId, profile } = useAuth();
  const ready = !!userId && !!profile?.onboarded_at;

  useEffect(() => {
    if (!ready || Platform.OS === 'web' || !Device.isDevice || isExpoGo) return;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) return;
    (async () => {
      try {
        if (Platform.OS === 'android') {
          await Notifications.setNotificationChannelAsync('default', { name: 'ClientTalentLink', importance: Notifications.AndroidImportance.HIGH });
        }
        let { status } = await Notifications.getPermissionsAsync();
        if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
        if (status !== 'granted') return;
        const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
        await supabase.from('push_tokens').upsert({ user_id: userId, token, platform: Platform.OS, updated_at: new Date().toISOString() });
      } catch {
        // push is best-effort
      }
    })();
  }, [ready, userId]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      router.push(toRoute(r.notification.request.content.data));
    });
    return () => sub.remove();
  }, []);

  return null;
}
