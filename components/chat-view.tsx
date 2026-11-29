"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { Avatar, VerifiedBadge } from "@/components/ui";
import { useAuth } from "@/components/auth-provider";
import { useI18n } from "@/components/i18n-provider";
import { formatRelative } from "@/lib/format";
import { errorText } from "@/lib/supabase";
import {
  fetchMessages,
  fetchProfileByUsername,
  markMessagesRead,
  sendMessage,
  subscribeMessages,
} from "@/lib/messages";
import type { Author, Message } from "@/lib/types";

export function ChatView() {
  const params = useParams<{ username: string }>();
  const username = decodeURIComponent(params.username ?? "");
  const { configured, loading, user } = useAuth();
  const { t, locale } = useI18n();
  const [other, setOther] = useState<Author | null>(null);
  const [otherState, setOtherState] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  // Загружаем профиль собеседника по имени пользователя.
  useEffect(() => {
    if (!configured) return;
    let active = true;
    fetchProfileByUsername(username)
      .then((profile) => {
        if (!active) return;
        if (!profile) {
          setOtherState("missing");
          return;
        }
        setOther(profile);
        setOtherState("ready");
      })
      .catch((cause) => {
        if (!active) return;
        setError(errorText(cause, t));
        setOtherState("error");
      });
    return () => {
      active = false;
    };
  }, [configured, username, t]);

  // Загружаем переписку и подписываемся на новые сообщения (Realtime).
  useEffect(() => {
    if (!configured || !user || !other) return;
    let active = true;
    fetchMessages(user.id, other.id)
      .then((rows) => {
        if (!active) return;
        setMessages(rows);
        void markMessagesRead(user.id, other.id).catch(() => {});
      })
      .catch((cause) => {
        if (!active) return;
        setError(errorText(cause, t));
      });
    const unsubscribe = subscribeMessages(user.id, (message) => {
      if (message.sender_id !== other.id && message.receiver_id !== other.id) return;
      setMessages((current) => (current.some((item) => item.id === message.id) ? current : [...current, message]));
      if (message.receiver_id === user.id) void markMessagesRead(user.id, other.id).catch(() => {});
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [configured, user, other, t]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  if (!configured) {
    return (
      <AppShell title="messages.title">
        <p className="px-4 py-8 text-muted">{t("messages.notConfigured")}</p>
      </AppShell>
    );
  }

  if (otherState === "missing") {
    return (
      <AppShell title="messages.title">
        <div className="px-6 py-16 text-center">
          <p className="text-xl font-bold">{t("chat.missing")}</p>
          <p className="mt-2 text-muted">@{username}</p>
          <Link href="/messages" className="mt-4 inline-flex text-accent">
            {t("chat.backToMessages")}
          </Link>
        </div>
      </AppShell>
    );
  }

  async function submit() {
    const text = draft.trim();
    if (!text || !user || !other || sending) return;
    setSending(true);
    setError("");
    try {
      const message = await sendMessage(user.id, other.id, text);
      setMessages((current) => (current.some((item) => item.id === message.id) ? current : [...current, message]));
      setDraft("");
    } catch (cause) {
      setError(errorText(cause, t));
    } finally {
      setSending(false);
    }
  }

  return (
    <AppShell title="messages.title">
      {/* Высота = экран минус закреплённая шапка страницы AppShell */}
      <div className="flex h-[calc(100dvh-60px)] flex-col">
        {/* Шапка диалога — закреплена сверху */}
        <div className="flex shrink-0 items-center gap-3 border-b border-line px-4 py-3">
          <Link href="/messages" aria-label={t("chat.back")} className="-ml-1 rounded-full p-1 text-muted transition hover:bg-hover">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M15 5l-7 7 7 7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </Link>
          {other ? (
            <Link href={`/profile/${other.username}`} className="flex min-w-0 items-center gap-2.5">
              <Avatar url={other.avatar_url} name={other.display_name} size={40} />
              <span className="min-w-0">
                <span className="flex items-center gap-1.5">
                  <span className="truncate font-bold">{other.display_name}</span>
                  {other.is_verified ? <VerifiedBadge text={other.badge_text} /> : null}
                </span>
                <span className="block truncate text-sm text-muted">@{other.username}</span>
              </span>
            </Link>
          ) : (
            <span className="text-muted">{t("common.loading")}</span>
          )}
        </div>

        {configured && !loading && !user ? (
          <div className="grid flex-1 place-items-center px-6 text-center">
            <div>
              <p className="text-xl font-bold">{t("chat.guestTitle")}</p>
              <p className="mt-2 text-muted">{t("chat.guestText")}</p>
              <Link
                href="/login"
                className="mt-4 inline-flex h-10 items-center rounded-full bg-contrast px-5 text-[15px] font-bold text-contrast-ink"
              >
                {t("common.login")}
              </Link>
            </div>
          </div>
        ) : null}

        {user ? (
          <>
            {/* Область сообщений — занимает всё свободное место и прокручивается */}
            <div className="flex-1 overflow-y-auto">
              {messages.length === 0 && other ? (
                <p className="grid min-h-full place-items-center px-6 text-center text-muted">
                  {t("chat.start", { username: other.username })}
                </p>
              ) : (
                <ul className="flex min-h-full flex-col justify-end divide-y divide-line">
                  {messages.map((message) => {
                    const mine = message.sender_id === user.id;
                    return (
                      <li key={message.id} className={`flex ${mine ? "justify-end" : "justify-start"} px-4 py-2`}>
                        <div
                          className={`max-w-[80%] rounded-2xl px-3.5 py-2 ${
                            mine ? "bg-contrast text-contrast-ink" : "border border-line bg-surface"
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words text-[15px] leading-5">{message.content}</p>
                          <p className={`mt-1 text-xs ${mine ? "text-contrast-ink/70" : "text-muted"}`}>
                            {formatRelative(message.created_at, locale, t)}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
              <div ref={endRef} className="h-0" />
            </div>

            {/* Поле ввода — строго прижато к низу над нижней панелью */}
            <div className="shrink-0 border-t border-line bg-background px-3 py-2 pb-16 md:pb-3">
              {error ? <p className="mb-2 text-sm text-danger">{error}</p> : null}
              <form
                className="flex items-center gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  void submit();
                }}
              >
                <input
                  value={draft}
                  maxLength={2000}
                  placeholder={t("chat.placeholder")}
                  onChange={(event) => setDraft(event.target.value)}
                  className="h-11 min-w-0 flex-1 rounded-full border border-line bg-transparent px-4 text-foreground outline-none focus:border-accent"
                />
                <button
                  type="submit"
                  disabled={sending || draft.trim().length === 0}
                  aria-label={t("chat.send")}
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-accent text-white transition hover:brightness-110 disabled:opacity-40"
                >
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path d="M4 12 20 4l-6 16-3.5-6.5L4 12Z" strokeLinejoin="round" />
                  </svg>
                </button>
              </form>
            </div>
          </>
        ) : null}
      </div>
    </AppShell>
  );
}
