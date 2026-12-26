-- Apply only on an isolated preview branch. The server role owns this table.
create table if not exists public.wiki_profiles (
  id uuid primary key,
  display_name text not null,
  first_name text not null default '',
  last_name text not null default '',
  avatar text not null default 'mage'
);
alter table public.wiki_profiles enable row level security;
revoke all on public.wiki_profiles from public;
