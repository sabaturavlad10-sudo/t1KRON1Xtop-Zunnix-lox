begin;
set local search_path=eh,pg_catalog;
-- Allow admins to review membership applications only, preserving the leader and sanctions perimeter.
do $migration$
declare src text:=pg_get_functiondef('eh.legacy_rp(bigint,text,jsonb)'::regprocedure); pair text[];
begin
 foreach pair slice 1 in array array[
 [$a$op='decide' and team and choice$a$,$b$op='decide' and (team or u.role='admin') and choice$b$],
 [$a$uid<>actor and (u.role='owner' or faction=u.faction)$a$,$b$uid<>actor and (u.role='owner' or (u.role='admin' and kind='join') or (u.role='leader' and faction=u.faction))$b$],
 [$a$(role='owner' or (role='leader' and faction=i))$a$,$b$(role='owner' or (role='admin' and op='apply') or (role='leader' and faction=i))$b$]
 ] loop
  if strpos(src,pair[1])=0 then raise exception 'Unexpected moderation dispatcher';end if;
  src:=replace(src,pair[1],pair[2]);
 end loop;
 execute src;
end$migration$;
create table eh.tracker_links (
 id serial primary key,
 uid bigint not null references eh.users(id),
 rid bigint not null check(rid>0 and rid<>12214958913),
 nick text not null, avatar text,
 stage text not null default 'waiting' check(stage in ('waiting','review','connected','rejected','cancelled','expired')),
 relation text not null default 'unknown' check(relation in ('unknown','incoming','friends','other')),
 created timestamptz not null default now(), seen timestamptz, checked timestamptz,
 decided timestamptz, reviewer bigint references eh.users(id), reply text
);
create unique index link_uid_pending on eh.tracker_links(uid) where stage in ('waiting','review');
create unique index link_rid_pending on eh.tracker_links(rid) where stage in ('waiting','review');
create index link_history on eh.tracker_links(uid,id desc);
create index link_poll on eh.tracker_links(checked nulls first,id) where stage in ('waiting','review');
create index link_reviewer on eh.tracker_links(reviewer);
alter table eh.tracker_links enable row level security;
create policy tracker_closed on eh.tracker_links as restrictive for all to anon,authenticated using(false) with check(false);
revoke all on eh.tracker_links from public,anon,authenticated,service_role;
revoke all on sequence eh.tracker_links_id_seq from public,anon,authenticated,service_role;
alter table eh.observer add column friend_health text not null default 'setup',add column friend_seen timestamptz;

alter function public.eh_api(bigint,text,jsonb) set schema eh;
alter function eh.eh_api(bigint,text,jsonb) rename to before_links;
revoke all on function eh.before_links(bigint,text,jsonb) from public,anon,authenticated,service_role;

create function public.eh_api(actor bigint,op text,p jsonb) returns jsonb language plpgsql
security definer set search_path=pg_catalog,eh,pg_temp as $$
declare
 data jsonb; member eh.users%rowtype; a eh.tracker_links%rowtype;
 rid_arg bigint:=(p->>'target')::bigint; lid int; item record; auth_state text; txt text;
