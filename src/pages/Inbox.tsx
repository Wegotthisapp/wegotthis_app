import React, { useEffect, useMemo, useState } from "react";
import { fetchInbox, type InboxRow } from "../data/inbox";
import { useAuth } from "../auth/useAuth";
import { useNavigate } from "react-router-dom";

type Tab = "mine" | "responded";

export default function Inbox() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [rows, setRows] = useState<InboxRow[]>([]);
  const [tab, setTab] = useState<Tab>("mine");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    async function run() {
      if (!user?.id) return;
      setLoading(true);
      try {
        const r = await fetchInbox(user.id);
        if (alive) setRows(r);
      } finally {
        if (alive) setLoading(false);
      }
    }
    run();
    return () => {
      alive = false;
    };
  }, [user?.id]);

  const { myTasks, respondedTasks } = useMemo(() => {
    const mine: InboxRow[] = [];
    const responded: InboxRow[] = [];
    for (const r of rows) {
      if (r.task_owner_id === user?.id) mine.push(r);
      else responded.push(r);
    }
    return { myTasks: mine, respondedTasks: responded };
  }, [rows, user?.id]);

  const active = tab === "mine" ? myTasks : respondedTasks;

  // How many task chats you have with each person (across both tabs).
  const chatsPerPerson = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows) m.set(r.other_user_id, (m.get(r.other_user_id) ?? 0) + 1);
    return m;
  }, [rows]);

  return (
    <div style={styles.page}>
      <div style={styles.header}>
        <h1 style={styles.title}>Inbox</h1>

        <div style={styles.tabs}>
          <button
            style={tab === "mine" ? styles.tabActive : styles.tab}
            onClick={() => setTab("mine")}
          >
            My tasks
          </button>
          <button
            style={tab === "responded" ? styles.tabActive : styles.tab}
            onClick={() => setTab("responded")}
          >
            Tasks I responded to
          </button>
        </div>
      </div>

      <div style={styles.subhead}>
        {tab === "mine" ? "Chats on tasks you posted" : "Chats on tasks you responded to"}
      </div>

      <div style={styles.list}>
        {loading ? (
          <div style={styles.empty}>Loading…</div>
        ) : active.length === 0 ? (
          <div style={styles.empty}>No chats yet.</div>
        ) : (
          active.map((r) => (
            <InboxRowItem
              key={`${r.task_id}:${r.conversation_id}`}
              row={r}
              isMine={r.task_owner_id === user?.id}
              chatsWithPerson={chatsPerPerson.get(r.other_user_id) ?? 1}
              onOpen={() =>
                navigate(`/chat/task/${r.task_id}/user/${r.other_user_id}`)
              }
            />
          ))
        )}
      </div>
    </div>
  );
}

function InboxRowItem({
  row,
  isMine,
  chatsWithPerson,
  onOpen,
}: {
  row: InboxRow;
  isMine: boolean;
  chatsWithPerson: number;
  onOpen: () => void;
}) {
  const tone = getTone(isMine);
  // Same person = same colour in every chat, so it's easy to spot at a glance.
  const color = personColor(row.other_user_id);
  const name = row.other_user_name || "Someone";
  const unread = row.unread_count ?? 0;

  return (
    <button
      onClick={onOpen}
      style={{
        ...styles.card,
        borderColor: tone.cardBorder,
        boxShadow: `inset 5px 0 0 ${color.strong}`,
      }}
    >
      <div style={styles.cardTop}>
        <div style={{ display: "flex", gap: 12, minWidth: 0 }}>
          <div
            style={{
              ...styles.avatar,
              background: color.soft,
              color: color.strong,
              borderColor: color.strong,
            }}
          >
            {row.other_user_avatar ? (
              <img src={row.other_user_avatar} alt="" style={styles.avatarImg} />
            ) : (
              name.charAt(0).toUpperCase()
            )}
          </div>

          <div style={styles.cardBody}>
            <div style={{ ...styles.personLine, color: color.strong }}>
              {name}
              {chatsWithPerson > 1 && (
                <span style={styles.personCount}> · {chatsWithPerson} chats</span>
              )}
            </div>
            <div style={styles.cardTitle}>{row.task_title}</div>

            <div style={{ ...styles.cardPreview, fontWeight: unread ? 700 : 400 }}>
              {row.last_message_text ?? "No messages yet"}
            </div>

            <div style={styles.cardMeta}>
              {row.last_message_at
                ? new Date(row.last_message_at).toLocaleString()
                : "—"}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8 }}>
          <TaskChip isMine={isMine} />
          {unread > 0 && <span style={styles.unread}>{unread}</span>}
        </div>
      </div>
    </button>
  );
}

