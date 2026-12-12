import { useQuery } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import { useLanguage } from '@/i18n';
import { must, supabase } from '@/lib/supabase';
import type { Category, City, Governorate, NamedType, PresetQuestion, Specialty } from '@/lib/types';

type Reference = {
  governorates: Governorate[];
  cities: City[];
  categories: Category[];
  specialties: Specialty[];
  questions: PresetQuestion[];
  eventTypes: NamedType[];
  projectTypes: NamedType[];
  settings: Record<string, number | string | boolean>;
};

/** All reference data in one cached query (it rarely changes). */
export function useReference() {
  const q = useQuery({
    queryKey: ['reference'],
    staleTime: 60 * 60 * 1000,
    queryFn: async (): Promise<Reference> => {
      const [g, c, cat, qs, ev, pr, st, sp] = await Promise.all([
        supabase.from('governorates').select('*').order('sort'),
        supabase.from('cities').select('*').order('sort'),
        supabase.from('categories').select('*').order('sort'),
        supabase.from('preset_questions').select('*').order('sort'),
        supabase.from('event_types').select('*').order('sort'),
        supabase.from('project_types').select('*').order('sort'),
        supabase.from('platform_settings').select('key,value'),
        supabase.from('specialties').select('*').order('sort'),
      ]);
      const settings: Reference['settings'] = {};
      for (const row of (st.data ?? []) as { key: string; value: number | string | boolean }[]) settings[row.key] = row.value;
      return {
        governorates: must(g) as Governorate[],
        cities: must(c) as City[],
        categories: must(cat) as Category[],
        // Empty until the specialties migration is applied (the app works without it).
        specialties: sp.error ? [] : ((sp.data ?? []) as Specialty[]),
        questions: must(qs) as PresetQuestion[],
        eventTypes: must(ev) as NamedType[],
        projectTypes: must(pr) as NamedType[],
        settings,
      };
    },
  });

  const { isArabic } = useLanguage();
  const data = q.data;

  const name = useCallback(
    (row: { name_en: string; name_ar: string } | undefined | null) => (row ? (isArabic ? row.name_ar : row.name_en) : ''),
    [isArabic],
  );

  const helpers = useMemo(() => {
    const byId = <T extends { id: string }>(list: T[] | undefined) => new Map((list ?? []).map((x) => [x.id, x]));
    const cities = byId(data?.cities);
    const govs = byId(data?.governorates);
    const cats = byId(data?.categories);
    const specs = byId(data?.specialties);
    const qs = byId(data?.questions);
    const events = byId(data?.eventTypes);
    const projects = byId(data?.projectTypes);
    return {
      city: (id?: string | null) => (id ? cities.get(id) : undefined),
      governorate: (id?: string | null) => (id ? govs.get(id) : undefined),
      category: (id?: string | null) => (id ? cats.get(id) : undefined),
      question: (id?: string | null) => (id ? qs.get(id) : undefined),
      eventType: (id?: string | null) => (id ? events.get(id) : undefined),
      projectType: (id?: string | null) => (id ? projects.get(id) : undefined),
      cityName: (id?: string | null) => name(id ? cities.get(id) : undefined),
      governorateName: (id?: string | null) => name(id ? govs.get(id) : undefined),
      categoryName: (id?: string | null) => name(id ? cats.get(id) : undefined),
      specialty: (id?: string | null) => (id ? specs.get(id) : undefined),
      specialtyName: (id?: string | null) => name(id ? specs.get(id) : undefined),
      specialtiesOf: (categoryId?: string | null) => (categoryId ? (data?.specialties ?? []).filter((s) => s.category_id === categoryId) : []),
      categoryShort: (id?: string | null) => {
        const c = id ? cats.get(id) : undefined;
        return c ? (isArabic ? c.short_ar : c.short_en) : '';
      },
      questionText: (id?: string | null) => {
        const x = id ? qs.get(id) : undefined;
        return x ? (isArabic ? x.text_ar : x.text_en) : '';
      },
      eventName: (id?: string | null) => name(id ? events.get(id) : undefined),
      projectName: (id?: string | null) => name(id ? projects.get(id) : undefined),
      citiesOf: (gov: string) => (data?.cities ?? []).filter((c) => c.governorate_id === gov),
      setting: (key: string, fallback: number) => {
        const v = data?.settings[key];
        return v === undefined ? fallback : Number(v);
      },
    };
  }, [data, name, isArabic]);

  return { ...q, ref: data, name, ...helpers };
}
