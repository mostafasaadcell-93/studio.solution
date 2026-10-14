import { Check } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { CategoryIcon } from '@/components/app/CategoryIcon';
import { LoadingState } from '@/components/app/Screen';
import { PressableScale, Text } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { useInvalidateMyCreative, useMyCreative } from '@/features/creative/api';
import { goNext, useWizardMode, WizardScreen } from '@/features/creative/Wizard';
import { useReference } from '@/features/reference/hooks';
import { errorMessage } from '@/lib/errors';
import { must, supabase } from '@/lib/supabase';
import { colors } from '@/theme/tokens';

export default function Categories() {
  const { t } = useTranslation();
  const mode = useWizardMode();
  const { userId } = useAuth();
  const q = useMyCreative();
  const ref = useReference();
  const invalidate = useInvalidateMyCreative();
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (q.data) setSelected(q.data.categories);
  }, [q.data]);

  const toggle = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= 3 ? s : [...s, id]));

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const current = q.data?.categories ?? [];
      const removed = current.filter((c) => !selected.includes(c));
      const added = selected.filter((c) => !current.includes(c));
      if (removed.length) must(await supabase.from('creative_categories').delete().eq('creative_id', userId!).in('category_id', removed));
      for (const [i, c] of added.entries()) {
        must(await supabase.from('creative_categories').insert({ creative_id: userId!, category_id: c, sort: current.length + i }));
      }
      await invalidate();
      goNext('categories', mode);
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setSaving(false);
    }
  };

  if (q.isLoading || ref.isLoading) return <LoadingState />;

  return (
    <WizardScreen step="categories" title={t('wizard.categoriesTitle')} subtitle={t('wizard.categoriesBody')} onSave={save} saving={saving} canSave={selected.length > 0} error={error} footerNote={t('wizard.selectedOf', { n: selected.length })}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {(ref.ref?.categories ?? []).map((c) => {
          const sel = selected.includes(c.id);
          const full = !sel && selected.length >= 3;
          return (
            <PressableScale
              key={c.id}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: sel, disabled: full }}
              onPress={() => toggle(c.id)}
              style={{
                width: '48%',
                flexGrow: 1,
                padding: 14,
                gap: 10,
                borderRadius: 18,
                backgroundColor: colors.surface,
                borderWidth: sel ? 1.5 : 1,
                borderColor: sel ? colors.ink : colors.line,
                opacity: full ? 0.5 : 1,
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <CategoryIcon name={c.icon} />
                {sel ? (
                  <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' }}>
                    <Check size={14} color={colors.surface} strokeWidth={2.6} />
                  </View>
                ) : null}
              </View>
              <View>
                <Text variant="bodyStrong">{ref.name(c)}</Text>
                <Text variant="caption" color="ink2">
                  {t(`workMode.${c.work_mode}`)}
                </Text>
              </View>
            </PressableScale>
          );
        })}
      </View>
    </WizardScreen>
  );
}
