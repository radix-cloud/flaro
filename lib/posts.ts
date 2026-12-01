import { one } from "@/lib/format";
import { getSupabase } from "@/lib/supabase";
import type { Author, Comment, Post } from "@/lib/types";

const AUTHOR_FIELDS = "id, username, display_name, avatar_url, is_verified, badge_text, is_private";

const POST_SELECT = `
  id, user_id, content, media_url, media_type, created_at, is_pinned, views,
  author:profiles!user_id (${AUTHOR_FIELDS}),
  likes(count),
  comments(count),
  reposts(count)
`;

const COMMENT_SELECT = `
  id, post_id, user_id, content, created_at,
  author:profiles!user_id (${AUTHOR_FIELDS})
`;

type CountRow = { count: number };

type RawPost = {
  id: string;
  user_id: string;
  content: string;
  media_url: string | null;
  media_type: "image" | "video" | null;
  created_at: string;
  is_pinned: boolean;
  views: number;
  author: Author | Author[] | null;
  likes: CountRow[] | null;
  comments: CountRow[] | null;
  reposts: CountRow[] | null;
};

type RawComment = {
  id: string;
  post_id: string;
  user_id: string;
  content: string;
  created_at: string;
  author: Author | Author[] | null;
};

export type PostFilter = {
  userId?: string;
  postId?: string;
  userIds?: string[];
  postIds?: string[];
  text?: string;
};

type MineFlags = {
  liked: Set<string>;
  reposted: Set<string>;
  bookmarked: Set<string>;
};

function mapPost(raw: RawPost, mine: MineFlags): Post | null {
  const author = one(raw.author);
  if (!author) return null;
  return {
    id: raw.id,
    user_id: raw.user_id,
    content: raw.content,
    media_url: raw.media_url,
    media_type: raw.media_type,
    created_at: raw.created_at,
    is_pinned: Boolean(raw.is_pinned),
    views: raw.views ?? 0,
    author,
    like_count: raw.likes?.[0]?.count ?? 0,
    comment_count: raw.comments?.[0]?.count ?? 0,
    repost_count: raw.reposts?.[0]?.count ?? 0,
    liked_by_me: mine.liked.has(raw.id),
    reposted_by_me: mine.reposted.has(raw.id),
    bookmarked_by_me: mine.bookmarked.has(raw.id),
  };
}

async function collectIds(
  table: "likes" | "reposts" | "bookmarks",
  userId: string,
  postIds: string[],
): Promise<Set<string>> {
  const set = new Set<string>();
  if (postIds.length === 0) return set;
  const supabase = getSupabase();
  if (!supabase) return set;
  const { data, error } = await supabase
    .from(table)
    .select("post_id")
    .eq("user_id", userId)
    .in("post_id", postIds);
  if (error) throw error;
  for (const row of data ?? []) set.add(row.post_id as string);
  return set;
}

export async function fetchPosts(filter?: PostFilter, currentUserId?: string | null) {
  const supabase = getSupabase();
  if (!supabase) return [];
  if (filter?.userIds && filter.userIds.length === 0) return [];
  if (filter?.postIds && filter.postIds.length === 0) return [];

  let query = supabase.from("posts").select(POST_SELECT);
  if (filter?.userId) query = query.order("is_pinned", { ascending: false });
  query = query.order("created_at", { ascending: false }).limit(50);
  if (filter?.userId) query = query.eq("user_id", filter.userId);
  if (filter?.postId) query = query.eq("id", filter.postId);
  if (filter?.userIds) query = query.in("user_id", filter.userIds);
  if (filter?.postIds) query = query.in("id", filter.postIds);
  if (filter?.text) query = query.ilike("content", `%${filter.text}%`);

  const { data, error } = await query;
  if (error) throw error;

  const rows = (data ?? []) as unknown as RawPost[];
  const ids = rows.map((row) => row.id);
  const mine: MineFlags = { liked: new Set(), reposted: new Set(), bookmarked: new Set() };

  if (currentUserId) {
    const [liked, reposted, bookmarked] = await Promise.all([
      collectIds("likes", currentUserId, ids),
      collectIds("reposts", currentUserId, ids),
      collectIds("bookmarks", currentUserId, ids),
    ]);
    mine.liked = liked;
    mine.reposted = reposted;
    mine.bookmarked = bookmarked;
  }

  return rows.map((row) => mapPost(row, mine)).filter((post): post is Post => post !== null);
}

export async function fetchBookmarkedPosts(userId: string) {
  const supabase = getSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("bookmarks")
    .select("post_id, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw error;

  const ids = (data ?? []).map((row) => row.post_id as string);
  if (ids.length === 0) return [];

  const posts = await fetchPosts({ postIds: ids }, userId);
  const order = new Map(ids.map((id, index) => [id, index]));
  return posts.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
}

export async function fetchComments(postId: string) {
  const supabase = getSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("comments")
    .select(COMMENT_SELECT)
    .eq("post_id", postId)
    .order("created_at", { ascending: true });
  if (error) throw error;

  return ((data ?? []) as unknown as RawComment[])
    .map((row) => {
      const author = one(row.author);
      if (!author) return null;
      return { ...row, author };
    })
    .filter((row): row is Comment => row !== null);
}

/** Инкремент счётчика просмотров поста (через security definer функцию). */
export async function incrementPostViews(postId: string) {
  const supabase = getSupabase();
  if (!supabase) return;
  try {
    await supabase.rpc("increment_post_views", { p_post_id: postId });
  } catch {
    // Просмотры не критичны — игнорируем сбой.
  }
}