begin
 if op in ('link_poll','link_sample') then
   if actor is distinct from 0 then raise exception 'Нет доступа'; end if;
   if op='link_poll' then
     update tracker_links set stage='expired',decided=now() where stage in ('waiting','review') and created<=now()-interval '48 hours';
     return jsonb_build_object('pending',coalesce((select jsonb_agg(q) from
       (select id,rid from tracker_links where stage in ('waiting','review') order by checked nulls first,id limit 40) q),'[]'::jsonb));
   end if;
   auth_state:=p->>'health';
   if auth_state is null or auth_state not in ('ok','setup','waiting','auth','limited','error','wrong') then raise exception 'Недопустимый статус';end if;
   update observer set friend_health=auth_state,friend_seen=now() where singleton;
   if auth_state='ok' then
    for item in select * from jsonb_to_recordset(p->'rows') as x(id int,rid bigint,relation text) loop
     select * into a from tracker_links where id=item.id and rid=item.rid and stage in ('waiting','review')
      and created>now()-interval '48 hours' for update;
     if not found then continue;end if;
     if a.seen is null and item.relation='incoming' then
      insert into jobs(uid,msg) select id,'Заявка на привязку · '||a.nick||' · Управление → Автоучёт'
       from users where role in ('owner','admin') and not blocked and roblox is not null;
      insert into jobs(uid,msg) values(a.uid,'Запрос в друзья получен. Заявка у администратора.');
     end if;
     update tracker_links set relation=item.relation,checked=now(),
       seen=case when item.relation='incoming' then coalesce(seen,now()) else seen end,
       stage=case when item.relation='incoming' or (item.relation='friends' and seen is not null) then 'review' else 'waiting' end
       where id=a.id;
    end loop;
   end if;
   return '{}';
 end if;

 if op in ('verify','link_cancel','link_check','link_decide','search_people','challenge') then
   if actor is null or actor<=0 then raise exception 'Нет доступа';end if;
   select * into member from users where id=actor and not blocked for update;
   if not found then raise exception 'Откройте кабинет заново';end if;
   if op='search_people' then
    if member.roblox is null then raise exception 'Требуется привязка';end if;
    txt:=lower(trim(p->>'note'));
    if txt is null or txt !~ '^[a-z0-9_]{2,20}$' then raise exception 'Введите от 2 до 20 символов ника Roblox';end if;
    return jsonb_build_object('people',coalesce((select jsonb_agg(row_data) from (
     select u.nick,u.roblox,u.avatar,f.name faction,e.position,u.role='leader' as leader,
       case when f.id is null then 'free'
       when exists(select from forms b where b.uid=u.id and b.faction=f.id and b.kind='leave' and b.status='approved'
       and (now() at time zone 'Europe/Kyiv')::date between b.first_day and b.last_day) then 'vacation'
       when exists(select from shifts z where z.uid=u.id and z.faction=f.id and z.status='active' and z.automatic and z.checked>now()-interval '85 seconds') then 'active'
       else 'staff' end as status
     from users u left join factions f on f.id=u.faction and f.active left join personnel e on e.uid=u.id
     where not u.blocked and u.roblox is not null and strpos(lower(u.nick),txt)>0
     order by lower(u.nick)=txt desc,lower(u.nick) limit 15)row_data),'[]'::jsonb));
   end if;
   if op in ('challenge','verify') then
    if member.roblox is not null or rid_arg is null or rid_arg<=0 or rid_arg=12214958913
      or exists(select from users where roblox=rid_arg) then raise exception 'Аккаунт уже занят или недоступен';end if;
    update tracker_links set stage='expired',decided=now() where (uid=actor or rid=rid_arg) and stage in ('waiting','review') and created<=now()-interval '48 hours';
    if exists(select from tracker_links where uid=actor and stage in ('waiting','review')) then raise exception 'Заявка уже создана';end if;
    if op='challenge' then return eh.before_links(actor,op,p);end if;
    delete from challenges where uid=actor and rid=rid_arg and digest=p->>'note' and expires>now();
    if not found then raise exception 'Код устарел. Получите новый код';end if;
    insert into tracker_links(uid,rid,nick,avatar) values(actor,rid_arg,p->>'name',p->>'avatar') on conflict do nothing returning id into lid;
    if lid is null then raise exception 'Аккаунт уже ожидает проверки';end if;
    insert into audit(actor,action,data) values(actor,'link_request',jsonb_build_object('id',lid,'roblox',rid_arg));
    return jsonb_build_object('id',lid);
   end if;
   lid:=(p->>'id')::int;
   if op='link_cancel' then
    update tracker_links set stage='cancelled',decided=now() where uid=actor and id=lid and stage in ('waiting','review');
    if not found then raise exception 'Заявка закрыта';end if;
    insert into audit(actor,action,data) values(actor,op,jsonb_build_object('id',lid));
    return '{}';
   end if;
   if member.roblox is null or member.role not in ('admin','owner') then raise exception 'Нет доступа';end if;
   select * into a from tracker_links where id=lid and uid<>actor and stage in ('waiting','review') and created>now()-interval '48 hours' for update;
   if not found then raise exception 'Заявка закрыта или истекла';end if;
   if op='link_check' then
    if a.seen is null or a.stage<>'review' then raise exception 'Входящая заявка ещё не подтверждена';end if;
    return jsonb_build_object('rid',a.rid);
   end if;
   if p->>'decision'='approved' then
    if a.seen is null or a.stage<>'review' or a.rid is distinct from rid_arg or p->>'relation' is distinct from 'friends' then
      raise exception 'Дождитесь подтверждения дружбы в Roblox';end if;
    update users set roblox=a.rid,nick=a.nick,avatar=a.avatar where id=a.uid and roblox is null and not blocked;
    if not found then raise exception 'Назначение недоступно';end if;
    update tracker_links set stage='connected',relation='friends',checked=now(),decided=now(),reviewer=actor where id=lid;
    txt:='Подключено · '||a.nick||'. Откройте кабинет сотрудника.';
   elsif p->>'decision'='rejected' and coalesce(length(trim(p->>'note')),0) between 1 and 500 then
    update tracker_links set stage='rejected',decided=now(),reviewer=actor,reply=trim(p->>'note') where id=lid;
    txt:='Привязка отклонена · '||trim(p->>'note');
   else raise exception 'Укажите решение и причину отказа';end if;
   insert into jobs(uid,msg) values(a.uid,txt);
   insert into audit(actor,action,data) values(actor,op,jsonb_build_object('target',a.uid,'id',lid,'decision',p->>'decision','roblox',a.rid));
   return '{}';
 end if;
 data:=eh.before_links(actor,op,p);
 if data#>>'{me,role}'='admin' then
  data:=data||jsonb_build_object('pending',(select jsonb_agg((to_jsonb(b)-'uid')||jsonb_build_object('nick',m.nick,'self',m.id=actor) order by b.created)
   from forms b join users m on m.id=b.uid where b.kind='join' and b.status='pending' and not m.blocked));
 end if;
 if op<>'state' then return data;end if;
 select case when friend_seen<now()-interval '150 seconds' and friend_health='ok' then 'error' else friend_health end into auth_state from observer where singleton;
 if data->>'verify'='true' then
  return data||jsonb_build_object('friendHealth',auth_state,'link',(select jsonb_build_object(
   'id',id,'rid',rid,'nick',nick,'stage',stage,'relation',relation,'seen',seen,'created',created,'reply',reply)
   from tracker_links where uid=actor order by id desc limit 1));
 end if;
 if data#>>'{me,role}' in ('owner','admin') then
  data:=data||jsonb_build_object('friendHealth',auth_state,'links',coalesce((select jsonb_agg(jsonb_build_object(
    'id',id,'rid',rid,'nick',nick,'avatar',avatar,'created',created,'stage',stage,'relation',relation,'seen',seen,'checked',checked)
    order by seen nulls last,created) from tracker_links where stage in ('waiting','review') and created>now()-interval '48 hours'),'[]'::jsonb));
 end if;
 return data;
end$$;
revoke all on function public.eh_api(bigint,text,jsonb) from public,anon,authenticated;
grant execute on function public.eh_api(bigint,text,jsonb) to service_role;
commit;
