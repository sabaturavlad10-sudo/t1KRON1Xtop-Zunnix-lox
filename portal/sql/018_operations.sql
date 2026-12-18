begin;
set local search_path=pg_catalog,eh,pg_temp;
alter table eh.guard add column maintenance boolean not null default false;
alter table eh.jobs add column seen_at timestamptz;
create index notices_feed on eh.jobs(uid,id desc) where prompt is null;
create index sanctions_feed on eh.sanctions(uid,id desc);
create index ledger_time on eh.ledger(ts);
create table eh.appeals(
 sanction int primary key references eh.sanctions,
 body text not null check(length(trim(body)) between 10 and 800),
 created timestamptz not null default now(), reviewer bigint references eh.users,
 decision text check(decision in ('approved','rejected')),reply text,decided timestamptz
);
alter table eh.appeals enable row level security;
revoke all on eh.appeals from public,anon,authenticated,service_role;
create policy internal_only on eh.appeals as restrictive for all to anon,authenticated using(false) with check(false);
-- Keep rescinded warnings in the historical record only.
do $patch$
declare src text:=pg_get_functiondef('eh.legacy_rp(bigint,text,jsonb)'::regprocedure);
begin
 if strpos(src,$a$from sanctions where uid=m.id and kind='warn'$a$)=0 then raise exception 'Unexpected roster';end if;
 execute replace(src,$a$from sanctions where uid=m.id and kind='warn'$a$,
 $b$from sanctions penalty where penalty.uid=m.id and penalty.kind='warn' and not exists(select from appeals ap where ap.sanction=penalty.id and ap.decision='approved')$b$);
