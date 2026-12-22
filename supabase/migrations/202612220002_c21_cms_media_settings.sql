create table if not exists public.site_settings (
  id uuid primary key default gen_random_uuid(),
  setting_key text not null unique,
  value jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (status in ('draft', 'review', 'published', 'archived')),
  created_by uuid references auth.users(id),
  updated_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint site_settings_key_format check (setting_key ~ '^[a-z0-9][a-z0-9_-]{0,99}$'),
  constraint site_settings_value_size check (pg_column_size(value) <= 1000000)
);

alter table public.media_assets
  add column if not exists caption text not null default '',
  add column if not exists consent_record_id uuid references public.consent_records(id) on delete restrict,
  add column if not exists published boolean not null default false,
  add column if not exists updated_at timestamptz not null default now();

alter table public.cms_sections
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists created_by uuid references auth.users(id),
  add column if not exists updated_by uuid references auth.users(id);

alter table public.programs
  add column if not exists created_by uuid references auth.users(id),
  add column if not exists updated_by uuid references auth.users(id);

alter table public.events
  add column if not exists created_by uuid references auth.users(id),
  add column if not exists updated_by uuid references auth.users(id);

alter table public.stories
  add column if not exists created_by uuid references auth.users(id),
  add column if not exists updated_by uuid references auth.users(id);

alter table public.resources
  add column if not exists created_by uuid references auth.users(id),
  add column if not exists updated_by uuid references auth.users(id);

alter table public.programs
  add column if not exists featured boolean not null default false;
alter table public.stories
  add column if not exists featured boolean not null default false;
alter table public.events
  add column if not exists featured boolean not null default false;
alter table public.resources
  add column if not exists featured boolean not null default false;

alter table public.donation_tiers
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists updated_by uuid references auth.users(id);
alter table public.donation_plans
  add column if not exists created_by uuid references auth.users(id),
  add column if not exists updated_by uuid references auth.users(id);
alter table public.donations
  add column if not exists frequency text not null default 'one-time'
    check (frequency in ('one-time', 'monthly')),
  add column if not exists plan_id uuid references public.donation_plans(id) on delete set null;
alter table public.donor_subscriptions
  add column if not exists public_anonymous boolean not null default false;

alter table public.email_jobs
  add column if not exists entity_type text,
  add column if not exists entity_id uuid,
  add column if not exists recipient text,
  add column if not exists payload jsonb not null default '{}'::jsonb,
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists max_attempts integer not null default 5
    check (max_attempts between 1 and 10);

alter table public.program_enrollments
  drop constraint if exists program_enrollments_status_check;
alter table public.program_enrollments
  add constraint program_enrollments_status_check
  check (status in ('pending', 'reviewing', 'contacted', 'accepted', 'waitlisted', 'declined', 'withdrawn'));

alter table public.program_enrollments
  add column if not exists updated_at timestamptz not null default now();
alter table public.event_registrations
  add column if not exists updated_at timestamptz not null default now();
alter table public.volunteer_applications
  add column if not exists updated_at timestamptz not null default now();
alter table public.inquiries
  add column if not exists updated_at timestamptz not null default now();
alter table public.admin_roles
  add column if not exists updated_at timestamptz not null default now();
alter table public.donations
  add column if not exists updated_at timestamptz not null default now();
alter table public.donation_ledger
  add column if not exists updated_at timestamptz not null default now();
alter table public.donation_plans
  add column if not exists updated_at timestamptz not null default now();
alter table public.donor_subscriptions
  add column if not exists updated_at timestamptz not null default now();
alter table public.consent_records
  add column if not exists updated_at timestamptz not null default now();
alter table public.webhook_events
  add column if not exists updated_at timestamptz not null default now();

create unique index if not exists email_jobs_entity_type_id_job_type_idx
  on public.email_jobs(entity_type, entity_id, job_type)
  where entity_id is not null;
create index if not exists site_settings_status_key_idx
  on public.site_settings(status, setting_key);
