// Scan a book's barcode (native only: the web app has no scan button).
import { useTranslation } from 'react-i18next';
import { Platform } from 'react-native';

import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { IsbnScanner } from '@/features/scan/isbn-scanner';

export default function ScanScreen() {
  const { t } = useTranslation();
  if (Platform.OS === 'web') {
    return (
      <Screen centered underHeader>
        <EmptyState title={t('scan.title')} body={t('scan.webOnly')} />
      </Screen>
    );
  }
  return <IsbnScanner />;
}
