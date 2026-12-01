"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth-provider";
import { usePreferences } from "@/components/preferences-provider";
import { Feed } from "@/components/feed";
import { useI18n } from "@/components/i18n-provider";
import { Avatar, contrastButtonClass, outlineButtonClass, primaryButtonClass, VerifiedBadge } from "@/components/ui";
import { fetchFollowCounts, isFollowing, setFollow, type FollowCounts } from "@/lib/follows";
import { formatCount, formatJoined } from "@/lib/format";
import { uploadMedia } from "@/lib/media";
import { errorText, getSupabase } from "@/lib/supabase";
import type { Profile } from "@/lib/types";

export function ProfileView({ username }: { username: string }) {
  const { user, profile: me, refreshProfile, configured } = useAuth();
  const { t, locale } = useI18n();
  const prefs = usePreferences();
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [counts, setCounts] = useState<FollowCounts>({ following: 0, followers: 0 });
  const [following, setFollowing] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [followError, setFollowError] = useState("");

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
          setError(errorText(loadError, t));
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
  }, [configured, username, me?.avatar_url, me?.banner_url, me?.display_name, me?.bio, t]);

  useEffect(() => {
    if (!configured || !profile) return;
    let active = true;
    const meId = user?.id ?? null;
    Promise.all([
      fetchFollowCounts(profile.id),
      meId && meId !== profile.id ? isFollowing(meId, profile.id) : Promise.resolve(false),
    ])
      .then(([nextCounts, nextFollowing]) => {
        if (!active) return;
        setCounts(nextCounts);
        setFollowing(nextFollowing);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [configured, profile, user]);

  if (!configured) {
    return <p className="px-4 py-10 text-center text-muted">{t("profile.notConfigured")}</p>;
  }
  if (state === "loading") return <div className="h-56 animate-pulse bg-hover" />;
  if (state === "error") return <p className="px-4 py-10 text-center text-danger">{error}</p>;
  if (state === "missing" || !profile) {
    return (
      <div className="px-6 py-16 text-center">
        <p className="text-xl font-bold">{t("profile.missing")}</p>
        <p className="mt-2 text-muted">@{username}</p>
      </div>
    );
  }

  const own = user?.id === profile.id;

  async function toggleFollow() {
    if (!user) {
      router.push("/login");
      return;
    }
    const next = !following;
    setFollowing(next);
    setFollowBusy(true);
    setFollowError("");
    setCounts((current) => ({ ...current, followers: current.followers + (next ? 1 : -1) }));
    try {
      await setFollow(user.id, profile!.id, next);
    } catch (cause) {
      setFollowing(!next);
      setCounts((current) => ({ ...current, followers: current.followers + (next ? -1 : 1) }));
      setFollowError(errorText(cause, t));
    } finally {
      setFollowBusy(false);
    }
  }

  return (
    <div>
      <div className="relative h-44 bg-surface-2 sm:h-52">
        {profile.banner_url ? <img src={profile.banner_url} alt="" className="h-full w-full object-cover" /> : null}
      </div>
      <div className="px-4 pb-3">
        <div className="flex items-end justify-between gap-3">
          <div className="relative z-20 -mt-14 h-28 w-28 shrink-0 overflow-hidden rounded-full border-4 border-background bg-background sm:-mt-16">
            <Avatar url={profile.avatar_url} name={profile.display_name} size={112} />
          </div>
          {own ? (
            <button type="button" className={`${outlineButtonClass} mb-1`} onClick={() => setEditing(true)}>
              {t("profile.edit")}
            </button>
          ) : user ? (
            <div className="mb-1 flex items-center gap-2">
              <button
                type="button"
                disabled={followBusy}
                onClick={() => void toggleFollow()}
                className={`${following ? outlineButtonClass : contrastButtonClass} disabled:opacity-50`}
              >
                {following ? t("profile.followingState") : t("profile.follow")}
              </button>
              <Link
                href={`/messages/${profile.username}`}
                aria-label={t("profile.message")}
                title={t("profile.message")}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line transition hover:bg-hover"
              >
                <MessageIcon />
              </Link>
            </div>
          ) : (
            <Link href="/login" className={`${contrastButtonClass} mb-1`}>
              {t("profile.follow")}
            </Link>
          )}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <h2 className="text-xl font-extrabold">{profile.display_name}</h2>
          {profile.is_verified ? <VerifiedBadge text={profile.badge_text} size="lg" /> : null}
        </div>
        <p className="text-muted">@{profile.username}</p>
        <div className="mt-3 flex flex-wrap items-center gap-4 text-sm text-muted">
          <span>
            <b className="font-bold text-foreground">{formatCount(counts.following, locale)}</b> {t("profile.followingLabel")}
          </span>
          <span>
            <b className="font-bold text-foreground">{formatCount(counts.followers, locale)}</b> {t("profile.followers")}
          </span>
        </div>
        {followError ? <p className="mt-2 text-sm text-danger">{followError}</p> : null}
        {profile.bio ? <p className="mt-3 whitespace-pre-wrap leading-6">{profile.bio}</p> : null}
        {profile.phone && !prefs.hidePhone ? (
          <p className="mt-3 flex items-center gap-1.5 text-sm text-muted">
            <PhoneIcon />
            {profile.phone}
          </p>
        ) : null}
        <p className="mt-3 text-sm text-muted">{t("profile.joined", { date: formatJoined(profile.created_at, locale) })}</p>
      </div>
      {profile.is_private && !own && !following ? (
        <div className="px-6 py-16 text-center">
          <LockIcon />
          <p className="mt-3 text-xl font-bold">{t("profile.private.title")}</p>
          <p className="mt-2 text-muted">{t("profile.private.body")}</p>
        </div>
      ) : (
        <>
          <div className="border-b border-line px-4 py-3 text-sm font-bold">{t("profile.posts")}</div>
          <Feed userId={profile.id} />
        </>
      )}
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
  const { t } = useI18n();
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
      setError(t("validation.name"));
      return;
    }
    if (bio.trim().length > 160) {
      setError(t("profile.edit.bioTooLong"));
      return;
    }
    if (phone.trim() && !/^[0-9+\-\s()]{7,20}$/.test(phone.trim())) {
      setError(t("validation.phone"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      const supabase = getSupabase();
      if (!supabase) throw new Error(t("common.supabaseNotConfigured"));
      let nextAvatar = avatarUrl;
      let nextBanner = bannerUrl;
      if (avatarFile) nextAvatar = (await uploadMedia(avatarFile, profile.id, t)).url;
      if (bannerFile) nextBanner = (await uploadMedia(bannerFile, profile.id, t)).url;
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
      setError(errorText(cause, t));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 px-3 py-8" onClick={onClose}>
      <div className="w-full max-w-lg rounded-2xl border border-line bg-background" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <button type="button" onClick={onClose} className="text-muted">
            {t("common.close")}
          </button>
          <h3 className="font-bold">{t("profile.edit.title")}</h3>
          <button type="button" disabled={busy} className={primaryButtonClass + " h-8 px-4 text-sm"} onClick={() => void save()}>
            {busy ? "…" : t("common.save")}
          </button>
        </div>
        <div className="relative h-32 bg-surface-2">
          {bannerUrl ? <img src={bannerUrl} alt="" className="h-full w-full object-cover" /> : null}
          <label className="absolute inset-0 grid cursor-pointer place-items-center bg-black/30 text-sm font-semibold text-white">
            {t("profile.edit.changeBanner")}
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
            <span className="rounded-full border-4 border-background">
              <Avatar url={avatarUrl} name={displayName || profile.display_name} size={88} />
            </span>
            <span className="absolute inset-1 grid place-items-center rounded-full bg-black/40 text-xs font-semibold text-white">{t("profile.edit.photo")}</span>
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
            <button type="button" className="text-muted transition hover:text-foreground" onClick={() => { setBannerFile(null); setBannerUrl(null); }}>
              {t("profile.edit.removeBanner")}
            </button>
            <button type="button" className="text-muted transition hover:text-foreground" onClick={() => { setAvatarFile(null); setAvatarUrl(null); }}>
              {t("profile.edit.removePhoto")}
            </button>
          </div>
          <label className="mt-4 block text-sm text-muted">
            {t("profile.edit.name")}
            <input
              value={displayName}
              maxLength={50}
              onChange={(event) => setDisplayName(event.target.value)}
              className="mt-1 h-11 w-full rounded-xl border border-line bg-transparent px-3 text-foreground outline-none focus:border-accent"
            />
          </label>
          <label className="mt-3 block text-sm text-muted">
            {t("profile.edit.bio")}
            <textarea
              value={bio}
              maxLength={160}
              rows={3}
              onChange={(event) => setBio(event.target.value)}
              className="mt-1 w-full rounded-xl border border-line bg-transparent px-3 py-2 text-foreground outline-none focus:border-accent"
            />
          </label>
          <label className="mt-3 block text-sm text-muted">
            {t("profile.edit.phone")}
            <input
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              inputMode="tel"
              placeholder={t("common.optional")}
              className="mt-1 h-11 w-full rounded-xl border border-line bg-transparent px-3 text-foreground outline-none focus:border-accent"
            />
          </label>
          {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
        </div>
      </div>
    </div>
  );
}

function MessageIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M4 5.5h16a1 1 0 0 1 1 1V17a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6.5a1 1 0 0 1 1-1Z" strokeLinejoin="round" />
      <path d="m4 7 8 5.5L20 7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function PhoneIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path
        d="M6.5 3.5h3l1.5 4-2 1.2a11 11 0 0 0 5.3 5.3l1.2-2 4 1.5v3a2 2 0 0 1-2.2 2A15.5 15.5 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2Z"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden className="mx-auto text-muted">
      <rect x="4.5" y="10.5" width="15" height="9.5" rx="2" strokeLinejoin="round" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" strokeLinecap="round" />
    </svg>
  );
}
