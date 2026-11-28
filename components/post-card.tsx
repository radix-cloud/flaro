"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth, useRefresh } from "@/components/auth-provider";
import { Avatar, NameRow } from "@/components/ui";
import { formatCount } from "@/lib/format";
import { errorText, getSupabase } from "@/lib/supabase";
import { fetchComments } from "@/lib/posts";
import type { Comment, Post } from "@/lib/types";

export function PostCard({ post, expanded = false }: { post: Post; expanded?: boolean }) {
  const { user } = useAuth();
  const { bump } = useRefresh();
  const router = useRouter();
  const pathname = usePathname();
  const [liked, setLiked] = useState(post.liked_by_me);
  const [likeCount, setLikeCount] = useState(post.like_count);
  const [commentCount, setCommentCount] = useState(post.comment_count);
  const [open, setOpen] = useState(expanded);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");

  const [loadedPost, setLoadedPost] = useState(post);
  if (loadedPost !== post) {
    setLoadedPost(post);
    setLiked(post.liked_by_me);
    setLikeCount(post.like_count);
    setCommentCount(post.comment_count);
  }

  async function toggleLike() {
    if (!user) {
      router.push("/login");
      return;
    }
    const supabase = getSupabase();
    if (!supabase) return;
    const next = !liked;
    setLiked(next);
    setLikeCount((count) => count + (next ? 1 : -1));
    const action = next
      ? supabase.from("likes").insert({ user_id: user.id, post_id: post.id })
      : supabase.from("likes").delete().eq("user_id", user.id).eq("post_id", post.id);
    const { error: likeError } = await action;
    if (likeError) {
      setLiked(!next);
      setLikeCount((count) => count + (next ? -1 : 1));
      setError(errorText(likeError));
    }
  }

  async function removePost() {
    const supabase = getSupabase();
    if (!supabase) return;
    const { error: deleteError } = await supabase.from("posts").delete().eq("id", post.id);
    if (deleteError) {
      setError(errorText(deleteError));
      return;
    }
    if (pathname.startsWith("/post/")) router.push("/");
    else bump();
  }

  return (
    <article className="border-b border-line px-4 py-3 transition hover:bg-white/[0.03]">
      <div className="flex gap-3">
        <Link href={`/profile/${post.author.username}`} className="mt-0.5">
          <Avatar url={post.author.avatar_url} name={post.author.display_name} />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <NameRow author={post.author} iso={post.created_at} />
            {user?.id === post.user_id ? (
              confirmDelete ? (
                <button type="button" className="shrink-0 text-sm font-semibold text-rose-400" onClick={() => void removePost()}>
                  Удалить
                </button>
              ) : (
                <button
                  type="button"
                  aria-label="Удалить пост"
                  className="shrink-0 rounded-full px-2 text-muted hover:bg-rose-500/10 hover:text-rose-400"
                  onClick={() => setConfirmDelete(true)}
                >
                  ···
                </button>
              )
            ) : null}
          </div>
          {post.content ? (
            <Link href={`/post/${post.id}`} className="mt-1 block whitespace-pre-wrap break-words text-[15px] leading-6">
              {post.content}
            </Link>
          ) : null}
          {post.media_url && post.media_type === "image" ? (
            <Link href={`/post/${post.id}`} className="mt-3 block overflow-hidden rounded-2xl border border-line">
              <img src={post.media_url} alt="" className="max-h-[520px] w-full bg-black object-contain" />
            </Link>
          ) : null}
          {post.media_url && post.media_type === "video" ? (
            <video
              src={post.media_url}
              controls
              playsInline
              preload="metadata"
              className="mt-3 max-h-[520px] w-full rounded-2xl border border-line bg-black"
            />
          ) : null}
          {error ? <p className="mt-2 text-sm text-rose-400">{error}</p> : null}
          <div className="mt-2 flex max-w-md items-center gap-1 text-muted">
            <button
              type="button"
              className="group inline-flex items-center gap-1.5 rounded-full px-2 py-1.5 hover:bg-sky-500/10 hover:text-sky-400"
              onClick={() => setOpen((value) => !value)}
            >
              <ChatIcon />
              <span className="min-w-4 text-sm">{formatCount(commentCount)}</span>
            </button>
            <button
              type="button"
              className={`group inline-flex items-center gap-1.5 rounded-full px-2 py-1.5 hover:bg-pink-500/10 ${
                liked ? "text-[#f91880]" : "hover:text-[#f91880]"
              }`}
              onClick={() => void toggleLike()}
              aria-pressed={liked}
            >
              <HeartIcon filled={liked} />
              <span className="min-w-4 text-sm">{formatCount(likeCount)}</span>
            </button>
          </div>
          {open ? (
            <CommentThread
              postId={post.id}
              onCount={setCommentCount}
            />
          ) : null}
        </div>
      </div>
    </article>
  );
}

