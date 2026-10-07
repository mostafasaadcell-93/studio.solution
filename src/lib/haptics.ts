import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

type Kind = 'light' | 'success' | 'warning' | 'error';

/** Fire-and-forget haptic. Silent on web and on devices without haptics. */
export function haptic(kind: Kind = 'light') {
  if (Platform.OS === 'web') return;
  const run =
    kind === 'light'
      ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
      : Haptics.notificationAsync(
          kind === 'success'
            ? Haptics.NotificationFeedbackType.Success
            : kind === 'warning'
              ? Haptics.NotificationFeedbackType.Warning
              : Haptics.NotificationFeedbackType.Error,
        );
  run.catch(() => {});
}
