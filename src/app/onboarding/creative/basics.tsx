import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ContactSafeTextField, useContactFilter } from '@/components/app/ContactSafeTextField';
import { LoadingState } from '@/components/app/Screen';
import { Avatar, Button, Chip, Notice, Text, TextField } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { LANGUAGE_OPTIONS, useInvalidateMyCreative, useMyCreative } from '@/features/creative/api';
import { goNext, useWizardMode, WizardScreen } from '@/features/creative/Wizard';
import { errorMessage } from '@/lib/errors';
import { publicUrl, randomName, uploadImage } from '@/lib/storage';
import { must, supabase } from '@/lib/supabase';

export default function Basics() {
  const { t } = useTranslation();
  const mode = useWizardMode();
  const { userId, profile } = useAuth();
  const q = useMyCreative();
  const invalidate = useInvalidateMyCreative();
  const [headline, setHeadline] = useState('');
  const [bio, setBio] = useState('');
  const [years, setYears] = useState('');
  const [langs, setLangs] = useState<string[]>([]);
  const [avatar, setAvatar] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const filter = useContactFilter([headline, bio]);

  useEffect(() => {
    if (!q.data) return;
    const p = q.data.profile;
    setHeadline(p.headline);
    setBio(p.bio);
    setYears(p.years_experience?.toString() ?? '');
    setLangs(p.languages);
  }, [q.data]);
  useEffect(() => setAvatar(profile?.avatar_path ?? null), [profile?.avatar_path]);

  const pickAvatar = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.9 });
    if (res.canceled) return;
    setUploading(true);
    try {
      const path = `${userId}/${randomName()}`;
      await uploadImage('avatars', path, res.assets[0].uri, 600);
      must(await supabase.from('profiles').update({ avatar_path: path }).eq('id', userId!));
      setAvatar(path);
      await invalidate();
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      must(
        await supabase
          .from('creative_profiles')
          .update({ headline: headline.trim(), bio: bio.trim(), years_experience: years ? Number(years) : null, languages: langs })
          .eq('user_id', userId!),
      );
      await invalidate();
      goNext('basics', mode);
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setSaving(false);
    }
  };

  if (q.isLoading) return <LoadingState />;
  const valid = headline.trim().length >= 3 && bio.trim().length >= 20 && !filter.blocked && (!years || (Number(years) >= 0 && Number(years) <= 60));

  return (
    <WizardScreen step="basics" title={t('wizard.basicsTitle')} subtitle={t('wizard.basicsBody')} onSave={save} saving={saving} canSave={valid} error={error}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Avatar name={profile?.full_name ?? ''} id={userId ?? undefined} uri={publicUrl('avatars', avatar)} size={80} />
        <Button label={avatar ? t('wizard.changePhoto') : t('wizard.addPhoto')} variant="secondary" size="sm" loading={uploading} onPress={pickAvatar} />
      </View>
      <View style={{ gap: 12 }}>
        <ContactSafeTextField label={t('wizard.headline')} value={headline} onChangeText={setHeadline} maxLength={80} placeholder={t('wizard.headlinePlaceholder')} />
        <ContactSafeTextField label={t('wizard.bio')} value={bio} onChangeText={setBio} maxLength={1000} maxLengthCounter multiline placeholder={t('wizard.bioPlaceholder')} helper={bio.trim().length < 20 ? t('wizard.bioMin') : undefined} />
        <TextField label={t('wizard.years')} value={years} onChangeText={(v) => setYears(v.replace(/\D/g, '').slice(0, 2))} keyboardType="number-pad" ltr />
      </View>
      <View style={{ gap: 10 }}>
        <Text variant="overline" color="ink3">
          {t('wizard.languages')}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {LANGUAGE_OPTIONS.map((l) => (
            <Chip key={l} label={t(`languages.${l}`)} selected={langs.includes(l)} checkWhenSelected onPress={() => setLangs((x) => (x.includes(l) ? x.filter((y) => y !== l) : [...x, l]))} />
          ))}
        </View>
      </View>
      <Notice tone="amber" title={t('wizard.noContactTitle')} body={t('wizard.noContactBody')} />
    </WizardScreen>
  );
}
