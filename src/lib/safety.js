// Blocking and reporting (see supabase/account_safety.sql).

import { supabase } from "./supabaseClient";

export const BLOCKS_CHANGED_EVENT = "jagodoo:blocks-changed";

export const REPORT_REASONS = [
  { key: "scam", label: "Scam or asking for money outside the app" },
  { key: "harassment", label: "Harassment or threats" },
  { key: "inappropriate", label: "Inappropriate or offensive content" },
  { key: "unsafe", label: "Unsafe or illegal task" },
  { key: "no_show", label: "Didn't show up / didn't keep the deal" },
  { key: "fake_profile", label: "Fake profile" },
  { key: "other", label: "Something else" },
];

let cache = null; // { userId, ids: Set }

// The people I have blocked. Cached per logged-in user.
export async function getBlockedIds() {
  const { data } = await supabase.auth.getUser();
  const uid = data?.user?.id;
  if (!uid) return new Set();
  if (cache?.userId === uid) return cache.ids;
  const { data: rows } = await supabase.from("user_blocks").select("blocked_id").eq("blocker_id", uid);
  cache = { userId: uid, ids: new Set((rows || []).map((r) => r.blocked_id)) };
  return cache.ids;
}

function changed() {
  cache = null;
  window.dispatchEvent(new Event(BLOCKS_CHANGED_EVENT));
}

export async function blockUser(userId) {
  const { data } = await supabase.auth.getUser();
  const uid = data?.user?.id;
  if (!uid) throw new Error("Please log in first.");
  const { error } = await supabase.from("user_blocks").insert({ blocker_id: uid, blocked_id: userId });
  if (error && error.code !== "23505") throw new Error(error.message);
  changed();
}

export async function unblockUser(userId) {
  const { data } = await supabase.auth.getUser();
  const uid = data?.user?.id;
  if (!uid) return;
  const { error } = await supabase.from("user_blocks").delete().eq("blocker_id", uid).eq("blocked_id", userId);
  if (error) throw new Error(error.message);
  changed();
}

export async function sendReport({ reportedUserId, taskId, reason, details }) {
  const { data } = await supabase.auth.getUser();
  const uid = data?.user?.id;
  if (!uid) throw new Error("Please log in first.");
  const { error } = await supabase.from("reports").insert({
    reporter_id: uid,
    reported_user_id: reportedUserId || null,
    task_id: taskId || null,
    reason,
    details: details?.trim() ? details.trim().slice(0, 2000) : null,
  });
  if (error) throw new Error(error.message);
}

// Drop tasks posted by people I blocked.
export function withoutBlocked(tasks, blockedIds) {
  if (!blockedIds?.size) return tasks;
  return (tasks || []).filter((t) => !blockedIds.has(t.user_id));
}
