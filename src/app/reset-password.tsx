import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { FormMessage } from '@/components/ui/form-message';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { useAuth } from '@/features/auth/auth-provider';
import { passwordSchema } from '@/features/auth/schemas';
import { errorMessage } from '@/lib/error-message';
import { supabase } from '@/lib/supabase';

// Reached from a password-reset email via /auth/callback, which has already signed the user in.
export default function ResetPassword() {
  const { t } = useTranslation();
  const { session } = useAuth();
  const [password, setPassword] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!session) {
    return (
      <Screen centered>
        <FormMessage message={t('auth.callback.failed')} />
        <Button
          label={t('auth.callback.backToSignIn')}
          onPress={() => router.replace('/sign-in')}
        />
      </Screen>
    );
  }

  async function submit() {
    if (!passwordSchema.safeParse(password).success) {
      setFieldError(t('errors.fields.passwordWeak'));
      return;
    }
    setFieldError(null);
    setError(null);
    setSubmitting(true);
    const { error: authError } = await supabase.auth.updateUser({ password });
    setSubmitting(false);
    if (authError) setError(errorMessage(t, authError));
    else router.replace('/');
  }

  return (
    <Screen>
      <AppText variant="title" accessibilityRole="header">
        {t('auth.reset.title')}
      </AppText>
      <FormMessage message={error} />
      <TextField
        label={t('auth.fields.newPassword')}
        value={password}
        onChangeText={setPassword}
        error={fieldError}
        hint={t('auth.fields.passwordHint')}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
      />
      <Button
        label={t('auth.reset.submit')}
        onPress={() => void submit()}
        loading={submitting}
        disabled={!password}
      />
    </Screen>
  );
}
