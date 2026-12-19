import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { FormMessage } from '@/components/ui/form-message';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { emailSchema } from '@/features/auth/schemas';
import { SocialButtons } from '@/features/auth/social-buttons';
import { errorMessage } from '@/lib/error-message';
import { supabase } from '@/lib/supabase';

export default function SignIn() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit() {
    setError(null);
    const trimmed = email.trim();
    if (!emailSchema.safeParse(trimmed).success) {
      setEmailError(t('errors.fields.emailInvalid'));
      return;
    }
    setEmailError(null);
    setSubmitting(true);
    const { error: authError } = await supabase.auth.signInWithPassword({
      email: trimmed,
      password,
    });
    setSubmitting(false);
    // On success the root layout swaps to the app (or onboarding).
    if (authError) setError(errorMessage(t, authError));
  }

  return (
    <Screen>
      <AppText variant="title" accessibilityRole="header">
        {t('auth.signIn.title')}
      </AppText>
      <SocialButtons />
      <FormMessage message={error} />
      <TextField
        label={t('auth.fields.email')}
        value={email}
        onChangeText={setEmail}
        error={emailError}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        testID="sign-in-email"
      />
      <TextField
        label={t('auth.fields.password')}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        onSubmitEditing={() => void submit()}
        testID="sign-in-password"
      />
      <Button
        label={t('auth.signIn.submit')}
        onPress={() => void submit()}
        loading={submitting}
        disabled={!email || !password}
        testID="sign-in-submit"
      />
      <Button
        variant="ghost"
        label={t('auth.signIn.forgot')}
        onPress={() => router.push('/forgot-password')}
      />
      <Button
        variant="ghost"
        label={t('auth.signIn.noAccount')}
        onPress={() => router.replace('/sign-up')}
      />
    </Screen>
  );
}
