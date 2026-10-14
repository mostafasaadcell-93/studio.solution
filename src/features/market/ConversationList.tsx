import { router } from 'expo-router';
import { MessageCircle } from 'lucide-react-native';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { QueryView, Screen } from '@/components/app/Screen';
import { Avatar, Card, Divider, EmptyState, PressableScale, Text } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { useConversations } from '@/features/market/api';
import { useReference } from '@/features/reference/hooks';
import { formatClock, formatDate, todayBeirut } from '@/lib/dates';
import { publicUrl } from '@/lib/storage';
import { colors } from '@/theme/tokens';

/** Messages (client) / Inbox (creative): chats exist only for unlocked bookings. */
export function ConversationList({ title }: { title: string }) {
  const { t } = useTranslation();
  const { userId } = useAuth();
  const q = useConversations();
  const ref = useReference();
  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <Text variant="title">{title}</Text>
      <QueryView query={q}>
        {(rows) =>
          rows.length === 0 ? (
            <EmptyState icon={MessageCircle} title={t('chat.emptyTitle')} body={t('chat.emptyBody')} />
          ) : (
            <Card padded={false}>
              {rows.map((c, i) => {
                const preview =
                  c.last_kind === 'system' ? t(`system.${c.last_system_key}`) : c.last_kind === 'image' ? t('chat.photo') : (c.last_sender === userId ? `${t('chat.you')}: ` : '') + (c.last_body ?? '');
                const when = c.last_at.slice(0, 10) === todayBeirut() ? formatClock(c.last_at) : formatDate(c.last_at.slice(0, 10), { weekday: false });
                return (
                  <View key={c.booking_id}>
                    {i > 0 ? <Divider /> : null}
                    <PressableScale accessibilityRole="button" onPress={() => router.push(`/chat/${c.booking_id}`)} style={{ flexDirection: 'row', gap: 12, padding: 14, alignItems: 'center' }}>
                      <Avatar name={c.other_name} id={c.other_id} uri={publicUrl('avatars', c.other_avatar)} size={48} />
                      <View style={{ flex: 1, gap: 2 }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                          <Text variant="bodyStrong" numberOfLines={1} style={{ flex: 1 }}>{c.other_name}</Text>
                          <Text variant="caption" color="ink3">{when}</Text>
                        </View>
                        <Text variant="caption" color="ink3" numberOfLines={1}>{`${ref.categoryName(c.category_id)} · ${formatDate(c.job_date)} · ${c.code}`}</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <Text variant="body" color={c.unread ? 'ink' : 'ink2'} numberOfLines={1} style={{ flex: 1, fontFamily: c.unread ? 'PlusJakartaSans_700Bold' : undefined }}>{preview}</Text>
                          {c.unread ? (
                            <View style={{ minWidth: 20, height: 20, borderRadius: 10, backgroundColor: colors.amber, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 }}>
                              <Text variant="captionStrong" style={{ fontSize: 11 }} ltr>{String(c.unread)}</Text>
                            </View>
                          ) : null}
                        </View>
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
