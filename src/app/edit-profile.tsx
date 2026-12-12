import { router, type Href } from 'expo-router';
import { Briefcase, Eye, Image as ImageIcon, LayoutGrid, MapPin, Package, ShieldCheck, Star, User, Wallet } from 'lucide-react-native';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/app/Screen';
import { Card, Divider, Notice, ScreenHeader, Text } from '@/components/ui';
import { AccountSections, MenuRow } from '@/features/account/AccountSections';
import { useAuth } from '@/features/auth/AuthProvider';
import { colors } from '@/theme/tokens';

/** Creative: edit every onboarding section (reuses the wizard steps in edit mode). */
export default function EditProfile() {
  const { t } = useTranslation();
  const { userId, creative, profile } = useAuth();
  const go = (step: string) => router.push({ pathname: `/onboarding/creative/${step}` as '/onboarding/creative/basics', params: { mode: 'edit' } });
  return (
    <Screen header={<ScreenHeader title={t('wizard.editProfile')} onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} />}>
      {profile && profile.strikes > 0 ? <Notice tone="warning" title={t('account.strikes', { count: profile.strikes })} body={t('account.strikesBody')} /> : null}
      <Card padded={false}>
        <MenuRow icon={Eye} label={t('account.viewPublic')} onPress={() => router.push(`/creative/${userId}` as Href)} />
        <Divider />
        <MenuRow icon={Star} label={t('account.myReviews')} onPress={() => router.push(`/creative/${userId}?tab=reviews` as Href)} />
      </Card>
      <Card padded={false}>
        <MenuRow icon={User} label={t('wizard.basicsTitle')} onPress={() => go('basics')} />
        <Divider />
        <MenuRow icon={LayoutGrid} label={t('wizard.categoriesAndSpecialties')} onPress={() => go('categories')} />
        <Divider />
        <MenuRow icon={MapPin} label={t('wizard.areasTitle')} onPress={() => go('areas')} />
        <Divider />
        <MenuRow icon={ImageIcon} label={t('wizard.portfolioTitle')} onPress={() => go('portfolio')} />
        <Divider />
        <MenuRow icon={Package} label={t('wizard.packagesTitle')} onPress={() => go('packages')} />
        <Divider />
        <MenuRow icon={Wallet} label={t('wizard.payoutTitle')} onPress={() => go('payout')} />
        <Divider />
        <MenuRow icon={ShieldCheck} label={t('wizard.verifyTitle')} onPress={() => go('verify')} />
      </Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Briefcase size={16} color={colors.ink3} />
        <Text variant="caption" color="ink2">{t(`account.verification_${creative?.verification_status ?? 'draft'}`)}</Text>
      </View>
      <AccountSections />
    </Screen>
  );
}
