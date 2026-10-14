import { useQuery } from '@tanstack/react-query';

import { rpc } from '@/lib/supabase';

export type Overview = {
  month: string; booked_value: number; booked_value_prev: number; revenue: number; held_in_escrow: number; held_bookings: number;
  active_bookings: number; jobs_this_week: number; open_disputes: number; pending_verifications: number; payout_requests: number;
  refunds_pending: number; open_reports: number; flags_7d: number;
};

export function useOverview(month?: string) {
  return useQuery({ queryKey: ['admin-overview', month ?? 'now'], refetchInterval: 30_000, queryFn: () => rpc<Overview>('admin_overview', { p_month: month ?? null }) });
}

