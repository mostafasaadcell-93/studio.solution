import { create } from 'zustand';

import type { SearchFilters } from '@/features/market/api';

/** Explore filters are shared so Home (categories, occasions, search) can open Explore pre-filtered. */
type ExploreStore = {
  filters: SearchFilters;
  focusSearch: number;
  eventType: string | null;
  set: (patch: Partial<SearchFilters>) => void;
  reset: (patch?: Partial<SearchFilters>) => void;
  setEventType: (e: string | null) => void;
  requestFocus: () => void;
};

export const useExploreStore = create<ExploreStore>((set) => ({
  filters: { includeTravel: true, sort: 'top_rated' },
  focusSearch: 0,
  eventType: null,
  set: (patch) => set((s) => ({ filters: { ...s.filters, ...patch } })),
  reset: (patch) => set((s) => ({ filters: { includeTravel: true, sort: 'top_rated', governorate: s.filters.governorate, ...patch } })),
  setEventType: (eventType) => set({ eventType }),
  requestFocus: () => set((s) => ({ focusSearch: s.focusSearch + 1 })),
}));
