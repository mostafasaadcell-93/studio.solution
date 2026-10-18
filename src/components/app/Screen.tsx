import { CloudOff } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { RefreshControl, View, type StyleProp, type ViewStyle } from 'react-native';
import { KeyboardAwareScrollView, KeyboardStickyView } from 'react-native-keyboard-controller';
import { useTranslation } from 'react-i18next';
import { SafeAreaView, useSafeAreaInsets, type Edge } from 'react-native-safe-area-context';

import { Button, EmptyState, Skeleton, Text } from '@/components/ui';
import { errorMessage } from '@/lib/errors';
import { colors, screenPadding } from '@/theme/tokens';

type ScreenProps = {
  children: ReactNode;
  header?: ReactNode;
  footer?: ReactNode;
  scroll?: boolean;
  edges?: Edge[];
  contentStyle?: StyleProp<ViewStyle>;
  onRefresh?: () => void;
  refreshing?: boolean;
  dark?: boolean;
};

/**
 * Paper background, safe area, optional scroll + fixed header/footer.
 * On phones the focused field scrolls above the keyboard and the footer (main button) rides on top of it.
 */
export function Screen({ children, header, footer, scroll = true, edges = ['top'], contentStyle, onRefresh, refreshing = false, dark }: ScreenProps) {
  const insets = useSafeAreaInsets();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: dark ? colors.ink : colors.paper }} edges={edges}>
      {header}
      {scroll ? (
        <KeyboardAwareScrollView
          keyboardShouldPersistTaps="handled"
          bottomOffset={footer ? 120 : 24}
          contentContainerStyle={[{ padding: screenPadding, paddingBottom: 32, gap: 24 }, contentStyle]}
          refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.ink2} /> : undefined}
        >
          {children}
        </KeyboardAwareScrollView>
      ) : (
        <View style={[{ flex: 1 }, contentStyle]}>{children}</View>
      )}
      {footer ? <KeyboardStickyView offset={{ closed: 0, opened: Math.max(insets.bottom, 16) }}>{footer}</KeyboardStickyView> : null}
    </SafeAreaView>
  );
}

/** Generic skeleton list while a screen loads. */
export function LoadingState({ rows = 3 }: { rows?: number }) {
  return (
    <View style={{ gap: 14 }} accessibilityLabel="loading">
      {Array.from({ length: rows }).map((_, i) => (
        <View key={i} style={{ gap: 8 }}>
          <Skeleton height={120} radius={20} />
          <Skeleton width="60%" height={14} />
        </View>
      ))}
    </View>
  );
}

/** Inline error with Retry. */
export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { t } = useTranslation();
  return (
    <View style={{ alignItems: 'center', gap: 10, paddingVertical: 32 }}>
      <EmptyState icon={CloudOff} title={t('empty.error')} body={errorMessage(error, t)} />
      {onRetry ? <Button label={t('common.retry')} variant="secondary" onPress={onRetry} style={{ alignSelf: 'center' }} /> : null}
    </View>
  );
}

/** Renders loading / error / content for a react-query result. */
export function QueryView<T>({
  query,
  children,
  rows,
}: {
  query: { data: T | undefined; isLoading: boolean; error: unknown; refetch: () => unknown };
  children: (data: T) => ReactNode;
  rows?: number;
}) {
  if (query.isLoading) return <LoadingState rows={rows} />;
  if (query.error || query.data === undefined) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  return <>{children(query.data)}</>;
}

/** Label/value row used in summaries ("Deposit today · $360"). */
export function KeyValue({ label, value, sub, strong, color }: { label: string; value: string; sub?: string; strong?: boolean; color?: 'success' | 'danger' | 'ink' | 'amberText' }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, paddingVertical: 6 }}>
      <View style={{ flex: 1 }}>
        <Text variant={strong ? 'bodyStrong' : 'body'} color={strong ? 'ink' : 'ink2'}>
          {label}
        </Text>
        {sub ? (
          <Text variant="caption" color="ink3">
            {sub}
          </Text>
        ) : null}
      </View>
      <Text variant="bodyStrong" color={color ?? 'ink'} ltr style={strong ? { fontSize: 17 } : undefined}>
        {value}
      </Text>
    </View>
  );
}

export function Overline({ children }: { children: string }) {
  return (
    <Text variant="overline" color="ink3">
      {children}
    </Text>
  );
}
