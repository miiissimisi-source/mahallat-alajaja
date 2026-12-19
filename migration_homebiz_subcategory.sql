-- نفّذ هذا التعديل مرة واحدة في Supabase SQL Editor
alter table public.shops
add column if not exists subcategory text;

create index if not exists shops_category_subcategory_idx
on public.shops (category, subcategory);
