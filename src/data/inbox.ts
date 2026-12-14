import { supabase } from "../lib/supabaseClient";

export type InboxRow = {
  task_id: string;
  task_title: string;
  task_owner_id: string;
  task_status: string;
  task_finished_at: string | null; // when it was completed or cancelled
  assigned_helper_id: string | null;

  conversation_id: string;
  other_user_id: string;
  other_user_name: string | null;
  other_user_avatar: string | null;

  last_message_at: string | null;
  last_message_text: string | null;
  unread_count?: number;
};

// Completed/cancelled chats stay in the main list, faded, for 24 hours, then
// move to the archive. Old rows without a finish time go straight there.
export const FADE_HOURS = 24;

export function chatStage(row: InboxRow, now = Date.now()): "active" | "fading" | "archived" {
  if (row.task_status !== "completed" && row.task_status !== "cancelled") return "active";
  if (!row.task_finished_at) return "archived";
  const age = now - Date.parse(row.task_finished_at);
  return age < FADE_HOURS * 3600 * 1000 ? "fading" : "archived";
}

// Fixed palette, picked by a hash of the user id: the same person always
// gets the same colour.
const PERSON_COLORS = [
  { strong: "#2563eb", soft: "#dbeafe" },
  { strong: "#db2777", soft: "#fce7f3" },
  { strong: "#059669", soft: "#d1fae5" },
  { strong: "#d97706", soft: "#fef3c7" },
  { strong: "#7c3aed", soft: "#ede9fe" },
  { strong: "#dc2626", soft: "#fee2e2" },
  { strong: "#0891b2", soft: "#cffafe" },
  { strong: "#65a30d", soft: "#ecfccb" },
];

export function personColor(userId: string) {
  let h = 0;
  for (let i = 0; i < userId.length; i++) h = (h * 31 + userId.charCodeAt(i)) >>> 0;
  return PERSON_COLORS[h % PERSON_COLORS.length];
}

export async function fetchInbox(userId: string): Promise<InboxRow[]> {
  // Explicit user filter before RLS: only fetch conversations this user is part of.
  const { data: convRows, error: convErr } = await supabase
    .from("conversations")
    .select("id")
    .or(`user_a.eq.${userId},user_b.eq.${userId}`);

  if (convErr) throw convErr;

  const convIds = (convRows ?? []).map((r: any) => r.id as string);
  if (convIds.length === 0) return [];

  const { data: ctRows, error: ctErr } = await supabase
    .from("conversation_tasks")
    .select(
      `
      task:tasks!conversation_tasks_task_id_fkey (
        id, title, user_id, status, done_at, cancelled_at, assigned_helper_id
      ),
      conversation:conversations!conversation_tasks_conversation_id_fkey (
        id, user_a, user_b
      )
    `
    )
    .in("conversation_id", convIds);

  if (ctErr) throw ctErr;

  // A row's task can be missing if it was deleted or is no longer visible.
  const visibleRows = (ctRows ?? []).filter((r: any) => r.task && r.conversation);

  // Each task has its own chat, so the preview is the latest message about
  // that task between these two people.
  const lastResults = await Promise.all(
    visibleRows.map((r: any) =>
      supabase
        .from("messages")
        .select("created_at, content, body")
        .eq("conversation_id", r.conversation.id)
        .eq("task_id", r.task.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle()
    )
  );

  // Unread messages for me, counted per task chat.
  const { data: unreadRows } = await supabase
    .from("messages")
    .select("conversation_id, task_id")
    .eq("receiver_id", userId)
    .is("read_at", null)
    .in("conversation_id", convIds);

  const unreadByChat = new Map<string, number>();
  for (const m of unreadRows ?? []) {
    const key = `${m.conversation_id}:${m.task_id}`;
    unreadByChat.set(key, (unreadByChat.get(key) ?? 0) + 1);
  }

  // Names of the other people (public fields only).
  const otherIds = Array.from(
    new Set(
      visibleRows.map((r: any) =>
        r.conversation.user_a === userId ? r.conversation.user_b : r.conversation.user_a
      )
    )
  );
  const names = new Map<string, { name: string | null; avatar: string | null }>();
  if (otherIds.length) {
    const { data: people } = await supabase
      .from("public_profiles")
      .select("id, full_name, avatar_url")
      .in("id", otherIds);
    for (const p of people ?? []) {
      names.set(p.id, { name: p.full_name ?? null, avatar: p.avatar_url ?? null });
    }
  }

  const rows: InboxRow[] = visibleRows.map((r: any, i: number) => {
    const conv = r.conversation;
    const task = r.task;
    const otherUserId = conv.user_a === userId ? conv.user_b : conv.user_a;
    const last = lastResults[i]?.data ?? null;
    const person = names.get(otherUserId);

    return {
      task_id: task.id,
      task_title: task.title,
      task_owner_id: task.user_id,
      task_status: task.status || "open",
      task_finished_at: task.done_at ?? task.cancelled_at ?? null,
      assigned_helper_id: task.assigned_helper_id ?? null,

      conversation_id: conv.id,
      other_user_id: otherUserId,
      other_user_name: person?.name ?? null,
      other_user_avatar: person?.avatar ?? null,

      last_message_at: last?.created_at ?? null,
      last_message_text: last ? last.body ?? last.content ?? null : null,
      unread_count: unreadByChat.get(`${conv.id}:${task.id}`) ?? 0,
    };
  });

  rows.sort((a, b) => {
    const at = a.last_message_at ? Date.parse(a.last_message_at) : 0;
    const bt = b.last_message_at ? Date.parse(b.last_message_at) : 0;
    return bt - at;
  });

  return rows;
}
