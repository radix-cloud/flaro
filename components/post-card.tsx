"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth, useRefresh } from "@/components/auth-provider";
import { useI18n } from "@/components/i18n-provider";
import { Avatar, NameRow } from "@/components/ui";
import { RichText } from "@/components/rich-text";
import { VideoPlayer } from "@/components/video-player";
import { usePreferences } from "@/components/preferences-provider";
import { formatCount } from "@/lib/format";
import { errorText, getSupabase } from "@/lib/supabase";
import { fetchComments } from "@/lib/posts";
import type { Comment, Post } from "@/lib/types";

export function PostCard({ post, expanded = false }: { post: Post; expanded?: boolean }) {
  const { user } = useAuth();
  const { t, locale } = useI18n();
  const { bump } = useRefresh();
  const prefs = usePreferences();
  const router = useRouter();
  const pathname = usePathname();
  const [liked, setLiked] = useState(post.liked_by_me);
  const [likeCount, setLikeCount] = useState(post.like_count);
  const [commentCount, setCommentCount] = useState(post.comment_count);
  const [reposted, setReposted] = useState(post.reposted_by_me);
  const [repostCount, setRepostCount] = useState(post.repost_count);
  const [bookmarked, setBookmarked] = useState(post.bookmarked_by_me);
  const [pinned, setPinned] = useState(post.is_pinned);
  const [open, setOpen] = useState(expanded);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const [loadedPost, setLoadedPost] = useState(post);
  if (loadedPost !== post) {
    setLoadedPost(post);
    setLiked(post.liked_by_me);
    setLikeCount(post.like_count);
    setCommentCount(post.comment_count);
    setReposted(post.reposted_by_me);
    setRepostCount(post.repost_count);
    setBookmarked(post.bookmarked_by_me);
    setPinned(post.is_pinned);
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
      setError(errorText(likeError, t));
    }
  }

  async function toggleRepost() {
    if (!user) {
      router.push("/login");
      return;
    }
    const supabase = getSupabase();
    if (!supabase) return;
    const next = !reposted;
    setReposted(next);
    setRepostCount((count) => count + (next ? 1 : -1));
    const action = next
      ? supabase.from("reposts").insert({ user_id: user.id, post_id: post.id })
      : supabase.from("reposts").delete().eq("user_id", user.id).eq("post_id", post.id);
    const { error: repostError } = await action;
    if (repostError) {
      setReposted(!next);
      setRepostCount((count) => count + (next ? -1 : 1));
      setError(errorText(repostError, t));
    }
  }

  async function toggleBookmark() {
    if (!user) {
      router.push("/login");
      return;
    }
    const supabase = getSupabase();
    if (!supabase) return;
    const next = !bookmarked;
    setBookmarked(next);
    const action = next
      ? supabase.from("bookmarks").insert({ user_id: user.id, post_id: post.id })
      : supabase.from("bookmarks").delete().eq("user_id", user.id).eq("post_id", post.id);
    const { error: bookmarkError } = await action;
    if (bookmarkError) {
      setBookmarked(!next);
      setError(errorText(bookmarkError, t));
    }
  }

  async function togglePin() {
    const supabase = getSupabase();
    if (!supabase) return;
    if (!pinned) {
      const { error: clearError } = await supabase
        .from("posts")
        .update({ is_pinned: false })
        .eq("user_id", post.user_id)
        .eq("is_pinned", true);
      if (clearError) {
        setError(errorText(clearError, t));
        return;
      }
      const { error: pinError } = await supabase.from("posts").update({ is_pinned: true }).eq("id", post.id);
      if (pinError) {
        setError(errorText(pinError, t));
        return;
      }
      setPinned(true);
    } else {
      const { error: unpinError } = await supabase.from("posts").update({ is_pinned: false }).eq("id", post.id);
      if (unpinError) {
        setError(errorText(unpinError, t));
        return;
      }
      setPinned(false);
    }
    bump();
  }

  async function removePost() {
    const supabase = getSupabase();
    if (!supabase) return;
    const { error: deleteError } = await supabase.from("posts").delete().eq("id", post.id);
    if (deleteError) {
      setError(errorText(deleteError, t));
      return;
    }
    if (pathname.startsWith("/post/")) router.push("/");
    else bump();
  }

  async function share() {
    const url = `${window.location.origin}/post/${post.id}`;
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) {
      const field = document.createElement("textarea");
      field.value = url;
      field.style.position = "fixed";
      field.style.opacity = "0";
      document.body.appendChild(field);
      field.select();
      try {
        document.execCommand("copy");
        ok = true;
      } catch {
        ok = false;
      }
      document.body.removeChild(field);
    }
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } else {
      setError(t("post.copyFailed"));
    }
  }

  return (
    <>
      <article className="border-b border-line px-4 py-3 transition hover:bg-hover">
      {pinned ? (
        <p className="mb-1 flex items-center gap-2 pl-[52px] text-xs font-semibold text-muted">
          <PinIcon />
          {t("post.pinned")}
        </p>
      ) : null}
      <div className="flex gap-3">
        <Link href={`/profile/${post.author.username}`} className="mt-0.5">
          <Avatar url={post.author.avatar_url} name={post.author.display_name} />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <NameRow author={post.author} iso={post.created_at} />
            {user?.id === post.user_id ? (
              <div className="relative shrink-0">
                <button
                  type="button"
                  aria-label={t("post.actions")}
                  aria-expanded={menuOpen}
                  className="rounded-full px-2 text-muted hover:bg-accent/10 hover:text-accent"
                  onClick={() => setMenuOpen((value) => !value)}
                >
                  ···
                </button>
                {menuOpen ? (
                  <>
                    <button
                      type="button"
                      aria-hidden
                      tabIndex={-1}
                      className="fixed inset-0 z-10 cursor-default"
                      onClick={() => setMenuOpen(false)}
                    />
                    <div className="absolute right-0 top-8 z-20 w-56 overflow-hidden rounded-xl border border-line bg-background shadow-xl">
                      <button
                        type="button"
                        className="block w-full px-4 py-3 text-left text-sm font-semibold hover:bg-hover"
                        onClick={() => {
                          setMenuOpen(false);
                          void togglePin();
                        }}
                      >
                        {pinned ? t("post.unpin") : t("post.pin")}
                      </button>
                      {confirmDelete ? (
                        <button
                          type="button"
                          className="block w-full px-4 py-3 text-left text-sm font-semibold text-danger hover:bg-danger/10"
                          onClick={() => void removePost()}
                        >
                          {t("post.confirmDelete")}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="block w-full px-4 py-3 text-left text-sm font-semibold text-danger hover:bg-danger/10"
                          onClick={() => setConfirmDelete(true)}
                        >
                          {t("post.delete")}
                        </button>
                      )}
                    </div>
                  </>
                ) : null}
              </div>
            ) : null}
          </div>
          {post.content ? (
            <div
              role="link"
              tabIndex={0}
              onClick={() => router.push(`/post/${post.id}`)}
              onKeyDown={(event) => {
                if (event.key === "Enter") router.push(`/post/${post.id}`);
              }}
              className="mt-1 cursor-pointer whitespace-pre-wrap break-words text-[15px] leading-6"
            >
              <RichText text={post.content} />
            </div>
          ) : null}
          {post.media_url && post.media_type === "image" ? (
            <Link href={`/post/${post.id}`} className="mt-3 block overflow-hidden rounded-2xl border border-line">
              <img src={post.media_url} alt="" className="max-h-[520px] w-full bg-black object-contain" />
            </Link>
          ) : null}
          {post.media_url && post.media_type === "video" ? (
            <VideoPlayer
              src={post.media_url}
              autoplay={prefs.autoplayVideo}
              author={post.author}
              content={post.content}
              likeCount={likeCount}
              commentCount={commentCount}
              repostCount={repostCount}
              liked={liked}
              reposted={reposted}
              bookmarked={bookmarked}
              onToggleLike={() => void toggleLike()}
              onToggleRepost={() => void toggleRepost()}
              onToggleBookmark={() => void toggleBookmark()}
              onShare={() => void share()}
              onReply={() => setOpen(true)}
            />
          ) : null}
          {error ? <p className="mt-2 text-sm text-danger">{error}</p> : null}
          <div className="mt-2 flex max-w-md items-center gap-1 text-muted">
            <button
              type="button"
              className="group inline-flex items-center gap-1.5 rounded-full px-2 py-1.5 transition hover:bg-accent/10 hover:text-accent"
              onClick={() => setOpen((value) => !value)}
            >
              <ChatIcon />
              <span className="min-w-4 text-sm">{formatCount(commentCount, locale)}</span>
            </button>
            <button
              type="button"
              className={`group inline-flex items-center gap-1.5 rounded-full px-2 py-1.5 transition hover:bg-[#00ba7c]/10 ${
                reposted ? "text-[#00ba7c]" : "hover:text-[#00ba7c]"
              }`}
              onClick={() => void toggleRepost()}
              aria-pressed={reposted}
              aria-label={t("post.repost")}
            >
              <RepostIcon />
              <span className="min-w-4 text-sm">{formatCount(repostCount, locale)}</span>
            </button>
            <button
              type="button"
              className={`group inline-flex items-center gap-1.5 rounded-full px-2 py-1.5 transition hover:bg-[#f91880]/10 ${
                liked ? "text-[#f91880]" : "hover:text-[#f91880]"
              }`}
              onClick={() => void toggleLike()}
              aria-pressed={liked}
            >
              <HeartIcon filled={liked} />
              <span className="min-w-4 text-sm">{formatCount(likeCount, locale)}</span>
            </button>
            <button
              type="button"
              className={`group inline-flex items-center gap-1.5 rounded-full px-2 py-1.5 transition hover:bg-accent/10 ${
                bookmarked ? "text-accent" : "hover:text-accent"
              }`}
              onClick={() => void toggleBookmark()}
              aria-pressed={bookmarked}
              aria-label={t("post.bookmark")}
            >
              <BookmarkIcon filled={bookmarked} />
            </button>
            <button
              type="button"
              className="group inline-flex items-center gap-1.5 rounded-full px-2 py-1.5 transition hover:bg-accent/10 hover:text-accent"
              onClick={() => void share()}
              aria-label={t("post.share")}
              title={t("post.copyLink")}
            >
              <ShareIcon />
            </button>
          </div>
          {expanded ? (
            <p className="mt-2 text-sm text-muted">{t("post.views", { count: formatCount(post.views, locale) })}</p>
          ) : null}
          {open ? <CommentThread postId={post.id} onCount={setCommentCount} /> : null}
        </div>
      </div>
      </article>
      {copied ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex justify-center px-4 md:bottom-8">
          <span className="rounded-full bg-contrast px-4 py-2 text-sm font-semibold text-contrast-ink shadow-lg">
            {t("post.linkCopied")}
          </span>
        </div>
      ) : null}
    </>
  );
}

