import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Camera, Search, Star } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Logo, PressableScale, Text } from '@/components/ui';
import { useLanguage } from '@/i18n';
import type { Role } from '@/lib/types';
import { colors, radius } from '@/theme/tokens';

const collage = [
  require('@/assets/placeholders/gold-p.jpg'),
  require('@/assets/placeholders/rose-p.jpg'),
  require('@/assets/placeholders/sea-p.jpg'),
];

/** 01-welcome: dark screen, photo collage, role choice. */
export default function Welcome() {
  const { t } = useTranslation();
  const { isArabic, setLanguage } = useLanguage();
  const [role, setRole] = useState<Role>('client');

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.ink }}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 22, flexGrow: 1 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Logo onDark />
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={t('language.switch')}
            onPress={() => setLanguage(isArabic ? 'en' : 'ar')}
            style={{ borderWidth: 1, borderColor: colors.darkLine, borderRadius: radius.pill, paddingHorizontal: 14, height: 36, justifyContent: 'center' }}
          >
            <Text variant="label" color="inkOnDark">
              {isArabic ? 'English' : 'العربية'}
            </Text>
          </PressableScale>
        </View>

        <View style={{ flexDirection: 'row', gap: 10, height: 190, alignItems: 'flex-end' }}>
          <Image source={collage[0]} style={{ flex: 1, height: 160, borderRadius: radius.card }} contentFit="cover" />
          <View style={{ flex: 1, height: 190 }}>
            <Image source={collage[1]} style={{ flex: 1, borderRadius: radius.card }} contentFit="cover" />
            <View style={{ position: 'absolute', bottom: 10, start: 8, end: 8, backgroundColor: colors.scrim, borderRadius: 12, padding: 8 }}>
              <Text variant="captionStrong" color="inkOnDark" style={{ fontSize: 11 }}>
                {t('welcome.chipTitle')}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Star size={11} color={colors.amberOnDark} fill={colors.amberOnDark} />
                <Text variant="caption" color="inkOnDark2" style={{ fontSize: 11 }}>
                  4.9 · Karim H.
                </Text>
              </View>
            </View>
          </View>
          <Image source={collage[2]} style={{ flex: 1, height: 145, borderRadius: radius.card }} contentFit="cover" />
        </View>

        <View style={{ gap: 10 }}>
          <Text variant="display" color="inkOnDark">
            {t('welcome.title')}
          </Text>
          <Text variant="body" color="inkOnDark2">
            {t('welcome.body')}
          </Text>
        </View>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          {(
            [
              { r: 'client', icon: Search, title: t('welcome.client'), sub: t('welcome.clientSub') },
              { r: 'creative', icon: Camera, title: t('welcome.creative'), sub: t('welcome.creativeSub') },
            ] as const
          ).map(({ r, icon: Icon, title, sub }) => {
            const sel = role === r;
            return (
              <PressableScale
                key={r}
                accessibilityRole="radio"
                accessibilityState={{ selected: sel }}
                onPress={() => setRole(r)}
                style={{
                  flex: 1,
                  padding: 14,
                  gap: 10,
                  borderRadius: 18,
                  borderWidth: sel ? 1.5 : 1,
                  borderColor: sel ? colors.amber : colors.darkLine,
                  backgroundColor: colors.darkRaised,
                }}
              >
                <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: sel ? colors.amber : colors.darkLine, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon size={19} color={sel ? colors.ink : colors.inkOnDark} strokeWidth={1.8} />
                </View>
                <View>
                  <Text variant="bodyStrong" color="inkOnDark">
                    {title}
                  </Text>
                  <Text variant="caption" color="inkOnDark2">
                    {sub}
                  </Text>
                </View>
              </PressableScale>
            );
          })}
        </View>

        <View style={{ flex: 1 }} />
        <Button label={t('welcome.getStarted')} variant="accent" size="lg" fullWidth onPress={() => router.push({ pathname: '/sign-up', params: { role } })} />
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 4 }}>
          <Text variant="body" color="inkOnDark2">
            {t('welcome.haveAccount')}
          </Text>
          <PressableScale accessibilityRole="link" onPress={() => router.push('/sign-in')} hitSlop={10}>
            <Text variant="bodyStrong" color="amberOnDark">
              {t('welcome.logIn')}
            </Text>
          </PressableScale>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