function CommentThread({ postId, onCount }: { postId: string; onCount: (count: number) => void }) {
  const { user, profile } = useAuth();
  const [comments, setComments] = useState<Comment[]>([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    try {
      const rows = await fetchComments(postId);
      setComments(rows);
      onCount(rows.length);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetchComments(postId)
      .then((rows) => {
        if (!active) return;
        setComments(rows);
        setLoading(false);
        onCount(rows.length);
      })
      .catch((cause) => {
        if (!active) return;
        setError(errorText(cause));
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [postId, onCount]);

  async function send() {
    const content = text.trim();
    if (!content || !user) return;
    setBusy(true);
    setError("");
    try {
      const supabase = getSupabase();
      if (!supabase) throw new Error("Supabase не настроен");
      const { error: insertError } = await supabase.from("comments").insert({
        post_id: postId,
        user_id: user.id,
        content,
      });
      if (insertError) throw insertError;
      setText("");
      await load();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    const supabase = getSupabase();
    if (!supabase) return;
    const { error: deleteError } = await supabase.from("comments").delete().eq("id", id);
    if (deleteError) {
      setError(errorText(deleteError));
      return;
    }
    await load();
  }

  return (
    <div className="mt-3 border-t border-line pt-3">
      {loading ? <p className="text-sm text-muted">Загрузка комментариев…</p> : null}
      {!loading && comments.length === 0 ? <p className="text-sm text-muted">Пока нет комментариев</p> : null}
      <ul className="space-y-3">
        {comments.map((comment) => (
          <li key={comment.id} className="flex gap-2.5">
            <Link href={`/profile/${comment.author.username}`}>
              <Avatar url={comment.author.avatar_url} name={comment.author.display_name} size={32} />
            </Link>
            <div className="min-w-0 flex-1">
              <NameRow author={comment.author} iso={comment.created_at} />
              <p className="whitespace-pre-wrap break-words text-[15px]">{comment.content}</p>
              {user?.id === comment.user_id ? (
                <button type="button" className="text-xs text-muted hover:text-rose-400" onClick={() => void remove(comment.id)}>
                  Удалить
                </button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
      {user ? (
        <form
          className="mt-3 flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          <Avatar url={profile?.avatar_url} name={profile?.display_name || "F"} size={32} />
          <input
            value={text}
            maxLength={280}
            onChange={(event) => setText(event.target.value)}
            placeholder="Написать комментарий"
            className="h-10 min-w-0 flex-1 rounded-full bg-white/5 px-4 outline-none ring-1 ring-transparent placeholder:text-muted focus:ring-accent"
          />
          <button type="submit" disabled={busy || !text.trim()} className="text-sm font-bold text-accent disabled:opacity-40">
            Ответить
          </button>
        </form>
      ) : (
        <Link href="/login" className="mt-3 inline-block text-sm font-semibold text-accent">
          Войдите, чтобы комментировать
        </Link>
      )}
      {error ? <p className="mt-2 text-sm text-rose-400">{error}</p> : null}
    </div>
  );
}

function ChatIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M6 16.5 3.8 20 8 17.8A8.5 8.5 0 1 0 6 16.5Z" strokeLinejoin="round" />
    </svg>
  );
}

function HeartIcon({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8">
      <path d="M12 19.4s-6.8-4.2-6.8-8.2A3.7 3.7 0 0 1 12 8.4a3.7 3.7 0 0 1 6.8 2.8c0 4-6.8 8.2-6.8 8.2Z" strokeLinejoin="round" />
    </svg>
  );
}
