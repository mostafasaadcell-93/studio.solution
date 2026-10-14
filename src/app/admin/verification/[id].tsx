import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { Image, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Photo } from '@/components/app/bits';
import { Button, Notice, Text } from '@/components/ui';
import { LinkText, PageTitle, Panel, useAdminPeople, useInputModal } from '@/features/admin/ui';
import { useReference } from '@/features/reference/hooks';
import { formatUsd } from '@/lib/money';
import { formatPhone } from '@/lib/phone';
import { useSignedUrl } from '@/lib/storage';
import { must, rpc, supabase } from '@/lib/supabase';
import type { CreativeProfile, Package, PortfolioItem } from '@/lib/types';
import { colors } from '@/theme/tokens';

export default function AdminVerificationDetail() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const ref = useReference();
  const modal = useInputModal();
  const people = useAdminPeople([id]);
  const q = useQuery({
    queryKey: ['admin', 'creative', id],
    queryFn: async () => {
      const [p, docs, pf, pk, cats] = await Promise.all([
        supabase.from('creative_profiles').select('*').eq('user_id', id).single(),
        supabase.from('verification_documents').select('kind,storage_path').eq('creative_id', id),
        supabase.from('portfolio_items').select('*').eq('creative_id', id).order('sort'),
        supabase.from('packages').select('*').eq('creative_id', id),
        supabase.from('creative_categories').select('category_id').eq('creative_id', id),
      ]);
      return {
        profile: must(p) as CreativeProfile,
        docs: must(docs) as { kind: string; storage_path: string }[],
        portfolio: must(pf) as PortfolioItem[],
        packages: must(pk) as Package[],
        categories: (must(cats) as { category_id: string }[]).map((c) => c.category_id),
      };
    },
  });
  const person = people?.get(id);
  if (!q.data) return <Text variant="body">{t('common.loading')}</Text>;
  const { profile: c, docs, portfolio, packages, categories } = q.data;
  const done = () => qc.invalidateQueries();

  return (
    <>
      <PageTitle
        title={person?.full_name ?? ''}
        sub={`${c.headline} · ${ref.cityName(c.base_city_id)} · ${formatPhone(person?.phone)}`}
        right={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button label={t('admin.reject')} variant="secondary" onPress={() => modal.ask({ title: t('admin.reject'), label: t('admin.reason'), onSubmit: (r) => rpc('review_creative', { p_creative: id, p_approve: false, p_reason: r }).then(done) })} />
            <Button label={t('admin.approve')} onPress={() => rpc('review_creative', { p_creative: id, p_approve: true }).then(done).then(() => router.back())} />
          </View>
        }
      />
      <Notice tone={c.verification_status === 'approved' ? 'success' : c.verification_status === 'rejected' ? 'danger' : 'info'} title={t(`account.verification_${c.verification_status}`)} body={c.rejection_reason ?? undefined} />
      <Panel title={t('wizard.verifyTitle')} sub={t('admin.signedUrls')}>
        <View style={{ flexDirection: 'row', gap: 16, padding: 20, paddingTop: 0, flexWrap: 'wrap' }}>
          {['id_front', 'id_back', 'selfie'].map((k) => <Doc key={k} label={t(`wizard.doc_${k}`)} path={docs.find((d) => d.kind === k)?.storage_path} />)}
        </View>
      </Panel>
      <Panel title={t('wizard.portfolioTitle')} sub={t('admin.checkContactInPhotos')}>
        <View style={{ flexDirection: 'row', gap: 10, padding: 20, paddingTop: 0, flexWrap: 'wrap' }}>
          {portfolio.map((p) => (
            <View key={p.id} style={{ width: 160, gap: 4 }}>
              <Photo path={p.storage_path} style={{ width: 160, height: 160, borderRadius: 12 }} />
              {p.caption ? <Text variant="caption" color="ink2" numberOfLines={2}>{p.caption}</Text> : null}
            </View>
          ))}
        </View>
      </Panel>
      <View style={{ flexDirection: 'row', gap: 20, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <Panel title={t('dev.segAbout')}>
          <View style={{ padding: 20, paddingTop: 0, gap: 6, maxWidth: 560 }}>
            <Text variant="body">{c.bio}</Text>
            <Text variant="caption" color="ink2">{`${categories.map((x) => ref.categoryName(x)).join(', ')} · ${c.service_governorate_ids.map((g) => ref.governorateName(g)).join(', ')}${c.travels ? ` · ${t('profile.travelsAcross')}` : ''}`}</Text>
            <Text variant="caption" color="ink2" ltr>{`Whish: ${formatPhone(person?.whish)}`}</Text>
          </View>
        </Panel>
        <Panel title={t('wizard.packagesTitle')}>
          <View style={{ padding: 20, paddingTop: 0, gap: 8, minWidth: 360 }}>
            {packages.map((p) => (
              <View key={p.id} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 20 }}>
                <Text variant="body">{`${p.title} · ${ref.categoryName(p.category_id)}`}</Text>
                <Text variant="bodyStrong" ltr>{formatUsd(p.price_usd)}</Text>
              </View>
            ))}
          </View>
        </Panel>
      </View>
      <LinkText onPress={() => router.push(`/creative/${id}`)}>{t('account.viewPublic')}</LinkText>
      {modal.node}
    </>
  );
}

function Doc({ label, path }: { label: string; path?: string }) {
  const url = useSignedUrl('verification', path);
  return (
    <View style={{ gap: 6 }}>
      <Text variant="captionStrong">{label}</Text>
      {url.data ? <Image source={{ uri: url.data }} style={{ width: 260, height: 180, borderRadius: 12, backgroundColor: colors.sand }} resizeMode="contain" /> : <View style={{ width: 260, height: 180, borderRadius: 12, backgroundColor: colors.sand }} />}
    </View>
  );
}
