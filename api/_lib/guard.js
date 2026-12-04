// Shared request guard for the AI endpoints. Files under api/_lib are not
// deployed as routes by Vercel (the leading underscore excludes them).

// Allow calls from the Capacitor mobile app (iOS: capacitor://localhost,
// Android: https://localhost) as well as the web app itself.
const ALLOWED_ORIGINS = [
  "capacitor://localhost",
  "https://localhost",
  "http://localhost",
  "https://www.jagodoo.com",
  "https://jagodoo.com",
];

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;

// Best-effort per-user limit. Memory is per serverless instance, so this
// slows down abuse but is not a hard cap; move to a shared store (e.g.
// Upstash Redis) if usage grows.
const RATE_LIMIT = 20;
const RATE_WINDOW_MS = 60 * 60 * 1000;
const hits = new Map();

function applyCors(req, res) {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
}

async function getUserId(req) {
  const auth = req.headers.authorization || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : null;
  if (!token || !SUPABASE_URL || !SUPABASE_ANON_KEY) return null;

  const userRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` },
  });
  if (!userRes.ok) return null;

  const user = await userRes.json();
  return user?.id || null;
}

function isRateLimited(userId) {
  const now = Date.now();
  const recent = (hits.get(userId) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (recent.length >= RATE_LIMIT) {
    hits.set(userId, recent);
    return true;
  }
  recent.push(now);
  hits.set(userId, recent);
  return false;
}

// Returns true when the request may proceed. Otherwise it has already sent
// the response (preflight, wrong method, not logged in, or rate limited).
export async function guard(req, res) {
  applyCors(req, res);
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return false;
  }
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return false;
  }

  const userId = await getUserId(req);
  if (!userId) {
    res.status(401).json({ error: "Please log in to use AI suggestions." });
    return false;
  }
  if (isRateLimited(userId)) {
    res.status(429).json({ error: "Too many AI requests. Try again later." });
    return false;
  }
  return true;
}

// Trim user input so it can't blow up the prompt size.
export function clip(value, max = 120) {
  return String(value ?? "").slice(0, max);
}
