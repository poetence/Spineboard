import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { space, useColors } from '@/theme';

import { Avatar } from './avatar';
import { displayName } from './names';
import type { PersonSummary } from './queries';

// A person in a list: avatar, name and @username (opens their profile), plus optional actions.
export function PersonRow({ person, children }: { person: PersonSummary; children?: ReactNode }) {
  const { t } = useTranslation();
  const colors = useColors();
  const name = displayName(person);
  return (
    <View style={[styles.row, { borderColor: colors.rule }]}>
      <Pressable
        style={styles.main}
        onPress={() =>
          router.push({ pathname: '/u/[username]', params: { username: person.username } })
        }
        accessibilityRole="link"
        accessibilityLabel={t('social.openProfile', { name, username: person.username })}
      >
        <Avatar name={name} path={person.avatar_path} size={40} />
        <View style={styles.names}>
          <AppText variant="bodyStrong" numberOfLines={1}>
            {name}
          </AppText>
          {person.display_name ? (
            <AppText variant="caption" color="mutedInk" numberOfLines={1}>
              @{person.username}
            </AppText>
          ) : null}
        </View>
      </Pressable>
      {children ? <View style={styles.actions}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md },
  names: { flex: 1, gap: space.xxs },
  actions: { flexDirection: 'row', gap: space.sm },
});
