-- Additive migration: section-wide CMS drafts, public published copies and rollback snapshots.
-- Does not modify any earlier migration. record_admin_audit is replaced with a superset of its prior allow-list.

create table if not exists public.cms_site_sections (
  id uuid primary key default gen_random_uuid(),
  route text not null check (route ~ '^(\*|/[a-z0-9/_-]*)$' and length(route) <= 120),
  section_key text not null check (section_key ~ '^[a-z][a-z0-9_-]{0,59}$'),
  section_type text not null check (section_type in ('header_nav','hero','content_block','media_gallery','cta','faq','footer')),
  position integer not null default 0 check (position between 0 and 1000),
  content jsonb not null default '{}'::jsonb check (pg_column_size(content) <= 60000),
  updated_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (route, section_key)
);

create table if not exists public.cms_published_sections (
  section_id uuid primary key references public.cms_site_sections(id) on delete cascade,
  route text not null,
  section_key text not null,
  section_type text not null,
  position integer not null default 0,
  content jsonb not null,
  published_by uuid references auth.users(id),
  published_at timestamptz not null default now()
);

create table if not exists public.cms_section_snapshots (
  id uuid primary key default gen_random_uuid(),
  section_id uuid not null references public.cms_site_sections(id) on delete cascade,
  content jsonb not null,
  position integer not null default 0,
  reason text not null check (reason in ('publish','rollback_point')),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index if not exists cms_section_snapshots_section_idx on public.cms_section_snapshots(section_id, created_at desc);
create index if not exists cms_published_sections_route_idx on public.cms_published_sections(route, position);

alter table public.cms_site_sections enable row level security;
alter table public.cms_published_sections enable row level security;
alter table public.cms_section_snapshots enable row level security;

grant select, insert, update, delete on public.cms_site_sections to authenticated;
grant select on public.cms_published_sections to anon, authenticated;
grant select on public.cms_section_snapshots to authenticated;

drop policy if exists "staff read section drafts" on public.cms_site_sections;
create policy "staff read section drafts" on public.cms_site_sections for select to authenticated
  using ((select public.has_c21_role(array['owner','admin','editor','reviewer'])));
drop policy if exists "content roles write section drafts" on public.cms_site_sections;
create policy "content roles write section drafts" on public.cms_site_sections for all to authenticated
  using ((select public.has_c21_role(array['owner','admin','editor'])))
  with check ((select public.has_c21_role(array['owner','admin','editor'])));
drop policy if exists "public reads published sections" on public.cms_published_sections;
create policy "public reads published sections" on public.cms_published_sections for select to anon, authenticated
  using (true);
drop policy if exists "staff read section snapshots" on public.cms_section_snapshots;
create policy "staff read section snapshots" on public.cms_section_snapshots for select to authenticated
  using ((select public.has_c21_role(array['owner','admin','editor','reviewer'])));

drop trigger if exists cms_site_sections_set_updated_at on public.cms_site_sections;
create trigger cms_site_sections_set_updated_at before update on public.cms_site_sections
  for each row execute function public.set_updated_at();

create or replace function public.record_admin_audit(
  p_action text,
  p_table_name text,
  p_record_id uuid,
  p_details jsonb default '{}'::jsonb
) returns uuid language plpgsql security definer set search_path = pg_catalog
as $$
declare
  audit_id uuid;
begin
  if (select auth.uid()) is null
    or not public.has_c21_role(array['owner','admin','editor','reviewer','finance','safeguarding']) then
    raise exception 'administrator role required';
  end if;
  if p_action !~ '^[a-z][a-z0-9_.]{0,59}$' or p_table_name not in ('media_assets', 'email_templates', 'cms_site_sections')
    or pg_column_size(coalesce(p_details, '{}'::jsonb)) > 4000 then
    raise exception 'invalid audit entry';
  end if;
  insert into public.audit_logs(actor_id, action, table_name, record_id, details)
  values ((select auth.uid()), p_action, p_table_name, p_record_id, coalesce(p_details, '{}'::jsonb))
  returning id into audit_id;
  return audit_id;
end;
$$;
revoke all on function public.record_admin_audit(text, text, uuid, jsonb) from public, anon;
grant execute on function public.record_admin_audit(text, text, uuid, jsonb) to authenticated;

-- Media ids referenced by a section: content.mediaAssetId and content.items[*].mediaAssetId.
create or replace function public.cms_section_media_ids(p_content jsonb)
returns uuid[] language sql immutable set search_path = pg_catalog
as $$
  select coalesce(array_agg(distinct v::uuid), array[]::uuid[])
  from (
    select p_content->>'mediaAssetId' as v
    union all
    select item->>'mediaAssetId'
    from jsonb_array_elements(case when jsonb_typeof(p_content->'items') = 'array' then p_content->'items' else '[]'::jsonb end) as item
  ) refs
  where v is not null and v <> '';
$$;

-- Publishing copies the draft to the public table only when every referenced image is
-- published, unarchived and backed by active publication consent (guardian-confirmed for children).
create or replace function public.publish_cms_section(p_section_id uuid)
returns void language plpgsql security definer set search_path = pg_catalog
as $$
declare
  draft public.cms_site_sections%rowtype;
  media_ids uuid[];
  ok_count integer;
begin
  if (select auth.uid()) is null or not public.has_c21_role(array['owner','admin','editor']) then
    raise exception 'content role required';
  end if;
  select * into draft from public.cms_site_sections where id = p_section_id for update;
  if not found then raise exception 'section not found'; end if;
  media_ids := public.cms_section_media_ids(draft.content);
  if cardinality(media_ids) > 0 then
    select count(*) into ok_count
    from public.get_published_media(media_ids) g
    join public.media_assets m on m.id = g.id and m.archived_at is null;
    if ok_count <> cardinality(media_ids) then
      raise exception 'every image in a published section needs active publication consent';
    end if;
  end if;
  insert into public.cms_published_sections(section_id, route, section_key, section_type, position, content, published_by, published_at)
  values (draft.id, draft.route, draft.section_key, draft.section_type, draft.position, draft.content, (select auth.uid()), now())
  on conflict (section_id) do update
    set route = excluded.route, section_key = excluded.section_key, section_type = excluded.section_type,
        position = excluded.position, content = excluded.content, published_by = excluded.published_by, published_at = excluded.published_at;
  insert into public.cms_section_snapshots(section_id, content, position, reason, created_by)
  values (draft.id, draft.content, draft.position, 'publish', (select auth.uid()));
  insert into public.audit_logs(actor_id, action, table_name, record_id, details)
  values ((select auth.uid()), 'section.publish', 'cms_site_sections', draft.id,
    jsonb_build_object('route', draft.route, 'section_key', draft.section_key, 'media_count', cardinality(media_ids)));
end;
$$;
revoke all on function public.publish_cms_section(uuid) from public, anon;
grant execute on function public.publish_cms_section(uuid) to authenticated;

create or replace function public.unpublish_cms_section(p_section_id uuid)
returns void language plpgsql security definer set search_path = pg_catalog
as $$
begin
  if (select auth.uid()) is null or not public.has_c21_role(array['owner','admin','editor']) then
    raise exception 'content role required';
  end if;
  delete from public.cms_published_sections where section_id = p_section_id;
  insert into public.audit_logs(actor_id, action, table_name, record_id, details)
  values ((select auth.uid()), 'section.unpublish', 'cms_site_sections', p_section_id, '{}'::jsonb);
end;
$$;
revoke all on function public.unpublish_cms_section(uuid) from public, anon;
grant execute on function public.unpublish_cms_section(uuid) to authenticated;

-- Rollback restores a snapshot into the draft only; it must be published again, re-running the consent gate.
create or replace function public.rollback_cms_section(p_snapshot_id uuid)
returns uuid language plpgsql security definer set search_path = pg_catalog
as $$
declare
  snap public.cms_section_snapshots%rowtype;
begin
  if (select auth.uid()) is null or not public.has_c21_role(array['owner','admin','editor']) then
    raise exception 'content role required';
  end if;
  select * into snap from public.cms_section_snapshots where id = p_snapshot_id;
  if not found then raise exception 'snapshot not found'; end if;
  update public.cms_site_sections set content = snap.content, position = snap.position, updated_by = (select auth.uid())
  where id = snap.section_id;
  insert into public.audit_logs(actor_id, action, table_name, record_id, details)
  values ((select auth.uid()), 'section.rollback', 'cms_site_sections', snap.section_id, jsonb_build_object('snapshot_id', snap.id));
  return snap.section_id;
end;
$$;
revoke all on function public.rollback_cms_section(uuid) from public, anon;
grant execute on function public.rollback_cms_section(uuid) to authenticated;
