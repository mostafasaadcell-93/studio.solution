import { router } from 'expo-router';
import { Hourglass } from 'lucide-react-native';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/app/Screen';
import { Button, Notice, Text } from '@/components/ui';
import { homeRoute, useAuth } from '@/features/auth/AuthProvider';
import { colors } from '@/theme/tokens';

/** "We're reviewing your profile". Pull to refresh checks for approval. */
export default function Submitted() {
  const { t } = useTranslation();
  const { creative, profile, refresh, signOut } = useAuth();
  const status = creative?.verification_status;

  return (
    <Screen
      onRefresh={async () => {
        await refresh();
      }}
    >
      <View style={{ alignItems: 'center', gap: 14, paddingTop: 60 }}>
        <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: colors.amberSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Hourglass size={32} color={colors.amberSoftText} strokeWidth={1.8} />
        </View>
        <Text variant="title" align="center">
          {status === 'approved' ? t('wizard.approvedTitle') : t('wizard.submittedTitle')}
        </Text>
        <Text variant="body" color="ink2" align="center">
          {status === 'approved' ? t('wizard.approvedBody') : t('wizard.submittedBody')}
        </Text>
      </View>
      {status === 'rejected' ? <Notice tone="danger" title={t('wizard.rejectedTitle')} body={creative?.rejection_reason ?? ''} /> : null}
      <View style={{ gap: 10 }}>
        {status === 'approved' ? (
          <Button label={t('common.continue')} size="lg" fullWidth onPress={() => router.replace(homeRoute(profile, creative) as '/today')} />
        ) : (
          <Button label={t('wizard.checkStatus')} size="lg" variant="secondary" fullWidth onPress={() => refresh()} />
        )}
        {status !== 'approved' ? <Button label={t('wizard.editProfile')} variant="ghost" fullWidth onPress={() => router.push({ pathname: '/onboarding/creative/basics', params: { mode: 'edit' } })} /> : null}
        <Button label={t('profile.signOut')} variant="destructive" fullWidth onPress={() => signOut().then(() => router.replace('/welcome'))} />
      </View>
    </Screen>
  );
}
