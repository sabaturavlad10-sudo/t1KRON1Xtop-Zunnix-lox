begin;
set local search_path=pg_catalog,eh,pg_temp;
alter table eh.tracker_links
  add column owner_seen_at timestamptz,
  add column owner_seen_by bigint references eh.users(id),
  add column owner_connected boolean not null default false,
  add constraint owner_receipt check ((owner_seen_at is null)=(owner_seen_by is null)),
  add constraint owner_connected_valid check(not owner_connected or
    (stage='connected' and owner_seen_by is not null and reviewer=owner_seen_by));
create index tracker_owner_witness on eh.tracker_links(owner_seen_by) where owner_seen_by is not null;

alter function public.eh_api(bigint,text,jsonb) set schema eh;
alter function eh.eh_api(bigint,text,jsonb) rename to before_owner_review;
revoke all on function eh.before_owner_review(bigint,text,jsonb) from public,anon,authenticated,service_role;

create function public.eh_api(actor bigint,op text,p jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,eh,pg_temp as $$
declare
 data jsonb; a eh.tracker_links%rowtype; entry_id integer; unavailable boolean;
begin
 if op in ('owner_received','owner_connect','verify','state') then
   select friend_health in ('setup','wrong','auth','error','limited') or friend_seen is null
          or friend_seen<now()-interval '150 seconds' into unavailable from observer where singleton;
 end if;
 if op in ('owner_received','owner_connect') then
   perform 1 from users where id=actor and role='owner' and not blocked and roblox is not null for update;
   if not found then raise exception 'Только владелец';end if;
   if unavailable is not true then raise exception 'Используйте проверку Roblox';end if;
   entry_id:=(p->>'id')::int;
   select * into a from tracker_links where id=entry_id and stage in ('waiting','review')
     and uid<>actor and created>now()-interval '48 hours' for update;
   if not found then raise exception 'Заявка недоступна или срок истёк';end if;
   if p->>'note' is distinct from a.rid::text then raise exception 'Сверьте ID в адресе профиля Roblox';end if;
   perform 1 from users where id=a.uid and roblox is null and not blocked for update;
   if not found then raise exception 'Привязка недоступна';end if;
   -- Keep human confirmation separate from the automated seen, checked and relation values.
   if op='owner_received' then
     if a.owner_seen_at is not null then raise exception 'Запрос уже отмечен';end if;
     update tracker_links set owner_seen_at=now(),owner_seen_by=actor where id=entry_id;
     insert into jobs(uid,msg) values(a.uid,'Владелец увидел запрос в друзья от '||a.nick||'. Осталось подтвердить дружбу.');
   else
     if a.owner_seen_at is null or a.owner_seen_by is distinct from actor then
        raise exception 'Сначала проверьте входящий запрос на аккаунте трекера';end if;
     update users set roblox=a.rid,nick=a.nick,avatar=a.avatar where id=a.uid and roblox is null and not blocked;
     if not found then raise exception 'Привязка недоступна';end if;
     update tracker_links set stage='connected',owner_connected=true,reviewer=actor,decided=now() where id=entry_id;
     insert into jobs(uid,msg) values(a.uid,'Аккаунт '||a.nick||' подключён владельцем. Статус учёта игры доступен в разделе «Смены».');
   end if;
   insert into audit(actor,action,data) values(actor,op,jsonb_build_object(
     'id',a.id,'target',a.uid,'roblox',a.rid,'nick',a.nick,'tracker',12214958913));
   return '{"ok":true}'::jsonb;
 end if;
 data:=eh.before_owner_review(actor,op,p);
 if op='verify' and unavailable then
   select * into strict a from tracker_links where id=(data->>'id')::int and uid=actor;
   insert into jobs(uid,msg) select id,'Проверен код Roblox · '||a.nick||' · ID '||a.rid||
    '. Проверьте входящие заявки трекера в Roblox. Управление → Автоучёт'
    from users where role='owner' and not blocked and roblox is not null and id<>actor;
 elsif op='state' and data#>>'{me,role}'='owner' then
   data:=data||jsonb_build_object('ownerReview',coalesce(unavailable,false),'links',coalesce(
    (select jsonb_agg(x.item||jsonb_build_object('ownerSeen',l.owner_seen_at) order by x.ord)
    from jsonb_array_elements(data->'links') with ordinality as x(item,ord)
    join tracker_links l on l.id=(x.item->>'id')::integer),'[]'::jsonb));
 elsif op='state' and data->>'verify'='true' and data#>>'{link,id}' is not null then
   data:=jsonb_set(data,'{link,ownerSeen}',coalesce((select to_jsonb(owner_seen_at) from tracker_links
      where uid=actor and id=(data#>>'{link,id}')::int),'null'::jsonb));
 end if;
 return data;
end$$;
revoke all on function public.eh_api(bigint,text,jsonb) from public,anon,authenticated;
grant execute on function public.eh_api(bigint,text,jsonb) to service_role;
commit;
