// The web app's navigation on a wide window, in place of the bottom tabs: real links, so they open
// in new tabs and show where they go.
import { Link, usePathname } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { radius, space, typeScale, useColors, wideContentWidth, widePadding } from '@/theme';

import { Wordmark } from './wordmark';

const LINKS = [
  { href: '/', key: 'home' },
  { href: '/search', key: 'search' },
  { href: '/ranked', key: 'ranked' },
  { href: '/profile', key: 'profile' },
] as const;

// Every link is dismissTo: from a book or a profile it goes back to the tabs already open, where a
// plain link would start a second copy of them.
export function SiteHeader() {
  const { t } = useTranslation();
  const colors = useColors();
  const pathname = usePathname();
  return (
    <View role="banner" style={{ backgroundColor: colors.wall }}>
      <View style={styles.bar}>
        <Link dismissTo href="/" aria-label={t('nav.homeLink')} style={styles.brand}>
          <Wordmark />
        </Link>
        <View role="navigation" aria-label={t('nav.main')} style={styles.links}>
          {LINKS.map(({ href, key }) => {
            const current = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                dismissTo
                aria-current={current ? 'page' : undefined}
                style={[
                  typeScale.bodyStrong,
                  styles.link,
                  {
                    color: current ? colors.accent : colors.ink,
                    borderColor: current ? colors.accent : 'transparent',
                  },
                ]}
              >
                {t(`tabs.${key}`)}
              </Link>
            );
          })}
          <Link
            href="/log"
            dismissTo
            aria-current={pathname === '/log' ? 'page' : undefined}
            style={[
              typeScale.bodyStrong,
              styles.log,
              { color: colors.onAccent, backgroundColor: colors.accent },
            ]}
          >
            {t('nav.logBook')}
          </Link>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    maxWidth: wideContentWidth,
    alignSelf: 'center',
    paddingHorizontal: widePadding,
    paddingVertical: space.lg,
  },
  brand: { paddingVertical: space.sm },
  links: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  // Underlined as well as colored, so the current page doesn't rest on color alone.
  link: { paddingVertical: space.sm, paddingHorizontal: space.xs, borderBottomWidth: 2 },
  log: {
    marginStart: space.sm,
    paddingVertical: 10,
    paddingHorizontal: space.xl,
    borderRadius: radius.md,
  },
});
