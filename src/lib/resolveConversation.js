// src/lib/resolveConversation.js
export async function resolveConversationId({ supabase, taskId, otherUserId }) {
  // 1) Current user
  const { data: userRes, error: userErr } = await supabase.auth.getUser();
  if (userErr) throw userErr;
  const user = userRes?.user;
  if (!user) throw new Error("Not authenticated");
  if (user.id === otherUserId) throw new Error("You can't start a chat with yourself.");

  // 2) Stable ordering so both people resolve to the same pair
  const a = user.id;
  const b = otherUserId;
  const user_a = a < b ? a : b;
  const user_b = a < b ? b : a;
  const pair_key = `${user_a}:${user_b}`;

  // 3) Existing conversation for this task and pair. Older conversations were
  //    created without task_id/pair_key, so look them up via conversation_tasks.
  const { data: links, error: findErr } = await supabase
    .from("conversation_tasks")
    .select("conversation_id, conversations!inner(id, user_a, user_b)")
    .eq("task_id", taskId);

  if (findErr) throw findErr;

  const existingLink = (links || []).find(
    (l) => l.conversations?.user_a === user_a && l.conversations?.user_b === user_b
  );

  if (existingLink?.conversation_id) return existingLink.conversation_id;

  // 4) Create the conversation. The DB's UNIQUE (task_id, pair_key) rejects a
  //    second insert if the other person opened the chat at the same moment;
  //    in that case use the conversation they created.
  let conversationId;
  const { data: convo, error: convoErr } = await supabase
    .from("conversations")
    .insert({ user_a, user_b, task_id: taskId, pair_key })
    .select("id")
    .single();

  if (convoErr?.code === "23505") {
    const { data: existing, error: existingErr } = await supabase
      .from("conversations")
      .select("id")
      .eq("task_id", taskId)
      .eq("pair_key", pair_key)
      .single();
    if (existingErr) throw existingErr;
    conversationId = existing.id;
  } else if (convoErr) {
    throw convoErr;
  } else {
    conversationId = convo.id;
  }

  // 5) Link to task (no-op if the link already exists)
  const { error: linkErr } = await supabase
    .from("conversation_tasks")
    .upsert(
      { conversation_id: conversationId, task_id: taskId },
      { onConflict: "conversation_id,task_id", ignoreDuplicates: true }
    );
  if (linkErr) throw linkErr;

  return conversationId;
}
