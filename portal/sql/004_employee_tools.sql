begin;
set local search_path=eh,pg_catalog;

create table personnel(
 uid bigint primary key references users,
 position text not null check(length(position) between 1 and 80),
 issued timestamptz not null default now(),
 token uuid not null unique default gen_random_uuid()
);
insert into personnel(uid,position) select id,'Сотрудник' from users where faction is not null;
create table activity(
 id serial primary key,
 shift_id int not null references shifts,
 job_id bigint unique references jobs,
 due timestamptz not null,
 delivered timestamptz,
 confirmed timestamptz
);
create index on activity(shift_id,due);
create index on activity(due) where job_id is null;
create table broadcasts(
 id serial primary key,
 author bigint references users,
 audience int references factions,
 body text not null check(length(body) between 1 and 3000),
 recipients int not null default 0,
 created timestamptz default now()
);
alter table jobs add column prompt int references activity, add column mailing int references broadcasts;
create index on jobs(mailing) where mailing is not null;
alter table activity enable row level security;
alter table broadcasts enable row level security;
alter table personnel enable row level security;
create policy server_only on personnel as restrictive for all to anon,authenticated using(false) with check(false);
create policy server_only on broadcasts as restrictive for all to anon,authenticated using(false) with check(false);
create policy server_only on activity as restrictive for all to anon,authenticated using(false) with check(false);
revoke all on activity, broadcasts, personnel from anon, authenticated,public,service_role;

create function eh.new_prompt() returns trigger language plpgsql set search_path=pg_catalog,eh,pg_temp as $$
begin
 if new.status='active' then
  insert into activity(shift_id,due) values(new.id,now()+interval '30 minutes'+random()*interval '45 minutes');
 end if;
 return new;
end$$;
create trigger shift_prompt after insert on shifts for each row execute function eh.new_prompt();
revoke all on function eh.new_prompt() from public,anon,authenticated,service_role;

