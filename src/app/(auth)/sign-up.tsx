import { zodResolver } from '@hookform/resolvers/zod';
import * as Linking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';

import { Screen } from '@/components/app/Screen';
import { BottomBar, Button, Checkbox, Notice, ScreenHeader, Segmented, Text, TextField } from '@/components/ui';
import { useLanguage } from '@/i18n';
import { errorMessage } from '@/lib/errors';
import { toE164 } from '@/lib/phone';
import { supabase } from '@/lib/supabase';
import type { Role } from '@/lib/types';

const schema = z.object({
  fullName: z.string().trim().min(3).max(80),
  email: z.string().trim().email(),
  password: z.string().min(8),
  phone: z.string().refine((v) => toE164(v) !== null),
  terms: z.literal(true),
});
type Form = z.infer<typeof schema>;

export default function SignUp() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const params = useLocalSearchParams<{ role?: Role }>();
  const [role, setRole] = useState<Role>(params.role === 'creative' ? 'creative' : 'client');
  const [serverError, setServerError] = useState<string | null>(null);
  const [checkEmail, setCheckEmail] = useState(false);

  const { control, handleSubmit, formState } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { fullName: '', email: '', password: '', phone: '', terms: false as unknown as true },
  });

  const submit = handleSubmit(async (v) => {
    setServerError(null);
    const { data, error } = await supabase.auth.signUp({
      email: v.email.trim().toLowerCase(),
      password: v.password,
      // When "Confirm email" is on, the email link opens the app (see SETUP.md).
      options: { emailRedirectTo: Linking.createURL('/'), data: { role, full_name: v.fullName.trim(), phone: toE164(v.phone), locale: language } },
    });
    if (error) {
      setServerError(errorMessage(error, t));
      return;
    }
    if (!data.session) {
      setCheckEmail(true); // email confirmation is on in Supabase
      return;
    }
    router.replace('/');
  });

  const e = formState.errors;

  return (
    <Screen
      header={<ScreenHeader title={t('auth.signUpTitle')} onBack={() => router.back()} />}
      footer={
        <BottomBar>
          <Button label={t('auth.createAccount')} size="lg" fullWidth loading={formState.isSubmitting} onPress={submit} />
        </BottomBar>
      }
    >
      {checkEmail ? <Notice tone="success" title={t('auth.checkEmailTitle')} body={t('auth.checkEmailBody')} /> : null}
      <View style={{ gap: 8 }}>
        <Text variant="overline" color="ink3">
          {t('auth.iAm')}
        </Text>
        <Segmented
          options={[
            { value: 'client', label: t('auth.roleClient') },
            { value: 'creative', label: t('auth.roleCreative') },
          ]}
          value={role}
          onChange={setRole}
        />
      </View>
      <View style={{ gap: 12 }}>
        <Controller control={control} name="fullName" render={({ field }) => (
          <TextField label={t('auth.fullName')} value={field.value} onChangeText={field.onChange} autoComplete="name" textContentType="name" error={e.fullName ? t('auth.errName') : undefined} />
        )} />
        <Controller control={control} name="email" render={({ field }) => (
          <TextField label={t('auth.email')} value={field.value} onChangeText={field.onChange} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" error={e.email ? t('auth.errEmail') : undefined} />
        )} />
        <Controller control={control} name="password" render={({ field }) => (
          <TextField label={t('auth.password')} value={field.value} onChangeText={field.onChange} secureTextEntry autoComplete="new-password" textContentType="newPassword" error={e.password ? t('auth.errPassword') : undefined} helper={t('auth.passwordHint')} />
        )} />
        <Controller control={control} name="phone" render={({ field }) => (
          <TextField label={t('auth.phone')} prefix="+961" ltr value={field.value} onChangeText={field.onChange} keyboardType="phone-pad" placeholder="71 234 567" autoComplete="tel" error={e.phone ? t('auth.errPhone') : undefined} helper={t('auth.phoneHint')} />
        )} />
        <Controller control={control} name="terms" render={({ field }) => (
          <Checkbox checked={!!field.value} onChange={field.onChange} label={t('auth.acceptTerms')} sublabel={e.terms ? t('auth.errTerms') : undefined} />
        )} />
      </View>
      {serverError ? <Notice tone="danger" title={serverError} /> : null}
    </Screen>
  );
}
