-- Additive migration: idempotent Contentful import support.
-- external_id carries the deterministic Contentful identity so re-running the importer upserts instead of duplicating.

alter table public.media_assets add column if not exists external_id text unique;
alter table public.volunteer_profiles add column if not exists external_id text unique;
alter table public.programs add column if not exists external_id text unique;
alter table public.resources add column if not exists external_id text unique;

-- Entries without a dedicated table (team, testimonials, FAQ, mission, aims, achievements, page heroes, change-the-world)
-- are staged here for editorial review. Nothing in this table is publicly readable.
create table if not exists public.content_import_entries (
  external_id text primary key,
  content_type text not null check (content_type ~ '^[A-Za-z][A-Za-z0-9]{0,59}$'),
  source_status text not null check (source_status in ('published', 'draft')),
  payload jsonb not null check (pg_column_size(payload) <= 100000),
  asset_ids text[] not null default array[]::text[],
  imported_at timestamptz not null default now()
);
create index if not exists content_import_entries_type_idx on public.content_import_entries(content_type);

alter table public.content_import_entries enable row level security;
create policy "content roles may read staged imports"
  on public.content_import_entries for select to authenticated
  using ((select public.has_c21_role(array['owner','admin','editor'])));
