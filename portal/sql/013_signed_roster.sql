begin;
alter table eh.observer add column roster_stamp bigint;
-- Only the trusted worker can submit verified snapshots. Never impersonate the Roblox observer.
create function public.eh_roster_sample(p jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,eh,pg_temp as $$
declare
 o observer%rowtype;
 ts bigint:=(p->>'stamp')::bigint;
 signals jsonb;
 result jsonb;
begin
 select * into strict o from observer where singleton for update;
 if ts is null or ts<=coalesce(o.roster_stamp,0)
    or extract(epoch from clock_timestamp())-ts not between -5 and 25
    or coalesce(p->>'instance','') !~ '^[a-f0-9]{64}$'
    or jsonb_typeof(p->'present') is distinct from 'array'
    or exists(select from jsonb_array_elements(p->'present') t(x)
      where jsonb_typeof(x)<>'number' or not ((x::text)::bigint=any(o.roster)))
 then raise exception 'Недействительная отметка сервера'; end if;
 select coalesce(jsonb_object_agg(id::text,
    case when (p->'present') @> jsonb_build_array(id)
      then jsonb_build_object('state','hamburg','instance',p->>'instance')
      else jsonb_build_object('state','away') end),'{}'::jsonb)
 into signals from unnest(o.roster) t(id);
 result:=eh.monitor('sample',jsonb_build_object('device',o.device,'nonce',p->>'nonce','health','ok','signals',signals));
 update observer set account=null,roster_stamp=ts where singleton;
 return result;
end$$;
revoke all on function public.eh_roster_sample(jsonb) from public,anon,authenticated;
grant execute on function public.eh_roster_sample(jsonb) to service_role;
commit;