// Fixed palette, picked by a hash of the user id: stable across sessions.
const PERSON_COLORS = [
  { strong: "#2563eb", soft: "#dbeafe" },
  { strong: "#db2777", soft: "#fce7f3" },
  { strong: "#059669", soft: "#d1fae5" },
  { strong: "#d97706", soft: "#fef3c7" },
  { strong: "#7c3aed", soft: "#ede9fe" },
  { strong: "#dc2626", soft: "#fee2e2" },
  { strong: "#0891b2", soft: "#cffafe" },
  { strong: "#65a30d", soft: "#ecfccb" },
];

function personColor(userId: string) {
  let h = 0;
  for (let i = 0; i < userId.length; i++) h = (h * 31 + userId.charCodeAt(i)) >>> 0;
  return PERSON_COLORS[h % PERSON_COLORS.length];
}

function TaskChip({ isMine }: { isMine: boolean }) {
  const label = isMine ? "My request" : "Request";
  const tone = getTone(isMine);

  return (
    <span
      style={{
        ...styles.chip,
        background: tone.chipBg,
        borderColor: tone.chipBorder,
        color: tone.chipText,
      }}
    >
      {label}
    </span>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    maxWidth: 900,
    margin: "0 auto",
    padding: 24,
    backgroundImage: "linear-gradient(180deg, #f8fafc 0%, #ffffff 60%)",
    borderRadius: 24,
  },
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 16,
    flexWrap: "wrap",
  },
  title: {
    margin: 0,
    fontSize: 24,
    fontWeight: 900,
    letterSpacing: "-0.02em",
    color: "#0f172a",
  },
  subhead: {
    marginTop: 8,
    color: "#64748b",
    fontSize: 13,
    fontWeight: 600,
  },
  tabs: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    background: "rgba(255,255,255,0.9)",
    border: "1px solid #e2e8f0",
    borderRadius: 999,
    padding: 4,
    boxShadow: "0 2px 6px rgba(15, 23, 42, 0.06)",
  },
  tab: {
    padding: "8px 12px",
    borderRadius: 999,
    border: "none",
    background: "transparent",
    color: "#334155",
    fontWeight: 700,
    cursor: "pointer",
  },
  tabActive: {
    padding: "8px 12px",
    borderRadius: 999,
    border: "none",
    background: "#0f172a",
    color: "white",
    fontWeight: 700,
    cursor: "pointer",
  },
  list: {
    marginTop: 16,
    display: "flex",
    flexDirection: "column",
    gap: 12,
  },
  empty: {
    padding: 16,
    borderRadius: 14,
    border: "1px solid #e2e8f0",
    background: "white",
    color: "#64748b",
  },
  card: {
    width: "100%",
    textAlign: "left",
    borderRadius: 16,
    border: "1px solid #e2e8f0",
    background: "white",
    padding: 16,
    boxShadow: "0 10px 20px rgba(15, 23, 42, 0.06)",
    cursor: "pointer",
    transition: "transform 150ms ease, box-shadow 150ms ease",
  },
  cardTop: {
    display: "flex",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  cardBody: {
    minWidth: 0,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: 800,
    color: "#0f172a",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  cardPreview: {
    marginTop: 6,
    color: "#475569",
    fontSize: 14,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  avatar: {
    width: 40,
    height: 40,
    flexShrink: 0,
    borderRadius: "50%",
    border: "2px solid",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontWeight: 800,
    overflow: "hidden",
  },
  avatarImg: { width: "100%", height: "100%", objectFit: "cover" },
  personLine: {
    fontSize: 13,
    fontWeight: 800,
    marginBottom: 2,
  },
  personCount: { color: "#64748b", fontWeight: 600 },
  unread: {
    minWidth: 22,
    height: 22,
    borderRadius: 999,
    background: "#ef4444",
    color: "white",
    fontSize: 12,
    fontWeight: 800,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "0 6px",
  },
  cardMeta: {
    marginTop: 8,
    color: "#94a3b8",
    fontSize: 12,
    fontWeight: 600,
  },
  chip: {
    borderRadius: 999,
    border: "1px solid #cbd5f5",
    background: "#eef2ff",
    color: "#4338ca",
    fontSize: 12,
    fontWeight: 800,
    padding: "6px 10px",
    whiteSpace: "nowrap",
  },
};

function getTone(isMine: boolean) {
  if (isMine) {
    return {
      cardBg: "#ffffff",
      cardBorder: "#ede9fe",
      chipBg: "#ede9fe",
      chipBorder: "#ddd6fe",
      chipText: "#6d28d9",
      strip: "#c4b5fd",
    };
  }
  return {
    cardBg: "#ffffff",
    cardBorder: "#bfdbfe",
    chipBg: "#dbeafe",
    chipBorder: "#93c5fd",
    chipText: "#1d4ed8",
    strip: "#38bdf8",
  };
}
