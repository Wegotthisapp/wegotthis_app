// Shown in a task chat: what stage the task is at between these two people,
// and the next thing each of them can do (accept, confirm done, review).

import { useEffect, useState } from "react";
import {
  acceptHelper,
  releaseTask,
  confirmTaskDone,
  leaveReview,
  loadMyReview,
} from "../lib/taskFlow";
import { useT } from "../i18n";

export default function TaskFlowPanel({ task, meId, peerId, peerName, onChanged }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!task || !meId) return null;

  const iAmOwner = task.user_id === meId;
  const status = task.status || "open";
  const helperId = task.assigned_helper_id;
  const isPair = helperId && (iAmOwner ? peerId === helperId : meId === helperId);
  const name = peerName || (iAmOwner ? t("flow.thisPerson") : t("flow.thePoster"));

  async function run(action, question) {
    if (question && !window.confirm(question)) return;
    setBusy(true);
    setError("");
    try {
      await action();
      await onChanged?.();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  let body = null;

  if (status === "open") {
    body = iAmOwner ? (
      peerId ? (
        <>
          <p style={styles.text}>
            {t("flow.agreed", { name })}
          </p>
          <button
            style={styles.primary}
            disabled={busy}
            onClick={() =>
              run(
                () => acceptHelper(task.id, peerId),
                t("flow.acceptQ", { name, title: task.title })
              )
            }
          >
            {t("flow.accept", { name })}
          </button>
        </>
      ) : null
    ) : (
      <p style={styles.text}>
        {t("flow.waitAccept", { name })}
      </p>
    );
  } else if (status === "in_progress" && isPair) {
    const ownerDone = !!task.owner_confirmed_at;
    const helperDone = !!task.helper_confirmed_at;
    const iConfirmed = iAmOwner ? ownerDone : helperDone;
    body = (
      <>
        <p style={styles.text}>
          {iAmOwner ? t("flow.helpingYou", { name }) : t("flow.youHelp", { name })} {t("flow.bothPress")}
        </p>
        <div style={styles.ticks}>
          <span style={tick(ownerDone)}>{ownerDone ? "✓" : "…"} {t("flow.posterOk")}</span>
          <span style={tick(helperDone)}>{helperDone ? "✓" : "…"} {t("flow.helperOk")}</span>
        </div>
        <div style={styles.row}>
          {!iConfirmed ? (
            <button
              style={styles.primary}
              disabled={busy}
              onClick={() => run(() => confirmTaskDone(task.id), t("flow.confirmQ"))}
            >
              {t("flow.confirm")}
            </button>
          ) : (
            <span style={styles.waiting}>{t("flow.waiting", { name })}</span>
          )}
          <button
            style={styles.secondary}
            disabled={busy}
            onClick={() =>
              run(
                () => releaseTask(task.id),
                iAmOwner
                  ? t("flow.takeBackQ", { name })
                  : t("flow.backOutQ")
              )
            }
          >
            {iAmOwner ? t("flow.takeBack") : t("flow.backOut")}
          </button>
        </div>
      </>
    );
  } else if (status === "in_progress") {
    body = (
      <p style={styles.text}>
        {iAmOwner
          ? t("flow.otherHelperOwner")
          : t("flow.otherHelper")}
      </p>
    );
  } else if (status === "completed" && isPair) {
    body = <ReviewBox taskId={task.id} meId={meId} name={name} />;
  } else if (status === "completed") {
    body = <p style={styles.text}>{t("flow.completed")}</p>;
  } else if (status === "cancelled") {
    body = <p style={styles.text}>{t("flow.cancelled")}</p>;
  }

  if (!body) return null;

  return (
    <div style={styles.box}>
      {body}
      {error && <p style={styles.error}>{error}</p>}
    </div>
  );
}

function ReviewBox({ taskId, meId, name }) {
  const t = useT();
  const [existing, setExisting] = useState(undefined);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    loadMyReview(taskId, meId).then((r) => alive && setExisting(r));
    return () => {
      alive = false;
    };
  }, [taskId, meId]);

  if (existing === undefined) return <p style={styles.text}>{t("review.done")}</p>;

  if (existing) {
    return (
      <p style={styles.text}>
        {t("review.gave", { name })} <Stars value={existing.rating} />. {t("review.thanks")}
      </p>
    );
  }

  async function submit() {
    if (!rating) {
      setError(t("review.chooseStars"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      await leaveReview(taskId, rating, comment);
      setExisting(await loadMyReview(taskId, meId));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <p style={styles.text}>{t("review.how", { name })}</p>
      <div style={{ display: "flex", gap: 4, marginBottom: 8 }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-label={t("review.star", { n })}
            onClick={() => setRating(n)}
            style={{ ...styles.star, color: n <= rating ? "#f59e0b" : "#cbd5e1" }}
          >
            ★
          </button>
        ))}
      </div>
      <textarea
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        maxLength={1000}
        rows={3}
        placeholder={t("review.placeholder")}
        style={styles.textarea}
      />
      <button style={styles.primary} disabled={busy} onClick={submit}>
        {t("review.post")}
      </button>
      {error && <p style={styles.error}>{error}</p>}
    </>
  );
}

export function Stars({ value }) {
  const t = useT();
  const v = Math.round(Number(value) || 0);
  return (
    <span aria-label={t("review.outOf", { n: v })} style={{ color: "#f59e0b", whiteSpace: "nowrap" }}>
      {"★".repeat(v)}
      <span style={{ color: "#cbd5e1" }}>{"★".repeat(5 - v)}</span>
    </span>
  );
}

const tick = (done) => ({
  padding: "4px 10px",
  borderRadius: 999,
  fontSize: 13,
  fontWeight: 700,
  background: done ? "#dcfce7" : "#f1f5f9",
  color: done ? "#166534" : "#64748b",
});

const styles = {
  box: {
    marginTop: 16,
    border: "2px solid #c7d2fe",
    background: "#eef2ff",
    borderRadius: 18,
    padding: 16,
  },
  text: { margin: "0 0 10px 0", color: "#1e293b", lineHeight: 1.5 },
  ticks: { display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 },
  row: { display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" },
  primary: {
    padding: "10px 16px",
    borderRadius: 999,
    border: "none",
    background: "#4f46e5",
    color: "white",
    fontWeight: 800,
    cursor: "pointer",
  },
  secondary: {
    padding: "10px 16px",
    borderRadius: 999,
    border: "1px solid #c7d2fe",
    background: "white",
    color: "#4338ca",
    fontWeight: 700,
    cursor: "pointer",
  },
  waiting: { color: "#475569", fontWeight: 600 },
  star: { fontSize: 28, lineHeight: 1, border: "none", background: "none", cursor: "pointer", padding: 0 },
  textarea: {
    width: "100%",
    boxSizing: "border-box",
    padding: 10,
    borderRadius: 12,
    border: "1px solid #c7d2fe",
    marginBottom: 8,
    fontFamily: "inherit",
  },
  error: { color: "#b91c1c", margin: "8px 0 0 0" },
};
