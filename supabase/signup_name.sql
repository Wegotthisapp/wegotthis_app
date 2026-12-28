-- signup_name — 2026-12-28
--
-- 1. When someone signs up, copy the name they typed into their profile.
--    (Before, the app tried to save it itself, which failed silently.)
-- 2. Fill in missing names for people who already signed up.
-- 3. Remove email addresses that were saved as public names, and stop it
--    happening again.
--
-- Safe to run more than once. Run it in Supabase: SQL Editor -> New query -> Run.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  nm text := nullif(trim(new.raw_user_meta_data ->> 'full_name'), '');
begin
  if nm is not null and position('@' in nm) > 0 then
    nm := null;
  end if;

  insert into public.profiles (id, full_name)
  values (new.id, nm)
  on conflict (id) do update
    set full_name = coalesce(public.profiles.full_name, excluded.full_name);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Make sure everyone has a profile row.
insert into public.profiles (id)
select u.id
from auth.users u
left join public.profiles p on p.id = u.id
where p.id is null;

-- Email addresses used as names: replace with the signup name if there is
-- one, otherwise leave the name empty (the person can set it in Profile).
update public.profiles p
set full_name = case
  when position('@' in coalesce(u.raw_user_meta_data ->> 'full_name', '@')) = 0
    then nullif(trim(u.raw_user_meta_data ->> 'full_name'), '')
  else null
end
from auth.users u
where u.id = p.id
  and position('@' in coalesce(p.full_name, '')) > 0;

-- Missing names: use the name typed at signup.
update public.profiles p
set full_name = nullif(trim(u.raw_user_meta_data ->> 'full_name'), '')
from auth.users u
where u.id = p.id
  and nullif(trim(p.full_name), '') is null
  and position('@' in coalesce(u.raw_user_meta_data ->> 'full_name', '@')) = 0;

-- From now on a name can never contain an email address.
alter table public.profiles drop constraint if exists profiles_full_name_not_email;
alter table public.profiles
  add constraint profiles_full_name_not_email
  check (full_name is null or position('@' in full_name) = 0);

-- Check: should show 0.
select count(*) as names_that_are_emails
from public.profiles
where position('@' in coalesce(full_name, '')) > 0;
