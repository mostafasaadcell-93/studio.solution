import * as ImagePicker from 'expo-image-picker';
import { ArrowDown, ArrowUp, ImagePlus, ImageUp, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Photo } from '@/components/app/bits';
import { ContactSafeTextField, useContactFilter } from '@/components/app/ContactSafeTextField';
import { LoadingState } from '@/components/app/Screen';
import { Button, Card, IconButton, Notice, PressableScale, Text } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { MIN_PORTFOLIO, useInvalidateMyCreative, useMyCreative } from '@/features/creative/api';
import { goNext, useWizardMode, WizardScreen } from '@/features/creative/Wizard';
import { errorMessage } from '@/lib/errors';
import { randomName, uploadImage } from '@/lib/storage';
import { must, supabase } from '@/lib/supabase';
import type { PortfolioItem } from '@/lib/types';
import { colors } from '@/theme/tokens';

export default function Portfolio() {
  const { t } = useTranslation();
  const mode = useWizardMode();
  const { userId } = useAuth();
  const q = useMyCreative();
  const invalidate = useInvalidateMyCreative();
  const [uploading, setUploading] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const items = q.data?.portfolio ?? [];

  const add = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 20, quality: 0.9 });
    if (res.canceled) return;
    setError(null);
    setUploading({ done: 0, total: res.assets.length });
    try {
      let sort = items.length;
      for (const [i, a] of res.assets.entries()) {
        const path = `${userId}/${randomName()}`;
        const up = await uploadImage('portfolio', path, a.uri);
        must(await supabase.from('portfolio_items').insert({ creative_id: userId!, storage_path: up.path, width: up.width, height: up.height, sort: sort++ }));
        setUploading({ done: i + 1, total: res.assets.length });
      }
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setUploading(null);
      await invalidate();
    }
  };

  /** Writes the new order for every photo (sort = position), so sorts stay unique. */
  const reorder = async (next: PortfolioItem[]) => {
    try {
      await Promise.all(next.map((it, i) => (it.sort === i ? null : supabase.from('portfolio_items').update({ sort: i }).eq('id', it.id).then(must))));
    } catch (e) {
      setError(errorMessage(e, t));
    }
    await invalidate();
  };
  const move = (index: number, dir: -1 | 1) => {
    const j = index + dir;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[index], next[j]] = [next[j], next[index]];
    return reorder(next);
  };
  const makeCover = (index: number) => reorder([items[index], ...items.filter((_, i) => i !== index)]);

  const remove = async (item: PortfolioItem) => {
    await supabase.from('portfolio_items').delete().eq('id', item.id);
    await supabase.storage.from('portfolio').remove([item.storage_path]);
    await invalidate();
  };

  if (q.isLoading) return <LoadingState />;
  const enough = items.length >= MIN_PORTFOLIO;

  return (
    <WizardScreen
      step="portfolio"
      title={t('wizard.portfolioTitle')}
      subtitle={t('wizard.portfolioBody', { n: MIN_PORTFOLIO })}
      onSave={() => goNext('portfolio', mode)}
      canSave={enough && !uploading}
      error={error}
      footerNote={t('wizard.photosCount', { n: items.length, min: MIN_PORTFOLIO })}
    >
      <Button
        label={uploading ? t('wizard.uploading', uploading) : t('wizard.addPhotos')}
        icon={ImagePlus}
        variant="secondary"
        fullWidth
        loading={!!uploading}
        onPress={add}
      />
      <Notice tone="amber" title={t('wizard.photoRuleTitle')} body={t('wizard.photoRuleBody')} />
      <View style={{ gap: 12 }}>
        {items.map((it, i) => (
          <PortfolioRow key={it.id} item={it} index={i} count={items.length} onMove={move} onCover={makeCover} onRemove={remove} onSaved={invalidate} />
        ))}
      </View>
    </WizardScreen>
  );
}

function PortfolioRow({ item, index, count, onMove, onCover, onRemove, onSaved }: {
  item: PortfolioItem; index: number; count: number;
  onMove: (i: number, d: -1 | 1) => void; onCover: (i: number) => void; onRemove: (i: PortfolioItem) => void; onSaved: () => void;
}) {
  const { t } = useTranslation();
  const [caption, setCaption] = useState(item.caption);
  const filter = useContactFilter(caption);
  const dirty = caption !== item.caption;
  return (
    <Card style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Photo path={item.storage_path} style={{ width: 96, height: 96, borderRadius: 14 }} />
        <View style={{ flex: 1, justifyContent: 'space-between' }}>
          <Text variant="captionStrong" color="ink3">
            {index === 0 ? t('wizard.coverPhoto') : t('wizard.photoN', { n: index + 1 })}
          </Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <IconButton icon={ArrowUp} size={40} accessibilityLabel={t('wizard.moveUp')} disabled={index === 0} onPress={() => onMove(index, -1)} />
            <IconButton icon={ArrowDown} size={40} accessibilityLabel={t('wizard.moveDown')} disabled={index === count - 1} onPress={() => onMove(index, 1)} />
            {index > 0 ? <IconButton icon={ImageUp} size={40} accessibilityLabel={t('wizard.makeCover')} onPress={() => onCover(index)} /> : null}
            <PressableScale accessibilityRole="button" accessibilityLabel={t('common.delete')} onPress={() => onRemove(item)} style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.dangerSoft }}>
              <Trash2 size={18} color={colors.danger} />
            </PressableScale>
          </View>
        </View>
      </View>
      <ContactSafeTextField label={t('wizard.caption')} value={caption} onChangeText={setCaption} maxLength={140} placeholder={t('wizard.captionPlaceholder')} />
      {dirty ? (
        <Button
          label={t('common.save')}
          size="sm"
          disabled={filter.blocked}
          onPress={async () => {
            await supabase.from('portfolio_items').update({ caption: caption.trim() }).eq('id', item.id);
            onSaved();
          }}
        />
      ) : null}
    </Card>
  );
}
