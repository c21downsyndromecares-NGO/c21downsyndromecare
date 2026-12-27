create table public.codebase_error_incidents (
  id uuid primary key default gen_random_uuid(),
  route text not null,
  message text not null,
  digest text,
  source text not null check (source in ('client', 'server')),
  stack text,
  occurrence_count integer not null default 1,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index codebase_error_incidents_unresolved_key
  on public.codebase_error_incidents (route, message)
  where resolved_at is null;

create index codebase_error_incidents_unresolved_seen
  on public.codebase_error_incidents (last_seen_at desc)
  where resolved_at is null;

alter table public.codebase_error_incidents enable row level security;
