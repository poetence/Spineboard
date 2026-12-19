import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/ui/app-text';
import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';

export default function Search() {
  const { t } = useTranslation();
  return (
    <Screen>
      <AppText variant="title" accessibilityRole="header">
        {t('tabs.search')}
      </AppText>
      <EmptyState title={t('search.emptyTitle')} body={t('search.emptyBody')} />
    </Screen>
  );
}
