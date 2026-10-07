import { Check, Minus, Plus } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Animated, Pressable, View } from 'react-native';

import { useLanguage } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { colors, radius } from '@/theme/tokens';

import { PressableScale } from './PressableScale';
import { Text } from './Text';

// ---------- Stepper: "− 8 hours +" ----------

type StepperProps = {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  format?: (v: number) => string;
  decrementLabel?: string;
  incrementLabel?: string;
};

export function Stepper({ value, onChange, min = 0, max = 99, step = 1, format, decrementLabel = '−', incrementLabel = '+' }: StepperProps) {
  const btn = (icon: 'minus' | 'plus', disabled: boolean, onPress: () => void, label: string) => (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={{
        width: 40,
        height: 40,
        borderRadius: 12,
        backgroundColor: colors.paper,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.4 : 1,
      }}
    >
      {icon === 'minus' ? <Minus size={18} color={colors.ink} strokeWidth={2} /> : <Plus size={18} color={colors.ink} strokeWidth={2} />}
    </PressableScale>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }} accessibilityRole="adjustable" accessibilityValue={{ now: value, min, max }}>
      {btn('minus', value - step < min, () => onChange(Math.max(min, value - step)), decrementLabel)}
      <Text variant="bodyStrong" style={{ minWidth: 64, textAlign: 'center' }}>
        {format ? format(value) : String(value)}
      </Text>
      {btn('plus', value + step > max, () => onChange(Math.min(max, value + step)), incrementLabel)}
    </View>
  );
}

// ---------- Segmented ----------

type SegmentedProps<T extends string> = {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  /** Compact Yes/No style (used in send-quote questions). */
  compact?: boolean;
};

export function Segmented<T extends string>({ options, value, onChange, compact }: SegmentedProps<T>) {
  return (
    <View
      accessibilityRole="tablist"
      style={{
        flexDirection: 'row',
        backgroundColor: compact ? colors.surface : colors.sand,
        borderRadius: compact ? 12 : radius.input,
        borderWidth: compact ? 1 : 0,
        borderColor: colors.line,
        padding: compact ? 3 : 4,
        alignSelf: compact ? 'flex-start' : 'stretch',
      }}
    >
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(o.value)}
            style={{
              flex: compact ? undefined : 1,
              minWidth: compact ? 46 : undefined,
              height: compact ? 30 : 38,
              paddingHorizontal: compact ? 12 : 6,
              borderRadius: compact ? 9 : 11,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: selected ? (compact ? colors.ink : colors.surface) : 'transparent',
              // the only shadow in the app
              boxShadow: selected && !compact ? '0px 1px 2px rgba(23,20,15,0.08)' : undefined,
            }}
          >
            <Text
              variant="label"
              style={{
                fontSize: 13.5,
                color: selected ? (compact ? colors.surface : colors.ink) : colors.ink2,
                fontFamily: selected ? 'PlusJakartaSans_700Bold' : undefined,
              }}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------- Switch ----------

type SwitchProps = { value: boolean; onChange: (v: boolean) => void; accessibilityLabel?: string; disabled?: boolean };

export function Switch({ value, onChange, accessibilityLabel, disabled }: SwitchProps) {
  const { isRTL } = useLanguage();
  const [anim] = useState(() => new Animated.Value(value ? 1 : 0));
  useEffect(() => {
    Animated.spring(anim, { toValue: value ? 1 : 0, useNativeDriver: false, bounciness: 4, speed: 20 }).start();
  }, [value, anim]);
  const travel = isRTL ? -20 : 20;
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      hitSlop={8}
      onPress={() => {
        haptic('light');
        onChange(!value);
      }}
    >
      <Animated.View
        style={{
          width: 50,
          height: 30,
          borderRadius: 15,
          padding: 3,
          opacity: disabled ? 0.5 : 1,
          backgroundColor: anim.interpolate({ inputRange: [0, 1], outputRange: [colors.lineStrong, colors.success] }),
        }}
      >
        <Animated.View
          style={{
            width: 24,
            height: 24,
            borderRadius: 12,
            backgroundColor: colors.surface,
            transform: [{ translateX: anim.interpolate({ inputRange: [0, 1], outputRange: [0, travel] }) }],
          }}
        />
      </Animated.View>
    </Pressable>
  );
}

// ---------- Checkbox & Radio ----------

type CheckProps = { checked: boolean; onChange: (v: boolean) => void; label?: string; sublabel?: string };

export function Checkbox({ checked, onChange, label, sublabel }: CheckProps) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      onPress={() => onChange(!checked)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}
    >
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: 7,
          borderWidth: checked ? 0 : 1.5,
          borderColor: colors.lineStrong,
          backgroundColor: checked ? colors.ink : colors.surface,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {checked ? <Check size={15} color={colors.surface} strokeWidth={2.6} /> : null}
      </View>
      {label ? <LabelBlock label={label} sublabel={sublabel} /> : null}
    </Pressable>
  );
}

type RadioProps = { selected: boolean; onSelect: () => void; label?: string; sublabel?: string; trailing?: string };

export function Radio({ selected, onSelect, label, sublabel, trailing }: RadioProps) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      onPress={onSelect}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}
    >
      <View
        style={{
          width: 20,
          height: 20,
          borderRadius: 10,
          borderWidth: selected ? 6 : 1.5,
          borderColor: selected ? colors.ink : colors.lineStrong,
          backgroundColor: colors.surface,
        }}
      />
      {label ? <LabelBlock label={label} sublabel={sublabel} /> : null}
      {trailing ? (
        <Text variant="bodyStrong" ltr>
          {trailing}
        </Text>
      ) : null}
    </Pressable>
  );
}

function LabelBlock({ label, sublabel }: { label: string; sublabel?: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text variant="bodyStrong">{label}</Text>
      {sublabel ? (
        <Text variant="caption" color="ink2">
          {sublabel}
        </Text>
      ) : null}
    </View>
  );
}
