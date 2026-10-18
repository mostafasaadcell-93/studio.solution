import { BottomSheetBackdrop, BottomSheetModal, BottomSheetView } from '@gorhom/bottom-sheet';
import { ChevronLeft, type LucideIcon } from 'lucide-react-native';
import { forwardRef, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius, screenPadding } from '@/theme/tokens';

import { DirectionalIcon } from './icons';
import { PressableScale } from './PressableScale';
import { InSheetContext } from './sheetContext';
import { Text } from './Text';

// ---------- IconButton (44 circle, white, line border) ----------

type IconButtonProps = {
  icon: LucideIcon;
  onPress?: () => void;
  accessibilityLabel: string;
  /** Flip in RTL (back arrows, chevrons). */
  directional?: boolean;
  /** Ink filled variant (e.g. filters button). */
  filled?: boolean;
  size?: number;
  disabled?: boolean;
};

export function IconButton({ icon, onPress, accessibilityLabel, directional, filled, size = 44, disabled }: IconButtonProps) {
  const color = filled ? colors.surface : colors.ink;
  const Icon = icon;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={disabled ? { disabled: true } : undefined}
      disabled={disabled}
      onPress={onPress}
      style={{
        opacity: disabled ? 0.35 : 1,
        width: size,
        height: size,
        borderRadius: filled ? 14 : size / 2,
        backgroundColor: filled ? colors.ink : colors.surface,
        borderWidth: filled ? 0 : 1,
        borderColor: colors.line,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {directional ? <DirectionalIcon icon={icon} color={color} /> : <Icon size={20} color={color} strokeWidth={1.8} />}
    </PressableScale>
  );
}

// ---------- ScreenHeader: back button + centered 17/700 title ----------

export function ScreenHeader({ title, onBack, right }: { title?: string; onBack?: () => void; right?: ReactNode }) {
  const { t } = useTranslation();
  return (
    <View style={{ height: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: screenPadding }}>
      <View style={{ width: 44 }}>
        {onBack ? <IconButton icon={ChevronLeft} directional onPress={onBack} accessibilityLabel={t('common.back')} /> : null}
      </View>
      <Text variant="heading" align="center" style={{ flex: 1 }} numberOfLines={1}>
        {title ?? ''}
      </Text>
      <View style={{ width: 44, alignItems: 'flex-end' }}>{right}</View>
    </View>
  );
}

// ---------- BottomBar: fixed white CTA bar ----------

export function BottomBar({ children, helper, style }: { children: ReactNode; helper?: string; style?: StyleProp<ViewStyle> }) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        {
          backgroundColor: colors.surface,
          borderTopWidth: 1,
          borderTopColor: colors.line,
          paddingTop: 14,
          paddingHorizontal: screenPadding,
          paddingBottom: Math.max(insets.bottom, 16) + 14,
          gap: 10,
        },
        style,
      ]}
    >
      {children}
      {helper ? (
        <Text variant="caption" color="ink2" align="center">
          {helper}
        </Text>
      ) : null}
    </View>
  );
}

// ---------- Section heading with optional "See all" ----------

export function SectionHeader({ title, actionLabel, onAction }: { title: string; actionLabel?: string; onAction?: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Text variant="heading">{title}</Text>
      {actionLabel ? (
        <PressableScale onPress={onAction} accessibilityRole="link" hitSlop={10}>
          <Text variant="label" color="amberText">
            {actionLabel}
          </Text>
        </PressableScale>
      ) : null}
    </View>
  );
}

// ---------- Sheet: bottom sheet on paper, radius 28, handle ----------

type SheetProps = { children: ReactNode; title?: string; onDismiss?: () => void };

/** Usage: const ref = useRef<BottomSheetModal>(null); ref.current?.present(). */
export const Sheet = forwardRef<BottomSheetModal, SheetProps>(function Sheet({ children, title, onDismiss }, ref) {
  const insets = useSafeAreaInsets();
  return (
    <BottomSheetModal
      ref={ref}
      onDismiss={onDismiss}
      enableDynamicSizing
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
      android_keyboardInputMode="adjustResize"
      backgroundStyle={{ backgroundColor: colors.paper, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet }}
      handleIndicatorStyle={{ backgroundColor: colors.lineStrong, width: 40, height: 5 }}
      backdropComponent={(props) => (
        <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.72} style={[props.style, { backgroundColor: colors.ink }]} />
      )}
    >
      <BottomSheetView style={{ paddingHorizontal: screenPadding, paddingBottom: insets.bottom + 20, gap: 14 }}>
        <InSheetContext.Provider value>
          {title ? <Text variant="heading">{title}</Text> : null}
          {children}
        </InSheetContext.Provider>
      </BottomSheetView>
    </BottomSheetModal>
  );
});
