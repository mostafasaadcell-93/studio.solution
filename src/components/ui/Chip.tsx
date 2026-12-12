import { Check, ChevronDown, type LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';

import { colors, radius } from '@/theme/tokens';

import { PressableScale } from './PressableScale';
import { Text } from './Text';

type ChipProps = {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: LucideIcon;
  /** Show a check mark when selected (multi-select lists like cities). */
  checkWhenSelected?: boolean;
  /** Smaller 34px chip for dense lists. */
  compact?: boolean;
};

/** 38px pill. Selected = ink bg + white bold text; unselected = white + line border. */
export function Chip({ label, selected = false, onPress, icon: Icon, checkWhenSelected, compact }: ChipProps) {
  const fg = selected ? colors.surface : colors.ink;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        height: compact ? 34 : 38,
        paddingHorizontal: 14,
        borderRadius: radius.pill,
        backgroundColor: selected ? colors.ink : colors.surface,
        borderWidth: 1,
        borderColor: selected ? colors.ink : colors.line,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        alignSelf: 'flex-start',
        maxWidth: '100%',
      }}
    >
      {selected && checkWhenSelected ? <Check size={15} color={fg} strokeWidth={2.2} /> : null}
      {Icon ? <Icon size={16} color={fg} strokeWidth={1.8} /> : null}
      <Text variant="label" numberOfLines={1} style={{ color: fg, fontFamily: selected ? 'PlusJakartaSans_700Bold' : undefined, fontSize: 13.5, flexShrink: 1 }}>
        {label}
      </Text>
    </PressableScale>
  );
}

type FilterChipProps = {
  label: string;
  /** An applied filter: 1.5px ink border. */
  active?: boolean;
  /** Count badge, e.g. "Filters · 3" style button. */
  count?: number;
  icon?: LucideIcon;
  onPress?: () => void;
  /** Ink-filled variant used for the main "Filters" button. */
  filled?: boolean;
};

export function FilterChip({ label, active = false, count, icon: Icon, onPress, filled }: FilterChipProps) {
  const fg = filled ? colors.surface : colors.ink;
  return (
    <PressableScale
      accessibilityRole="button"
      onPress={onPress}
      style={{
        height: 38,
        paddingHorizontal: 13,
        borderRadius: radius.pill,
        backgroundColor: filled ? colors.ink : colors.surface,
        borderWidth: active && !filled ? 1.5 : 1,
        borderColor: filled || active ? colors.ink : colors.line,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        alignSelf: 'flex-start',
      }}
    >
      {Icon ? <Icon size={15} color={fg} strokeWidth={1.8} /> : null}
      <Text variant="label" style={{ color: fg, fontSize: 13.5 }}>
        {count !== undefined ? `${label} · ${count}` : label}
      </Text>
      {!filled ? (
        <View>
          <ChevronDown size={15} color={fg} strokeWidth={1.8} />
        </View>
      ) : null}
    </PressableScale>
  );
}
