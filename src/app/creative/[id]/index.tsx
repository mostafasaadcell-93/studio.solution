import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft, Flag, Heart, MapPin, Share2, Star, Zap } from 'lucide-react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { ScrollView, Share, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { LockNotice, Photo, Rating, replyTimeLabel } from '@/components/app/bits';
import { ErrorState, LoadingState } from '@/components/app/Screen';
import {
  Avatar, BottomBar, Button, Card, Chip, Divider, IconButton, Notice, PressableScale, Segmented, Sheet, Text, TextField, VerifiedBadge, useToast,
} from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { ContactSafeTextField, useContactFilter } from '@/components/app/ContactSafeTextField';
import { badgeLabels } from '@/features/market/badges';
import { useCreativePublic, useFavorites, usePeople, useToggleFavorite, type CreativePublic } from '@/features/market/api';
import { useReference } from '@/features/reference/hooks';
import { formatDate } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import { formatUsd } from '@/lib/money';
import { publicUrl } from '@/lib/storage';
import { rpc, supabase } from '@/lib/supabase';
import type { Review } from '@/lib/types';
import { colors, radius } from '@/theme/tokens';

type Tab = 'portfolio' | 'packages' | 'reviews' | 'about';

/** 05-creative-profile */
export default function CreativeProfileScreen() {
  const { t } = useTranslation();
  const { id, date, event, tab: startTab } = useLocalSearchParams<{ id: string; date?: string; event?: string; tab?: string }>();
  const { profile, userId } = useAuth();
  const q = useCreativePublic(id);
  const ref = useReference();
  const favs = useFavorites().data;
  const toggleFav = useToggleFavorite();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>(() => (['portfolio', 'packages', 'reviews', 'about'].includes(startTab ?? '') ? (startTab as Tab) : 'portfolio'));

  if (q.isLoading) return <SafeAreaView style={{ flex: 1, backgroundColor: colors.paper, padding: 20 }}><LoadingState /></SafeAreaView>;
  if (q.error || !q.data) return <SafeAreaView style={{ flex: 1, backgroundColor: colors.paper }}><ErrorState error={q.error} onRetry={() => q.refetch()} /></SafeAreaView>;

  const c = q.data;
  const p = c.profile;
  const isClient = profile?.role === 'client';
  const isMe = userId === id;
  const saved = !!favs?.has(c.id);
  const reply = replyTimeLabel(p.median_reply_minutes, t);
  const baseGov = ref.city(p.base_city_id)?.governorate_id;

  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={{ height: 300 }}>
          <Photo path={c.portfolio[0]?.storage_path} seed={c.id} style={{ width: '100%', height: 300 }} />
          <View style={{ position: 'absolute', top: insets.top + 8, start: 20, end: 20, flexDirection: 'row', justifyContent: 'space-between' }}>
            <IconButton icon={ChevronLeft} directional accessibilityLabel={t('common.back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <IconButton icon={Share2} accessibilityLabel={t('profile.share')} onPress={() => Share.share({ message: t('profile.shareText', { name: c.name }) })} />
              {isClient ? (
                <PressableScale accessibilityRole="button" accessibilityLabel={t('common.favorite')} accessibilityState={{ selected: saved }} onPress={() => toggleFav.mutate({ id: c.id, saved })} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' }}>
                  <Heart size={20} color={saved ? colors.amber : colors.ink} fill={saved ? colors.amber : 'transparent'} />
                </PressableScale>
              ) : null}
            </View>
          </View>
        </View>

        <View style={{ marginTop: -28, backgroundColor: colors.paper, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, paddingHorizontal: 20, gap: 18 }}>
          <View style={{ marginTop: -40 }}>
            <Avatar name={c.name} id={c.id} uri={publicUrl('avatars', c.avatar_path)} size={80} ring />
          </View>
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text variant="title" style={{ flexShrink: 1 }}>{c.name}</Text>
              {p.verification_status === 'approved' ? <VerifiedBadge size={20} label={t('common.verified')} /> : null}
            </View>
            {p.headline ? <Text variant="body" color="ink2">{p.headline}</Text> : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <MapPin size={15} color={colors.ink2} />
              <Text variant="caption" color="ink2">
                {[`${ref.cityName(p.base_city_id)}, ${ref.governorateName(baseGov)}`, p.travels ? t('profile.travelsAcross') : null].filter(Boolean).join(' · ')}
              </Text>
            </View>
          </View>

          <Card style={{ flexDirection: 'row', paddingVertical: 14 }}>
            <Stat value={p.rating_count ? `★ ${Number(p.rating_avg).toFixed(1)}` : '—'} label={t('profile.reviewsCount', { count: p.rating_count })} />
            <View style={{ width: 1, backgroundColor: colors.lineSoft }} />
            <Stat value={String(p.jobs_done)} label={t('profile.jobsDone')} />
            <View style={{ width: 1, backgroundColor: colors.lineSoft }} />
            <Stat value={reply ? reply.replace(/^\D+/, '~') : '—'} label={t('profile.replyTime')} />
          </Card>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {c.categories.map((cat) => (
              <View key={cat} style={{ backgroundColor: colors.sand, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6 }}>
                <Text variant="captionStrong">{ref.categoryName(cat)}</Text>
              </View>
            ))}
            {p.languages.length ? (
              <View style={{ backgroundColor: colors.sand, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6 }}>
                <Text variant="captionStrong">{p.languages.map((l) => t(`languages.${l}`)).join(' · ')}</Text>
              </View>
            ) : null}
          </View>

          {badgeLabels(p, t).length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {badgeLabels(p, t).map((b) => (
                <View key={b.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.successSoft, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6 }}>
                  {b.key === 'topRated' ? <Star size={13} color={colors.success} fill={colors.success} /> : <Zap size={13} color={colors.success} fill={colors.success} />}
                  <Text variant="captionStrong" color="success">{b.label}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {p.verification_status !== 'approved' ? <Notice tone="warning" title={t('profile.notVisibleYet')} /> : null}

          <Segmented
            options={[
              { value: 'portfolio', label: t('dev.segPortfolio') },
              { value: 'packages', label: t('dev.segPackages') },
              { value: 'reviews', label: t('dev.segReviews') },
              { value: 'about', label: t('dev.segAbout') },
            ]}
            value={tab}
            onChange={setTab}
          />

          {tab === 'portfolio' ? <PortfolioTab c={c} /> : null}
          {tab === 'packages' ? <PackagesTab c={c} /> : null}
          {tab === 'reviews' ? <ReviewsTab c={c} canReply={isMe} /> : null}
          {tab === 'about' ? <AboutTab c={c} canReport={!isMe && !!userId} /> : null}

          {isClient ? <LockNotice /> : null}
        </View>
      </ScrollView>
      {isClient && p.verification_status === 'approved' ? (
        <BottomBar style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View>
            <Text variant="caption" color="ink3">{t('common.from')}</Text>
            <Text variant="heading" ltr style={{ fontSize: 20 }}>{formatUsd(p.starting_price_usd ?? 0)}</Text>
          </View>
          <Button
            label={t('profile.requestQuote')}
            size="lg"
            style={{ flex: 1 }}
            fullWidth
            disabled={!p.accepting_requests}
            onPress={() => router.push({ pathname: '/request/[creativeId]', params: { creativeId: c.id, date: date ?? '', event: event ?? '' } })}
          />
        </BottomBar>
      ) : null}
    </View>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <Text variant="heading" ltr>{value}</Text>
      <Text variant="caption" color="ink2" align="center">{label}</Text>
    </View>
  );
}

function PortfolioTab({ c }: { c: CreativePublic }) {
  const { t } = useTranslation();
  const items = c.portfolio;
  if (!items.length) return <Text variant="body" color="ink2">{t('profile.noPhotos')}</Text>;
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {items.slice(0, 9).map((it, i) => (
          <PressableScale key={it.id} accessibilityRole="imagebutton" accessibilityLabel={it.caption || t('wizard.photoN', { n: i + 1 })} onPress={() => router.push({ pathname: '/creative/[id]/portfolio', params: { id: c.id, start: String(i) } })} style={{ width: '32%', flexGrow: 1 }}>
            <Photo path={it.storage_path} style={{ width: '100%', aspectRatio: 1, borderRadius: 14 }} />
          </PressableScale>
        ))}
      </View>
      {items.length > 9 ? <Button label={t('profile.seeAllPhotos', { count: items.length })} variant="secondary" fullWidth onPress={() => router.push({ pathname: '/creative/[id]/portfolio', params: { id: c.id, start: '0' } })} /> : null}
    </View>
  );
}

function PackagesTab({ c }: { c: CreativePublic }) {
  const { t } = useTranslation();
  const ref = useReference();
  if (!c.packages.length) return <Text variant="body" color="ink2">{t('profile.noPackages')}</Text>;
  return (
    <View style={{ gap: 10 }}>
      {c.packages.map((p) => (
        <Card key={p.id} style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text variant="bodyStrong">{p.title}</Text>
              <Text variant="caption" color="ink3">{ref.categoryName(p.category_id)}</Text>
            </View>
            <Text variant="heading" ltr>{formatUsd(p.price_usd)}</Text>
          </View>
          <Text variant="caption" color="ink2">
            {[p.hours ? t('common.hours', { count: p.hours }) : null, p.description, ...p.deliverables].filter(Boolean).join(' · ')}
          </Text>
        </Card>
      ))}
      <Text variant="caption" color="ink3">{t('profile.packagesNote')}</Text>
    </View>
  );
}

function ReviewsTab({ c, canReply }: { c: CreativePublic; canReply: boolean }) {
  const { t } = useTranslation();
  const people = usePeople(c.reviews.map((r) => r.client_id));
  const sheet = useRef<BottomSheetModal>(null);
  const [replyTo, setReplyTo] = useState<Review | null>(null);
  if (!c.reviews.length) return <Text variant="body" color="ink2">{t('profile.noReviews')}</Text>;
  const waiting = canReply ? c.reviews.filter((r) => !r.creative_reply).length : 0;
  return (
    <View style={{ gap: 10 }}>
      <Rating avg={c.profile.rating_avg} count={c.profile.rating_count} size={16} />
      {waiting ? <Notice tone="info" title={t('review.awaitingReply', { count: waiting })} /> : null}
      {c.reviews.map((r) => {
        const who = people.get(r.client_id)?.display_name ?? t('profile.client');
        return (
          <Card key={r.id} style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Avatar name={who} id={r.client_id} size={38} />
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong">{who}</Text>
                <Text variant="caption" color="ink3">{formatDate(r.created_at.slice(0, 10), { weekday: false, year: true })}</Text>
              </View>
              <View style={{ flexDirection: 'row' }} accessible accessibilityLabel={t('review.stars', { count: r.rating })}>
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star key={i} size={14} color={colors.star} fill={i < r.rating ? colors.star : 'transparent'} />
                ))}
              </View>
            </View>
            {r.tags.length ? <Text variant="caption" color="ink2">{r.tags.map((x) => t(`review.tag_${x}`)).join(' · ')}</Text> : null}
            {r.body ? <Text variant="body">{r.body}</Text> : null}
            {r.creative_reply ? (
              <View style={{ backgroundColor: colors.surfaceTint, borderRadius: 12, padding: 10 }}>
                <Text variant="captionStrong">{t('review.replyFrom', { name: c.name.split(' ')[0] })}</Text>
                <Text variant="caption" color="ink2">{r.creative_reply}</Text>
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <Text variant="captionStrong" color="success">{t('review.bookedHere')}</Text>
              {canReply && !r.creative_reply ? (
                <Button label={t('review.reply')} variant="secondary" size="sm" onPress={() => { setReplyTo(r); sheet.current?.present(); }} />
              ) : null}
            </View>
          </Card>
        );
      })}
      {canReply ? (
        <Sheet ref={sheet} title={t('review.replyTitle', { name: replyTo ? (people.get(replyTo.client_id)?.display_name ?? t('profile.client')) : '' })}>
          {replyTo ? <ReplyForm key={replyTo.id} review={replyTo} creativeId={c.id} onDone={() => sheet.current?.dismiss()} /> : null}
        </Sheet>
      ) : null}
    </View>
  );
}

function ReplyForm({ review, creativeId, onDone }: { review: Review; creativeId: string; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const qc = useQueryClient();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const { blocked } = useContactFilter(text);
  const send = async () => {
    setSending(true);
    try {
      const res = await rpc<{ ok: boolean; error?: string }>('reply_review', { p_review: review.id, p_reply: text.trim() });
      if (!res.ok) throw new Error(res.error ?? 'GENERIC');
      await qc.invalidateQueries({ queryKey: ['creative', creativeId] });
      toast.show(t('review.replySent'));
      onDone();
    } catch (e) {
      toast.show(errorMessage(e, t));
    } finally {
      setSending(false);
    }
  };
  return (
    <View style={{ gap: 12 }}>
      {review.body ? <Text variant="caption" color="ink2" numberOfLines={3}>{`“${review.body}”`}</Text> : null}
      <ContactSafeTextField label={t('review.reply')} value={text} onChangeText={setText} multiline maxLength={500} helper={t('review.replyHelper')} />
      <Button label={t('review.replySend')} fullWidth loading={sending} disabled={blocked || text.trim().length < 2} onPress={send} />
    </View>
  );
}

function AboutTab({ c, canReport }: { c: CreativePublic; canReport: boolean }) {
  const { t } = useTranslation();
  const ref = useReference();
  const toast = useToast();
  const { userId } = useAuth();
  const sheet = useRef<BottomSheetModal>(null);
  const [reason, setReason] = useState<'contact_in_photos' | 'fake_profile' | 'inappropriate' | 'other'>('contact_in_photos');
  const [details, setDetails] = useState('');
  const [sending, setSending] = useState(false);
  const p = c.profile;
  return (
    <View style={{ gap: 14 }}>
      {p.bio ? <Text variant="body">{p.bio}</Text> : null}
      <Card padded={false}>
        <Row label={t('profile.experience')} value={p.years_experience != null ? t('profile.years', { count: p.years_experience }) : '—'} />
        <Divider />
        <Row label={t('profile.serves')} value={p.service_governorate_ids.map((g) => ref.governorateName(g)).join(', ') || '—'} />
        <Divider />
        <Row label={t('profile.memberSince')} value={formatDate(p.created_at.slice(0, 10), { weekday: false, year: true })} />
      </Card>
      {canReport ? (
        <PressableScale accessibilityRole="button" onPress={() => sheet.current?.present()} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 }}>
          <Flag size={16} color={colors.danger} />
          <Text variant="label" color="danger">{t('profile.report')}</Text>
        </PressableScale>
      ) : null}
      <Sheet ref={sheet} title={t('profile.report')}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {(['contact_in_photos', 'fake_profile', 'inappropriate', 'other'] as const).map((r) => (
            <Chip key={r} compact label={t(`report.${r}`)} selected={reason === r} onPress={() => setReason(r)} />
          ))}
        </View>
        <TextField label={t('report.details')} value={details} onChangeText={setDetails} multiline maxLength={500} />
        <Button
          label={t('report.send')}
          fullWidth
          loading={sending}
          onPress={async () => {
            setSending(true);
            const { error } = await supabase.from('reports').insert({ reporter_id: userId!, target_user_id: c.id, reason, details: details.trim() });
            setSending(false);
            sheet.current?.dismiss();
            toast.show(error ? errorMessage(error, t) : t('report.thanks'));
          }}
        />
      </Sheet>
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', padding: 14, gap: 12 }}>
      <Text variant="body" color="ink2">{label}</Text>
      <Text variant="bodyStrong" style={{ flexShrink: 1, textAlign: 'right' }}>{value}</Text>
    </View>
  );
}
