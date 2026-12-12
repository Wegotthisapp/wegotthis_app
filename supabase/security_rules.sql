-- Security rules (RLS) cleanup — 2026-12-04
--
-- Written against the live schema export. Postgres combines permissive
-- policies with OR, so one loose duplicate policy overrides every strict one.
-- This script removes the loose/duplicate policies, keeps one clear policy
-- per action, and protects the tables that had RLS switched off.
--
-- Safe to run more than once. Run it in Supabase: SQL Editor -> New query -> Run.

begin;

-- ---------------------------------------------------------------------------
-- tasks
-- Before: anyone (even logged out) could insert tasks for any user, and read
-- every task including cancelled/completed ones.
-- ---------------------------------------------------------------------------
drop policy if exists "Allow read for all" on public.tasks;
drop policy if exists "Allow select for all" on public.tasks;
drop policy if exists "Enable insert for all" on public.tasks;
drop policy if exists "tasks_select_open_or_owner" on public.tasks;
drop policy if exists "tasks_update_owner_or_assigned" on public.tasks;

-- Kept as is:
--   tasks_read_public_open  (SELECT: open tasks, or you own / are assigned to it)
--   tasks_insert_owner_only (INSERT: only as yourself)
--   tasks_delete_owner_only (DELETE: only your own)

-- People in a chat about a task can still see it after it closes,
-- so the inbox and chat header keep working.
drop policy if exists "tasks_select_conversation_participants" on public.tasks;
create policy "tasks_select_conversation_participants" on public.tasks
  for select to authenticated
  using (exists (
    select 1
    from public.conversation_tasks ct
    join public.conversations c on c.id = ct.conversation_id
    where ct.task_id = tasks.id
      and auth.uid() in (c.user_a, c.user_b)
  ));

-- Only the owner edits a task. (Helper status changes will go through a
-- dedicated function when the respond -> accept -> done flow is built.)
drop policy if exists "tasks_update_owner_only" on public.tasks;
create policy "tasks_update_owner_only" on public.tasks
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- profiles
-- Before: anyone could read every profile row, including phone and city.
-- Other people's public info is served by the public_profiles view, which
-- runs with its owner's rights and keeps working after this change.
-- ---------------------------------------------------------------------------
drop policy if exists "profiles_select_public" on public.profiles;
drop policy if exists "Read profiles" on public.profiles;
drop policy if exists "profiles_read_all" on public.profiles;
drop policy if exists "profiles_insert_self" on public.profiles;
drop policy if exists "profiles_update_self" on public.profiles;
drop policy if exists "Insert own profile" on public.profiles;
drop policy if exists "Update own profile" on public.profiles;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated
  using (auth.uid() = id);

-- Kept: profiles_insert_own, profiles_update_own

-- Users may edit only their ordinary profile fields. Trust and reputation
-- fields (is_pro, rating, rating_as_helper, num_helper_reviews,
-- completed_tasks, created_at) can only be changed by server-side code.
revoke insert, update on public.profiles from anon, authenticated;
grant insert (id, name, full_name, username, avatar_url, profile_picture_url, bio,
              websites, phone, city, categories, tools, helper_categories, helper_tools,
              skills_good, skills_maybe, skills_considering, is_professional,
              professional_field, certificate_url, max_radius_km, availability)
  on public.profiles to authenticated;
grant update (name, full_name, username, avatar_url, profile_picture_url, bio,
              websites, phone, city, categories, tools, helper_categories, helper_tools,
              skills_good, skills_maybe, skills_considering, is_professional,
              professional_field, certificate_url, max_radius_km, availability)
  on public.profiles to authenticated;

-- Make sure the view keeps running with its owner's rights (the default),
-- so it can still show other users' public fields.
alter view public.public_profiles set (security_invoker = false);
grant select on public.public_profiles to anon, authenticated;

-- ---------------------------------------------------------------------------
-- messages
-- Before: a message could be sent into any conversation, and participants
-- could edit each other's messages.
-- ---------------------------------------------------------------------------
drop policy if exists "send messages as self" on public.messages;
drop policy if exists "participants can insert messages" on public.messages;
drop policy if exists "messages_insert_sender" on public.messages;
drop policy if exists "messages_insert_participants" on public.messages;
drop policy if exists "participants can read messages" on public.messages;
drop policy if exists "messages_update_participants" on public.messages;
drop policy if exists "update read_at as receiver" on public.messages;

-- Kept:
--   messages_insert_sender_is_participant (send as yourself, into your own
--                                          conversation, to the other person)
--   messages_select_participants, "read own messages"
--   messages_update_receiver_read_at

-- The receiver may only mark messages as read, not change their text.
revoke update on public.messages from anon, authenticated;
grant update (read_at) on public.messages to authenticated;

-- ---------------------------------------------------------------------------
-- conversations
-- Before: duplicate policies, and a participant could swap the other person
-- in a conversation for someone else.
-- ---------------------------------------------------------------------------
drop policy if exists "Conversations: participants can read" on public.conversations;
drop policy if exists "participants can read conversations" on public.conversations;
drop policy if exists "Conversations: participants can create" on public.conversations;
drop policy if exists "participants can create conversations" on public.conversations;
drop policy if exists "users can create conversations they belong to" on public.conversations;

-- Kept: conversations_select_participants, conversations_insert_participants,
--       conversations_update_participants (limited to timestamps below)

revoke update on public.conversations from anon, authenticated;
grant update (last_message_at, updated_at) on public.conversations to authenticated;

-- No chats with yourself. NOT VALID skips checking rows that already exist.
alter table public.conversations drop constraint if exists conversations_not_self;
alter table public.conversations
  add constraint conversations_not_self check (user_a <> user_b) not valid;

-- Duplicate chats: the existing UNIQUE (task_id, pair_key) now applies,
-- because the app fills in task_id and pair_key for new conversations.

-- ---------------------------------------------------------------------------
-- task_assignments
-- Before: anyone could assign themselves to any task.
-- Writes will go through the accept flow later; reading is unchanged.
-- ---------------------------------------------------------------------------
drop policy if exists "Insert own assignment" on public.task_assignments;
drop policy if exists "Update own assignment" on public.task_assignments;

-- ---------------------------------------------------------------------------
-- Tables that had RLS switched off (anyone could read/change/delete all rows)
-- ---------------------------------------------------------------------------
alter table public.reviews enable row level security;
drop policy if exists "reviews_select_all" on public.reviews;
create policy "reviews_select_all" on public.reviews
  for select using (true);
drop policy if exists "reviews_insert_own" on public.reviews;
create policy "reviews_insert_own" on public.reviews
  for insert to authenticated
  with check (reviewer_id = auth.uid() and reviewer_id <> reviewee_id);

alter table public.posts enable row level security;
drop policy if exists "posts_select_all" on public.posts;
create policy "posts_select_all" on public.posts
  for select using (true);
drop policy if exists "posts_insert_own" on public.posts;
create policy "posts_insert_own" on public.posts
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "posts_update_own" on public.posts;
create policy "posts_update_own" on public.posts
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "posts_delete_own" on public.posts;
create policy "posts_delete_own" on public.posts
  for delete to authenticated using (user_id = auth.uid());

alter table public.courses enable row level security;
drop policy if exists "courses_select_all" on public.courses;
create policy "courses_select_all" on public.courses
  for select using (true);

-- Not used by the app: locked (no policies = no access).
alter table public.task_participants enable row level security;

commit;
