"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { Avatar, VerifiedBadge } from "@/components/ui";
import { useAuth } from "@/components/auth-provider";
import { useCall } from "@/components/call-provider";
import { useI18n } from "@/components/i18n-provider";
import { formatRelative } from "@/lib/format";
import { errorText } from "@/lib/supabase";
import {
  callMessageText,
  fetchMessages,
  fetchProfileByUsername,
  isCallMessage,
  markMessagesRead,
  sendMessage,
  subscribeMessages,
} from "@/lib/messages";
import type { Author, Message } from "@/lib/types";

// Подписка на window.visualViewport: на iOS Safari/PWA при открытии клавиатуры
// видимая область уменьшается — держим контейнер чата точно по ней.
function subscribeViewport(onChange: () => void) {
  const viewport = window.visualViewport;
  if (!viewport) return () => {};
  viewport.addEventListener("resize", onChange);
  viewport.addEventListener("scroll", onChange);
  return () => {
    viewport.removeEventListener("resize", onChange);
    viewport.removeEventListener("scroll", onChange);
  };
}

/** Высота видимой области (над клавиатурой). */
function getViewportHeight() {
  return window.visualViewport?.height ?? 0;
}

/** Смещение видимой области относительно layout viewport. */
function getViewportTop() {
  return window.visualViewport?.offsetTop ?? 0;
}

/** Значение для серверного рендера/гидратации. */
function getViewportFallback() {
  return 0;
}

export function ChatView() {
  const params = useParams<{ username: string }>();
  const username = decodeURIComponent(params.username ?? "");
  const { configured, loading, user } = useAuth();
  const { startCall } = useCall();
  const { t, locale } = useI18n();
  const [other, setOther] = useState<Author | null>(null);
  const [otherState, setOtherState] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const viewportHeight = useSyncExternalStore(subscribeViewport, getViewportHeight, getViewportFallback);
  const viewportTop = useSyncExternalStore(subscribeViewport, getViewportTop, getViewportFallback);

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

  // Плавный автоскролл вниз при открытии чата и при новом сообщении.
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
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
      {/* Фиксированный контейнер диалога: на мобильных перекрывает весь экран и подстраивается под клавиатуру */}
      <div
        className="fixed inset-0 z-40 flex flex-col bg-black md:static md:h-[100dvh]"
        style={viewportHeight > 0 ? { height: `${viewportHeight}px`, top: `${viewportTop}px` } : undefined}
      >
        {/* Шапка диалога — жёстко закреплена сверху */}
        <div className="flex shrink-0 items-center gap-3 border-b border-zinc-800 bg-black px-4 py-3">
          <Link
            href="/messages"
            aria-label={t("chat.back")}
            className="-ml-1 rounded-full p-1 text-white transition hover:bg-zinc-900"
          >
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M15 5l-7 7 7 7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </Link>
          {other ? (
            <Link href={`/profile/${other.username}`} className="flex min-w-0 items-center gap-2.5">
              <Avatar url={other.avatar_url} name={other.display_name} size={40} />
              <span className="min-w-0">
                <span className="flex items-center gap-1.5">
                  <span className="truncate font-bold text-white">{other.display_name}</span>
                  {other.is_verified ? <VerifiedBadge text={other.badge_text} /> : null}
                </span>
                <span className="block truncate text-sm text-zinc-500">@{other.username}</span>
              </span>
            </Link>
          ) : (
            <span className="text-zinc-500">{t("common.loading")}</span>
          )}
          {other && user ? (
            <div className="ml-auto flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => startCall(other, "audio")}
                aria-label={t("chat.callAudio")}
                className="grid h-9 w-9 place-items-center rounded-full text-white transition hover:bg-zinc-900"
              >
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden>
                  <path d="M6.6 3.5c.5-.1 1 .2 1.2.7l1.3 3.1c.2.5 0 1-.4 1.3l-1.4 1a12.3 12.3 0 0 0 4.9 4.9l1-1.4c.3-.4.8-.6 1.3-.4l3.1 1.3c.5.2.8.7.7 1.2l-.4 2A2 2 0 0 1 16 19.7 15.5 15.5 0 0 1 4.3 8a2 2 0 0 1 1.9-2.4l2-.4Z" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => startCall(other, "video")}
                aria-label={t("chat.callVideo")}
                className="grid h-9 w-9 place-items-center rounded-full text-white transition hover:bg-zinc-900"
              >
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden>
                  <path d="M4 6.5A2 2 0 0 1 6 4.5h7a2 2 0 0 1 2 2v3l3.2-2a1 1 0 0 1 1.8.9v7.2a1 1 0 0 1-1.8.9l-3.2-2v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-11Z" />
                </svg>
              </button>
            </div>
          ) : null}
        </div>

        {configured && !loading && !user ? (
          <div className="grid flex-1 place-items-center px-6 text-center">
            <div>
              <p className="text-xl font-bold text-white">{t("chat.guestTitle")}</p>
              <p className="mt-2 text-zinc-500">{t("chat.guestText")}</p>
              <Link
                href="/login"
                className="mt-4 inline-flex h-10 items-center rounded-full bg-white px-5 text-[15px] font-bold text-black"
              >
                {t("common.login")}
              </Link>
            </div>
          </div>
        ) : null}

        {user ? (
          <>
            {/* Область сообщений — прокручивается, занимает всё свободное место */}
            <div ref={listRef} className="flex-1 space-y-2 overflow-y-auto overscroll-contain px-4 py-3">
              {messages.length === 0 && other ? (
                <p className="grid min-h-full place-items-center text-center text-zinc-500">
                  {t("chat.start", { username: other.username })}
                </p>
              ) : (
                messages.map((message) => {
                  // Системные сообщения о звонках показываем по центру, без пузыря.
                  if (isCallMessage(message.content)) {
                    return (
                      <div key={message.id} className="flex justify-center py-0.5">
                        <span className="rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1 text-xs text-zinc-400">
                          {callMessageText(message.content)}
                        </span>
                      </div>
                    );
                  }
                  const mine = message.sender_id === user.id;
                  return (
                    <div key={message.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                      <div
                        className={`max-w-[80%] rounded-2xl px-3.5 py-2 ${
                          mine ? "bg-white text-black" : "border border-zinc-800 bg-zinc-900 text-white"
                        }`}
                      >
                        <p className="whitespace-pre-wrap break-words text-[15px] leading-5">{message.content}</p>
                        <p className={`mt-1 text-xs ${mine ? "text-black/60" : "text-zinc-500"}`}>
                          {formatRelative(message.created_at, locale, t)}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Поле ввода — строго прижато к низу контейнера, без отступа под скрытую панель */}
            <div className="shrink-0 border-t border-zinc-800 bg-black px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
              {error ? <p className="mb-2 text-sm text-danger">{error}</p> : null}
              <form
                className="flex items-center gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  void submit();
                }}
              >
                {/* Обёртка с рамкой и flex-центрированием: текст и placeholder ровно по центру по вертикали */}
                <div className="flex h-11 min-w-0 flex-1 items-center rounded-full border border-zinc-800 px-4">
                  <input
                    value={draft}
                    maxLength={2000}
                    placeholder={t("chat.placeholder")}
                    onChange={(event) => setDraft(event.target.value)}
                    className="h-5 w-full min-w-0 bg-transparent text-[15px] leading-5 text-white outline-none placeholder:text-zinc-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={sending || draft.trim().length === 0}
                  aria-label={t("chat.send")}
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white text-black transition hover:bg-zinc-200 disabled:opacity-40"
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
