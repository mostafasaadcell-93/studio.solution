import { Check } from 'lucide-react-native';
import { View } from 'react-native';

import { colors } from '@/theme/tokens';

import { Text } from './Text';

export type TimelineStep = { title: string; subtitle?: string; state: 'done' | 'current' | 'upcoming' };

/** 24px nodes: done = success filled + check; current = amber ring; upcoming = grey ring. */
export function Timeline({ steps }: { steps: TimelineStep[] }) {
  return (
    <View>
      {steps.map((s, i) => {
        const last = i === steps.length - 1;
        const next = steps[i + 1];
        return (
          <View key={`${s.title}-${i}`} style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ alignItems: 'center', width: 24 }}>
              <Node state={s.state} />
              {!last ? (
                <View
                  style={{
                    width: 2,
                    flex: 1,
                    minHeight: 18,
                    backgroundColor: s.state === 'done' && next?.state !== 'upcoming' ? colors.success : colors.line,
                  }}
                />
              ) : null}
            </View>
            <View style={{ flex: 1, paddingBottom: last ? 0 : 16, paddingTop: 1 }}>
              <Text variant="bodyStrong" color={s.state === 'upcoming' ? 'ink3' : 'ink'} style={{ fontSize: 14.5 }}>
                {s.title}
              </Text>
              {s.subtitle ? (
                <Text variant="caption" color={s.state === 'current' ? 'amberText' : 'ink3'}>
                  {s.subtitle}
                </Text>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

function Node({ state }: { state: TimelineStep['state'] }) {
  if (state === 'done') {
    return (
      <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: colors.success, alignItems: 'center', justifyContent: 'center' }}>
        <Check size={14} color={colors.surface} strokeWidth={3} />
      </View>
    );
  }
  return (
    <View
      style={{
        width: 24,
        height: 24,
        borderRadius: 12,
        borderWidth: state === 'current' ? 3 : 2,
        borderColor: state === 'current' ? colors.amber : colors.lineStrong,
        backgroundColor: colors.surface,
      }}
    />
  );
}
