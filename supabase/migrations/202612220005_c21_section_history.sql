-- Additive migration: per-section revision history listing and atomic restore.
-- Does not modify any earlier migration. Reads existing cms_section_snapshots and writes audit_logs.

-- History for one section: snapshots with timestamps and an actor label (display name, else role).
-- Content roles and reviewers only; never exposes email addresses.
create or replace function public.list_cms_section_history(p_section_id uuid)
returns table(id uuid, created_at timestamptz, reason text, created_by uuid, actor_label text, snapshot_position integer, content jsonb, is_live boolean)
language plpgsql stable security definer set search_path = pg_catalog
as $$
begin
  if (select auth.uid()) is null or not public.has_c21_role(array['owner','admin','editor','reviewer']) then
    raise exception 'staff role required';
  end if;
  return query
    select s.id, s.created_at, s.reason, s.created_by,
      coalesce(nullif(p.display_name, ''), r.role, 'unknown'),
      s."position", s.content,
      coalesce((select pub.content = s.content from public.cms_published_sections pub where pub.section_id = s.section_id), false)
    from public.cms_section_snapshots s
    left join public.profiles p on p.id = s.created_by
    left join public.admin_roles r on r.user_id = s.created_by
    where s.section_id = p_section_id
    order by s.created_at desc
    limit 50;
end;
$$;
revoke all on function public.list_cms_section_history(uuid) from public, anon;
grant execute on function public.list_cms_section_history(uuid) to authenticated;

-- Restores a snapshot into the draft and, when requested, publishes it in the same transaction.
-- publish_cms_section re-runs the media consent gate, so a failed gate rolls back the whole restore.
create or replace function public.restore_cms_section(p_snapshot_id uuid, p_publish boolean default false)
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
  values ((select auth.uid()), 'section.restore', 'cms_site_sections', snap.section_id,
    jsonb_build_object('snapshot_id', snap.id, 'snapshot_created_at', snap.created_at, 'published', coalesce(p_publish, false)));
  if coalesce(p_publish, false) then
    perform public.publish_cms_section(snap.section_id);
  end if;
  return snap.section_id;
end;
$$;
revoke all on function public.restore_cms_section(uuid, boolean) from public, anon;
grant execute on function public.restore_cms_section(uuid, boolean) to authenticated;
