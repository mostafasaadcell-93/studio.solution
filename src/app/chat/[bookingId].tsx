import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { Calendar, ChevronLeft, Flag, Phone, Plus, Send, ShieldCheck } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Image, Linking, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ErrorState, LoadingState } from '@/components/app/Screen';
import { Avatar, Button, DirectionalIcon, IconButton, PressableScale, Text } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { useBooking, useMessages, usePeople } from '@/features/market/api';
import { jobTitle } from '@/features/market/format';
import { ReportSheet } from '@/features/moderation/ReportSheet';
import { useReference } from '@/features/reference/hooks';
import { useLanguage } from '@/i18n';
import { daysUntil, formatClock, formatDate } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import { formatUsd } from '@/lib/money';
import { randomName, uploadImage, useSignedUrl } from '@/lib/storage';
import { must, rpc, supabase } from '@/lib/supabase';
import type { Message } from '@/lib/types';
import { colors } from '@/theme/tokens';
import { textStyle } from '@/theme/typography';

type Row = { kind: 'day'; key: string; label: string } | { kind: 'msg'; key: string; m: Message; mine: boolean; seen: boolean };

/** 09-chat — only after the deposit (contact unlocked). */
export default function Chat() {
  const { t } = useTranslation();
  const { isArabic } = useLanguage();
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const { userId } = useAuth();
  const booking = useBooking(bookingId);
  const msgs = useMessages(bookingId);
  const ref = useReference();
  const b = booking.data?.booking;
  const otherId = b ? (b.client_id === userId ? b.creative_id : b.client_id) : undefined;
  const other = usePeople([otherId]).get(otherId ?? '');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const list = useRef<FlatList<Row>>(null);
  const reportSheet = useRef<BottomSheetModal>(null);

  const lastIncoming = msgs.data?.filter((m) => m.sender_id && m.sender_id !== userId && !m.read_at).length ?? 0;
  useEffect(() => {
    if (lastIncoming > 0) rpc('mark_chat_read', { p_booking: bookingId }).catch(() => {});
  }, [lastIncoming, bookingId]);

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    let day = '';
    const mine = (msgs.data ?? []).filter((m) => m.sender_id === userId);
    const lastMineRead = [...mine].reverse().find((m) => m.read_at)?.id;
    for (const m of msgs.data ?? []) {
      const d = m.created_at.slice(0, 10);
      if (d !== day) {
        day = d;
        out.push({ kind: 'day', key: `d${d}`, label: formatDate(d) });
      }
      out.push({ kind: 'msg', key: m.id, m, mine: m.sender_id === userId, seen: m.id === lastMineRead });
    }
    return out;
  }, [msgs.data, userId]);

  useEffect(() => {
    setTimeout(() => list.current?.scrollToEnd({ animated: false }), 50);
  }, [rows.length]);

  const send = async (body: string, attachment?: string) => {
    setSending(true);
    setError(null);
    try {
      must(await supabase.from('messages').insert({ booking_id: bookingId, sender_id: userId, kind: attachment ? 'image' : 'text', body, attachment_path: attachment ?? null }));
      setText('');
      await msgs.refetch();
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setSending(false);
    }
  };

  const attach = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (res.canceled) return;
    setSending(true);
    try {
      const path = `${bookingId}/${randomName()}`;
      await uploadImage('chat', path, res.assets[0].uri, 1600);
      await send('', path);
    } catch (e) {
      setError(errorMessage(e, t));
      setSending(false);
    }
  };

  if (booking.isLoading || msgs.isLoading) return <SafeAreaView style={{ flex: 1, backgroundColor: colors.paper, padding: 20 }}><LoadingState rows={2} /></SafeAreaView>;
  if (!b || !b.contact_unlocked_at) return <SafeAreaView style={{ flex: 1, backgroundColor: colors.paper }}><ErrorState error={booking.error ?? new Error('NOT_FOUND')} /></SafeAreaView>;

  const phone = booking.data?.otherPhone;
  const balanceCard = b.client_id === userId && b.status === 'confirmed' && daysUntil(b.balance_due_date) <= 7;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.paper }} edges={['top', 'bottom']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, height: 64, borderBottomWidth: 1, borderBottomColor: colors.line, backgroundColor: colors.surface }}>
        <PressableScale accessibilityLabel={t('common.back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={{ width: 36, height: 44, justifyContent: 'center' }}>
          <DirectionalIcon icon={ChevronLeft} />
        </PressableScale>
        <Avatar name={other?.display_name ?? ''} id={otherId} size={38} />
        <PressableScale style={{ flex: 1 }} onPress={() => router.push(`/booking/${b.id}`)}>
          <Text variant="bodyStrong" numberOfLines={1}>{other?.display_name ?? ''}</Text>
          <Text variant="caption" color="ink2" numberOfLines={1}>{`${jobTitle(b, ref)} · ${formatDate(b.job_date)}`}</Text>
        </PressableScale>
        <IconButton icon={Flag} size={40} accessibilityLabel={t('chat.report')} onPress={() => reportSheet.current?.present()} />
        <IconButton icon={Phone} accessibilityLabel={t('booking.call')} onPress={() => phone && Linking.openURL(`tel:${phone}`)} />
      </View>
      {otherId ? <ReportSheet ref={reportSheet} targetUserId={otherId} reasons={['inappropriate', 'other']} context={`chat ${b.code}`} title={t('chat.report')} /> : null}

      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <FlatList
          ref={list}
          data={rows}
          keyExtractor={(r) => r.key}
          contentContainerStyle={{ padding: 16, gap: 8 }}
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
          ListFooterComponent={
            balanceCard ? (
              <View style={{ backgroundColor: colors.warningSoft, borderRadius: 16, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 }}>
                <Calendar size={18} color={colors.warning} />
                <View style={{ flex: 1 }}>
                  <Text variant="label" style={{ color: colors.warning }}>{t('chat.balanceDue', { amount: formatUsd(b.balance_usd), date: formatDate(b.balance_due_date) })}</Text>
                  <Text variant="caption" style={{ color: colors.warning }}>{t('chat.payInApp')}</Text>
                </View>
                <Button label={t('chat.pay')} size="sm" onPress={() => router.push(`/booking/${b.id}`)} />
              </View>
            ) : null
          }
          renderItem={({ item }) =>
            item.kind === 'day' ? (
              <Text variant="captionStrong" color="ink3" align="center" style={{ paddingVertical: 6 }}>{item.label}</Text>
            ) : item.m.kind === 'system' ? (
              <View style={{ alignSelf: 'center', maxWidth: '88%', backgroundColor: colors.successSoft, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                <ShieldCheck size={15} color={colors.success} />
                <Text variant="caption" style={{ color: colors.success, flexShrink: 1 }}>{t(`system.${item.m.system_key}`)}</Text>
              </View>
            ) : (
              <Bubble m={item.m} mine={item.mine} seen={item.seen} />
            )
          }
        />
        {error ? <Text variant="caption" color="danger" style={{ paddingHorizontal: 16 }}>{error}</Text> : null}
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 12, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.surface }}>
          <IconButton icon={Plus} accessibilityLabel={t('chat.attach')} onPress={attach} />
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={t('chat.placeholder', { name: other?.display_name.split(' ')[0] ?? '' })}
            placeholderTextColor={colors.ink3}
            multiline
            maxLength={2000}
            style={[textStyle('body', isArabic), { flex: 1, minHeight: 44, maxHeight: 120, backgroundColor: colors.paper, borderRadius: 22, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, textAlign: isArabic ? 'right' : 'left', outlineStyle: 'none' } as object]}
          />
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={t('chat.send')}
            disabled={!text.trim() || sending}
            onPress={() => send(text.trim())}
            hapticOnPress
            style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.amber, alignItems: 'center', justifyContent: 'center', opacity: text.trim() ? 1 : 0.5 }}
          >
            <DirectionalIcon icon={Send} size={19} color={colors.ink} />
          </PressableScale>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Bubble({ m, mine, seen }: { m: Message; mine: boolean; seen: boolean }) {
  const { t } = useTranslation();
  const img = useSignedUrl('chat', m.kind === 'image' ? m.attachment_path : null);
  return (
    <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '80%', gap: 3 }}>
      <View
        style={{
          backgroundColor: mine ? colors.ink : colors.surface,
          borderWidth: mine ? 0 : 1,
          borderColor: colors.line,
          borderRadius: 18,
          borderBottomEndRadius: mine ? 6 : 18,
          borderBottomStartRadius: mine ? 18 : 6,
          padding: m.kind === 'image' ? 4 : 12,
          gap: 4,
        }}
      >
        {m.kind === 'image' ? (
          img.data ? <Image source={{ uri: img.data }} style={{ width: 220, height: 220, borderRadius: 14 }} /> : <View style={{ width: 220, height: 220, borderRadius: 14, backgroundColor: colors.sand }} />
        ) : (
          <Text variant="body" color={mine ? 'inkOnDark' : 'ink'}>{m.body}</Text>
        )}
        <Text variant="caption" style={{ fontSize: 11, color: mine ? colors.inkOnDark2 : colors.ink3, alignSelf: 'flex-end', paddingHorizontal: m.kind === 'image' ? 8 : 0 }}>
          {formatClock(m.created_at)}
        </Text>
      </View>
      {mine && seen ? <Text variant="caption" color="ink3" style={{ alignSelf: 'flex-end', fontSize: 11 }}>{t('chat.seen')}</Text> : null}
    </View>
  );
}

