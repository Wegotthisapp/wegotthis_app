-- Location privacy — 2026-12-12
--
-- Task locations are public, so no exact point may be stored. Every task
-- location is rounded to 3 decimals (a ~110 m grid: the saved point is at most
-- ~50–70 m from the real one). A trigger enforces it for every insert/update,
-- whatever app or client sends the data, and existing rows are rounded once.
--
-- Safe to run more than once. Run it in Supabase: SQL Editor -> New query -> Run.

begin;

create or replace function public.round_task_location()
returns trigger
language plpgsql
as $$
begin
  if new.location_lat is not null then new.location_lat := round(new.location_lat::numeric, 3); end if;
  if new.location_lng is not null then new.location_lng := round(new.location_lng::numeric, 3); end if;
  -- Older duplicate columns
  if new.lat is not null then new.lat := round(new.lat::numeric, 3); end if;
  if new.lng is not null then new.lng := round(new.lng::numeric, 3); end if;
  return new;
end;
$$;

drop trigger if exists tasks_round_location on public.tasks;
create trigger tasks_round_location
  before insert or update on public.tasks
  for each row execute function public.round_task_location();

-- Round what is already saved (the trigger does the rounding).
update public.tasks
set location_lat = location_lat
where location_lat is not null or location_lng is not null
   or lat is not null or lng is not null;

commit;
