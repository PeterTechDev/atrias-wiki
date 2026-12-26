create table if not exists thaveus_private.usage_hour (
  owner_id uuid primary key,
  bucket timestamptz not null,
  calls integer not null
);
revoke all on thaveus_private.usage_hour from public;
