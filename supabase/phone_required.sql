-- phone_required — 2026-12-29
--
-- Part 2 of 2. Run ONLY after phone_verification.sql, and after a test phone
-- verification has worked on the site.
--
-- From now on, a verified phone is needed to post a mission and to send a
-- message. (Automatic notes from the app's own functions are not affected.)
--
-- To undo: drop policy "tasks_need_phone" on public.tasks;
--          drop policy "messages_need_phone" on public.messages;
--
-- Safe to run more than once. Run it in Supabase: SQL Editor -> New query -> Run.

drop policy if exists "tasks_need_phone" on public.tasks;
create policy "tasks_need_phone" on public.tasks
  as restrictive
  for insert to authenticated
  with check (public.i_am_phone_verified());

drop policy if exists "messages_need_phone" on public.messages;
create policy "messages_need_phone" on public.messages
  as restrictive
  for insert to authenticated
  with check (public.i_am_phone_verified());

-- Check: should list the 2 rules.
select tablename, policyname from pg_policies
where policyname in ('tasks_need_phone', 'messages_need_phone');
