-- accept_confirm_review — 2026-12-28
--
-- The task flow: post -> chat -> the poster ACCEPTS one helper -> BOTH confirm
-- it's done -> both can leave a REVIEW.
--
-- Every step goes through a database function that checks who is asking, so
-- nobody can accept themselves, mark someone else's task done, or write a
-- review without having done a task together. The app can no longer change a
-- task's status, helper or dates directly.
--
-- Safe to run more than once. Run it in Supabase: SQL Editor -> New query -> Run.

begin;

-- ---------------------------------------------------------------------------
-- 1. New fields: who has confirmed the task is done.
-- ---------------------------------------------------------------------------
alter table public.tasks
  add column if not exists owner_confirmed_at  timestamptz,
  add column if not exists helper_confirmed_at timestamptz;

-- ---------------------------------------------------------------------------
-- 2. Tasks: the app may only edit the ordinary fields of an OPEN task.
--    Status, helper and dates change only through the functions below.
-- ---------------------------------------------------------------------------

-- New tasks always start open, with no helper.
create or replace function public.tasks_new_is_open()
returns trigger
language plpgsql
as $$
begin
  new.status := 'open';
  new.assigned_helper_id := null;
  new.assigned_at := null;
  new.done_at := null;
  new.cancelled_at := null;
  new.owner_confirmed_at := null;
  new.helper_confirmed_at := null;
  return new;
end;
$$;

drop trigger if exists tasks_new_is_open on public.tasks;
create trigger tasks_new_is_open
before insert on public.tasks
for each row execute function public.tasks_new_is_open();

revoke update on public.tasks from anon, authenticated;
grant update (title, description, category, tools_needed, tools, price, price_min, price_max,
              price_range, currency, max_distance_km, distance_km, location_text,
              location_lat, location_lng, lat, lng, is_negotiable, barter)
  on public.tasks to authenticated;

drop policy if exists "tasks_update_owner_only" on public.tasks;
create policy "tasks_update_owner_only" on public.tasks
  for update to authenticated
  using (auth.uid() = user_id and status = 'open')
  with check (auth.uid() = user_id and status = 'open');

-- Delete only open or cancelled tasks (completed ones keep their reviews).
drop policy if exists "tasks_delete_owner_only" on public.tasks;
create policy "tasks_delete_owner_only" on public.tasks
  for delete to authenticated
  using (auth.uid() = user_id and status in ('open', 'cancelled'));

-- ---------------------------------------------------------------------------
-- 3. Chat links: you can only attach a task to a chat with the person who
--    posted it, and (unless it's your task or you're its helper) only while
--    it is open. Links can't be moved to another task.
-- ---------------------------------------------------------------------------
-- The check runs in a function (see fix_conversation_tasks_recursion.sql):
-- doing it directly in the policy loops between tasks and conversation_tasks.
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

revoke update on public.conversation_tasks from anon, authenticated;
grant update (status, highlight_until, color_index) on public.conversation_tasks to authenticated;

-- A message about a task can only go into a chat that task is attached to.
drop policy if exists "messages_task_must_be_linked" on public.messages;
create policy "messages_task_must_be_linked" on public.messages
  as restrictive
  for insert to authenticated
  with check (
    task_id is null
    or exists (
      select 1 from public.conversation_tasks ct
      where ct.conversation_id = messages.conversation_id
        and ct.task_id = messages.task_id
    )
  );

-- ---------------------------------------------------------------------------
-- 4. Helper offers: a helper can no longer mark their own offer "accepted".
-- ---------------------------------------------------------------------------
drop policy if exists "offers_update_owner_or_helper" on public.task_offers;
revoke update on public.task_offers from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Helper history (task_assignments): readable by the helper and the
--    poster; written only by the functions below.
-- ---------------------------------------------------------------------------
drop policy if exists "Assignments readable by user or task owner" on public.task_assignments;
drop policy if exists "task_assignments_select" on public.task_assignments;
create policy "task_assignments_select" on public.task_assignments
  for select to authenticated
  using (
    user_id = auth.uid()
    or exists (select 1 from public.tasks t
               where t.id = task_assignments.task_id and t.user_id = auth.uid())
  );
