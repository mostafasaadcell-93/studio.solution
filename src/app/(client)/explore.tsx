import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { router } from 'expo-router';
import { SlidersHorizontal } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, ScrollView, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DateField } from '@/components/app/DatePicker';
import { ErrorState, LoadingState } from '@/components/app/Screen';
import { Button, Chip, CreativeCard, EmptyState, FilterChip, PressableScale, SearchField, Sheet, Switch, Text } from '@/components/ui';
import { useExploreStore } from '@/features/explore/store';
import { toCard } from '@/features/explore/toCard';
import { useAreaPicker } from '@/features/location/useAreaPicker';
import { useFavorites, useSearch, useToggleFavorite, type SearchFilters } from '@/features/market/api';
import { useReference } from '@/features/reference/hooks';
import { formatDate, todayBeirut } from '@/lib/dates';
import { colors } from '@/theme/tokens';

const SORTS: NonNullable<SearchFilters['sort']>[] = ['top_rated', 'price_asc', 'price_desc', 'fastest_reply', 'newest'];
const PRICE_BANDS: { min: number | null; max: number | null }[] = [
  { min: null, max: 300 },
  { min: 300, max: 800 },
  { min: 800, max: 1500 },
  { min: 1500, max: null },
];

/** 03-explore */
export default function Explore() {
  const { t } = useTranslation();
  const ref = useReference();
  const { filters, set, focusSearch, eventType } = useExploreStore();
  const [text, setText] = useState(filters.query ?? '');
  const inputRef = useRef<TextInput>(null);
  const filtersRef = useRef<BottomSheetModal>(null);
  const sortRef = useRef<BottomSheetModal>(null);
  const favs = useFavorites().data;
  const toggleFav = useToggleFavorite();

  // debounce text → filters.query
  useEffect(() => {
    const id = setTimeout(() => set({ query: text }), 350);
    return () => clearTimeout(id);
  }, [text, set]);
  useEffect(() => {
    if (focusSearch) setTimeout(() => inputRef.current?.focus(), 300);
  }, [focusSearch]);

  const search = useSearch(filters);
  const rows = useMemo(() => search.data?.pages.flat() ?? [], [search.data]);
  const total = rows[0]?.total_count ?? 0;

  const openArea = useAreaPicker('explore-area', (p) => set({ governorate: p.governorateId, includeTravel: p.includeTravel }));
  const activeCount = [filters.category, filters.governorate, filters.date, filters.minPrice ?? filters.maxPrice, filters.minRating].filter((x) => x !== null && x !== undefined).length;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.paper }} edges={['top']}>
      <View style={{ paddingHorizontal: 20, paddingTop: 8, gap: 12 }}>
        <SearchFieldWithRef inputRef={inputRef} value={text} onChange={setText} placeholder={t('home.searchPlaceholder')} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ marginHorizontal: -20 }}>
          <View style={{ width: 12 }} />
          <FilterChip label={t('explore.filters')} count={activeCount || undefined} icon={SlidersHorizontal} filled onPress={() => filtersRef.current?.present()} />
          <FilterChip label={filters.specialty ? ref.specialtyName(filters.specialty) : filters.category ? ref.categoryShort(filters.category) : t('explore.category')} active={!!filters.category} onPress={() => filtersRef.current?.present()} />
          <FilterChip label={filters.governorate ? ref.governorateName(filters.governorate) : t('explore.area')} active={!!filters.governorate} onPress={() => openArea({ gov: filters.governorate, travel: true, title: 'event' })} />
          <FilterChip label={filters.date ? formatDate(filters.date) : t('explore.date')} active={!!filters.date} onPress={() => filtersRef.current?.present()} />
          <FilterChip label={t('explore.price')} active={filters.minPrice != null || filters.maxPrice != null} onPress={() => filtersRef.current?.present()} />
          <FilterChip label={t('explore.rating')} active={!!filters.minRating} onPress={() => filtersRef.current?.present()} />
          <View style={{ width: 12 }} />
        </ScrollView>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text variant="label" color="ink2">
            {search.isLoading ? ' ' : filters.date ? t('explore.countOnDate', { count: total, date: formatDate(filters.date) }) : t('explore.count', { count: total })}
          </Text>
          <PressableScale accessibilityRole="button" onPress={() => sortRef.current?.present()} hitSlop={10}>
            <Text variant="label">{`${t(`explore.sort_${filters.sort ?? 'top_rated'}`)} ▾`}</Text>
          </PressableScale>
        </View>
        {eventType ? (
          <View style={{ flexDirection: 'row' }}>
            <Chip compact selected checkWhenSelected label={ref.eventName(eventType)} onPress={() => useExploreStore.getState().setEventType(null)} />
          </View>
        ) : null}
      </View>

      {search.isLoading ? (
        <View style={{ padding: 20 }}>
          <LoadingState />
        </View>
      ) : search.error ? (
        <ErrorState error={search.error} onRetry={() => search.refetch()} />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(r) => r.id}
          contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 40 }}
          onEndReachedThreshold={0.5}
          onEndReached={() => search.hasNextPage && !search.isFetchingNextPage && search.fetchNextPage()}
          refreshing={search.isRefetching}
          onRefresh={() => search.refetch()}
          renderItem={({ item }) => (
            <CreativeCard
              creative={toCard(item, ref, t, { saved: favs?.has(item.id), date: filters.date, governorate: filters.governorate, specialty: filters.specialty })}
              onPress={() => router.push({ pathname: '/creative/[id]', params: { id: item.id, date: filters.date ?? '', event: eventType ?? '' } })}
              onToggleSave={() => toggleFav.mutate({ id: item.id, saved: !!favs?.has(item.id) })}
            />
          )}
          ListEmptyComponent={
            <EmptyState
              title={t('explore.emptyTitle')}
              body={t('explore.emptyBody')}
              actionLabel={t('explore.clear')}
              onAction={() => {
                setText('');
                useExploreStore.getState().reset({ governorate: null });
              }}
            />
          }
          ListFooterComponent={search.isFetchingNextPage ? <LoadingState rows={1} /> : null}
        />
      )}

      <Sheet ref={sortRef} title={t('explore.sortBy')}>
        <View style={{ gap: 8 }}>
          {SORTS.map((s) => (
            <Chip key={s} label={t(`explore.sort_${s}`)} selected={filters.sort === s} checkWhenSelected onPress={() => { set({ sort: s }); sortRef.current?.dismiss(); }} />
          ))}
        </View>
      </Sheet>

      <Sheet ref={filtersRef} title={t('explore.filters')}>
        <FiltersForm onDone={() => filtersRef.current?.dismiss()} />
      </Sheet>
    </SafeAreaView>
  );
}

