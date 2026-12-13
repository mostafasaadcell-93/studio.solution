import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/app/Screen';
import { BottomBar, Button, Notice, PressableScale, ScreenHeader, Text, TextField } from '@/components/ui';
import { errorMessage } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

export default function SignIn() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setLoading(true);
    setError(null);
    const { data, error: e } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (e) {
      setLoading(false);
      return setError(errorMessage(e, t));
    }
    const { data: p } = await supabase.from('profiles').select('status').eq('id', data.user.id).maybeSingle();
    setLoading(false);
    if (p?.status === 'deleted' || p?.status === 'banned') {
      await supabase.auth.signOut();
      return setError(t('errors.ACCOUNT_CLOSED'));
    }
    router.replace('/');
  };

  return (
    <Screen
      header={<ScreenHeader title={t('auth.signInTitle')} onBack={() => (router.canGoBack() ? router.back() : router.replace('/welcome'))} />}
      footer={
        <BottomBar>
          <Button label={t('auth.signIn')} size="lg" fullWidth loading={loading} disabled={!email || !password} onPress={submit} />
        </BottomBar>
      }
    >
      <Text variant="title">{t('auth.welcomeBack')}</Text>
      <View style={{ gap: 12 }}>
        <TextField label={t('auth.email')} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
        <TextField label={t('auth.password')} value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" textContentType="password" onSubmitEditing={submit} />
        <PressableScale accessibilityRole="link" onPress={() => router.push('/forgot-password')} style={{ alignSelf: 'flex-end' }} hitSlop={10}>
          <Text variant="label" color="amberText">
            {t('auth.forgot')}
          </Text>
        </PressableScale>
      </View>
      {error ? <Notice tone="danger" title={error} /> : null}
    </Screen>
  );
}