create index if not exists media_assets_published_idx
  on public.media_assets(published, created_at desc);
create index if not exists programs_featured_published_idx on public.programs(featured, status, title);
create index if not exists stories_featured_published_idx on public.stories(featured, status, published_at desc);
create index if not exists events_featured_published_idx on public.events(featured, status, starts_at);
create index if not exists resources_featured_published_idx on public.resources(featured, status, title);
create index if not exists donations_plan_created_idx on public.donations(plan_id, created_at desc);
create index if not exists donor_subscriptions_plan_status_idx on public.donor_subscriptions(plan_id, status);

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = pg_catalog
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger site_settings_set_updated_at before update on public.site_settings
  for each row execute function public.set_updated_at();
create trigger media_assets_set_updated_at before update on public.media_assets
  for each row execute function public.set_updated_at();
create trigger cms_sections_set_updated_at before update on public.cms_sections
  for each row execute function public.set_updated_at();
create trigger donation_tiers_set_updated_at before update on public.donation_tiers
  for each row execute function public.set_updated_at();
create trigger email_jobs_set_updated_at before update on public.email_jobs
  for each row execute function public.set_updated_at();
create trigger program_enrollments_set_updated_at before update on public.program_enrollments
  for each row execute function public.set_updated_at();
create trigger event_registrations_set_updated_at before update on public.event_registrations
  for each row execute function public.set_updated_at();
create trigger volunteer_applications_set_updated_at before update on public.volunteer_applications
  for each row execute function public.set_updated_at();
create trigger inquiries_set_updated_at before update on public.inquiries
  for each row execute function public.set_updated_at();
create trigger admin_roles_set_updated_at before update on public.admin_roles
  for each row execute function public.set_updated_at();
create trigger donations_set_updated_at before update on public.donations
  for each row execute function public.set_updated_at();
create trigger donation_ledger_set_updated_at before update on public.donation_ledger
  for each row execute function public.set_updated_at();
create trigger donation_plans_set_updated_at before update on public.donation_plans
  for each row execute function public.set_updated_at();
create trigger donor_subscriptions_set_updated_at before update on public.donor_subscriptions
  for each row execute function public.set_updated_at();
create trigger consent_records_set_updated_at before update on public.consent_records
  for each row execute function public.set_updated_at();
create trigger webhook_events_set_updated_at before update on public.webhook_events
  for each row execute function public.set_updated_at();

create trigger cms_pages_set_updated_at before update on public.cms_pages
  for each row execute function public.set_updated_at();
create trigger programs_set_updated_at before update on public.programs
  for each row execute function public.set_updated_at();
create trigger events_set_updated_at before update on public.events
  for each row execute function public.set_updated_at();
create trigger stories_set_updated_at before update on public.stories
  for each row execute function public.set_updated_at();
create trigger resources_set_updated_at before update on public.resources
  for each row execute function public.set_updated_at();
create trigger donors_set_updated_at before update on public.donors
  for each row execute function public.set_updated_at();
create or replace function public.enforce_story_publication_consent()
returns trigger language plpgsql security definer set search_path = pg_catalog
as $$
declare
  consent_type text;
  subject_type text;
  granted boolean;
  withdrawn_at timestamptz;
  guardian_confirmed boolean;
begin
  if new.status = 'published' then
    select c.consent_type, c.subject_type, c.granted, c.withdrawn_at, c.guardian_confirmed
      into consent_type, subject_type, granted, withdrawn_at, guardian_confirmed
      from public.consent_records c where c.id = new.consent_record_id for key share;
    if not found or consent_type <> 'publication' or subject_type not in ('story', 'child')
      or not granted or withdrawn_at is not null
      or (subject_type = 'child' and not guardian_confirmed) then
      raise exception 'active publication consent is required before publishing a story';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.sync_publication_timestamp()
