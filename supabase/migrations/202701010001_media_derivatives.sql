alter table public.media_assets
  add column if not exists width integer,
  add column if not exists height integer,
  add column if not exists byte_size bigint,
  add column if not exists optimized_byte_size bigint,
  add column if not exists derivatives jsonb not null default '[]'::jsonb;

create or replace function public.valid_media_derivatives(base_path text, variants jsonb)
returns boolean language sql immutable set search_path = pg_catalog
as $$
  select case when jsonb_typeof(variants) <> 'array' then false
    else jsonb_array_length(variants) <= 3 and not exists (
      select 1 from jsonb_array_elements(variants) as v(item)
      where jsonb_typeof(v.item) <> 'object'
        or coalesce(v.item->>'path', '') <> base_path || '.' || coalesce(v.item->>'width', '') || '.webp'
        or coalesce(v.item->>'width', '') !~ '^[1-9][0-9]{0,4}$'
        or coalesce(v.item->>'height', '') !~ '^[1-9][0-9]{0,4}$'
        or coalesce(v.item->>'byte_size', '') !~ '^[1-9][0-9]{0,7}$'
    ) end;
$$;

alter table public.media_assets add constraint media_derivatives_valid
  check (public.valid_media_derivatives(storage_path, derivatives));

create or replace function public.media_object_is_published(object_name text)
returns boolean language sql stable security definer set search_path = pg_catalog
as $$
  select exists (
    select 1 from public.media_assets m
    join public.consent_records c on c.id = m.consent_record_id
    where (m.storage_path = object_name or exists (
      select 1 from jsonb_array_elements(m.derivatives) v where v->>'path' = object_name
    ))
      and m.published and m.archived_at is null
      and c.consent_type = 'publication' and c.granted and c.withdrawn_at is null
      and c.subject_type in ('media', 'child')
      and (c.subject_type <> 'child' or c.guardian_confirmed)
  );
$$;

create or replace function public.get_published_media_variants(p_media_ids uuid[])
returns table(id uuid, storage_path text, mime_type text, alt_text text, decorative boolean, caption text, width integer, height integer, derivatives jsonb)
language sql stable security definer set search_path = pg_catalog
as $$
  select m.id, m.storage_path, m.mime_type, m.alt_text, m.decorative, m.caption, m.width, m.height, m.derivatives
  from public.media_assets m
  join public.consent_records c on c.id = m.consent_record_id
  where m.id = any(coalesce(p_media_ids, array[]::uuid[]))
    and m.published and m.archived_at is null
    and c.consent_type = 'publication' and c.granted and c.withdrawn_at is null
    and c.subject_type in ('media', 'child')
    and (c.subject_type <> 'child' or c.guardian_confirmed);
$$;
revoke all on function public.get_published_media_variants(uuid[]) from public;
grant execute on function public.get_published_media_variants(uuid[]) to anon, authenticated;
