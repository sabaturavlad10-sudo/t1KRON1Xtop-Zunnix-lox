begin;
set local search_path=pg_catalog,eh,pg_temp;
alter table eh.tracking add column require_exit boolean not null default false;

-- Expiry is called both by the scheduler and by sample ingestion.
create or replace function eh.expire_sessions() returns void language plpgsql
set search_path=pg_catalog,eh,pg_temp as $$
declare ended_shift record;
begin
 for ended_shift in
   update shifts set ended=least(coalesce(checked,started),started+interval '12 hours'),status='approved'
   where automatic and status='active' and (checked<now()-interval '85 seconds' or started<=now()-interval '12 hours')
   returning uid,started
 loop
   if ended_shift.started<=now()-interval '12 hours' then
     update tracking set require_exit=true,signal='rest' where uid=ended_shift.uid;
     insert into jobs(uid,msg) values(ended_shift.uid,'Достигнут лимит 12 часов. Выйдите из игры и дождитесь отметки о выходе перед новой сменой.');
   end if;
 end loop;
end$$;

do $patch$
declare src text; pair text[];
begin
 src:=pg_get_functiondef('eh.monitor(text,jsonb)'::regprocedure);
 foreach pair slice 1 in array array[
 [$a$if flag not in ('hamburg','away','hidden','unknown')$a$,
  $b$if flag='away' then
      update tracking set require_exit=false where uid=a.id and require_exit;
     elsif exists(select from tracking where uid=a.id and require_exit) then
      flag:='rest';
     end if;
     if flag not in ('hamburg','away','hidden','unknown','rest','not_friends')$b$],
 [$a$update shifts set ended=moment,status='approved' where id=s.id;$a$,
  $b$update shifts set ended=least(moment,s.started+interval '12 hours'),status='approved' where id=s.id;$b$]
 ] loop
  if strpos(src,pair[1])=0 then raise exception 'Unexpected monitor definition';end if;
  src:=replace(src,pair[1],pair[2]);
 end loop;
 execute src;
 src:=pg_get_functiondef('public.eh_api(bigint,text,jsonb)'::regprocedure);
 if strpos(src,'data:=eh.before_links(actor,op,p);')=0 then raise exception 'Unexpected dispatcher';end if;
 execute replace(src,'data:=eh.before_links(actor,op,p);',$code$
 if op='faction' and p->>'decision'='archive' then
   if not exists(select from users where id=actor and role in ('owner','admin') and not blocked and roblox is not null) then
     raise exception 'Нет доступа';
   end if;
   perform 1 from factions where id=(p->>'id')::int and active for update;
   if not found then raise exception 'Фракция недоступна';end if;
   if exists(select from forms where faction=(p->>'id')::int and status='pending') then
     raise exception 'Сначала рассмотрите заявки фракции';end if;
 end if;
 if op in ('decide','process','review','check') and p->>'decision'='rejected' and coalesce(trim(p->>'note'),'')='' then
   raise exception 'Укажите причину отказа';
 end if;
 if op in ('cloud_sample','cloud_status','cloud_roster','tick') and actor is distinct from 0 then raise exception 'Нет доступа';end if;
 if op='cloud_sample' and (p->>'account')::bigint is distinct from 12214958913 then raise exception 'Другой наблюдатель';end if;
 data:=eh.before_links(actor,op,p);
 $code$);
end$patch$;
revoke all on function eh.expire_sessions(),eh.monitor(text,jsonb) from public,anon,authenticated,service_role;
revoke all on function public.eh_api(bigint,text,jsonb) from public,anon,authenticated;
grant execute on function public.eh_api(bigint,text,jsonb) to service_role;
commit;
