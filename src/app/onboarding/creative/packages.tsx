import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { Pencil, Plus, Trash2 } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ContactSafeTextField, useContactFilter } from '@/components/app/ContactSafeTextField';
import { LoadingState } from '@/components/app/Screen';
import { Button, Card, Divider, IconButton, Notice, Sheet, Stepper, Text, TextField } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { useInvalidateMyCreative, useMyCreative } from '@/features/creative/api';
import { goNext, useWizardMode, WizardScreen } from '@/features/creative/Wizard';
import { useReference } from '@/features/reference/hooks';
import { errorMessage } from '@/lib/errors';
import { formatUsd } from '@/lib/money';
import { must, supabase } from '@/lib/supabase';
import type { Package } from '@/lib/types';

type Draft = { id?: string; category_id: string; title: string; description: string; price: string; hours: number; deliverables: string };

export default function Packages() {
  const { t } = useTranslation();
  const mode = useWizardMode();
  const { userId } = useAuth();
  const q = useMyCreative();
  const ref = useReference();
  const invalidate = useInvalidateMyCreative();
  const sheet = useRef<BottomSheetModal>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const filter = useContactFilter(draft ? [draft.title, draft.description, ...draft.deliverables.split('\n')] : []);

  const cats = q.data?.categories ?? [];
  const pkgs = q.data?.packages ?? [];
  const missing = cats.filter((c) => !pkgs.some((p) => p.category_id === c && p.is_active));

  const edit = (category: string, p?: Package) => {
    setError(null);
    setDraft({
      id: p?.id,
      category_id: category,
      title: p?.title ?? '',
      description: p?.description ?? '',
      price: p ? String(Number(p.price_usd)) : '',
      hours: p?.hours ?? 6,
      deliverables: (p?.deliverables ?? []).join('\n'),
    });
    sheet.current?.present();
  };

  const saveDraft = async () => {
    if (!draft) return;
    setSaving(true);
    setError(null);
    try {
      const onSite = ref.category(draft.category_id)?.work_mode === 'on_site';
      const row = {
        creative_id: userId!,
        category_id: draft.category_id,
        title: draft.title.trim(),
        description: draft.description.trim(),
        price_usd: Number(draft.price),
        hours: onSite ? draft.hours : null,
        deliverables: draft.deliverables.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 10),
      };
      if (draft.id) must(await supabase.from('packages').update(row).eq('id', draft.id));
      else must(await supabase.from('packages').insert({ ...row, sort: pkgs.length }));
      await invalidate();
      sheet.current?.dismiss();
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (p: Package) => {
    await supabase.from('packages').delete().eq('id', p.id);
    await invalidate();
  };

  if (q.isLoading || ref.isLoading) return <LoadingState />;
  const price = Number(draft?.price);
  const draftValid = !!draft && draft.title.trim().length >= 2 && price >= 10 && price <= 100000 && !filter.blocked;

  return (
    <WizardScreen step="packages" title={t('wizard.packagesTitle')} subtitle={t('wizard.packagesBody')} onSave={() => goNext('packages', mode)} canSave={cats.length > 0 && missing.length === 0}>
      {cats.length === 0 ? <Notice tone="warning" title={t('wizard.pickCategoriesFirst')} /> : null}
      {cats.map((c) => {
        const list = pkgs.filter((p) => p.category_id === c);
        return (
          <View key={c} style={{ gap: 10 }}>
            <Text variant="heading">{ref.categoryName(c)}</Text>
            {list.length ? (
              <Card padded={false}>
                {list.map((p, i) => (
                  <View key={p.id}>
                    {i > 0 ? <Divider /> : null}
                    <View style={{ flexDirection: 'row', alignItems: 'center', padding: 14, gap: 10 }}>
                      <View style={{ flex: 1 }}>
                        <Text variant="bodyStrong">{p.title}</Text>
                        <Text variant="caption" color="ink2" numberOfLines={2}>
                          {[p.hours ? t('common.hours', { count: p.hours }) : null, p.description].filter(Boolean).join(' · ')}
                        </Text>
                      </View>
                      <Text variant="bodyStrong" ltr>
                        {formatUsd(p.price_usd)}
                      </Text>
                      <IconButton icon={Pencil} size={38} accessibilityLabel={t('common.edit')} onPress={() => edit(c, p)} />
                      <IconButton icon={Trash2} size={38} accessibilityLabel={t('common.delete')} onPress={() => remove(p)} />
                    </View>
                  </View>
                ))}
              </Card>
            ) : (
              <Notice tone="warning" title={t('wizard.needPackage')} />
            )}
            <Button label={t('wizard.addPackage')} icon={Plus} variant="secondary" size="sm" onPress={() => edit(c)} />
          </View>
        );
      })}

      <Sheet ref={sheet} title={draft?.id ? t('wizard.editPackage') : t('wizard.newPackage')}>
        {draft ? (
          <View style={{ gap: 12 }}>
            <Text variant="caption" color="ink2">
              {ref.categoryName(draft.category_id)}
            </Text>
            <ContactSafeTextField label={t('wizard.packageTitle')} value={draft.title} onChangeText={(v) => setDraft({ ...draft, title: v })} maxLength={60} placeholder={t('wizard.packageTitlePlaceholder')} />
            <ContactSafeTextField label={t('wizard.packageDescription')} value={draft.description} onChangeText={(v) => setDraft({ ...draft, description: v })} maxLength={300} multiline />
            <TextField label={t('wizard.price')} prefix="$" ltr keyboardType="number-pad" value={draft.price} onChangeText={(v) => setDraft({ ...draft, price: v.replace(/\D/g, '').slice(0, 6) })} />
            {ref.category(draft.category_id)?.work_mode === 'on_site' ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text variant="bodyStrong">{t('wizard.hours')}</Text>
                <Stepper value={draft.hours} onChange={(h) => setDraft({ ...draft, hours: h })} min={1} max={24} format={(v) => t('common.hours', { count: v })} />
              </View>
            ) : null}
            <ContactSafeTextField label={t('wizard.deliverables')} value={draft.deliverables} onChangeText={(v) => setDraft({ ...draft, deliverables: v })} multiline helper={t('wizard.deliverablesHint')} />
            {error ? <Notice tone="danger" title={error} /> : null}
            <Button label={t('common.save')} fullWidth size="lg" loading={saving} disabled={!draftValid} onPress={saveDraft} />
          </View>
        ) : null}
      </Sheet>
    </WizardScreen>
  );
}
