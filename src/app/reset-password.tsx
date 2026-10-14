import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/app/Screen';
import { BottomBar, Button, Notice, ScreenHeader, TextField } from '@/components/ui';
import { errorMessage } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

/** Target of the password-reset email link: sets a new password. */
export default function ResetPassword() {
  const { t } = useTranslation();
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
