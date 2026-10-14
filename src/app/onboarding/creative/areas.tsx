import { MapPin } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { LoadingState } from '@/components/app/Screen';
import { Card, Chip, Divider, SelectField, Switch, Text } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { useInvalidateMyCreative, useMyCreative } from '@/features/creative/api';
import { goNext, useWizardMode, WizardScreen } from '@/features/creative/Wizard';
import { useAreaPicker } from '@/features/location/useAreaPicker';
import { useReference } from '@/features/reference/hooks';
import { errorMessage } from '@/lib/errors';
import { must, supabase } from '@/lib/supabase';

export default function Areas() {
  const { t } = useTranslation();
  const mode = useWizardMode();
  const { userId } = useAuth();
  const q = useMyCreative();
  const ref = useReference();
  const invalidate = useInvalidateMyCreative();
  const [baseCity, setBaseCity] = useState<string | null>(null);
  const [govs, setGovs] = useState<string[]>([]);
  const [travels, setTravels] = useState(false);
  const [oneJob, setOneJob] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = useAreaPicker('creative-base', (p) => {
    if (!p.cityId || !p.governorateId) return;
    setBaseCity(p.cityId);
    setGovs((g) => (g.includes(p.governorateId!) ? g : [...g, p.governorateId!]));
  });

  useEffect(() => {
    if (!q.data) return;
    setBaseCity(q.data.profile.base_city_id);
    setGovs(q.data.profile.service_governorate_ids);
    setTravels(q.data.profile.travels);
    setOneJob(q.data.profile.one_job_per_day);
  }, [q.data]);

  const hasOnSite = (q.data?.categories ?? []).some((c) => ref.category(c)?.work_mode === 'on_site');

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      must(
        await supabase
          .from('creative_profiles')
          .update({ base_city_id: baseCity, service_governorate_ids: govs, travels, one_job_per_day: oneJob })
          .eq('user_id', userId!),
      );
      await invalidate();
      goNext('areas', mode);
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setSaving(false);
    }
  };

  if (q.isLoading || ref.isLoading) return <LoadingState />;
  const baseGov = ref.city(baseCity)?.governorate_id;

  return (
    <WizardScreen step="areas" title={t('wizard.areasTitle')} subtitle={t('wizard.areasBody')} onSave={save} saving={saving} canSave={!!baseCity && govs.length > 0} error={error}>
      <SelectField
        label={t('wizard.baseCity')}
        icon={MapPin}
        value={baseCity ? `${ref.cityName(baseCity)}, ${ref.governorateName(baseGov)}` : undefined}
        placeholder={t('location.choose')}
        onPress={() => open({ gov: baseGov, city: baseCity, requireCity: true, title: 'base' })}
      />
      <View style={{ gap: 10 }}>
        <Text variant="overline" color="ink3">
          {t('wizard.servedGovernorates')}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {(ref.ref?.governorates ?? []).map((g) => (
            <Chip
              key={g.id}
              label={ref.name(g)}
              selected={govs.includes(g.id)}
              checkWhenSelected
              onPress={() => setGovs((s) => (s.includes(g.id) ? s.filter((x) => x !== g.id) : [...s, g.id]))}
            />
          ))}
        </View>
      </View>
      <Card style={{ gap: 4 }}>
        <ToggleRow title={t('wizard.travels')} body={t('wizard.travelsBody')} value={travels} onChange={setTravels} />
        {hasOnSite ? (
          <>
            <Divider />
            <ToggleRow title={t('wizard.oneJob')} body={t('wizard.oneJobBody')} value={oneJob} onChange={setOneJob} />
          </>
        ) : null}
      </Card>
    </WizardScreen>
  );
}

function ToggleRow({ title, body, value, onChange }: { title: string; body: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong">{title}</Text>
        <Text variant="caption" color="ink2">
          {body}
        </Text>
      </View>
      <Switch value={value} onChange={onChange} accessibilityLabel={title} />
    </View>
  );
}
