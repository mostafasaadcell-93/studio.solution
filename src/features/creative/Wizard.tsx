import { router, useLocalSearchParams, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/app/Screen';
import { BottomBar, Button, Notice, ScreenHeader, Text } from '@/components/ui';
import { colors, screenPadding } from '@/theme/tokens';

export const STEPS = ['basics', 'categories', 'areas', 'portfolio', 'packages', 'payout', 'verify'] as const;
export type Step = (typeof STEPS)[number];

/** "edit" mode = opened from Edit profile: Save goes back instead of to the next step. */
export function useWizardMode() {
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  return mode === 'edit' ? 'edit' : 'onboarding';
}

export function goNext(step: Step, mode: 'edit' | 'onboarding') {
  if (mode === 'edit') {
    router.back();
    return;
  }
  const i = STEPS.indexOf(step);
  router.push(`/onboarding/creative/${STEPS[i + 1]}` as Href);
}

type Props = {
  step: Step;
  title: string;
  subtitle?: string;
  children: ReactNode;
  onSave: () => void;
  saving?: boolean;
  canSave?: boolean;
  error?: string | null;
  saveLabel?: string;
  footerNote?: string;
};

/** Shared frame: back, progress bar, title, sticky Continue/Save. */
export function WizardScreen({ step, title, subtitle, children, onSave, saving, canSave = true, error, saveLabel, footerNote }: Props) {
  const { t } = useTranslation();
  const mode = useWizardMode();
  const i = STEPS.indexOf(step);
  return (
    <Screen
      header={
        <View>
          <ScreenHeader
            title={mode === 'edit' ? title : t('wizard.stepOf', { n: i + 1, total: STEPS.length })}
            onBack={i > 0 || mode === 'edit' ? () => (router.canGoBack() ? router.back() : router.replace('/')) : undefined}
          />
          {mode === 'onboarding' ? (
            <View style={{ flexDirection: 'row', gap: 4, paddingHorizontal: screenPadding, paddingBottom: 8 }}>
              {STEPS.map((s, k) => (
                <View key={s} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: k <= i ? colors.amber : colors.line }} />
              ))}
            </View>
          ) : null}
        </View>
      }
      footer={
        <BottomBar helper={footerNote}>
          <Button label={saveLabel ?? (mode === 'edit' ? t('common.save') : t('common.continue'))} size="lg" fullWidth loading={saving} disabled={!canSave} onPress={onSave} />
        </BottomBar>
      }
    >
      {mode === 'onboarding' ? (
        <View style={{ gap: 6 }}>
          <Text variant="title">{title}</Text>
          {subtitle ? (
            <Text variant="body" color="ink2">
              {subtitle}
            </Text>
          ) : null}
        </View>
      ) : null}
      {children}
      {error ? <Notice tone="danger" title={error} /> : null}
    </Screen>
  );
}
