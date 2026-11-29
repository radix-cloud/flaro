"use client";

import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/components/i18n-provider";

/**
 * Видеоплеер в стиле X/TikTok:
 * - первый кадр виден сразу (preload="auto", без чёрной заглушки);
 * - autoPlay/muted/loop/playsInline + webkit-playsinline — воспроизведение прямо в ленте на iPhone без системного плеера;
 * - автозапуск через IntersectionObserver при попадании карточки в видимую область (>=50%);
 * - принудительный video.muted = true и video.play() — гарантия автозапуска в Safari на iOS;
 * - автопауза при пролистывании;
 * - кнопка звука в углу без остановки воспроизведения.
 */
export function VideoPlayer({ src, autoplay = true }: { src: string; autoplay?: boolean }) {
  const { t } = useI18n();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;

    // Safari на iOS запускает видео только без звука: принудительно выставляем muted и зовём play().
    el.muted = true;
    if (autoplay) {
      const initial = el.play();
      if (initial) initial.catch(() => {});
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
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
  }, [autoplay]);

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

  return (
    <div className="relative mt-3 overflow-hidden rounded-2xl border border-line bg-black">
      <video
        ref={videoRef}
        src={src}
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        {...{ "webkit-playsinline": "true" }}
        className="max-h-[520px] w-full object-contain"
        onClick={togglePlay}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />
      {!playing ? (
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
      <button
        type="button"
        aria-label={muted ? t("video.mute") : t("video.unmute")}
        onClick={toggleMute}
        className="absolute bottom-3 right-3 grid h-9 w-9 place-items-center rounded-full bg-black/55 text-white transition hover:bg-black/75"
      >
        {muted ? <MutedIcon /> : <SoundIcon />}
      </button>
    </div>
  );
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden>
      <path d="M8 5.5v13l11-6.5z" />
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
