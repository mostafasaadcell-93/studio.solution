import { create } from 'zustand';

export type AreaPick = { governorateId: string | null; cityId: string | null; includeTravel: boolean };

type LocationStore = {
  results: Record<string, AreaPick | undefined>;
  set: (target: string, pick: AreaPick) => void;
  take: (target: string) => AreaPick | undefined;
};

/** The location picker is a modal route; it hands its result back through this store, keyed by caller. */
export const useLocationStore = create<LocationStore>((set, get) => ({
  results: {},
  set: (target, pick) => set((s) => ({ results: { ...s.results, [target]: pick } })),
  take: (target) => {
    const r = get().results[target];
    if (r) set((s) => ({ results: { ...s.results, [target]: undefined } }));
    return r;
  },
}));

// Approximate centres of each area, used for "Use my current location" (nearest wins).
export const CITY_COORDS: Record<string, [number, number]> = {
  achrafieh: [33.8869, 35.5208],
  hamra: [33.8966, 35.4823],
  baabda: [33.8339, 35.5442],
  aley: [33.8106, 35.5972],
  jounieh: [33.9808, 35.6178],
  byblos: [34.1236, 35.6511],
  tripoli: [34.4367, 35.8497],
  batroun: [34.2553, 35.6581],
  halba: [34.5428, 36.0797],
  zahle: [33.8463, 35.9020],
  baalbek: [34.0047, 36.2110],
  hermel: [34.3942, 36.3847],
  saida: [33.5571, 35.3729],
  sour: [33.2705, 35.2038],
  'nabatieh-city': [33.3772, 35.4836],
};

export function nearestCity(lat: number, lng: number): string {
  let best = 'achrafieh';
  let bestD = Infinity;
  for (const [id, [la, ln]] of Object.entries(CITY_COORDS)) {
    const d = (la - lat) ** 2 + (ln - lng) ** 2;
    if (d < bestD) {
      bestD = d;
      best = id;
    }
  }
  return best;
}
