import type { Session } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { must, supabase } from '@/lib/supabase';
import type { CreativeProfile, Profile } from '@/lib/types';

type AuthState = {
  session: Session | null;
  userId: string | null;
  profile: Profile | null;
  creative: CreativeProfile | null;
  loading: boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [sessionLoaded, setSessionLoaded] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setSessionLoaded(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setSessionLoaded(true);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id ?? null;

  const profileQ = useQuery({
    queryKey: ['me', userId],
    enabled: !!userId,
    queryFn: async () => {
      const profile = must(await supabase.from('profiles').select('*').eq('id', userId!).maybeSingle()) as Profile | null;
      // A deleted or banned account must not stay signed in (e.g. an old session on another device).
      if (profile && (profile.status === 'deleted' || profile.status === 'banned')) {
        await supabase.auth.signOut();
        return { profile: null, creative: null };
      }
      let creative: CreativeProfile | null = null;
      if (profile?.role === 'creative') {
        creative = must(await supabase.from('creative_profiles').select('*').eq('user_id', userId!).maybeSingle()) as CreativeProfile | null;
      }
      return { profile, creative };
    },
  });

  const value = useMemo<AuthState>(
    () => ({
      session,
      userId,
      profile: profileQ.data?.profile ?? null,
      creative: profileQ.data?.creative ?? null,
      loading: !sessionLoaded || (!!userId && profileQ.isLoading),
      refresh: async () => {
        await qc.invalidateQueries({ queryKey: ['me', userId] });
      },
      signOut: async () => {
        await supabase.auth.signOut();
        qc.clear();
      },
    }),
    [session, userId, profileQ.data, profileQ.isLoading, sessionLoaded, qc],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

/** Where a signed-in user belongs, used by the root redirect. */
export function homeRoute(profile: Profile | null, creative: CreativeProfile | null): string {
  if (!profile) return '/welcome';
  if (profile.role === 'client') return profile.onboarded_at ? '/home' : '/onboarding/client';
  if (!creative || creative.verification_status === 'draft' || creative.verification_status === 'rejected') {
    return '/onboarding/creative/basics';
  }
  if (creative.verification_status === 'pending') return '/onboarding/creative/submitted';
  return '/today';
}
