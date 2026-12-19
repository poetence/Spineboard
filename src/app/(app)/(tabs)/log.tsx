import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/ui/app-text';
import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';

export default function Log() {
  const { t } = useTranslation();
  return (
    <Screen>
      <AppText variant="title" accessibilityRole="header">
        {t('tabs.log')}
      </AppText>
      <EmptyState title={t('log.emptyTitle')} body={t('log.emptyBody')} />
    </Screen>
  );
}
