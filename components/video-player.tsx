"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ChangeEvent, SyntheticEvent, TouchEvent } from "react";
import Link from "next/link";
import { useAuth } from "@/components/auth-provider";
import { useI18n } from "@/components/i18n-provider";
import { Avatar, VerifiedBadge } from "@/components/ui";
import { RichText } from "@/components/rich-text";
import { formatCount } from "@/lib/format";
import { isFollowing, setFollow } from "@/lib/follows";
import type { Author } from "@/lib/types";

type VideoPlayerProps = {
  src: string;
  autoplay?: boolean;
  author?: Author | null;
  content?: string;
  likeCount?: number;
  commentCount?: number;
  repostCount?: number;
  liked?: boolean;
  reposted?: boolean;
  bookmarked?: boolean;
  onToggleLike?: () => void;
  onToggleRepost?: () => void;
  onToggleBookmark?: () => void;
  onShare?: () => void;
  onReply?: () => void;
};

/** Доступные скорости воспроизведения. */
const SPEEDS: readonly number[] = [1, 1.5, 2];

/**
 * Видеоплеер в стиле X/Twitter:
 * - в ленте видео играет автоматически без звука (autoPlay/muted/loop/playsInline + webkit-playsinline),
 *   автозапуск через IntersectionObserver при попадании карточки в видимую область (>=50%) и автопауза при пролистывании;
 * - отдельная кнопка в углу ленты переключает звук, не останавливая воспроизведение;
 * - по тапу по видео открывается собственный полноэкранный просмотрщик Flaro (fixed inset-0 z-50 bg-black):
 *   стрелка назад и меню сверху, видео по центру, автор/подписка/текст/действия/таймлайн/скорость/звук снизу;
 * - при открытии звук включается, при закрытии снова выключается — видео продолжает играть с того же момента.
 * Используется один и тот же <video>, поэтому перемотки при переходе между режимами не происходит.
 */
