"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { Feed } from "@/components/feed";
import { Avatar, outlineButtonClass, primaryButtonClass, VerifiedBadge } from "@/components/ui";
import { formatJoined } from "@/lib/format";
import { uploadMedia } from "@/lib/media";
import { errorText, getSupabase } from "@/lib/supabase";
import type { Profile } from "@/lib/types";

export function ProfileView({ username }: { username: string }) {
  const { user, profile: me, refreshProfile, configured } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!configured) return;
    const supabase = getSupabase();
    if (!supabase) return;
    let active = true;
    supabase
      .from("profiles")
      .select("*")
      .eq("username", username.toLowerCase())
      .maybeSingle()
      .then(({ data, error: loadError }) => {
        if (!active) return;
        if (loadError) {
          setError(errorText(loadError));
          setState("error");
          return;
        }
        if (!data) {
          setProfile(null);
          setState("missing");
          return;
        }
        setProfile(data as Profile);
        setState("ready");
      });
    return () => {
      active = false;
    };
  }, [configured, username, me?.avatar_url, me?.banner_url, me?.display_name, me?.bio]);

  if (!configured) {
    return <p className="px-4 py-10 text-center text-muted">Профиль откроется после подключения Supabase.</p>;
  }
  if (state === "loading") return <div className="h-56 animate-pulse bg-white/5" />;
  if (state === "error") return <p className="px-4 py-10 text-center text-rose-400">{error}</p>;
  if (state === "missing" || !profile) {
    return (
      <div className="px-6 py-16 text-center">
        <p className="text-xl font-bold">Такого профиля нет</p>
        <p className="mt-2 text-muted">@{username}</p>
      </div>
    );
  }

  const own = user?.id === profile.id;

  return (
    <div>
      <div className="relative h-44 bg-gradient-to-r from-[#24164f] via-[#123047] to-[#3b1760] sm:h-52">
        {profile.banner_url ? <img src={profile.banner_url} alt="" className="h-full w-full object-cover" /> : null}
      </div>
      <div className="px-4 pb-3">
        <div className="flex items-end justify-between">
          <div className="-mt-14 rounded-full border-4 border-black bg-black">
            <Avatar url={profile.avatar_url} name={profile.display_name} size={112} />
          </div>
          {own ? (
            <button type="button" className={`${outlineButtonClass} mt-3`} onClick={() => setEditing(true)}>
              Редактировать профиль
            </button>
          ) : (
            <span className="mt-3" />
          )}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <h2 className="text-xl font-extrabold">{profile.display_name}</h2>
          {profile.is_verified ? <VerifiedBadge text={profile.badge_text} size="lg" /> : null}
        </div>
        <p className="text-muted">@{profile.username}</p>
        {profile.bio ? <p className="mt-3 whitespace-pre-wrap leading-6">{profile.bio}</p> : null}
        <p className="mt-3 text-sm text-muted">Регистрация: {formatJoined(profile.created_at)}</p>
      </div>
      <div className="border-b border-line px-4 py-3 text-sm font-bold">Посты</div>
      <Feed userId={profile.id} />
      {editing ? (
        <EditProfileDialog
          profile={profile}
          onClose={() => setEditing(false)}
          onSaved={async (next) => {
            setProfile(next);
            await refreshProfile();
            setEditing(false);
          }}
        />
      ) : null}
    </div>
  );
}

