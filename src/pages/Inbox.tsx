import React, { useEffect, useMemo, useState } from "react";
import { chatStage, fetchInbox, personColor, type InboxRow } from "../data/inbox";
import { useAuth } from "../auth/useAuth";
import { useLocation, useNavigate } from "react-router-dom";
import { useLang, useDates, noteText } from "../i18n";

type Tab = "mine" | "responded" | "archive";
type ArchiveView = "requested" | "helped" | "all";

// One of my posted tasks, with everyone who answered it.
type MyTaskGroup = {
  task_id: string;
  task_title: string;
  task_status: string;
  task_finished_at: string | null;
  assigned_helper_id: string | null;
  people: InboxRow[]; // one chat per person, newest first
  last_message_at: string | null;
  last_message_text: string | null;
  unread: number;
};

const time = (iso: string | null) => (iso ? Date.parse(iso) : 0);

function groupMyTasks(rows: InboxRow[]): MyTaskGroup[] {
  const byTask = new Map<string, MyTaskGroup>();
  for (const r of rows) {
    let g = byTask.get(r.task_id);
    if (!g) {
      g = {
        task_id: r.task_id,
        task_title: r.task_title,
        task_status: r.task_status,
        task_finished_at: r.task_finished_at,
        assigned_helper_id: r.assigned_helper_id,
        people: [],
        last_message_at: null,
        last_message_text: null,
        unread: 0,
      };
      byTask.set(r.task_id, g);
    }
    g.people.push(r);
    g.unread += r.unread_count ?? 0;
    if (time(r.last_message_at) > time(g.last_message_at)) {
      g.last_message_at = r.last_message_at;
      g.last_message_text = r.last_message_text;
    }
  }
  for (const g of byTask.values()) {
    g.people.sort((a, b) => time(b.last_message_at) - time(a.last_message_at));
  }
  return Array.from(byTask.values());
}

// Accepted tasks first, then open ones, then the fading (just finished) ones.
function rank(status: string, fading: boolean) {
  if (fading) return 2;
  return status === "in_progress" ? 0 : 1;
}

