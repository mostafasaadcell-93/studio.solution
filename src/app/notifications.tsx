import { router, type Href } from 'expo-router';
import { Bell } from 'lucide-react-native';
import { useEffect } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { QueryView, Screen } from '@/components/app/Screen';
import { Card, Divider, EmptyState, PressableScale, ScreenHeader, Text } from '@/components/ui';
import { useNotifications, useRefreshMarket } from '@/features/market/api';
import { formatDate, formatDateTime } from '@/lib/dates';
import { formatUsd } from '@/lib/money';
import { rpc } from '@/lib/supabase';
import type { AppNotification } from '@/lib/types';
import { colors } from '@/theme/tokens';

/** Notification data stores a route; a few are normalised to real screens. */
export function routeFor(n: Pick<AppNotification, 'data'>): Href | null {
  const r = n.data?.route;
  if (!r) return null;
  const m = /^\/requests\/(.+)$/.exec(r);
  if (m) return `/quote/send/${m[1]}` as Href;
  return r as Href;
}

/** Money params are shown as $ amounts in the user's language. */
function params(n: AppNotification) {
  const p: Record<string, string | number> = { ...n.params };
  for (const k of ['amount', 'price', 'refund']) if (p[k] !== undefined) p[k] = formatUsd(p[k]);
  if (typeof p.due === 'string') p.due = formatDate(p.due);
  return p;
}

export default function Notifications() {
  const { t } = useTranslation();
  const q = useNotifications();
  const refresh = useRefreshMarket();

  useEffect(() => {
    if (q.data?.some((n) => !n.read_at)) {
      const id = setTimeout(() => rpc('mark_notifications_read', { p_ids: null }).then(refresh).catch(() => {}), 1500);
      return () => clearTimeout(id);
    }
  }, [q.data, refresh]);

  return (
    <Screen header={<ScreenHeader title={t('notifications.title')} onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} />} onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <QueryView query={q}>
        {(rows) =>
          rows.length === 0 ? (
            <EmptyState icon={Bell} title={t('notifications.empty')} />
          ) : (
            <Card padded={false}>
              {rows.map((n, i) => {
                const route = routeFor(n);
                return (
                  <View key={n.id}>
                    {i > 0 ? <Divider /> : null}
                    <PressableScale disabled={!route} onPress={() => route && router.push(route)} style={{ padding: 14, flexDirection: 'row', gap: 12, backgroundColor: n.read_at ? colors.surface : colors.surfaceTint }}>
                      <View style={{ width: 8, height: 8, borderRadius: 4, marginTop: 7, backgroundColor: n.read_at ? 'transparent' : colors.amber }} />
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text variant="bodyStrong">{t(n.title_key, { ...params(n), defaultValue: n.type })}</Text>
                        <Text variant="caption" color="ink2">{t(n.body_key, { ...params(n), defaultValue: '' })}</Text>
                        <Text variant="caption" color="ink3">{formatDateTime(n.created_at)}</Text>
                      </View>
                    </PressableScale>
                  </View>
                );
              })}
            </Card>
          )
        }
      </QueryView>
    </Screen>
  );
}