returns trigger language plpgsql set search_path = pg_catalog
as $$
begin
  if new.status = 'published' then
    new.published_at = coalesce(new.published_at, now());
  elsif tg_op = 'UPDATE' then
    if old.status = 'published' then
      new.published_at = null;
    end if;
  end if;
  return new;
end;
$$;
create trigger cms_pages_set_published_at before insert or update of status on public.cms_pages
  for each row execute function public.sync_publication_timestamp();
create trigger stories_set_published_at before insert or update of status on public.stories
  for each row execute function public.sync_publication_timestamp();

create or replace function public.enforce_media_publication_consent()
returns trigger language plpgsql security definer set search_path = pg_catalog
as $$
declare
  consent_type text;
  subject_type text;
  granted boolean;
  withdrawn_at timestamptz;
  guardian_confirmed boolean;
begin
  if new.published then
    select c.consent_type, c.subject_type, c.granted, c.withdrawn_at, c.guardian_confirmed
      into consent_type, subject_type, granted, withdrawn_at, guardian_confirmed
      from public.consent_records c where c.id = new.consent_record_id for key share;
    if not found or consent_type <> 'publication' or subject_type not in ('media', 'child')
      or not granted or withdrawn_at is not null
      or (subject_type = 'child' and not guardian_confirmed) then
      raise exception 'active publication consent is required before publishing media';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.retract_media_after_consent_withdrawal()
returns trigger language plpgsql security definer set search_path = pg_catalog
as $$
begin
  if old.granted and (not new.granted or new.withdrawn_at is not null) then
    update public.media_assets set published = false
      where consent_record_id = new.id and published;
  end if;
  return new;
end;
$$;

create trigger media_require_active_consent
  before insert or update of published, consent_record_id on public.media_assets
  for each row execute function public.enforce_media_publication_consent();
create trigger media_consent_withdrawal_unpublishes
  after update of granted, withdrawn_at on public.consent_records
  for each row execute function public.retract_media_after_consent_withdrawal();

create or replace function public.media_object_is_published(object_name text)
returns boolean language sql stable security definer set search_path = pg_catalog
as $$
  select exists (
    select 1
    from public.media_assets m
    left join public.consent_records c on c.id = m.consent_record_id
    where m.storage_path = object_name
      and m.published
      and m.consent_record_id is not null
      and c.consent_type = 'publication'
      and c.granted
      and c.withdrawn_at is null
      and c.subject_type in ('media', 'child')
      and (c.subject_type <> 'child' or c.guardian_confirmed)
  );
$$;
revoke all on function public.media_object_is_published(text) from public;
grant execute on function public.media_object_is_published(text) to anon, authenticated;

create or replace function public.get_published_media(p_media_ids uuid[])
returns table(id uuid, storage_path text, alt_text text, decorative boolean, caption text)
language sql stable security definer set search_path = pg_catalog
as $$
  select m.id, m.storage_path, m.alt_text, m.decorative, m.caption
  from public.media_assets m
  join public.consent_records c on c.id = m.consent_record_id
  where m.id = any(coalesce(p_media_ids, array[]::uuid[]))
    and m.published
    and c.consent_type = 'publication'
    and c.granted
    and c.withdrawn_at is null
    and c.subject_type in ('media', 'child')
    and (c.subject_type <> 'child' or c.guardian_confirmed);
$$;
revoke all on function public.get_published_media(uuid[]) from public;
grant execute on function public.get_published_media(uuid[]) to anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('c21-media', 'c21-media', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "public may read explicitly consented media"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'c21-media' and public.media_object_is_published(name));
create policy "content roles may read private media"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'c21-media'
    and (select public.has_c21_role(array['owner','admin','editor']))
  );
create policy "content roles upload private media"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'c21-media'
    and (select public.has_c21_role(array['owner','admin','editor']))
  );
create policy "content roles update private media"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'c21-media'
    and (select public.has_c21_role(array['owner','admin','editor']))
  )
  with check (
    bucket_id = 'c21-media'
    and (select public.has_c21_role(array['owner','admin','editor']))
  );
