begin;
set local search_path=eh,pg_catalog;
alter table factions add column ranks text[] not null default array['Стажёр','Специалист','Старший специалист','Руководитель'];
update factions set ranks=case name
 when 'СБУ' then array['Курсант','Лейтенант','Майор','Полковник']
 when 'НПУ' then array['Кадет','Сержант','Инспектор','Комиссар']
 when 'ДБР' then array['Стажёр','Следователь','Старший следователь','Директор']
 when 'ДСНС' then array['Курсант','Спасатель','Командир отделения','Начальник части']
 when 'СУД' then array['Секретарь','Помощник судьи','Судья','Председатель']
 when 'АДВОКАТ' then array['Стажёр','Адвокат','Старший адвокат','Председатель коллегии']
 when 'ПРОКУРАТУРА' then array['Стажёр','Прокурор','Старший прокурор','Генеральный прокурор']
 else ranks end;
alter table personnel add column joined timestamptz not null default now();
alter table jobs add column posted timestamptz default now();
alter table treasury add column festive boolean not null default false;
alter table shifts add column automatic boolean not null default false,add column festive boolean not null default false, add column absent_since timestamptz;
create index on presence(shift,id desc);
create table tracking(uid bigint primary key references users, enabled boolean default false, ready boolean default true, checked timestamptz, signal text);
create table forms(id serial primary key,uid bigint not null references users,faction int not null references factions,kind text not null check(kind in ('join','leave')),age int,experience text,reason text not null,contact text,first_day date,last_day date,status text default 'pending',reply text,created timestamptz default now());
create unique index pending_form on forms(uid,kind) where status='pending';
create table sanctions(id serial primary key, uid bigint not null references users, manager bigint references users,kind text not null,note text not null,created timestamptz default now());
create table rewards(uid bigint references users,day date,task int,primary key(uid,day,task));
create table snapshots(day date primary key, contents jsonb not null);
do $$ declare t text;begin
 foreach t in array array['tracking','forms','sanctions','rewards','snapshots'] loop
 execute format('alter table eh.%I enable row level security',t);
 execute format('revoke all on eh.%I from public,anon,authenticated,service_role',t);
 execute format('create policy closed on eh.%I as restrictive for all to anon,authenticated using(false) with check(false)',t);
 end loop;
end$$;
create function eh.snapshot_daily() returns void language plpgsql set search_path=pg_catalog,eh,pg_temp as $$
begin
 if exists(select from snapshots where day=current_date) then return;end if;
 insert into snapshots select current_date,jsonb_build_object(
 'users',(select jsonb_agg(u) from users u),'factions',(select jsonb_agg(f) from factions f),
 'personnel',(select jsonb_agg(to_jsonb(p)-'token') from personnel p),
 'treasury',(select to_jsonb(t) from treasury t),'withdrawals',(select jsonb_agg(w) from withdrawals w),
 'shifts',(select jsonb_agg(to_jsonb(s)-'proof') from shifts s where started>=now()-interval '16 days'),
 'awards',(select jsonb_agg(a) from awards a join shifts s on s.id=a.shift where s.started>=now()-interval '16 days'))
 on conflict do nothing;
 delete from snapshots where day<current_date-6;
 update forms set age=null,contact=null,experience=null,reason='Архив' where status<>'pending' and created<now()-interval '30 days' and reason<>'Архив';
end$$;
create function eh.shift_rules() returns trigger language plpgsql set search_path=pg_catalog,eh,pg_temp as $$
begin
 if tg_op='INSERT' then
 if exists(select from forms where uid=new.uid and faction=new.faction and kind='leave' and status='approved' and (now() at time zone 'Europe/Kyiv')::date between first_day and last_day) then raise exception 'Сейчас у вас отпуск';end if;
 select festive into new.festive from treasury;
 if new.festive then new.rate:=round(new.rate*1.5);end if;
 elsif old.status='evidence' then new.ended:=old.ended;
 elsif old.status='active' and new.status<>'active' then
 update tracking set ready=false where uid=new.uid;
 end if;
 return new;
end$$;
create trigger shift_rules before insert or update of status on shifts for each row execute function eh.shift_rules();
create function eh.membership() returns trigger language plpgsql set search_path=pg_catalog,eh,pg_temp as $$
begin
 if new.faction is distinct from old.faction or new.blocked then
 update tracking set enabled=false,ready=true where uid=new.id;
 update personnel set joined=now() where uid=new.id;
 update forms set status='rejected',reply='Изменилось назначение' where uid=new.id and status='pending';
 if found then insert into jobs(uid,msg) values(new.id,'Заявка закрыта в связи с изменением назначения.');end if;
 end if;
 return new;
