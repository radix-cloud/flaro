"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { PostCard } from "@/components/post-card";
import { useAuth } from "@/components/auth-provider";
import { useI18n } from "@/components/i18n-provider";
import { errorText } from "@/lib/supabase";
import { fetchBookmarkedPosts } from "@/lib/posts";
import type { Post } from "@/lib/types";

export function BookmarksView() {
  const { configured, loading, user } = useAuth();
  const { t } = useI18n();
  const [posts, setPosts] = useState<Post[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error" | "guest">("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    if (loading || !configured) return;
    let active = true;
    const request = user ? fetchBookmarkedPosts(user.id) : Promise.resolve<Post[] | null>(null);
    request
      .then((rows) => {
        if (!active) return;
        if (rows === null) {
          setState("guest");
          return;
        }
        setPosts(rows);
        setState("ready");
      })
      .catch((cause) => {
        if (!active) return;
        setError(errorText(cause, t));
        setState("error");
      });
    return () => {
      active = false;
    };
  }, [configured, loading, user, t]);

  return (
    <AppShell title="bookmarks.title">
      {!configured ? <p className="px-4 py-8 text-muted">{t("bookmarks.notConfigured")}</p> : null}
      {configured && state === "loading" ? <p className="px-4 py-8 text-muted">{t("common.loading")}</p> : null}
      {configured && state === "guest" ? (
        <div className="px-6 py-16 text-center">
          <p className="text-xl font-bold">{t("bookmarks.guestTitle")}</p>
          <p className="mt-2 text-muted">{t("bookmarks.guestText")}</p>
          <Link href="/login" className="mt-4 inline-flex h-10 items-center rounded-full bg-contrast px-5 text-[15px] font-bold text-contrast-ink">
            {t("common.login")}
          </Link>
        </div>
      ) : null}
      {configured && state === "error" ? <p className="px-4 py-8 text-center text-danger">{error}</p> : null}
      {configured && state === "ready" && posts.length === 0 ? (
        <div className="px-6 py-16 text-center">
          <p className="text-xl font-bold">{t("bookmarks.emptyTitle")}</p>
          <p className="mt-2 text-muted">{t("bookmarks.emptyText")}</p>
        </div>
      ) : null}
      {state === "ready" ? posts.map((post) => <PostCard key={post.id} post={post} />) : null}
    </AppShell>
  );
}
