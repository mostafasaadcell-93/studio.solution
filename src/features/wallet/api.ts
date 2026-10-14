import { useQuery } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/AuthProvider';
import { must, rpc, supabase } from '@/lib/supabase';
import type { PayoutRequest, Wallet } from '@/lib/types';

export function useWallet() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ['wallet', userId],
    enabled: !!userId,
    queryFn: async () => {
      const w = await rpc<Record<keyof Wallet, string | number | null>>('my_wallet');
      return {
        available: Number(w.available),
        pending_payout: Number(w.pending_payout),
        held: Number(w.held),
        earned_this_month: Number(w.earned_this_month),
        whish_phone: (w.whish_phone as string | null) ?? null,
        min_payout: Number(w.min_payout ?? 20),
      } satisfies Wallet;
    },
  });
}

export type Activity = { id: number; created_at: string; entry_type: string; account: string; amount_usd: string; booking_code: string | null; booking_id: string | null };

export function useWalletActivity() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ['wallet', 'activity', userId],
    enabled: !!userId,
    queryFn: () => rpc<Activity[]>('my_wallet_activity', { p_limit: 100, p_offset: 0 }),
  });
}

export function usePayouts() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ['wallet', 'payouts', userId],
    enabled: !!userId,
    queryFn: async () =>
      must(await supabase.from('payout_requests').select('*').eq('creative_id', userId!).order('created_at', { ascending: false }).limit(20)) as PayoutRequest[],
  });
}
