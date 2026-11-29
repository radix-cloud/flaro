"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Avatar, VerifiedBadge } from "@/components/ui";
import { useAuth } from "@/components/auth-provider";
import { useI18n } from "@/components/i18n-provider";
import { formatRelative } from "@/lib/format";
import { errorText } from "@/lib/supabase";
import { fetchConversations, subscribeMessages } from "@/lib/messages";
import type { Conversation } from "@/lib/types";

export function MessagesView() {
  const { configured, loading, user } = useAuth();
  const { t, locale } = useI18n();
  const [items, setItems] = useState<Conversation[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error" | "guest">("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    if (loading || !configured) return;
    let active = true;
    const request = user ? fetchConversations(user.id) : Promise.resolve<Conversation[] | null>(null);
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

  // Realtime: при новом сообщении обновляем список диалогов.
  useEffect(() => {
    if (!configured || loading || !user) return;
    const unsubscribe = subscribeMessages(user.id, () => {
      fetchConversations(user.id)
        .then((rows) => setItems(rows))
        .catch(() => {});
    });
    return unsubscribe;
  }, [configured, loading, user]);

  return (
    <AppShell title="messages.title">
      {!configured ? <p className="px-4 py-8 text-muted">{t("messages.notConfigured")}</p> : null}
      {configured && state === "loading" ? <p className="px-4 py-8 text-muted">{t("common.loading")}</p> : null}
      {configured && state === "guest" ? (
        <div className="px-6 py-16 text-center">
          <p className="text-xl font-bold">{t("messages.guestTitle")}</p>
          <p className="mt-2 text-muted">{t("messages.guestText")}</p>
          <Link
            href="/login"
            className="mt-4 inline-flex h-10 items-center rounded-full bg-contrast px-5 text-[15px] font-bold text-contrast-ink"
          >
            {t("common.login")}
          </Link>
        </div>
      ) : null}
      {configured && state === "error" ? <p className="px-4 py-8 text-center text-danger">{error}</p> : null}
      {configured && state === "ready" && items.length === 0 ? (
        <div className="px-6 py-16 text-center">
          <p className="text-xl font-bold">{t("messages.emptyTitle")}</p>
          <p className="mt-2 text-muted">{t("messages.emptyText")}</p>
        </div>
      ) : null}
      {state === "ready" && items.length > 0 ? (
        <ul className="divide-y divide-line">
          {items.map((conversation) => (
            <li key={conversation.user.id}>
              <Link
                href={`/messages/${conversation.user.username}`}
                className="flex items-start gap-3 px-4 py-3.5 transition hover:bg-hover"
              >
                <Avatar url={conversation.user.avatar_url} name={conversation.user.display_name} size={48} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className="truncate font-bold">{conversation.user.display_name}</span>
                    {conversation.user.is_verified ? <VerifiedBadge text={conversation.user.badge_text} /> : null}
                    <span className="ml-auto shrink-0 text-sm text-muted">{formatRelative(conversation.lastAt, locale, t)}</span>
                  </span>
                  <span className="mt-0.5 flex items-center gap-2">
                    <span className={`truncate text-sm ${conversation.unread > 0 ? "font-semibold text-foreground" : "text-muted"}`}>
                      {conversation.lastMessage}
                    </span>
                    {conversation.unread > 0 ? (
                      <span className="ml-auto shrink-0 rounded-full bg-contrast px-2 py-0.5 text-xs font-bold text-contrast-ink">
                        {conversation.unread}
                      </span>
                    ) : null}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </AppShell>
  );
}
