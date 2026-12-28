import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabaseClient";
import { useAuth } from "../auth/useAuth";
import { isAvailableNow, loadMatchProfile, matchTask } from "../lib/matching";
import { currentLang, translate, useT, useLabels } from "../i18n";
import { formatAway } from "../i18n/format";
import { BLOCKS_CHANGED_EVENT, getBlockedIds } from "../lib/safety";

export const PROFILE_SAVED_EVENT = "jagodoo:profile-saved";

// Pops up when someone nearby posts a request that fits this helper, while
// the app is open. (Phone notifications when the app is closed come later
// and need push setup with Apple/Google.)
export default function MatchNotifier() {
  const { user } = useAuth();
  const t = useT();
  const labels = useLabels();
  const navigate = useNavigate();
  const [toasts, setToasts] = useState([]);
  const profileRef = useRef(null);
  const blockedRef = useRef(new Set());

  // People I blocked never pop up.
  useEffect(() => {
    if (!user?.id) return;
    const load = () => getBlockedIds().then((ids) => (blockedRef.current = ids));
    load();
    window.addEventListener(BLOCKS_CHANGED_EVENT, load);
    return () => window.removeEventListener(BLOCKS_CHANGED_EVENT, load);
  }, [user?.id]);

  // Keep the helper's matching settings fresh.
  useEffect(() => {
    if (!user?.id) {
      profileRef.current = null;
      return;
    }
    let alive = true;
    const refresh = () =>
      loadMatchProfile(user.id).then((p) => {
        if (alive) profileRef.current = p;
      });
    refresh();
    window.addEventListener(PROFILE_SAVED_EVENT, refresh);
    return () => {
      alive = false;
      window.removeEventListener(PROFILE_SAVED_EVENT, refresh);
    };
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) return;

    const channel = supabase
      .channel("new-requests")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "tasks" }, (payload) => {
        const profile = profileRef.current;
        const task = payload.new;
        if (!profile || profile.notify_matches === false || !isAvailableNow(profile)) return;
        const match = matchTask(profile, task);
        if (!match) return;
        if (blockedRef.current.has(task.user_id)) return;

        setToasts((prev) => [...prev.filter((t) => t.task.id !== task.id), { task, distance: match.distance }].slice(-3));

        // A system notification too, if the browser allows it and the tab is in the background.
        if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.hidden) {
          try {
            const tt = (k, v) => translate(currentLang(), k, v);
            const n = new Notification(tt("match.kicker"), {
              body: `${task.title} · ${formatAway(tt, match.distance)}`,
              tag: task.id,
            });
            n.onclick = () => {
              window.focus();
              navigate(`/task/${task.id}`);
            };
          } catch {
            /* not supported here */
          }
        }
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id, navigate]);

  const dismiss = (id) => setToasts((prev) => prev.filter((t) => t.task.id !== id));

  if (!toasts.length) return null;

  return (
    <div style={styles.stack}>
      {toasts.map(({ task, distance }) => (
        <div key={task.id} style={styles.toast} role="status">
          <div style={styles.kicker}>{t("match.kicker")} · {formatAway(t, distance)}</div>
          <div style={styles.title}>{task.title}</div>
          {task.category && <div style={styles.meta}>{labels.category(task.category)}{task.location_text ? ` · ${task.location_text}` : ""}</div>}
          <div style={styles.actions}>
            <button
              style={styles.primary}
              onClick={() => {
                dismiss(task.id);
                navigate(`/chat/task/${task.id}/user/${task.user_id}`);
              }}
            >
              {t("match.chatNow")}
            </button>
            <button
              style={styles.secondary}
              onClick={() => {
                dismiss(task.id);
                navigate(`/task/${task.id}`);
              }}
            >
              {t("match.see")}
            </button>
            <button style={styles.close} onClick={() => dismiss(task.id)} aria-label={t("match.dismiss")}>
              ×
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

const styles = {
  stack: {
    position: "fixed",
    right: 16,
    bottom: 16,
    left: 16,
    zIndex: 2000,
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-end",
    gap: 10,
    pointerEvents: "none",
  },
  toast: {
    pointerEvents: "auto",
    width: "100%",
    maxWidth: 360,
    boxSizing: "border-box",
    background: "white",
    border: "1px solid #bfdbfe",
    borderLeft: "5px solid #2563eb",
    borderRadius: 14,
    padding: 14,
    boxShadow: "0 12px 30px rgba(15, 23, 42, 0.18)",
    color: "#0f172a",
  },
  kicker: { fontSize: 12, fontWeight: 800, color: "#2563eb" },
  title: { fontSize: 16, fontWeight: 800, marginTop: 4 },
  meta: { fontSize: 13, color: "#64748b", marginTop: 2 },
  actions: { display: "flex", gap: 8, marginTop: 10, alignItems: "center" },
  primary: {
    padding: "8px 12px",
    borderRadius: 999,
    border: "none",
    background: "#2563eb",
    color: "white",
    fontWeight: 800,
    cursor: "pointer",
  },
  secondary: {
    padding: "8px 12px",
    borderRadius: 999,
    border: "1px solid #cbd5e1",
    background: "white",
    color: "#0f172a",
    fontWeight: 700,
    cursor: "pointer",
  },
  close: {
    marginLeft: "auto",
    border: "none",
    background: "transparent",
    fontSize: 20,
    color: "#64748b",
    cursor: "pointer",
  },
};