end$patch$;
alter function public.eh_api(bigint,text,jsonb) set schema eh;
alter function eh.eh_api(bigint,text,jsonb) rename to before_ops;
revoke all on function eh.before_ops(bigint,text,jsonb) from public,anon,authenticated,service_role;
create function public.eh_api(actor bigint,op text,p jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,eh,pg_temp as $$
declare u users%rowtype; owner_ok boolean; maintenance_on boolean; result jsonb;
 sid int; s sanctions%rowtype; msg text:=trim(p->>'note'); choice text:=p->>'decision'; cycle_start timestamptz;
begin
 if actor=0 then return eh.before_ops(actor,op,p);end if;
 select * into u from users where id=actor;
 owner_ok:=coalesce(u.role='owner' and not u.blocked and u.roblox is not null,false);
 if op='maintenance' then
   if not owner_ok or choice is null or choice not in ('approved','rejected') or coalesce(length(msg),0) not between 5 and 200 then raise exception 'Проверьте доступ и причину';end if;
   update guard set maintenance=choice='approved',revision=revision+1,changed=now()
    where singleton and revision=(p->>'id')::int and maintenance<>(choice='approved');
   if not found then raise exception 'Режим уже изменён. Обновите страницу';end if;
   insert into audit(actor,action,data) values(actor,op,jsonb_build_object('note',msg,'decision',choice));
   return '{}';
 end if;
 if op in ('state','rank','search_people','security','appeal','seen','pause','resume') then
   select maintenance into strict maintenance_on from guard where singleton;
 else
   select maintenance into strict maintenance_on from guard where singleton for share;
 end if;
 if maintenance_on and not owner_ok and op not in ('state','rank','search_people','appeal','seen') then
   raise exception 'Технические работы. Изменения временно недоступны';
 end if;
 if u.blocked and op not in ('state','appeal') then raise exception 'Доступ ограничен';end if;
 if op in ('appeal','rule_appeal') then
   sid:=(p->>'id')::int;
   if u.roblox is null or coalesce(length(msg),0) not between 10 and 800 then raise exception 'Текст должен содержать от 10 до 800 символов';end if;
   if op='rule_appeal' and not owner_ok then raise exception 'Только владелец';end if;
   select * into s from sanctions where id=sid and kind in ('warn','ban') and
     ((op='appeal' and uid=actor) or (op='rule_appeal' and uid<>actor)) for update;
   if not found then raise exception 'Взыскание недоступно';end if;
   if op='appeal' then
     if s.kind='ban' and exists(select from sanctions where uid=actor and id>sid and kind in ('ban','unban')) then raise exception 'Блокировка уже заменена';end if;
     insert into appeals(sanction,body) values(sid,msg) on conflict do nothing;
     if not found then raise exception 'Апелляция уже подана';end if;
     insert into jobs(uid,msg) select id,'Апелляция №'||sid||' · Проверьте раздел «Управление»' from users where role='owner' and not blocked;
   else
     if choice is null or choice not in ('approved','rejected') then raise exception 'Выберите решение';end if;
     update appeals set decision=choice,reply=msg,reviewer=actor,decided=now() where sanction=sid and decision is null;
     if not found then raise exception 'Нет открытой апелляции';end if;
     if s.kind='ban' and choice='approved' then
       perform 1 from users where id=s.uid and blocked for update;
       if found and not exists(select from sanctions where uid=s.uid and id>sid and kind in ('ban','unban')) then
         perform eh.before_ops(actor,'unban',jsonb_build_object('target',s.uid,'key',gen_random_uuid()));
       end if;
     end if;
     insert into jobs(uid,msg) values(s.uid,'Апелляция №'||sid||case when choice='approved' then ' удовлетворена · ' else ' отклонена · ' end||msg);
   end if;
   insert into audit(actor,action,data) values(actor,op,jsonb_build_object('record',sid,'target',s.uid,'decision',choice));
   return '{}';
 elsif op='seen' then
   if u.roblox is null then raise exception 'Нужна верификация';end if;
   update jobs set seen_at=now() where uid=actor and prompt is null and seen_at is null and id<=(p->>'target')::bigint;
   return '{}';
 end if;
 if u.blocked then result:='{"restricted":true}'::jsonb;
 else result:=eh.before_ops(actor,op,p);end if;
 if op<>'state' then return result;end if;
 result:=result||jsonb_build_object('maintenance',maintenance_on);
 if u.roblox is null then return result;end if;
 result:=result||jsonb_build_object('discipline',(select jsonb_agg(q) from
  (select t.id,t.kind,t.note,t.created,a.created submitted,a.decision,a.reply,
    (t.kind='warn' or (u.blocked and not exists(select from sanctions b where b.uid=actor and b.id>t.id and b.kind in ('ban','unban')))) eligible
   from sanctions t left join appeals a on a.sanction=t.id where t.uid=actor and t.kind in ('warn','ban') order by t.id desc limit 30)q));
 if u.blocked then return result;end if;
 result:=result||jsonb_build_object(
 'notices',(select jsonb_agg(q) from (select id,posted,jobs.msg,seen_at from jobs where uid=actor and prompt is null order by id desc limit 30)q),
 'career',(select jsonb_build_object('position',e.position,'titles',f.ranks,
 'level',array_position(f.ranks,e.position),
 'seconds',(select coalesce(sum(extract(epoch from ended-started)),0) from shifts where uid=actor and faction=u.faction and status='approved' and started>=e.joined),
 'reports',(select count(*) from reports where uid=actor and faction=u.faction and status='approved' and ts>=e.joined))
 from personnel e join factions f on f.id=u.faction and f.active where e.uid=actor));
 if owner_ok then
  result:=result||jsonb_build_object('appeals',(select jsonb_agg(q) from (select t.id,t.note,m.nick,a.body,a.created from appeals a join sanctions t on t.id=a.sanction join users m on m.id=t.uid where a.decision is null order by a.created limit 100)q));
 end if;
 if result->'budget'->>'cash' is not null then
   cycle_start:=(result->>'end')::timestamptz-interval '192 hours';
   result:=result||jsonb_build_object('flows',(select jsonb_build_object(
     'wages',coalesce(sum(amount) filter(where ref like 'shift:%'),0),
     'awards',coalesce(sum(amount) filter(where ref like 'report:%' or ref like 'daily:%'),0),
     'manual',coalesce(sum(amount) filter(where ref like 'manual:%' and amount>0),0),
     'fines',coalesce(-sum(amount) filter(where ref like 'manual:%' and amount<0),0),
     'previous',coalesce((select sum(amount) from withdrawals where paid_at>=cycle_start-interval '192 hours' and paid_at<cycle_start),0),
     'pending',coalesce((select sum(amount) from withdrawals where status='pending'),0))
    from ledger where ts>=cycle_start));
 end if;
 return result;
end$$;
revoke all on function public.eh_api(bigint,text,jsonb) from public,anon,authenticated;
grant execute on function public.eh_api(bigint,text,jsonb) to service_role;
commit;
