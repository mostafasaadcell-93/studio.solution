import { router } from 'expo-router';
import { MapPin } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/app/Screen';
import { BottomBar, Button, Notice, SelectField, Text } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { useAreaPicker } from '@/features/location/useAreaPicker';
import { useReference } from '@/features/reference/hooks';
import { errorMessage } from '@/lib/errors';
import { rpc } from '@/lib/supabase';

/** Client onboarding: pick your area, then go to Home. */
export default function ClientOnboarding() {
  const { t } = useTranslation();
  const { profile, refresh } = useAuth();
  const ref = useReference();
  const [area, setArea] = useState<{ gov: string; city: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = useAreaPicker('onboarding-client', (p) => p.governorateId && p.cityId && setArea({ gov: p.governorateId, city: p.cityId }));

  const save = async () => {
    if (!area) return;
    setSaving(true);
    setError(null);
    try {
      await rpc('finish_client_onboarding', { p_governorate: area.gov, p_city: area.city });
      await refresh();
      router.replace('/home');
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen
      footer={
        <BottomBar>
          <Button label={t('common.continue')} size="lg" fullWidth disabled={!area} loading={saving} onPress={save} />
        </BottomBar>
      }
    >
      <View style={{ gap: 10, paddingTop: 24 }}>
        <Text variant="title">{t('onboarding.clientTitle', { name: profile?.full_name.split(' ')[0] ?? '' })}</Text>
        <Text variant="body" color="ink2">
          {t('onboarding.clientBody')}
        </Text>
      </View>
      <SelectField
        label={t('onboarding.yourArea')}
        icon={MapPin}
        value={area ? `${ref.cityName(area.city)}, ${ref.governorateName(area.gov)}` : undefined}
        placeholder={t('location.choose')}
        onPress={() => open({ gov: area?.gov, city: area?.city, requireCity: true, title: 'area' })}
      />
      {error ? <Notice tone="danger" title={error} /> : null}
    </Screen>
  );
}
