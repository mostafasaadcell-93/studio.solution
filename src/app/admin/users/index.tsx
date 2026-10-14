import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Chip, SearchField, StatusPill, Text } from '@/components/ui';
import { PageTitle, Panel, Table } from '@/features/admin/ui';
import { formatDate } from '@/lib/dates';
import { must, supabase } from '@/lib/supabase';
import type { Profile } from '@/lib/types';

export default function AdminUsers() {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'client' | 'creative' | 'suspended'>('all');
  const q = useQuery({
    queryKey: ['admin', 'users', search, filter],
    queryFn: async () => {
      let query = supabase.from('profiles').select('*').order('created_at', { ascending: false }).limit(100);
      if (filter === 'client' || filter === 'creative') query = query.eq('role', filter);
      if (filter === 'suspended') query = query.in('status', ['suspended', 'banned']);
      const s = search.trim();
      if (s) {
        const digits = s.replace(/\D/g, '');
        if (digits.length >= 5) {
          const ids = ((await supabase.from('private_contacts').select('user_id').ilike('phone_e164', `%${digits}%`)).data ?? []) as { user_id: string }[];
          query = query.in('id', ids.map((x) => x.user_id));
        } else query = query.ilike('full_name', `%${s}%`);
      }
      return must(await query) as Profile[];
    },
  });
  return (
    <>
      <PageTitle title={t('admin.users')} />
      <View style={{ maxWidth: 520 }}>
        <SearchField value={search} onChangeText={setSearch} onClear={() => setSearch('')} placeholder={t('admin.searchUsers')} />
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {(['all', 'client', 'creative', 'suspended'] as const).map((f) => <Chip key={f} compact label={t(`admin.filter_${f}`)} selected={filter === f} onPress={() => setFilter(f)} />)}
      </View>
      <Panel title={t('admin.resultsN', { count: q.data?.length ?? 0 })}>
        <Table
          rows={q.data ?? []}
          keyOf={(p) => p.id}
          onRowPress={(p) => router.push(`/admin/users/${p.id}`)}
          columns={[
            { key: 'n', label: t('auth.fullName'), flex: 1.4, render: (p) => <Text variant="bodyStrong">{p.full_name}{p.is_admin ? ' · admin' : ''}</Text> },
            { key: 'r', label: t('admin.role'), flex: 0.7, render: (p) => <Text variant="body">{t(`auth.role${p.role === 'client' ? 'Client' : 'Creative'}`)}</Text> },
            { key: 's', label: t('admin.strikes'), flex: 0.5, render: (p) => <Text variant="bodyStrong" color={p.strikes ? 'danger' : 'ink3'} ltr>{String(p.strikes)}</Text> },
            { key: 'st', label: t('admin.status'), flex: 0.7, render: (p) => <StatusPill tone={p.status === 'active' ? 'confirmed' : 'disputed'} label={t(`userStatus.${p.status}`)} /> },
            { key: 'c', label: t('admin.joined'), flex: 0.8, render: (p) => <Text variant="caption" color="ink2">{formatDate(p.created_at.slice(0, 10), { weekday: false, year: true })}</Text> },
          ]}
        />
      </Panel>
    </>
  );
}