create policy "content roles delete private media"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'c21-media'
    and (select public.has_c21_role(array['owner','admin','editor']))
  );

alter table public.site_settings enable row level security;
revoke all on function public.has_c21_role(text[]) from public;
grant execute on function public.has_c21_role(text[]) to anon, authenticated;
grant select on public.site_settings to anon, authenticated;
grant insert, update, delete on public.site_settings to authenticated;
grant select on public.media_assets to authenticated;
grant select on public.donation_plans to anon;

drop policy if exists "published programs public read" on public.programs;
drop policy if exists "published events public read" on public.events;
drop policy if exists "published stories public read" on public.stories;
drop policy if exists "published resources public read" on public.resources;
drop policy if exists "published pages public read" on public.cms_pages;
drop policy if exists "public sections published pages" on public.cms_sections;
drop policy if exists "enabled tiers public read" on public.donation_tiers;
create policy "published programs and assigned editors read"
  on public.programs for select to anon, authenticated
  using (status = 'published' or public.has_c21_role(array['owner','admin','editor','reviewer']));
create policy "published events and assigned editors read"
  on public.events for select to anon, authenticated
  using (status = 'published' or public.has_c21_role(array['owner','admin','editor','reviewer']));
create policy "published consented stories and assigned roles read"
  on public.stories for select to anon, authenticated
  using (
    (status = 'published' and consent_record_id is not null)
    or public.has_c21_role(array['owner','admin','editor','safeguarding'])
  );
create policy "published resources and assigned editors read"
  on public.resources for select to anon, authenticated
  using (status = 'published' or public.has_c21_role(array['owner','admin','editor']));
create policy "published pages and assigned editors read"
  on public.cms_pages for select to anon, authenticated
  using (status = 'published' or public.has_c21_role(array['owner','admin','editor']));
create policy "sections of visible pages read"
  on public.cms_sections for select to anon, authenticated
  using (
    exists (select 1 from public.cms_pages p where p.id = page_id and p.status = 'published')
    or public.has_c21_role(array['owner','admin','editor'])
  );
create policy "enabled donation tiers and finance roles read"
  on public.donation_tiers for select to anon, authenticated
  using (enabled or public.has_c21_role(array['owner','admin','finance']));
create policy "public reads published site settings"
  on public.site_settings for select to anon, authenticated
  using (status = 'published' or public.has_c21_role(array['owner','admin','editor']));
create policy "content editors manage site settings"
  on public.site_settings for all to authenticated
  using (public.has_c21_role(array['owner','admin','editor']))
  with check (public.has_c21_role(array['owner','admin','editor']));
create policy "content editors manage media metadata"
  on public.media_assets for all to authenticated
  using (public.has_c21_role(array['owner','admin','editor']))
  with check (public.has_c21_role(array['owner','admin','editor']));
create policy "public reads enabled monthly donation plans"
  on public.donation_plans for select to anon, authenticated
  using (enabled and interval = 'monthly' or public.has_c21_role(array['owner','admin','finance']));
create trigger audit_site_settings after insert or update or delete on public.site_settings
  for each row execute function public.audit_cms_change();
create trigger audit_media_assets after insert or update or delete on public.media_assets
  for each row execute function public.audit_cms_change();
create trigger audit_donation_plans after insert or update or delete on public.donation_plans
  for each row execute function public.audit_cms_change();

create or replace function public.record_public_form(
  p_kind text,
  p_name text,
  p_email text,
  p_message text,
  p_program_slug text default null,
  p_event_slug text default null
) returns uuid language plpgsql security definer set search_path = pg_catalog
as $$
declare
  form_id uuid;
  program_uuid uuid;
  event_uuid uuid;
  normalized_email text := lower(trim(p_email));
  entity_name text;
