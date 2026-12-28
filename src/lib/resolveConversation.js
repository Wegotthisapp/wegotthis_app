// src/lib/resolveConversation.js
//
// Two people share ONE conversation (the DB enforces this with the unique
// index conversations_pair_unique). Each task they talk about is attached to
// that conversation through conversation_tasks.
export async function resolveConversationId({ supabase, taskId, otherUserId }) {
  // 1) Current user
  const { data: userRes, error: userErr } = await supabase.auth.getUser();
  if (userErr) throw userErr;
  const user = userRes?.user;
  if (!user) throw new Error("Not authenticated");
  if (user.id === otherUserId) throw new Error("You can't start a chat with yourself.");

  // 2) Stable ordering for new conversations
  const a = user.id;
  const b = otherUserId;
  const user_a = a < b ? a : b;
  const user_b = a < b ? b : a;

  // 3) Existing conversation for this pair. Older rows may store the two
  //    users in either order, so match both.
  const findPairConversation = async () => {
    const { data, error } = await supabase
      .from("conversations")
      .select("id")
      .or(`and(user_a.eq.${a},user_b.eq.${b}),and(user_a.eq.${b},user_b.eq.${a})`)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return data?.id ?? null;
  };

  let conversationId = await findPairConversation();

  // 4) First chat between these two people: create the conversation. If the
  //    other person created it at the same moment, the unique index rejects
  //    this insert and we use theirs.
  if (!conversationId) {
    const { data: convo, error: convoErr } = await supabase
      .from("conversations")
      .insert({ user_a, user_b })
      .select("id")
      .single();

    if (convoErr?.code === "23505") {
      conversationId = await findPairConversation();
      if (!conversationId) throw convoErr;
    } else if (convoErr) {
      throw convoErr;
    } else {
      conversationId = convo.id;
    }
  }

  // 5) Attach this task to the conversation, unless it already is. (Only
  //    open tasks can be newly attached, so a chat about a task that has
  //    since closed must not try again.)
  const { data: existingLink } = await supabase
    .from("conversation_tasks")
    .select("id")
    .eq("conversation_id", conversationId)
    .eq("task_id", taskId)
    .maybeSingle();
  if (existingLink) return conversationId;

  const { error: linkErr } = await supabase
    .from("conversation_tasks")
    .upsert(
      { conversation_id: conversationId, task_id: taskId },
      { onConflict: "conversation_id,task_id", ignoreDuplicates: true }
    );
  if (linkErr) throw linkErr;

  return conversationId;
}