end$$;
create trigger membership after update of faction,blocked on users for each row execute function eh.membership();

create function eh.ranking(viewer bigint, since_ts timestamptz) returns jsonb language sql stable set search_path=pg_catalog,eh,pg_temp as $$
with totals as (
select uid, floor(sum(extract(epoch from ended-started))) lifetime,
 floor(sum(greatest(0,extract(epoch from ended-greatest(started,since_ts))))) seconds,
 bool_or(extract(hour from started at time zone 'Europe/Kyiv')<6) night
 from shifts where status='approved' group by uid
), ranked as (
select u.id,u.nick,u.avatar,f.name faction,e.position,coalesce(t.seconds,0) seconds,coalesce(t.lifetime,0) lifetime,
 u.balance amount,row_number() over(order by coalesce(t.seconds,0) desc,u.id) hours_rank,
 row_number() over(order by u.balance desc,u.id) money_rank,
 array_remove(array[case when t.night then '🦉 Ночная сова' end,case when t.lifetime>=36000 then '⚒ Трудоголик 10ч' end,case when u.balance>=1500000 then '💎 Богатей' end,case when e.joined<=now()-interval '30 days' then '🎖 Ветеран фракции' end],null) badges
 from users u left join personnel e on u.id=e.uid left join factions f on f.id=u.faction left join totals t on t.uid=u.id
 where u.roblox is not null and not u.blocked
)
select jsonb_build_object('hours',jsonb_agg(to_jsonb(r)-'id'-'amount'-'money_rank' order by hours_rank) filter(where hours_rank<=10),
'money',jsonb_agg(to_jsonb(r)-'id' order by money_rank) filter(where money_rank<=10),
'mine',max((to_jsonb(r)-'id')::text) filter(where id=viewer)::jsonb) from ranked r
$$;

alter function public.eh_api(bigint,text,jsonb) set schema eh;
alter function eh.eh_api(bigint,text,jsonb) rename to winter;
revoke all on function eh.winter(bigint,text,jsonb) from public,anon,authenticated,service_role;
create function public.eh_api(actor bigint,op text,p jsonb) returns jsonb language plpgsql security definer set search_path=pg_catalog,eh,pg_temp as $$
declare
 u users%rowtype; v users%rowtype; a forms%rowtype; fac factions%rowtype; s shifts%rowtype; tr tracking%rowtype;
 i int:=(p->>'id')::int; dest bigint:=(p->>'target')::bigint; body text:=trim(p->>'note'); choice text:=p->>'decision';
 since_ts timestamptz; today date:=(now() at time zone 'Europe/Kyiv')::date; data jsonb; team boolean; n int; done boolean; reported boolean;
