-- Additive migration: media archival, audit details, CMS email templates and
-- idempotent subscription cancellation. Does not alter objects defined by
-- migrations 202612220001 or 202612220002 other than adding columns/triggers.

alter table public.media_assets
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references auth.users(id);

create or replace function public.block_archived_media_publication()
returns trigger language plpgsql set search_path = pg_catalog
as $$
begin
  if new.archived_at is not null and new.published then
    raise exception 'archived media cannot be published';
  end if;
  return new;
end;
$$;

drop trigger if exists media_archived_stays_private on public.media_assets;
create trigger media_archived_stays_private
  before insert or update of published, archived_at on public.media_assets
  for each row execute function public.block_archived_media_publication();

alter table public.audit_logs
  add column if not exists details jsonb not null default '{}'::jsonb;

-- Lets assigned admins record non-PII mutation details (for example Storage
-- object changes that table triggers cannot see). The actor is always auth.uid().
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
  if p_action !~ '^[a-z][a-z0-9_.]{0,59}$' or p_table_name not in ('media_assets', 'email_templates')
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

create table if not exists public.email_templates (
  id uuid primary key default gen_random_uuid(),
  template_key text not null unique
    check (template_key in ('donation_receipt', 'enrolment_confirmation', 'volunteer_acknowledgement')),
  subject text not null check (length(trim(subject)) between 1 and 200 and subject !~ '[\r\n]'),
  body text not null check (length(trim(body)) between 1 and 5000),
  enabled boolean not null default true,
  created_by uuid references auth.users(id),
  updated_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.email_templates enable row level security;
grant select, insert, update, delete on public.email_templates to authenticated;

drop policy if exists "assigned roles read email templates" on public.email_templates;
create policy "assigned roles read email templates"
  on public.email_templates for select to authenticated
  using (public.has_c21_role(array['owner','admin','editor','finance']));
drop policy if exists "owners and admins write email templates" on public.email_templates;
create policy "owners and admins write email templates"
  on public.email_templates for all to authenticated
  using (public.has_c21_role(array['owner','admin']))
  with check (public.has_c21_role(array['owner','admin']));

drop trigger if exists email_templates_set_updated_at on public.email_templates;
create trigger email_templates_set_updated_at before update on public.email_templates
  for each row execute function public.set_updated_at();
drop trigger if exists audit_email_templates on public.email_templates;
create trigger audit_email_templates after insert or update or delete on public.email_templates
  for each row execute function public.audit_cms_change();

-- Idempotent: repeated calls change nothing and enqueue exactly one confirmation job.
create or replace function public.finalize_subscription_cancellation(
  p_subscription_id uuid,
  p_actor_id uuid,
  p_actor_kind text
) returns table(changed boolean, job_enqueued boolean)
language plpgsql security definer set search_path = pg_catalog
as $$
declare
  sub record;
  donor_email text;
  did_change boolean := false;
  did_enqueue boolean := false;
  new_job uuid;
begin
  if current_setting('request.jwt.claim.role', true) is distinct from 'service_role' then
    raise exception 'service role required';
  end if;
  if p_actor_kind not in ('donor', 'admin') then
    raise exception 'invalid actor kind';
  end if;
  select s.id, s.status, s.provider_subscription_code, s.donor_id
    into sub from public.donor_subscriptions s where s.id = p_subscription_id for update;
  if not found then raise exception 'subscription not found'; end if;
  select d.email into donor_email from public.donors d where d.id = sub.donor_id;

  if sub.status not in ('cancelled', 'completed') then
    update public.donor_subscriptions
      set status = 'cancelled', cancelled_at = coalesce(cancelled_at, now()), updated_at = now()
      where id = sub.id;
    did_change := true;
  end if;

  insert into public.email_jobs(entity_type, entity_id, job_type, idempotency_key, recipient, payload)
  values ('subscription', sub.id, 'subscription_cancellation',
    'subscription_cancellation:' || sub.provider_subscription_code, donor_email, '{}'::jsonb)
  on conflict do nothing
  returning id into new_job;
  did_enqueue := new_job is not null;

  if did_change or did_enqueue then
    insert into public.audit_logs(actor_id, action, table_name, record_id, details)
    values (p_actor_id, 'subscription.cancel', 'donor_subscriptions', sub.id,
      jsonb_build_object('actor_kind', p_actor_kind, 'status_changed', did_change, 'email_job_enqueued', did_enqueue));
  end if;
  return query select did_change, did_enqueue;
end;
$$;
revoke all on function public.finalize_subscription_cancellation(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.finalize_subscription_cancellation(uuid, uuid, text) to service_role;