export default function Inbox() {
  const { user } = useAuth();
  const { t } = useLang();
  const navigate = useNavigate();
  const location = useLocation();

  const [rows, setRows] = useState<InboxRow[]>([]);
  const [tab, setTab] = useState<Tab>("mine");
  const [archiveView, setArchiveView] = useState<ArchiveView>("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  // When set, the list shows every current chat with this one person.
  // A chat's "See all chats" button opens the inbox already filtered.
  const [personId, setPersonId] = useState<string | null>(
    (location.state as { personId?: string } | null)?.personId ?? null
  );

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

  const data = useMemo(() => {
    const now = Date.now();
    const mineCurrent: InboxRow[] = [];
    const mineArchived: InboxRow[] = [];
    const respondedCurrent: InboxRow[] = [];
    const respondedArchived: InboxRow[] = [];

    for (const r of rows) {
      const archived = chatStage(r, now) === "archived";
      if (r.task_owner_id === user?.id) (archived ? mineArchived : mineCurrent).push(r);
      else (archived ? respondedArchived : respondedCurrent).push(r);
    }

    const myGroups = groupMyTasks(mineCurrent).sort((a, b) => {
      const ra = rank(a.task_status, chatStage(a.people[0], now) === "fading");
      const rb = rank(b.task_status, chatStage(b.people[0], now) === "fading");
      return ra - rb || time(b.last_message_at) - time(a.last_message_at);
    });

    // On top: tasks where I was accepted as the helper.
    const helperStatus = (r: InboxRow) =>
      r.task_status === "in_progress" && r.assigned_helper_id !== user?.id ? "taken" : r.task_status;
    respondedCurrent.sort((a, b) => {
      const ra = rank(helperStatus(a), chatStage(a, now) === "fading");
      const rb = rank(helperStatus(b), chatStage(b, now) === "fading");
      return ra - rb || time(b.last_message_at) - time(a.last_message_at);
    });

    // How many current chats I have with each person (shown as a number).
    const chatsPerPerson = new Map<string, number>();
    for (const r of [...mineCurrent, ...respondedCurrent]) {
      chatsPerPerson.set(r.other_user_id, (chatsPerPerson.get(r.other_user_id) ?? 0) + 1);
    }

    return {
      myGroups,
      respondedCurrent,
      archivedGroups: groupMyTasks(mineArchived),
      respondedArchived,
      chatsPerPerson,
      allCurrent: [...mineCurrent, ...respondedCurrent],
    };
  }, [rows, user?.id]);

  const openChat = (taskId: string, otherUserId: string) =>
    navigate(`/chat/task/${taskId}/user/${otherUserId}`);

  // Open my task on the accepted helper's chat, or else the latest one.
  const openMyTask = (g: MyTaskGroup) => {
    const helper = g.people.find((p) => p.other_user_id === g.assigned_helper_id);
    const target = helper ?? g.people[0];
    openChat(g.task_id, target.other_user_id);
  };

  const q = search.trim().toLowerCase();
  const matches = (...fields: (string | null | undefined)[]) =>
    !q || fields.some((f) => f && f.toLowerCase().includes(q));

  const renderResponded = (r: InboxRow, faded: boolean, allowPersonFilter = true) => (
    <RespondedItem
      key={`${r.task_id}:${r.conversation_id}`}
      row={r}
      faded={faded}
      status={
        r.task_owner_id !== user?.id && r.task_status === "in_progress" && r.assigned_helper_id !== user?.id
          ? "taken"
          : r.task_status
      }
      chatsWithPerson={data.chatsPerPerson.get(r.other_user_id) ?? 1}
      onShowPerson={allowPersonFilter ? () => setPersonId(r.other_user_id) : undefined}
      onOpen={() => openChat(r.task_id, r.other_user_id)}
    />
  );

  const renderMyTask = (g: MyTaskGroup, faded: boolean) => (
    <MyTaskItem key={g.task_id} group={g} faded={faded} onOpen={() => openMyTask(g)} />
  );

  let content: React.ReactNode;
  if (loading) {
    content = <div style={styles.empty}>{t("common.loading")}</div>;
  } else if (personId) {
    const list = data.allCurrent.filter((r) => r.other_user_id === personId);
    content = list.length ? (
      list.map((r) => renderResponded(r, chatStage(r) === "fading", false))
    ) : (
      <div style={styles.empty}>{t("inbox.emptyPerson")}</div>
    );
  } else if (tab === "mine") {
    content = data.myGroups.length ? (
      data.myGroups.map((g) => renderMyTask(g, chatStage(g.people[0]) === "fading"))
    ) : (
      <div style={styles.empty}>{t("inbox.emptyMine")}</div>
    );
  } else if (tab === "responded") {
    content = data.respondedCurrent.length ? (
      data.respondedCurrent.map((r) => renderResponded(r, chatStage(r) === "fading"))
    ) : (
      <div style={styles.empty}>{t("inbox.emptyResponded")}</div>
    );
  } else {
    // Archive: finished tasks, newest first, searchable.
    type Entry = { at: number; node: React.ReactNode };
    const entries: Entry[] = [];
    if (archiveView !== "helped") {
      for (const g of data.archivedGroups) {
        const names = g.people.map((p) => p.other_user_name).join(" ");
        if (matches(g.task_title, g.last_message_text, names))
          entries.push({ at: time(g.task_finished_at), node: renderMyTask(g, false) });
      }
    }
    if (archiveView !== "requested") {
      for (const r of data.respondedArchived) {
        if (matches(r.task_title, r.last_message_text, r.other_user_name))
          entries.push({ at: time(r.task_finished_at), node: renderResponded(r, false, false) });
      }
    }
    entries.sort((a, b) => b.at - a.at);
    content = entries.length ? (
      entries.map((e) => e.node)
    ) : (
      <div style={styles.empty}>{q ? t("inbox.noMatch") : t("inbox.archiveEmpty")}</div>
    );
  }

  const personName =
    personId && data.allCurrent.find((r) => r.other_user_id === personId)?.other_user_name;

  return (
    <div style={styles.page}>
      <div style={styles.header}>
        <h1 style={styles.title}>{t("inbox.title")}</h1>

        {!personId && (
          <div style={styles.tabs}>
            {(
              [
                ["mine", t("inbox.tabMine")],
                ["responded", t("inbox.tabResponded")],
                ["archive", t("inbox.tabArchive")],
              ] as [Tab, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                style={tab === key ? styles.tabActive : styles.tab}
                onClick={() => setTab(key)}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {personId ? (
        <div style={styles.personHeader}>
          <button style={styles.backLink} onClick={() => setPersonId(null)}>
            {t("inbox.allChats")}
          </button>
          <div style={{ ...styles.personHeaderName, color: personColor(personId).strong }}>
            {t("inbox.chatsWith", { name: personName || t("inbox.thisPerson") })}
          </div>
        </div>
      ) : tab === "archive" ? (
        <div style={styles.archiveBar}>
          <div style={styles.tabs}>
            {(
              [
                ["all", t("inbox.archiveAll")],
                ["requested", t("inbox.archiveRequested")],
                ["helped", t("inbox.archiveHelped")],
              ] as [ArchiveView, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                style={archiveView === key ? styles.tabActive : styles.tab}
                onClick={() => setArchiveView(key)}
              >
                {label}
              </button>
            ))}
          </div>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("inbox.search")}
            style={styles.search}
          />
        </div>
      ) : (
        <div style={styles.subhead}>
          {tab === "mine"
            ? t("inbox.subMine")
            : t("inbox.subResponded")}
        </div>
      )}

      <div style={styles.list}>{content}</div>
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  const { t } = useLang();
  const map: Record<string, [string, string, string]> = {
    in_progress: [t("pill.accepted"), "#dcfce7", "#166534"],
    taken: [t("pill.taken"), "#f1f5f9", "#64748b"],
    completed: [t("status.completed"), "#e2e8f0", "#334155"],
    cancelled: [t("status.cancelled"), "#fee2e2", "#991b1b"],
    open: [t("status.open"), "#eef2ff", "#4338ca"],
  };
  const [label, bg, fg] = map[status] ?? map.open;
  return <span style={{ ...styles.chip, background: bg, color: fg, borderColor: bg }}>{label}</span>;
}

function UnreadBadge({ count }: { count: number }) {
  return count > 0 ? <span style={styles.unread}>{count}</span> : null;
}

const fadedStyle: React.CSSProperties = { opacity: 0.5, filter: "grayscale(0.8)" };

function cardProps(onOpen: () => void) {
  return {
    role: "button",
    tabIndex: 0,
    onClick: onOpen,
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onOpen();
      }
    },
  };
}

// "My tasks": one card per task, no person colours. The people who answered
// are shown as tabs inside the chat.
function MyTaskItem({
  group,
  faded,
  onOpen,
}: {
  group: MyTaskGroup;
  faded: boolean;
  onOpen: () => void;
}) {
  const n = group.people.length;
  const { t, lang } = useLang();
  const { dateTime } = useDates();
  return (
    <div {...cardProps(onOpen)} style={{ ...styles.card, ...(faded ? fadedStyle : null) }}>
      <div style={styles.cardTop}>
        <div style={styles.cardBody}>
          <div style={styles.cardTitle}>{group.task_title}</div>
          <div style={styles.respondersLine}>
            {n === 1 ? t("inbox.oneResponded") : t("inbox.manyResponded", { n })}
          </div>
          <div style={{ ...styles.cardPreview, fontWeight: group.unread ? 700 : 400 }}>
            {noteText(lang, group.last_message_text) ?? t("inbox.noMessages")}
          </div>
          <div style={styles.cardMeta}>
            {group.last_message_at ? dateTime(group.last_message_at) : "—"}
          </div>
        </div>
        <div style={styles.cardSide}>
          <StatusPill status={group.task_status} />
          <UnreadBadge count={group.unread} />
        </div>
      </div>
    </div>
  );
}

// "Tasks I responded to": one card per chat, coloured by person.
function RespondedItem({
  row,
  faded,
  status,
  chatsWithPerson,
  onShowPerson,
  onOpen,
}: {
  row: InboxRow;
  faded: boolean;
  status: string;
  chatsWithPerson: number;
  onShowPerson?: () => void;
  onOpen: () => void;
}) {
  const { t, lang } = useLang();
  const { dateTime } = useDates();
  const color = personColor(row.other_user_id);
  const name = row.other_user_name || t("common.someone");
  const unread = row.unread_count ?? 0;

  return (
    <div
      {...cardProps(onOpen)}
      style={{
        ...styles.card,
        boxShadow: `inset 5px 0 0 ${color.strong}`,
        ...(faded ? fadedStyle : null),
      }}
    >
      <div style={styles.cardTop}>
        <div style={{ display: "flex", gap: 12, minWidth: 0 }}>
          <Avatar name={name} url={row.other_user_avatar} color={color} />
          <div style={styles.cardBody}>
            {chatsWithPerson > 1 && onShowPerson ? (
              <button
                type="button"
                title={t("inbox.showAll", { n: chatsWithPerson, name })}
                onClick={(e) => {
                  e.stopPropagation();
                  onShowPerson();
                }}
                style={{ ...styles.personLine, ...styles.personButton, color: color.strong }}
              >
                {name}
                <span style={{ ...styles.personBadge, background: color.strong }}>
                  {chatsWithPerson}
                </span>
              </button>
            ) : (
              <div style={{ ...styles.personLine, color: color.strong }}>{name}</div>
            )}
            <div style={styles.cardTitle}>{row.task_title}</div>
            <div style={{ ...styles.cardPreview, fontWeight: unread ? 700 : 400 }}>
              {noteText(lang, row.last_message_text) ?? t("inbox.noMessages")}
            </div>
            <div style={styles.cardMeta}>
              {row.last_message_at ? dateTime(row.last_message_at) : "—"}
            </div>
          </div>
        </div>
        <div style={styles.cardSide}>
          <StatusPill status={status} />
          <UnreadBadge count={unread} />
        </div>
      </div>
    </div>
  );
}

function Avatar({
  name,
  url,
  color,
}: {
  name: string;
  url: string | null;
  color: { strong: string; soft: string };
}) {
  return (
    <div style={{ ...styles.avatar, background: color.soft, color: color.strong, borderColor: color.strong }}>
      {url ? <img src={url} alt="" style={styles.avatarImg} /> : name.charAt(0).toUpperCase()}
    </div>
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
    gap: 4,
    flexWrap: "wrap",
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
  archiveBar: {
    marginTop: 12,
    display: "flex",
    gap: 12,
    flexWrap: "wrap",
    alignItems: "center",
  },
  search: {
    flex: "1 1 200px",
    padding: "9px 14px",
    borderRadius: 999,
    border: "1px solid #e2e8f0",
    fontSize: 14,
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
    boxSizing: "border-box",
    textAlign: "left",
    borderRadius: 16,
    border: "1px solid #e2e8f0",
    background: "white",
    padding: 16,
    cursor: "pointer",
    transition: "opacity 150ms ease",
  },
  cardTop: {
    display: "flex",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  cardSide: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-end",
    gap: 8,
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
  respondersLine: {
    marginTop: 4,
    fontSize: 13,
    color: "#64748b",
    fontWeight: 600,
  },
  cardPreview: {
    marginTop: 6,
    color: "#475569",
    fontSize: 14,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  cardMeta: {
    marginTop: 8,
    color: "#94a3b8",
    fontSize: 12,
    fontWeight: 600,
  },
  chip: {
    borderRadius: 999,
    border: "1px solid",
    fontSize: 12,
    fontWeight: 800,
    padding: "5px 10px",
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
  personButton: {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    padding: 0,
    border: "none",
    background: "transparent",
    cursor: "pointer",
  },
  personBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 999,
    color: "white",
    fontSize: 12,
    fontWeight: 800,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "0 6px",
  },
  personHeader: {
    marginTop: 12,
    display: "flex",
    alignItems: "center",
    gap: 12,
    flexWrap: "wrap",
  },
  personHeaderName: { fontSize: 15, fontWeight: 800 },
  backLink: {
    padding: "6px 12px",
    borderRadius: 999,
    border: "1px solid #e2e8f0",
    background: "white",
    color: "#0f172a",
    fontWeight: 700,
    cursor: "pointer",
  },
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
};
