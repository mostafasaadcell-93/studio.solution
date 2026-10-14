import { Redirect, type Href } from 'expo-router';
import { View } from 'react-native';

import { EmptyState, LogoMark } from '@/components/ui';
import { homeRoute, useAuth } from '@/features/auth/AuthProvider';
import { isSupabaseConfigured } from '@/lib/supabase';
import { colors } from '@/theme/tokens';

/** Root: send each user where they belong (welcome, onboarding, review, tabs). */
export default function Index() {
  const { session, profile, creative, loading } = useAuth();

  if (!isSupabaseConfigured) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.paper, padding: 24 }}>
        <EmptyState
          title="Supabase isn't connected yet"
          body="Copy .env.example to .env, fill EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY, then restart Expo. See SETUP.md."
        />
      </View>
    );
  }

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.paper }}>
        <LogoMark size={40} />
      </View>
    );
  }

  if (!session) return <Redirect href="/welcome" />;
  return <Redirect href={homeRoute(profile, creative) as Href} />;
}
