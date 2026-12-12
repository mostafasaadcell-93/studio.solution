import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { useAuth } from '@/features/auth/AuthProvider';
import { must, rpc, supabase, uniqueChannel } from '@/lib/supabase';
import type {
  AppNotification, Booking, BookingEvent, CreativeProfile, Dispute, Message, Package, Payment, PortfolioItem,
  Quote, QuoteRequest, Review, SearchResult,
} from '@/lib/types';

// ---------- people ----------

export type Person = { id: string; display_name: string; avatar_path: string | null; role: string };

/** Display names/avatars for a set of user ids (only people you deal with). */
export function usePeople(ids: (string | null | undefined)[]) {
  const unique = [...new Set(ids.filter(Boolean) as string[])].sort();
  const q = useQuery({
    queryKey: ['people', unique.join(',')],
    enabled: unique.length > 0,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const rows = await rpc<Person[]>('people', { p_ids: unique });
      return new Map(rows.map((r) => [r.id, r]));
    },
  });
  return q.data ?? new Map<string, Person>();
}

// ---------- search ----------

export type SearchFilters = {
  category?: string | null;
  /** A specialty inside the category, e.g. photographer.food_photographer. */
  specialty?: string | null;
  governorate?: string | null;
  date?: string | null;
  minPrice?: number | null;
  maxPrice?: number | null;
  minRating?: number | null;
  includeTravel?: boolean;
  query?: string;
  sort?: 'top_rated' | 'price_asc' | 'price_desc' | 'fastest_reply' | 'newest';
  /** Only these creatives (saved list). */
  ids?: string[];
};

const PAGE = 20;

/** null = not tried yet. */
let searchV2: boolean | null = null;
const isMissingFunction = (e: unknown) => {
  const err = e as { code?: string; message?: string };
  return err?.code === 'PGRST202' || err?.code === '42883' || /search_creatives_v2/.test(err?.message ?? '');
};

export function useSearch(f: SearchFilters, enabled = true) {
  return useInfiniteQuery({
    queryKey: ['search', f],
    enabled,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const args = {
        p_category: f.category ?? null,
        p_governorate: f.governorate ?? null,
        p_date: f.date ?? null,
        p_min_price: f.minPrice ?? null,
        p_max_price: f.maxPrice ?? null,
        p_min_rating: f.minRating ?? null,
        p_include_travel: f.includeTravel ?? true,
        p_query: f.query?.trim() || null,
        p_sort: f.sort ?? 'top_rated',
        p_limit: PAGE,
        p_offset: pageParam,
        p_ids: f.ids ?? null,
      };
      // v2 adds specialties. Databases without the Dec 2026 migration only have v1:
      // fall back to it (the specialty filter is then hidden, since there are no specialties).
      if (searchV2 !== false) {
        try {
          const rows = await rpc<SearchResult[]>('search_creatives_v2', { ...args, p_specialty: f.specialty ?? null });
          searchV2 = true;
          return rows;
        } catch (e) {
          if (searchV2 === true || !isMissingFunction(e)) throw e;
          searchV2 = false;
        }
      }
      return rpc<SearchResult[]>('search_creatives', args);
    },
    getNextPageParam: (last, all) => (last.length === PAGE ? all.length * PAGE : undefined),
  });
}

export type CreativePublic = {
  id: string;
  name: string;
  avatar_path: string | null;
  profile: CreativeProfile;
  categories: string[];
  specialties: string[];
  portfolio: PortfolioItem[];
  packages: Package[];
  reviews: Review[];
};

