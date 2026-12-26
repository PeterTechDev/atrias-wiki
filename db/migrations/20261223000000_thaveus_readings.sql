-- Private archive, accessed by authenticated Next.js routes only.
create schema if not exists thaveus_private;
revoke all on schema thaveus_private from public;
create table if not exists thaveus_private.clips (
  owner_id uuid not null,
  key text not null,
  mp3 bytea not null,
  primary key(owner_id,key)
);
create table if not exists thaveus_private.readings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  report_id uuid not null,
  chapter_id uuid references public.session_logs(id) on delete set null,
  kind text not null check(kind in ('reply','original','story')),
  title text not null,
  original text not null,
  transcript text not null,
  parts text[] not null,
  fingerprint text not null,
  created_at timestamptz not null default now(),
  unique(owner_id,report_id,kind,fingerprint)
);
create index if not exists thaveus_readings_owner on thaveus_private.readings(owner_id,created_at desc);
revoke all on all tables in schema thaveus_private from public;
