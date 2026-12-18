begin;
set local search_path=pg_catalog,eh,pg_temp;
create table eh.guard(singleton boolean primary key check(singleton), paused boolean not null default false,
 revision integer not null default 1, changed timestamptz not null default now());
insert into guard(singleton) values(true);
create table eh.leader_spend(manager bigint references users, day date, spent bigint not null check(spent between 0 and 1500000),primary key(manager,day));
create table eh.evidence_keys(digest text primary key, report int unique references reports);
alter table guard enable row level security;
alter table leader_spend enable row level security;
alter table evidence_keys enable row level security;
revoke all on guard,leader_spend,evidence_keys from public,anon,authenticated,service_role;

-- A daily recovery point for business records. Exclude credentials and raw media.
alter table snapshots add column captured timestamptz, add column checksum text;
create or replace function eh.snapshot_daily() returns void language plpgsql set search_path=pg_catalog,eh,pg_temp as $$
declare doc jsonb;
begin
 if exists(select from snapshots where day=current_date and checksum is not null) then return;end if;
 if not pg_try_advisory_xact_lock(7611235) then return;end if;
 select jsonb_build_object('version',2,
 'users',(select jsonb_agg(u) from users u),'factions',(select jsonb_agg(f) from factions f),
 'personnel',(select jsonb_agg(to_jsonb(p)-'token') from personnel p),
 'treasury',(select to_jsonb(t) from treasury t),'withdrawals',(select jsonb_agg(w) from withdrawals w),
 'shifts',(select jsonb_agg(to_jsonb(s)-'proof') from shifts s),
 'awards',(select jsonb_agg(a) from awards a),'ledger',(select jsonb_agg(l) from ledger l),
 'reports',(select jsonb_agg(to_jsonb(r)-'proof') from reports r),
 'forms',(select jsonb_agg(to_jsonb(f)-'contact'-'age'-'experience'-'reason') from forms f),
 'audit',(select jsonb_agg(to_jsonb(a)-'data') from audit a),
 'rewards',(select jsonb_agg(r) from rewards r),'limits',(select jsonb_agg(l) from leader_spend l)) into doc;
 if pg_column_size(doc)>16777216 then raise exception 'Snapshot size limit';end if;
 insert into snapshots(day,contents,captured,checksum) values(current_date,doc,now(),encode(sha256(convert_to(doc::text,'UTF8')),'hex'))
 on conflict(day) do update set contents=excluded.contents,captured=excluded.captured,checksum=excluded.checksum where snapshots.checksum is null;
 delete from snapshots where day<current_date-6;
 update forms set age=null,contact=null,experience=null,reason='Архив' where status<>'pending' and created<now()-interval '30 days' and reason<>'Архив';
end$$;
revoke all on function eh.snapshot_daily() from public,anon,authenticated,service_role;
select eh.snapshot_daily();

-- Keep the worker, session closure and notification queue running during a pause.
do $patch$
declare src text:=pg_get_functiondef('eh.core(bigint,text,jsonb)'::regprocedure);
begin
 if strpos(src,'for part in')=0 or strpos(src,'with picked as')=0 then raise exception 'Unexpected payroll loop';end if;
 if strpos(src,'perform 1 from treasury for update;')=0 or strpos(src,'if decision in (''approved'',''paid'') and eh.member_unit(w.uid)')=0 then raise exception 'Unexpected withdrawal guard';end if;
 src:=replace(src,$a$if decision in ('approved','paid') and eh.member_unit(w.uid)$a$,
 $b$if decision in ('approved','paid') and exists(select from users b where b.id=w.uid and
   b.balance<>(select coalesce(sum(l.amount),0) from ledger l where l.uid=b.id)) then
   raise exception 'Выплата приостановлена до сверки баланса с журналом';
 end if;
 if decision in ('approved','paid') and eh.member_unit(w.uid)$b$);
 execute replace(replace(src,'for part in','if not (select paused from guard where singleton) then for part in'),
 'with picked as','end if; with picked as');
end$patch$;

