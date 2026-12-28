-- account_safety — 2026-12-28
--
-- 1. Block: a blocked pair can't message each other or be accepted as helper.
-- 2. Report: people can report a user or a task. Reports are read in
--    Supabase -> Table Editor -> reports (users can't read others' reports).
-- 3. Delete my account: removes the person's data and their login.
--
-- Safe to run more than once. Run it in Supabase: SQL Editor -> New query -> Run.

begin;

-- ---------------------------------------------------------------------------
-- 1. Blocks
-- ---------------------------------------------------------------------------
create table if not exists public.user_blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint user_blocks_not_self check (blocker_id <> blocked_id)
);
alter table public.user_blocks enable row level security;

drop policy if exists "user_blocks_select_own" on public.user_blocks;
create policy "user_blocks_select_own" on public.user_blocks
  for select to authenticated using (blocker_id = auth.uid());
drop policy if exists "user_blocks_insert_own" on public.user_blocks;
create policy "user_blocks_insert_own" on public.user_blocks
  for insert to authenticated with check (blocker_id = auth.uid());
drop policy if exists "user_blocks_delete_own" on public.user_blocks;
create policy "user_blocks_delete_own" on public.user_blocks
  for delete to authenticated using (blocker_id = auth.uid());
revoke update on public.user_blocks from anon, authenticated;

-- True if either of the two has blocked the other. Runs with the table
-- owner's rights so it can see the other person's block without showing it.
create or replace function public.is_blocked_pair(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  );
$$;
revoke all on function public.is_blocked_pair(uuid, uuid) from public, anon;
grant execute on function public.is_blocked_pair(uuid, uuid) to authenticated;

drop policy if exists "messages_not_blocked" on public.messages;
create policy "messages_not_blocked" on public.messages
  as restrictive
  for insert to authenticated
  with check (not public.is_blocked_pair(sender_id, receiver_id));

-- ---------------------------------------------------------------------------
-- 2. Reports
-- ---------------------------------------------------------------------------
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references auth.users(id) on delete set null,
  reported_user_id uuid,
  task_id uuid,
  reason text not null check (reason in
    ('scam', 'harassment', 'inappropriate', 'unsafe', 'no_show', 'fake_profile', 'other')),
  details text check (char_length(details) <= 2000),
  status text not null default 'new' check (status in ('new', 'reviewing', 'closed')),
  created_at timestamptz not null default now()
);
alter table public.reports enable row level security;

drop policy if exists "reports_insert_own" on public.reports;
create policy "reports_insert_own" on public.reports
  for insert to authenticated
  with check (
    reporter_id = auth.uid()
    and status = 'new'
    and (reported_user_id is null or reported_user_id <> auth.uid())
    and (reported_user_id is not null or task_id is not null)
  );
drop policy if exists "reports_select_own" on public.reports;
create policy "reports_select_own" on public.reports
  for select to authenticated using (reporter_id = auth.uid());
revoke update, delete on public.reports from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Accepting a blocked person as helper is not allowed.
-- ---------------------------------------------------------------------------
create or replace function public.accept_helper(p_task uuid, p_helper uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  t public.tasks;
begin
  select * into t from public.tasks where id = p_task for update;
  if t.id is null then raise exception 'Task not found'; end if;
  if uid is null or t.user_id <> uid then
    raise exception 'Only the person who posted the task can accept a helper';
  end if;
  if t.status <> 'open' then raise exception 'This task is not open any more'; end if;
  if p_helper is null or p_helper = uid then raise exception 'Choose someone else as the helper'; end if;
  if public.is_blocked_pair(uid, p_helper) then
    raise exception 'You can''t accept this person';
  end if;
  if not exists (
    select 1
    from public.conversation_tasks ct
    join public.conversations c on c.id = ct.conversation_id
    where ct.task_id = p_task
      and ((c.user_a = uid and c.user_b = p_helper) or (c.user_a = p_helper and c.user_b = uid))
  ) then
    raise exception 'You can only accept someone who has chatted with you about this task';
  end if;

  update public.tasks
  set status = 'in_progress', assigned_helper_id = p_helper, assigned_at = now(),
      owner_confirmed_at = null, helper_confirmed_at = null
  where id = p_task;

  update public.task_assignments set status = 'assigned', created_at = now()
  where task_id = p_task and user_id = p_helper;
  if not found then
    insert into public.task_assignments (task_id, user_id, status)
    values (p_task, p_helper, 'assigned');
  end if;

  perform public._task_note(p_task, uid, p_helper,
    'Helper accepted. When the task is done, you both press "Confirm done".');
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Delete my account
-- ---------------------------------------------------------------------------
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Not logged in'; end if;

  -- Tasks I was helping with: back to open for the poster.
  update public.tasks
  set status = 'open', assigned_helper_id = null, assigned_at = null,
      owner_confirmed_at = null, helper_confirmed_at = null
  where assigned_helper_id = uid and status = 'in_progress';
  update public.tasks set assigned_helper_id = null where assigned_helper_id = uid;

  -- Reviews about me go; reviews I wrote stay, without my name.
  delete from public.reviews where reviewee_id = uid;
  update public.reviews set reviewer_id = null where reviewer_id = uid;

  -- My chats (their messages and task links go with them).
  delete from public.messages where sender_id = uid or receiver_id = uid;
  delete from public.conversations where user_a = uid or user_b = uid;

  -- My tasks, posts and other rows.
  delete from public.tasks where user_id = uid or owner_id = uid;
  delete from public.task_offers where helper_id = uid;
  delete from public.task_assignments where user_id = uid;
  delete from public.task_pins where user_id = uid;
  delete from public.conversation_archives where user_id = uid;
  delete from public.posts where user_id = uid;
  delete from public.user_blocks where blocker_id = uid or blocked_id = uid;

  delete from public.profiles where id = uid;
  delete from auth.users where id = uid;
end;
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

commit;

-- Check: should list delete_my_account and is_blocked_pair, plus the 2 tables.
select 'function' as kind, proname as name from pg_proc
where proname in ('delete_my_account', 'is_blocked_pair')
union all
select 'table', tablename from pg_tables
where schemaname = 'public' and tablename in ('user_blocks', 'reports');
