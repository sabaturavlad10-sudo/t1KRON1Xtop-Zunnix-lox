begin;
set local search_path=pg_catalog,eh,pg_temp;
-- A membership is granted by a reviewed form or an authorised staff appointment.
-- Never use a faction, Roblox identity or eligibility supplied by the applicant.
create function eh.member_unit(person bigint) returns integer language sql stable
set search_path=pg_catalog,eh,pg_temp as $$
 select f.id from eh.users u join eh.factions f on f.id=u.faction
 where u.id=person and not u.blocked and u.roblox is not null and f.active
$$;
revoke all on function eh.member_unit(bigint) from public,anon,authenticated,service_role;

-- Preserve existing idempotency, ledger and approval locks. Abort on schema drift.
do $patch$
declare src text; pair text[];
begin
 src:=pg_get_functiondef('eh.core(bigint,text,jsonb)'::regprocedure);
 foreach pair slice 1 in array array[
 [$a$where a.status='approved' and not exists(select from awards$a$,
  $b$where a.status='approved' and eh.member_unit(a.uid) is not null and not exists(select from awards$b$],
 [$a$insert into awards values(part.id,part.c,part.seconds);$a$,
  $b$perform 1 from users where id=part.uid for update;
     if eh.member_unit(part.uid) is null then continue;end if;
     insert into awards values(part.id,part.c,part.seconds);$b$],
 [$a$if op in ('stop','report') and$a$,
  $b$if op in ('report','withdraw') and eh.member_unit(actor) is null then
        raise exception 'Нужны подтверждённый профиль и зачисление во фракцию';
     end if;
     if op in ('stop','report') and$b$],
 [$a$perform 1 from users where id=w.uid for update;$a$,
  $b$perform 1 from users where id=w.uid for update;
     if decision in ('approved','paid') and eh.member_unit(w.uid) is null then
       raise exception 'Выплата приостановлена до зачисления сотрудника';
     end if;$b$],
 [$a$if not admin then raise exception 'Нет прав на премию';end if;$a$,
  $b$perform 1 from users where id=target for update;
     if eh.member_unit(target) is distinct from r.faction then
       raise exception 'Сотрудник больше не состоит в этой фракции';
     end if;
     if not admin and (u.role<>'leader' or eh.member_unit(actor) is distinct from r.faction or
       n>round(r.minutes::numeric*(select rate from factions where id=r.faction)/60)) then
       raise exception 'Для этой премии требуется решение администрации';
     end if;$b$],
 [$a$perform credit(target,n,note,'manual:'$a$,
  $b$perform 1 from users where id=target for update;
     if n>0 and eh.member_unit(target) is null then raise exception 'Сотрудник не зачислен';end if;
     perform credit(target,n,note,'manual:'$b$]
 ] loop
   if strpos(src,pair[1])=0 then raise exception 'Unexpected payroll definition: %',pair[1];end if;
   src:=replace(src,pair[1],pair[2]);
 end loop;
 execute src;
 src:=pg_get_functiondef('eh.legacy_rp(bigint,text,jsonb)'::regprocedure);
 if strpos(src,'insert into rewards values(actor,today,i);')=0 then raise exception 'Unexpected rewards definition';end if;
 execute replace(src,'insert into rewards values(actor,today,i);',$b$
   if eh.member_unit(actor) is null then raise exception 'Сначала вступите во фракцию';end if;
   insert into rewards values(actor,today,i);$b$);
end$patch$;
revoke all on function eh.legacy_rp(bigint,text,jsonb),eh.core(bigint,text,jsonb) from public,anon,authenticated,service_role;

-- Expose the same eligibility for the UI and uploads. The RPC rechecks on mutation.
alter function public.eh_api(bigint,text,jsonb) set schema eh;
alter function eh.eh_api(bigint,text,jsonb) rename to before_member_access;
revoke all on function eh.before_member_access(bigint,text,jsonb) from public,anon,authenticated,service_role;
create function public.eh_api(actor bigint,op text,p jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,eh,pg_temp as $$
declare data jsonb; form_id int; applicant bigint;
begin
 if op='apply' and (not exists(select from users where id=actor and roblox is not null and not blocked)
   or p ?| array['uid','target','faction','role','nick','roblox','status']) then
   raise exception 'Проверьте привязку Roblox и поля анкеты';
 end if;
 if op='decide' and p->>'decision'='approved' then
   form_id:=(p->>'id')::int;
   select uid into applicant from forms where id=form_id and status='pending';
   if applicant is not null and not exists(select from users where id=applicant and roblox is not null and not blocked)
     then raise exception 'Профиль кандидата недоступен';end if;
 end if;
 data:=eh.before_member_access(actor,op,p);
 if op='state' and data#>>'{me,id}' is not null then
   data:=jsonb_set(data,'{me,member}',to_jsonb(eh.member_unit(actor) is not null));
   if jsonb_typeof(data->'pending')='array' then
     data:=jsonb_set(data,'{pending}',coalesce((select jsonb_agg(x||jsonb_build_object('roblox',u.roblox) order by ord)
       from jsonb_array_elements(data->'pending') with ordinality as a(x,ord)
       join forms b on b.id=(x->>'id')::int join users u on u.id=b.uid),'[]'::jsonb));
   end if;
 end if;
 return data;
end$$;
revoke all on function public.eh_api(bigint,text,jsonb) from public,anon,authenticated;
grant execute on function public.eh_api(bigint,text,jsonb) to service_role;
commit;
