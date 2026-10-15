import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { Modal, Pressable, View, type DimensionValue } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Notice, PressableScale, Text, TextField } from '@/components/ui';
import { errorMessage } from '@/lib/errors';
import { must, supabase } from '@/lib/supabase';
import { colors, radius } from '@/theme/tokens';

export function Panel({ title, action, children, sub }: { title: string; sub?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <View style={{ backgroundColor: colors.surface, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 16, gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text variant="heading">{title}</Text>
          {sub ? <Text variant="caption" color="ink2">{sub}</Text> : null}
        </View>
        {action}
      </View>
      {children}
    </View>
  );
}

export function Kpi({ label, value, sub, dark }: { label: string; value: string; sub?: string; dark?: boolean }) {
  return (
    <View style={{ flex: 1, minWidth: 220, backgroundColor: dark ? colors.ink : colors.surface, borderRadius: radius.card, borderWidth: dark ? 0 : 1, borderColor: colors.line, padding: 18, gap: 6 }}>
      <Text variant="body" color={dark ? 'inkOnDark2' : 'ink2'}>{label}</Text>
      <Text variant="title" color={dark ? 'amberOnDark' : 'ink'} ltr>{value}</Text>
      {sub ? <Text variant="caption" color={dark ? 'inkOnDark2' : 'ink2'}>{sub}</Text> : null}
    </View>
  );
}

export type Column<T> = { key: string; label: string; width?: DimensionValue; flex?: number; render: (row: T) => ReactNode };

export function Table<T>({ columns, rows, keyOf, onRowPress, empty }: { columns: Column<T>[]; rows: T[]; keyOf: (r: T) => string; onRowPress?: (r: T) => void; empty?: string }) {
  const { t } = useTranslation();
  return (
    <View>
      <View style={{ flexDirection: 'row', backgroundColor: colors.surfaceTint, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.lineSoft, paddingHorizontal: 20, paddingVertical: 10 }}>
        {columns.map((c) => (
          <View key={c.key} style={{ flex: c.flex ?? 1, width: c.width }}>
            <Text variant="overline" color="ink3">{c.label}</Text>
          </View>
        ))}
      </View>
      {rows.length === 0 ? (
        <Text variant="body" color="ink3" style={{ padding: 20 }}>{empty ?? t('admin.empty')}</Text>
      ) : (
        rows.map((r, i) => {
          const rowStyle = {
            flexDirection: 'row' as const,
            alignItems: 'center' as const,
            paddingHorizontal: 20,
            paddingVertical: 12,
            borderTopWidth: i ? 1 : 0,
            borderColor: colors.lineSoft,
          };
          const cells = columns.map((c) => (
            <View key={c.key} style={{ flex: c.flex ?? 1, width: c.width, paddingEnd: 8 }}>
              {c.render(r)}
            </View>
          ));
          // Only clickable rows are Pressable; a disabled Pressable would mark its buttons disabled too.
          return onRowPress ? (
            <Pressable
              key={keyOf(r)}
              accessibilityRole="link"
              onPress={() => onRowPress(r)}
              style={(state) => [rowStyle, { backgroundColor: (state as { hovered?: boolean }).hovered || state.pressed ? colors.surfaceTint : colors.surface }]}
            >
              {cells}
            </Pressable>
          ) : (
            <View key={keyOf(r)} style={[rowStyle, { backgroundColor: colors.surface }]}>
              {cells}
            </View>
          );
        })
      )}
    </View>
  );
}

/** Small modal asking for a text value (Whish reference, reason, note) before running an action. */
export function useInputModal() {
  const [state, setState] = useState<{ title: string; label: string; required?: boolean; initial?: string; onSubmit: (v: string) => Promise<unknown> } | null>(null);
  const ask = (opts: NonNullable<typeof state>) => setState(opts);
  const node = state ? <InputModal {...state} onClose={() => setState(null)} /> : null;
  return { ask, node };
}

function InputModal({ title, label, required = true, initial = '', onSubmit, onClose }: { title: string; label: string; required?: boolean; initial?: string; onSubmit: (v: string) => Promise<unknown>; onClose: () => void }) {
  const { t } = useTranslation();
  const [value, setValue] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.scrim, alignItems: 'center', justifyContent: 'center', padding: 20 }}>
        <View style={{ width: '100%', maxWidth: 440, backgroundColor: colors.paper, borderRadius: radius.sheet, padding: 24, gap: 14 }}>
          <Text variant="heading">{title}</Text>
          <TextField label={label} value={value} onChangeText={setValue} autoFocus multiline={label.length > 30} />
          {error ? <Notice tone="danger" title={error} /> : null}
          <View style={{ flexDirection: 'row', gap: 10, justifyContent: 'flex-end' }}>
            <Button label={t('common.cancel')} variant="ghost" onPress={onClose} />
            <Button
              label={t('common.confirm')}
              loading={busy}
              disabled={required && !value.trim()}
              onPress={async () => {
                setBusy(true);
                setError(null);
                try {
                  await onSubmit(value.trim());
                  onClose();
                } catch (e) {
                  setError(errorMessage(e, t));
                } finally {
                  setBusy(false);
                }
              }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

/** Names/phones for any users (admins can read all profiles and contacts). */
export function useAdminPeople(ids: (string | null | undefined)[]) {
  const unique = [...new Set(ids.filter(Boolean) as string[])].sort();
  return useQuery({
    queryKey: ['admin-people', unique.join(',')],
    enabled: unique.length > 0,
    queryFn: async () => {
      const [p, c] = await Promise.all([
        supabase.from('profiles').select('id,full_name,role,status,strikes,avatar_path,created_at').in('id', unique),
        supabase.from('private_contacts').select('user_id,phone_e164,whish_phone_e164').in('user_id', unique),
      ]);
      const contacts = new Map(((must(c) as { user_id: string; phone_e164: string | null; whish_phone_e164: string | null }[]) ?? []).map((x) => [x.user_id, x]));
      return new Map(
        (must(p) as { id: string; full_name: string; role: string; status: string; strikes: number; avatar_path: string | null; created_at: string }[]).map((x) => [
          x.id,
          { ...x, phone: contacts.get(x.id)?.phone_e164 ?? null, whish: contacts.get(x.id)?.whish_phone_e164 ?? null },
        ]),
      );
    },
  }).data;
}

export function LinkText({ children, onPress }: { children: string; onPress: () => void }) {
  return (
    <PressableScale onPress={onPress} accessibilityRole="link">
      <Text variant="label" color="amberText">{children}</Text>
    </PressableScale>
  );
}

export function PageTitle({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
      <View>
        <Text variant="title" style={{ fontSize: 34, lineHeight: 40 }}>{title}</Text>
        {sub ? <Text variant="body" color="ink2">{sub}</Text> : null}
      </View>
      {right}
    </View>
  );
}
