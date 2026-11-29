"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { PostCard } from "@/components/post-card";
import { useAuth } from "@/components/auth-provider";
import { useI18n } from "@/components/i18n-provider";
import { errorText } from "@/lib/supabase";
import { fetchPosts, incrementPostViews } from "@/lib/posts";
import type { Post } from "@/lib/types";

export function PostView({ id }: { id: string }) {
  const { configured, loading, user } = useAuth();
  const { t } = useI18n();
  const [post, setPost] = useState<Post | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!configured) return;
    void incrementPostViews(id);
  }, [configured, id]);

  useEffect(() => {
    if (loading || !configured) return;
    let active = true;
    fetchPosts({ postId: id }, user?.id)
      .then((rows) => {
        if (!active) return;
        if (!rows[0]) setState("missing");
        else {
          setPost(rows[0]);
          setState("ready");
        }
      })
      .catch((cause) => {
        if (!active) return;
        setError(errorText(cause, t));
        setState("error");
      });
    return () => {
      active = false;
    };
  }, [configured, id, loading, user?.id, t]);

  return (
    <AppShell title="post.title">
      {!configured ? <p className="px-4 py-8 text-muted">{t("post.notConfigured")}</p> : null}
      {configured && state === "loading" ? <p className="px-4 py-8 text-muted">{t("common.loading")}</p> : null}
      {configured && state === "error" ? <p className="px-4 py-8 text-danger">{error}</p> : null}
      {configured && state === "missing" ? <p className="px-4 py-8 text-muted">{t("post.missing")}</p> : null}
      {post ? <PostCard post={post} expanded /> : null}
    </AppShell>
  );
}
