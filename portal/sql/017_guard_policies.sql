begin;
create policy internal_only on eh.guard as restrictive for all to anon,authenticated using(false) with check(false);
create policy internal_only on eh.leader_spend as restrictive for all to anon,authenticated using(false) with check(false);
create policy internal_only on eh.evidence_keys as restrictive for all to anon,authenticated using(false) with check(false);
commit;
