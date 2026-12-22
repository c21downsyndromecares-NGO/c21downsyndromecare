create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.admin_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'editor', 'reviewer', 'finance', 'safeguarding')),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id)
);

create table public.cms_pages (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  description text not null default '',
  status text not null default 'draft' check (status in ('draft', 'review', 'published', 'archived')),
  published_at timestamptz,
  created_by uuid references auth.users(id),
  updated_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.cms_sections (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references public.cms_pages(id) on delete cascade,
  position integer not null default 0 check (position >= 0),
  section_type text not null,
  heading text,
  body text not null default '',
  media_asset_id uuid,
  created_at timestamptz not null default now(),
  unique (page_id, position)
);

create table public.media_assets (
  id uuid primary key default gen_random_uuid(),
  storage_path text not null unique,
  alt_text text not null default '',
  decorative boolean not null default false,
  mime_type text not null,
  uploaded_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  constraint media_alt_required check (decorative or length(trim(alt_text)) > 0)
);

alter table public.cms_sections add constraint cms_sections_media_fk
  foreign key (media_asset_id) references public.media_assets(id) on delete set null;

create table public.programs (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  summary text not null,
  description text not null default '',
  category text not null,
  availability text not null default 'enquiries_open' check (availability in ('open', 'limited', 'closed', 'enquiries_open')),
  status text not null default 'draft' check (status in ('draft', 'review', 'published', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.program_enrollments (
  id uuid primary key default gen_random_uuid(),
  program_id uuid references public.programs(id) on delete set null,
  full_name text not null,
  email text not null,
  notes text not null default '',
  status text not null default 'pending' check (status in ('pending', 'reviewing', 'contacted', 'accepted', 'declined', 'withdrawn')),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  description text not null default '',
  starts_at timestamptz,
  ends_at timestamptz,
  timezone text not null default 'Africa/Lagos' check (timezone = 'Africa/Lagos'),
  capacity integer check (capacity is null or capacity >= 0),
  status text not null default 'draft' check (status in ('draft', 'review', 'published', 'cancelled', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint event_dates_ordered check (ends_at is null or starts_at is null or ends_at >= starts_at)
);

create table public.event_registrations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  full_name text not null,
  email text not null,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'cancelled', 'waitlisted')),
  created_at timestamptz not null default now(),
  unique (event_id, email)
);

create table public.consent_records (
  id uuid primary key default gen_random_uuid(),
  subject_type text not null check (subject_type in ('enquiry', 'donor', 'story', 'media', 'child', 'event')),
  subject_id uuid,
  consent_type text not null,
  email text,
  granted boolean not null,
  guardian_confirmed boolean not null default false,
  source text not null,
  recorded_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  withdrawn_reason text
);

create table public.stories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  summary text not null default '',
  body text not null default '',
  status text not null default 'draft' check (status in ('draft', 'review', 'published', 'archived')),
  consent_record_id uuid references public.consent_records(id) on delete restrict,
  consent_required boolean not null default true,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  constraint story_consent_required check (status <> 'published' or not consent_required or consent_record_id is not null)
);

create or replace function public.enforce_story_publication_consent()
returns trigger language plpgsql security definer set search_path = pg_catalog
as $$
declare
  consent_type text;
  consent_subject text;
  is_granted boolean;
  withdrawn_at timestamptz;
  guardian_confirmed boolean;
begin
  if new.status = 'published' and new.consent_required then
    select c.consent_type, c.subject_type, c.granted, c.withdrawn_at, c.guardian_confirmed
      into consent_type, consent_subject, is_granted, withdrawn_at, guardian_confirmed
      from public.consent_records c
      where c.id = new.consent_record_id
      for key share;
    if not found or consent_type <> 'publication' or not is_granted or withdrawn_at is not null
      or (consent_subject = 'child' and not guardian_confirmed) then
      raise exception 'active publication consent is required';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.retract_stories_after_consent_withdrawal()
returns trigger language plpgsql security definer set search_path = pg_catalog
as $$
begin
  if old.granted and (not new.granted or new.withdrawn_at is not null) then
    update public.stories set status = 'draft', published_at = null
      where consent_record_id = new.id and status = 'published';
  end if;
  return new;
end;
$$;

create trigger stories_require_active_consent
  before insert or update of status, consent_required, consent_record_id on public.stories
  for each row execute function public.enforce_story_publication_consent();
create trigger consent_withdrawal_unpublishes_stories
  after update of granted, withdrawn_at on public.consent_records
  for each row execute function public.retract_stories_after_consent_withdrawal();

create table public.resources (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  summary text not null default '',
  body text not null default '',
  status text not null default 'draft' check (status in ('draft', 'review', 'published', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.donors (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  full_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.donation_tiers (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  amount_kobo bigint not null check (amount_kobo >= 10000),
  currency text not null default 'NGN' check (currency = 'NGN'),
  position integer not null default 0,
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.donations (
  id uuid primary key default gen_random_uuid(),
  donor_id uuid not null references public.donors(id),
  reference text not null unique,
  amount_kobo bigint not null check (amount_kobo >= 10000),
  currency text not null default 'NGN' check (currency = 'NGN'),
  status text not null default 'pending' check (status in ('pending', 'verified', 'failed', 'refunded', 'reversed')),
  public_anonymous boolean not null default false,
  provider text not null default 'paystack' check (provider = 'paystack'),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  constraint donation_paid_at_matches_status check ((status in ('verified', 'refunded', 'reversed')) = (paid_at is not null))
);

create table public.donation_ledger (
  id uuid primary key default gen_random_uuid(),
  donation_id uuid not null references public.donations(id),
  entry_type text not null check (entry_type in ('credit', 'refund', 'reversal')),
  amount_kobo bigint not null check (amount_kobo > 0),
  provider_reference text not null,
  idempotency_key text not null unique,
  created_at timestamptz not null default now()
);

create table public.donation_plans (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  amount_kobo bigint not null check (amount_kobo >= 10000),
  currency text not null default 'NGN' check (currency = 'NGN'),
  interval text not null check (interval in ('monthly', 'annually')),
  provider_plan_code text unique,
  enabled boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.donor_subscriptions (
  id uuid primary key default gen_random_uuid(),
  donor_id uuid not null references public.donors(id),
  plan_id uuid references public.donation_plans(id) on delete set null,
  provider_subscription_code text not null unique,
  status text not null check (status in ('active', 'non-renewing', 'cancelled', 'attention', 'completed')),
  next_payment_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.volunteer_applications (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text not null,
  message text not null default '',
  status text not null default 'pending' check (status in ('pending', 'reviewing', 'contacted', 'accepted', 'declined', 'withdrawn')),
  created_at timestamptz not null default now()
);

create table public.inquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  message text not null,
  category text not null check (category in ('inquiry', 'event')),
  status text not null default 'new' check (status in ('new', 'reviewing', 'replied', 'closed')),
  created_at timestamptz not null default now()
);

create table public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null default 'paystack',
  payload_hash text not null unique,
  event_type text not null,
  provider_reference text not null,
  received_at timestamptz not null default now()
);

create table public.email_jobs (
  id uuid primary key default gen_random_uuid(),
  donation_id uuid references public.donations(id) on delete cascade,
  job_type text not null,
  idempotency_key text not null unique,
  status text not null default 'queued' check (status in ('queued', 'sending', 'sent', 'failed')),
  attempts integer not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  unique (donation_id, job_type)
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id),
  action text not null,
  table_name text not null,
  record_id uuid,
  created_at timestamptz not null default now()
);

create index program_status_category_idx on public.programs(status, category);
create index enrollment_status_created_idx on public.program_enrollments(status, created_at desc);
create index events_status_starts_idx on public.events(status, starts_at);
create index stories_status_published_idx on public.stories(status, published_at desc);
create index resources_status_updated_idx on public.resources(status, updated_at desc);
create index donations_donor_created_idx on public.donations(donor_id, created_at desc);
create index donations_status_created_idx on public.donations(status, created_at desc);
create index ledger_donation_created_idx on public.donation_ledger(donation_id, created_at);
create index subscriptions_donor_status_idx on public.donor_subscriptions(donor_id, status);
create index volunteer_status_created_idx on public.volunteer_applications(status, created_at desc);
create index inquiries_status_created_idx on public.inquiries(status, created_at desc);
create index email_jobs_status_created_idx on public.email_jobs(status, created_at);
create index audit_logs_created_idx on public.audit_logs(created_at desc);

create or replace function public.is_c21_admin()
returns boolean language sql stable security definer set search_path = pg_catalog
as $$
  select exists (
    select 1 from public.admin_roles
    where user_id = (select auth.uid())
      and role in ('owner', 'admin', 'editor', 'reviewer', 'finance', 'safeguarding')
  );
$$;

create or replace function public.audit_cms_change()
returns trigger language plpgsql security definer set search_path = pg_catalog
as $$
begin
  insert into public.audit_logs(actor_id, action, table_name, record_id)
  values (auth.uid(), lower(tg_op), tg_table_name, coalesce(new.id, old.id));
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create trigger audit_cms_pages after insert or update or delete on public.cms_pages
  for each row execute function public.audit_cms_change();
create trigger audit_programs after insert or update or delete on public.programs
  for each row execute function public.audit_cms_change();
create trigger audit_events after insert or update or delete on public.events
  for each row execute function public.audit_cms_change();
create trigger audit_stories after insert or update or delete on public.stories
  for each row execute function public.audit_cms_change();
create trigger audit_resources after insert or update or delete on public.resources
  for each row execute function public.audit_cms_change();

create or replace function public.record_verified_donation(
  p_reference text,
  p_amount_kobo bigint,
  p_email text,
  p_payload_hash text,
  p_is_anonymous boolean default false
) returns boolean language plpgsql security definer set search_path = pg_catalog
as $$
declare
  donor_id uuid;
  donation_id uuid;
  stored_amount bigint;
  stored_status text;
  stored_anonymous boolean;
  stored_email text;
begin
  if current_setting('request.jwt.claim.role', true) is distinct from 'service_role' then
    raise exception 'service role required';
  end if;
  if p_amount_kobo < 10000 or p_email !~* '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then
    raise exception 'invalid donation values';
  end if;
  insert into public.webhook_events(provider, payload_hash, event_type, provider_reference)
  values ('paystack', p_payload_hash, 'charge.success', p_reference)
  on conflict (payload_hash) do nothing;
  if not found then return false; end if;

  select d.id, d.donor_id, d.amount_kobo, d.status, d.public_anonymous, lower(r.email)
  into donation_id, donor_id, stored_amount, stored_status, stored_anonymous, stored_email
  from public.donations d join public.donors r on r.id = d.donor_id
  where d.reference = p_reference for update of d;
  if donation_id is null then raise exception 'pending donation reference not found'; end if;
  if stored_status <> 'pending' then return false; end if;
  if stored_amount <> p_amount_kobo or stored_email <> lower(p_email) or stored_anonymous <> p_is_anonymous then
    raise exception 'verified payment does not match the pending donation';
  end if;

  update public.donations set status = 'verified', paid_at = now()
  where id = donation_id;

  insert into public.donation_ledger(donation_id, entry_type, amount_kobo, provider_reference, idempotency_key)
  values (donation_id, 'credit', p_amount_kobo, p_reference, 'paystack:' || p_reference || ':charge.success');
  insert into public.email_jobs(donation_id, job_type, idempotency_key)
  values (donation_id, 'donation_receipt', 'donation_receipt:' || p_reference)
  on conflict (donation_id, job_type) do nothing;
  return true;
end;
$$;

create or replace function public.prepare_donation(
  p_reference text,
  p_amount_kobo bigint,
  p_email text,
  p_is_anonymous boolean
) returns uuid language plpgsql security definer set search_path = pg_catalog
as $$
declare
  donor_id uuid;
  donation_id uuid;
begin
  if current_setting('request.jwt.claim.role', true) is distinct from 'service_role' then
    raise exception 'service role required';
  end if;
  if p_amount_kobo < 10000 or p_amount_kobo > 10000000000
    or p_email !~* '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
    or p_reference !~ '^c21_[a-f0-9]{32}$' then
    raise exception 'invalid pending donation';
  end if;
  insert into public.donors(email)
  values (lower(p_email))
  on conflict (email) do update set updated_at = now()
  returning id into donor_id;
  insert into public.donations(donor_id, reference, amount_kobo, status, public_anonymous)
  values (donor_id, p_reference, p_amount_kobo, 'pending', p_is_anonymous)
  returning id into donation_id;
  return donation_id;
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
  returning j.id, r.email, d.amount_kobo;
end;
$$;

grant execute on function public.record_verified_donation(text, bigint, text, text, boolean) to service_role;
grant execute on function public.prepare_donation(text, bigint, text, boolean) to service_role;
grant execute on function public.claim_donation_receipt(text) to service_role;
revoke all on function public.record_verified_donation(text, bigint, text, text, boolean) from public, anon, authenticated;
revoke all on function public.prepare_donation(text, bigint, text, boolean) from public, anon, authenticated;
revoke all on function public.claim_donation_receipt(text) from public, anon, authenticated;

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
begin
  if current_setting('request.jwt.claim.role', true) is distinct from 'service_role' then
    raise exception 'service role required';
  end if;
  if p_kind not in ('inquiry', 'enrollment', 'volunteer', 'event')
    or length(trim(p_name)) not between 1 and 100
    or length(trim(p_message)) not between 1 and 3000
    or p_email !~* '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then
    raise exception 'invalid enquiry';
  end if;

  if p_kind = 'volunteer' then
    insert into public.volunteer_applications(full_name, email, message)
    values (trim(p_name), lower(trim(p_email)), trim(p_message)) returning id into form_id;
  elsif p_kind = 'enrollment' then
    select id into program_uuid from public.programs
      where slug = p_program_slug and status = 'published' and availability in ('open','limited','enquiries_open');
    if program_uuid is null then raise exception 'programme is not currently available'; end if;
    insert into public.program_enrollments(program_id, full_name, email, notes)
    values (program_uuid, trim(p_name), lower(trim(p_email)), trim(p_message)) returning id into form_id;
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
    values (event_uuid, trim(p_name), lower(trim(p_email))) returning id into form_id;
  else
    insert into public.inquiries(name, email, message, category)
    values (trim(p_name), lower(trim(p_email)), trim(p_message), p_kind) returning id into form_id;
  end if;

  insert into public.consent_records(subject_type, subject_id, consent_type, email, granted, source)
  values ('enquiry', form_id, 'response', lower(trim(p_email)), true, 'website form');
  return form_id;
end;
$$;

grant execute on function public.record_public_form(text, text, text, text, text, text) to service_role;
revoke all on function public.record_public_form(text, text, text, text, text, text) from public, anon, authenticated;

create or replace function public.has_c21_role(allowed_roles text[])
returns boolean language sql stable security definer set search_path = pg_catalog
as $$
  select exists (
    select 1 from public.admin_roles
    where user_id = (select auth.uid()) and role = any(allowed_roles)
  );
$$;
grant execute on function public.has_c21_role(text[]) to authenticated;
revoke all on function public.has_c21_role(text[]) from public, anon;

do $$
declare t text;
begin
  foreach t in array array[
    'profiles','admin_roles','cms_pages','cms_sections','media_assets','programs',
    'program_enrollments','events','event_registrations','stories','resources','donors',
    'donations','donation_ledger','donation_plans','donation_tiers','donor_subscriptions',
    'volunteer_applications','inquiries','consent_records','webhook_events','email_jobs','audit_logs'
  ] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end
$$;

grant select on public.programs, public.events, public.stories, public.resources, public.cms_pages, public.cms_sections, public.donation_tiers to anon, authenticated;
grant select on public.profiles, public.admin_roles to authenticated;
grant insert, update, delete on public.cms_pages, public.cms_sections, public.media_assets, public.programs, public.events, public.stories, public.resources, public.donation_tiers to authenticated;
grant select, update on public.program_enrollments, public.event_registrations, public.volunteer_applications, public.inquiries, public.donors, public.donations, public.donation_ledger, public.donation_plans, public.donor_subscriptions, public.consent_records, public.email_jobs, public.audit_logs to authenticated;
grant insert, update, delete on public.donation_plans to authenticated;

create trigger audit_admin_roles after insert or update or delete on public.admin_roles
  for each row execute function public.audit_cms_change();
create trigger audit_enrollments after insert or update or delete on public.program_enrollments
  for each row execute function public.audit_cms_change();
create trigger audit_registrations after insert or update or delete on public.event_registrations
  for each row execute function public.audit_cms_change();
create trigger audit_volunteers after insert or update or delete on public.volunteer_applications
  for each row execute function public.audit_cms_change();
create trigger audit_inquiries after insert or update or delete on public.inquiries
  for each row execute function public.audit_cms_change();
create trigger audit_donation_tiers after insert or update or delete on public.donation_tiers
  for each row execute function public.audit_cms_change();
create trigger audit_donors after insert or update or delete on public.donors
  for each row execute function public.audit_cms_change();
create trigger audit_donations after insert or update or delete on public.donations
  for each row execute function public.audit_cms_change();
create trigger audit_donation_ledger after insert or update or delete on public.donation_ledger
  for each row execute function public.audit_cms_change();
create trigger audit_consent_records after insert or update or delete on public.consent_records
  for each row execute function public.audit_cms_change();

create policy "profiles read own" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "admin roles read own" on public.admin_roles for select to authenticated using (user_id = (select auth.uid()));

create policy "published programs public read" on public.programs for select to anon, authenticated using (status = 'published' or public.is_c21_admin());
create policy "published events public read" on public.events for select to anon, authenticated using (status = 'published' or public.is_c21_admin());
create policy "published stories public read" on public.stories for select to anon, authenticated using (status = 'published' and (not consent_required or consent_record_id is not null) or public.is_c21_admin());
create policy "published resources public read" on public.resources for select to anon, authenticated using (status = 'published' or public.is_c21_admin());
create policy "published pages public read" on public.cms_pages for select to anon, authenticated using (status = 'published' or public.is_c21_admin());
create policy "public sections published pages" on public.cms_sections for select to anon, authenticated using (exists (select 1 from public.cms_pages p where p.id = page_id and (p.status = 'published' or public.is_c21_admin())));
create policy "enabled tiers public read" on public.donation_tiers for select to anon, authenticated using (enabled or public.is_c21_admin());

create policy "content editors manage pages" on public.cms_pages for all to authenticated using (public.has_c21_role(array['owner','admin','editor'])) with check (public.has_c21_role(array['owner','admin','editor']));
create policy "content editors manage sections" on public.cms_sections for all to authenticated using (public.has_c21_role(array['owner','admin','editor'])) with check (public.has_c21_role(array['owner','admin','editor']));
create policy "content editors manage media" on public.media_assets for all to authenticated using (public.has_c21_role(array['owner','admin','editor'])) with check (public.has_c21_role(array['owner','admin','editor']));
create policy "content editors manage programs" on public.programs for all to authenticated using (public.has_c21_role(array['owner','admin','editor'])) with check (public.has_c21_role(array['owner','admin','editor']));
create policy "content editors manage events" on public.events for all to authenticated using (public.has_c21_role(array['owner','admin','editor'])) with check (public.has_c21_role(array['owner','admin','editor']));
create policy "content editors manage stories" on public.stories for all to authenticated using (public.has_c21_role(array['owner','admin','editor','safeguarding'])) with check (public.has_c21_role(array['owner','admin','editor','safeguarding']));
create policy "content editors manage resources" on public.resources for all to authenticated using (public.has_c21_role(array['owner','admin','editor'])) with check (public.has_c21_role(array['owner','admin','editor']));
create policy "finance admins manage tiers" on public.donation_tiers for all to authenticated using (public.has_c21_role(array['owner','admin','finance'])) with check (public.has_c21_role(array['owner','admin','finance']));
create policy "admins review enrollments" on public.program_enrollments for select to authenticated using (public.has_c21_role(array['owner','admin','editor','reviewer']));
create policy "admins update enrollments" on public.program_enrollments for update to authenticated using (public.has_c21_role(array['owner','admin','editor','reviewer'])) with check (public.has_c21_role(array['owner','admin','editor','reviewer']));
create policy "admins review registrations" on public.event_registrations for select to authenticated using (public.has_c21_role(array['owner','admin','editor','reviewer']));
create policy "admins update registrations" on public.event_registrations for update to authenticated using (public.has_c21_role(array['owner','admin','editor','reviewer'])) with check (public.has_c21_role(array['owner','admin','editor','reviewer']));
create policy "admins review volunteers" on public.volunteer_applications for select to authenticated using (public.has_c21_role(array['owner','admin','editor','reviewer']));
create policy "admins update volunteers" on public.volunteer_applications for update to authenticated using (public.has_c21_role(array['owner','admin','editor','reviewer'])) with check (public.has_c21_role(array['owner','admin','editor','reviewer']));
create policy "admins review inquiries" on public.inquiries for select to authenticated using (public.has_c21_role(array['owner','admin','editor','reviewer']));
create policy "admins update inquiries" on public.inquiries for update to authenticated using (public.has_c21_role(array['owner','admin','editor','reviewer'])) with check (public.has_c21_role(array['owner','admin','editor','reviewer']));
create policy "finance admins access donors" on public.donors for select to authenticated using (public.has_c21_role(array['owner','admin','finance']));
create policy "finance admins access donations" on public.donations for select to authenticated using (public.has_c21_role(array['owner','admin','finance']));
create policy "finance admins access ledger" on public.donation_ledger for select to authenticated using (public.has_c21_role(array['owner','admin','finance']));
create policy "finance admins access plans" on public.donation_plans for all to authenticated using (public.has_c21_role(array['owner','admin','finance'])) with check (public.has_c21_role(array['owner','admin','finance']));
create policy "finance admins access subscriptions" on public.donor_subscriptions for select to authenticated using (public.has_c21_role(array['owner','admin','finance']));
create policy "admins access consent" on public.consent_records for select to authenticated using (public.has_c21_role(array['owner','admin','editor','reviewer','safeguarding']));
create policy "admins access email jobs" on public.email_jobs for select to authenticated using (public.has_c21_role(array['owner','admin','finance']));
create policy "admins access audit" on public.audit_logs for select to authenticated using (public.has_c21_role(array['owner','admin']));
