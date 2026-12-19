begin;
-- Opening entries reconcile pre-existing balances. They are never new earnings.
do $patch$
declare src text:=pg_get_functiondef('eh.winter(bigint,text,jsonb)'::regprocedure);
begin
 if strpos(src,'from ledger l where uid=actor) entries')=0 or strpos(src,'from ledger where ts>=since_ts and amount>0')=0 then
    raise exception 'Unexpected payroll statistics';
 end if;
 execute replace(replace(src,'from ledger l where uid=actor) entries',
   $a$from ledger l where uid=actor and coalesce(ref,'') not like 'opening:%') entries$a$),
   'from ledger where ts>=since_ts and amount>0',
   $b$from ledger where ts>=since_ts and amount>0 and coalesce(ref,'') not like 'opening:%'$b$);
end$patch$;
commit;
