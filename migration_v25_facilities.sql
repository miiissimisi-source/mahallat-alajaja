-- V25: مرافق قرية العجائجة
-- نفّذ هذا الملف مرة واحدة في Supabase SQL Editor قبل نشر النسخة V25.
create table if not exists public.village_facilities (
  id uuid primary key default gen_random_uuid(),
  category text not null,
  name text not null,
  description text,
  services text,
  address text,
  map_url text,
  phone text,
  whatsapp text,
  facebook_url text,
  website text,
  hours text,
  main_image text,
  gallery_images jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint village_facilities_category_name_unique unique(category,name)
);

alter table public.village_facilities enable row level security;
drop policy if exists "Public can read village facilities" on public.village_facilities;
create policy "Public can read village facilities" on public.village_facilities
  for select using (true);
drop policy if exists "Admins manage village facilities" on public.village_facilities;
create policy "Admins manage village facilities" on public.village_facilities
  for all using (public.is_app_admin()) with check (public.is_app_admin());
grant select on public.village_facilities to anon, authenticated;
grant insert, update, delete on public.village_facilities to authenticated;

insert into public.village_facilities(category,name) values
('المدارس والمؤسسات التربوية','ابتدائية الشهيد زكري موسى'),
('المدارس والمؤسسات التربوية','ابتدائية دراريس محمد'),
('المدارس والمؤسسات التربوية','متوسطة الشهيد العيدوني محمد'),
('المدارس والمؤسسات التربوية','ثانوية العجائجة'),
('المساجد','مسجد بلال بن رباح'),
('المساجد','مسجد زكري موسى'),
('المساجد','مسجد العجائجة تاحتا'),
('المرافق الإدارية','الملحقة البلدية للعجائجة'),
('البريد','مكتب بريد زكري موسى'),
('التعليم القرآني','مدرسة ورش لتحفيظ القرآن الكريم'),
('الرياضة والشباب','الملعب الجواري بالعجائجة'),
('الرياضة والشباب','دار الشباب بالعجائجة'),
('الجمعيات','جمعية النادي الأخضر للعجائجة')
on conflict(category,name) do nothing;
