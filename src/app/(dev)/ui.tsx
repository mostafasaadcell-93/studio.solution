import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { Bookmark, Calendar, Camera, Compass, House, MapPin, MessageCircle, SlidersHorizontal, User, Wallet } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Avatar,
  BottomBar,
  Button,
  Card,
  Checkbox,
  Chip,
  CreativeCard,
  CreativeTile,
  DarkCard,
  Divider,
  DroneIcon,
  EmptyState,
  FilterChip,
  Logo,
  Notice,
  Radio,
  SearchField,
  Segmented,
  SelectField,
  Sheet,
  Skeleton,
  StatusPill,
  Stepper,
  Switch,
  TabBar,
  Text,
  TextField,
  Timeline,
  useToast,
  type CreativeSummary,
} from '@/components/ui';
import { useLanguage } from '@/i18n';
import { formatUsd } from '@/lib/money';
import { colors, screenPadding } from '@/theme/tokens';

// Dev-only screen: every UI primitive in every variant.

const photos = {
  gold: require('@/assets/placeholders/gold-l.jpg'),
  sea: require('@/assets/placeholders/sea-p.jpg'),
  rose: require('@/assets/placeholders/rose-p.jpg'),
  dusk: require('@/assets/placeholders/dusk-l.jpg'),
};

const demoCreative: CreativeSummary = {
  id: 'demo-1',
  name: 'Karim Haddad',
  verified: true,
  category: 'Wedding photographer',
  city: 'Batroun',
  fromPrice: 900,
  rating: 4.9,
  reviewCount: 126,
  jobsDone: 212,
  replyTime: 'Replies in ~3h',
  photos: [photos.gold, photos.sea, photos.rose],
  badges: [
    { label: 'Free on your date', tone: 'success' },
    { label: 'Drone add-on', tone: 'sand' },
  ],
};

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 12 }}>
      <Text variant="overline" color="ink3">
        {title}
      </Text>
      {children}
    </View>
  );
}

const Row = ({ children }: { children: ReactNode }) => (
  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>{children}</View>
);

