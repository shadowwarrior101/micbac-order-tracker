-- Admin is meant to be view-only everywhere. These three storage policies, left over from the
-- abandoned May schema experiment (see 20260826100300), still let the admin role upload,
-- replace and delete bag images. Bag images are uploaded with the CLI under the service role,
-- which bypasses RLS, so nothing in the app depends on them.
-- public.get_my_role() is kept: it's harmless on its own and may be in use outside this repo.
DROP POLICY IF EXISTS "packaging_images_admin_insert" ON storage.objects;
DROP POLICY IF EXISTS "packaging_images_admin_update" ON storage.objects;
DROP POLICY IF EXISTS "packaging_images_admin_delete" ON storage.objects;
