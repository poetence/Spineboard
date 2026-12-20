import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { errorMessage } from '@/lib/error-message';
import { space } from '@/theme';

import { Button } from './button';
import { FormMessage } from './form-message';

// A query that failed with nothing cached: what went wrong, and Try again. Never an empty state,
// which would claim there's nothing there.
export function LoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <View style={styles.container}>
      <FormMessage message={errorMessage(t, error)} />
      <Button label={t('common.tryAgain')} onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({ container: { gap: space.md, alignSelf: 'stretch' } });
