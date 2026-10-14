import { router } from 'expo-router';
import { ChevronRight, FileText, Globe, LogOut, Trash2, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Platform, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Card, DirectionalIcon, Divider, Notice, PressableScale, Segmented, Text } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { useLanguage } from '@/i18n';
import { errorMessage } from '@/lib/errors';
import { rpc, supabase } from '@/lib/supabase';
import { colors } from '@/theme/tokens';

export function MenuRow({ icon: Icon, label, onPress, danger, value }: { icon: LucideIcon; label: string; onPress: () => void; danger?: boolean; value?: string }) {
  return (
    <PressableScale accessibilityRole="button" onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 }}>
      <Icon size={20} color={danger ? colors.danger : colors.ink2} strokeWidth={1.8} />
      <Text variant="bodyStrong" color={danger ? 'danger' : 'ink'} style={{ flex: 1 }}>{label}</Text>
      {value ? <Text variant="caption" color="ink2">{value}</Text> : null}
      {!danger ? <DirectionalIcon icon={ChevronRight} size={18} color={colors.ink3} /> : null}
    </PressableScale>
  );
}

/** Language, legal, sign out, delete account — shared by client and creative profile screens. */
export function AccountSections() {
  const { t } = useTranslation();
  const { language, setLanguage } = useLanguage();
  const { signOut } = useAuth();
  const [error, setError] = useState<string | null>(null);

  const doDelete = async () => {
    try {
      await rpc('delete_my_account');
      await supabase.auth.signOut();
      router.replace('/welcome');
    } catch (e) {
      setError(errorMessage(e, t));
    }
  };

  const confirmDelete = () => {
    if (Platform.OS === 'web') {
      // eslint-disable-next-line no-alert
      if (window.confirm(t('account.deleteConfirm'))) doDelete();
      return;
    }
    Alert.alert(t('account.delete'), t('account.deleteConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('account.deleteYes'), style: 'destructive', onPress: doDelete },
    ]);
  };

  return (
    <View style={{ gap: 14 }}>
      <Card style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Globe size={20} color={colors.ink2} />
          <Text variant="bodyStrong" style={{ flex: 1 }}>{t('dev.language')}</Text>
        </View>
        <Segmented options={[{ value: 'en', label: 'English' }, { value: 'ar', label: 'العربية' }]} value={language} onChange={(v) => setLanguage(v)} />
      </Card>
      <Card padded={false}>
        <MenuRow icon={FileText} label={t('account.terms')} onPress={() => router.push('/legal/terms')} />
        <Divider />
        <MenuRow icon={FileText} label={t('account.privacy')} onPress={() => router.push('/legal/privacy')} />
      </Card>
      <Card padded={false}>
        <MenuRow icon={LogOut} label={t('profile.signOut')} onPress={() => signOut().then(() => router.replace('/welcome'))} />
        <Divider />
        <MenuRow icon={Trash2} danger label={t('account.delete')} onPress={confirmDelete} />
      </Card>
      {error ? <Notice tone="danger" title={error} /> : null}
    </View>
  );
}
