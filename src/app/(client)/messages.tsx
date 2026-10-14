import { useTranslation } from 'react-i18next';

import { ConversationList } from '@/features/market/ConversationList';

export default function Messages() {
  const { t } = useTranslation();
  return <ConversationList title={t('tabs.messages')} />;
}
