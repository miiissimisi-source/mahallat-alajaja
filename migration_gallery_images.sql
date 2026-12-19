-- محلات العجائجة: تفعيل معرض الصور المتعددة
-- آمن: يضيف عموداً فقط ولا يحذف أو يعدّل أي بيانات حالية.
ALTER TABLE public.shops
ADD COLUMN IF NOT EXISTS gallery_images JSONB NOT NULL DEFAULT '[]'::jsonb;
