// The task flow: accept a helper -> both confirm done -> review.
// Every step is a database function that checks who is asking
// (see supabase/accept_confirm_review.sql).

import { supabase } from "./supabaseClient";
import { currentLang, translate } from "../i18n";

// The database explains refusals in English; show known ones in the app's language.
const DB_ERRORS = [
  ["Task not found", "dberr.notFound"],
  ["Only the person who posted the task can accept", "dberr.onlyPosterAccept"],
  ["not open any more", "dberr.notOpen"],
  ["Choose someone else", "dberr.someoneElse"],
  ["only accept someone who has chatted", "dberr.mustChat"],
  ["can't accept this person", "dberr.cantAccept"],
  ["Only the poster or the helper", "dberr.onlyPair"],
  ["no helper right now", "dberr.noHelper"],
  ["not in progress", "dberr.notInProgress"],
  ["Only the person who posted can cancel", "dberr.onlyPosterCancel"],
  ["already finished", "dberr.finished"],
  ["already confirmed it", "dberr.helperConfirmed"],
  ["review only after", "dberr.reviewAfter"],
  ["Only the poster and the helper can review", "dberr.reviewWho"],
  ["Choose 1 to 5 stars", "dberr.stars"],
  ["already reviewed", "dberr.alreadyReviewed"],
];

function friendly(message = "") {
  const hit = DB_ERRORS.find(([text]) => message.includes(text));
  return hit ? translate(currentLang(), hit[1]) : message || translate(currentLang(), "common.error");
}

export const TASK_FLOW_FIELDS =
  "id, title, user_id, status, price_min, price_max, currency, is_negotiable, description, assigned_helper_id, assigned_at, owner_confirmed_at, helper_confirmed_at, done_at";

async function call(fn, args) {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(friendly(error.message));
  return data;
}

export const acceptHelper = (taskId, helperId) =>
  call("accept_helper", { p_task: taskId, p_helper: helperId });

export const releaseTask = (taskId) => call("release_task", { p_task: taskId });

export const confirmTaskDone = (taskId) => call("confirm_task_done", { p_task: taskId });

export const cancelTask = (taskId) => call("cancel_task", { p_task: taskId });

export const leaveReview = (taskId, rating, comment) =>
  call("leave_review", { p_task: taskId, p_rating: rating, p_comment: comment });

export async function loadMyReview(taskId, meId) {
  const { data } = await supabase
    .from("reviews")
    .select("id, rating, comment, created_at")
    .eq("task_id", taskId)
    .eq("reviewer_id", meId)
    .maybeSingle();
  return data || null;
}

// Reviews someone received, newest first, with the reviewer's public name.
export async function loadReviewsFor(userId) {
  const { data: reviews } = await supabase
    .from("reviews")
    .select("id, task_id, reviewer_id, rating, comment, created_at")
    .eq("reviewee_id", userId)
    .order("created_at", { ascending: false })
    .limit(50);
  const list = reviews || [];
  if (!list.length) return [];
  const ids = [...new Set(list.map((r) => r.reviewer_id))];
  const { data: people } = await supabase.from("public_profiles").select("id, full_name").in("id", ids);
  const nameById = new Map((people || []).map((p) => [p.id, p.full_name]));
  return list.map((r) => ({ ...r, reviewer_name: nameById.get(r.reviewer_id) || null }));
}
