import { SearchX, type LucideIcon } from 'lucide-react-native';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius } from '@/theme/tokens';

import { Button } from './Button';
import { Text } from './Text';

// ---------- EmptyState ----------

type EmptyProps = { icon?: LucideIcon; title: string; body?: string; actionLabel?: string; onAction?: () => void };

export function EmptyState({ icon: Icon = SearchX, title, body, actionLabel, onAction }: EmptyProps) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 32, paddingHorizontal: 24, gap: 10 }}>
      <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: colors.sand, alignItems: 'center', justifyContent: 'center' }}>
        <Icon size={24} color={colors.ink2} strokeWidth={1.8} />
      </View>
      <Text variant="heading" align="center">
        {title}
      </Text>
      {body ? (
        <Text variant="body" color="ink2" align="center">
          {body}
        </Text>
      ) : null}
      {actionLabel ? <Button label={actionLabel} variant="secondary" size="md" onPress={onAction} style={{ alignSelf: 'center', marginTop: 6 }} /> : null}
    </View>
  );
}

// ---------- Skeleton ----------

type SkeletonProps = { width?: DimensionValue; height?: number; radius?: number; style?: StyleProp<ViewStyle> };

/** Sand block with a slow shimmer (opacity pulse). */
export function Skeleton({ width = '100%', height = 16, radius: r = 10, style }: SkeletonProps) {
  const [pulse] = useState(() => new Animated.Value(0.55));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.55, duration: 900, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ width, height, borderRadius: r, backgroundColor: colors.sand, opacity: pulse }, style]}
    />
  );
}

// ---------- Toast ----------

type ToastApi = { show: (message: string) => void };
const ToastContext = createContext<ToastApi>({ show: () => {} });

/** Ink pill at the bottom, above the tab bar. Wrap the app once in <ToastProvider>. */
export function ToastProvider({ children, bottomOffset = 96 }: { children: ReactNode; bottomOffset?: number }) {
  const insets = useSafeAreaInsets();
  const [message, setMessage] = useState<string | null>(null);
  const [anim] = useState(() => new Animated.Value(0));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback(
    (m: string) => {
      if (timer.current) clearTimeout(timer.current);
      setMessage(m);
      Animated.spring(anim, { toValue: 1, useNativeDriver: true, bounciness: 4 }).start();
      timer.current = setTimeout(() => {
        Animated.timing(anim, { toValue: 0, duration: 180, useNativeDriver: true }).start(() => setMessage(null));
      }, 2400);
    },
    [anim],
  );

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const api = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      {message ? (
        <Animated.View
          pointerEvents="none"
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
          style={{
            position: 'absolute',
            alignSelf: 'center',
            bottom: bottomOffset + insets.bottom,
            backgroundColor: colors.ink,
            borderRadius: radius.pill,
            paddingHorizontal: 18,
            paddingVertical: 12,
            opacity: anim,
            transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
          }}
        >
          <Text variant="label" color="inkOnDark">
            {message}
          </Text>
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
