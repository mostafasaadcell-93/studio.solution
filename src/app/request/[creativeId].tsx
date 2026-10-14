import { router, useLocalSearchParams } from 'expo-router';
import { MapPin } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { LockNotice, Rating, replyTimeLabel } from '@/components/app/bits';
import { DateField, TimeField } from '@/components/app/DatePicker';
import { ErrorState, LoadingState, Screen } from '@/components/app/Screen';
import { Avatar, BottomBar, Button, Card, Checkbox, Chip, Divider, Notice, Radio, ScreenHeader, SelectField, Stepper, Text, useToast } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { useAreaPicker } from '@/features/location/useAreaPicker';
import { useCreativePublic, useRefreshMarket } from '@/features/market/api';
import { useReference } from '@/features/reference/hooks';
import { addDaysIso, todayBeirut } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import { formatUsd } from '@/lib/money';
import { publicUrl } from '@/lib/storage';
import { rpc } from '@/lib/supabase';
import { colors } from '@/theme/tokens';

export const FORMATS = ['vertical_video', 'horizontal_video', 'square_post', 'story', 'print', 'web', 'logo_files', 'raw_files'] as const;
const MAX_QUESTIONS = 5;

/** Budget bands from the creative's starting price P, rounded to $50 (catalog.json). */
function budgetBands(p: number) {
  const r = (x: number) => Math.max(50, Math.round(x / 50) * 50);
  const a = r(p);
  const b = r(p * 1.5);
  const c = r(p * 2);
  return [
    { min: null, max: a },
    { min: a, max: b },
    { min: b, max: c },
    { min: c, max: null },
  ];
}

