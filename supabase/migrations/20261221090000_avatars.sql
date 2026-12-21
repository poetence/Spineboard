-- M6: profile photos. A public `avatars` bucket holds one small JPEG (or WebP, for images with
-- transparency) per person, at `<user id>/<random uuid>.jpg|.webp`. Nobody uploads directly: the `avatar` Edge Function hands out a
-- signed upload URL for a path it chooses, checks the uploaded file, then records it here
-- (api.update_profile, which only update-profile's Zod schema never exposes). See PLAN §2.4.

-- Public read: profile photos show wherever the name does, including signed-out share pages.
-- The random file name means a photo can't be found without reading the profile first (which
-- RLS governs), and a replaced photo is deleted.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 1048576, array['image/jpeg', 'image/webp']);

-- storage.objects has RLS enabled (Supabase manages the table). No policy lets anon or
-- authenticated write to this bucket: only signed upload URLs (issued by the function) and the
-- service role can. Reads go through the public endpoint, which needs no policy.

-- A profile's photo can only be a file in that person's own folder.
alter table public.profiles add constraint profiles_avatar_path_own check (
  avatar_path is null
  or avatar_path ~ (
    '^' || id::text
    || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|webp)$'
  )
);
