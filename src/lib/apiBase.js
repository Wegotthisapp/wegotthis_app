import { supabase } from "./supabaseClient";

// In the Capacitor app there is no same-origin server to call relative
// paths like "/api/...", so callers must resolve against the deployed
// web app's domain instead. On the web build this env var is typically
// unset and everything keeps working exactly as before (relative path).
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");

export function apiUrl(path) {
  return `${API_BASE_URL}${path}`;
}

// POST JSON to one of our /api endpoints with the user's Supabase token,
// which the endpoints require.
export async function postApi(path, payload) {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;

  return fetch(apiUrl(path), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
  });
}
