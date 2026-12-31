import { useTranslation } from 'react-i18next';
import { ActivityIndicator } from 'react-native';

import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { FormMessage } from '@/components/ui/form-message';
import { LoadError } from '@/components/ui/load-error';
import { Screen } from '@/components/ui/screen';
import { displayName } from '@/features/social/names';
import { PersonRow } from '@/features/social/person-row';
import { useFollow, useFollowRequests } from '@/features/social/queries';
import { errorMessage } from '@/lib/error-message';
import { useColors } from '@/theme';

// People asking to follow my private account.
export default function FollowRequests() {
  const { t } = useTranslation();
  const colors = useColors();
  const requests = useFollowRequests();
  const respond = useFollow();

  if (requests.isPending) {
    return (
      <Screen centered underHeader>
        <ActivityIndicator color={colors.accent} accessibilityLabel={t('common.loading')} />
      </Screen>
    );
  }
  if (requests.isError && !requests.data) {
    return (
      <Screen centered underHeader>
        <LoadError error={requests.error} onRetry={() => void requests.refetch()} />
      </Screen>
    );
  }
  const people = requests.data ?? [];
  if (people.length === 0) {
    return (
      <Screen centered underHeader>
        <EmptyState title={t('social.noRequestsTitle')} body={t('social.noRequestsBody')} />
      </Screen>
    );
  }
  return (
    <Screen underHeader>
      {respond.error ? <FormMessage message={errorMessage(t, respond.error)} /> : null}
      {people.map((person) => {
        const busy = respond.isPending && respond.variables?.userId === person.id;
        const name = displayName(person);
        return (
          <PersonRow key={person.id} person={person}>
            <Button
              label={t('social.accept')}
              accessibilityHint={t('social.acceptHint', { name })}
              loading={busy && respond.variables?.action === 'accept'}
              disabled={busy}
              onPress={() => respond.mutate({ userId: person.id, action: 'accept' })}
            />
            <Button
              variant="ghost"
              label={t('social.decline')}
              accessibilityHint={t('social.declineHint', { name })}
              loading={busy && respond.variables?.action === 'decline'}
              disabled={busy}
              onPress={() => respond.mutate({ userId: person.id, action: 'decline' })}
            />
          </PersonRow>
        );
      })}
    </Screen>
  );
}
