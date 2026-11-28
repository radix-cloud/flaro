import { one } from "@/lib/format";
import { getSupabase } from "@/lib/supabase";
import type { Author, Comment, Post } from "@/lib/types";

const AUTHOR_FIELDS = "id, username, display_name, avatar_url, is_verified, badge_text";

const POST_SELECT = `
  id, user_id, content, media_url, media_type, created_at,
  author:profiles!user_id (${AUTHOR_FIELDS}),
  likes(count),
  comments(count)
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
  author: Author | Author[] | null;
  likes: CountRow[] | null;
  comments: CountRow[] | null;
};

type RawComment = {
  id: string;
  post_id: string;
  user_id: string;
  content: string;
  created_at: string;
  author: Author | Author[] | null;
};

function mapPost(raw: RawPost, liked: Set<string>): Post | null {
  const author = one(raw.author);
  if (!author) return null;
  return {
    id: raw.id,
    user_id: raw.user_id,
    content: raw.content,
    media_url: raw.media_url,
    media_type: raw.media_type,
    created_at: raw.created_at,
    author,
    like_count: raw.likes?.[0]?.count ?? 0,
    comment_count: raw.comments?.[0]?.count ?? 0,
    liked_by_me: liked.has(raw.id),
  };
}

export async function fetchPosts(filter?: { userId?: string; postId?: string }, currentUserId?: string | null) {
  const supabase = getSupabase();
  if (!supabase) return [];

  let query = supabase.from("posts").select(POST_SELECT).order("created_at", { ascending: false }).limit(50);
  if (filter?.userId) query = query.eq("user_id", filter.userId);
  if (filter?.postId) query = query.eq("id", filter.postId);

  const { data, error } = await query;
  if (error) throw error;

  const rows = (data ?? []) as unknown as RawPost[];
  const ids = rows.map((row) => row.id);
  const liked = new Set<string>();

  if (currentUserId && ids.length > 0) {
    const { data: mine, error: likeError } = await supabase
      .from("likes")
      .select("post_id")
      .eq("user_id", currentUserId)
      .in("post_id", ids);
    if (likeError) throw likeError;
    for (const row of mine ?? []) liked.add(row.post_id as string);
  }

  return rows.map((row) => mapPost(row, liked)).filter((post): post is Post => post !== null);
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
