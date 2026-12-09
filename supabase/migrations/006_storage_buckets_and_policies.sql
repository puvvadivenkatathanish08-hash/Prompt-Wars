-- Migration 006: Supabase Storage Buckets & RLS Policies
-- FindMate AI - Intelligent Lost & Found Platform

-- Private bucket for original EXIF-stripped item images (accessed via backend signed URLs)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'item-images',
  'item-images',
  FALSE,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = FALSE,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

-- Private bucket for compressed thumbnails (accessed via backend signed URLs)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'item-thumbnails',
  'item-thumbnails',
  FALSE,
  1048576,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = FALSE,
  file_size_limit = 1048576,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

-- Storage RLS Policies (prefix convention: {user_id}/{item_type}/{item_id}/{filename})
DROP POLICY IF EXISTS storage_item_images_upload ON storage.objects;
CREATE POLICY storage_item_images_upload ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id IN ('item-images', 'item-thumbnails')
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS storage_item_images_owner_read ON storage.objects;
CREATE POLICY storage_item_images_owner_read ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id IN ('item-images', 'item-thumbnails')
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );

DROP POLICY IF EXISTS storage_item_images_owner_delete ON storage.objects;
CREATE POLICY storage_item_images_owner_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id IN ('item-images', 'item-thumbnails')
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );
