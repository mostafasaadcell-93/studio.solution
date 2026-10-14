import { router } from 'expo-router';
import { useEffect, useRef } from 'react';

import { useLocationStore, type AreaPick } from './store';

type Params = { gov?: string | null; city?: string | null; requireCity?: boolean; travel?: boolean; title?: 'event' | 'base' | 'area' };

/** Opens the location picker modal and calls onPick with the result when it closes. */
export function useAreaPicker(target: string, onPick: (pick: AreaPick) => void) {
  const result = useLocationStore((s) => s.results[target]);
  const take = useLocationStore((s) => s.take);
  const cb = useRef(onPick);
  useEffect(() => {
    cb.current = onPick;
  });
  useEffect(() => {
    if (result) {
      take(target);
      cb.current(result);
    }
  }, [result, take, target]);

  return (p: Params = {}) =>
    router.push({
      pathname: '/location-picker',
      params: {
        target,
        gov: p.gov ?? '',
        city: p.city ?? '',
        requireCity: p.requireCity ? '1' : '0',
        travel: p.travel ? '1' : '0',
        title: p.title ?? 'event',
      },
    });
}
