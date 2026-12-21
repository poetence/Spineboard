import { usernameSchema } from '@shared/schemas/profile';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { FormMessage } from '@/components/ui/form-message';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { useMyProfile, useUpdateProfile } from '@/features/profile/queries';
import { errorMessage, fieldErrors } from '@/lib/error-message';
import { supabase } from '@/lib/supabase';
import { radius, space, useColors } from '@/theme';

export default function Onboarding() {
  const { t } = useTranslation();
  const colors = useColors();
  const profile = useMyProfile();
  const update = useUpdateProfile();

  const [username, setUsername] = useState(profile.data?.username ?? '');
  const [displayName, setDisplayName] = useState(profile.data?.display_name ?? '');
  const [ageConfirmed, setAgeConfirmed] = useState(Boolean(profile.data?.age_confirmed_at));
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [ageError, setAgeError] = useState<string | null>(null);

  const serverFieldErrors = fieldErrors(t, update.error);
  const serverError =
    update.error && Object.keys(serverFieldErrors).length === 0
      ? errorMessage(t, update.error)
      : null;

  function submit() {
    const parsed = usernameSchema.safeParse(username);
    setUsernameError(parsed.success ? null : t('errors.fields.usernameInvalid'));
    setAgeError(ageConfirmed ? null : t('onboarding.ageRequired'));
    if (!parsed.success || !ageConfirmed) return;
    // On success the root layout sees a complete profile and moves on to the app.
    update.mutate({
      username: parsed.data,
      confirm_age: true,
      ...(displayName.trim() ? { display_name: displayName.trim() } : {}),
    });
  }

  return (
    <Screen>
      <AppText variant="title" accessibilityRole="header">
        {t('onboarding.title')}
      </AppText>
      <AppText color="fadedInk">{t('onboarding.body')}</AppText>
      <FormMessage message={serverError} />
      <TextField
        label={t('onboarding.username')}
        value={username}
        onChangeText={(v) => setUsername(v.toLowerCase())}
        error={usernameError ?? serverFieldErrors.username ?? null}
        hint={t('errors.fields.usernameInvalid')}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username-new"
        maxLength={20}
        testID="onboarding-username"
      />
      <TextField
        label={t('onboarding.displayName')}
        value={displayName}
        onChangeText={setDisplayName}
        autoComplete="name"
        maxLength={50}
      />
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: ageConfirmed }}
        accessibilityLabel={t('onboarding.ageConfirm')}
        onPress={() => setAgeConfirmed((v) => !v)}
        style={styles.checkRow}
        testID="onboarding-age"
      >
        <View
          style={[
            styles.checkbox,
            { borderColor: ageError ? colors.danger : colors.ink },
            ageConfirmed && { backgroundColor: colors.oxblood, borderColor: colors.oxblood },
          ]}
        >
          {ageConfirmed ? <AppText style={{ color: colors.onOxblood }}>✓</AppText> : null}
        </View>
        <AppText>{t('onboarding.ageConfirm')}</AppText>
      </Pressable>
      {ageError ? (
        <AppText variant="caption" color="danger" accessibilityLiveRegion="polite">
          {ageError}
        </AppText>
      ) : null}
      <Button
        label={t('onboarding.submit')}
        onPress={submit}
        loading={update.isPending}
        disabled={!username}
        testID="onboarding-submit"
      />
      <AppText variant="caption" color="fadedInk">
        {t('onboarding.importHint')}
      </AppText>
      <Button
        variant="ghost"
        label={t('onboarding.signOut')}
        onPress={() => void supabase.auth.signOut()}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 44 },
  checkbox: {
    width: 24,
    height: 24,
    borderWidth: 2,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
