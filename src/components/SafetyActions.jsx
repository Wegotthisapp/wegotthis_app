// "Report" and "Block" buttons for a person (and optionally the task they posted).

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/useAuth";
import {
  REPORT_REASONS,
  BLOCKS_CHANGED_EVENT,
  getBlockedIds,
  blockUser,
  unblockUser,
  sendReport,
} from "../lib/safety";

export default function SafetyActions({ userId, userName, taskId, showBlock = true, compact = false }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [blocked, setBlocked] = useState(false);
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!user?.id || !userId) return;
    const load = () => getBlockedIds().then((ids) => setBlocked(ids.has(userId)));
    load();
    window.addEventListener(BLOCKS_CHANGED_EVENT, load);
    return () => window.removeEventListener(BLOCKS_CHANGED_EVENT, load);
  }, [user?.id, userId]);

  if (!userId || user?.id === userId) return null;

  const name = userName || "this person";

  async function toggleBlock() {
    if (!user?.id) return navigate("/login");
    try {
      if (blocked) {
        await unblockUser(userId);
        setNotice(`${name} is unblocked.`);
      } else {
        if (
          !window.confirm(
            `Block ${name}? You won't be able to message each other, and you won't see their tasks. You can unblock them in your Profile.`
          )
        )
          return;
        await blockUser(userId);
        setNotice(`${name} is blocked.`);
      }
    } catch (e) {
      setNotice(e.message);
    }
  }

  return (
    <>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <button
          type="button"
          style={compact ? styles.linkBtn : styles.btn}
          onClick={() => (user?.id ? setOpen(true) : navigate("/login"))}
        >
          Report
        </button>
        {showBlock && (
          <button type="button" style={compact ? styles.linkBtn : styles.btn} onClick={toggleBlock}>
            {blocked ? "Unblock" : "Block"}
          </button>
        )}
        {notice && <span style={{ fontSize: 13, color: "#475569" }}>{notice}</span>}
      </div>
      {open && (
        <ReportDialog
          name={name}
          onClose={() => setOpen(false)}
          onSend={async (reason, details) => {
            await sendReport({ reportedUserId: userId, taskId, reason, details });
            setOpen(false);
            setNotice("Thank you. We'll look at your report.");
          }}
        />
      )}
    </>
  );
}

function ReportDialog({ name, onClose, onSend }) {
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    if (!reason) return setError("Choose a reason.");
    setBusy(true);
    setError("");
    try {
      await onSend(reason, details);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div style={styles.backdrop} onClick={onClose}>
      <form style={styles.dialog} onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h3 style={{ marginTop: 0 }}>Report {name}</h3>
        <p style={{ color: "#475569", marginTop: 0 }}>
          Reports are private. {name} won't know who reported them.
        </p>
        {REPORT_REASONS.map((r) => (
          <label key={r.key} style={styles.option}>
            <input
              type="radio"
              name="reason"
              value={r.key}
              checked={reason === r.key}
              onChange={() => setReason(r.key)}
            />{" "}
            {r.label}
          </label>
        ))}
        <textarea
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          maxLength={2000}
          rows={3}
          placeholder="What happened? (optional)"
          style={styles.textarea}
        />
        <p style={{ fontSize: 13, color: "#64748b", margin: "0 0 10px 0" }}>
          If someone is in danger, call the emergency number 112.
        </p>
        {error && <p style={{ color: "#b91c1c" }}>{error}</p>}
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button type="button" style={styles.btn} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" style={styles.primary} disabled={busy}>
            Send report
          </button>
        </div>
      </form>
    </div>
  );
}

const styles = {
  btn: {
    padding: "6px 12px",
    borderRadius: 999,
    border: "1px solid #e2e8f0",
    background: "white",
    color: "#475569",
    fontWeight: 600,
    fontSize: 13,
    cursor: "pointer",
  },
  linkBtn: {
    padding: 0,
    border: "none",
    background: "none",
    color: "#64748b",
    textDecoration: "underline",
    fontSize: 13,
    cursor: "pointer",
  },
  primary: {
    padding: "8px 14px",
    borderRadius: 999,
    border: "none",
    background: "#dc2626",
    color: "white",
    fontWeight: 700,
    cursor: "pointer",
  },
  backdrop: {
    position: "fixed",
    inset: 0,
    background: "rgba(15,23,42,0.45)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2000,
    padding: 16,
  },
  dialog: {
    background: "white",
    borderRadius: 16,
    padding: 20,
    width: "100%",
    maxWidth: 440,
    maxHeight: "90vh",
    overflowY: "auto",
  },
  option: { display: "block", padding: "6px 0", cursor: "pointer" },
  textarea: {
    width: "100%",
    boxSizing: "border-box",
    padding: 10,
    borderRadius: 10,
    border: "1px solid #e2e8f0",
    margin: "8px 0",
    fontFamily: "inherit",
  },
};
