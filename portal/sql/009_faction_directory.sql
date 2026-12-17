begin;
set local search_path=eh,pg_catalog;
alter table eh.forms add column origin integer references eh.factions(id);
create index directory_members on eh.users(faction,role) where not blocked and roblox is not null;

-- Patch the installed dispatchers in place, retaining their signatures, ACLs and other operations.
do $migration$
declare src text; before_patch text; pair text[];
begin
 src:=pg_get_functiondef('eh.legacy_rp(bigint,text,jsonb)'::regprocedure);
 foreach pair slice 1 in array array[
  [$a$update treasury set festive=choice='approved';$a$,$b$update treasury set festive=choice='approved' where id=1;$b$],
  [$a$'apply','vacation','decide'$a$,$b$'apply','vacation','cancel_form','decide'$b$],
  [$a$if op in ('apply','vacation') then$a$,$b$if op='cancel_form' then
   update forms set status='cancelled' where uid=actor and id=i and status='pending' returning * into a;
   if not found then raise exception 'Заявка уже закрыта';end if;
   insert into jobs(uid,msg) select actor,name||' · заявка отозвана' from factions where id=a.faction;
 elsif op in ('apply','vacation') then$b$],
  [$a$if u.faction is not null then raise exception 'Для перевода обратитесь к руководителю'; end if;$a$,
   $b$if u.faction=i then raise exception 'Вы уже состоите в этой фракции';end if;
   if u.faction is not null and u.role<>'player' then raise exception 'Перевод руководства оформляет владелец';end if;
   if exists(select from forms where uid=actor and kind='join' and status='pending') then raise exception 'Сначала отзовите предыдущую анкету';end if;$b$],
  [$a$forms(uid,faction,kind,reason,age,contact,experience) values(actor,i,'join'$a$,
   $b$forms(uid,faction,origin,kind,reason,age,contact,experience) values(actor,i,u.faction,'join'$b$],
  [$a$insert into jobs(uid,msg) values(actor,fac.name||' · заявка на проверке');$a$,
   $b$insert into jobs(uid,msg) values(actor,fac.name||' · заявка на проверке');
   insert into jobs(uid,msg)
   select id,fac.name||' · '||case when op='vacation' then 'отпуск' when u.faction is null then 'вступление' else 'перевод' end||' · '||coalesce(u.nick,'игрок')||chr(10)||'Управление → Заявки'
   from users where id<>actor and not blocked and roblox is not null and (role='owner' or (role='leader' and faction=i));$b$],
  [$a$select * into strict a from forms where id=i and status='pending' and uid<>actor and (u.role='owner' or faction=u.faction) for update;$a$,
   $b$select uid into dest from forms where id=i and status='pending' and uid<>actor and (u.role='owner' or faction=u.faction);
   if not found then raise exception 'Заявка закрыта или недоступна';end if;
   perform 1 from users where id=dest for update;
   select * into a from forms where id=i and uid=dest and status='pending' for update;
   if not found then raise exception 'Заявка уже закрыта';end if;$b$],
  [$a$if v.faction is not null then raise exception 'Сотрудник уже назначен';end if;$a$,
   $b$if v.faction is distinct from a.origin or (a.origin is not null and v.role<>'player') then raise exception 'Назначение или права сотрудника изменились';end if;
   if a.origin is not null and exists(select from forms where uid=dest and faction=a.origin and kind='leave' and status='approved' and last_day>=today) then raise exception 'Сначала дождитесь окончания отпуска';end if;$b$],
  [$a$insert into personnel(uid,position) values(dest,fac.ranks[1]);$a$,
   $b$insert into personnel(uid,position) values(dest,fac.ranks[1]) on conflict(uid) do update set position=excluded.position,token=gen_random_uuid(),issued=now(),joined=now();$b$],
  [$a$case when a.kind='join' then ' · вступление'$a$,$b$case when a.origin is not null then ' · заявление о переводе' when a.kind='join' then ' · вступление'$b$],
  [$a$select id,kind,faction,status,reply,first_day,last_day from forms where uid=actor order by id desc$a$,
   $b$select id,kind,faction,origin,status,reply,first_day,last_day,created from forms where uid=actor order by (status='pending') desc,id desc$b$],
  [$a$'total',(select count(*) from users where faction=f.id$a$,
   $b$'leaders',coalesce((select jsonb_agg(jsonb_build_object('nick',m.nick,'roblox',m.roblox) order by m.nick)
   from users m where m.faction=f.id and m.role='leader' and not m.blocked and m.roblox is not null),'[]'::jsonb),
   'total',(select count(*) from users where faction=f.id$b$],
  [$a$from shifts where status='active' and faction=f.id$a$,
   $b$from shifts z join users m on m.id=z.uid where z.status='active' and z.faction=f.id and m.faction=f.id and not m.blocked and z.automatic and z.checked>=now()-interval '85 seconds'$b$]
 ] loop
  before_patch:=src;
  src:=replace(src,pair[1],pair[2]);
  if src=before_patch then raise exception 'Unexpected legacy dispatcher near %',pair[1];end if;
 end loop;
 execute src;
 -- Supabase safe_update requires an explicit key for the single treasury row.
 src:=pg_get_functiondef('eh.core(bigint,text,jsonb)'::regprocedure);
 execute replace(replace(src,'update treasury set cash=cash-w.amount;','update treasury set cash=cash-w.amount where id=1;'),'update treasury set cash=cash+n;','update treasury set cash=cash+n where id=1;');
end$migration$;
commit;
