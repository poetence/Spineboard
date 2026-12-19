import { deleteAccountSchema, updateProfileSchema } from '@shared/schemas/profile';

describe('updateProfileSchema', () => {
  it('normalizes usernames before validating', () => {
    expect(updateProfileSchema.parse({ username: '  Jane_Doe ' })).toEqual({
      username: 'jane_doe',
    });
  });

  it.each(['ab', 'a'.repeat(21), 'has space', 'émile', 'dash-name'])('rejects username %p', (u) => {
    expect(updateProfileSchema.safeParse({ username: u }).success).toBe(false);
  });

  it('rejects unknown fields so clients cannot set server-owned columns', () => {
    expect(updateProfileSchema.safeParse({ is_private: true, avatar_path: 'x' }).success).toBe(
      false,
    );
    expect(updateProfileSchema.safeParse({ age_confirmed_at: '2020-01-01' }).success).toBe(false);
  });

  it('rejects an empty patch', () => {
    expect(updateProfileSchema.safeParse({}).success).toBe(false);
  });

  it('allows clearing optional text fields with null', () => {
    expect(updateProfileSchema.parse({ bio: null, display_name: null })).toEqual({
      bio: null,
      display_name: null,
    });
  });

  it('enforces length limits', () => {
    expect(updateProfileSchema.safeParse({ bio: 'x'.repeat(301) }).success).toBe(false);
    expect(updateProfileSchema.safeParse({ display_name: 'x'.repeat(51) }).success).toBe(false);
  });

  it('only accepts confirm_age: true', () => {
    expect(updateProfileSchema.safeParse({ confirm_age: false }).success).toBe(false);
    expect(updateProfileSchema.safeParse({ confirm_age: true }).success).toBe(true);
  });
});

describe('deleteAccountSchema', () => {
  it('requires explicit confirmation', () => {
    expect(deleteAccountSchema.safeParse({}).success).toBe(false);
    expect(deleteAccountSchema.safeParse({ confirm: 'yes' }).success).toBe(false);
    expect(deleteAccountSchema.safeParse({ confirm: true }).success).toBe(true);
  });
});
