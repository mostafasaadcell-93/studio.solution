import { router, useLocalSearchParams } from 'expo-router';
import { Star } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ContactSafeTextField, useContactFilter } from '@/components/app/ContactSafeTextField';
import { Screen } from '@/components/app/Screen';
import { BottomBar, Button, Chip, Notice, PressableScale, ScreenHeader, Text, useToast } from '@/components/ui';
import { useBooking, usePeople, useRefreshMarket } from '@/features/market/api';
import { errorMessage } from '@/lib/errors';
import { rpc } from '@/lib/supabase';
import { colors } from '@/theme/tokens';

const TAGS = ['punctual', 'creative', 'professional', 'great_value', 'fast_delivery', 'friendly'] as const;

export default function ReviewScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const refresh = useRefreshMarket();
  const b = useBooking(id).data?.booking;
  const name = usePeople([b?.creative_id]).get(b?.creative_id ?? '')?.display_name ?? '';
  const [rating, setRating] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const filter = useContactFilter(body);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await rpc<{ ok: boolean; error?: string }>('leave_review', { p_booking: id, p_rating: rating, p_tags: tags, p_body: body.trim() });
      if (!res.ok) throw new Error(res.error);
      await refresh();
      toast.show(t('review.thanks'));
      router.back();
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      header={<ScreenHeader title={t('booking.leaveReview')} onBack={() => router.back()} />}
      footer={
        <BottomBar>
          <Button label={t('review.submit')} size="lg" fullWidth loading={busy} disabled={!rating || filter.blocked} onPress={submit} />
        </BottomBar>
      }
    >
      <Text variant="title">{t('review.title', { name: name.split(' ')[0] })}</Text>
      <View style={{ flexDirection: 'row', gap: 10, justifyContent: 'center', paddingVertical: 8 }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <PressableScale key={n} accessibilityRole="button" accessibilityLabel={t('review.stars', { count: n })} onPress={() => setRating(n)} style={{ padding: 4 }}>
            <Star size={40} color={colors.star} fill={n <= rating ? colors.star : 'transparent'} strokeWidth={1.6} />
          </PressableScale>
        ))}
      </View>
      <View style={{ gap: 8 }}>
        <Text variant="overline" color="ink3">{t('review.whatStoodOut')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {TAGS.map((tag) => (
            <Chip key={tag} label={t(`review.tag_${tag}`)} selected={tags.includes(tag)} checkWhenSelected onPress={() => setTags((x) => (x.includes(tag) ? x.filter((y) => y !== tag) : x.length >= 3 ? x : [...x, tag]))} />
          ))}
        </View>
      </View>
      <ContactSafeTextField label={t('review.text')} value={body} onChangeText={setBody} multiline maxLength={500} maxLengthCounter />
      {error ? <Notice tone="danger" title={error} /> : null}
    </Screen>
  );
}
