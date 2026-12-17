-- Target the singleton explicitly for PostgREST safe updates.
create or replace function eh.monitor(op text,p jsonb) returns jsonb language plpgsql set search_path=pg_catalog,eh,pg_temp as $$
declare
 o observer%rowtype; a record; s shifts%rowtype; flag text; session_key text;
 moment timestamptz:=date_trunc('second',now()); health_in text:=p->>'health';
begin
 select * into strict o from observer for update;
 if op='enroll' then
  if o.pairing is null or o.pairing is distinct from p->>'pairing' or o.expires<=now() or coalesce(p->>'device','') !~ '^[a-f0-9]{64}$' then raise exception 'Код неверный или устарел';end if;
  update observer set pairing=null,expires=null,device=p->>'device',nonce=null,last_seen=null,health='waiting',roster='{}' where singleton;
  return '{"ok":true}';
 end if;
 if o.device is null or o.device is distinct from p->>'device' then raise exception 'Наблюдатель отключён';end if;
 if op='roster' then
  if o.issued>now()-interval '4 seconds' then raise exception 'Слишком частый запрос';end if;
  update observer set nonce=gen_random_uuid(),issued=now(),roster=coalesce((select array_agg(u.roblox order by t.checked nulls first,u.id) from
    (select b.id,b.roblox from users b join factions f on f.id=b.faction and f.active left join tracking tr on tr.uid=b.id
     where not b.blocked and b.roblox is not null and not exists(select from forms v where v.uid=b.id and v.faction=b.faction and v.kind='leave' and v.status='approved' and (now() at time zone 'Europe/Kyiv')::date between v.first_day and v.last_day)
     order by tr.checked nulls first,b.id limit 250) u left join tracking t on t.uid=u.id),'{}')
   where singleton returning * into o;
  return jsonb_build_object('ids',o.roster,'nonce',o.nonce);
 end if;
 if op<>'sample' or o.nonce is null or o.nonce is distinct from (p->>'nonce')::uuid or o.issued<now()-interval '45 seconds' then raise exception 'Пакет устарел';end if;
 if health_in is null or health_in not in ('ok','auth','error','limited') then raise exception 'Неверный статус';end if;
 update observer set last_seen=now(),health=health_in,nonce=null where singleton;
 perform eh.expire_sessions();
 for a in select b.id,b.roblox,b.faction,f.rate from users b join factions f on f.id=b.faction and f.active
  where b.roblox=any(o.roster) and not b.blocked and not exists(select from forms v where v.uid=b.id and v.faction=b.faction and v.kind='leave' and v.status='approved' and (now() at time zone 'Europe/Kyiv')::date between v.first_day and v.last_day)
  order by b.id for update of b loop
   flag:=case when health_in='ok' then coalesce(p->'signals'->(a.roblox::text)->>'state','unknown') else 'unknown' end;
   if flag not in ('hamburg','away','hidden','unknown') then raise exception 'Неверный сигнал';end if;
   session_key:=p->'signals'->(a.roblox::text)->>'instance';
   insert into tracking(uid,enabled,checked,signal) values(a.id,true,moment,flag)
    on conflict(uid) do update set checked=moment,signal=excluded.signal,enabled=true;
   select * into s from shifts where uid=a.id and automatic and status='active' for update;
   if flag='hamburg' then
    if s.id is not null and s.instance_hash is not null and session_key is not null and s.instance_hash<>session_key then
     update shifts set ended=moment,status='approved' where id=s.id;
     s.id:=null;
    end if;
    if s.id is null then
     insert into shifts(uid,faction,rate,started,checked,automatic,warned,instance_hash)
      values(a.id,a.faction,a.rate,moment,moment,true,true,session_key);
    else
     update shifts set checked=moment,instance_hash=coalesce(session_key,instance_hash) where id=s.id;
    end if;
   elsif s.id is not null and flag='away' then
    update shifts set ended=moment,status='approved' where id=s.id;
   elsif s.id is not null then
    -- Never pay the gap after an API error or loss of visibility.
    update shifts set ended=checked,status='approved' where id=s.id;
   end if;
 end loop;
 return '{"ok":true}';