export function useCreativePublic(id: string | undefined) {
  return useQuery({
    queryKey: ['creative', id],
    enabled: !!id,
    queryFn: async (): Promise<CreativePublic> => {
      const [p, pp, c, pf, pk, rv, sp] = await Promise.all([
        supabase.from('creative_profiles').select('*').eq('user_id', id!).single(),
        supabase.from('public_profiles').select('id,display_name,avatar_path').eq('id', id!).single(),
        supabase.from('creative_categories').select('category_id').eq('creative_id', id!).order('sort'),
        supabase.from('portfolio_items').select('*').eq('creative_id', id!).order('sort').order('created_at'),
        supabase.from('packages').select('*').eq('creative_id', id!).eq('is_active', true).order('price_usd'),
        supabase.from('reviews').select('*').eq('creative_id', id!).order('created_at', { ascending: false }).limit(50),
        supabase.from('creative_specialties').select('specialty_id').eq('creative_id', id!),
      ]);
      const person = must(pp) as { display_name: string; avatar_path: string | null };
      return {
        id: id!,
        name: person.display_name,
        avatar_path: person.avatar_path,
        profile: must(p) as CreativeProfile,
        categories: (must(c) as { category_id: string }[]).map((x) => x.category_id),
        specialties: sp.error ? [] : ((sp.data ?? []) as { specialty_id: string }[]).map((x) => x.specialty_id),
        portfolio: must(pf) as PortfolioItem[],
        packages: must(pk) as Package[],
        reviews: must(rv) as Review[],
      };
    },
  });
}

// ---------- favorites ----------

export function useFavorites() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ['favorites', userId],
    enabled: !!userId,
    queryFn: async () => new Set((must(await supabase.from('favorites').select('creative_id').eq('client_id', userId!)) as { creative_id: string }[]).map((x) => x.creative_id)),
  });
}

export function useToggleFavorite() {
  const { userId } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, saved }: { id: string; saved: boolean }) => {
      if (saved) await supabase.from('favorites').delete().eq('client_id', userId!).eq('creative_id', id);
      else await supabase.from('favorites').insert({ client_id: userId!, creative_id: id });
    },
    onMutate: async ({ id, saved }) => {
      const key = ['favorites', userId];
      const prev = qc.getQueryData<Set<string>>(key);
      const next = new Set(prev);
      if (saved) next.delete(id);
      else next.add(id);
      qc.setQueryData(key, next);
      return { prev };
    },
    onError: (_e, _v, ctx) => qc.setQueryData(['favorites', userId], ctx?.prev),
    onSettled: () => qc.invalidateQueries({ queryKey: ['favorites', userId] }),
  });
}

// ---------- requests & quotes ----------

export type RequestWithQuote = QuoteRequest & { quotes: Quote[] };

/** Requests where I am the client or the creative, with their quotes. */
export function useMyRequests(as: 'client' | 'creative') {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ['requests', as, userId],
    enabled: !!userId,
    refetchInterval: 30_000,
    queryFn: async () =>
      must(
        await supabase
          .from('quote_requests')
          .select('*, quotes(*)')
          .eq(as === 'client' ? 'client_id' : 'creative_id', userId!)
          .order('created_at', { ascending: false })
          .limit(100),
      ) as RequestWithQuote[],
  });
}

export function useRequest(id: string | undefined) {
  return useQuery({
    queryKey: ['request', id],
    enabled: !!id,
    queryFn: async () => must(await supabase.from('quote_requests').select('*, quotes(*)').eq('id', id!).single()) as RequestWithQuote,
  });
}

export function useQuote(id: string | undefined) {
  return useQuery({
    queryKey: ['quote', id],
    enabled: !!id,
    queryFn: async () => {
      const q = must(await supabase.from('quotes').select('*, quote_requests(*)').eq('id', id!).single()) as Quote & { quote_requests: QuoteRequest };
      const booking = must(
        await supabase.from('bookings').select('id,status').eq('quote_id', id!).not('status', 'in', '(expired_unpaid_deposit)').order('created_at', { ascending: false }).limit(1).maybeSingle(),
      ) as { id: string; status: string } | null;
      return { quote: q, request: q.quote_requests, booking };
    },
  });
}

// ---------- bookings ----------

export function useMyBookings(as: 'client' | 'creative') {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ['bookings', as, userId],
    enabled: !!userId,
    refetchInterval: 30_000,
    queryFn: async () =>
      must(
        await supabase
          .from('bookings')
          .select('*')
          .eq(as === 'client' ? 'client_id' : 'creative_id', userId!)
          .neq('status', 'awaiting_deposit')
          .neq('status', 'expired_unpaid_deposit')
          .order('job_date', { ascending: true }),
      ) as Booking[],
  });
}

