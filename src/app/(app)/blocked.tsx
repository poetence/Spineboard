import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { FormMessage } from '@/components/ui/form-message';
import { Screen } from '@/components/ui/screen';
import { Avatar } from '@/features/social/avatar';
import { displayName } from '@/features/social/names';
import { useBlockedAccounts, useSetBlock } from '@/features/social/queries';
import { errorMessage } from '@/lib/error-message';
import { space, useColors } from '@/theme';

// Blocked accounts. Not links: a blocked person's profile stays hidden until you unblock them.
export default function BlockedAccounts() {
  const { t } = useTranslation();
  const colors = useColors();
  const blocked = useBlockedAccounts();
  const unblock = useSetBlock();

  if (blocked.isPending) {
    return (
      <Screen centered underHeader>
        <ActivityIndicator color={colors.accent} accessibilityLabel={t('common.loading')} />
      </Screen>
    );
  }
  if (blocked.isError && !blocked.data) {
    return (
      <Screen centered underHeader>
        <FormMessage message={errorMessage(t, blocked.error)} />
      </Screen>
    );
  }
  const accounts = blocked.data ?? [];
  if (accounts.length === 0) {
    return (
      <Screen centered underHeader>
        <EmptyState title={t('social.noBlockedTitle')} body={t('social.noBlockedBody')} />
      </Screen>
    );
  }
  return (
    <Screen underHeader>
      <AppText color="mutedInk">{t('social.blockedExplainer')}</AppText>
      {unblock.error ? <FormMessage message={errorMessage(t, unblock.error)} /> : null}
      {accounts.map((account) => {
        const name = displayName({ username: account.username, display_name: account.displayName });
        return (
          <View key={account.userId} style={styles.row}>
            <Avatar name={name} size={40} />
            <View style={styles.names}>
              <AppText variant="bodyStrong" numberOfLines={1}>
                {name}
              </AppText>
              {account.displayName ? (
                <AppText variant="caption" color="mutedInk">
                  @{account.username}
                </AppText>
              ) : null}
            </View>
            <Button
              variant="secondary"
              label={t('social.unblock')}
              accessibilityHint={t('social.unblockHint', { name })}
              loading={unblock.isPending && unblock.variables?.userId === account.userId}
              onPress={() => unblock.mutate({ userId: account.userId, blocked: false })}
            />
          </View>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
  names: { flex: 1, gap: space.xxs },
});