function SearchFieldWithRef({ inputRef, value, onChange, placeholder }: { inputRef: React.RefObject<TextInput | null>; value: string; onChange: (v: string) => void; placeholder: string }) {
  return <SearchField ref={inputRef} value={value} onChangeText={onChange} onClear={() => onChange('')} placeholder={placeholder} returnKeyType="search" />;
}

function FiltersForm({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();
  const ref = useReference();
  const { filters, set, reset } = useExploreStore();
  const band = PRICE_BANDS.findIndex((b) => b.min === (filters.minPrice ?? null) && b.max === (filters.maxPrice ?? null));
  return (
    <ScrollView style={{ maxHeight: 560 }} contentContainerStyle={{ gap: 18 }}>
      <View style={{ gap: 8 }}>
        <Text variant="overline" color="ink3">{t('explore.category')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Chip compact label={t('explore.all')} selected={!filters.category} onPress={() => set({ category: null, specialty: null })} />
          {(ref.ref?.categories ?? []).map((c) => (
            <Chip key={c.id} compact label={ref.categoryShort(c.id)} selected={filters.category === c.id} onPress={() => set({ category: c.id, specialty: null })} />
          ))}
        </View>
      </View>
      {filters.category && ref.specialtiesOf(filters.category).length ? (
        <View style={{ gap: 8 }}>
          <Text variant="overline" color="ink3">{t('explore.specialty')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip compact label={t('explore.anySpecialty')} selected={!filters.specialty} onPress={() => set({ specialty: null })} />
            {ref.specialtiesOf(filters.category).map((s) => (
              <Chip key={s.id} compact label={ref.name(s)} selected={filters.specialty === s.id} onPress={() => set({ specialty: s.id })} />
            ))}
          </View>
        </View>
      ) : null}
      <View style={{ gap: 8 }}>
        <Text variant="overline" color="ink3">{t('explore.area')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Chip compact label={t('explore.allLebanon')} selected={!filters.governorate} onPress={() => set({ governorate: null })} />
          {(ref.ref?.governorates ?? []).map((g) => (
            <Chip key={g.id} compact label={ref.name(g)} selected={filters.governorate === g.id} onPress={() => set({ governorate: g.id })} />
          ))}
        </View>
      </View>
      <DateField label={t('explore.jobDate')} value={filters.date ?? null} onChange={(d) => set({ date: d })} minDate={todayBeirut()} />
      {filters.date ? <Button label={t('explore.anyDate')} variant="ghost" size="sm" onPress={() => set({ date: null })} /> : null}
      <View style={{ gap: 8 }}>
        <Text variant="overline" color="ink3">{t('explore.startingPrice')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Chip compact label={t('explore.any')} selected={filters.minPrice == null && filters.maxPrice == null} onPress={() => set({ minPrice: null, maxPrice: null })} />
          {PRICE_BANDS.map((b, i) => (
            <Chip
              key={i}
              compact
              selected={band === i}
              label={b.min == null ? t('explore.under', { n: b.max }) : b.max == null ? t('explore.over', { n: b.min }) : `$${b.min} – ${b.max}`}
              onPress={() => set({ minPrice: b.min, maxPrice: b.max })}
            />
          ))}
        </View>
      </View>
      <View style={{ gap: 8 }}>
        <Text variant="overline" color="ink3">{t('explore.rating')}</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip compact label={t('explore.any')} selected={!filters.minRating} onPress={() => set({ minRating: null })} />
          {[4, 4.5, 4.8].map((r) => (
            <Chip key={r} compact label={`★ ${r}+`} selected={filters.minRating === r} onPress={() => set({ minRating: r })} />
          ))}
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Text variant="bodyStrong" style={{ flex: 1 }}>{t('location.includeTravel')}</Text>
        <Switch value={filters.includeTravel ?? true} onChange={(v) => set({ includeTravel: v })} accessibilityLabel={t('location.includeTravel')} />
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button label={t('explore.clear')} variant="secondary" onPress={() => reset({ governorate: null })} />
        <Button label={t('explore.show')} style={{ flex: 1 }} fullWidth onPress={onDone} />
      </View>
    </ScrollView>
  );
}