export function VideoPlayer({
  src,
  autoplay = true,
  author = null,
  content = "",
  likeCount = 0,
  commentCount = 0,
  repostCount = 0,
  liked = false,
  reposted = false,
  bookmarked = false,
  onToggleLike,
  onToggleRepost,
  onToggleBookmark,
  onShare,
  onReply,
}: VideoPlayerProps) {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const videoRef = useRef<HTMLVideoElement>(null);
  const iconTimerRef = useRef<number | null>(null);
  const touchStartRef = useRef<number | null>(null);
  const swipedRef = useRef(false);

  const [muted, setMuted] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [centerIcon, setCenterIcon] = useState<"play" | "pause" | null>(null);
  const [rate, setRate] = useState(1);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [following, setFollowing] = useState(false);

  // Автозапуск и автопауза по видимости — только в ленте. В полноэкранном режиме не трогаем звук и воспроизведение.
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;

    if (!fullscreen) {
      // Safari на iOS запускает видео только без звука: принудительно выставляем muted и зовём play().
      el.muted = true;
      if (autoplay) {
        const initial = el.play();
        if (initial) initial.catch(() => {});
      }
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (fullscreen) continue;
          if (entry.isIntersecting) {
            // Карточка видна хотя бы на 50% — принудительно запускаем без звука.
            el.muted = true;
            if (autoplay) {
              const attempt = el.play();
              if (attempt) attempt.catch(() => {});
            }
          } else if (!el.paused) {
            // Карточка ушла из кадра — ставим на паузу.
            el.pause();
          }
        }
      },
      { threshold: 0.5 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [autoplay, fullscreen]);

  // Применяем выбранную скорость воспроизведения.
  useEffect(() => {
    const el = videoRef.current;
    if (el) el.playbackRate = rate;
  }, [rate]);

  // Закрытие полноэкранного режима: звук снова выключается, видео продолжает играть в ленте.
  const closeFullscreen = useCallback(() => {
    const el = videoRef.current;
    setFullscreen(false);
    setCenterIcon(null);
    if (el) {
      el.muted = true;
      const attempt = el.play();
      if (attempt) attempt.catch(() => {});
    }
    setMuted(true);
  }, []);

  // Закрытие по клавише Escape.
  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeFullscreen();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen, closeFullscreen]);

  // Блокируем прокрутку страницы под полноэкранным просмотром.
  useEffect(() => {
    if (!fullscreen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [fullscreen]);

  // Статус подписки на автора — для кнопки «Подписаться / Follow» в полноэкранном режиме.
  useEffect(() => {
    if (!user || !author || user.id === author.id) return;
    let active = true;
    isFollowing(user.id, author.id)
      .then((value) => {
        if (active) setFollowing(value);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user, author]);

  // Открытие полноэкранного режима: включаем звук и продолжаем с текущего момента.
  function openFullscreen() {
    const el = videoRef.current;
    if (!el) return;
    el.muted = false;
    setMuted(false);
    setProgress(el.currentTime);
    setDuration(Number.isFinite(el.duration) ? el.duration : 0);
    const attempt = el.play();
    if (attempt) attempt.catch(() => {});
    setFullscreen(true);
  }

  // Пауза/воспроизведение в ленте (кнопка по центру, когда видео остановлено).
  function togglePlay() {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      const attempt = el.play();
      if (attempt) attempt.catch(() => {});
    } else {
      el.pause();
    }
  }

  // Включение/выключение звука (кнопка в углу ленты и кнопка в полноэкранном режиме).
  function toggleMute() {
    const el = videoRef.current;
    if (!el) return;
    const next = !el.muted;
    el.muted = next;
    setMuted(next);
    if (!next && el.paused) {
      const attempt = el.play();
      if (attempt) attempt.catch(() => {});
    }
  }

  // Тап по центру в полноэкранном режиме: пауза / воспроизведение с краткой анимацией иконки.
  function toggleFullPlay() {
    if (swipedRef.current) {
      swipedRef.current = false;
      return;
    }
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      const attempt = el.play();
      if (attempt) attempt.catch(() => {});
      flashCenter("pause");
    } else {
      el.pause();
      flashCenter("play");
    }
  }

  function flashCenter(kind: "play" | "pause") {
    setCenterIcon(kind);
    if (iconTimerRef.current !== null) window.clearTimeout(iconTimerRef.current);
    iconTimerRef.current = window.setTimeout(() => setCenterIcon(null), 800);
  }

  function handleTimeUpdate(event: SyntheticEvent<HTMLVideoElement>) {
    if (!fullscreen) return;
    setProgress(event.currentTarget.currentTime);
  }

  function handleDurationChange(event: SyntheticEvent<HTMLVideoElement>) {
    const value = event.currentTarget.duration;
    setDuration(Number.isFinite(value) ? value : 0);
  }

  function seek(event: ChangeEvent<HTMLInputElement>) {
    const el = videoRef.current;
    const value = Number(event.currentTarget.value);
    if (el) el.currentTime = value;
    setProgress(value);
  }

  function cycleSpeed() {
    const index = SPEEDS.indexOf(rate);
    setRate(SPEEDS[(index + 1) % SPEEDS.length]);
  }

  async function toggleFollow() {
    if (!user || !author || user.id === author.id) return;
    const next = !following;
    setFollowing(next);
    try {
      await setFollow(user.id, author.id, next);
    } catch {
      setFollowing(!next);
    }
  }

  // Закрытие по свайпу вниз.
  function handleTouchStart(event: TouchEvent<HTMLDivElement>) {
    touchStartRef.current = event.touches[0]?.clientY ?? null;
    swipedRef.current = false;
  }

  function handleTouchMove(event: TouchEvent<HTMLDivElement>) {
    if (touchStartRef.current === null) return;
    const current = event.touches[0]?.clientY ?? touchStartRef.current;
    if (current - touchStartRef.current > 80) {
      touchStartRef.current = null;
      swipedRef.current = true;
      closeFullscreen();
    }
  }

  return (
    <div
      className={
        fullscreen
          ? "fixed inset-0 z-50 flex flex-col justify-between bg-black"
          : "relative mt-3 overflow-hidden rounded-2xl border border-line bg-black"
      }
      onTouchStart={fullscreen ? handleTouchStart : undefined}
      onTouchMove={fullscreen ? handleTouchMove : undefined}
    >
      {fullscreen ? (
        // Верхняя панель полноэкранного режима: закрытие слева, меню справа.
        <div className="relative z-10 flex items-center justify-between px-4 py-3">
          <button
            type="button"
            aria-label={t("common.close")}
            onClick={closeFullscreen}
            className="rounded-full bg-zinc-900/80 p-2 text-white transition hover:bg-zinc-800"
          >
            <BackIcon />
          </button>
          <button
            type="button"
            aria-label={t("video.menu")}
            className="rounded-full bg-zinc-900/80 p-2 text-white transition hover:bg-zinc-800"
          >
            <MoreIcon />
          </button>
        </div>
      ) : null}

      <div className={fullscreen ? "relative flex min-h-0 flex-1 items-center justify-center" : "relative"}>
        <video
          ref={videoRef}
          src={src}
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          {...{ "webkit-playsinline": "true" }}
          className={fullscreen ? "h-full w-full object-contain" : "max-h-[520px] w-full object-contain"}
          onClick={fullscreen ? toggleFullPlay : openFullscreen}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onTimeUpdate={handleTimeUpdate}
          onDurationChange={handleDurationChange}
          onLoadedMetadata={handleDurationChange}
        />

        {fullscreen ? (
          centerIcon ? (
            <span className="pointer-events-none absolute grid h-20 w-20 place-items-center rounded-full bg-black/60 text-white">
              {centerIcon === "pause" ? <PauseIcon /> : <PlayIcon size={34} />}
            </span>
          ) : null
        ) : !playing ? (
          <button
            type="button"
            aria-label={t("video.play")}
            onClick={togglePlay}
            className="absolute inset-0 grid place-items-center"
          >
            <span className="grid h-14 w-14 place-items-center rounded-full bg-black/55 text-white transition hover:bg-black/70">
              <PlayIcon />
            </span>
          </button>
        ) : null}
      </div>

      {fullscreen ? (
        // Нижняя панель: автор, подписка, текст поста, кнопки действий, таймлайн, скорость и звук.
        <div className="relative z-10 shrink-0 border-t border-zinc-800 px-4 pb-4 pt-3 text-white">
          {author ? (
            <div className="flex items-start gap-3">
              <Link href={`/profile/${author.username}`} className="shrink-0">
                <Avatar url={author.avatar_url} name={author.display_name} size={44} />
              </Link>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <Link href={`/profile/${author.username}`} className="truncate font-bold hover:underline">
                    {author.display_name}
                  </Link>
                  {author.is_verified ? <VerifiedBadge text={author.badge_text} /> : null}
                </div>
                <Link
                  href={`/profile/${author.username}`}
                  className="block truncate text-sm text-zinc-500 hover:underline"
                >
                  @{author.username}
                </Link>
              </div>
              {user && user.id !== author.id ? (
                <button
                  type="button"
                  onClick={() => void toggleFollow()}
                  aria-pressed={following}
                  className={`h-9 shrink-0 rounded-full px-4 text-sm font-bold transition ${
                    following
                      ? "border border-zinc-600 text-white hover:border-red-500 hover:text-red-500"
                      : "bg-white text-black hover:bg-zinc-200"
                  }`}
                >
                  {following ? t("profile.followingState") : t("profile.follow")}
                </button>
              ) : null}
            </div>
          ) : null}

          {content ? (
            <div className="mt-3 max-h-24 overflow-y-auto whitespace-pre-wrap break-words text-[15px] leading-6 text-zinc-100">
              <RichText text={content} />
            </div>
          ) : null}

          <div className="mt-3 flex items-center justify-between border-t border-zinc-800 pt-3 text-zinc-400">
            <button
              type="button"
              aria-label={t("comments.reply")}
              onClick={() => {
                closeFullscreen();
                onReply?.();
              }}
              className="inline-flex items-center gap-1.5 transition hover:text-white"
            >
              <ReplyIcon />
              <span className="text-sm">{formatCount(commentCount, locale)}</span>
            </button>
            <button
              type="button"
              aria-label={t("post.repost")}
              aria-pressed={reposted}
              onClick={() => onToggleRepost?.()}
              className={`inline-flex items-center gap-1.5 transition hover:text-[#00ba7c] ${
                reposted ? "text-[#00ba7c]" : ""
              }`}
            >
              <RepostIcon />
              <span className="text-sm">{formatCount(repostCount, locale)}</span>
            </button>
            <button
              type="button"
              aria-label={t("video.like")}
              aria-pressed={liked}
              onClick={() => onToggleLike?.()}
              className={`inline-flex items-center gap-1.5 transition hover:text-[#f91880] ${
                liked ? "text-[#f91880]" : ""
              }`}
            >
              <HeartIcon filled={liked} />
              <span className="text-sm">{formatCount(likeCount, locale)}</span>
            </button>
            <button
              type="button"
              aria-label={t("post.bookmark")}
              aria-pressed={bookmarked}
              onClick={() => onToggleBookmark?.()}
              className={`inline-flex items-center gap-1.5 transition hover:text-white ${
                bookmarked ? "text-white" : ""
              }`}
            >
              <BookmarkIcon filled={bookmarked} />
            </button>
            <button
              type="button"
              aria-label={t("post.share")}
              onClick={() => onShare?.()}
              className="inline-flex items-center gap-1.5 transition hover:text-white"
            >
              <ShareIcon />
            </button>
          </div>

          <div className="mt-3 flex items-center gap-3">
            <span className="w-10 shrink-0 text-right text-xs tabular-nums text-zinc-400">
              {formatTime(progress)}
            </span>
            <input
              type="range"
              min={0}
              max={duration || 0}
              step={0.1}
              value={Math.min(progress, duration || 0)}
              onChange={seek}
              aria-label={t("video.timeline")}
              className="h-1 min-w-0 flex-1 cursor-pointer accent-white"
            />
            <span className="w-10 shrink-0 text-xs tabular-nums text-zinc-400">{formatTime(duration)}</span>
          </div>

          <div className="mt-3 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={cycleSpeed}
              aria-label={t("video.speed")}
              className="rounded-full bg-zinc-900/80 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-zinc-800"
            >
              {rate}x
            </button>
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? t("video.mute") : t("video.unmute")}
              className="grid h-9 w-9 place-items-center rounded-full bg-zinc-900/80 text-white transition hover:bg-zinc-800"
            >
              {muted ? <MutedIcon /> : <SoundIcon />}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          aria-label={muted ? t("video.mute") : t("video.unmute")}
          onClick={toggleMute}
          className="absolute bottom-3 right-3 grid h-9 w-9 place-items-center rounded-full bg-black/55 text-white transition hover:bg-black/75"
        >
          {muted ? <MutedIcon /> : <SoundIcon />}
        </button>
      )}
    </div>
  );
}

