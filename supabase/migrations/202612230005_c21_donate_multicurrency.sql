-- Additive migration: multi-currency one-time and monthly donations.
-- Amount columns keep their historical `_kobo` names but hold minor units of `currency`.

alter table public.donations drop constraint if exists donations_currency_check;
alter table public.donations drop constraint if exists donations_amount_kobo_check;
alter table public.donations
  add constraint donations_currency_format_check check (currency ~ '^[A-Z]{3}$'),
  add constraint donations_amount_positive_check check (amount_kobo > 0);
alter table public.donation_plans drop constraint if exists donation_plans_currency_check;
alter table public.donation_plans drop constraint if exists donation_plans_amount_kobo_check;
alter table public.donation_plans
  add constraint donation_plans_currency_format_check check (currency ~ '^[A-Z]{3}$'),
  add constraint donation_plans_amount_positive_check check (amount_kobo > 0);
alter table public.donation_tiers drop constraint if exists donation_tiers_currency_check;
alter table public.donation_tiers drop constraint if exists donation_tiers_amount_kobo_check;
alter table public.donation_tiers
  add constraint donation_tiers_currency_format_check check (currency ~ '^[A-Z]{3}$'),
  add constraint donation_tiers_amount_positive_check check (amount_kobo > 0);

alter table public.donations
  add column if not exists channel text check (channel is null or channel ~ '^[a-z_]{2,40}$'),
  add column if not exists reconciled_at timestamptz,
  add column if not exists subscription_id uuid references public.donor_subscriptions(id) on delete set null;
alter table public.donor_subscriptions
  add column if not exists email_token text check (email_token is null or length(email_token) <= 160);

-- Plans are cached by (currency, amount, interval) so identical tiers reuse one Paystack plan.
create unique index if not exists donation_plans_currency_amount_interval_key
  on public.donation_plans(currency, amount_kobo, "interval");
create index if not exists donations_subscription_idx on public.donations(subscription_id);

drop function if exists public.record_subscription_event(text, text, text, text, text, text, timestamptz, boolean);
drop function if exists public.record_subscription_payment(text, bigint, text, text, text);
drop function if exists public.record_verified_donation(text, bigint, text, text, boolean);
drop function if exists public.prepare_monthly_donation(text, bigint, text, boolean, uuid);
drop function if exists public.prepare_donation(text, bigint, text, boolean);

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
) returns uuid language plpgsql security definer set search_path = pg_catalog
as $$
declare
  v_donor uuid;
  v_donation uuid;
  v_plan record;
begin
  if current_setting('request.jwt.claim.role', true) is distinct from 'service_role' then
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

-- Confirms a pending donation, or records an automatic monthly renewal, keyed by the unique
-- Paystack reference. Returns 'confirmed' or 'duplicate'; raises when the payment does not
-- match what was expected so callers never trust amounts or currencies supplied by clients.
create or replace function public.confirm_donation(
  p_reference text,
  p_amount_minor bigint,
  p_currency text,
  p_email text,
  p_payload_hash text,
  p_channel text,
  p_subscription_code text,
  p_provider_plan_code text
) returns text language plpgsql security definer set search_path = pg_catalog
as $$
declare
  v_donation record;
  v_sub record;
  v_donor uuid;
  v_donation_id uuid;
begin
  if current_setting('request.jwt.claim.role', true) is distinct from 'service_role' then
    raise exception 'service role required';
  end if;
  if p_payload_hash !~ '^[a-f0-9]{64}$' or p_reference is null or length(p_reference) > 160
    or p_amount_minor <= 0 or p_currency !~ '^[A-Z]{3}$'
    or p_email !~* '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then
    raise exception 'invalid payment';
  end if;
  insert into public.webhook_events(provider, payload_hash, event_type, provider_reference)
  values ('paystack', p_payload_hash, 'charge.success', p_reference)
  on conflict (payload_hash) do nothing;
  if not found then return 'duplicate'; end if;

  select d.id, d.donor_id, d.amount_kobo, d.currency, d.status, d.plan_id, d.frequency, lower(r.email) as email
    into v_donation
    from public.donations d join public.donors r on r.id = d.donor_id
    where d.reference = p_reference for update of d;

  if found then
    if v_donation.status = 'verified' then return 'duplicate'; end if;
    if v_donation.status <> 'pending' then raise exception 'donation is not pending'; end if;
    if v_donation.amount_kobo <> p_amount_minor or v_donation.currency <> p_currency
      or v_donation.email <> lower(p_email) then
      raise exception 'verified payment does not match the pending donation';
    end if;
    update public.donations
      set status = 'verified', paid_at = now(), reconciled_at = now(), channel = coalesce(p_channel, channel)
      where id = v_donation.id;
    v_donation_id := v_donation.id;
    if v_donation.frequency = 'monthly' then
      update public.donor_subscriptions set status = 'active', updated_at = now()
        where donor_id = v_donation.donor_id and plan_id = v_donation.plan_id and status = 'attention';
    end if;
  else
    select s.id, s.donor_id, s.plan_id, s.public_anonymous, p.amount_kobo, p.currency
      into v_sub
      from public.donor_subscriptions s
      join public.donation_plans p on p.id = s.plan_id
      join public.donors d on d.id = s.donor_id
      where lower(d.email) = lower(p_email)
        and s.status in ('active', 'non-renewing', 'attention')
        and ((p_subscription_code is not null and s.provider_subscription_code = p_subscription_code)
          or (p_subscription_code is null and p_provider_plan_code is not null and p.provider_plan_code = p_provider_plan_code))
      order by s.created_at desc limit 1 for update of s;
    if v_sub.id is null then
      raise exception 'no pending donation or active subscription matched the reference';
    end if;
    if v_sub.amount_kobo <> p_amount_minor or v_sub.currency <> p_currency then
      raise exception 'recurring payment does not match the subscription plan';
    end if;
    v_donor := v_sub.donor_id;
    insert into public.donations(
      donor_id, reference, amount_kobo, currency, status, public_anonymous, frequency, plan_id,
      subscription_id, channel, paid_at, reconciled_at
    ) values (
      v_donor, p_reference, p_amount_minor, p_currency, 'verified', v_sub.public_anonymous, 'monthly', v_sub.plan_id,
      v_sub.id, coalesce(p_channel, 'card'), now(), now()
    )
    on conflict (reference) do nothing
    returning id into v_donation_id;
    if v_donation_id is null then return 'duplicate'; end if;
    update public.donor_subscriptions set status = 'active', updated_at = now()
      where id = v_sub.id and status = 'attention';
  end if;

  insert into public.donation_ledger(donation_id, entry_type, amount_kobo, provider_reference, idempotency_key)
  values (v_donation_id, 'credit', p_amount_minor, p_reference, 'paystack:' || p_reference || ':charge.success')
  on conflict (idempotency_key) do nothing;
  insert into public.email_jobs(donation_id, job_type, idempotency_key)
  values (v_donation_id, 'donation_receipt', 'donation_receipt:' || p_reference)
  on conflict (donation_id, job_type) do nothing;
  return 'confirmed';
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
  p_email_token text default null
) returns boolean language plpgsql security definer set search_path = pg_catalog
as $$
declare
  v_donor uuid;
  v_plan uuid;
  v_anonymous boolean;
  v_sub uuid;
