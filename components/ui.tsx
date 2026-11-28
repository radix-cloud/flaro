"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatRelative } from "@/lib/format";

export function Logo({ withWord = true, size = 32 }: { withWord?: boolean; size?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className="shrink-0">
        <defs>
          <linearGradient id="flaro-mark" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#6d5efc" />
            <stop offset="0.55" stopColor="#22d3ee" />
            <stop offset="1" stopColor="#e879f9" />
          </linearGradient>
        </defs>
        <rect width="32" height="32" rx="9" fill="url(#flaro-mark)" />
        <path
          d="M10 8.5h12.2v3.4H13.5V14h7.2v3.1h-7.2v6.4H10V8.5Z"
          fill="white"
        />
      </svg>
      {withWord ? (
        <span className="text-[22px] font-extrabold tracking-tight">Flaro</span>
      ) : null}
    </span>
  );
}

export function Avatar({
  url,
  name,
  size = 40,
}: {
  url?: string | null;
  name: string;
  size?: number;
}) {
  const letter = (name || "?").trim().slice(0, 1).toUpperCase() || "?";
  const style = { width: size, height: size };
  if (url) {
    return (
      <img
        src={url}
        alt=""
        style={style}
        className="shrink-0 rounded-full object-cover bg-zinc-900"
      />
    );
  }
  return (
    <span
      style={style}
      className="grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#6d5efc] to-[#22d3ee] text-sm font-bold text-white"
    >
      {letter}
    </span>
  );
}

export function VerifiedBadge({
  text,
  size = "sm",
}: {
  text?: string | null;
  size?: "sm" | "lg";
}) {
  const mark = size === "lg" ? 22 : 18;
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 align-middle">
      <span
        title="Подтверждённый создатель"
        className="verified-mark inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-cyan-300 via-violet-500 to-fuchsia-400 shadow-[0_0_12px_rgba(124,92,255,0.85)]"
        style={{ width: mark, height: mark }}
      >
        <svg viewBox="0 0 16 16" width={mark - 6} height={mark - 6} aria-hidden>
          <path
            d="M3.2 8.3 6.3 11.4 12.8 4.6"
            fill="none"
            stroke="white"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      {text ? (
        <span
          className={`truncate rounded-full bg-gradient-to-r from-violet-500/25 via-fuchsia-500/20 to-cyan-400/20 font-semibold text-fuchsia-100 ring-1 ring-fuchsia-300/50 ${
            size === "lg" ? "px-2.5 py-0.5 text-xs" : "px-2 py-px text-[11px]"
          }`}
        >
          {text}
        </span>
      ) : null}
    </span>
  );
}

export const primaryButtonClass =
  "inline-flex h-10 items-center justify-center rounded-full bg-accent px-5 text-[15px] font-bold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40";

export const outlineButtonClass =
  "inline-flex h-9 items-center justify-center rounded-full border border-line px-4 text-sm font-bold transition hover:bg-white/5";

export function Spinner() {
  return (
    <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-white/20 border-t-white" />
  );
}

export function NameRow({
  author,
  iso,
  size = "sm",
}: {
  author: { display_name: string; username: string; is_verified: boolean; badge_text: string | null };
  iso?: string;
  size?: "sm" | "lg";
}) {
  const [time, setTime] = useState("");
  useEffect(() => {
    if (!iso) return;
    const update = () => setTime(formatRelative(iso));
    update();
    const timer = window.setInterval(update, 60_000);
    return () => window.clearInterval(timer);
  }, [iso]);

  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
      <Link
        href={`/profile/${author.username}`}
        className={`truncate font-bold hover:underline ${size === "lg" ? "text-xl" : ""}`}
      >
        {author.display_name}
      </Link>
      {author.is_verified ? <VerifiedBadge text={author.badge_text} size={size === "lg" ? "lg" : "sm"} /> : null}
      <Link href={`/profile/${author.username}`} className="truncate text-muted hover:underline">
        @{author.username}
      </Link>
      {time ? <span className="text-muted">· {time}</span> : null}
    </span>
  );
}
