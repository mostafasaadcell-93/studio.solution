import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { Bell, Heart, MapPin, Shield } from 'lucide-react-native';
import { ScrollView, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Avatar, Card, CreativeTile, Divider, PressableScale, SectionHeader, Text } from '@/components/ui';
import { Screen } from '@/components/app/Screen';
import { AccountSections, MenuRow } from '@/features/account/AccountSections';
import { useAuth } from '@/features/auth/AuthProvider';
import { toCard } from '@/features/explore/toCard';
import { useAreaPicker } from '@/features/location/useAreaPicker';
import { useFavorites, useSearch, useToggleFavorite } from '@/features/market/api';
import { useReference } from '@/features/reference/hooks';
import { publicUrl, randomName, uploadImage } from '@/lib/storage';
import { must, supabase } from '@/lib/supabase';
import { colors } from '@/theme/tokens';

export default function ClientProfile() {
  const { t } = useTranslation();
  const { profile, userId, refresh } = useAuth();
  const ref = useReference();
  const favs = useFavorites().data;
  const toggle = useToggleFavorite();
  const savedIds = [...(favs ?? [])];
  const saved = useSearch({ includeTravel: true, ids: savedIds }, savedIds.length > 0);
  const savedRows = (saved.data?.pages.flat() ?? []).filter((r) => favs?.has(r.id));

  const openArea = useAreaPicker('profile-area', async (p) => {
    if (!p.governorateId || !p.cityId) return;
    must(await supabase.from('profiles').update({ governorate_id: p.governorateId, city_id: p.cityId }).eq('id', userId!));
    await refresh();
  });

  const changeAvatar = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.9 });
    if (res.canceled) return;
    const path = `${userId}/${randomName()}`;
    await uploadImage('avatars', path, res.assets[0].uri, 600);
    must(await supabase.from('profiles').update({ avatar_path: path }).eq('id', userId!));
    await refresh();
  };

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <PressableScale accessibilityRole="button" accessibilityLabel={t('wizard.changePhoto')} onPress={changeAvatar}>
          <Avatar name={profile?.full_name ?? ''} id={userId ?? undefined} uri={publicUrl('avatars', profile?.avatar_path)} size={80} />
        </PressableScale>
        <View style={{ flex: 1 }}>
          <Text variant="title">{profile?.full_name}</Text>
          <Text variant="caption" color="ink2">{t('account.clientSince', { year: profile?.created_at.slice(0, 4) })}</Text>
        </View>
      </View>

      <Card padded={false}>
        <MenuRow icon={MapPin} label={t('onboarding.yourArea')} value={ref.cityName(profile?.city_id)} onPress={() => openArea({ gov: profile?.governorate_id, city: profile?.city_id, requireCity: true, title: 'area' })} />
        <Divider />
        <MenuRow icon={Bell} label={t('notifications.title')} onPress={() => router.push('/notifications')} />
        <Divider />
        <MenuRow icon={Shield} label={t('trust.howTitle')} onPress={() => router.push('/legal/how-it-works')} />
      </Card>

      <View style={{ gap: 12 }}>
        <SectionHeader title={t('account.saved')} />
        {savedRows.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>
            {savedRows.map((r) => (
              <CreativeTile key={r.id} creative={toCard(r, ref, t, { saved: true })} onPress={() => router.push(`/creative/${r.id}`)} onToggleSave={() => toggle.mutate({ id: r.id, saved: true })} />
            ))}
          </ScrollView>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Heart size={16} color={colors.ink3} />
            <Text variant="body" color="ink2">{t('account.noSaved')}</Text>
          </View>
        )}
      </View>

      <AccountSections />
    </Screen>
  );
}

