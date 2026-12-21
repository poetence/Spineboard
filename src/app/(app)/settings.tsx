import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { FormMessage } from '@/components/ui/form-message';
import { Screen } from '@/components/ui/screen';
import { Toggle } from '@/components/ui/toggle';
import { useAuth } from '@/features/auth/auth-provider';
import { useDeleteAccount, useMyProfile, useUpdateProfile } from '@/features/profile/queries';
import { errorMessage } from '@/lib/error-message';
import { supabase } from '@/lib/supabase';
import { radius, space, useColors } from '@/theme';

export default function Settings() {
  const { t } = useTranslation();
  const colors = useColors();
  const { session } = useAuth();
  const { data: profile } = useMyProfile();
  const update = useUpdateProfile();
  const deleteAccount = useDeleteAccount();
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  if (!profile) return null;

  return (
    <Screen underHeader>
      {session?.user.email ? (
        <AppText color="fadedInk">
          {t('settings.signedInAs', { email: session.user.email })}
        </AppText>
      ) : null}

      <Section title={t('settings.privacyHeading')}>
        <View style={styles.switchRow}>
          <View style={styles.flex}>
            <AppText variant="bodyStrong">{t('settings.privateLabel')}</AppText>
            <AppText variant="caption" color="fadedInk">
              {t('settings.privateBody')}
            </AppText>
          </View>
          <Toggle
            accessibilityLabel={t('settings.privateLabel')}
            accessibilityHint={t('settings.privateBody')}
            value={profile.is_private}
            disabled={update.isPending}
            onValueChange={(value) => update.mutate({ is_private: value })}
          />
        </View>
        <FormMessage message={update.error ? errorMessage(t, update.error) : null} />
        <Button
          variant="ghost"
          label={t('settings.followRequests')}
          onPress={() => router.push('/requests')}
        />
        <Button
          variant="ghost"
          label={t('settings.mutedAccounts')}
          onPress={() => router.push('/muted')}
        />
        <Button
          variant="ghost"
          label={t('settings.blockedAccounts')}
          onPress={() => router.push('/blocked')}
        />
      </Section>

      <Section title={t('settings.libraryHeading')}>
        <Button
          variant="ghost"
          label={t('settings.importLibrary')}
          onPress={() => router.push('/import')}
        />
      </Section>

      <Section title={t('settings.languageHeading')}>
        <AppText color="fadedInk">{t('settings.languageBody')}</AppText>
      </Section>

      <Section title={t('settings.accountHeading')}>
        <Button
          variant="secondary"
          label={t('settings.signOut')}
          onPress={() => void supabase.auth.signOut()}
        />
        {confirmingDelete ? (
          <View style={[styles.danger, { borderColor: colors.danger }]}>
            <AppText>{t('settings.deleteBody')}</AppText>
            <FormMessage
              message={deleteAccount.error ? errorMessage(t, deleteAccount.error) : null}
            />
            <Button
              variant="danger"
              label={t('settings.deleteConfirm')}
              loading={deleteAccount.isPending}
              onPress={() => deleteAccount.mutate()}
              testID="settings-delete-confirm"
            />
            <Button
              variant="ghost"
              label={t('settings.deleteCancel')}
              onPress={() => setConfirmingDelete(false)}
            />
          </View>
        ) : (
          <Button
            variant="ghost"
            label={t('settings.deleteAccount')}
            onPress={() => setConfirmingDelete(true)}
            testID="settings-delete"
          />
        )}
      </Section>
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <AppText variant="heading" accessibilityRole="header">
        {title}
      </AppText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { gap: space.md, marginTop: space.md },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  danger: { gap: space.md, borderWidth: 1, borderRadius: radius.lg, padding: space.lg },
});
