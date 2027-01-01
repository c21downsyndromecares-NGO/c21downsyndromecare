-- Newsletter subscribers and campaign log. All access goes through server routes using the service role;
-- RLS is enabled with read-only policies for owners/admins so nothing is exposed to anon or other roles.
create table if not exists public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  status text not null default 'subscribed' check (status in ('subscribed', 'unsubscribed')),
  consent boolean not null default false,
  consent_at timestamptz,
  subscribed_at timestamptz not null default now(),
  unsubscribed_at timestamptz,
  unsubscribe_token text not null unique,
  source text not null default 'website_footer',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint newsletter_subscribers_email_format check (email = lower(email) and char_length(email) between 3 and 254 and position('@' in email) > 1),
  constraint newsletter_subscribers_consent_required check (status = 'unsubscribed' or consent)
);

create unique index if not exists newsletter_subscribers_email_key on public.newsletter_subscribers (email);
create index if not exists newsletter_subscribers_status_idx on public.newsletter_subscribers (status, subscribed_at desc);

create table if not exists public.newsletter_campaigns (
  id uuid primary key default gen_random_uuid(),
  subject text not null check (char_length(subject) between 1 and 150),
  body text not null,
  signature text not null default '',
  recipient_mode text not null check (recipient_mode in ('all', 'specific')),
  recipient_count integer not null default 0,
  sent_count integer not null default 0,
  failed_count integer not null default 0,
  status text not null default 'sending' check (status in ('sending', 'sent', 'partial', 'failed')),
  sent_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists newsletter_campaigns_created_idx on public.newsletter_campaigns (created_at desc);

create trigger newsletter_subscribers_set_updated_at before update on public.newsletter_subscribers
  for each row execute function public.set_updated_at();
create trigger newsletter_campaigns_set_updated_at before update on public.newsletter_campaigns
  for each row execute function public.set_updated_at();

alter table public.newsletter_subscribers enable row level security;
alter table public.newsletter_campaigns enable row level security;

create policy newsletter_subscribers_admin_read on public.newsletter_subscribers
  for select to authenticated using (public.has_c21_role(array['owner', 'admin']));
create policy newsletter_campaigns_admin_read on public.newsletter_campaigns
  for select to authenticated using (public.has_c21_role(array['owner', 'admin']));

revoke all on public.newsletter_subscribers, public.newsletter_campaigns from anon;
grant select on public.newsletter_subscribers, public.newsletter_campaigns to authenticated;
grant select, insert, update on public.newsletter_subscribers, public.newsletter_campaigns to service_role;
