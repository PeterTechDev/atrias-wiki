create table if not exists thaveus_private.cloud_sync (
 singleton boolean primary key default true check(singleton),
 attempted_at timestamptz not null default now(),
 synced_at timestamptz,
 state text not null check(state in ('waiting','ready','error')),
 hours jsonb not null default '[]'::jsonb check(jsonb_typeof(hours)='array'),
 initial_credit text
);
revoke all on thaveus_private.cloud_sync from public;
insert into thaveus_private.cloud_sync(state) values('waiting') on conflict do nothing;
