"use client";

import { useEffect, useState } from "react";
import { useAuth, useRefresh } from "@/components/auth-provider";
import { useI18n } from "@/components/i18n-provider";
import { PostCard } from "@/components/post-card";
import { errorText } from "@/lib/supabase";
import { fetchPosts } from "@/lib/posts";
import { fetchFollowingIds } from "@/lib/follows";
import type { Post } from "@/lib/types";

export function Feed({ userId, mode = "all" }: { userId?: string; mode?: "all" | "following" }) {
  const { configured, loading: authLoading, user } = useAuth();
  const { t } = useI18n();
  const { version } = useRefresh();
  const [posts, setPosts] = useState<Post[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    if (authLoading || !configured) return;
    let active = true;

    let request: Promise<Post[]>;
    if (userId) {
      request = fetchPosts({ userId }, user?.id);
    } else if (mode === "following") {
      request = user
        ? fetchFollowingIds(user.id).then((ids) => fetchPosts({ userIds: ids }, user.id))
        : Promise.resolve([]);
    } else {
      // Глобальная лента: скрываем посты закрытых аккаунтов, на которые нет подписки.
      request = fetchPosts(undefined, user?.id).then(async (rows) => {
        if (!user) return rows;
        const ids = await fetchFollowingIds(user.id);
        const followed = new Set(ids);
        return rows.filter((post) => !post.author.is_private || post.author.id === user.id || followed.has(post.author.id));
      });
    }

    request
      .then((rows) => {
        if (!active) return;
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
  }, [authLoading, configured, user, userId, mode, version, t]);

  if (!configured) return <SetupHint />;
  if (state === "loading") return <FeedSkeleton />;
  if (state === "error") return <p className="px-4 py-8 text-center text-danger">{error}</p>;
  if (posts.length === 0) {
    return (
      <div className="px-6 py-16 text-center">
        <p className="text-xl font-bold">{t("feed.empty.title")}</p>
        <p className="mt-2 text-muted">
          {mode === "following" ? t("feed.empty.following") : t("feed.empty.all")}
        </p>
      </div>
    );
  }
  return (
    <div>
      {posts.map((post) => (
        <PostCard key={post.id} post={post} />
      ))}
    </div>
  );
}

function FeedSkeleton() {
  return (
    <div className="animate-pulse">
      {[0, 1, 2].map((item) => (
        <div key={item} className="flex gap-3 border-b border-line px-4 py-4">
          <div className="h-10 w-10 rounded-full bg-hover" />
          <div className="flex-1 space-y-2 pt-1">
            <div className="h-3 w-40 rounded bg-hover" />
            <div className="h-3 w-full rounded bg-hover" />
            <div className="h-3 w-2/3 rounded bg-hover" />
          </div>
        </div>
      ))}
    </div>
  );
}

function SetupHint() {
  const { t } = useI18n();
  return (
    <div className="m-4 rounded-2xl border border-line bg-surface p-5">
      <p className="text-lg font-bold">{t("feed.setup.title")}</p>
      <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-6 text-muted">
        <li>
          {t("feed.setup.step1.before")}
          <code className="text-accent">.env.local</code>
          {t("feed.setup.step1.after")}
        </li>
        <li>
          {t("feed.setup.step2.before")}
          <code className="text-accent">supabase/schema.sql</code>
          {t("feed.setup.step2.after")}
        </li>
        <li>{t("feed.setup.step3")}</li>
        <li>
          {t("feed.setup.step4.before")}
          <code className="text-accent">is_verified = true</code>
          {t("feed.setup.step4.after")}
          <code className="text-accent">badge_text</code>.
        </li>
      </ol>
    </div>
  );
}
