-- fix_conversation_tasks_recursion — 2026-12-28
--
-- Fixes "infinite recursion detected in policy for relation conversation_tasks".
-- The rule for attaching a task to a chat looked up the task, and the task's
-- read rule looks back at chat links: a loop. The check now runs inside a
-- function that reads the task directly, so there is no loop. Same rule:
-- only the poster's own task, and (unless you are the poster or its helper)
-- only while it is open.
--
-- Safe to run more than once. Run it in Supabase: SQL Editor -> New query -> Run.

create or replace function public.can_link_task(p_conversation uuid, p_task uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.conversations c
    join public.tasks t on t.id = p_task
    where c.id = p_conversation
      and auth.uid() in (c.user_a, c.user_b)
      and t.user_id in (c.user_a, c.user_b)
      and (t.status = 'open' or t.user_id = auth.uid() or t.assigned_helper_id = auth.uid())
  );
$$;
revoke all on function public.can_link_task(uuid, uuid) from public, anon;
grant execute on function public.can_link_task(uuid, uuid) to authenticated;

drop policy if exists "conversation_tasks_insert_participants" on public.conversation_tasks;
create policy "conversation_tasks_insert_participants" on public.conversation_tasks
  for insert to authenticated
  with check (public.can_link_task(conversation_id, task_id));

-- Check: should show 1 row with the new rule.
select policyname, with_check from pg_policies
where tablename = 'conversation_tasks' and cmd = 'INSERT';
