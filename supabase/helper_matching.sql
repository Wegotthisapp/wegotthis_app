-- Helper matching — 2026-12-12
--
-- Lets helpers say WHERE they help (an approximate point + radius), WHAT they
-- are fine with (traits such as "good with animals"), and whether they are
-- available right now for a limited time. The app uses this to show
-- "Requests for you" and to pop up new matching requests.
--
-- Profiles are readable only by their owner, so the helper's area stays
-- private. It is also rounded to ~100 m, like task locations.
--
-- Safe to run more than once. Run it in Supabase: SQL Editor -> New query -> Run.

begin;

alter table public.profiles
  add column if not exists helper_lat double precision,
  add column if not exists helper_lng double precision,
  add column if not exists helper_traits text[] not null default '{}',
  add column if not exists available_until timestamptz,
  add column if not exists notify_matches boolean not null default true;

create or replace function public.round_helper_location()
returns trigger
language plpgsql
as $$
begin
  if new.helper_lat is not null then new.helper_lat := round(new.helper_lat::numeric, 3); end if;
  if new.helper_lng is not null then new.helper_lng := round(new.helper_lng::numeric, 3); end if;
  return new;
end;
$$;

drop trigger if exists profiles_round_helper_location on public.profiles;
create trigger profiles_round_helper_location
  before insert or update on public.profiles
  for each row execute function public.round_helper_location();

-- Users may edit these new fields on their own profile.
grant insert (helper_lat, helper_lng, helper_traits, available_until, notify_matches)
  on public.profiles to authenticated;
grant update (helper_lat, helper_lng, helper_traits, available_until, notify_matches)
  on public.profiles to authenticated;

-- New requests are pushed live to the app (only open tasks are visible to
-- others, so the existing read rules still apply).
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tasks'
  ) then
    alter publication supabase_realtime add table public.tasks;
  end if;
end;
$$;

commit;