begin
  if current_setting('request.jwt.claim.role', true) is distinct from 'service_role' then
    raise exception 'service role required';
  end if;
  if p_kind not in ('inquiry', 'enrollment', 'volunteer', 'event')
    or length(trim(p_name)) not between 1 and 100
    or length(trim(p_message)) not between 1 and 3000
    or normalized_email !~* '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then
    raise exception 'invalid enquiry';
  end if;

  if p_kind = 'volunteer' then
    insert into public.volunteer_applications(full_name, email, message)
    values (trim(p_name), normalized_email, trim(p_message)) returning id into form_id;
    entity_name := 'volunteer';
  elsif p_kind = 'enrollment' then
    select id into program_uuid from public.programs
      where slug = p_program_slug and status = 'published' and availability in ('open','limited','enquiries_open');
    if program_uuid is null then raise exception 'programme is not currently available'; end if;
    insert into public.program_enrollments(program_id, full_name, email, notes)
    values (program_uuid, trim(p_name), normalized_email, trim(p_message)) returning id into form_id;
    entity_name := 'enrollment';
  elsif p_kind = 'event' then
    select id into event_uuid from public.events
      where slug = p_event_slug and status = 'published' and starts_at > now()
      for update;
    if event_uuid is null then raise exception 'event registration is not currently available'; end if;
    if exists (select 1 from public.events e where e.id = event_uuid and e.capacity is not null
      and (select count(*) from public.event_registrations r where r.event_id = event_uuid and r.status in ('pending','confirmed')) >= e.capacity) then
      raise exception 'event capacity reached';
    end if;
    insert into public.event_registrations(event_id, full_name, email)
    values (event_uuid, trim(p_name), normalized_email) returning id into form_id;
    entity_name := 'event_registration';
  else
    insert into public.inquiries(name, email, message, category)
    values (trim(p_name), normalized_email, trim(p_message), 'inquiry') returning id into form_id;
    entity_name := 'inquiry';
  end if;

  insert into public.consent_records(subject_type, subject_id, consent_type, email, granted, source)
  values ('enquiry', form_id, 'response', normalized_email, true, 'website form');

  insert into public.email_jobs(entity_type, entity_id, job_type, idempotency_key, recipient, payload)
  values (
    entity_name,
    form_id,
    'application_confirmation',
    'application_confirmation:' || entity_name || ':' || form_id::text,
    normalized_email,
    jsonb_build_object('name', trim(p_name), 'kind', p_kind, 'program_slug', p_program_slug, 'event_slug', p_event_slug)
  );
  return form_id;
end;
$$;

grant execute on function public.record_public_form(text, text, text, text, text, text) to service_role;
revoke all on function public.record_public_form(text, text, text, text, text, text) from public, anon, authenticated;

create or replace function public.claim_email_job(p_job_id uuid)
returns table(id uuid, job_type text, recipient text, payload jsonb)
language plpgsql security definer set search_path = pg_catalog
as $$
begin
  if current_setting('request.jwt.claim.role', true) is distinct from 'service_role' then
    raise exception 'service role required';
  end if;
  return query
  update public.email_jobs j
    set status = 'sending', attempts = attempts + 1
    where j.id = p_job_id and j.status in ('queued', 'failed') and j.attempts < j.max_attempts
    returning j.id, j.job_type, j.recipient, j.payload;
end;
$$;

create or replace function public.claim_donation_receipt(p_reference text)
returns table(job_id uuid, email text, amount_kobo bigint)
language plpgsql security definer set search_path = pg_catalog
as $$
begin
  if current_setting('request.jwt.claim.role', true) is distinct from 'service_role' then
    raise exception 'service role required';
  end if;
  return query
  update public.email_jobs j set status = 'sending', attempts = attempts + 1
  from public.donations d join public.donors r on r.id = d.donor_id
  where j.donation_id = d.id and d.reference = p_reference
    and j.job_type = 'donation_receipt' and j.status in ('queued', 'failed')
    and j.attempts < j.max_attempts
  returning j.id, r.email, d.amount_kobo;
end;
$$;

