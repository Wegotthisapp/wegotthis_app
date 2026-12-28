// Matching requests to helpers.
//
// A request matches a helper when:
//   - it is someone else's open request,
//   - it is within the helper's radius of the helper's area,
//   - the helper does that kind of task (category, or a trait such as
//     "good with animals" for Pet Care),
//   - the helper has every tool it needs (e.g. a car).

import { supabase } from "./supabaseClient";
import { getBlockedIds } from "./safety";

export const HELPER_TRAITS = [
  { key: "animals", label: "Good with animals (not allergic)", categories: ["Pet Care"] },
  { key: "kids", label: "Good with kids", categories: ["Childcare"] },
  { key: "heavy", label: "Can carry heavy things", categories: ["Moving"] },
  { key: "car", label: "I have a car", tools: ["Car"] },
  { key: "bike", label: "I have a bike", tools: ["Bike"] },
];

export const RADIUS_CHOICES = [1, 2, 5, 10, 20, 50];

export const MATCH_PROFILE_FIELDS =
  "id, helper_categories, helper_tools, helper_traits, helper_lat, helper_lng, max_radius_km, availability, available_until, notify_matches";

export const MATCH_TASK_FIELDS =
  "id, user_id, title, description, category, tools_needed, status, created_at, price_min, price_max, currency, location_text, location_lat, location_lng";

export function distanceKm(lat1, lng1, lat2, lng2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

const lower = (list) => (list || []).map((v) => String(v).toLowerCase());

// The helper's tools, including the ones implied by traits ("I have a car").
function helperTools(profile) {
  const tools = new Set(lower(profile.helper_tools));
  for (const t of HELPER_TRAITS) {
    if ((profile.helper_traits || []).includes(t.key)) {
      for (const tool of t.tools || []) tools.add(tool.toLowerCase());
    }
  }
  return tools;
}

function helperCategories(profile) {
  const cats = new Set(profile.helper_categories || []);
  for (const t of HELPER_TRAITS) {
    if ((profile.helper_traits || []).includes(t.key)) {
      for (const c of t.categories || []) cats.add(c);
    }
  }
  return cats;
}

export function hasMatchSetup(profile) {
  return profile?.helper_lat != null && profile?.helper_lng != null;
}

// Returns { distance } when the task matches, otherwise null.
export function matchTask(profile, task) {
  if (!profile || !task || !hasMatchSetup(profile)) return null;
  if (task.user_id === profile.id) return null;
  if ((task.status || "open") !== "open") return null;
  if (task.location_lat == null || task.location_lng == null) return null;

  const distance = distanceKm(profile.helper_lat, profile.helper_lng, task.location_lat, task.location_lng);
  const radius = Number(profile.max_radius_km) || 5;
  if (distance > radius) return null;

  const cats = helperCategories(profile);
  // No categories chosen means "anything".
  if (cats.size > 0 && task.category && !cats.has(task.category)) return null;

  const tools = helperTools(profile);
  const needed = lower(task.tools_needed).filter((t) => t !== "other");
  if (needed.some((t) => !tools.has(t))) return null;

  return { distance };
}

// "Available now" (temporary) wins; otherwise the regular schedule.
export function isAvailableNow(profile, now = new Date()) {
  if (!profile) return false;
  if (profile.available_until && Date.parse(profile.available_until) > now.getTime()) return true;

  let a = profile.availability;
  if (typeof a === "string") {
    try {
      a = JSON.parse(a);
    } catch {
      a = {};
    }
  }
  a = a || {};
  if (a.general) return true;

  const day = now.getDay(); // 0 Sunday … 6 Saturday
  const hour = now.getHours();
  const weekend = day === 0 || day === 6;
  if (weekend && a.weekends) return true;
  if (!weekend && hour >= 7 && hour < 12 && a.mornings) return true;
  if (!weekend && hour >= 17 && hour < 22 && (a.weekday_evenings ?? a.weekdays_evenings)) return true;
  return false;
}

export async function loadMatchProfile(userId) {
  const { data } = await supabase.from("profiles").select(MATCH_PROFILE_FIELDS).eq("id", userId).maybeSingle();
  return data || null;
}

// Open requests that match this helper, nearest first.
export async function loadMatchingTasks(profile) {
  if (!hasMatchSetup(profile)) return [];
  const { data, error } = await supabase
    .from("tasks")
    .select(MATCH_TASK_FIELDS)
    .eq("status", "open")
    .not("location_lat", "is", null)
    .order("created_at", { ascending: false })
    .limit(300);
  if (error) throw error;
  const blocked = await getBlockedIds();
  return (data || [])
    .filter((task) => !blocked.has(task.user_id))
    .map((task) => ({ task, match: matchTask(profile, task) }))
    .filter((x) => x.match)
    .sort((a, b) => a.match.distance - b.match.distance)
    .map(({ task, match }) => ({ ...task, distance_km: match.distance }));
}

export function formatKm(km) {
  if (km < 1) return "under 1 km away";
  return `${km.toFixed(1)} km away`;
}
