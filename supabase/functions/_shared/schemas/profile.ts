// Profile input schemas, shared by the update-profile Edge Function (the authoritative
// validation) and the app (for form feedback only). The database re-checks the same limits.
import { z } from 'zod';

export const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/;
export const DISPLAY_NAME_MAX = 50;
export const BIO_MAX = 300;

// Normalizes before validating, so "  Jane_Doe " becomes "jane_doe".
export const usernameSchema = z.string().trim().toLowerCase().regex(USERNAME_PATTERN);

// BCP 47-ish language tag, e.g. "en", "pt-BR", "zh-Hant-TW".
export const localeSchema = z
  .string()
  .max(35)
  .regex(/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/);

export const updateProfileSchema = z
  .strictObject({
    username: usernameSchema.optional(),
    display_name: z.string().trim().min(1).max(DISPLAY_NAME_MAX).nullable().optional(),
    bio: z.string().trim().max(BIO_MAX).nullable().optional(),
    is_private: z.boolean().optional(),
    locale: localeSchema.nullable().optional(),
    confirm_age: z.literal(true).optional(),
  })
  .refine((patch) => Object.keys(patch).length > 0, { message: 'empty_patch' });

export type UpdateProfileInput = z.input<typeof updateProfileSchema>;
export type UpdateProfilePatch = z.output<typeof updateProfileSchema>;

// Profile photos (the avatar function). The app crops to a square and shrinks to AVATAR_SIZE
// pixels before uploading; the bucket refuses anything over AVATAR_MAX_BYTES.
export const AVATAR_SIZE = 512;
export const AVATAR_MAX_BYTES = 1024 * 1024;

// JPEG for photos. WebP when the picked image may be transparent (PNG, WebP, GIF), because JPEG
// has no transparency and would turn it black; web draws those on white and sends a JPEG.
export const AVATAR_FORMATS = ['jpeg', 'webp'] as const;
export type AvatarFormat = (typeof AVATAR_FORMATS)[number];
export const AVATAR_CONTENT_TYPE: Record<AvatarFormat, string> = {
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

// prepare: a signed upload URL for a new photo. set: use the uploaded photo. remove: no photo.
export const avatarSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('prepare'), format: z.enum(AVATAR_FORMATS).default('jpeg') }),
  z.strictObject({ action: z.literal('set'), path: z.string().min(1).max(100) }),
  z.strictObject({ action: z.literal('remove') }),
]);

export type AvatarInput = z.input<typeof avatarSchema>;

export const deleteAccountSchema = z.strictObject({
  confirm: z.literal(true),
});

export type DeleteAccountInput = z.input<typeof deleteAccountSchema>;
