-- save_my_profile — 2026-12-12
--
-- Saving the profile hit "permission denied for table profiles". Instead of
-- writing to the table directly, the app now calls this function. It runs with
-- the table owner's rights but only ever touches the caller's own row
-- (auth.uid()) and only the ordinary fields listed below. Trust, rating, Pro
-- and verification fields can still not be changed by users.
--
-- Safe to run more than once. Run it in Supabase: SQL Editor -> New query -> Run.

create or replace function public.save_my_profile(p jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  r public.profiles;
begin
  if uid is null then
    raise exception 'Not logged in';
  end if;

  -- Converts every value to the right column type.
  r := jsonb_populate_record(null::public.profiles, p);

  insert into public.profiles (id) values (uid) on conflict (id) do nothing;

  update public.profiles set
    full_name         = case when p ? 'full_name'         then r.full_name         else full_name end,
    avatar_url        = case when p ? 'avatar_url'        then r.avatar_url        else avatar_url end,
    helper_categories = case when p ? 'helper_categories' then r.helper_categories else helper_categories end,
    helper_tools      = case when p ? 'helper_tools'      then r.helper_tools      else helper_tools end,
    max_radius_km     = case when p ? 'max_radius_km'     then r.max_radius_km     else max_radius_km end,
    availability      = case when p ? 'availability'      then r.availability      else availability end,
    is_professional   = case when p ? 'is_professional'   then r.is_professional   else is_professional end,
    helper_lat        = case when p ? 'helper_lat'        then r.helper_lat        else helper_lat end,
    helper_lng        = case when p ? 'helper_lng'        then r.helper_lng        else helper_lng end,
    helper_traits     = case when p ? 'helper_traits'     then coalesce(r.helper_traits, '{}') else helper_traits end,
    notify_matches    = case when p ? 'notify_matches'    then coalesce(r.notify_matches, true) else notify_matches end,
    available_until   = case when p ? 'available_until'   then r.available_until   else available_until end
  where id = uid;
end;
$$;

revoke all on function public.save_my_profile(jsonb) from public, anon;
grant execute on function public.save_my_profile(jsonb) to authenticated;