create or replace function public.finish_email_job(p_job_id uuid, p_sent boolean, p_error text default null)
returns boolean language plpgsql security definer set search_path = pg_catalog
as $$
begin
  if current_setting('request.jwt.claim.role', true) is distinct from 'service_role' then
    raise exception 'service role required';
  end if;
  update public.email_jobs
    set status = case when p_sent then 'sent' else 'failed' end,
        sent_at = case when p_sent then now() else null end,
        last_error = case when p_sent then null else left(coalesce(p_error, 'Delivery failed'), 500) end
    where id = p_job_id and status = 'sending';
  return found;
end;
$$;

grant execute on function public.claim_email_job(uuid) to service_role;
grant execute on function public.claim_donation_receipt(text) to service_role;
grant execute on function public.finish_email_job(uuid, boolean, text) to service_role;
revoke all on function public.claim_email_job(uuid) from public, anon, authenticated;
revoke all on function public.claim_donation_receipt(text) from public, anon, authenticated;
revoke all on function public.finish_email_job(uuid, boolean, text) from public, anon, authenticated;

create or replace function public.prepare_monthly_donation(
  p_reference text,
  p_amount_kobo bigint,
  p_email text,
  p_is_anonymous boolean,
  p_plan_id uuid
) returns uuid language plpgsql security definer set search_path = pg_catalog
as $$
declare
  donor_id uuid;
  donation_id uuid;
  plan_amount bigint;
begin
  if current_setting('request.jwt.claim.role', true) is distinct from 'service_role' then
    raise exception 'service role required';
  end if;
  if p_amount_kobo < 10000 or p_amount_kobo > 10000000000
    or p_email !~* '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
    or p_reference !~ '^c21_[a-f0-9]{32}$' then
    raise exception 'invalid pending monthly donation';
  end if;
  select amount_kobo into plan_amount from public.donation_plans
    where id = p_plan_id and enabled and interval = 'monthly' and provider_plan_code is not null;
  if plan_amount is null or plan_amount <> p_amount_kobo then
    raise exception 'enabled monthly plan does not match the requested amount';
  end if;
  insert into public.donors(email)
  values (lower(p_email))
  on conflict (email) do update set updated_at = now()
  returning id into donor_id;
  insert into public.donations(donor_id, reference, amount_kobo, status, public_anonymous, frequency, plan_id)
  values (donor_id, p_reference, p_amount_kobo, 'pending', p_is_anonymous, 'monthly', p_plan_id)
  returning id into donation_id;
  return donation_id;
end;
$$;

create or replace function public.record_subscription_event(
  p_payload_hash text,
  p_event_type text,
  p_subscription_code text,
  p_email text,
  p_provider_plan_code text,
  p_status text,
  p_next_payment_at timestamptz default null,
  p_is_anonymous boolean default false
) returns boolean language plpgsql security definer set search_path = pg_catalog
as $$
declare
  donor_id uuid;
  plan_id uuid;
begin
  if current_setting('request.jwt.claim.role', true) is distinct from 'service_role' then
    raise exception 'service role required';
  end if;
  if p_payload_hash !~ '^[a-f0-9]{64}$'
    or p_event_type not in ('subscription.create', 'subscription.disable', 'subscription.not_renew')
    or p_status not in ('active', 'cancelled', 'non-renewing')
    or p_subscription_code is null or length(p_subscription_code) > 160
    or p_email !~* '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
    or p_provider_plan_code is null or length(p_provider_plan_code) > 160 then
    raise exception 'invalid subscription event';
  end if;
  insert into public.webhook_events(provider, payload_hash, event_type, provider_reference)
  values ('paystack', p_payload_hash, p_event_type, p_subscription_code)
  on conflict (payload_hash) do nothing;
  if not found then return false; end if;

  select id into donor_id from public.donors where email = lower(p_email);
  select id into plan_id from public.donation_plans where provider_plan_code = p_provider_plan_code;
  if donor_id is null or plan_id is null then raise exception 'subscription donor or plan was not found'; end if;

  insert into public.donor_subscriptions(
    donor_id, plan_id, provider_subscription_code, status, next_payment_at, public_anonymous, cancelled_at
  ) values (
    donor_id, plan_id, p_subscription_code, p_status, p_next_payment_at, p_is_anonymous,
    case when p_status in ('cancelled', 'non-renewing') then now() else null end
  )
  on conflict (provider_subscription_code) do update set
    status = case
      when public.donor_subscriptions.status in ('cancelled', 'non-renewing', 'completed')
        and excluded.status = 'active' then public.donor_subscriptions.status
      else excluded.status
    end,
    next_payment_at = coalesce(excluded.next_payment_at, public.donor_subscriptions.next_payment_at),
    cancelled_at = case when excluded.status in ('cancelled', 'non-renewing')
      then coalesce(public.donor_subscriptions.cancelled_at, now())
      else public.donor_subscriptions.cancelled_at end,
    updated_at = now();
  return true;
