import { useTranslation } from 'react-i18next';
import { ActivityIndicator } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { FormMessage } from '@/components/ui/form-message';
import { LoadError } from '@/components/ui/load-error';
import { Screen } from '@/components/ui/screen';
import { displayName } from '@/features/social/names';
import { PersonRow } from '@/features/social/person-row';
import { useMutedAccounts, useSetMute } from '@/features/social/queries';
import { errorMessage } from '@/lib/error-message';
import { useColors } from '@/theme';

export default function MutedAccounts() {
  const { t } = useTranslation();
  const colors = useColors();
  const muted = useMutedAccounts();
  const unmute = useSetMute();

  if (muted.isPending) {
    return (
      <Screen centered underHeader>
        <ActivityIndicator color={colors.accent} accessibilityLabel={t('common.loading')} />
      </Screen>
    );
  }
  if (muted.isError && !muted.data) {
    return (
      <Screen centered underHeader>
        <LoadError error={muted.error} onRetry={() => void muted.refetch()} />
      </Screen>
    );
  }
  const people = muted.data ?? [];
  if (people.length === 0) {
    return (
      <Screen centered underHeader>
        <EmptyState title={t('social.noMutedTitle')} body={t('social.noMutedBody')} />
      </Screen>
    );
  }
  return (
    <Screen underHeader>
      <AppText color="mutedInk">{t('social.mutedExplainer')}</AppText>
      {unmute.error ? <FormMessage message={errorMessage(t, unmute.error)} /> : null}
      {people.map((person) => (
        <PersonRow key={person.id} person={person}>
          <Button
            variant="secondary"
            label={t('social.unmute')}
            accessibilityHint={t('social.unmuteHint', { name: displayName(person) })}
            loading={unmute.isPending && unmute.variables?.userId === person.id}
            onPress={() => unmute.mutate({ userId: person.id, muted: false })}
          />
        </PersonRow>
      ))}
    </Screen>
  );
}
