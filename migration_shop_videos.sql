-- تفعيل تخزين فيديوهات المحلات دون المساس بالبيانات الموجودة
ALTER TABLE public.shops
ADD COLUMN IF NOT EXISTS videos JSONB NOT NULL DEFAULT '[]'::jsonb;

-- حاوية عامة للمشاهدة، والرفع/الحذف للمدير المسجل فقط
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'shop-videos',
  'shop-videos',
  true,
  52428800,
  ARRAY['video/mp4','video/quicktime','video/webm','video/ogg']
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 52428800,
  allowed_mime_types = ARRAY['video/mp4','video/quicktime','video/webm','video/ogg'];

DROP POLICY IF EXISTS "Public can view shop videos" ON storage.objects;
DROP POLICY IF EXISTS "Admins can upload shop videos" ON storage.objects;
DROP POLICY IF EXISTS "Admins can update shop videos" ON storage.objects;
DROP POLICY IF EXISTS "Admins can delete shop videos" ON storage.objects;

CREATE POLICY "Public can view shop videos"
ON storage.objects FOR SELECT
USING (bucket_id = 'shop-videos');

CREATE POLICY "Admins can upload shop videos"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'shop-videos'
  AND public.is_app_admin()
  AND (storage.foldername(name))[1] IS NOT NULL
);

CREATE POLICY "Admins can update shop videos"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'shop-videos' AND public.is_app_admin())
WITH CHECK (bucket_id = 'shop-videos' AND public.is_app_admin());

CREATE POLICY "Admins can delete shop videos"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'shop-videos' AND public.is_app_admin());
