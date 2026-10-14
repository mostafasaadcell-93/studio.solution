import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { router } from 'expo-router';
import { Bell, ChevronDown, MapPin, Search, ShieldCheck, SlidersHorizontal } from 'lucide-react-native';
import { useRef } from 'react';
import { ScrollView, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { CategoryIcon } from '@/components/app/CategoryIcon';
import { Screen } from '@/components/app/Screen';
import { Chip, CreativeTile, DarkCard, IconButton, PressableScale, SectionHeader, Sheet, Skeleton, Text, Timeline } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { useExploreStore } from '@/features/explore/store';
import { toCard } from '@/features/explore/toCard';
import { useAreaPicker } from '@/features/location/useAreaPicker';
import { useBadges, useFavorites, useSearch, useToggleFavorite } from '@/features/market/api';
import { useReference } from '@/features/reference/hooks';
import { must, supabase } from '@/lib/supabase';
import { colors, radius } from '@/theme/tokens';

const OCCASIONS = ['wedding', 'engagement', 'birthday', 'corporate', 'product', 'music_video', 'real_estate', 'social_media'];

/** 02-home */
export default function Home() {
  const { t } = useTranslation();
  const { profile, refresh, userId } = useAuth();
  const ref = useReference();
  const explore = useExploreStore();
  const badges = useBadges().data;
  const favs = useFavorites().data;
  const toggleFav = useToggleFavorite();
  const howRef = useRef<BottomSheetModal>(null);
  const gov = profile?.governorate_id ?? null;
  const top = useSearch({ governorate: gov, sort: 'top_rated', includeTravel: true });
  const tiles = (top.data?.pages[0] ?? []).slice(0, 8);

  const openArea = useAreaPicker('home-area', async (p) => {
    if (!p.governorateId || !p.cityId) return;
    must(await supabase.from('profiles').update({ governorate_id: p.governorateId, city_id: p.cityId }).eq('id', userId!));
    await refresh();
  });

  const goExplore = (patch: Parameters<typeof explore.reset>[0], event?: string) => {
    explore.reset({ governorate: gov, ...patch });
    explore.setEventType(event ?? null);
    router.navigate('/explore');
  };

  const firstName = profile?.full_name.split(' ')[0] ?? '';
  const occasions = OCCASIONS.filter((o) => ref.eventType(o));

  return (
    <Screen onRefresh={() => top.refetch()} refreshing={top.isRefetching}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <PressableScale accessibilityRole="button" accessibilityLabel={t('home.changeArea')} onPress={() => openArea({ gov, city: profile?.city_id, requireCity: true, title: 'area' })}>
          <Text variant="overline" color="ink3">
            {t('home.yourArea')}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <MapPin size={15} color={colors.amberText} />
            <Text variant="bodyStrong">
              {profile?.city_id ? `${ref.cityName(profile.city_id)}, ${ref.governorateName(gov)}` : t('location.choose')}
            </Text>
            <ChevronDown size={16} color={colors.ink2} />
          </View>
        </PressableScale>
        <View>
          <IconButton icon={Bell} accessibilityLabel={t('notifications.title')} onPress={() => router.push('/notifications')} />
          {badges?.notifications ? <View style={{ position: 'absolute', top: 8, end: 10, width: 9, height: 9, borderRadius: 5, backgroundColor: colors.amber, borderWidth: 1.5, borderColor: colors.surface }} /> : null}
        </View>
      </View>

      <Text variant="title">{t('home.greeting', { name: firstName })}</Text>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <PressableScale
          accessibilityRole="search"
          onPress={() => {
            goExplore({});
            explore.requestFocus();
          }}
          style={{ flex: 1, height: 52, borderRadius: radius.input, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 }}
        >
          <Search size={19} color={colors.ink2} />
          <Text variant="body" color="ink3" numberOfLines={1}>
            {t('home.searchPlaceholder')}
          </Text>
        </PressableScale>
        <IconButton icon={SlidersHorizontal} filled size={52} accessibilityLabel={t('explore.filters')} onPress={() => goExplore({})} />
      </View>

      <View style={{ gap: 12 }}>
        <SectionHeader title={t('home.categories')} actionLabel={t('common.seeAll')} onAction={() => goExplore({})} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 }}>
          {(ref.ref?.categories ?? []).map((c) => (
            <PressableScale key={c.id} accessibilityRole="button" accessibilityLabel={ref.name(c)} onPress={() => goExplore({ category: c.id })} style={{ width: '25%', alignItems: 'center', gap: 7, paddingHorizontal: 4 }}>
              <View style={{ width: '100%', height: 64, borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' }}>
                <CategoryIcon name={c.icon} />
              </View>
              <Text variant="captionStrong" numberOfLines={1}>
                {ref.categoryShort(c.id)}
              </Text>
            </PressableScale>
          ))}
        </View>
      </View>

      <DarkCard style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: colors.amber, alignItems: 'center', justifyContent: 'center' }}>
            <ShieldCheck size={20} color={colors.ink} />
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text variant="bodyStrong" color="inkOnDark">
              {t('trust.title')}
            </Text>
            <Text variant="caption" color="inkOnDark2">
              {t('trust.body')}
            </Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          {[t('trust.youPay'), t('trust.weHold'), t('trust.theyGetPaid')].map((s, i) => (
            <View key={s} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {i > 0 ? <Text variant="caption" color="inkOnDark2">›</Text> : null}
              <View style={{ backgroundColor: i === 2 ? colors.amber : colors.darkRaised, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5 }}>
                <Text variant="captionStrong" style={{ color: i === 2 ? colors.ink : colors.inkOnDark, fontSize: 11.5 }}>
                  {s}
                </Text>
              </View>
            </View>
          ))}
        </View>
        <PressableScale accessibilityRole="button" onPress={() => howRef.current?.present()}>
          <Text variant="label" color="amberOnDark">
            {t('trust.how')}
          </Text>
        </PressableScale>
      </DarkCard>

      <View style={{ gap: 12 }}>
        <SectionHeader title={t('home.topRated')} actionLabel={t('common.seeAll')} onAction={() => goExplore({ sort: 'top_rated' })} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14 }} style={{ marginHorizontal: -20 }} contentInset={{ left: 20, right: 20 }}>
          <View style={{ width: 6 }} />
          {top.isLoading
            ? [0, 1].map((i) => <Skeleton key={i} width={250} height={320} radius={20} />)
            : tiles.map((r) => (
                <CreativeTile
                  key={r.id}
                  creative={toCard(r, ref, t, { saved: favs?.has(r.id) })}
                  onPress={() => router.push(`/creative/${r.id}`)}
                  onToggleSave={() => toggleFav.mutate({ id: r.id, saved: !!favs?.has(r.id) })}
                />
              ))}
          {!top.isLoading && tiles.length === 0 ? (
            <Text variant="body" color="ink2" style={{ paddingVertical: 20 }}>
              {t('home.noneNearYet')}
            </Text>
          ) : null}
          <View style={{ width: 6 }} />
        </ScrollView>
      </View>

      <View style={{ gap: 12 }}>
        <Text variant="heading">{t('home.byOccasion')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {occasions.map((o) => (
            <Chip key={o} label={ref.eventName(o)} onPress={() => goExplore({}, o)} />
          ))}
        </View>
      </View>

      <Sheet ref={howRef} title={t('trust.howTitle')}>
        <Timeline
          steps={[
            { title: t('trust.step1'), subtitle: t('trust.step1Body'), state: 'done' },
            { title: t('trust.step2'), subtitle: t('trust.step2Body'), state: 'done' },
            { title: t('trust.step3'), subtitle: t('trust.step3Body'), state: 'done' },
            { title: t('trust.step4'), subtitle: t('trust.step4Body'), state: 'done' },
          ]}
        />
      </Sheet>
    </Screen>
  );
}
