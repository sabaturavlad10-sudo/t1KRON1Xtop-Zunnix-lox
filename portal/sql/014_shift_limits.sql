begin;
-- The legacy "warned" flag suppresses manual evidence prompts. Automatic
-- warnings use a separate job key so concurrent samples cannot enqueue twice.
alter table eh.jobs add column limit_shift integer references eh.shifts(id);
create unique index jobs_limit_shift on eh.jobs(limit_shift) where limit_shift is not null;
create or replace function eh.expire_sessions() returns void language plpgsql
set search_path=pg_catalog,eh,pg_temp as $$
declare ended_shift record;
begin
 for ended_shift in
   update shifts set ended=least(coalesce(checked,started),started+interval '12 hours'),
     status='approved',
     note=coalesce(note,case when started<=now()-interval '12 hours'
       then 'Достигнут лимит смены 12 ч.'
       else 'Связь прервалась. Учтено время до последней отметки.' end)
   where automatic and status='active' and
     (checked is null or checked<now()-interval '85 seconds' or started<=now()-interval '12 hours')
   returning uid,started
 loop
   if ended_shift.started<=now()-interval '12 hours' then
     update tracking set require_exit=true,signal='rest' where uid=ended_shift.uid;
     insert into jobs(uid,msg) values(ended_shift.uid,'Достигнут лимит 12 часов. Выйдите из игры и дождитесь отметки о выходе перед новой сменой.');
   end if;
 end loop;

 -- A delayed delivery must not warn about a shift that already ended.
 update jobs j set sent=true from shifts s
 where j.limit_shift=s.id and not j.sent and s.status<>'active';
 insert into jobs(uid,msg,limit_shift)
 select s.uid,'Смена №'||s.id||' длится уже 11 ч 30 мин или больше. При достижении 12 часов учёт остановится автоматически. Для следующей смены потребуется подтверждённый выход из игры.',s.id
 from shifts s
 where s.automatic and s.status='active' and s.started<=now()-interval '690 minutes'
   and s.started>now()-interval '12 hours' and s.checked>=now()-interval '85 seconds'
   and not exists(select from jobs j where j.limit_shift=s.id)
 on conflict (limit_shift) where limit_shift is not null do nothing;
end$$;
revoke all on function eh.expire_sessions() from public,anon,authenticated,service_role;
commit;