begin
  if current_setting('request.jwt.claim.role', true) is distinct from 'service_role' then
    raise exception 'service role required';
  end if;
  if p_payload_hash !~ '^[a-f0-9]{64}$'
    or p_event_type not in ('subscription.create', 'subscription.disable', 'subscription.not_renew', 'invoice.payment_failed')
    or p_status not in ('active', 'cancelled', 'non-renewing', 'attention')
    or p_subscription_code is null or length(p_subscription_code) > 160
    or p_email !~* '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
    or (p_provider_plan_code is not null and length(p_provider_plan_code) > 160) then
    raise exception 'invalid subscription event';
  end if;
  insert into public.webhook_events(provider, payload_hash, event_type, provider_reference)
  values ('paystack', p_payload_hash, p_event_type, p_subscription_code)
  on conflict (payload_hash) do nothing;
  if not found then return false; end if;

  select id into v_donor from public.donors where email = lower(p_email);
  if p_provider_plan_code is not null then
    select id into v_plan from public.donation_plans where provider_plan_code = p_provider_plan_code;
  end if;
  select id into v_sub from public.donor_subscriptions where provider_subscription_code = p_subscription_code for update;

  if v_sub is null then
    if v_donor is null or v_plan is null then raise exception 'subscription donor or plan was not found'; end if;
    select d.public_anonymous into v_anonymous from public.donations d
      where d.donor_id = v_donor and d.plan_id = v_plan and d.frequency = 'monthly'
      order by d.created_at desc limit 1;
    insert into public.donor_subscriptions(
      donor_id, plan_id, provider_subscription_code, status, next_payment_at, public_anonymous, cancelled_at, email_token
    ) values (
      v_donor, v_plan, p_subscription_code, p_status, p_next_payment_at, coalesce(v_anonymous, false),
      case when p_status in ('cancelled', 'non-renewing') then now() else null end, p_email_token
    ) returning id into v_sub;
  else
    update public.donor_subscriptions set
      status = case
        when status in ('cancelled', 'non-renewing', 'completed') and p_status in ('active', 'attention') then status
        else p_status
      end,
      next_payment_at = coalesce(p_next_payment_at, next_payment_at),
      email_token = coalesce(p_email_token, email_token),
      cancelled_at = case when p_status in ('cancelled', 'non-renewing') then coalesce(cancelled_at, now()) else cancelled_at end,
      updated_at = now()
    where id = v_sub;
  end if;
  update public.donations set subscription_id = v_sub
    where subscription_id is null and frequency = 'monthly'
      and donor_id = (select donor_id from public.donor_subscriptions where id = v_sub)
      and plan_id = (select plan_id from public.donor_subscriptions where id = v_sub);
  return true;
end;
$$;

grant execute on function public.prepare_donation_intent(text, bigint, text, text, text, boolean, text, uuid, text) to service_role;
grant execute on function public.confirm_donation(text, bigint, text, text, text, text, text, text) to service_role;
grant execute on function public.record_subscription_event(text, text, text, text, text, text, timestamptz, text) to service_role;
revoke all on function public.prepare_donation_intent(text, bigint, text, text, text, boolean, text, uuid, text) from public, anon, authenticated;
revoke all on function public.confirm_donation(text, bigint, text, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.record_subscription_event(text, text, text, text, text, text, timestamptz, text) from public, anon, authenticated;
