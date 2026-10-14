import { router } from 'expo-router';
import { Inbox } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Countdown, QuoteStatusPill, RequestStatusPill } from '@/components/app/bits';
import { QueryView, Screen } from '@/components/app/Screen';
import { Avatar, Card, EmptyState, PressableScale, Segmented, Text } from '@/components/ui';
import { useMyRequests, usePeople, useRefreshMarket } from '@/features/market/api';
import { jobLine, jobTitle } from '@/features/market/format';
import { useReference } from '@/features/reference/hooks';
import { formatUsd } from '@/lib/money';
import { publicUrl } from '@/lib/storage';

type Seg = 'new' | 'quoted' | 'closed';

export default function CreativeRequests() {
  const { t } = useTranslation();
  const [seg, setSeg] = useState<Seg>('new');
  const q = useMyRequests('creative');
  const ref = useReference();
  const refresh = useRefreshMarket();
  const people = usePeople((q.data ?? []).map((r) => r.client_id));
  const now = new Date();
  const groups = {
    new: (q.data ?? []).filter((r) => r.status === 'pending' && new Date(r.expires_at) > now),
    quoted: (q.data ?? []).filter((r) => r.status === 'quoted'),
    closed: (q.data ?? []).filter((r) => !['pending', 'quoted'].includes(r.status) || (r.status === 'pending' && new Date(r.expires_at) <= now)),
  };
  const list = groups[seg];

  return (
    <Screen onRefresh={refresh} refreshing={q.isRefetching}>
      <Text variant="title">{t('ctabs.requests')}</Text>
      <Segmented
        options={[
          { value: 'new', label: `${t('requests.new')}${groups.new.length ? ` · ${groups.new.length}` : ''}` },
          { value: 'quoted', label: t('requests.quoted') },
          { value: 'closed', label: t('requests.closed') },
        ]}
        value={seg}
        onChange={setSeg}
      />
      <QueryView query={q}>
        {() =>
          list.length === 0 ? (
            <EmptyState icon={Inbox} title={t(`requests.empty_${seg}`)} />
          ) : (
            <View style={{ gap: 12 }}>
              {list.map((r) => {
                const who = people.get(r.client_id);
                const quote = r.quotes.find((x) => x.status === 'sent') ?? r.quotes[0];
                return (
                  <PressableScale key={r.id} accessibilityRole="button" onPress={() => router.push(`/quote/send/${r.id}`)}>
                    <Card style={{ gap: 10 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        <Avatar name={who?.display_name ?? '…'} id={r.client_id} uri={publicUrl('avatars', who?.avatar_path)} size={42} />
                        <View style={{ flex: 1 }}>
                          <Text variant="bodyStrong">{`${who?.display_name ?? ''} · ${jobTitle(r, ref)}`}</Text>
                          <Text variant="caption" color="ink2">{jobLine(r, ref, t)}</Text>
                        </View>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                        {seg === 'new' ? <Countdown to={r.expires_at} kind="reply" /> : seg === 'quoted' && quote ? <Text variant="bodyStrong" ltr>{formatUsd(quote.price_usd)}</Text> : <RequestStatusPill status={r.status} />}
                        {seg === 'quoted' && quote ? <Countdown to={quote.valid_until} kind="expires" /> : seg === 'closed' && quote ? <QuoteStatusPill status={quote.status} /> : null}
                      </View>
                    </Card>
                  </PressableScale>
                );
              })}
            </View>
          )
        }
      </QueryView>
    </Screen>
  );
}
