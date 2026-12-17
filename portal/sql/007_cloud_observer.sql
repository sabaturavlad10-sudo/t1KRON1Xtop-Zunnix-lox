begin;
set local search_path=eh,pg_catalog;
-- The service-role RPC is the only writer. The internal marker never leaves PostgreSQL.
update observer set pairing=null,expires=null,nonce=null,issued=null,roster='{}',last_seen=null,
  health='setup',device=gen_random_uuid()::text;
alter table observer add column account bigint;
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
    update observer set health=p->>'health',account=null,last_seen=now(),nonce=null;
    update shifts set ended=checked,status='approved' where automatic and status='active';
    return '{"ok":true}';
  end if;
  if coalesce((p->>'account')::bigint,0)<=0 then raise exception 'Нет подтверждения аккаунта';end if;
  data:=eh.monitor('sample',p||jsonb_build_object('device',o.device));
  update observer set account=(p->>'account')::bigint;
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
revoke all on all functions in schema eh from public,anon,authenticated,service_role;
revoke all on function public.eh_api(bigint,text,jsonb) from public,anon,authenticated;
grant execute on function public.eh_api(bigint,text,jsonb) to service_role;
commit;
