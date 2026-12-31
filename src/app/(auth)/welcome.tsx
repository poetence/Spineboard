import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { behind, LAMP_SPACE, Spotlight } from '@/components/ui/spotlight';
import { Wordmark } from '@/components/ui/wordmark';
import { BookCover, COVER_ASPECT } from '@/features/books/book-cover';
import { space } from '@/theme';

// Covers we draw ourselves, for books long out of copyright: publishers' cover art isn't ours to
// put on a front page. Titles are names, not copy, so they aren't translated.
const WALL = [
  { title: 'Moby Dick', author: 'Herman Melville', width: 112, light: 0.6 },
  { title: 'Pride and Prejudice', author: 'Jane Austen', width: 176, light: 1 },
  { title: 'Middlemarch', author: 'George Eliot', width: 112, light: 0.6 },
];

export default function Welcome() {
  const { t } = useTranslation();
  return (
    <Screen>
      <Wordmark />
      <View
        style={[styles.wall, behind]}
        aria-hidden
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {/* Every light first, on empty boxes the size of the covers, so none falls on a neighbour. */}
        <View style={[StyleSheet.absoluteFill, styles.row]}>
          {WALL.map(({ title, width, light }) => (
            <Spotlight key={title} strength={light}>
              <View style={{ width, height: Math.round(width * COVER_ASPECT) }} />
            </Spotlight>
          ))}
        </View>
        <View style={styles.row}>
          {WALL.map(({ title, author, width }) => (
            <BookCover key={title} title={title} author={author} cover={null} width={width} />
          ))}
        </View>
      </View>
      <View style={styles.copy}>
        <AppText variant="hero" accessibilityRole="header">
          {t('auth.welcome.tagline')}
        </AppText>
        <AppText variant="lead" color="mutedInk">
          {t('auth.welcome.body')}
        </AppText>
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
  // Wider than a phone: the outer covers run off its edges.
  wall: { marginHorizontal: -space.xxxl, marginVertical: 'auto' },
  row: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: space.lg,
    paddingTop: LAMP_SPACE,
  },
  copy: { gap: space.md, paddingTop: space.lg },
  actions: { gap: space.md, paddingTop: space.sm },
});
