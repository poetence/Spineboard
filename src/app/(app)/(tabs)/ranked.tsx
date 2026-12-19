import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/ui/app-text';
import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { SCORE_VISIBILITY_THRESHOLD } from '@/ranking/constants';

export default function Ranked() {
  const { t } = useTranslation();
  return (
    <Screen>
      <AppText variant="title" accessibilityRole="header">
        {t('tabs.ranked')}
      </AppText>
      <EmptyState
        title={t('ranked.emptyTitle')}
        body={t('ranked.emptyBody', { count: SCORE_VISIBILITY_THRESHOLD })}
      />
    </Screen>
  );
}
