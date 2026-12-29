import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { resolveConversationId } from "../lib/resolveConversation";
import { supabase } from "../lib/supabaseClient";
import { useAuth } from "../auth/useAuth";
import { personColor } from "../data/inbox";
import TaskFlowPanel from "../components/TaskFlowPanel";
import { TASK_FLOW_FIELDS } from "../lib/taskFlow";
import SafetyActions from "../components/SafetyActions";
import PhoneGate from "../components/PhoneGate";
import { usePhoneVerified } from "../lib/phone";
import { BLOCKS_CHANGED_EVENT, getBlockedIds } from "../lib/safety";

import { useLang, noteText } from "../i18n";
import { formatPrice, statusLabel } from "../i18n/format";

// For the task owner: everyone who has a chat about this task, with how many
// chats the owner has with each of them in total.
async function loadResponders(taskId, meId) {
  const { data: links, error } = await supabase
    .from("conversation_tasks")
    .select("conversation:conversations!conversation_tasks_conversation_id_fkey ( id, user_a, user_b )")
    .eq("task_id", taskId);
  if (error || !links) return [];

  const convs = links
    .map((l) => l.conversation)
    .filter((c) => c && (c.user_a === meId || c.user_b === meId));
  if (!convs.length) return [];

  const { data: allLinks } = await supabase
    .from("conversation_tasks")
    .select("conversation_id")
    .in("conversation_id", convs.map((c) => c.id));
  const chatCount = new Map();
  for (const l of allLinks || []) chatCount.set(l.conversation_id, (chatCount.get(l.conversation_id) || 0) + 1);

  const ids = convs.map((c) => (c.user_a === meId ? c.user_b : c.user_a));
  const { data: people } = await supabase.from("public_profiles").select("id, full_name").in("id", ids);
  const nameById = new Map((people || []).map((p) => [p.id, p.full_name]));

  return convs.map((c, i) => ({
    id: ids[i],
    name: nameById.get(ids[i]) || null,
    chats: chatCount.get(c.id) || 1,
  }));
}

