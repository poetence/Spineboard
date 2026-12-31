import { useTranslation } from 'react-i18next';
import { I18nManager, StyleSheet, View } from 'react-native';

import { space, useColors } from '@/theme';

import { AppText } from './app-text';

// The app's name beside its mark: the leaning spines of the app icon (scripts/render-icons.mjs).
export function Wordmark() {
  const { t } = useTranslation();
  const colors = useColors();
  const spine = { backgroundColor: colors.accent };
  return (
    <View style={styles.row}>
      <View aria-hidden style={styles.mark}>
        <View style={[styles.spine, spine, { height: 21 }]} />
        <View style={[styles.spine, spine, { height: 25 }]} />
        <View style={[styles.spine, spine, { height: 18 }]} />
        <View style={[styles.spine, styles.leaning, spine, { height: 22 }]} />
      </View>
      <AppText variant="heading">{t('common.appName')}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  // Always drawn left to right, like the icon.
  mark: {
    flexDirection: I18nManager.isRTL ? 'row-reverse' : 'row',
    alignItems: 'flex-end',
    gap: 1.5,
    paddingEnd: 3,
  },
  spine: { width: 5, borderRadius: 1 },
  leaning: { transform: [{ translateX: 3 }, { rotate: '-12deg' }] },
});
