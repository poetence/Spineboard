import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { FormMessage } from '@/components/ui/form-message';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { authRedirectUrl } from '@/features/auth/redirect';
import { emailSchema } from '@/features/auth/schemas';
import { errorMessage } from '@/lib/error-message';
import { supabase } from '@/lib/supabase';

export default function ForgotPassword() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit() {
    const trimmed = email.trim();
    if (!emailSchema.safeParse(trimmed).success) {
      setEmailError(t('errors.fields.emailInvalid'));
      return;
    }
    setEmailError(null);
    setError(null);
    setSubmitting(true);
    const { error: authError } = await supabase.auth.resetPasswordForEmail(trimmed, {
      redirectTo: authRedirectUrl('reset-password'),
    });
    setSubmitting(false);
    // Same message whether or not the account exists, so this can't be used to probe emails.
    if (authError && authError.code === 'over_request_rate_limit') {
      setError(errorMessage(t, authError));
    } else {
      setSent(true);
    }
  }

  if (sent) {
    return (
      <Screen centered>
        <EmptyState
          title={t('auth.forgot.sentTitle')}
          body={t('auth.forgot.sentBody', { email: email.trim() })}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <AppText variant="title" accessibilityRole="header">
        {t('auth.forgot.title')}
      </AppText>
      <AppText color="fadedInk">{t('auth.forgot.body')}</AppText>
      <FormMessage message={error} />
      <TextField
        label={t('auth.fields.email')}
        value={email}
        onChangeText={setEmail}
        error={emailError}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        onSubmitEditing={() => void submit()}
      />
      <Button
        label={t('auth.forgot.submit')}
        onPress={() => void submit()}
        loading={submitting}
        disabled={!email}
      />
    </Screen>
  );
}