export default function TaskChat() {
  const { taskId, otherUserId } = useParams();
  const navigate = useNavigate();
  const { t, lang } = useLang();
  const listRef = useRef(null);

  const { user: me, loading: authLoading } = useAuth();
  const phoneVerified = usePhoneVerified();
  const [task, setTask] = useState(null);
  const [peerUserId, setPeerUserId] = useState(null);
  const [responders, setResponders] = useState([]);
  const [peerProfileName, setPeerProfileName] = useState("");
  const [conversationId, setConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState("");
  const [iBlocked, setIBlocked] = useState(false);

  // Each task has its own chat: the two people share one conversation row,
  // but only this task's messages are shown here.
  async function loadMessages(currentConversationId) {
    const { data, error } = await supabase
      .from("messages")
      .select("id, conversation_id, task_id, sender_id, receiver_id, body, content, type, created_at, read_at")
      .eq("conversation_id", currentConversationId)
      .eq("task_id", taskId)
      .order("created_at", { ascending: true });

    if (error) {
      setErr(error.message);
      setMessages([]);
      return;
    }

    setMessages(data || []);
    requestAnimationFrame(() => {
      if (listRef.current) {
        listRef.current.scrollTop = listRef.current.scrollHeight;
      }
    });
  }

  // Re-read the task after an accept / confirm / review step.
  async function reloadTask() {
    const { data } = await supabase.from("tasks").select(TASK_FLOW_FIELDS).eq("id", taskId).maybeSingle();
    if (data) setTask(data);
  }

  function appendMessage(msg) {
    if (!msg?.id) return;
    setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    requestAnimationFrame(() => {
      if (listRef.current) {
        listRef.current.scrollTop = listRef.current.scrollHeight;
      }
    });
  }

  useEffect(() => {
    if (!me?.id) return;

    let cancelled = false;

    (async () => {
      setLoading(true);
      setErr("");
      setPeerUserId(null);
      setConversationId(null);
      setMessages([]);

      if (!taskId) {
        setErr(t("chat.badLink"));
        setLoading(false);
        return;
      }

      const { data: taskRow, error: taskErr } = await supabase
        .from("tasks")
        .select(TASK_FLOW_FIELDS)
        .eq("id", taskId)
        .maybeSingle();

      if (cancelled) return;

      if (taskErr || !taskRow) {
        setErr(taskErr?.message || t("chat.notFound"));
        setLoading(false);
        return;
      }

      setTask(taskRow);
      if (taskRow.user_id === me.id) {
        loadResponders(taskId, me.id).then((list) => {
          if (!cancelled) setResponders(list);
        });
      } else {
        setResponders([]);
      }
      const resolvedPeerUserId =
        otherUserId || (taskRow.user_id !== me.id ? taskRow.user_id : null);

      if (!resolvedPeerUserId) {
        setErr(t("chat.badLink"));
        setLoading(false);
        return;
      }

      if (resolvedPeerUserId === me.id) {
        setErr(t("chat.self"));
        setLoading(false);
        return;
      }

      try {
        const resolvedConversationId = await resolveConversationId({
          supabase,
          taskId,
          otherUserId: resolvedPeerUserId,
        });

        if (cancelled) return;

        if (!resolvedConversationId) {
          setErr(t("chat.couldNotOpen"));
          setLoading(false);
          return;
        }

        setPeerUserId(resolvedPeerUserId);
        supabase
          .from("public_profiles")
          .select("full_name")
          .eq("id", resolvedPeerUserId)
          .maybeSingle()
          .then(({ data }) => {
            if (!cancelled) setPeerProfileName(data?.full_name || "");
          });
        setConversationId(resolvedConversationId);
        await loadMessages(resolvedConversationId);
      } catch (resolverError) {
        if (cancelled) return;
        console.error("resolveConversationId failed", resolverError);
        setErr(t("chat.couldNotOpen"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [me?.id, taskId, otherUserId]);

  async function send() {
    if (!draft.trim() || !conversationId || !me?.id || !peerUserId) return;

    setSending(true);
    setErr("");

    const body = draft.trim();
    setDraft("");

    const { data: inserted, error: msgErr } = await supabase
      .from("messages")
      .insert({
        conversation_id: conversationId,
        task_id: taskId,
        sender_id: me.id,
        receiver_id: peerUserId,
        body,
        type: "text",
      })
      .select("id, conversation_id, task_id, sender_id, receiver_id, body, content, type, created_at, read_at")
      .single();

    if (msgErr) {
      // Blocked chats are refused by the database's security rules.
      setErr(
        /row-level security/i.test(msgErr.message)
          ? t("chat.cantSend")
          : msgErr.message
      );
      setDraft(body);
      setSending(false);
      return;
    }

    // The realtime INSERT event may deliver this same row too; appendMessage dedupes by id.
    appendMessage(inserted);

    await supabase
      .from("conversations")
      .update({ last_message_at: new Date().toISOString() })
      .eq("id", conversationId);

    setSending(false);
  }

  async function markThreadRead() {
    if (!me?.id || !conversationId) return;

    await supabase
      .from("messages")
      .update({ read_at: new Date().toISOString() })
      .eq("conversation_id", conversationId)
      .eq("task_id", taskId)
      .eq("receiver_id", me.id)
      .is("read_at", null);
  }

  useEffect(() => {
    if (!conversationId || !me?.id) return;

    markThreadRead();

    const channel = supabase
      .channel(`messages:conversation:${conversationId}:task:${taskId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const msg = payload.new;
          if (msg.task_id !== taskId) return; // a message about another task
          appendMessage(msg);
          if (msg.sender_id !== me.id) markThreadRead();
          // Automatic notes are posted when the task changes stage.
          if (msg.type === "system") reloadTask();
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "tasks", filter: `id=eq.${taskId}` },
        () => reloadTask()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [conversationId, me?.id, taskId]);

  // Keep the task's stage fresh even if a live update is missed: re-check when
  // the person comes back to the tab, and every 10 seconds while the task is
  // still moving (open or in progress).
  const liveStatus = task?.status;
  useEffect(() => {
    if (!taskId || !me?.id) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") reloadTask();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    const timer =
      liveStatus === "open" || liveStatus === "in_progress" ? setInterval(reloadTask, 10000) : null;
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
      if (timer) clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskId, me?.id, liveStatus]);

  // Did I block this person? Then the chat is read-only for me.
  useEffect(() => {
    if (!peerUserId) return;
    const load = () => getBlockedIds().then((ids) => setIBlocked(ids.has(peerUserId)));
    load();
    window.addEventListener(BLOCKS_CHANGED_EVENT, load);
    return () => window.removeEventListener(BLOCKS_CHANGED_EVENT, load);
  }, [peerUserId]);

  const peerName = responders.find((p) => p.id === peerUserId)?.name || peerProfileName;

  if (!me && !authLoading) {
    return (
      <div style={{ maxWidth: 900, margin: "0 auto", padding: 24 }}>
        <p style={{ color: "#ef4444" }}>{err || t("chat.pleaseLogin")}</p>
      </div>
    );
  }

  if (loading || !conversationId) {
    return (
      <div style={{ maxWidth: 900, margin: "0 auto", padding: 24, color: "#111827" }}>
        {err ? <div style={{ color: "#ef4444" }}>{err}</div> : t("chat.loading")}
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 900, margin: "0 auto", padding: 24, color: "#111827" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <div>
          <h2 style={{ margin: 0, color: "#111827" }}>{t("chat.title")}</h2>
          <div style={{ color: "#475569", marginTop: 6 }}>{t("chat.sub")}</div>
        </div>

        <button
          onClick={() => navigate("/chat")}
          style={{
            padding: "10px 14px",
            borderRadius: 999,
            border: "1px solid #e5e7eb",
            background: "white",
            color: "#111827",
            fontWeight: 800,
            cursor: "pointer",
          }}
        >
          {t("common.back")}
        </button>
      </div>

      {task && (
        <div
          style={{
            marginTop: 16,
            border: "1px solid #e5e7eb",
            borderRadius: 18,
            padding: 16,
            background: "white",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>

            <div style={{ fontWeight: 950, fontSize: 16, color: "#111827" }}>{task.title}</div>
          </div>

          {task.description ? (
            <div style={{ marginTop: 10, color: "#374151", lineHeight: 1.5 }}>{task.description}</div>
          ) : null}

          <div style={{ marginTop: 12, display: "flex", gap: 18, flexWrap: "wrap" }}>
            <div>
              <div style={{ fontSize: 12, color: "#64748b", fontWeight: 900 }}>{t("chat.status")}</div>
              <div style={{ fontWeight: 900, marginTop: 4 }}>{statusLabel(t, task.status)}</div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: "#64748b", fontWeight: 900 }}>{t("chat.price")}</div>
              <div style={{ fontWeight: 900, marginTop: 4 }}>
                {formatPrice(t, task)} {task.is_negotiable ? t("price.negotiable") : ""}
              </div>
            </div>

            <button
              onClick={() => navigate(`/task/${task.id}`)}
              style={{
                marginLeft: "auto",
                padding: "10px 14px",
                borderRadius: 999,
                border: "1px solid #e5e7eb",
                background: "white",
                color: "#111827",
                fontWeight: 900,
                cursor: "pointer",
              }}
            >
              {t("chat.openTask")}
            </button>
          </div>
        </div>
      )}

      {responders.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <div style={{ fontSize: 12, color: "#64748b", fontWeight: 900, marginBottom: 8 }}>
            {responders.length === 1 ? t("chat.oneResponded") : t("chat.manyResponded", { n: responders.length })}
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {responders.map((p) => {
              const color = personColor(p.id);
              const active = p.id === peerUserId;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    if (!active) navigate(`/chat/task/${taskId}/user/${p.id}`, { replace: true });
                  }}
                  title={p.chats > 1 ? t("chat.youHaveChats", { n: p.chats, name: p.name || t("common.someone") }) : undefined}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "8px 12px",
                    borderRadius: 999,
                    border: `2px solid ${color.strong}`,
                    background: active ? color.strong : color.soft,
                    color: active ? "white" : color.strong,
                    fontWeight: 800,
                    cursor: active ? "default" : "pointer",
                  }}
                >
                  {p.name || t("common.someone")}
                  {p.chats > 1 && (
                    <span
                      style={{
                        minWidth: 18,
                        height: 18,
                        borderRadius: 999,
                        background: active ? "white" : color.strong,
                        color: active ? color.strong : "white",
                        fontSize: 11,
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        padding: "0 5px",
                      }}
                    >
                      {p.chats}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {peerUserId && (
        <div style={{ marginTop: 12, display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => navigate("/chat", { state: { personId: peerUserId } })}
            style={personAction(personColor(peerUserId))}
          >
            {peerName ? t("chat.seeAllWith", { name: peerName }) : t("chat.seeAll")}
          </button>
          <button
            type="button"
            onClick={() => navigate(`/profile/${peerUserId}`)}
            style={personAction(personColor(peerUserId))}
          >
            {t("chat.seeProfile")}
          </button>
          <div style={{ marginLeft: "auto" }}>
            <SafetyActions userId={peerUserId} userName={peerName} taskId={taskId} />
          </div>
        </div>
      )}

      {iBlocked && (
        <div style={{ marginTop: 12, padding: 12, borderRadius: 12, background: "#fef2f2", color: "#991b1b" }}>
          {t("chat.youBlocked", { name: peerName || t("inbox.thisPerson") })}
        </div>
      )}

      <TaskFlowPanel
        task={task}
        meId={me.id}
        peerId={peerUserId}
        peerName={peerName}
        onChanged={reloadTask}
      />

      <div
        ref={listRef}
        style={{
          marginTop: 16,
          border: "1px solid #e5e7eb",
          borderRadius: 18,
          padding: 16,
          background: "#fafafa",
          minHeight: 260,
          maxHeight: 440,
          overflowY: "auto",
        }}
      >
        {messages.length ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {messages.map((m) => {
              const mine = m.sender_id === me.id;
              const raw = m.body ?? m.content ?? "";
              const text = m.type === "system" ? noteText(lang, raw) : raw;

              if (m.type === "system") {
                return (
                  <div key={m.id} style={{ display: "flex", justifyContent: "center" }}>
                    <div
                      style={{
                        maxWidth: "85%",
                        padding: "8px 12px",
                        borderRadius: 12,
                        background: "#eef2ff",
                        color: "#3730a3",
                        fontSize: 14,
                        textAlign: "center",
                      }}
                      title={m.created_at ? new Date(m.created_at).toLocaleString() : ""}
                    >
                      {text}
                    </div>
                  </div>
                );
              }

              return (
                <div key={m.id} style={{ display: "flex", justifyContent: mine ? "flex-end" : "flex-start" }}>
                  <div
                    style={{
                      maxWidth: "75%",
                      padding: "10px 12px",
                      borderRadius: 14,
                      background: mine ? "#e0f2fe" : "white",
                      border: "1px solid #e5e7eb",
                      color: "#111827",
                      whiteSpace: "pre-wrap",
                      overflowWrap: "anywhere",
                    }}
                    title={m.created_at ? new Date(m.created_at).toLocaleString() : ""}
                  >
                    {text}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div style={{ color: "#475569", fontWeight: 700 }}>{t("chat.empty")}</div>
        )}
      </div>

      {phoneVerified === false ? (
        <PhoneGate textKey="phone.gateChat" />
      ) : (
      <div style={{ marginTop: 12, display: "flex", gap: 10 }}>
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t("chat.placeholder")}
          disabled={!conversationId || sending || iBlocked}
          style={{
            flex: 1,
            padding: "12px 14px",
            borderRadius: 14,
            border: "1px solid #e5e7eb",
            outline: "none",
            color: "#111827",
            background: "white",
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") send();
          }}
        />

        <button
          onClick={send}
          disabled={!conversationId || sending || !draft.trim()}
          style={{
            padding: "12px 16px",
            borderRadius: 14,
            border: "none",
            background: "#2563eb",
            color: "white",
            fontWeight: 900,
            cursor: "pointer",
            opacity: !conversationId || sending || !draft.trim() ? 0.5 : 1,
          }}
        >
          {t("chat.send")}
        </button>
      </div>
      )}

      {err && <div style={{ marginTop: 12, color: "#ef4444" }}>{err}</div>}
    </div>
  );
}

const personAction = (color) => ({
  padding: "6px 12px",
  borderRadius: 999,
  border: `1px solid ${color.strong}`,
  background: "white",
  color: color.strong,
  fontWeight: 700,
  fontSize: 13,
  cursor: "pointer",
});
