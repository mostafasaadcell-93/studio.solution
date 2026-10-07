import type { LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '@/theme/tokens';

import { PressableScale } from './PressableScale';
import { Text } from './Text';

export type TabItem = { key: string; label: string; icon: LucideIcon; badge?: number };

type Props = { items: TabItem[]; activeKey: string; onSelect: (key: string) => void };

/**
 * White bar with top border, 86h incl. safe area. Presentational: the tab
 * layouts (Step 4+) wire it to Expo Router via the `tabBar` prop.
 */
export function TabBar({ items, activeKey, onSelect }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View
      accessibilityRole="tablist"
      style={{
        flexDirection: 'row',
        backgroundColor: colors.surface,
        borderTopWidth: 1,
        borderTopColor: colors.line,
        paddingTop: 10,
        paddingBottom: Math.max(insets.bottom, 12),
        minHeight: 86 - Math.max(0, 34 - insets.bottom),
      }}
    >
      {items.map((it) => {
        const active = it.key === activeKey;
        const color = active ? colors.ink : colors.ink3;
        const Icon = it.icon;
        return (
          <PressableScale
            key={it.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={it.badge ? `${it.label}, ${it.badge}` : it.label}
            onPress={() => onSelect(it.key)}
            style={{ flex: 1, alignItems: 'center', gap: 4, minHeight: 44 }}
          >
            <View>
              <Icon size={24} color={color} strokeWidth={active ? 2 : 1.8} />
              {it.badge ? (
                <View
                  style={{
                    position: 'absolute',
                    top: -4,
                    end: -10,
                    minWidth: 18,
                    height: 18,
                    borderRadius: 9,
                    paddingHorizontal: 4,
                    backgroundColor: colors.amber,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ fontSize: 10.5, lineHeight: 13, fontFamily: 'PlusJakartaSans_700Bold', color: colors.ink }} ltr>
                    {it.badge > 99 ? '99+' : String(it.badge)}
                  </Text>
                </View>
              ) : null}
            </View>
            <Text style={{ fontSize: 11, lineHeight: 14, color, fontFamily: active ? 'PlusJakartaSans_700Bold' : 'PlusJakartaSans_600SemiBold' }}>
              {it.label}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}
