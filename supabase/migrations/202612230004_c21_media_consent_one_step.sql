-- One-step "record consent and publish" for media. The publication trigger
-- enforce_media_publication_consent() is unchanged and still runs on the update below.
-- Every call writes a consent_records row (unless an active one is already linked) and an audit entry.
create or replace function public.record_media_publication_consent(
  p_media_id uuid,
  p_subject_name text,
  p_purpose text,
  p_publish boolean
) returns uuid language plpgsql security definer set search_path = pg_catalog
as $$
declare
  asset record;
  linked record;
  consent_id uuid;
  actor uuid := (select auth.uid());
  subject text := btrim(coalesce(p_subject_name, ''));
  purpose text := btrim(coalesce(p_purpose, ''));
begin
  if actor is null or not public.has_c21_role(array['owner','admin','editor']) then
    raise exception 'content editor role required';
  end if;
  if char_length(subject) < 1 or char_length(subject) > 120 or char_length(purpose) > 300 then
    raise exception 'invalid consent details';
  end if;
  select id, alt_text, decorative, archived_at, consent_record_id into asset
    from public.media_assets where id = p_media_id for update;
  if not found then raise exception 'media not found'; end if;
  if asset.archived_at is not null then raise exception 'archived media cannot be published'; end if;
  if p_publish and not asset.decorative and btrim(asset.alt_text) = '' then
    raise exception 'alt text required before publishing';
  end if;

  if asset.consent_record_id is not null then
    select c.id, c.subject_type, c.granted, c.withdrawn_at, c.guardian_confirmed, c.consent_type into linked
      from public.consent_records c where c.id = asset.consent_record_id;
    if found and linked.consent_type = 'publication' and linked.subject_type in ('media', 'child')
      and linked.granted and linked.withdrawn_at is null and (linked.subject_type <> 'child' or linked.guardian_confirmed) then
      consent_id := linked.id;
    elsif found and linked.subject_type = 'child' then
      raise exception 'guardian confirmation is required for child-related media';
    end if;
  end if;

  if consent_id is null then
    insert into public.consent_records(subject_type, subject_id, consent_type, granted, source)
    values ('media', p_media_id, 'publication', true,
      left('admin:' || actor::text || ' | subject: ' || subject || case when purpose = '' then '' else ' | purpose: ' || purpose end, 500))
    returning id into consent_id;
  end if;

  update public.media_assets set consent_record_id = consent_id, published = coalesce(p_publish, false) where id = p_media_id;
  insert into public.audit_logs(actor_id, action, table_name, record_id, details)
  values (actor, case when p_publish then 'media.consent_publish' else 'media.consent_record' end, 'media_assets', p_media_id,
    jsonb_build_object('consent_record_id', consent_id, 'published', coalesce(p_publish, false)));
  return consent_id;
end;
$$;
revoke all on function public.record_media_publication_consent(uuid, text, text, boolean) from public, anon;
grant execute on function public.record_media_publication_consent(uuid, text, text, boolean) to authenticated;