function CommentThread({ postId, onCount }: { postId: string; onCount: (count: number) => void }) {
  const { user, profile } = useAuth();
  const { t } = useI18n();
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
      setError(errorText(cause, t));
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
        setError(errorText(cause, t));
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [postId, onCount, t]);

  async function send() {
    const content = text.trim();
    if (!content || !user) return;
    setBusy(true);
    setError("");
    try {
      const supabase = getSupabase();
      if (!supabase) throw new Error(t("common.supabaseNotConfigured"));
      const { error: insertError } = await supabase.from("comments").insert({
        post_id: postId,
        user_id: user.id,
        content,
      });
      if (insertError) throw insertError;
      setText("");
      await load();
    } catch (cause) {
      setError(errorText(cause, t));
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    const supabase = getSupabase();
    if (!supabase) return;
    const { error: deleteError } = await supabase.from("comments").delete().eq("id", id);
    if (deleteError) {
      setError(errorText(deleteError, t));
      return;
    }
    await load();
  }

  return (
    <div className="mt-3 border-t border-line pt-3">
      {loading ? <p className="text-sm text-muted">{t("comments.loading")}</p> : null}
      {!loading && comments.length === 0 ? <p className="text-sm text-muted">{t("comments.empty")}</p> : null}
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
                <button type="button" className="text-xs text-muted hover:text-danger" onClick={() => void remove(comment.id)}>
                  {t("post.delete")}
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
            placeholder={t("comments.placeholder")}
            className="h-10 min-w-0 flex-1 rounded-full bg-surface-2 px-4 outline-none ring-1 ring-transparent placeholder:text-muted focus:ring-accent"
          />
          <button type="submit" disabled={busy || !text.trim()} className="text-sm font-bold text-accent disabled:opacity-40">
            {t("comments.reply")}
          </button>
        </form>
      ) : (
        <Link href="/login" className="mt-3 inline-block text-sm font-semibold text-accent">
          {t("comments.login")}
        </Link>
      )}
      {error ? <p className="mt-2 text-sm text-danger">{error}</p> : null}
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

function RepostIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="m17 2.5 3.5 3.5L17 9.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M20 6H8.5A3.5 3.5 0 0 0 5 9.5V11" strokeLinecap="round" strokeLinejoin="round" />
      <path d="m7 21.5-3.5-3.5L7 14.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M4 18h11.5A3.5 3.5 0 0 0 19 14.5V13" strokeLinecap="round" strokeLinejoin="round" />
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

function BookmarkIcon({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8">
      <path d="M6 3.5h12a1 1 0 0 1 1 1V21l-7-4.2L5 21V4.5a1 1 0 0 1 1-1Z" strokeLinejoin="round" />
    </svg>
  );
}

function PinIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M15.5 3.5 20.5 8.5l-3 1-2 4.5-3.5-3.5L7 13.5l-2-2 3-3.5 4.5-2 1-3Z" strokeLinejoin="round" />
      <path d="m8.5 15.5-5 5" strokeLinecap="round" />
    </svg>
  );
}

function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M12 15V4" strokeLinecap="round" />
      <path d="m8 8 4-4 4 4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6 12v6a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
