"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useI18n } from "@/components/i18n-provider";
import { formatRelative } from "@/lib/format";

export function Logo({ withWord = true, size = 32 }: { withWord?: boolean; size?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className="shrink-0">
        <rect width="32" height="32" rx="9" className="fill-background stroke-line" strokeWidth="1" />
        <path d="M10 8.5h12.2v3.4H13.5V14h7.2v3.1h-7.2v6.4H10V8.5Z" className="fill-accent" />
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
        className="shrink-0 rounded-full bg-surface-2 object-cover"
      />
    );
  }
  return (
    <span
      style={style}
      className="grid shrink-0 place-items-center rounded-full bg-surface-2 text-sm font-bold text-foreground"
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
  const { t } = useI18n();
  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 align-middle">
      <svg
        viewBox="0 0 22 22"
        role="img"
        aria-label={t("common.verifiedAccount")}
        className={`${size === "lg" ? "h-[22px] w-[22px]" : "h-5 w-5"} shrink-0 text-[#1D9BF0]`}
        fill="currentColor"
      >
        <path d="M20.396 11c-.018-.646-.215-1.275-.57-1.816-.354-.54-.852-.972-1.438-1.246.223-.607.27-1.264.14-1.897-.131-.634-.437-1.218-.882-1.687-.47-.445-1.053-.75-1.687-.882-.633-.13-1.29-.083-1.897.14-.273-.587-.704-1.086-1.245-1.44S11.647 1.62 11 1.604c-.646.017-1.273.213-1.813.568s-.969.854-1.24 1.44c-.608-.223-1.267-.272-1.902-.14-.635.13-1.22.436-1.69.882-.445.47-.749 1.055-.878 1.688-.13.633-.08 1.29.144 1.896-.587.274-1.087.705-1.443 1.245-.356.54-.555 1.17-.574 1.817.02.647.218 1.276.574 1.817.356.54.856.972 1.443 1.245-.224.606-.274 1.263-.144 1.896.13.634.433 1.218.877 1.688.47.443 1.054.747 1.687.878.633.132 1.29.084 1.897-.136.274.586.705 1.084 1.246 1.439.54.354 1.17.551 1.816.569.647-.016 1.276-.213 1.817-.567s.972-.854 1.245-1.44c.604.239 1.266.296 1.903.164.636-.132 1.22-.447 1.68-.907.46-.46.776-1.044.908-1.681s.075-1.299-.165-1.903c.586-.274 1.084-.705 1.439-1.246.354-.54.551-1.17.569-1.816z" />
        <path d="M9.662 14.85l-3.429-3.428 1.293-1.302 2.072 2.072 4.4-4.794 1.347 1.246z" fill="#ffffff" />
      </svg>
      {text ? (
        <span
          className={`truncate rounded-full bg-accent/10 font-semibold text-accent ring-1 ring-accent/30 ${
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

export const contrastButtonClass =
  "inline-flex h-10 items-center justify-center rounded-full bg-contrast px-5 text-[15px] font-bold text-contrast-ink transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40";

export const outlineButtonClass =
  "inline-flex h-9 items-center justify-center rounded-full border border-line px-4 text-sm font-bold transition hover:bg-hover";

export function Spinner() {
  return (
    <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-foreground/20 border-t-foreground" />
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
  const { t, locale } = useI18n();
  const [time, setTime] = useState("");
  useEffect(() => {
    if (!iso) return;
    const update = () => setTime(formatRelative(iso, locale, t));
    update();
    const timer = window.setInterval(update, 60_000);
    return () => window.clearInterval(timer);
  }, [iso, locale, t]);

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