revoke insert, update, delete on public.task_assignments from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 6. Reviews: written only through leave_review(). One per person per task.
-- ---------------------------------------------------------------------------
drop policy if exists "reviews_insert_own" on public.reviews;
revoke insert, update, delete on public.reviews from anon, authenticated;
create unique index if not exists reviews_one_per_task_reviewer
  on public.reviews (task_id, reviewer_id);

-- ---------------------------------------------------------------------------
-- 7. The functions.
-- ---------------------------------------------------------------------------

-- Internal: posts an automatic note into the two people's chat about a task.
create or replace function public._task_note(p_task uuid, p_from uuid, p_to uuid, p_text text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  cid uuid;
begin
  select c.id into cid
  from public.conversations c
  join public.conversation_tasks ct on ct.conversation_id = c.id and ct.task_id = p_task
  where (c.user_a = p_from and c.user_b = p_to) or (c.user_a = p_to and c.user_b = p_from)
  limit 1;
  if cid is null then
    return;
  end if;
  insert into public.messages (conversation_id, task_id, sender_id, receiver_id, body, type)
  values (cid, p_task, p_from, p_to, p_text, 'system');
  update public.conversations set last_message_at = now(), updated_at = now() where id = cid;
end;
$$;
revoke all on function public._task_note(uuid, uuid, uuid, text) from public, anon, authenticated;

-- The poster accepts one person they have chatted with as the helper.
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

-- The poster or the helper backs out before the task is completed.
-- The task goes back to open so someone else can be accepted.
create or replace function public.release_task(p_task uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  t public.tasks;
  other uuid;
begin
  select * into t from public.tasks where id = p_task for update;
  if t.id is null then raise exception 'Task not found'; end if;
  if uid is null or uid not in (t.user_id, coalesce(t.assigned_helper_id, t.user_id)) then
    raise exception 'Only the poster or the helper can do this';
  end if;
  if t.status <> 'in_progress' then raise exception 'This task has no helper right now'; end if;

  update public.task_assignments set status = 'released'
  where task_id = p_task and user_id = t.assigned_helper_id;

  update public.tasks
  set status = 'open', assigned_helper_id = null, assigned_at = null,
      owner_confirmed_at = null, helper_confirmed_at = null
  where id = p_task;

  other := case when uid = t.user_id then t.assigned_helper_id else t.user_id end;
  perform public._task_note(p_task, uid, other,
    case when uid = t.user_id
      then 'The poster took the task back. It''s open again for others.'
      else 'The helper backed out. The task is open again for others.'
    end);
end;
$$;

-- The poster or the helper confirms the task is done. When both have,
-- the task is completed. Returns the task's status afterwards.
create or replace function public.confirm_task_done(p_task uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  t public.tasks;
  other uuid;
begin
  select * into t from public.tasks where id = p_task for update;
  if t.id is null then raise exception 'Task not found'; end if;
  if uid is null or uid not in (t.user_id, coalesce(t.assigned_helper_id, t.user_id)) then
    raise exception 'Only the poster or the helper can confirm';
  end if;
  if t.status <> 'in_progress' then raise exception 'This task is not in progress'; end if;

  if uid = t.user_id then
    t.owner_confirmed_at := coalesce(t.owner_confirmed_at, now());
  else
    t.helper_confirmed_at := coalesce(t.helper_confirmed_at, now());
  end if;

  if t.owner_confirmed_at is not null and t.helper_confirmed_at is not null then
    t.status := 'completed';
    t.done_at := now();
    update public.task_assignments set status = 'completed'
    where task_id = p_task and user_id = t.assigned_helper_id;
    update public.profiles
    set completed_tasks = (select count(*) from public.task_assignments a
                           where a.user_id = t.assigned_helper_id and a.status = 'completed')
    where id = t.assigned_helper_id;
  end if;

  update public.tasks
  set owner_confirmed_at = t.owner_confirmed_at, helper_confirmed_at = t.helper_confirmed_at,
      status = t.status, done_at = t.done_at
  where id = p_task;

  other := case when uid = t.user_id then t.assigned_helper_id else t.user_id end;
  perform public._task_note(p_task, uid, other,
    case when t.status = 'completed'
      then 'Both confirmed: the task is completed. You can now leave a review.'
      when uid = t.user_id then 'The poster confirmed the task is done. Waiting for the helper to confirm.'
      else 'The helper confirmed the task is done. Waiting for the poster to confirm.'
    end);

  return t.status;
end;
$$;

-- The poster cancels a task (open, or in progress before the helper confirmed).
create or replace function public.cancel_task(p_task uuid)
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
  if uid is null or t.user_id <> uid then raise exception 'Only the person who posted can cancel'; end if;
  if t.status not in ('open', 'in_progress') then raise exception 'This task is already finished'; end if;
  if t.helper_confirmed_at is not null then
    raise exception 'Your helper already confirmed it''s done. Confirm it too, or take the task back first.';
  end if;

  if t.status = 'in_progress' then
    update public.task_assignments set status = 'cancelled'
    where task_id = p_task and user_id = t.assigned_helper_id;
    perform public._task_note(p_task, uid, t.assigned_helper_id, 'The poster cancelled this task.');
  end if;

  update public.tasks set status = 'cancelled', cancelled_at = now() where id = p_task;
end;
$$;

-- After a completed task, the poster and the helper can review each other once.
create or replace function public.leave_review(p_task uuid, p_rating int, p_comment text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  t public.tasks;
  target uuid;
begin
  select * into t from public.tasks where id = p_task;
  if t.id is null then raise exception 'Task not found'; end if;
  if t.status <> 'completed' or t.assigned_helper_id is null then
    raise exception 'You can review only after both of you confirmed the task is done';
  end if;
  if uid = t.user_id then target := t.assigned_helper_id;
  elsif uid = t.assigned_helper_id then target := t.user_id;
  else raise exception 'Only the poster and the helper can review this task';
  end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'Choose 1 to 5 stars';
  end if;

  begin
    insert into public.reviews (task_id, reviewer_id, reviewee_id, rating, comment)
    values (p_task, uid, target, p_rating, nullif(left(trim(coalesce(p_comment, '')), 1000), ''));
  exception when unique_violation then
    raise exception 'You already reviewed this task';
  end;

  -- Recalculate the person's ratings from real reviews only.
  update public.profiles p set
    rating = (select round(avg(r.rating)::numeric, 2) from public.reviews r where r.reviewee_id = target),
    rating_as_helper = coalesce((
      select round(avg(r.rating)::numeric, 2)
      from public.reviews r join public.tasks x on x.id = r.task_id
      where r.reviewee_id = target and x.assigned_helper_id = target and r.reviewer_id = x.user_id), 0),
    num_helper_reviews = (
      select count(*)
      from public.reviews r join public.tasks x on x.id = r.task_id
      where r.reviewee_id = target and x.assigned_helper_id = target and r.reviewer_id = x.user_id)
  where p.id = target;
end;
$$;

revoke all on function public.accept_helper(uuid, uuid)      from public, anon;
revoke all on function public.release_task(uuid)            from public, anon;
revoke all on function public.confirm_task_done(uuid)       from public, anon;
revoke all on function public.cancel_task(uuid)             from public, anon;
revoke all on function public.leave_review(uuid, int, text) from public, anon;
grant execute on function public.accept_helper(uuid, uuid)      to authenticated;
grant execute on function public.release_task(uuid)            to authenticated;
grant execute on function public.confirm_task_done(uuid)       to authenticated;
grant execute on function public.cancel_task(uuid)             to authenticated;
grant execute on function public.leave_review(uuid, int, text) to authenticated;

commit;

-- Check: should list the 5 functions.
select proname from pg_proc
where proname in ('accept_helper', 'release_task', 'confirm_task_done', 'cancel_task', 'leave_review')
order by proname;