end$$;
create or replace function public.eh_api(actor bigint,op text,p jsonb) returns jsonb language plpgsql security definer set search_path=pg_catalog,eh,pg_temp as $$
declare
 data jsonb; since_ts timestamptz; health_code text; o observer%rowtype; t tracking%rowtype;
begin
 if op in ('start','stop','track','observe','presence','confirm_activity') then raise exception 'Смены регистрируются автоматически';end if;

 if op in ('roster','sample','enroll','pair_device','revoke_device') then raise exception 'Используется облачный учёт'; end if;
 if op in ('cloud_roster','cloud_sample','cloud_status') then
  if actor is distinct from 0 then raise exception 'Нет доступа'; end if;
  select * into strict o from observer for update;
  if op='cloud_roster' then return eh.monitor('roster',jsonb_build_object('device',o.device));end if;
  if op='cloud_status' then
    if coalesce(p->>'health','') not in ('setup','wrong','auth','error','limited') then raise exception 'Неизвестный статус';end if;
    update observer set health=p->>'health',account=null,last_seen=now(),nonce=null where singleton;
    update shifts set ended=checked,status='approved' where automatic and status='active';
    return '{"ok":true}';
  end if;
  if coalesce((p->>'account')::bigint,0)<=0 then raise exception 'Нет подтверждения аккаунта';end if;
  data:=eh.monitor('sample',p||jsonb_build_object('device',o.device));
  update observer set account=(p->>'account')::bigint where singleton;
  return data;
 end if;
 if actor=0 and op='tick' then
  perform eh.expire_sessions();
  perform eh.snapshot_daily();
  return eh.core(0,'tick',p)-'online';
 end if;
 data:=eh.legacy_rp(actor,op,p);
 if op<>'state' or data->'me' is null then return data;end if;
 since_ts:=(data->>'since')::timestamptz;
 select * into o from observer;
 select * into t from tracking where uid=actor;
 health_code:=case when o.health='setup' then 'setup'
   when o.last_seen is null then 'waiting'
   when o.health in ('auth','wrong','limited') then o.health when o.last_seen<now()-interval '85 seconds' then 'disconnected'
   when o.health<>'ok' then o.health
   when data#>>'{me,faction}' is null then 'unassigned'
   when exists(select from forms where uid=actor and faction=(data#>>'{me,faction}')::int and kind='leave' and status='approved' and (now() at time zone 'Europe/Kyiv')::date between first_day and last_day) then 'vacation'
   when t.checked is null or t.checked<now()-interval '85 seconds' then 'waiting'
   else coalesce(t.signal,'unknown') end;
 return (data-'tracking'-'prompt')||jsonb_build_object(
   'monitor',jsonb_build_object('status',health_code,'mode','cloud','health',case when o.health='ok' and o.last_seen<now()-interval '85 seconds' then 'disconnected' else o.health end,'account',case when data#>>'{me,role}'='owner' then o.account end,'last',o.last_seen,'checked',t.checked),
   'forecast',(select coalesce(sum(round(floor(extract(epoch from eh.session_end(z)-greatest(started,since_ts)))*rate::numeric/3600)),0)
       from shifts z where uid=actor and (status='approved' or (automatic and status='active')) and eh.session_end(z)>since_ts),
   'shifts',(select coalesce(jsonb_agg(jsonb_build_object('id',z.id,'name',f.name,'started',z.started,'ended',z.ended,'checked',z.checked,'status',z.status,'festive',z.festive,'automatic',z.automatic,'rate',z.rate,'note',z.note,
     'seconds',x.seconds,'earned',case when z.status in ('active','approved') then round(x.seconds*z.rate::numeric/3600) else 0 end) order by z.started desc),'[]')
     from shifts z join factions f on f.id=z.faction cross join lateral (select greatest(0,floor(extract(epoch from eh.session_end(z)-greatest(z.started,since_ts)))) seconds)x
     where z.uid=actor and (z.status='active' or z.ended>since_ts)));
end$$;
