-- phone_verification — 2026-12-29
--
-- Part 1 of 2. Records which accounts have a verified phone number.
-- The phone is verified by Supabase (SMS code through Twilio Verify). When it
-- succeeds, Supabase sets auth.users.phone_confirmed_at; this trigger copies
-- that into profiles.phone_verified, which users can't change themselves.
-- Supabase also allows each phone number on only one account.
--
-- Nothing is blocked yet. Part 2 (phone_required.sql) makes a verified phone
-- necessary to post missions and send messages: run it only after a test
-- verification has worked.
--
-- Safe to run more than once. Run it in Supabase: SQL Editor -> New query -> Run.

begin;

alter table public.profiles
  add column if not exists phone_verified boolean not null default false;
-- (Not in the column grants, so users can't set it; save_my_profile ignores it.)

create or replace function public.sync_phone_verified()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles
  set phone_verified = (new.phone_confirmed_at is not null and coalesce(new.phone, '') <> ''),
      phone = case when new.phone_confirmed_at is not null then new.phone else phone end
  where id = new.id;
  return new;
end;
$$;

drop trigger if exists on_auth_user_phone on auth.users;
create trigger on_auth_user_phone
after insert or update of phone, phone_confirmed_at on auth.users
for each row execute function public.sync_phone_verified();

-- Accounts that already have a confirmed phone.
update public.profiles p
set phone_verified = true, phone = u.phone
from auth.users u
where u.id = p.id and u.phone_confirmed_at is not null and coalesce(u.phone, '') <> '';

-- Am I verified? (Used by the rules in part 2.)
create or replace function public.i_am_phone_verified()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select phone_verified from public.profiles where id = auth.uid()), false);
$$;
revoke all on function public.i_am_phone_verified() from public, anon;
grant execute on function public.i_am_phone_verified() to authenticated;

-- Which of these people have a verified phone? (For the badge on profiles.
-- Only says yes/no, never the number.)
create or replace function public.phone_verified_ids(ids uuid[])
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.profiles where id = any(ids) and phone_verified;
$$;
revoke all on function public.phone_verified_ids(uuid[]) from public;
grant execute on function public.phone_verified_ids(uuid[]) to anon, authenticated;

commit;

-- Check: should show the new column and how many accounts are verified so far.
select count(*) filter (where phone_verified) as verified, count(*) as accounts
from public.profiles;
