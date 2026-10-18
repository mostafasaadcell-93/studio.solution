import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { forwardRef, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Chip, Sheet, TextField, useToast } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { errorMessage } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

type Reason = 'contact_in_photos' | 'fake_profile' | 'inappropriate' | 'other';

/** Report a user to the admins (profile "Report" link and chat menu). Admin sees it in Moderation. */
export const ReportSheet = forwardRef<BottomSheetModal, { targetUserId: string; reasons?: Reason[]; context?: string; title?: string }>(function ReportSheet(
  { targetUserId, reasons = ['contact_in_photos', 'fake_profile', 'inappropriate', 'other'], context, title },
  ref,
) {
  const { t } = useTranslation();
  const toast = useToast();
  const { userId } = useAuth();
  const [reason, setReason] = useState<Reason>(reasons[0]);
  const [details, setDetails] = useState('');
  const [sending, setSending] = useState(false);
  const close = () => (ref && 'current' in ref ? ref.current?.dismiss() : undefined);
  return (
    <Sheet ref={ref} title={title ?? t('profile.report')}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {reasons.map((r) => (
          <Chip key={r} compact label={t(`report.${r}`)} selected={reason === r} onPress={() => setReason(r)} />
        ))}
      </View>
      <TextField label={t('report.details')} value={details} onChangeText={setDetails} multiline maxLength={500} />
      <Button
        label={t('report.send')}
        fullWidth
        loading={sending}
        onPress={async () => {
          setSending(true);
          const text = [context, details.trim()].filter(Boolean).join(' · ').slice(0, 500);
          const { error } = await supabase.from('reports').insert({ reporter_id: userId!, target_user_id: targetUserId, reason, details: text });
          setSending(false);
          close();
          setDetails('');
          toast.show(error ? errorMessage(error, t) : t('report.thanks'));
        }}
      />
    </Sheet>
  );
});
