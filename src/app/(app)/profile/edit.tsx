import { BIO_MAX, DISPLAY_NAME_MAX, usernameSchema } from '@shared/schemas/profile';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { FormMessage } from '@/components/ui/form-message';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { profilePatch } from '@/features/profile/patch';
import { ProfilePhoto } from '@/features/profile/profile-photo';
import { useMyProfile, useUpdateProfile } from '@/features/profile/queries';
import { errorMessage, fieldErrors } from '@/lib/error-message';

export default function EditProfile() {
  const { t } = useTranslation();
  const { data: profile } = useMyProfile();
  const update = useUpdateProfile();
  const [username, setUsername] = useState(profile?.username ?? '');
  const [displayName, setDisplayName] = useState(profile?.display_name ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [usernameError, setUsernameError] = useState<string | null>(null);

  if (!profile) return null;

  const serverFieldErrors = fieldErrors(t, update.error);
  const serverError =
    update.error && Object.keys(serverFieldErrors).length === 0
      ? errorMessage(t, update.error)
      : null;

  function save() {
    if (!profile) return;
    const parsed = usernameSchema.safeParse(username);
    if (!parsed.success) {
      setUsernameError(t('errors.fields.usernameInvalid'));
      return;
    }
    setUsernameError(null);
    const patch = profilePatch(profile, { username: parsed.data, displayName, bio });
    if (Object.keys(patch).length === 0) {
      router.back();
      return;
    }
    update.mutate(patch, { onSuccess: () => router.back() });
  }

  return (
    <Screen underHeader>
      {profile.username ? (
        <ProfilePhoto profile={{ ...profile, username: profile.username }} />
      ) : null}
      <FormMessage message={serverError} />
      <TextField
        label={t('profile.displayName')}
        value={displayName}
        onChangeText={setDisplayName}
        maxLength={DISPLAY_NAME_MAX}
        error={serverFieldErrors.display_name}
      />
      <TextField
        label={t('profile.username')}
        value={username}
        onChangeText={(v) => setUsername(v.toLowerCase())}
        error={usernameError ?? serverFieldErrors.username ?? null}
        hint={t('profile.usernameHint')}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={20}
      />
      <TextField
        label={t('profile.bio')}
        value={bio}
        onChangeText={setBio}
        multiline
        maxLength={BIO_MAX}
        hint={t('profile.bioHint', { max: BIO_MAX })}
        error={serverFieldErrors.bio}
      />
      <Button label={t('common.save')} onPress={save} loading={update.isPending} />
    </Screen>
  );
}
