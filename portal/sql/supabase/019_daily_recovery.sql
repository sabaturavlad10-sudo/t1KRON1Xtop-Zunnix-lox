-- Supabase only. The worker remains a fallback. No external API or credentials.
begin;
create extension if not exists pg_cron;
select cron.schedule('chernihivrp-daily-snapshot','17 0,12 * * *',
  $job$select eh.snapshot_daily();$job$);
select eh.snapshot_daily();
commit;
