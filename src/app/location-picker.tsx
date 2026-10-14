import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { ChevronDown, ChevronRight, LocateFixed, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BottomBar, Button, Card, Chip, DirectionalIcon, Divider, IconButton, PressableScale, SearchField, Switch, Text } from '@/components/ui';
import { nearestCity, useLocationStore } from '@/features/location/store';
import { useReference } from '@/features/reference/hooks';
import { colors } from '@/theme/tokens';

/**
 * 04-location (modal). Params:
 *  target  – key the caller reads the result with (useLocationStore)
 *  gov, city – current selection
 *  requireCity – "1" to force picking a city (onboarding, request form)
 *  travel – "1" to show the "include creatives who travel" switch
 *  title – "event" | "base" | "area"
 */
export default function LocationPicker() {
  const { t } = useTranslation();
  const p = useLocalSearchParams<{ target: string; gov?: string; city?: string; requireCity?: string; travel?: string; title?: string }>();
  const ref = useReference();
  const setResult = useLocationStore((s) => s.set);

  const [gov, setGov] = useState<string | null>(p.gov || null);
  const [city, setCity] = useState<string | null>(p.city || null);
  const [open, setOpen] = useState<string | null>(p.gov || null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [query, setQuery] = useState('');
  const [includeTravel, setIncludeTravel] = useState(true);
  const [locating, setLocating] = useState(false);
  const [locDenied, setLocDenied] = useState(false);
  const requireCity = p.requireCity === '1';

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || !ref.ref) return null;
    return ref.ref.cities.filter((c) => c.name_en.toLowerCase().includes(q) || c.name_ar.includes(query.trim())).slice(0, 20);
  }, [query, ref.ref]);

  const useMyLocation = async () => {
    setLocating(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') {
        setLocDenied(true);
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const c = ref.city(nearestCity(pos.coords.latitude, pos.coords.longitude));
      if (c) {
        setGov(c.governorate_id);
        setCity(c.id);
        setOpen(c.governorate_id);
      }
    } catch {
      setLocDenied(true);
    } finally {
      setLocating(false);
    }
  };

  const done = () => {
    setResult(p.target, { governorateId: gov, cityId: city, includeTravel });
    router.back();
  };

  const pick = (g: string, c: string | null) => {
    setGov(g);
    setCity(c);
  };

  const ctaLabel = city
    ? t('location.showIn', { place: ref.cityName(city) })
    : gov
      ? t('location.showIn', { place: ref.governorateName(gov) })
      : t('location.choose');

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.paper }} edges={['top']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, height: 60 }}>
        <IconButton icon={X} onPress={() => router.back()} accessibilityLabel={t('common.close')} />
        <Text variant="heading" align="center" style={{ flex: 1 }}>
          {t(`location.title_${p.title ?? 'event'}`)}
        </Text>
        <View style={{ width: 44 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }} keyboardShouldPersistTaps="handled">
        <SearchField value={query} onChangeText={setQuery} onClear={() => setQuery('')} placeholder={t('location.search')} />
        {!locDenied ? (
          <PressableScale
            onPress={useMyLocation}
            accessibilityRole="button"
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.amberSoft, borderRadius: 14, paddingHorizontal: 14, height: 48 }}
          >
            <LocateFixed size={18} color={colors.amberSoftText} strokeWidth={1.8} />
            <Text variant="label" style={{ color: colors.amberSoftText }}>
              {locating ? t('common.loading') : t('location.useMine')}
            </Text>
          </PressableScale>
        ) : null}

        {matches ? (
          <Card padded={false}>
            {matches.length === 0 ? (
              <Text variant="body" color="ink2" style={{ padding: 16 }}>
                {t('location.noMatch')}
              </Text>
            ) : (
              matches.map((c, i) => (
                <View key={c.id}>
                  {i > 0 ? <Divider /> : null}
                  <PressableScale
                    onPress={() => {
                      pick(c.governorate_id, c.id);
                      setOpen(c.governorate_id);
                      setQuery('');
                    }}
                    style={{ padding: 14, flexDirection: 'row', justifyContent: 'space-between' }}
                  >
                    <Text variant="bodyStrong">{ref.name(c)}</Text>
                    <Text variant="caption" color="ink2">
                      {ref.governorateName(c.governorate_id)}
                    </Text>
                  </PressableScale>
                </View>
              ))
            )}
          </Card>
        ) : (
          <>
            <Text variant="overline" color="ink3">
              {t('location.governorates', { count: ref.ref?.governorates.length ?? 9 })}
            </Text>
            <Card padded={false}>
              {(ref.ref?.governorates ?? []).map((g, i) => {
                const cities = ref.citiesOf(g.id);
                const isOpen = open === g.id;
                const shown = expanded[g.id] ? cities : cities.slice(0, 9);
                return (
                  <View key={g.id}>
                    {i > 0 ? <Divider /> : null}
                    <PressableScale
                      accessibilityRole="button"
                      accessibilityState={{ expanded: isOpen }}
                      onPress={() => {
                        setOpen(isOpen ? null : g.id);
                        if (!requireCity) pick(g.id, null);
                      }}
                      style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, height: 54, gap: 8 }}
                    >
                      <Text variant="bodyStrong" style={{ flex: 1 }}>
                        {ref.name(g)}
                      </Text>
                      <Text variant="caption" color="ink3">
                        {t('location.cities', { count: cities.length })}
                      </Text>
                      {isOpen ? <ChevronDown size={18} color={colors.ink2} /> : <DirectionalIcon icon={ChevronRight} size={18} color={colors.ink2} />}
                    </PressableScale>
                    {isOpen ? (
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingBottom: 16 }}>
                        {!requireCity ? (
                          <Chip compact label={t('location.allOf', { place: ref.name(g) })} selected={gov === g.id && !city} checkWhenSelected onPress={() => pick(g.id, null)} />
                        ) : null}
                        {shown.map((c) => (
                          <Chip key={c.id} compact label={ref.name(c)} selected={city === c.id} checkWhenSelected onPress={() => pick(g.id, c.id)} />
                        ))}
                        {!expanded[g.id] && cities.length > 9 ? (
                          <Chip compact label={t('location.more', { count: cities.length - 9 })} onPress={() => setExpanded((e) => ({ ...e, [g.id]: true }))} />
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </Card>
          </>
        )}

        {p.travel === '1' ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Text variant="bodyStrong" style={{ flex: 1 }}>
              {t('location.includeTravel')}
            </Text>
            <Switch value={includeTravel} onChange={setIncludeTravel} accessibilityLabel={t('location.includeTravel')} />
          </View>
        ) : null}
      </ScrollView>
      <BottomBar>
        <Button label={ctaLabel} size="lg" fullWidth disabled={requireCity ? !city : !gov} onPress={done} />
      </BottomBar>
    </SafeAreaView>
  );
}