end;
$$;

create or replace function public.record_subscription_payment(
  p_reference text,
  p_amount_kobo bigint,
  p_email text,
  p_payload_hash text,
  p_subscription_code text
) returns boolean language plpgsql security definer set search_path = pg_catalog
as $$
declare
  donor_id uuid;
  plan_id uuid;
  plan_amount bigint;
  is_anonymous boolean;
  donation_id uuid;
begin
  if current_setting('request.jwt.claim.role', true) is distinct from 'service_role' then
    raise exception 'service role required';
  end if;
  if p_amount_kobo < 10000 or p_payload_hash !~ '^[a-f0-9]{64}$'
    or p_email !~* '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
    or p_reference is null or length(p_reference) > 160 then
    raise exception 'invalid recurring payment';
  end if;
  select s.donor_id, s.plan_id, p.amount_kobo, s.public_anonymous
    into donor_id, plan_id, plan_amount, is_anonymous
    from public.donor_subscriptions s join public.donation_plans p on p.id = s.plan_id
    join public.donors d on d.id = s.donor_id
    where s.provider_subscription_code = p_subscription_code
      and lower(d.email) = lower(p_email)
      and s.status in ('active', 'non-renewing')
    for update of s;
  if donor_id is null or plan_amount <> p_amount_kobo then
    raise exception 'recurring payment does not match an active C21 subscription';
  end if;
  insert into public.webhook_events(provider, payload_hash, event_type, provider_reference)
  values ('paystack', p_payload_hash, 'charge.success', p_reference)
  on conflict (payload_hash) do nothing;
  if not found then return false; end if;

  insert into public.donations(
    donor_id, reference, amount_kobo, status, public_anonymous, frequency, plan_id, paid_at
  ) values (
    donor_id, p_reference, p_amount_kobo, 'verified', is_anonymous, 'monthly', plan_id, now()
  )
  on conflict (reference) do nothing
  returning id into donation_id;
  if donation_id is null then return false; end if;
  insert into public.donation_ledger(donation_id, entry_type, amount_kobo, provider_reference, idempotency_key)
  values (donation_id, 'credit', p_amount_kobo, p_reference, 'paystack:' || p_reference || ':charge.success');
  insert into public.email_jobs(donation_id, job_type, idempotency_key)
  values (donation_id, 'donation_receipt', 'donation_receipt:' || p_reference)
  on conflict (donation_id, job_type) do nothing;
  return true;
end;
$$;

grant execute on function public.prepare_monthly_donation(text, bigint, text, boolean, uuid) to service_role;
grant execute on function public.record_subscription_event(text, text, text, text, text, text, timestamptz, boolean) to service_role;
grant execute on function public.record_subscription_payment(text, bigint, text, text, text) to service_role;
revoke all on function public.prepare_monthly_donation(text, bigint, text, boolean, uuid) from public, anon, authenticated;
revoke all on function public.record_subscription_event(text, text, text, text, text, text, timestamptz, boolean) from public, anon, authenticated;
revoke all on function public.record_subscription_payment(text, bigint, text, text, text) from public, anon, authenticated;
