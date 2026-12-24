-- Fixes donation checkout failing with "The C21 donation ledger is not ready" even though the tables exist.
--
-- Root cause: every service-role-only RPC checked current_setting('request.jwt.claim.role'). Current
-- PostgREST/Supabase only publish the verified JWT as the JSON setting request.jwt.claims, so that legacy
-- setting is empty, the check raised "service role required", and prepare_donation_intent always failed.
-- This migration is idempotent and safe to re-run.

-- Reads the role from either setting. The settings are written by PostgREST from the verified JWT, never by clients.
create or replace function public.c21_is_service_role()
returns boolean language plpgsql stable set search_path = pg_catalog
as $$
declare
  v_role text := nullif(current_setting('request.jwt.claim.role', true), '');
  v_claims text;
begin
  if v_role is null then
    v_claims := nullif(current_setting('request.jwt.claims', true), '');
    if v_claims is not null then
      begin
        v_role := v_claims::json ->> 'role';
      exception when others then
        v_role := null;
      end;
    end if;
  end if;
  return v_role = 'service_role';
end;
$$;
revoke all on function public.c21_is_service_role() from public, anon, authenticated;
grant execute on function public.c21_is_service_role() to service_role;

create or replace function public.prepare_donation_intent(
  p_reference text,
  p_amount_minor bigint,
  p_currency text,
  p_email text,
  p_full_name text,
  p_is_anonymous boolean,
  p_frequency text,
  p_plan_id uuid,
  p_channel text
) returns uuid language plpgsql security definer set search_path = public
as $$
declare
  v_donor uuid;
  v_donation uuid;
  v_plan record;
begin
  if not public.c21_is_service_role() then
    raise exception 'service role required';
  end if;
  if p_amount_minor <= 0 or p_amount_minor > 100000000000
    or p_currency !~ '^[A-Z]{3}$'
    or p_email !~* '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
    or p_reference !~ '^c21_[a-f0-9]{32}$'
    or p_frequency not in ('one-time', 'monthly')
    or p_channel not in ('card', 'apple_pay', 'google_pay')
    or (p_full_name is not null and length(p_full_name) > 120) then
    raise exception 'invalid pending donation';
  end if;
  if p_frequency = 'monthly' then
    select id, amount_kobo, currency into v_plan from public.donation_plans
      where id = p_plan_id and "interval" = 'monthly' and provider_plan_code is not null;
    if not found or v_plan.amount_kobo <> p_amount_minor or v_plan.currency <> p_currency then
      raise exception 'monthly plan does not match the donation';
    end if;
    if p_channel <> 'card' then raise exception 'monthly donations require a card'; end if;
  elsif p_plan_id is not null then
    raise exception 'one-time donations do not use a plan';
  end if;

  insert into public.donors(email, full_name)
  values (lower(p_email), nullif(btrim(p_full_name), ''))
  on conflict (email) do update set
    full_name = coalesce(nullif(btrim(p_full_name), ''), public.donors.full_name),
    updated_at = now()
  returning id into v_donor;
  insert into public.donations(donor_id, reference, amount_kobo, currency, status, public_anonymous, frequency, plan_id, channel)
  values (v_donor, p_reference, p_amount_minor, p_currency, 'pending', p_is_anonymous, p_frequency, p_plan_id, p_channel)
  returning id into v_donation;
  return v_donation;
end;
$$;

revoke all on function public.prepare_donation_intent(text, bigint, text, text, text, boolean, text, uuid, text) from public, anon, authenticated;
grant execute on function public.prepare_donation_intent(text, bigint, text, text, text, boolean, text, uuid, text) to service_role;

-- Same fix for every other public function that used the legacy check (confirm_donation,
-- record_subscription_event, claim_donation_receipt and the CMS/media RPCs). CREATE OR REPLACE keeps grants.
do $patch$
declare
  v_fn record;
  v_def text;
begin
  for v_fn in
    select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f' and p.prosrc like '%request.jwt.claim.role%'
  loop
    v_def := replace(pg_get_functiondef(v_fn.oid),
      'current_setting(''request.jwt.claim.role'', true) is distinct from ''service_role''',
      'not public.c21_is_service_role()');
    execute v_def;
  end loop;
end;
$patch$;

-- Make PostgREST pick up the changes immediately.
notify pgrst, 'reload schema';
