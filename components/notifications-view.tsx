"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Avatar, VerifiedBadge } from "@/components/ui";
import { useAuth } from "@/components/auth-provider";
import { useI18n } from "@/components/i18n-provider";
import { formatRelative } from "@/lib/format";
import type { TranslationKey } from "@/lib/i18n";
import { errorText } from "@/lib/supabase";
import { fetchNotifications } from "@/lib/notifications";
import type { NotificationItem, NotificationType } from "@/lib/types";

const ACTION_KEY: Record<NotificationType, TranslationKey> = {
  like: "notifications.action.like",
  comment: "notifications.action.comment",
  repost: "notifications.action.repost",
  follow: "notifications.action.follow",
};

export function NotificationsView() {
  const { configured, loading, user } = useAuth();
  const { t, locale } = useI18n();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error" | "guest">("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    if (loading || !configured) return;
    let active = true;
    const request = user ? fetchNotifications(user.id) : Promise.resolve<NotificationItem[] | null>(null);
    request
      .then((rows) => {
        if (!active) return;
        if (rows === null) {
          setState("guest");
          return;
        }
        setItems(rows);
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
    <AppShell title="notifications.title">
      {!configured ? <p className="px-4 py-8 text-muted">{t("notifications.notConfigured")}</p> : null}
      {configured && state === "loading" ? <p className="px-4 py-8 text-muted">{t("common.loading")}</p> : null}
      {configured && state === "guest" ? (
        <div className="px-6 py-16 text-center">
          <p className="text-xl font-bold">{t("notifications.guestTitle")}</p>
          <p className="mt-2 text-muted">{t("notifications.guestText")}</p>
          <Link href="/login" className="mt-4 inline-flex h-10 items-center rounded-full bg-contrast px-5 text-[15px] font-bold text-contrast-ink">
            {t("common.login")}
          </Link>
        </div>
      ) : null}
      {configured && state === "error" ? <p className="px-4 py-8 text-center text-danger">{error}</p> : null}
      {configured && state === "ready" && items.length === 0 ? (
        <div className="px-6 py-16 text-center">
          <p className="text-xl font-bold">{t("notifications.empty.title")}</p>
          <p className="mt-2 text-muted">{t("notifications.empty.text")}</p>
        </div>
      ) : null}
      {state === "ready" ? (
        <ul>
          {items.map((item) => (
            <li key={item.id} className="flex items-start gap-3 border-b border-line px-4 py-3.5">
              <Link href={`/profile/${item.actor.username}`} className="mt-0.5 shrink-0">
                <Avatar url={item.actor.avatar_url} name={item.actor.display_name} size={40} />
              </Link>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] leading-5">
                  <Link href={`/profile/${item.actor.username}`} className="font-bold hover:underline">
                    {item.actor.display_name}
                  </Link>
                  {item.actor.is_verified ? (
                    <>
                      {" "}
                      <VerifiedBadge text={item.actor.badge_text} />
                    </>
                  ) : null}
                  <span className="text-muted"> {t(ACTION_KEY[item.type])}</span>
                </p>
                <p className="mt-0.5 text-sm text-muted">{formatRelative(item.created_at, locale, t)}</p>
                {item.post ? (
                  <Link
                    href={`/post/${item.post.id}`}
                    className="mt-2 block truncate rounded-xl border border-line px-3 py-2 text-sm text-muted transition hover:bg-hover"
                  >
                    {item.post.content || t("notifications.media")}
                  </Link>
                ) : null}
              </div>
              <NotificationIcon type={item.type} />
            </li>
          ))}
        </ul>
      ) : null}
    </AppShell>
  );
}

function NotificationIcon({ type }: { type: NotificationType }) {
  if (type === "like") {
    return (
      <span className="mt-1 shrink-0 text-[#f91880]">
        <svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor">
          <path d="M12 19.4s-6.8-4.2-6.8-8.2A3.7 3.7 0 0 1 12 8.4a3.7 3.7 0 0 1 6.8 2.8c0 4-6.8 8.2-6.8 8.2Z" />
        </svg>
      </span>
    );
  }
  if (type === "repost") {
    return (
      <span className="mt-1 shrink-0 text-[#00ba7c]">
        <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="m17 2.5 3.5 3.5L17 9.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M20 6H8.5A3.5 3.5 0 0 0 5 9.5V11" strokeLinecap="round" strokeLinejoin="round" />
          <path d="m7 21.5-3.5-3.5L7 14.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M4 18h11.5A3.5 3.5 0 0 0 19 14.5V13" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    );
  }
  if (type === "comment") {
    return (
      <span className="mt-1 shrink-0 text-accent">
        <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M6 16.5 3.8 20 8 17.8A8.5 8.5 0 1 0 6 16.5Z" strokeLinejoin="round" />
        </svg>
      </span>
    );
  }
  return (
    <span className="mt-1 shrink-0 text-accent">
      <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8">
        <circle cx="12" cy="8.5" r="3.2" />
        <path d="M5.5 19.2a6.5 6.5 0 0 1 13 0" strokeLinecap="round" />
      </svg>
    </span>
  );
}
