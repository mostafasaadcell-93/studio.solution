import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { parseAuthLink } from '@/lib/authUrl';
import { supabase } from '@/lib/supabase';

/**
 * Email links (confirm sign-up, reset password) open the app with the session in the URL.
 * On the web Supabase reads it itself (detectSessionInUrl); on phones we do it here.
 */
export function useAuthDeepLinks() {
  const url = Linking.useURL();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    if (!url || Platform.OS === 'web' || handled.current === url) return;
    const link = parseAuthLink(url);
    if (!link) return;
    handled.current = url;
    (async () => {
      if (link.kind === 'error') {
        router.replace({ pathname: '/reset-password', params: { expired: '1' } });
        return;
      }
      const { error } =
        link.kind === 'tokens'
          ? await supabase.auth.setSession({ access_token: link.accessToken, refresh_token: link.refreshToken })
          : await supabase.auth.exchangeCodeForSession(link.code);
      if (error) {
        router.replace({ pathname: '/reset-password', params: { expired: '1' } });
        return;
      }
      if (link.type === 'recovery') router.replace('/reset-password');
      else router.replace('/');
    })();
  }, [url]);
}
