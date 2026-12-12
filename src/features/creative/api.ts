import { useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/AuthProvider';
import { must, supabase } from '@/lib/supabase';
import type { CreativeProfile, Package, PortfolioItem } from '@/lib/types';

export type MyCreative = {
  profile: CreativeProfile;
  categories: string[];
  specialties: string[];
  portfolio: PortfolioItem[];
  packages: Package[];
  whishPhone: string | null;
  phone: string | null;
  documents: { id: string; kind: 'id_front' | 'id_back' | 'selfie'; storage_path: string }[];
};

/** Everything the onboarding wizard / edit profile needs about the signed-in creative. */
export function useMyCreative() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ['my-creative', userId],
    enabled: !!userId,
    queryFn: async (): Promise<MyCreative> => {
      const [p, c, pf, pk, ct, docs, sp] = await Promise.all([
        supabase.from('creative_profiles').select('*').eq('user_id', userId!).single(),
        supabase.from('creative_categories').select('category_id,sort').eq('creative_id', userId!).order('sort'),
        supabase.from('portfolio_items').select('*').eq('creative_id', userId!).order('sort').order('created_at'),
        supabase.from('packages').select('*').eq('creative_id', userId!).order('sort').order('created_at'),
        supabase.from('private_contacts').select('*').eq('user_id', userId!).maybeSingle(),
        supabase.from('verification_documents').select('id,kind,storage_path').eq('creative_id', userId!).order('created_at', { ascending: false }),
        supabase.from('creative_specialties').select('specialty_id').eq('creative_id', userId!),
      ]);
      const contact = must(ct) as { phone_e164: string | null; whish_phone_e164: string | null } | null;
      return {
        profile: must(p) as CreativeProfile,
        categories: (must(c) as { category_id: string }[]).map((x) => x.category_id),
        specialties: sp.error ? [] : ((sp.data ?? []) as { specialty_id: string }[]).map((x) => x.specialty_id),
        portfolio: must(pf) as PortfolioItem[],
        packages: must(pk) as Package[],
        whishPhone: contact?.whish_phone_e164 ?? null,
        phone: contact?.phone_e164 ?? null,
        documents: must(docs) as MyCreative['documents'],
      };
    },
  });
}

export function useInvalidateMyCreative() {
  const qc = useQueryClient();
  const { userId } = useAuth();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ['my-creative', userId] }),
      qc.invalidateQueries({ queryKey: ['me', userId] }),
      qc.invalidateQueries({ queryKey: ['creative'] }),
    ]);
}

export const LANGUAGE_OPTIONS = ['arabic', 'english', 'french', 'armenian'] as const;
export const MIN_PORTFOLIO = 6;