alter function public.eh_api(bigint,text,jsonb) set schema eh;
alter function eh.eh_api(bigint,text,jsonb) rename to before_guard;
revoke all on function eh.before_guard(bigint,text,jsonb) from public,anon,authenticated,service_role;
create function public.eh_api(actor bigint,op text,p jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,eh,pg_temp as $$
declare data jsonb; g guard%rowtype; owner_ok boolean; amount_c bigint; rid int; fp text; today date:=(now() at time zone 'UTC')::date;
begin
 if op in ('security','pause','resume') then
   select exists(select from users where id=actor and role='owner' and roblox is not null and not blocked) into owner_ok;
   if not owner_ok then raise exception 'Только владелец';end if;
   if op='security' then
     return (select to_jsonb(s) from guard s)||jsonb_build_object(
       'snapshots',(select count(*) from snapshots),
       'snapshot',(select captured from snapshots order by day desc limit 1),
       'intact',(select checksum=encode(sha256(convert_to(contents::text,'UTF8')),'hex') from snapshots order by day desc limit 1),
       'rlsIssues',(select count(*) from pg_class where relnamespace='eh'::regnamespace and relkind in ('r','p') and
         (not relrowsecurity or has_table_privilege('authenticated',oid,'insert,update,delete,truncate') or has_table_privilege('anon',oid,'insert,update,delete,truncate'))),
       'private',(select not public from storage.buckets where id='eh-evidence'),
       'errors',(select count(*) from wallets w left join (select uid,sum(amount) net from ledger group by uid) l on w.id=l.uid where w.available<0 or w.balance<>coalesce(net,0)),
       'waiting',(select count(*) from withdrawals where status in ('pending','approved')),
       'stuck',(select count(*) from withdrawals w where status in ('pending','approved') and not exists
         (select from users u where u.id<>w.uid and not u.blocked and u.roblox is not null and role in ('owner','admin','accountant') and (w.status='pending' or u.id=w.operator))),
       'oldJobs',(select count(*) from jobs where not sent and posted<now()-interval '10 minutes'),
       'observer',(select jsonb_build_object('health',health,'last',last_seen,'linked',account is not null,'roster',roster_stamp is not null) from observer limit 1),
       'lastActions',(select jsonb_agg(q) from (select action,ts,a.actor from audit a where action in ('bonus','cash','process','pause','resume','access','review') order by id desc limit 8)q));
   end if;
   if coalesce(length(trim(p->>'note')),0) not between 5 and 200 then raise exception 'Укажите причину от 5 до 200 символов';end if;
   update guard set paused=(op='pause'),changed=now(),revision=revision+1 where singleton and revision=(p->>'id')::int and paused<>(op='pause');
   if not found then raise exception 'Состояние изменилось. Обновите данные';end if;
   insert into audit(actor,action,data) values(actor,op,jsonb_build_object('note',p->>'note','revision',p->'id'));
   return '{}'::jsonb;
 end if;

 if op in ('withdraw','process','cash','claim','bonus','review','tick','festive','faction') then
   select * into strict g from guard where singleton for share;
   if g.paused and op<>'tick' and not (op='review' and coalesce((p->>'amount')::bigint,0)=0) then
     raise exception 'Финансовые операции временно приостановлены';
   end if;
 end if;
 if op='review' and p->>'decision'='approved' and (p->>'amount')::bigint>0 then
   perform 1 from users where id=actor for update;
   if exists(select from users where id=actor and role='leader') and not exists(select from requests where uid=actor and key=(p->>'key')::uuid) then
     amount_c:=(p->>'amount')::bigint;
     if amount_c>1500000 then raise exception 'Лимит руководителя 15 000 € в сутки UTC';end if;
     insert into leader_spend values(actor,today,amount_c) on conflict(manager,day)
       do update set spent=leader_spend.spent+excluded.spent where leader_spend.spent+excluded.spent<=1500000;
     if not found then raise exception 'Лимит руководителя 15 000 € в сутки UTC';end if;
   end if;
 end if;
 if op='report' then
   perform 1 from users where id=actor for update;
   if not exists(select from requests where uid=actor and key=(p->>'key')::uuid) then
     fp:=coalesce(p->>'evidence_digest',encode(sha256(convert_to(split_part(p->>'proof','#',1),'UTF8')),'hex'));
   end if;
 end if;
 data:=eh.before_guard(actor,op,p-'evidence_digest');
 if fp is not null then
   select id into strict rid from reports where uid=actor and proof=p->>'proof' order by id desc limit 1;
   insert into evidence_keys values(fp,rid) on conflict(digest) do nothing;
   if not found then raise exception 'Это доказательство уже приложено к отчёту';end if;
 end if;
 if op='state' and data#>>'{me,id}' is not null then
   data:=data||jsonb_build_object('paused',(select paused from guard where singleton));
 end if;
 return data;
end$$;
revoke all on function public.eh_api(bigint,text,jsonb) from public,anon,authenticated;
grant execute on function public.eh_api(bigint,text,jsonb) to service_role;
commit;
