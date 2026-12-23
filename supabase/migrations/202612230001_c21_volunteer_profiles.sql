-- Additive migration: admin-managed volunteer carousel records.
-- Identifiable photos require documented consent, so a profile cannot be published without consent_confirmed.

create table public.volunteer_profiles (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  role text not null check (char_length(btrim(role)) between 1 and 120),
  image_url text not null check (image_url ~ '^(https://[A-Za-z0-9-]+\.supabase\.co/[^[:space:]<>"'']*|/[A-Za-z0-9._~-][A-Za-z0-9._~/-]*)$' and image_url !~ '\.\.' and char_length(image_url) <= 500),
  sort_order integer not null default 0 check (sort_order >= 0),
  consent_confirmed boolean not null default false,
  published boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint volunteer_profiles_publish_requires_consent check (not published or consent_confirmed)
);

create index volunteer_profiles_published_order_idx on public.volunteer_profiles(published, sort_order, created_at);

create trigger volunteer_profiles_set_updated_at before update on public.volunteer_profiles
  for each row execute function public.set_updated_at();
create trigger audit_volunteer_profiles after insert or update or delete on public.volunteer_profiles
  for each row execute function public.audit_cms_change();

alter table public.volunteer_profiles enable row level security;

grant select on public.volunteer_profiles to anon, authenticated;
grant insert, update, delete on public.volunteer_profiles to authenticated;

create policy "published volunteer profiles public read" on public.volunteer_profiles
  for select to anon, authenticated
  using (published = true or public.has_c21_role(array['owner','admin','editor','reviewer']));
create policy "content editors manage volunteer profiles" on public.volunteer_profiles
  for all to authenticated
  using (public.has_c21_role(array['owner','admin','editor']))
  with check (public.has_c21_role(array['owner','admin','editor']));