/** 06-request */
export default function RequestQuote() {
  const { t } = useTranslation();
  const { creativeId, date: dateParam, event: eventParam } = useLocalSearchParams<{ creativeId: string; date?: string; event?: string }>();
  const { profile } = useAuth();
  const q = useCreativePublic(creativeId);
  const ref = useReference();
  const toast = useToast();
  const refreshMarket = useRefreshMarket();

  const [category, setCategory] = useState<string | null>(null);
  const [eventType, setEventType] = useState<string | null>(eventParam || null);
  const [projectType, setProjectType] = useState<string | null>(null);
  const [date, setDate] = useState<string | null>(dateParam || null);
  const [time, setTime] = useState<string | null>(null);
  const [hours, setHours] = useState(6);
  const [area, setArea] = useState<{ gov: string; city: string } | null>(profile?.governorate_id && profile.city_id ? { gov: profile.governorate_id, city: profile.city_id } : null);
  const [quantity, setQuantity] = useState(1);
  const [formats, setFormats] = useState<string[]>([]);
  const [pkg, setPkg] = useState<string | 'custom'>('custom');
  const [band, setBand] = useState<number | null>(null);
  const [questions, setQuestions] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);

  const openArea = useAreaPicker('request-area', (p) => p.governorateId && p.cityId && setArea({ gov: p.governorateId, city: p.cityId }));

  useEffect(() => {
    if (q.data && !category) setCategory(q.data.categories[0] ?? null);
  }, [q.data, category]);

  const cat = ref.category(category);
  const onSite = cat?.work_mode !== 'remote';
  const packages = useMemo(() => (q.data?.packages ?? []).filter((p) => p.category_id === category), [q.data, category]);
  const catQuestions = useMemo(() => (ref.ref?.questions ?? []).filter((x) => x.category_id === category), [ref.ref, category]);
  const bands = budgetBands(Number(q.data?.profile.starting_price_usd ?? 500));

  useEffect(() => {
    // switching service resets service-specific choices
    setPkg('custom');
    setQuestions([]);
    const firstPkg = (q.data?.packages ?? []).find((p) => p.category_id === category);
    if (firstPkg?.hours) setHours(firstPkg.hours);
  }, [category, q.data]);

  if (q.isLoading || ref.isLoading) return <Screen><LoadingState /></Screen>;
  if (q.error || !q.data) return <Screen><ErrorState error={q.error} onRetry={() => q.refetch()} /></Screen>;
  const c = q.data;
  const firstName = c.name.split(' ')[0];

  const missing = !category || !date || (onSite ? !eventType || !time || !area : !projectType || formats.length === 0);

  const send = async () => {
    setTried(true);
    if (missing) return;
    setSending(true);
    setError(null);
    try {
      const b = band !== null ? bands[band] : null;
      await rpc('create_quote_request', {
        p_creative_id: c.id,
        p_category_id: category,
        p_job_date: date,
        p_event_type_id: onSite ? eventType : null,
        p_start_time: onSite ? time : null,
        p_hours: onSite ? hours : null,
        p_governorate_id: onSite ? area?.gov : null,
        p_city_id: onSite ? area?.city : null,
        p_project_type_id: onSite ? null : projectType,
        p_deliverables: onSite ? null : { quantity, formats },
        p_package_id: pkg === 'custom' ? null : pkg,
        p_budget_min: b?.min ?? null,
        p_budget_max: b?.max ?? null,
        p_question_ids: questions,
      });
      await refreshMarket();
      toast.show(t('request.sent'));
      router.replace('/bookings');
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setSending(false);
    }
  };

  const reply = replyTimeLabel(c.profile.median_reply_minutes, t);

  return (
    <Screen
      header={<ScreenHeader title={t('profile.requestQuote')} onBack={() => router.back()} />}
      footer={
        <BottomBar helper={t('request.freeToAsk')}>
          <Button label={t('request.send')} size="lg" fullWidth loading={sending} onPress={send} />
        </BottomBar>
      }
    >
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Avatar name={c.name} id={c.id} uri={publicUrl('avatars', c.avatar_path)} size={42} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="bodyStrong">{c.name}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text variant="caption" color="ink2">{c.profile.headline || ref.categoryName(category)}</Text>
            <Rating avg={c.profile.rating_avg} count={c.profile.rating_count} />
          </View>
        </View>
        {reply ? (
          <View style={{ backgroundColor: colors.successSoft, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 }}>
            <Text variant="captionStrong" style={{ color: colors.success, fontSize: 11.5 }}>{reply}</Text>
          </View>
        ) : null}
      </Card>

      {c.categories.length > 1 ? (
        <Section title={t('request.whichService')}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {c.categories.map((x) => <Chip key={x} label={ref.categoryName(x)} selected={category === x} onPress={() => setCategory(x)} />)}
          </View>
        </Section>
      ) : null}

      {onSite ? (
        <>
          <Section title={t('request.occasion')} error={tried && !eventType}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {(ref.ref?.eventTypes ?? []).map((e) => <Chip key={e.id} label={ref.name(e)} selected={eventType === e.id} onPress={() => setEventType(e.id)} />)}
            </View>
          </Section>
          <Section title={t('request.when')}>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1.3 }}>
                <DateField label={t('request.date')} value={date} onChange={setDate} minDate={addDaysIso(todayBeirut(), 1)} error={tried && !date ? t('request.required') : undefined} />
              </View>
              <View style={{ flex: 1 }}>
                <TimeField label={t('request.start')} value={time} onChange={setTime} error={tried && !time ? t('request.required') : undefined} />
              </View>
            </View>
            <Card style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text variant="bodyStrong">{t('request.coverage')}</Text>
              <Stepper value={hours} onChange={setHours} min={1} max={16} format={(v) => t('common.hours', { count: v })} decrementLabel={t('request.lessHours')} incrementLabel={t('request.moreHours')} />
            </Card>
          </Section>
          <Section title={t('request.where')}>
            <SelectField
              label={t('request.place')}
              icon={MapPin}
              value={area ? `${ref.cityName(area.city)}, ${ref.governorateName(area.gov)}` : undefined}
              placeholder={t('location.choose')}
              error={tried && !area ? t('request.required') : undefined}
              onPress={() => openArea({ gov: area?.gov, city: area?.city, requireCity: true, title: 'event' })}
            />
          </Section>
        </>
      ) : (
        <>
          <Section title={t('request.projectType')} error={tried && !projectType}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {(ref.ref?.projectTypes ?? []).map((e) => <Chip key={e.id} label={ref.name(e)} selected={projectType === e.id} onPress={() => setProjectType(e.id)} />)}
            </View>
          </Section>
          <Section title={t('request.deadline')}>
            <DateField label={t('request.deadline')} value={date} onChange={setDate} minDate={addDaysIso(todayBeirut(), 1)} error={tried && !date ? t('request.required') : undefined} />
          </Section>
          <Section title={t('request.deliverables')} error={tried && formats.length === 0}>
            <Card style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text variant="bodyStrong">{t('request.quantity')}</Text>
              <Stepper value={quantity} onChange={setQuantity} min={1} max={100} />
            </Card>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {FORMATS.map((f) => (
                <Chip key={f} compact label={t(`formats.${f}`)} selected={formats.includes(f)} checkWhenSelected onPress={() => setFormats((x) => (x.includes(f) ? x.filter((y) => y !== f) : [...x, f]))} />
              ))}
            </View>
          </Section>
        </>
      )}

      <Section title={t('request.package')}>
        <Card padded={false}>
          {packages.map((p, i) => (
            <View key={p.id}>
              {i > 0 ? <Divider /> : null}
              <View style={{ paddingHorizontal: 14 }}>
                <Radio
                  selected={pkg === p.id}
                  onSelect={() => {
                    setPkg(p.id);
                    if (p.hours) setHours(p.hours);
                  }}
                  label={p.title}
                  sublabel={[p.hours ? t('common.hours', { count: p.hours }) : null, ...p.deliverables].filter(Boolean).slice(0, 3).join(' · ')}
                  trailing={formatUsd(p.price_usd)}
                />
              </View>
            </View>
          ))}
          {packages.length ? <Divider /> : null}
          <View style={{ paddingHorizontal: 14 }}>
            <Radio selected={pkg === 'custom'} onSelect={() => setPkg('custom')} label={t('request.custom')} sublabel={t('request.customBody', { name: firstName })} />
          </View>
        </Card>
      </Section>

      <Section title={t('request.budget')}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {bands.map((b, i) => (
            <Chip
              key={i}
              compact
              selected={band === i}
              onPress={() => setBand(band === i ? null : i)}
              label={b.min == null ? t('explore.under', { n: b.max?.toLocaleString('en-US') }) : b.max == null ? t('explore.over', { n: b.min.toLocaleString('en-US') }) : `$${b.min.toLocaleString('en-US')} – ${b.max.toLocaleString('en-US')}`}
            />
          ))}
        </View>
      </Section>

      {catQuestions.length ? (
        <Section title={t('request.questionsFor', { name: firstName })}>
          <Card style={{ paddingVertical: 4 }}>
            {catQuestions.map((x) => (
              <Checkbox
                key={x.id}
                checked={questions.includes(x.id)}
                label={ref.questionText(x.id)}
                onChange={(v) => setQuestions((s) => (v ? (s.length >= MAX_QUESTIONS ? s : [...s, x.id]) : s.filter((y) => y !== x.id)))}
              />
            ))}
          </Card>
        </Section>
      ) : null}

      <LockNotice />
      {tried && missing ? <Notice tone="warning" title={t('request.fillRequired')} /> : null}
      {error ? <Notice tone="danger" title={error} /> : null}
    </Screen>
  );
}

function Section({ title, children, error }: { title: string; children: React.ReactNode; error?: boolean }) {
  return (
    <View style={{ gap: 10 }}>
      <Text variant="heading" color={error ? 'danger' : 'ink'}>{title}</Text>
      {children}
    </View>
  );
}
