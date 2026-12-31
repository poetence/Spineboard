import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { FormMessage } from '@/components/ui/form-message';
import { space } from '@/theme';

import { type ShareOutcome, publicUrl, shareLink } from './share';

// Shares a public page. Says so when the link was copied instead, and shows it to copy by hand
// when the browser can do neither.
export function ShareButton({
  label,
  message,
  path,
  variant = 'secondary',
}: {
  label: string;
  message: string;
  path: string;
  variant?: 'primary' | 'secondary';
}) {
  const { t } = useTranslation();
  const [outcome, setOutcome] = useState<ShareOutcome | null>(null);
  const url = publicUrl(path);
  return (
    <View style={styles.gap}>
      <Button
        variant={variant}
        label={label}
        onPress={() => void shareLink(message, url).then(setOutcome, () => setOutcome(null))}
      />
      {outcome === 'copied' ? <FormMessage tone="success" message={t('share.copied')} /> : null}
      {outcome === 'manual' ? (
        <View style={styles.gap}>
          <AppText color="mutedInk">{t('share.copyManually')}</AppText>
          <AppText selectable variant="label">
            {url ? `${message} ${url}` : message}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ gap: { gap: space.md } });
