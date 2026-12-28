create schema if not exists thaveus_private;
create table if not exists thaveus_private.interactions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  created_at timestamptz not null default now(),
  kind text not null check(kind in ('talk','revise','audio')),
  success boolean not null,
  calls jsonb not null check(jsonb_typeof(calls)='array'),
  usd numeric(18,10) not null check(usd>=0),
  incomplete boolean not null
);
create index if not exists interactions_by_time on thaveus_private.interactions(created_at desc);
create table if not exists thaveus_private.budget (
  month date primary key,
  allowance numeric(12,2) not null check(allowance>0),
  balance numeric(12,2) not null,
  rate numeric(12,6) not null check(rate>0),
  checked_at timestamptz not null default now()
);
revoke all on thaveus_private.interactions, thaveus_private.budget from public;