function EditProfileDialog({
  profile,
  onClose,
  onSaved,
}: {
  profile: Profile;
  onClose: () => void;
  onSaved: (profile: Profile) => Promise<void>;
}) {
  const [displayName, setDisplayName] = useState(profile.display_name);
  const [bio, setBio] = useState(profile.bio ?? "");
  const [phone, setPhone] = useState(profile.phone ?? "");
  const [avatarUrl, setAvatarUrl] = useState(profile.avatar_url);
  const [bannerUrl, setBannerUrl] = useState(profile.banner_url);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    const name = displayName.trim();
    if (name.length < 1 || name.length > 50) {
      setError("Имя должно быть от 1 до 50 символов");
      return;
    }
    if (bio.trim().length > 160) {
      setError("Описание не длиннее 160 символов");
      return;
    }
    if (phone.trim() && !/^[0-9+\-\s()]{7,20}$/.test(phone.trim())) {
      setError("Телефон выглядит неверно");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const supabase = getSupabase();
      if (!supabase) throw new Error("Supabase не настроен");
      let nextAvatar = avatarUrl;
      let nextBanner = bannerUrl;
      if (avatarFile) nextAvatar = (await uploadMedia(avatarFile, profile.id)).url;
      if (bannerFile) nextBanner = (await uploadMedia(bannerFile, profile.id)).url;
      const patch = {
        display_name: name,
        bio: bio.trim(),
        phone: phone.trim() || null,
        avatar_url: nextAvatar,
        banner_url: nextBanner,
      };
      const { data, error: updateError } = await supabase
        .from("profiles")
        .update(patch)
        .eq("id", profile.id)
        .select("*")
        .single();
      if (updateError) throw updateError;
      await onSaved(data as Profile);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 px-3 py-8" onClick={onClose}>
      <div className="w-full max-w-lg rounded-2xl border border-line bg-black" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <button type="button" onClick={onClose} className="text-muted">
            Закрыть
          </button>
          <h3 className="font-bold">Редактировать профиль</h3>
          <button type="button" disabled={busy} className={primaryButtonClass + " h-8 px-4 text-sm"} onClick={() => void save()}>
            {busy ? "…" : "Сохранить"}
          </button>
        </div>
        <div className="relative h-32 bg-gradient-to-r from-[#24164f] to-[#123047]">
          {bannerUrl ? <img src={bannerUrl} alt="" className="h-full w-full object-cover" /> : null}
          <label className="absolute inset-0 grid cursor-pointer place-items-center bg-black/30 text-sm font-semibold">
            Сменить баннер
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                setBannerFile(file);
                setBannerUrl(URL.createObjectURL(file));
              }}
            />
          </label>
        </div>
        <div className="px-4 pb-5">
          <label className="relative -mt-10 inline-grid cursor-pointer">
            <span className="rounded-full border-4 border-black">
              <Avatar url={avatarUrl} name={displayName || profile.display_name} size={88} />
            </span>
            <span className="absolute inset-1 grid place-items-center rounded-full bg-black/40 text-xs font-semibold">Фото</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                setAvatarFile(file);
                setAvatarUrl(URL.createObjectURL(file));
              }}
            />
          </label>
          <div className="mt-2 flex gap-4 text-sm">
            <button type="button" className="text-muted hover:text-white" onClick={() => { setBannerFile(null); setBannerUrl(null); }}>
              Убрать баннер
            </button>
            <button type="button" className="text-muted hover:text-white" onClick={() => { setAvatarFile(null); setAvatarUrl(null); }}>
              Убрать фото
            </button>
          </div>
          <label className="mt-4 block text-sm text-muted">
            Имя
            <input
              value={displayName}
              maxLength={50}
              onChange={(event) => setDisplayName(event.target.value)}
              className="mt-1 h-11 w-full rounded-xl border border-line bg-transparent px-3 text-foreground outline-none focus:border-accent"
            />
          </label>
          <label className="mt-3 block text-sm text-muted">
            Описание
            <textarea
              value={bio}
              maxLength={160}
              rows={3}
              onChange={(event) => setBio(event.target.value)}
              className="mt-1 w-full rounded-xl border border-line bg-transparent px-3 py-2 text-foreground outline-none focus:border-accent"
            />
          </label>
          <label className="mt-3 block text-sm text-muted">
            Телефон
            <input
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              inputMode="tel"
              placeholder="Необязательно"
              className="mt-1 h-11 w-full rounded-xl border border-line bg-transparent px-3 text-foreground outline-none focus:border-accent"
            />
          </label>
          {error ? <p className="mt-3 text-sm text-rose-400">{error}</p> : null}
        </div>
      </div>
    </div>
  );
}
