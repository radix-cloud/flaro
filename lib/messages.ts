import { getSupabase } from "@/lib/supabase";
import type { Author, Conversation, Message } from "@/lib/types";

const AUTHOR_FIELDS = "id, username, display_name, avatar_url, is_verified, badge_text";
const MESSAGE_FIELDS = "id, sender_id, receiver_id, content, is_read, created_at";

/** Невидимый маркер (U+2063), помечающий системное сообщение о звонке. */
const CALL_MARKER = "\u2063";

/** Является ли сообщение системным сообщением о звонке. */
export function isCallMessage(content: string): boolean {
  return content.startsWith(CALL_MARKER);
}

/** Текст системного сообщения о звонке без служебного маркера. */
export function callMessageText(content: string): string {
  return isCallMessage(content) ? content.slice(CALL_MARKER.length) : content;
}

export async function fetchProfileByUsername(username: string): Promise<Author | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("profiles")
    .select(AUTHOR_FIELDS)
    .eq("username", username.toLowerCase())
    .maybeSingle();
  if (error) throw error;
  return (data as Author | null) ?? null;
}

/** Все сообщения между двумя пользователями, старые сверху. */
export async function fetchMessages(userId: string, otherId: string): Promise<Message[]> {
  const supabase = getSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("messages")
    .select(MESSAGE_FIELDS)
    .or(
      `and(sender_id.eq.${userId},receiver_id.eq.${otherId}),and(sender_id.eq.${otherId},receiver_id.eq.${userId})`,
    )
    .order("created_at", { ascending: true })
    .limit(300);
  if (error) throw error;
  return (data ?? []) as Message[];
}

export async function sendMessage(senderId: string, receiverId: string, content: string): Promise<Message> {
  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase не настроен");
  const { data, error } = await supabase
    .from("messages")
    .insert({ sender_id: senderId, receiver_id: receiverId, content })
    .select(MESSAGE_FIELDS)
    .single();
  if (error) throw error;
  return data as Message;
}

/** Записывает системное сообщение о звонке (в чате отображается по центру). */
export async function sendCallMessage(senderId: string, receiverId: string, text: string): Promise<Message> {
  return sendMessage(senderId, receiverId, CALL_MARKER + text);
}

/** Помечает прочитанными входящие сообщения от собеседника. */
export async function markMessagesRead(userId: string, otherId: string) {
  const supabase = getSupabase();
  if (!supabase) return;
  await supabase
    .from("messages")
    .update({ is_read: true })
    .eq("receiver_id", userId)
    .eq("sender_id", otherId)
    .eq("is_read", false);
}

/** Список диалогов с последним сообщением и числом непрочитанных. */
export async function fetchConversations(userId: string): Promise<Conversation[]> {
  const supabase = getSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("messages")
    .select(MESSAGE_FIELDS)
    .or(`sender_id.eq.${userId},receiver_id.eq.${userId}`)
    .order("created_at", { ascending: false })
    .limit(400);
  if (error) throw error;

  const rows = (data ?? []) as Message[];
  const byPartner = new Map<string, Conversation>();
  for (const row of rows) {
    const partnerId = row.sender_id === userId ? row.receiver_id : row.sender_id;
    const incoming = row.receiver_id === userId;
    const existing = byPartner.get(partnerId);
    if (!existing) {
      byPartner.set(partnerId, {
        user: { id: partnerId, username: "", display_name: "", avatar_url: null, is_verified: false, badge_text: null },
        lastMessage: callMessageText(row.content),
        lastAt: row.created_at,
        unread: incoming && !row.is_read ? 1 : 0,
      });
    } else if (incoming && !row.is_read) {
      existing.unread += 1;
    }
  }

  const ids = Array.from(byPartner.keys());
  if (ids.length === 0) return [];
  const { data: profiles, error: profilesError } = await supabase.from("profiles").select(AUTHOR_FIELDS).in("id", ids);
  if (profilesError) throw profilesError;
  const authors = new Map(((profiles ?? []) as Author[]).map((author) => [author.id, author]));

  return Array.from(byPartner.values())
    .filter((conversation) => authors.has(conversation.user.id))
    .map((conversation) => ({ ...conversation, user: authors.get(conversation.user.id)! }))
    .sort((a, b) => (a.lastAt < b.lastAt ? 1 : -1));
}

/** Подписка на новые сообщения пользователя (Realtime). Возвращает функцию отписки. */
export function subscribeMessages(userId: string, onMessage: (message: Message) => void) {
  const supabase = getSupabase();
  if (!supabase) return () => {};
  const channel = supabase
    .channel(`messages:${userId}`)
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "messages", filter: `receiver_id=eq.${userId}` },
      (payload) => onMessage(payload.new as Message),
    )
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "messages", filter: `sender_id=eq.${userId}` },
      (payload) => onMessage(payload.new as Message),
    )
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}
