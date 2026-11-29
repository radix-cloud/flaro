"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth, useRefresh } from "@/components/auth-provider";
import { useI18n } from "@/components/i18n-provider";
import { Avatar, contrastButtonClass } from "@/components/ui";
import { inspectMedia, uploadMedia } from "@/lib/media";
import { errorText, getSupabase } from "@/lib/supabase";

const LIMIT = 280;

export function ComposeBox({
  autoFocus = false,
  onPosted,
}: {
  autoFocus?: boolean;
  onPosted?: () => void;
}) {
  const { user, profile, configured } = useAuth();
  const { t } = useI18n();
  const { bump } = useRefresh();
  const router = useRouter();
  const inputId = useId();
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  function chooseFile(next: File | null) {
    setPreview((current) => {
      if (current) URL.revokeObjectURL(current);
      return next ? URL.createObjectURL(next) : null;
    });
    setFile(next);
  }

  async function publish() {
    setError("");
    if (!configured) {
      setError(t("compose.errorNotConfigured"));
      return;
    }
    if (!user || !profile) {
      router.push("/login");
      return;
    }
    const content = text.trim();
    if (!content && !file) return;
    if (content.length > LIMIT) return;

    setBusy(true);
    try {
      let mediaUrl: string | null = null;
      let mediaType: "image" | "video" | null = null;
      if (file) {
        const uploaded = await uploadMedia(file, user.id, t);
        mediaUrl = uploaded.url;
        mediaType = uploaded.mediaType;
      }
      const supabase = getSupabase();
      if (!supabase) throw new Error(t("common.supabaseNotConfigured"));
      const { error: insertError } = await supabase.from("posts").insert({
        user_id: user.id,
        content,
        media_url: mediaUrl,
        media_type: mediaType,
      });
      if (insertError) throw insertError;
      setText("");
      chooseFile(null);
      bump();
      onPosted?.();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (cause) {
      setError(errorText(cause, t));
    } finally {
      setBusy(false);
    }
  }

  const remaining = LIMIT - text.length;
  const mediaKind = file?.type.startsWith("video/") ? "video" : "image";

  return (
    <form
      className="flex gap-3 border-b border-line px-4 py-3"
      onSubmit={(event) => {
        event.preventDefault();
        void publish();
      }}
    >
      <Avatar url={profile?.avatar_url} name={profile?.display_name || "F"} size={40} />
      <div className="min-w-0 flex-1">
        <textarea
          value={text}
          autoFocus={autoFocus}
          maxLength={LIMIT}
          rows={2}
          placeholder={user ? t("compose.placeholder") : t("compose.placeholderGuest")}
          className="max-h-60 w-full resize-none bg-transparent py-2 text-lg outline-none placeholder:text-muted"
          onChange={(event) => {
            setText(event.target.value);
            const el = event.target;
            el.style.height = "0px";
            el.style.height = `${Math.min(el.scrollHeight, 240)}px`;
          }}
          onKeyDown={(event) => {
            if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
              event.preventDefault();
              void publish();
            }
          }}
        />
        {preview ? (
          <div className="relative mt-2 overflow-hidden rounded-2xl border border-line">
            {mediaKind === "video" ? (
              <video src={preview} className="max-h-80 w-full bg-black" controls playsInline />
            ) : (
              <img src={preview} alt="" className="max-h-80 w-full object-cover" />
            )}
            <button
              type="button"
              aria-label={t("compose.removeFile")}
              className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-black/70 text-lg"
              onClick={() => chooseFile(null)}
            >
              ×
            </button>
          </div>
        ) : null}
        {error ? <p className="mt-2 text-sm text-danger">{error}</p> : null}
        <div className="mt-2 flex items-center justify-between border-t border-line pt-2">
          <label
            htmlFor={inputId}
            className="grid h-9 w-9 cursor-pointer place-items-center rounded-full text-accent hover:bg-accent/10"
            title={t("compose.mediaTitle")}
          >
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8">
              <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
              <circle cx="9" cy="10" r="1.4" fill="currentColor" stroke="none" />
              <path d="m3.8 16.5 4.4-3.6 3.2 2.6 2.4-2 6.4 5" />
            </svg>
            <input
              id={inputId}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
              className="sr-only"
              onChange={(event) => {
                const next = event.target.files?.[0];
                event.target.value = "";
                if (!next) return;
                const problem = inspectMedia(next, t);
                if (problem) {
                  setError(problem);
                  return;
                }
                setError("");
                chooseFile(next);
              }}
            />
          </label>
          <div className="flex items-center gap-3">
            {text.length > 0 ? (
              <span className={`text-sm ${remaining < 20 ? "text-danger" : "text-muted"}`}>{remaining}</span>
            ) : null}
            <button
              type="submit"
              disabled={busy || (!text.trim() && !file) || text.length > LIMIT}
              className={`${contrastButtonClass} h-9 px-4`}
            >
              {busy ? t("compose.publishing") : t("compose.post")}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
