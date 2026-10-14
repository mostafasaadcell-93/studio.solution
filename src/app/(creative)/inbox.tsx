import { useTranslation } from 'react-i18next';

import { ConversationList } from '@/features/market/ConversationList';

export default function CreativeInbox() {
  const { t } = useTranslation();
  return <ConversationList title={t('ctabs.inbox')} />;
}
