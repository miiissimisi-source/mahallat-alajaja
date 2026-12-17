create extension if not exists pgcrypto;

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.shops (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null,
  description text, address text, phone text, social_url text, hours text,
  image_url text, is_visible boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.shop_comments (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  comment_text text not null check (char_length(comment_text) between 1 and 1200),
  created_at timestamptz not null default now()
);
create table if not exists public.shop_likes (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  visitor_token text not null,
  created_at timestamptz not null default now(),
  unique (shop_id, visitor_token)
);
create table if not exists public.app_settings (
  setting_key text primary key,
  setting_value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create or replace function public.is_app_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.admin_users where user_id = auth.uid()); $$;

alter table public.admin_users enable row level security;
alter table public.shops enable row level security;
alter table public.shop_comments enable row level security;
alter table public.shop_likes enable row level security;
alter table public.app_settings enable row level security;

create policy "public read visible shops" on public.shops
for select using (is_visible or public.is_app_admin());
create policy "admin manage shops" on public.shops
for all using (public.is_app_admin()) with check (public.is_app_admin());

create policy "public read comments" on public.shop_comments
for select using (true);
create policy "visitors add comments" on public.shop_comments
for insert with check (exists (select 1 from public.shops s where s.id=shop_id and s.is_visible));
create policy "admin delete comments" on public.shop_comments
for delete using (public.is_app_admin());

create policy "public read likes" on public.shop_likes
for select using (true);
create policy "visitors add likes" on public.shop_likes
for insert with check (char_length(visitor_token) between 20 and 100 and exists
(select 1 from public.shops s where s.id=shop_id and s.is_visible));

create policy "admin manage settings" on public.app_settings
for all using (public.is_app_admin()) with check (public.is_app_admin());
