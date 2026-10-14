import { router, useLocalSearchParams } from 'expo-router';
import { X } from 'lucide-react-native';
import { useState } from 'react';
import { FlatList, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Photo } from '@/components/app/bits';
import { IconButton, Text } from '@/components/ui';
import { useCreativePublic } from '@/features/market/api';
import { colors } from '@/theme/tokens';

/** Full-screen swipe gallery. */
export default function PortfolioGallery() {
  const { t } = useTranslation();
  const { id, start } = useLocalSearchParams<{ id: string; start?: string }>();
  const { width, height } = useWindowDimensions();
  const q = useCreativePublic(id);
  const items = q.data?.portfolio ?? [];
  const [index, setIndex] = useState(Number(start ?? 0));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.ink }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, height: 56 }}>
        <Text variant="label" color="inkOnDark" ltr>{items.length ? `${index + 1} / ${items.length}` : ''}</Text>
        <IconButton icon={X} accessibilityLabel={t('common.close')} onPress={() => router.back()} />
      </View>
      <FlatList
        data={items}
        horizontal
        pagingEnabled
        initialScrollIndex={Math.min(Number(start ?? 0), Math.max(items.length - 1, 0))}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        keyExtractor={(it) => it.id}
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
        renderItem={({ item }) => (
          <View style={{ width, height: height - 160, justifyContent: 'center' }}>
            <Photo path={item.storage_path} style={{ width, height: height - 220, backgroundColor: colors.ink }} />
            {item.caption ? <Text variant="body" color="inkOnDark2" align="center" style={{ padding: 16 }}>{item.caption}</Text> : null}
          </View>
        )}
      />
    </SafeAreaView>
  );
}
