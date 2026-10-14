import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/app/Screen';
import { Notice, ScreenHeader, Text } from '@/components/ui';
import { LEGAL } from '@/features/legal/content';
import { useLanguage } from '@/i18n';

/** Terms, Privacy, How it works. DRAFT text — have a Lebanese lawyer review before launch. */
export default function LegalDoc() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { doc } = useLocalSearchParams<{ doc: keyof typeof LEGAL }>();
  const content = LEGAL[doc]?.[language] ?? LEGAL[doc]?.en;
  return (
    <Screen header={<ScreenHeader title={content?.title ?? ''} onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} />}>
      {doc !== 'how-it-works' ? <Notice tone="warning" title={t('legal.draft')} /> : null}
      {(content?.sections ?? []).map((s) => (
        <View key={s.h} style={{ gap: 6 }}>
          <Text variant="heading">{s.h}</Text>
          <Text variant="body" color="ink2">{s.p}</Text>
        </View>
      ))}
    </Screen>
  );
}