-- Preserve the existing verification, ledger and settlement logic.
alter function public.eh_api(bigint,text,jsonb) set schema eh;
alter function eh.eh_api(bigint,text,jsonb) rename to core;
revoke all on function eh.core(bigint,text,jsonb) from public,anon,authenticated,service_role;
create function public.eh_api(actor bigint,op text,p jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,eh,pg_temp as $$
declare
 data jsonb; who users%rowtype; employee users%rowtype;
 dest bigint:=(p->>'target')::bigint; fid int:=(p->>'id')::int;
 body text:=trim(p->>'note'); new_role text:=p->>'role';
 item record; jid bigint; n int; base timestamptz; since_ts timestamptz;
begin
 if actor=0 and op='card' then
  return (select jsonb_build_object('nick',u.nick,'faction',f.name,'position',e.position,'issued',e.issued)
    from personnel e join users u on e.uid=u.id join factions f on f.id=u.faction
    where e.token=(p->>'token')::uuid and not u.blocked and f.active and u.roblox is not null);
 end if;
 if actor=0 and op='tick' then
   if not pg_try_advisory_xact_lock(7611234) then return '{}'::jsonb;end if;
   for item in select a.id,s.uid from activity a join shifts s on s.id=a.shift_id
    where a.job_id is null and a.due<=now() and s.status='active' and s.started>now()-interval '11 hours 45 minutes'
    order by a.due limit 50 for update of a skip locked loop
     insert into jobs(uid,msg,prompt) values(item.uid,'Вы ещё на смене? Подтвердите активность в течение 10 минут.',item.id) returning id into jid;
     update activity set job_id=jid where id=item.id;
   end loop;
   update jobs j set sent=true from activity a join shifts s on s.id=a.shift_id
     where j.prompt=a.id and not j.sent and (s.status<>'active' or s.started<=now()-interval '11 hours 50 minutes');
   return eh.core(actor,op,p);
 elsif actor=0 and op='sent' then
   update activity set delivered=now() where job_id=fid and delivered is null returning shift_id into n;
   if found then
    insert into activity(shift_id,due) select n,now()+interval '45 minutes'+random()*interval '45 minutes'
     from shifts where id=n and status='active';
   end if;
   return eh.core(actor,op,p);
 end if;
 if op='assign' then raise exception 'Обновите кабинет для назначения сотрудника'; end if;
 if op in ('staff','dismiss','access','broadcast','confirm_activity') then
    select * into strict who from users where id=actor and not blocked and roblox is not null for update;
    if op='confirm_activity' then
      update activity a set confirmed=now() from shifts s
       where a.id=fid and a.shift_id=s.id and s.uid=actor and s.status='active'
       and a.confirmed is null and a.delivered>now()-interval '10 minutes';
      if not found then raise exception 'Проверка завершена или ответ уже принят';end if;
      return '{"ok":true}'::jsonb;
    end if;
    if who.role not in ('owner','admin') then raise exception 'Нет доступа'; end if;
    insert into requests values(actor,(p->>'key')::uuid) on conflict do nothing;
    if not found then return '{}'::jsonb;end if;
    if op='broadcast' then
      if who.role<>'owner' then raise exception 'Только владелец';end if;
      if exists(select from broadcasts where created>now()-interval '60 seconds') then raise exception 'Подождите минуту между рассылками';end if;
      insert into broadcasts(author,audience,body) values(actor,fid,body) returning id into jid;
      insert into jobs(uid,msg,mailing)
       select u.id,'ChernihivRP · Объявление'||chr(10)||body,jid from users u join factions f on u.faction=f.id
       where not u.blocked and u.roblox is not null and f.active and (fid is null or f.id=fid);
      get diagnostics n=row_count;
      if n=0 then raise exception 'В выбранной группе нет сотрудников';end if;
      update broadcasts set recipients=n where id=jid;
      p:=jsonb_build_object('broadcast',jid,'recipients',n,'faction',fid);
    else
      select * into strict employee from users where id=dest and roblox is not null for update;
      if who.role<>'owner' and (employee.role<>'player' or dest=actor) then raise exception 'Недостаточно прав';end if;
      if op='access' then
        if who.role<>'owner' or dest=actor or employee.role='owner' or new_role is null or
           new_role not in ('player','leader','accountant','admin') then raise exception 'Изменение роли запрещено';end if;
        if new_role='leader' and employee.faction is null then raise exception 'Сначала назначьте фракцию';end if;
        if exists(select from withdrawals where operator=dest and status='approved') then raise exception 'Сначала завершите одобренные выплаты';end if;
        update users set role=new_role where id=dest;
      else
        if exists(select from shifts where uid=dest and status='active') then raise exception 'Сначала завершите смену';end if;
        if op='dismiss' then
          if employee.role='owner' or dest=actor then raise exception 'Увольнение запрещено';end if;
          if exists(select from withdrawals where operator=dest and status='approved') then raise exception 'Сначала завершите выплаты';end if;
          update users set faction=null,role='player' where id=dest;
          delete from personnel where uid=dest;
        else
          if not exists(select from factions where id=fid and active) then raise exception 'Выберите действующую фракцию';end if;
          update users set faction=fid where id=dest;
          insert into personnel(uid,position) values(dest,body) on conflict(uid) do update
           set position=excluded.position,token=gen_random_uuid(),issued=now();
        end if;
      end if;
      p:=p||jsonb_build_object('previous_role',employee.role,'previous_faction',employee.faction);
    end if;
    insert into audit(actor,action,data) values(actor,op,p-'key');
    return jsonb_build_object('recipients',n);
 end if;
 if op='faction' and p->>'decision'='archive' and exists(select from users where faction=fid) then
    raise exception 'Переведите сотрудников перед архивированием';
 end if;
 data:=eh.core(actor,op,p);
 if op<>'state' or data->'me' is null then return data;end if;
 select * into who from users where id=actor;
 select epoch into base from treasury;
 since_ts:=(data->>'end')::timestamptz-interval '192 hours';
 data:=data||jsonb_build_object(
   'credential',(select to_jsonb(e)-'uid' from personnel e where uid=actor),
   'prompt',(select jsonb_build_object('id',a.id,'until',a.delivered+interval '10 minutes') from activity a
      join shifts s on s.id=a.shift_id where s.uid=actor and s.status='active' and a.confirmed is null
      and a.delivered>now()-interval '10 minutes' limit 1),
   'slips',(select jsonb_agg(x order by x.c desc) from (
     select c,base+c*interval '192 hours' as start,
      coalesce(sum(amount) filter(where ref like 'shift:%'),0) salary,
      coalesce(sum(amount) filter(where amount>0 and ref not like 'shift:%'),0) bonus,
      coalesce(sum(amount) filter(where amount<0 and ref not like 'withdraw:%'),0) penalties,
      coalesce(sum(amount) filter(where ref like 'withdraw:%'),0) paid,
      sum(amount) delta
      from (select l.*,floor(extract(epoch from ts-base)/691200)::int c from ledger l where uid=actor) entries
      group by c order by c desc limit 12)x));
 if who.role in ('owner','admin','leader') then
   data:=data||jsonb_build_object('work',(select jsonb_agg(v||jsonb_build_object('missed',
      (select count(*) from activity a where a.shift_id=(v->>'id')::int and a.confirmed is null and a.delivered+interval '10 minutes'<=(v->>'ended')::timestamptz)))
      from jsonb_array_elements(coalesce(nullif(data->'work','null'::jsonb),'[]'::jsonb)) v));
 end if;
 if who.role in ('owner','admin','accountant') then
   data:=data||jsonb_build_object(
   'stats',jsonb_build_object('people',(select count(*) from users where roblox is not null and not blocked),
    'online',(select count(*) from shifts where status='active'),
    'earned',(select coalesce(sum(amount),0) from ledger where ts>=since_ts and amount>0)),
   'chart',(select jsonb_agg(jsonb_build_object('day',g+1,'total',coalesce(
       (select sum(amount) from withdrawals where paid_at>=since_ts+g*interval '24 hours' and paid_at<since_ts+(g+1)*interval '24 hours'),0)) order by g)
       from generate_series(0,7) g));
 end if;
 if who.role in ('owner','admin') then
    data:=data||jsonb_build_object('staff',(select jsonb_agg(jsonb_build_object('id',u.id,'nick',u.nick,'role',u.role,'position',e.position,'faction',u.faction) order by u.nick)
     from users u left join personnel e on u.id=e.uid where u.roblox is not null and not u.blocked));
 end if;
 if who.role='owner' then
    data:=data||jsonb_build_object('mailings',(select jsonb_agg(x) from
     (select b.*,(select count(*) from jobs j where j.mailing=b.id and j.sent) delivered from broadcasts b order by b.id desc limit 10)x));
 end if;
 return data;
end$$;
revoke all on function public.eh_api(bigint,text,jsonb) from public, anon, authenticated;
grant execute on function public.eh_api(bigint,text,jsonb) to service_role;
commit;
