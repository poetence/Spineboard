import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { FormMessage } from '@/components/ui/form-message';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { authRedirectUrl } from '@/features/auth/redirect';
import { type CredentialErrors, validateCredentials } from '@/features/auth/schemas';
import { SocialButtons } from '@/features/auth/social-buttons';
import { errorMessage } from '@/lib/error-message';
import { supabase } from '@/lib/supabase';

export default function SignUp() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<CredentialErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false);

  async function submit() {
    setError(null);
    const input = { email: email.trim(), password };
    const errors = validateCredentials(input);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    const { data, error: authError } = await supabase.auth.signUp({
      ...input,
      options: { emailRedirectTo: authRedirectUrl() },
    });
    setSubmitting(false);
    if (authError) setError(errorMessage(t, authError));
    // With email confirmation on (hosted projects), there's no session until the link is opened.
    else if (!data.session) setAwaitingConfirmation(true);
  }

  if (awaitingConfirmation) {
    return (
      <Screen centered>
        <EmptyState
          title={t('auth.signUp.checkEmailTitle')}
          body={t('auth.signUp.checkEmailBody', { email: email.trim() })}
        />
        <Button
          variant="secondary"
          label={t('auth.signIn.submit')}
          onPress={() => router.replace('/sign-in')}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <AppText variant="title" accessibilityRole="header">
        {t('auth.signUp.title')}
      </AppText>
      <SocialButtons />
      <FormMessage message={error} />
      <TextField
        label={t('auth.fields.email')}
        value={email}
        onChangeText={setEmail}
        error={fieldErrors.email ? t(`errors.fields.${fieldErrors.email}`) : null}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        testID="sign-up-email"
      />
      <TextField
        label={t('auth.fields.password')}
        value={password}
        onChangeText={setPassword}
        error={fieldErrors.password ? t(`errors.fields.${fieldErrors.password}`) : null}
        hint={t('auth.fields.passwordHint')}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        onSubmitEditing={() => void submit()}
        testID="sign-up-password"
      />
      <Button
        label={t('auth.signUp.submit')}
        onPress={() => void submit()}
        loading={submitting}
        disabled={!email || !password}
        testID="sign-up-submit"
      />
      <Button
        variant="ghost"
        label={t('auth.signUp.haveAccount')}
        onPress={() => router.replace('/sign-in')}
      />
    </Screen>
  );
}
