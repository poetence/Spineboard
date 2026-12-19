import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/ui/app-text';
import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';

export default function Home() {
  const { t } = useTranslation();
  return (
    <Screen>
      <AppText variant="title" accessibilityRole="header">
        {t('tabs.home')}
      </AppText>
      <EmptyState title={t('home.emptyTitle')} body={t('home.emptyBody')} />
    </Screen>
  );
}