export type BookingDetail = {
  booking: Booking;
  events: BookingEvent[];
  payments: Payment[];
  dispute: Dispute | null;
  review: Review | null;
  quote: Quote | null;
  otherPhone: string | null;
};

export function useBooking(id: string | undefined) {
  const { userId } = useAuth();
  const q = useQuery({
    queryKey: ['booking', id],
    enabled: !!id,
    refetchInterval: 20_000,
    queryFn: async (): Promise<BookingDetail> => {
      const booking = must(await supabase.from('bookings').select('*').eq('id', id!).single()) as Booking;
      const other = booking.client_id === userId ? booking.creative_id : booking.client_id;
      const [ev, pay, dsp, rv, qt, ct] = await Promise.all([
        supabase.from('booking_events').select('*').eq('booking_id', id!).order('id'),
        supabase.from('payments').select('*').eq('booking_id', id!).order('created_at'),
        supabase.from('disputes').select('*').eq('booking_id', id!).maybeSingle(),
        supabase.from('reviews').select('*').eq('booking_id', id!).maybeSingle(),
        supabase.from('quotes').select('*').eq('id', booking.quote_id).maybeSingle(),
        booking.contact_unlocked_at
          ? supabase.from('private_contacts').select('phone_e164').eq('user_id', other).maybeSingle()
          : Promise.resolve({ data: null, error: null }),
      ]);
      return {
        booking,
        events: (ev.data ?? []) as BookingEvent[],
        payments: (pay.data ?? []) as Payment[],
        dispute: (dsp.data ?? null) as Dispute | null,
        review: (rv.data ?? null) as Review | null,
        quote: (qt.data ?? null) as Quote | null,
        otherPhone: (ct.data as { phone_e164: string | null } | null)?.phone_e164 ?? null,
      };
    },
  });
  // live updates when Realtime is available
  useEffect(() => {
    if (!id) return;
    const ch = uniqueChannel(`booking-${id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings', filter: `id=eq.${id}` }, () => q.refetch())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  return q;
}

/** Invalidate everything that depends on bookings/requests after an action. */
export function useRefreshMarket() {
  const qc = useQueryClient();
  return () =>
    Promise.all(
      ['requests', 'request', 'quote', 'bookings', 'booking', 'badges', 'wallet', 'conversations', 'notifications'].map((k) =>
        qc.invalidateQueries({ queryKey: [k] }),
      ),
    );
}

// ---------- badges, notifications, chat ----------

export type Badges = {
  unread_messages: number;
  new_requests: number;
  quotes_to_review: number;
  balance_due: number;
  to_confirm: number;
  notifications: number;
};

export function useBadges() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ['badges', userId],
    enabled: !!userId,
    refetchInterval: 30_000,
    queryFn: () => rpc<Badges>('my_badges'),
  });
}

export function useNotifications() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ['notifications', userId],
    enabled: !!userId,
    queryFn: async () =>
      must(await supabase.from('notifications').select('*').eq('user_id', userId!).order('created_at', { ascending: false }).limit(100)) as AppNotification[],
  });
}

export type Conversation = {
  booking_id: string;
  code: string;
  other_id: string;
  other_name: string;
  other_avatar: string | null;
  job_date: string;
  category_id: string;
  status: string;
  last_body: string | null;
  last_kind: string | null;
  last_system_key: string | null;
  last_sender: string | null;
  last_at: string;
  unread: number;
};

export function useConversations() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ['conversations', userId],
    enabled: !!userId,
    refetchInterval: 15_000,
    queryFn: () => rpc<Conversation[]>('my_conversations'),
  });
}

export function useMessages(bookingId: string | undefined) {
  const q = useQuery({
    queryKey: ['messages', bookingId],
    enabled: !!bookingId,
    refetchInterval: 4_000, // polling fallback; Realtime below makes it instant
    queryFn: async () =>
      must(await supabase.from('messages').select('*').eq('booking_id', bookingId!).order('created_at', { ascending: true }).limit(500)) as Message[],
  });
  useEffect(() => {
    if (!bookingId) return;
    const ch = uniqueChannel(`chat-${bookingId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `booking_id=eq.${bookingId}` }, () => q.refetch())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookingId]);
  return q;
}
