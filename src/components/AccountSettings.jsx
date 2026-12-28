// Bottom of the Profile page: people you blocked, and deleting your account.

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabaseClient";
import { BLOCKS_CHANGED_EVENT, unblockUser } from "../lib/safety";

export default function AccountSettings({ userId }) {
  return (
    <>
      <BlockedPeople userId={userId} />
      <DeleteAccount />
    </>
  );
}

function BlockedPeople({ userId }) {
  const [people, setPeople] = useState([]);

  useEffect(() => {
    if (!userId) return;
    const load = async () => {
      const { data: rows } = await supabase
        .from("user_blocks")
        .select("blocked_id")
        .eq("blocker_id", userId);
      const ids = (rows || []).map((r) => r.blocked_id);
      if (!ids.length) return setPeople([]);
      const { data: profiles } = await supabase.from("public_profiles").select("id, full_name").in("id", ids);
      const nameById = new Map((profiles || []).map((p) => [p.id, p.full_name]));
      setPeople(ids.map((id) => ({ id, name: nameById.get(id) || "Someone" })));
    };
    load();
    window.addEventListener(BLOCKS_CHANGED_EVENT, load);
    return () => window.removeEventListener(BLOCKS_CHANGED_EVENT, load);
  }, [userId]);

  return (
    <div style={{ marginTop: "2.5rem" }}>
      <h3>Blocked people</h3>
      {people.length === 0 ? (
        <p style={{ color: "#475569" }}>You haven't blocked anyone.</p>
      ) : (
        people.map((p) => (
          <div key={p.id} style={styles.row}>
            <span>{p.name}</span>
            <button style={styles.small} onClick={() => unblockUser(p.id)}>
              Unblock
            </button>
          </div>
        ))
      )}
    </div>
  );
}

function DeleteAccount() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function remove() {
    setBusy(true);
    setError("");
    const { error } = await supabase.rpc("delete_my_account");
    if (error) {
      setError("Couldn't delete your account: " + error.message);
      setBusy(false);
      return;
    }
    await supabase.auth.signOut();
    alert("Your account and your data have been deleted.");
    navigate("/", { replace: true });
  }

  return (
    <div style={styles.danger}>
      <h3 style={{ marginTop: 0, color: "#991b1b" }}>Delete my account</h3>
      {!open ? (
        <button style={styles.dangerBtn} onClick={() => setOpen(true)}>
          Delete my account…
        </button>
      ) : (
        <>
          <p style={{ marginTop: 0 }}>This deletes, for good:</p>
          <ul style={{ marginTop: 0 }}>
            <li>your profile and login</li>
            <li>your tasks and all your chats</li>
            <li>reviews about you</li>
          </ul>
          <p>
            Reviews you wrote about others stay, without your name. Tasks you were helping with
            open again for the person who posted them.
          </p>
          <p>
            Type <strong>DELETE</strong> to confirm.
          </p>
          <input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            style={styles.input}
            autoComplete="off"
          />
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            <button style={styles.small} onClick={() => setOpen(false)} disabled={busy}>
              Keep my account
            </button>
            <button
              style={{ ...styles.dangerBtn, opacity: typed === "DELETE" ? 1 : 0.5 }}
              disabled={typed !== "DELETE" || busy}
              onClick={remove}
            >
              {busy ? "Deleting…" : "Delete everything"}
            </button>
          </div>
          {error && <p style={{ color: "#b91c1c" }}>{error}</p>}
        </>
      )}
    </div>
  );
}

const styles = {
  row: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "0.5rem 0.75rem",
    border: "1px solid #e2e8f0",
    borderRadius: 8,
    marginBottom: 6,
  },
  small: {
    padding: "0.35rem 0.8rem",
    borderRadius: 8,
    border: "1px solid #cbd5e1",
    background: "white",
    color: "#0f172a",
    fontWeight: 600,
    cursor: "pointer",
  },
  danger: {
    marginTop: "2.5rem",
    padding: "1rem",
    border: "1px solid #fecaca",
    borderRadius: 12,
    background: "#fef2f2",
  },
  dangerBtn: {
    padding: "0.5rem 1rem",
    borderRadius: 8,
    border: "none",
    background: "#dc2626",
    color: "white",
    fontWeight: 700,
    cursor: "pointer",
  },
  input: {
    padding: "0.5rem",
    borderRadius: 8,
    border: "1px solid #fca5a5",
    width: 160,
  },
};
