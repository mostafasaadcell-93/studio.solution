import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/app/Screen';
import { BottomBar, Button, Notice, ScreenHeader, Text, TextField } from '@/components/ui';
import { errorMessage } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

export default function ForgotPassword() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'loading' | 'sent'>('idle');
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setState('loading');
    setError(null);
    const { error: e } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: Linking.createURL('/reset-password'),
    });
    if (e) {
      setError(errorMessage(e, t));
      setState('idle');
      return;
    }
    setState('sent');
  };

  return (
    <Screen
      header={<ScreenHeader title={t('auth.forgotTitle')} onBack={() => router.back()} />}
      footer={
        <BottomBar>
          <Button label={t('auth.sendLink')} size="lg" fullWidth loading={state === 'loading'} disabled={!email || state === 'sent'} onPress={submit} />
        </BottomBar>
      }
    >
      <Text variant="body" color="ink2">
        {t('auth.forgotBody')}
      </Text>
      <TextField label={t('auth.email')} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
      {state === 'sent' ? <Notice tone="success" title={t('auth.linkSentTitle')} body={t('auth.linkSentBody')} /> : null}
      {error ? <Notice tone="danger" title={error} /> : null}
    </Screen>
  );
}