begin
 if actor=0 then
 if op='tick' then
 data:=eh.winter(actor,op,p);
 begin perform eh.snapshot_daily();exception when others then raise warning 'Snapshot failed';end;
 return data||jsonb_build_object('watch',(select jsonb_agg(q) from (select t.uid,b.roblox from tracking t join users b on b.id=t.uid where t.enabled and b.faction is not null and not b.blocked and not exists(select from forms where uid=b.id and kind='leave' and faction=b.faction and status='approved' and today between first_day and last_day) order by t.checked nulls first limit 50)q));
 elsif op='observe' then
 select * into v from users where id=dest and faction is not null and not blocked for update;
 if not found then return '{}';end if;
 select * into tr from tracking where uid=dest and enabled for update;
 if not found then return '{}';end if;
 update tracking set checked=now(),signal=body where uid=dest;
 select * into s from shifts where uid=dest and status='active' for update;
 if body='hamburg' then
 if s.id is null and tr.ready and not exists(select from shifts where uid=dest and status='evidence') then
 insert into shifts(uid,faction,rate,automatic) select dest,id,rate,true from factions where id=v.faction and active returning * into s;
 if found then insert into jobs(uid,msg) values(dest,'Emergency Hamburg · смена начата автоматически. При завершении приложите доказательство.');end if;
 elsif s.automatic then update shifts set absent_since=null where id=s.id;end if;
 elsif body in ('offline','online','other') then
 if s.id is null then update tracking set ready=true where uid=dest;
 elsif s.automatic then
 if s.absent_since is null then update shifts set absent_since=now() where id=s.id;
 elsif s.absent_since<=now()-interval '18 seconds' then
 update shifts set status='evidence',ended=least(s.absent_since,started+interval '12 hours') where id=s.id;
 update tracking set ready=true where uid=dest;
 insert into jobs(uid,msg) values(dest,'Смена остановлена. Прикрепите доказательство в разделе «Смены».');
 end if;
 end if;
 elsif s.automatic then update shifts set absent_since=null where id=s.id;end if;
 return '{}';
 end if;
 return eh.winter(actor,op,p);
 end if;
 select epoch+floor(extract(epoch from now()-epoch)/691200)*interval '192 hours' into since_ts from treasury;
 if op='state' then
 data:=eh.winter(actor,op,p);
 if data->'me' is null then return data;end if;
 end if;
 if op not in ('state','rank','apply','vacation','decide','festive','track','rankup','warn','ban','unban','claim') then
 if op='faction' and choice='archive' and exists(select from forms where faction=i and status='pending') then raise exception 'Сначала рассмотрите заявки';end if;
 return eh.winter(actor,op,p);
 end if;
 if op not in ('state','rank') then perform 1 from users where id=actor for update;end if;
 select * into strict u from users where id=actor and not blocked and roblox is not null;
 if op='rank' then return eh.ranking(actor,since_ts);end if;
 team:=u.role in ('owner','leader');
 select exists(select from shifts where uid=actor and status='approved' and ended>=today::timestamp at time zone 'Europe/Kyiv' and ended-started>=interval '30 minutes'),
 exists(select from reports where uid=actor and status='approved' and ts>=today::timestamp at time zone 'Europe/Kyiv') into done,reported;
 if op<>'state' then
 insert into requests values(actor,(p->>'key')::uuid) on conflict do nothing;
 if not found then return '{}';end if;
 if op in ('apply','vacation') then
 select * into strict fac from factions where id=i and active for share;
 if coalesce(length(body),0) not between 5 and 800 then raise exception 'Укажите причину от 5 до 800 символов';end if;
 if op='apply' then
 if u.faction is not null then raise exception 'Для перевода обратитесь к руководителю'; end if;
 if coalesce((p->>'age')::int,0) not between 1 and 100 or coalesce(length(trim(p->>'experience')),0) not between 2 and 600 or coalesce(p->>'contact','') !~ '^https://(t[.]me/[A-Za-z0-9_]{5,32}|discord[.]com/users/[0-9]{15,22})$' then raise exception 'Проверьте возраст, опыт и ссылку на профиль';end if;
 insert into forms(uid,faction,kind,reason,age,contact,experience) values(actor,i,'join',body,(p->>'age')::int,p->>'contact',p->>'experience');
 else
 if u.faction is distinct from i or (p->>'first_day')::date<today or (p->>'last_day')::date<(p->>'first_day')::date or (p->>'last_day')::date-(p->>'first_day')::date>30 or p->>'first_day' is null or p->>'last_day' is null then raise exception 'Проверьте даты отпуска (до 31 дня)';end if;
 insert into forms(uid,faction,kind,reason,first_day,last_day) values(actor,i,'leave',body,(p->>'first_day')::date,(p->>'last_day')::date);
 end if;
 insert into jobs(uid,msg) values(actor,fac.name||' · заявка на проверке');
 elsif op='decide' and team and choice in ('approved','rejected') then
 select * into strict a from forms where id=i and status='pending' and uid<>actor and (u.role='owner' or faction=u.faction) for update;
 dest:=a.uid;
 select * into strict v from users where id=dest and not blocked for update;
 select * into strict fac from factions where id=a.faction and active for share;
 update forms set status=choice,reply=left(body,500) where id=i;
 if choice='approved' then
 if exists(select from shifts where uid=dest and status='active') then raise exception 'Сначала завершите смену';end if;
 if a.kind='join' then
 if v.faction is not null then raise exception 'Сотрудник уже назначен';end if;
 update users set faction=fac.id where id=dest;
 insert into personnel(uid,position) values(dest,fac.ranks[1]);
 elsif v.faction is distinct from fac.id or a.last_day<today then raise exception 'Проверьте фракцию и даты';end if;
 end if;
 insert into jobs(uid,msg) values(dest,fac.name||case when a.kind='join' then ' · вступление' else ' · отпуск' end||case when choice='approved' then ' одобрено' else ' отклонено' end||' '||coalesce(left(body,500),''));
 elsif op='track' and u.faction is not null and choice in ('approved','rejected') then
 insert into tracking(uid,enabled) values(actor,choice='approved') on conflict(uid) do update set enabled=excluded.enabled,ready=true;
 elsif op='festive' and u.role='owner' and choice in ('approved','rejected') then
 update treasury set festive=choice='approved';
 elsif op='claim' and ((i=1 and done) or (i=2 and reported)) then
 insert into rewards values(actor,today,i);
 perform credit(actor,5000,'Ежедневное задание','daily:'||actor||':'||today||':'||i);
 elsif op in ('rankup','warn','ban','unban') and team and dest<>actor then
 select * into strict v from users where id=dest and role<>'owner' and (u.role='owner' or (faction=u.faction and role='player' and not blocked)) for update;
 if op='rankup' and v.faction is not null and not v.blocked then
 select * into strict fac from factions where id=v.faction;
 if i is null or i not between 1 and cardinality(fac.ranks) then raise exception 'Проверьте звание';end if;
 update personnel set position=fac.ranks[i],issued=now(),token=gen_random_uuid() where uid=dest;
 body:='Новое звание · '||fac.ranks[i];
 elsif op='warn' and coalesce(length(body),0) between 3 and 500 then body:='Выговор · '||body;
 elsif op in ('ban','unban') and u.role='owner' then
 if op='ban' and (coalesce(length(body),0)<3 or exists(select from shifts where uid=dest and status='active') or exists(select from withdrawals where operator=dest and status='approved')) then raise exception 'Укажите причину, завершите смену и выплаты';end if;
 update users set blocked=op='ban',role=case when op='ban' then 'player' else role end where id=dest;
 update personnel set token=gen_random_uuid() where uid=dest;
 body:=case when op='ban' then 'Доступ закрыт · '||left(body,500) else 'Доступ восстановлен' end;
 else raise exception 'Нет доступа или не указана причина';end if;
 insert into sanctions(uid,manager,kind,note) values(dest,actor,op,body);
 insert into jobs(uid,msg) values(dest,body);
 else raise exception 'Операция недоступна';end if;
 insert into audit(actor,action,data) values(actor,op,jsonb_build_object('record',i,'target',dest,'decision',choice));
 return '{}';
 end if;
 data:=(data-'top')||jsonb_build_object(
 'ranking',eh.ranking(actor,since_ts),'since',since_ts,'today',today,
 'festive',(select festive from treasury),
 'tracking',(select to_jsonb(t)-'uid' from tracking t where uid=actor),
 'factions',(select jsonb_agg(to_jsonb(f)||jsonb_build_object('total',(select count(*) from users where faction=f.id and not blocked and roblox is not null),'online',(select count(*) from shifts where status='active' and faction=f.id)) order by f.id) from factions f where active),
 'shifts',(select jsonb_agg(to_jsonb(z)||jsonb_build_object('name',f.name,'signal',(select result from presence where shift=z.id order by id desc limit 1)) order by z.id desc) from shifts z join factions f on f.id=z.faction where z.uid=actor and (z.ended is null or z.ended>since_ts or z.status='evidence')),
 'applications',(select jsonb_agg(q) from (select id,kind,faction,status,reply,first_day,last_day from forms where uid=actor order by id desc limit 30)q),
 'notices',(select jsonb_agg(q) from (select id,posted,msg from jobs where uid=actor and prompt is null order by id desc limit 30)q),
 'tasks',jsonb_build_array(done,reported),'claimed',(select jsonb_agg(task) from rewards where uid=actor and day=today));
 if team then
 data:=data||jsonb_build_object(
 'pending',(select jsonb_agg((to_jsonb(b)-'uid')||jsonb_build_object('nick',m.nick,'self',m.id=actor) order by b.created) from forms b join users m on m.id=b.uid where b.status='pending' and not m.blocked and (u.role='owner' or u.faction=b.faction)),
 'roster',(select jsonb_agg(jsonb_build_object('id',m.id,'nick',m.nick,'faction',m.faction,'blocked',m.blocked,'position',e.position,
 'warnings',(select jsonb_agg(note order by created desc) from sanctions where uid=m.id and kind='warn'),
 'trend',(select jsonb_agg((select coalesce(sum(floor(extract(epoch from least(ended,since_ts+(g+1)*interval '24 hours')-greatest(started,since_ts+g*interval '24 hours')))),0) from shifts z where z.uid=m.id and status='approved' and ended>since_ts+g*interval '24 hours' and started<since_ts+(g+1)*interval '24 hours' and (u.role='owner' or z.faction=u.faction)) order by g) from generate_series(0,7) g)
 ) order by m.nick) from users m left join personnel e on e.uid=m.id where m.id<>actor and m.roblox is not null and m.role<>'owner' and (u.role='owner' or (m.role='player' and m.faction=u.faction and not m.blocked))));
 end if;
 return data;
end$$;
revoke all on all functions in schema eh from public,anon,authenticated,service_role;
revoke all on function public.eh_api(bigint,text,jsonb) from public,anon,authenticated;
grant execute on function public.eh_api(bigint,text,jsonb) to service_role;
select eh.snapshot_daily();
commit;
