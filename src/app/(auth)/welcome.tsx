import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { radius, space, useColors } from '@/theme';

// A wall of placeholder "covers" in the palette, until real covers arrive in M2.
const WALL = [
  ['oxblood', 'gilt', 'bottleGreen', 'fadedBrick'],
  ['bottleGreen', 'shelf', 'oxblood', 'gilt'],
  ['fadedBrick', 'oxblood', 'shelf', 'bottleGreen'],
] as const;

export default function Welcome() {
  const { t } = useTranslation();
  const colors = useColors();
  return (
    <Screen>
      <View
        style={styles.wall}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {WALL.map((row, r) => (
          <View key={r} style={styles.row}>
            {row.map((c, i) => (
              <View
                key={i}
                style={[
                  styles.cover,
                  { backgroundColor: colors[c], borderColor: colors.rule },
                  (r + i) % 3 === 0 && styles.tall,
                ]}
              />
            ))}
          </View>
        ))}
      </View>
      <View style={styles.copy}>
        <AppText variant="hero" accessibilityRole="header">
          {t('common.appName')}
        </AppText>
        <AppText variant="quote">{t('auth.welcome.tagline')}</AppText>
        <AppText color="fadedInk">{t('auth.welcome.body')}</AppText>
      </View>
      <View style={styles.actions}>
        <Button label={t('auth.welcome.createAccount')} onPress={() => router.push('/sign-up')} />
        <Button
          label={t('auth.welcome.signIn')}
          variant="secondary"
          onPress={() => router.push('/sign-in')}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  wall: { gap: space.sm, marginTop: space.lg },
  row: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-end' },
  cover: {
    flex: 1,
    aspectRatio: 2 / 3,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
  },
  tall: { aspectRatio: 2 / 3.3 },
  copy: { gap: space.sm, marginTop: space.lg },
  actions: { gap: space.md, marginTop: 'auto' },
});
