-- Run on local Supabase after the migration, inside a rollback transaction.
do $$
declare r uuid; a uuid;
begin
 assert (select relrowsecurity from pg_class where oid='wiki_feedback.files'::regclass);
 set constraints all immediate;
 begin
  insert into wiki_feedback.reports(attempt,kind,page_path,page_title)
  values(gen_random_uuid(),'feedback','/','Home');
  raise exception 'accepted empty report';
 exception when check_violation then null; end;
 set constraints all deferred;
 insert into wiki_feedback.reports(attempt,kind,page_path,page_title)
 values(gen_random_uuid(),'bug','/map','Map') returning id,attempt into r,a;
 insert into wiki_feedback.files(report_id,slot,bytes,duration_ms,mime,payload) values(r,'audio',1,180000,'audio/webm','x');
 set constraints all immediate;
 begin
  delete from wiki_feedback.files where report_id=r;
  raise exception 'removed only audio';
 exception when check_violation then null; end;
 begin
  insert into wiki_feedback.reports(attempt,kind,page_path,page_title,message)
  values(a,'bug','/map','Map','retry');
  raise exception 'duplicate accepted';
 exception when unique_violation then null; end;
 begin
  insert into wiki_feedback.events(report_id,actor,kind,body,visible_to_author)
  values(r,'admin','note','private',true);
  raise exception 'published note';
 exception when check_violation then null; end;
 insert into wiki_feedback.diagnostics(report_id,context,expires_at) values(r,'{}',now());
 perform wiki_feedback.expire_data();
 assert not exists(select from wiki_feedback.diagnostics where report_id=r);
 assert exists(select from wiki_feedback.reports where id=r);
 for i in 1..10 loop perform wiki_feedback.reserve_submission(repeat('a',64)); end loop;
 begin
  perform wiki_feedback.reserve_submission(repeat('a',64));
  raise exception 'limit bypassed';
 exception when sqlstate 'P0429' then null; end;
 perform wiki_feedback.reserve_submission(repeat('b',64));
end $$;

