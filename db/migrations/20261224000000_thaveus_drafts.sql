create schema if not exists thaveus_private;
revoke all on schema thaveus_private from public;
create table if not exists thaveus_private.drafts (
 owner_id uuid not null,
 id uuid not null,
 version integer not null default 1,
 snapshot jsonb not null,
 updated_at timestamptz not null default now(),
 primary key(owner_id,id)
);
create index if not exists thaveus_drafts_owner_time on thaveus_private.drafts(owner_id,updated_at desc);
revoke all on thaveus_private.drafts from public;
