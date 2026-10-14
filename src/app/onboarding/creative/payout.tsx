import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { LoadingState } from '@/components/app/Screen';
import { Notice, TextField } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { useInvalidateMyCreative, useMyCreative } from '@/features/creative/api';
import { goNext, useWizardMode, WizardScreen } from '@/features/creative/Wizard';
import { errorMessage } from '@/lib/errors';
import { toE164 } from '@/lib/phone';
import { must, supabase } from '@/lib/supabase';

export default function Payout() {
  const { t } = useTranslation();
  const mode = useWizardMode();
  const { userId } = useAuth();
  const q = useMyCreative();
  const invalidate = useInvalidateMyCreative();
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const p = q.data?.whishPhone ?? q.data?.phone;
    if (p) setPhone(p.replace(/^\+961/, ''));
  }, [q.data]);

  const e164 = toE164(phone);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      must(await supabase.from('private_contacts').upsert({ user_id: userId!, whish_phone_e164: e164 }));
      await invalidate();
      goNext('payout', mode);
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setSaving(false);
    }
  };

  if (q.isLoading) return <LoadingState />;

  return (
    <WizardScreen step="payout" title={t('wizard.payoutTitle')} subtitle={t('wizard.payoutBody')} onSave={save} saving={saving} canSave={!!e164} error={error}>
      <TextField label={t('wizard.whishNumber')} prefix="+961" ltr value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="71 234 567" error={phone && !e164 ? t('auth.errPhone') : undefined} />
      <Notice tone="info" title={t('wizard.payoutHowTitle')} body={t('wizard.payoutHowBody')} />
    </WizardScreen>
  );
}
