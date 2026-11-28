"use client";

import { useEffect, useState } from "react";
import { useAuth, useRefresh } from "@/components/auth-provider";
import { PostCard } from "@/components/post-card";
import { errorText } from "@/lib/supabase";
import { fetchPosts } from "@/lib/posts";
import type { Post } from "@/lib/types";

export function Feed({ userId }: { userId?: string }) {
  const { configured, loading: authLoading, user } = useAuth();
  const { version } = useRefresh();
  const [posts, setPosts] = useState<Post[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    if (authLoading || !configured) return;
    let active = true;
    fetchPosts(userId ? { userId } : undefined, user?.id)
      .then((rows) => {
        if (!active) return;
        setPosts(rows);
        setState("ready");
      })
      .catch((cause) => {
        if (!active) return;
        setError(errorText(cause));
        setState("error");
      });
    return () => {
      active = false;
    };
  }, [authLoading, configured, user?.id, userId, version]);

  if (!configured) return <SetupHint />;
  if (state === "loading") return <FeedSkeleton />;
  if (state === "error") return <p className="px-4 py-8 text-center text-rose-400">{error}</p>;
  if (posts.length === 0) {
    return (
      <div className="px-6 py-16 text-center">
        <p className="text-xl font-bold">Пока тихо</p>
        <p className="mt-2 text-muted">Напишите первый пост — текст, фото или видео.</p>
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
          <div className="h-10 w-10 rounded-full bg-white/10" />
          <div className="flex-1 space-y-2 pt-1">
            <div className="h-3 w-40 rounded bg-white/10" />
            <div className="h-3 w-full rounded bg-white/5" />
            <div className="h-3 w-2/3 rounded bg-white/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

function SetupHint() {
  return (
    <div className="m-4 rounded-2xl border border-line bg-white/[0.03] p-5">
      <p className="text-lg font-bold">Подключите Supabase</p>
      <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-6 text-zinc-300">
        <li>
          В <code className="text-fuchsia-200">.env.local</code> вставьте URL проекта и anon key.
        </li>
        <li>
          В SQL Editor выполните <code className="text-fuchsia-200">supabase/schema.sql</code> — таблицы, права и бакет media.
        </li>
        <li>Перезапустите dev-сервер и зарегистрируйтесь.</li>
        <li>
          Галочка создателя: в таблице profiles поставьте <code className="text-fuchsia-200">is_verified = true</code> и текст в{" "}
          <code className="text-fuchsia-200">badge_text</code>.
        </li>
      </ol>
    </div>
  );
}
