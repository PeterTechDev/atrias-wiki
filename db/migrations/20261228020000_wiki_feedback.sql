-- Server-side PostgreSQL connection only. No PostgREST or browser grants.
create schema wiki_feedback;
revoke all on schema wiki_feedback from public;



create table wiki_feedback.reports (
 id uuid primary key default gen_random_uuid(),
 protocol bigint generated always as identity unique,
 attempt uuid not null unique,
 author uuid,
 created_at timestamptz not null default clock_timestamp(),
 kind text not null check(kind in ('feedback','bug')),
 message text not null default '' check(char_length(message)<=5000),
 transcription text,
 page_path text not null check(page_path ~ '^/[^/?#]*' and page_path !~ '[?#]|^//'),
 page_title text not null,
 passage text check(char_length(passage) between 1 and 2000),
 anchor jsonb,
 dm_only boolean not null default false,
 status text not null default 'new' check(status in
 ('new','review','planned','in_progress','resolved','duplicate','archived')),
 priority text not null default 'normal' check(priority in ('low','normal','high','critical')),
 category text,
 duplicate_of uuid references wiki_feedback.reports(id),
 check(duplicate_of is distinct from id),
 check((status='duplicate')=(duplicate_of is not null))
);
create index reports_author on wiki_feedback.reports(author,created_at desc);
create index reports_queue on wiki_feedback.reports(status,created_at desc);

create table wiki_feedback.parts (
 attempt uuid, slot text, part int check(part between 0 and 4),
 owner_key text not null, payload bytea not null check(octet_length(payload) between 1 and 2000000),
 created_at timestamptz default now(), primary key(attempt,slot,part)
);
alter table wiki_feedback.parts enable row level security;
alter table wiki_feedback.reports add column read_at timestamptz;
alter table wiki_feedback.reports add column origin_key text not null default '';
create table wiki_feedback.diagnostics (
 report_id uuid primary key references wiki_feedback.reports on delete cascade,
 context jsonb not null check(jsonb_typeof(context)='object'),
 interactions jsonb not null default '[]' check(jsonb_array_length(interactions)<=20),
 expires_at timestamptz not null default now()+interval '90 days'
);
create index diagnostics_expiry on wiki_feedback.diagnostics(expires_at);

create table wiki_feedback.files (
 report_id uuid references wiki_feedback.reports on delete cascade,
 slot text check(slot in ('capture','audio','image1','image2','image3','image4','image5')),
 object_key uuid not null unique default gen_random_uuid(),
 mime text not null, payload bytea not null, bytes integer check(bytes=octet_length(payload)) not null check(bytes between 1 and 10000000),
 duration_ms integer,
 check(case when slot='audio' then duration_ms is not null and duration_ms between 1 and 180000
            else duration_ms is null end),
 primary key(report_id,slot)
);

-- Audio can be attached later in the same transaction.
create function wiki_feedback.require_content() returns trigger language plpgsql as $$
declare target uuid;
begin
 if tg_table_name='files' then target := old.report_id; else target := new.id; end if;
 if exists(select from wiki_feedback.reports where id=target and message !~ '[^[:space:]]')
 and not exists(select from wiki_feedback.files where report_id=target and slot='audio') then
  raise exception 'message or audio required' using errcode='23514';
 end if;
 return null;
end $$;
create constraint trigger report_content after insert or update on wiki_feedback.reports
 deferrable initially deferred for each row execute function wiki_feedback.require_content();
create constraint trigger file_content after delete or update on wiki_feedback.files
 deferrable initially deferred for each row execute function wiki_feedback.require_content();

create table wiki_feedback.events (
 id bigint generated always as identity primary key,
 report_id uuid not null references wiki_feedback.reports on delete cascade,
 created_at timestamptz not null default now(),
 actor text not null,
 kind text not null check(kind in ('status','reply','note','commit','classification','draft','approval','read')),
 body text not null,
 visible_to_author boolean not null default false,
 check(not visible_to_author or kind in ('status','reply'))
);
create index events_report on wiki_feedback.events(report_id,id);

-- Supply a keyed digest from the server, never a raw IP. Use READ COMMITTED.
create table wiki_feedback.submissions (
 origin_digest text not null check(origin_digest ~ '^[a-f0-9]{64}$'),
 submitted_at timestamptz not null default clock_timestamp()
);
create index submissions_window on wiki_feedback.submissions(origin_digest,submitted_at);
create function wiki_feedback.reserve_submission(digest text) returns void language plpgsql as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(digest, 4129));
 if (select count(*) from wiki_feedback.submissions where origin_digest=digest
     and submitted_at>clock_timestamp()-interval '1 hour')>=10 then
  raise exception 'feedback rate limit' using errcode='P0429';
 end if;
 insert into wiki_feedback.submissions(origin_digest) values(digest);
end $$;

create function wiki_feedback.expire_data() returns void language sql as $$
 delete from wiki_feedback.parts where created_at<now()-interval '1 hour';
 delete from wiki_feedback.diagnostics where expires_at<=now();
 delete from wiki_feedback.submissions where submitted_at<=now()-interval '1 hour';
$$;

do $$
declare t text;
begin
 foreach t in array array['reports','files','events','diagnostics','submissions'] loop
  execute format('alter table wiki_feedback.%I enable row level security',t);
 end loop;
end $$;
revoke all on all tables in schema wiki_feedback from public;
revoke all on all sequences in schema wiki_feedback from public;
revoke all on all functions in schema wiki_feedback from public;


