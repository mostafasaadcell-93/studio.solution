import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Chip, Notice, Text, TextField } from '@/components/ui';
import { errorMessage } from '@/lib/errors';
import { formatUsd } from '@/lib/money';

/** Admin: choose how much of the held money goes back to the client (the rest to the creative minus commission). */
export function SplitForm({ held, label, onSubmit, commissionRate }: { held: number; label: string; onSubmit: (clientRefund: number, note: string) => Promise<unknown>; commissionRate?: number }) {
  const { t } = useTranslation();
  const [refund, setRefund] = useState(String(held));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const r = Number(refund);
  const valid = refund !== '' && r >= 0 && r <= held && note.trim().length > 0;
  const creativePart = held - (Number.isFinite(r) ? r : 0);
  const fee = commissionRate !== undefined ? Math.round(creativePart * commissionRate * 100) / 100 : null;

  return (
    <View style={{ gap: 10 }}>
      <Text variant="bodyStrong">{label}</Text>
      <Text variant="caption" color="ink2">{t('admin.heldNow', { amount: formatUsd(held) })}</Text>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {[1, 0.5, 0].map((f) => (
          <Chip key={f} compact label={f === 1 ? t('admin.fullRefund') : f === 0 ? t('admin.fullRelease') : '50 / 50'} selected={r === Math.round(held * f * 100) / 100} onPress={() => setRefund(String(Math.round(held * f * 100) / 100))} />
        ))}
      </View>
      <TextField label={t('admin.clientRefund')} prefix="$" ltr value={refund} onChangeText={(v) => setRefund(v.replace(/[^\d.]/g, ''))} keyboardType="decimal-pad" />
      <Text variant="caption" color="ink2">
        {fee !== null ? t('admin.splitPreview', { creative: formatUsd(creativePart - fee), fee: formatUsd(fee) }) : t('admin.splitPreviewSimple', { creative: formatUsd(creativePart) })}
      </Text>
      <TextField label={t('admin.note')} value={note} onChangeText={setNote} multiline />
      {error ? <Notice tone="danger" title={error} /> : null}
      <Button
        label={t('common.confirm')}
        loading={busy}
        disabled={!valid}
        onPress={async () => {
          setBusy(true);
          setError(null);
          try {
            await onSubmit(r, note.trim());
          } catch (e) {
            setError(errorMessage(e, t));
          } finally {
            setBusy(false);
          }
        }}
      />
    </View>
  );
}
