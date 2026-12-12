import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/useAuth";
import { formatKm, hasMatchSetup, loadMatchProfile, loadMatchingTasks } from "../lib/matching";

// Home page list of open requests that fit the logged-in helper.
export default function RequestsForYou() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [state, setState] = useState({ loading: true, profile: null, tasks: [], error: "" });

  useEffect(() => {
    if (!user?.id) return;
    let alive = true;
    (async () => {
      try {
        const profile = await loadMatchProfile(user.id);
        const tasks = await loadMatchingTasks(profile);
        if (alive) setState({ loading: false, profile, tasks, error: "" });
      } catch (e) {
        if (alive) setState({ loading: false, profile: null, tasks: [], error: e?.message || "Could not load." });
      }
    })();
    return () => {
      alive = false;
    };
  }, [user?.id]);

  if (!user?.id || state.loading) return null;

  return (
    <section style={styles.box}>
      <div style={styles.head}>
        <h2 style={styles.title}>Requests for you</h2>
        {state.profile && hasMatchSetup(state.profile) && (
          <span style={styles.sub}>within {Number(state.profile.max_radius_km) || 5} km of your area</span>
        )}
      </div>

      {state.error ? (
        <p style={styles.muted}>{state.error}</p>
      ) : !hasMatchSetup(state.profile) ? (
        <p style={styles.muted}>
          Tell us where and how you can help, and we'll show matching requests here and let you know
          when new ones are posted.{" "}
          <Link to="/profile#get-matched">Set it up in your profile</Link>
        </p>
      ) : state.tasks.length === 0 ? (
        <p style={styles.muted}>
          No matching requests right now. You'll get a pop-up when one is posted.{" "}
          <Link to="/profile#get-matched">Change what you match</Link>
        </p>
      ) : (
        <div style={styles.list}>
          {state.tasks.slice(0, 10).map((t) => (
            <div key={t.id} style={styles.card}>
              <div style={{ minWidth: 0 }}>
                <div style={styles.cardTitle}>{t.title}</div>
                <div style={styles.meta}>
                  {[t.category, formatKm(t.distance_km), t.location_text].filter(Boolean).join(" · ")}
                </div>
              </div>
              <div style={styles.actions}>
                <button style={styles.primary} onClick={() => navigate(`/chat/task/${t.id}/user/${t.user_id}`)}>
                  Chat
                </button>
                <button style={styles.secondary} onClick={() => navigate(`/task/${t.id}`)}>
                  View
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

const styles = {
  box: {
    marginTop: "2rem",
    border: "1px solid #bfdbfe",
    background: "#f8fbff",
    borderRadius: 16,
    padding: 16,
  },
  head: { display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" },
  title: { margin: 0, fontSize: 20 },
  sub: { color: "#64748b", fontSize: 13, fontWeight: 600 },
  muted: { color: "#475569", margin: "8px 0 0 0" },
  list: { display: "flex", flexDirection: "column", gap: 8, marginTop: 12 },
  card: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    background: "white",
    border: "1px solid #e2e8f0",
    borderRadius: 12,
    padding: "10px 12px",
  },
  cardTitle: { fontWeight: 800, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  meta: { color: "#64748b", fontSize: 13, marginTop: 2 },
  actions: { display: "flex", gap: 6, flexShrink: 0 },
  primary: {
    padding: "6px 12px",
    borderRadius: 999,
    border: "none",
    background: "#2563eb",
    color: "white",
    fontWeight: 800,
    cursor: "pointer",
  },
  secondary: {
    padding: "6px 12px",
    borderRadius: 999,
    border: "1px solid #cbd5e1",
    background: "white",
    fontWeight: 700,
    cursor: "pointer",
  },
};
