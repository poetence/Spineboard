import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { FormMessage } from '@/components/ui/form-message';
import { Avatar } from '@/features/social/avatar';
import { displayName } from '@/features/social/names';
import { errorMessage } from '@/lib/error-message';
import { haptics } from '@/lib/haptics';
import { space } from '@/theme';

import { pickAvatarImage } from './avatar-image';
import { type Profile, useRemoveAvatar, useSetAvatar } from './queries';

// Add, change or remove your profile photo. Saves at once (separately from the form below), so
// the photo you see is always the one others see.
export function ProfilePhoto({ profile }: { profile: Profile & { username: string } }) {
  const { t } = useTranslation();
  const setAvatar = useSetAvatar();
  const removeAvatar = useRemoveAvatar();
  const [picking, setPicking] = useState(false);
  const [pickFailed, setPickFailed] = useState(false);
  const busy = picking || setAvatar.isPending || removeAvatar.isPending;
  const hasPhoto = profile.avatar_path !== null;

  async function choose() {
    setPickFailed(false);
    setAvatar.reset();
    removeAvatar.reset();
    setPicking(true);
    try {
      const image = await pickAvatarImage();
      if (image) setAvatar.mutate(image, { onSuccess: () => haptics.success() });
    } catch {
      // The picker or the resize failed (an unreadable or unsupported image).
      setPickFailed(true);
    } finally {
      setPicking(false);
    }
  }

  const error = setAvatar.error ?? removeAvatar.error;
  return (
    <View style={styles.container}>
      <View style={styles.row}>
        <Avatar name={displayName(profile)} path={profile.avatar_path} size={72} />
        <View style={styles.actions}>
          <Button
            variant="secondary"
            label={hasPhoto ? t('profile.changePhoto') : t('profile.addPhoto')}
            onPress={() => void choose()}
            loading={picking || setAvatar.isPending}
            disabled={busy}
          />
          {hasPhoto ? (
            <Button
              variant="ghost"
              label={t('profile.removePhoto')}
              onPress={() => {
                setAvatar.reset();
                removeAvatar.mutate();
              }}
              loading={removeAvatar.isPending}
              disabled={busy}
            />
          ) : null}
        </View>
      </View>
      <FormMessage
        message={pickFailed ? t('errors.avatar_invalid') : error ? errorMessage(t, error) : null}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  actions: { flex: 1, gap: space.xs },
});
