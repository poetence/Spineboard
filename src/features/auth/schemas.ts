// Client-side checks for auth forms, for instant feedback only. Supabase Auth enforces the
// real password policy (supabase/config.jsonc: 8+ chars, letters and digits).
import { z } from 'zod';

export const emailSchema = z.email();

export const passwordSchema = z
  .string()
  .min(8)
  .regex(/[A-Za-z]/)
  .regex(/[0-9]/);

export const credentialsSchema = z.object({
  email: z.string().trim().pipe(emailSchema),
  password: passwordSchema,
});

export type CredentialErrors = Partial<
  Record<'email' | 'password', 'emailInvalid' | 'passwordWeak'>
>;

// Returns i18n field-error keys (under errors.fields) per invalid field.
export function validateCredentials(input: { email: string; password: string }): CredentialErrors {
  const result = credentialsSchema.safeParse(input);
  if (result.success) return {};
  const errors: CredentialErrors = {};
  for (const issue of result.error.issues) {
    if (issue.path[0] === 'email') errors.email = 'emailInvalid';
    if (issue.path[0] === 'password') errors.password = 'passwordWeak';
  }
  return errors;
}
