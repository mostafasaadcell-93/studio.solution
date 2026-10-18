import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { Camera, CheckCircle2, IdCard, ScanFace } from 'lucide-react-native';
import { useState } from 'react';
import { Image, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { LoadingState } from '@/components/app/Screen';
import { Button, Card, Notice, Text } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { useInvalidateMyCreative, useMyCreative } from '@/features/creative/api';
import { useWizardMode, WizardScreen } from '@/features/creative/Wizard';
import { errorMessage } from '@/lib/errors';
import { randomName, uploadImage, useSignedUrl } from '@/lib/storage';
import { must, rpc, supabase } from '@/lib/supabase';
import { colors } from '@/theme/tokens';

type Kind = 'id_front' | 'id_back' | 'selfie';
const KINDS: { kind: Kind; icon: typeof IdCard }[] = [
  { kind: 'id_front', icon: IdCard },
  { kind: 'id_back', icon: IdCard },
  { kind: 'selfie', icon: ScanFace },
];

export default function Verify() {
  const { t } = useTranslation();
  const mode = useWizardMode();
  const { userId, refresh } = useAuth();
  const q = useMyCreative();
  const invalidate = useInvalidateMyCreative();
  const [busy, setBusy] = useState<Kind | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState<string[]>([]);
  const docs = q.data?.documents ?? [];

  const capture = async (kind: Kind, source: 'camera' | 'library') => {
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.85, cameraType: kind === 'selfie' ? ImagePicker.CameraType.front : ImagePicker.CameraType.back };
    let res: ImagePicker.ImagePickerResult;
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return capture(kind, 'library');
      res = await ImagePicker.launchCameraAsync(opts);
    } else {
      res = await ImagePicker.launchImageLibraryAsync(opts);
    }
    if (res.canceled) return;
    setBusy(kind);
    setError(null);
    try {
      const path = `${userId}/${kind}-${randomName()}`;
      await uploadImage('verification', path, res.assets[0].uri, 1600);
      const old = docs.filter((d) => d.kind === kind);
      // Approved creatives keep their old documents (admins re-check the new one).
      if (old.length && q.data?.profile.verification_status !== 'approved') {
        await supabase.from('verification_documents').delete().in('id', old.map((d) => d.id));
        await supabase.storage.from('verification').remove(old.map((d) => d.storage_path));
      }
      must(await supabase.from('verification_documents').insert({ creative_id: userId!, kind, storage_path: path }));
      await invalidate();
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setBusy(null);
    }
  };

  const submit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await rpc<{ ok: boolean; missing: string[] }>('submit_for_review');
      if (!res.ok) {
        setMissing(res.missing);
        return;
      }
      await invalidate();
      await refresh();
      router.replace('/onboarding/creative/submitted');
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setSubmitting(false);
    }
  };

  if (q.isLoading) return <LoadingState />;
  const allDocs = KINDS.every((k) => docs.some((d) => d.kind === k.kind));

  return (
    <WizardScreen
      step="verify"
      title={t('wizard.verifyTitle')}
      subtitle={t('wizard.verifyBody')}
      onSave={mode === 'edit' ? () => router.back() : submit}
      saving={submitting}
      canSave={allDocs}
      error={error}
      saveLabel={mode === 'edit' ? t('common.done') : t('wizard.submit')}
    >
      {KINDS.map(({ kind, icon: Icon }) => {
        const doc = docs.find((d) => d.kind === kind);
        return (
          <Card key={kind} style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: doc ? colors.successSoft : colors.sand, alignItems: 'center', justifyContent: 'center' }}>
                {doc ? <CheckCircle2 size={22} color={colors.success} /> : <Icon size={22} color={colors.ink2} />}
              </View>
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong">{t(`wizard.doc_${kind}`)}</Text>
                <Text variant="caption" color="ink2">
                  {doc ? t('wizard.docUploaded') : t(`wizard.doc_${kind}_hint`)}
                </Text>
              </View>
              {doc ? <DocThumb path={doc.storage_path} /> : null}
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button label={t('wizard.takePhoto')} icon={Camera} size="sm" variant="secondary" loading={busy === kind} onPress={() => capture(kind, 'camera')} />
              <Button label={t('wizard.fromLibrary')} size="sm" variant="ghost" disabled={busy === kind} onPress={() => capture(kind, 'library')} />
            </View>
          </Card>
        );
      })}
      <Notice tone="info" title={t('wizard.privateDocsTitle')} body={t('wizard.privateDocsBody')} />
      {missing.length ? (
        <Notice tone="warning" title={t('wizard.missingTitle')} body={missing.map((m) => t(`wizard.missing_${m.split(':')[0]}`)).join(' · ')} />
      ) : null}
    </WizardScreen>
  );
}

function DocThumb({ path }: { path: string }) {
  const url = useSignedUrl('verification', path);
  if (!url.data) return null;
  return <Image source={{ uri: url.data }} style={{ width: 44, height: 44, borderRadius: 10 }} />;
}
