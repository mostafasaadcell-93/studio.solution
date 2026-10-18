import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { LoadingState, Screen } from '@/components/app/Screen';
import { BottomBar, Button, Notice, ScreenHeader, Text, TextField } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { errorMessage } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

/** Target of the password-reset email link: sets a new password. */
export default function ResetPassword() {
  const { t } = useTranslation();
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { expired } = useLocalSearchParams<{ expired?: string }>();
  const { session, loading: authLoading } = useAuth();
  // On phones the app signs in from the link a moment after this screen opens.
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setWaited(true), 4000);
    return () => clearTimeout(id);
  }, []);

  if (!expired && !session && (authLoading || !waited)) {
    return (
      <Screen header={<ScreenHeader title={t('auth.newPasswordTitle')} />}>
        <Text variant="body" color="ink2">{t('auth.checkingLink')}</Text>
        <LoadingState rows={1} />
      </Screen>
    );
  }

  // The email link signs the user in for this one step. No session = the link was used or expired.
  if (expired || (!authLoading && !session)) {
    return (
      <Screen header={<ScreenHeader title={t('auth.newPasswordTitle')} onBack={() => router.replace('/sign-in')} />}>
        <Notice tone="warning" title={t('auth.linkExpiredTitle')} body={t('auth.linkExpiredBody')} />
        <Button label={t('auth.newLink')} fullWidth onPress={() => router.replace('/forgot-password')} />
      </Screen>
    );
  }

  const submit = async () => {
    setLoading(true);
    const { error: e } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (e) return setError(errorMessage(e, t));
    router.replace('/');
  };

  return (
    <Screen
      header={<ScreenHeader title={t('auth.newPasswordTitle')} />}
      footer={
        <BottomBar>
          <Button label={t('common.save')} size="lg" fullWidth loading={loading} disabled={password.length < 8} onPress={submit} />
        </BottomBar>
      }
    >
      <TextField label={t('auth.newPassword')} value={password} onChangeText={setPassword} secureTextEntry helper={t('auth.passwordHint')} />
      {error ? <Notice tone="danger" title={error} /> : null}
    </Screen>
  );
}