export default function UiGallery() {
  const { t } = useTranslation();
  const { language, setLanguage } = useLanguage();
  const toast = useToast();
  const sheetRef = useRef<BottomSheetModal>(null);

  const [chip, setChip] = useState('Wedding');
  const [search, setSearch] = useState('Wedding photographer');
  const [note, setNote] = useState('');
  const [hours, setHours] = useState(8);
  const [seg, setSeg] = useState<'portfolio' | 'packages' | 'reviews' | 'about'>('portfolio');
  const [yesNo, setYesNo] = useState<'yes' | 'no'>('yes');
  const [accepting, setAccepting] = useState(true);
  const [drone, setDrone] = useState(true);
  const [pkg, setPkg] = useState<'essential' | 'full'>('essential');
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState('home');

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.paper }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: screenPadding, gap: 28, paddingBottom: 40 }}>
        <View style={{ gap: 14 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Logo />
            <Segmented
              compact
              options={[
                { value: 'en', label: 'EN' },
                { value: 'ar', label: 'ع' },
              ]}
              value={language}
              onChange={(v) => setLanguage(v)}
            />
          </View>
          <Text variant="display">{t('dev.galleryTitle')}</Text>
          <Text variant="body" color="ink2">
            {t('dev.gallerySubtitle')}
          </Text>
        </View>

        <Section title={t('dev.buttons')}>
          <Button label={t('dev.primary')} size="lg" fullWidth trailing={<Text variant="bodyStrong" color="surface" ltr>{`· ${formatUsd(360)}`}</Text>} />
          <Row>
            <Button label={t('dev.secondary')} variant="secondary" />
            <Button label={t('dev.ghost')} variant="ghost" />
            <Button label={t('dev.destructive')} variant="destructive" />
          </Row>
          <DarkCard style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View>
              <Text variant="caption" color="inkOnDark2">
                Available to withdraw
              </Text>
              <Text variant="money" color="inkOnDark" ltr>
                {formatUsd(2340)}
              </Text>
            </View>
            <Button label={t('dev.accent')} variant="accent" size="md" />
          </DarkCard>
          <Row>
            <Button
              label={t('dev.loadingBtn')}
              loading={loading}
              onPress={() => {
                setLoading(true);
                setTimeout(() => setLoading(false), 1500);
              }}
            />
            <Button label={t('dev.small')} size="sm" icon={Camera} />
            <Button label={t('dev.small')} size="sm" variant="secondary" disabled />
          </Row>
        </Section>

        <Section title={t('dev.chips')}>
          <Row>
            {['Wedding', 'Engagement', 'Birthday', 'Corporate'].map((c) => (
              <Chip key={c} label={c} selected={chip === c} onPress={() => setChip(c)} />
            ))}
          </Row>
          <Row>
            <FilterChip label="Filters" count={3} icon={SlidersHorizontal} filled />
            <FilterChip label="North" active />
            <FilterChip label="Sat 14 Nov" />
            <Chip label="Baabda" selected checkWhenSelected compact />
          </Row>
          <Row>
            <StatusPill tone="requested" label={t('status.requested')} />
            <StatusPill tone="quoted" label={t('status.quoted')} />
            <StatusPill tone="confirmed" label={t('status.confirmed')} />
            <StatusPill tone="balanceDue" label={t('status.balanceDue')} />
            <StatusPill tone="held" label={t('status.held')} />
            <StatusPill tone="released" label={t('status.released')} />
            <StatusPill tone="disputed" label={t('status.disputed')} />
            <StatusPill tone="cancelled" label={t('status.cancelled')} />
          </Row>
        </Section>

        <Section title={t('dev.inputs')}>
          <SearchField value={search} onChangeText={setSearch} onClear={() => setSearch('')} placeholder={t('dev.searchPlaceholder')} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <TextField label={t('dev.dateLabel')} value={t('dev.dateValue')} editable={false} />
            </View>
            <View style={{ flex: 1 }}>
              <SelectField label={t('dev.selectLabel')} value={t('dev.selectValue')} icon={MapPin} onPress={() => sheetRef.current?.present()} />
            </View>
          </View>
          <TextField label={t('dev.noteLabel')} placeholder={t('dev.notePlaceholder')} value={note} onChangeText={setNote} maxLength={200} maxLengthCounter multiline />
          <TextField label={t('dev.errorLabel')} value="71 234 567" error={t('dev.errorMessage')} prefix="+961" ltr />
          <TextField label="Price" value="1,200" prefix="$" keyboardType="numeric" ltr />
        </Section>

        <Section title={t('dev.controls')}>
          <Card style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text variant="bodyStrong">{t('dev.coverage')}</Text>
            <Stepper value={hours} onChange={setHours} min={1} max={16} format={(v) => t('common.hours', { count: v })} />
          </Card>
          <Segmented
            options={[
              { value: 'portfolio', label: t('dev.segPortfolio') },
              { value: 'packages', label: t('dev.segPackages') },
              { value: 'reviews', label: t('dev.segReviews') },
              { value: 'about', label: t('dev.segAbout') },
            ]}
            value={seg}
            onChange={setSeg}
          />
          <Card style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 }}>
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong">{t('dev.accepting')}</Text>
                <Text variant="caption" color="ink2">
                  {t('dev.acceptingHint')}
                </Text>
              </View>
              <Switch value={accepting} onChange={setAccepting} accessibilityLabel={t('dev.accepting')} />
            </View>
            <Divider />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text variant="bodyStrong">{t('dev.checkbox')}?</Text>
              <Segmented
                compact
                options={[
                  { value: 'yes', label: t('common.yes') },
                  { value: 'no', label: t('common.no') },
                ]}
                value={yesNo}
                onChange={setYesNo}
              />
            </View>
            <Divider />
            <Checkbox checked={drone} onChange={setDrone} label={t('dev.checkbox')} />
            <Divider />
            <Radio selected={pkg === 'essential'} onSelect={() => setPkg('essential')} label={t('dev.radio')} sublabel="6 hours · 400+ photos" trailing={formatUsd(900)} />
            <Radio selected={pkg === 'full'} onSelect={() => setPkg('full')} label="Full day" sublabel="10 hours · 2 photographers" trailing={formatUsd(1500)} />
          </Card>
        </Section>

        <Section title={t('dev.cards')}>
          <Card>
            <Text variant="bodyStrong">{t('dev.cardTitle')}</Text>
            <Text variant="caption" color="ink2">
              {t('dev.cardBody')}
            </Text>
          </Card>
          <DarkCard style={{ gap: 6 }}>
            <Text variant="heading" color="inkOnDark">
              {t('dev.darkTitle')}
            </Text>
            <Text variant="caption" color="inkOnDark2">
              {t('dev.darkBody')}
            </Text>
          </DarkCard>
          <Notice tone="amber" title={t('dev.noticeAmberTitle')} body={t('dev.noticeAmberBody')} />
          <Notice tone="success" title={t('dev.noticeSuccessTitle')} body={t('dev.noticeSuccessBody')} />
          <Notice tone="info" title={t('dev.noticeInfoTitle')} body={t('dev.noticeInfoBody')} />
          <Notice tone="warning" title={t('dev.noticeWarningTitle')} body={t('dev.noticeWarningBody')} icon={Calendar} action={<Button label="Pay" size="sm" />} />
        </Section>

        <Section title={t('dev.avatars')}>
          <Row>
            <Avatar name="Karim Haddad" size={38} />
            <Avatar name="Maya Khoury" size={42} />
            <Avatar name="Rana K" size={48} />
            <Avatar name="Nour Fakhoury" size={80} ring />
            <DroneIcon />
          </Row>
        </Section>

        <Section title={t('dev.creatives')}>
          <CreativeCard creative={{ ...demoCreative, saved }} onToggleSave={() => setSaved((s) => !s)} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>
            <CreativeTile creative={{ ...demoCreative, photos: [photos.dusk] }} />
            <CreativeTile creative={{ ...demoCreative, id: 'demo-2', name: 'Maya Khoury', category: 'Photo & video', city: 'Beirut', fromPrice: 650, photos: [photos.rose] }} />
          </ScrollView>
        </Section>

        <Section title={t('dev.timeline')}>
          <Card>
            <Timeline
              steps={[
                { title: t('dev.tlRequest'), subtitle: 'Fri 2 Oct', state: 'done' },
                { title: t('dev.tlQuote'), subtitle: 'Sat 3 Oct', state: 'done' },
                { title: t('dev.tlDeposit'), subtitle: 'Sat 3 Oct · contact unlocked', state: 'done' },
                { title: t('dev.tlBalance'), subtitle: 'Due Wed 11 Nov', state: 'current' },
                { title: t('dev.tlJob'), subtitle: 'Sat 14 Nov', state: 'upcoming' },
              ]}
            />
          </Card>
        </Section>

        <Section title={t('dev.feedback')}>
          <Card>
            <EmptyState title={t('dev.emptyTitle')} body={t('dev.emptyBody')} actionLabel={t('dev.emptyAction')} />
          </Card>
          <Card style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <Skeleton width={42} height={42} radius={21} />
              <View style={{ flex: 1, gap: 6 }}>
                <Skeleton width="60%" height={14} />
                <Skeleton width="40%" height={12} />
              </View>
            </View>
            <Skeleton height={140} radius={16} />
          </Card>
          <Row>
            <Button label={t('dev.showToast')} variant="secondary" onPress={() => toast.show(t('dev.toastText'))} />
            <Button label={t('dev.openSheet')} variant="secondary" onPress={() => sheetRef.current?.present()} />
          </Row>
        </Section>

        <View style={{ marginHorizontal: -screenPadding, gap: 16 }}>
          <BottomBar helper={t('dev.bottomBarHelper')}>
            <Button label={t('dev.sendRequest')} size="lg" fullWidth />
          </BottomBar>
          <TabBar
            activeKey={tab}
            onSelect={setTab}
            items={[
              { key: 'home', label: t('tabs.home'), icon: House },
              { key: 'explore', label: t('tabs.explore'), icon: Compass },
              { key: 'bookings', label: t('tabs.bookings'), icon: Bookmark, badge: 2 },
              { key: 'messages', label: t('tabs.messages'), icon: MessageCircle },
              { key: 'profile', label: t('tabs.profile'), icon: User },
            ]}
          />
          <TabBar
            activeKey="wallet"
            onSelect={() => {}}
            items={[
              { key: 'wallet', label: 'Wallet', icon: Wallet },
              { key: 'calendar', label: 'Calendar', icon: Calendar, badge: 3 },
            ]}
          />
        </View>
      </ScrollView>

      <Sheet ref={sheetRef} title={t('dev.sheetTitle')}>
        <Text variant="body" color="ink2">
          {t('dev.sheetBody')}
        </Text>
        <Row>
          {['Beirut', 'Mount Lebanon', 'North', 'South', 'Bekaa'].map((g) => (
            <Chip key={g} label={g} selected={g === 'North'} />
          ))}
        </Row>
        <Button label={t('common.close')} fullWidth onPress={() => sheetRef.current?.dismiss()} />
      </Sheet>
    </SafeAreaView>
  );
}