/** Форматирует секунды в «M:SS». */
function formatTime(value: number) {
  if (!Number.isFinite(value) || value < 0) return "0:00";
  const total = Math.floor(value);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function BackIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M20 12H4" strokeLinecap="round" />
      <path d="m10 6-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function MoreIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden>
      <circle cx="5" cy="12" r="1.8" />
      <circle cx="12" cy="12" r="1.8" />
      <circle cx="19" cy="12" r="1.8" />
    </svg>
  );
}

function PlayIcon({ size = 26 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden>
      <path d="M8 5.5v13l11-6.5z" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="34" height="34" fill="currentColor" aria-hidden>
      <rect x="6.5" y="5" width="3.6" height="14" rx="1" />
      <rect x="13.9" y="5" width="3.6" height="14" rx="1" />
    </svg>
  );
}

function ReplyIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M6 16.5 3.8 20 8 17.8A8.5 8.5 0 1 0 6 16.5Z" strokeLinejoin="round" />
    </svg>
  );
}

function RepostIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="m17 2.5 3.5 3.5L17 9.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M20 6H8.5A3.5 3.5 0 0 0 5 9.5V11" strokeLinecap="round" strokeLinejoin="round" />
      <path d="m7 21.5-3.5-3.5L7 14.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M4 18h11.5A3.5 3.5 0 0 0 19 14.5V13" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function HeartIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden
    >
      <path
        d="M12 19.4s-6.8-4.2-6.8-8.2A3.7 3.7 0 0 1 12 8.4a3.7 3.7 0 0 1 6.8 2.8c0 4-6.8 8.2-6.8 8.2Z"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function BookmarkIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden
    >
      <path d="M6 3.5h12a1 1 0 0 1 1 1V21l-7-4.2L5 21V4.5a1 1 0 0 1 1-1Z" strokeLinejoin="round" />
    </svg>
  );
}

function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M12 15V4" strokeLinecap="round" />
      <path d="m8 8 4-4 4 4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6 12v6a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function SoundIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" strokeLinejoin="round" />
      <path d="M15.5 9a4 4 0 0 1 0 6" strokeLinecap="round" />
      <path d="M18 6.5a7.5 7.5 0 0 1 0 11" strokeLinecap="round" />
    </svg>
  );
}

function MutedIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" strokeLinejoin="round" />
      <path d="m16 9.5 5 5M21 9.5l-5 5" strokeLinecap="round" />
    </svg>
  );
}
