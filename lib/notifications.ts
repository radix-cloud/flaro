import { getSupabase } from "@/lib/supabase";
import type { Author, NotificationItem, NotificationType } from "@/lib/types";

const AUTHOR_FIELDS = "id, username, display_name, avatar_url, is_verified, badge_text";

type PendingItem = {
  type: NotificationType;
  actorId: string;
  postId: string | null;
  createdAt: string;
};

type InteractionRow = { post_id: string; user_id: string; created_at: string };
type FollowRow = { follower_id: string; created_at: string };

export async function fetchNotifications(userId: string): Promise<NotificationItem[]> {
  const supabase = getSupabase();
  if (!supabase) return [];

  const { data: myPosts, error: postsError } = await supabase
    .from("posts")
    .select("id, content")
    .eq("user_id", userId);
  if (postsError) throw postsError;

  const postRows = (myPosts ?? []) as { id: string; content: string }[];
  const postIds = postRows.map((row) => row.id);
  const contentById = new Map(postRows.map((row) => [row.id, row.content]));
  const pending: PendingItem[] = [];

  if (postIds.length > 0) {
    const [likes, comments, reposts] = await Promise.all([
      supabase
        .from("likes")
        .select("post_id, user_id, created_at")
        .in("post_id", postIds)
        .neq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(40),
      supabase
        .from("comments")
        .select("post_id, user_id, created_at")
        .in("post_id", postIds)
        .neq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(40),
      supabase
        .from("reposts")
        .select("post_id, user_id, created_at")
        .in("post_id", postIds)
        .neq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(40),
    ]);
    if (likes.error) throw likes.error;
    if (comments.error) throw comments.error;
    if (reposts.error) throw reposts.error;

    for (const row of (likes.data ?? []) as InteractionRow[]) {
      pending.push({ type: "like", actorId: row.user_id, postId: row.post_id, createdAt: row.created_at });
    }
    for (const row of (comments.data ?? []) as InteractionRow[]) {
      pending.push({ type: "comment", actorId: row.user_id, postId: row.post_id, createdAt: row.created_at });
    }
    for (const row of (reposts.data ?? []) as InteractionRow[]) {
      pending.push({ type: "repost", actorId: row.user_id, postId: row.post_id, createdAt: row.created_at });
    }
  }

  const { data: follows, error: followsError } = await supabase
    .from("follows")
    .select("follower_id, created_at")
    .eq("following_id", userId)
    .order("created_at", { ascending: false })
    .limit(40);
  if (followsError) throw followsError;
  for (const row of (follows ?? []) as FollowRow[]) {
    pending.push({ type: "follow", actorId: row.follower_id, postId: null, createdAt: row.created_at });
  }

  pending.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  const trimmed = pending.slice(0, 50);

  const actorIds = Array.from(new Set(trimmed.map((item) => item.actorId)));
  const authors = new Map<string, Author>();
  if (actorIds.length > 0) {
    const { data: profiles, error: profilesError } = await supabase
      .from("profiles")
      .select(AUTHOR_FIELDS)
      .in("id", actorIds);
    if (profilesError) throw profilesError;
    for (const row of (profiles ?? []) as Author[]) authors.set(row.id, row);
  }

  const items: NotificationItem[] = [];
  trimmed.forEach((item, index) => {
    const actor = authors.get(item.actorId);
    if (!actor) return;
    items.push({
      id: `${item.type}:${item.postId ?? item.actorId}:${item.createdAt}:${index}`,
      type: item.type,
      actor,
      post: item.postId ? { id: item.postId, content: contentById.get(item.postId) ?? "" } : null,
      created_at: item.createdAt,
    });
  });
  return items;
}
