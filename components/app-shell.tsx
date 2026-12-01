"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { RefreshProvider, useAuth } from "@/components/auth-provider";
import { AccountSwitcher } from "@/components/account-switcher";
import { ComposeBox } from "@/components/compose-box";
import { useI18n } from "@/components/i18n-provider";
import { Avatar, Logo, VerifiedBadge } from "@/components/ui";
import { formatCount } from "@/lib/format";
import { fetchFollowCounts, type FollowCounts } from "@/lib/follows";
import type { TranslationKey } from "@/lib/i18n";
import { getSupabase } from "@/lib/supabase";
import type { Author } from "@/lib/types";

export function AppShell({ title, children }: { title: TranslationKey; children: React.ReactNode }) {
  return (
    <RefreshProvider>
      <ShellFrame title={title}>{children}</ShellFrame>
    </RefreshProvider>
  );
}

function ShellFrame({ title, children }: { title: TranslationKey; children: React.ReactNode }) {
  const pathname = usePathname();
  const { t } = useI18n();
  const { profile, user, loading } = useAuth();
  const [composeOpen, setComposeOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const profileHref = profile ? `/profile/${profile.username}` : "/login";
  // Экран диалога (/messages/[username]) сам управляет нижним отступом, чтобы не было двойного запаса.
  const isChatDetail = /^\/messages\/.+/.test(pathname);

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <div className="mx-auto flex w-full max-w-[1265px] justify-center">
        <header className="sticky top-0 hidden h-dvh w-[88px] shrink-0 flex-col justify-between px-2 py-3 md:flex xl:w-[260px] xl:px-3">
          <div>
            <Link href="/" className="mb-2 inline-flex rounded-full p-2 hover:bg-hover" aria-label="Flaro">
              <Logo withWord={false} />
              <span className="ml-3 hidden text-[22px] font-extrabold tracking-tight xl:inline">Flaro</span>
            </Link>
            <nav className="mt-1 flex flex-col gap-1">
              <NavItem href="/" label={t("nav.home")} active={pathname === "/"} icon={<HomeIcon />} />
              <NavItem href="/search" label={t("nav.search")} active={pathname.startsWith("/search")} icon={<SearchIcon />} />
              <NavItem href="/messages" label={t("nav.messages")} active={pathname.startsWith("/messages")} icon={<MessageIcon />} />
              <NavItem href="/battle" label={t("nav.battle")} active={pathname.startsWith("/battle")} icon={<GridIcon />} />
              <NavItem href="/notifications" label={t("nav.notifications")} active={pathname.startsWith("/notifications")} icon={<BellIcon />} />
              <NavItem href="/bookmarks" label={t("nav.bookmarks")} active={pathname.startsWith("/bookmarks")} icon={<BookmarkIcon />} />
              <NavItem href="/settings" label={t("nav.settings")} active={pathname.startsWith("/settings")} icon={<SettingsIcon />} />
              <NavItem href={profileHref} label={t("nav.profile")} active={pathname.startsWith("/profile")} icon={<UserIcon />} />
            </nav>
            <button
              type="button"
              onClick={() => setComposeOpen(true)}
              aria-label={t("nav.post")}
              className="mt-4 grid h-12 w-12 place-items-center rounded-full bg-contrast text-xl font-bold text-contrast-ink transition hover:opacity-90 xl:h-12 xl:w-[92%]"
            >
              <span className="xl:hidden">+</span>
              <span className="hidden xl:inline">{t("nav.post")}</span>
            </button>
          </div>
          <div className="relative pb-3">
            {loading ? null : user && profile ? (
              <>
                {accountMenuOpen ? (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setAccountMenuOpen(false)} />
                    <div className="absolute bottom-full left-0 z-50 mb-2 w-[300px] overflow-hidden rounded-2xl border border-line bg-background py-1 shadow-2xl">
                      <AccountSwitcher onDone={() => setAccountMenuOpen(false)} />
                    </div>
                  </>
                ) : null}
                <button
                  type="button"
                  onClick={() => setAccountMenuOpen((value) => !value)}
                  aria-expanded={accountMenuOpen}
                  className="flex w-full items-center gap-3 rounded-full p-2 text-left transition hover:bg-hover"
                >
                  <Avatar url={profile.avatar_url} name={profile.display_name} size={40} />
                  <span className="hidden min-w-0 xl:block">
                    <span className="flex items-center gap-1">
                      <span className="truncate font-bold">{profile.display_name}</span>
                      {profile.is_verified ? <VerifiedBadge /> : null}
                    </span>
                    <span className="block truncate text-sm text-muted">@{profile.username}</span>
                  </span>
                </button>
              </>
            ) : (
              <Link href="/login" className={`${navClass(false)} xl:w-full`}>
                <UserIcon />
                <span className="hidden xl:inline">{t("common.login")}</span>
              </Link>
            )}
          </div>
        </header>

        <main
          className={`min-h-dvh w-full min-w-0 max-w-[600px] border-line md:border-x md:pb-0 ${
            isChatDetail ? "pb-0" : "pb-[calc(4.5rem+env(safe-area-inset-bottom))]"
          }`}
        >
          {isChatDetail ? null : (
            <div className="sticky top-0 z-20 border-b border-line bg-background/80 backdrop-blur-md" style={{ paddingTop: "env(safe-area-inset-top)" }}>
              {/* Мобильная шапка: аватар слева, логотип по центру */}
              <div className="relative flex items-center px-3 py-2 md:hidden">
                {loading ? (
                  <span className="h-8 w-8" />
                ) : user && profile ? (
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(true)}
                    aria-label={t("nav.profile")}
                    className="rounded-full transition hover:opacity-90"
                  >
                    <Avatar url={profile.avatar_url} name={profile.display_name} size={32} />
                  </button>
                ) : (
                  <Link href="/login" aria-label={t("common.login")} className="rounded-full transition hover:opacity-90">
                    <Avatar url={null} name="?" size={32} />
                  </Link>
                )}
                <Link href="/" aria-label="Flaro" className="absolute left-1/2 -translate-x-1/2">
                  <Logo withWord={false} size={28} />
                </Link>
              </div>
              {/* Заголовок страницы на десктопе */}
              <h1 className="hidden px-4 py-3 text-xl font-bold md:block">{t(title)}</h1>
            </div>
          )}
          {children}
        </main>

        <aside className="sticky top-0 hidden h-dvh w-[350px] shrink-0 px-6 py-3 xl:block">
          <RightRail />
        </aside>
      </div>

      {/* Нижняя панель: ровно 5 главных иконок; скрыта внутри открытого диалога, чтобы не выпрыгивать над клавиатурой */}
      {isChatDetail ? null : (
        <nav
          className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-line bg-background/90 backdrop-blur-md md:hidden"
          style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        >
          <MobileLink href="/" label={t("nav.home")} active={pathname === "/"}>
            <HomeIcon />
          </MobileLink>
          <MobileLink href="/search" label={t("nav.search")} active={pathname.startsWith("/search")}>
            <SearchIcon />
          </MobileLink>
          <MobileLink href="/battle" label={t("nav.battle")} active={pathname.startsWith("/battle")}>
            <GridIcon />
          </MobileLink>
          <MobileLink href="/notifications" label={t("nav.notifications")} active={pathname.startsWith("/notifications")}>
            <BellIcon />
          </MobileLink>
          <MobileLink href="/messages" label={t("nav.messages")} active={pathname.startsWith("/messages")}>
            <MessageIcon />
          </MobileLink>
        </nav>
      )}

      {/* Плавающая кнопка публикации (скрыта в разделе сообщений, чтобы не перекрывать поле ввода) */}
      {pathname.startsWith("/messages") ? null : (
        <button
          type="button"
          onClick={() => setComposeOpen(true)}
          aria-label={t("nav.newPost")}
          className="fixed bottom-20 right-4 z-30 grid h-14 w-14 place-items-center rounded-full bg-contrast text-contrast-ink shadow-xl transition hover:opacity-90 md:hidden"
        >
          <PlusIcon />
        </button>
      )}

      {/* Боковое меню (Drawer) */}
      {drawerOpen ? <MobileDrawer onClose={() => setDrawerOpen(false)} /> : null}

      {composeOpen ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 px-3 pt-[10vh]" onClick={() => setComposeOpen(false)}>
          <div className="w-full max-w-[600px] overflow-hidden rounded-2xl border border-line bg-background shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-center justify-between px-4 pt-3">
              <button type="button" className="text-sm text-muted" onClick={() => setComposeOpen(false)}>
                {t("common.close")}
              </button>
              <span className="font-bold">{t("nav.newPost")}</span>
              <span className="w-14" />
            </div>
            <ComposeBox autoFocus onPosted={() => setComposeOpen(false)} />
          </div>
        </div>
      ) : null}
    </div>
  );
}

function navClass(active: boolean) {
  return `flex items-center gap-4 rounded-full px-3 py-3 text-lg transition hover:bg-hover ${active ? "font-bold" : ""}`;
}

function NavItem({ href, label, active, icon }: { href: string; label: string; active: boolean; icon: React.ReactNode }) {
  return (
    <Link href={href} className={navClass(active)} aria-current={active ? "page" : undefined}>
      {icon}
      <span className="hidden xl:inline">{label}</span>
    </Link>
  );
}

function MobileLink({ href, label, active, children }: { href: string; label: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link href={href} aria-label={label} className={`flex items-center justify-center px-4 py-3 transition ${active ? "text-foreground" : "text-muted"}`}>
      {children}
    </Link>
  );
}

/** Боковое меню для мобильных экранов с профилем и навигацией. */
function MobileDrawer({ onClose }: { onClose: () => void }) {
  const { t, locale } = useI18n();
  const { configured, user, profile } = useAuth();
  const [counts, setCounts] = useState<FollowCounts | null>(null);

  // Загружаем счётчики подписок и подписчиков при открытии меню.
  useEffect(() => {
    if (!configured || !user) return;
    let active = true;
    fetchFollowCounts(user.id)
      .then((next) => {
        if (active) setCounts(next);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [configured, user]);

  return (
    <div className="fixed inset-0 z-50 md:hidden">
      {/* Затемнение фона: закрытие по клику */}
      <div
        className="absolute inset-0 bg-black/60"
        style={{ animation: "flaro-fade-in 0.2s ease-out" }}
        onClick={onClose}
      />
      <aside
        className="absolute inset-y-0 left-0 flex w-[78%] max-w-[320px] flex-col overflow-y-auto border-r border-line bg-background"
        style={{
          animation: "flaro-drawer-in 0.25s ease-out",
          paddingTop: "env(safe-area-inset-top)",
          paddingBottom: "env(safe-area-inset-bottom)",
        }}
      >
        <div className="flex items-start justify-between gap-2 px-4 py-3">
          {user && profile ? (
            <Link
              href={`/profile/${profile.username}`}
              onClick={onClose}
              className="flex min-w-0 items-center gap-3 rounded-full p-1 transition hover:bg-hover"
            >
              <Avatar url={profile.avatar_url} name={profile.display_name} size={48} />
              <span className="min-w-0">
                <span className="flex items-center gap-1">
                  <span className="truncate font-bold">{profile.display_name}</span>
                  {profile.is_verified ? <VerifiedBadge /> : null}
                </span>
                <span className="block truncate text-sm text-muted">@{profile.username}</span>
              </span>
            </Link>
          ) : (
            <Link href="/login" onClick={onClose} className="flex items-center gap-3 rounded-full p-1 transition hover:bg-hover">
              <Avatar url={null} name="?" size={48} />
              <span className="font-bold">{t("common.login")}</span>
            </Link>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={t("common.close")}
            className="shrink-0 rounded-full p-2 text-muted transition hover:bg-hover"
          >
            <CloseIcon />
          </button>
        </div>

        {user && profile ? (
          <div className="flex gap-4 px-5 pb-3 text-sm">
            <span className="text-muted">
              <span className="font-bold text-foreground">{formatCount(counts?.following ?? 0, locale)}</span>{" "}
              {t("profile.followingLabel")}
            </span>
            <span className="text-muted">
              <span className="font-bold text-foreground">{formatCount(counts?.followers ?? 0, locale)}</span>{" "}
              {t("profile.followers")}
            </span>
          </div>
        ) : null}

        <nav className="mt-2 flex flex-col border-t border-line py-1">
          {profile ? (
            <DrawerLink href={`/profile/${profile.username}`} label={t("nav.profile")} icon={<UserIcon />} onNavigate={onClose} />
          ) : null}
          <DrawerLink href="/bookmarks" label={t("nav.bookmarks")} icon={<BookmarkIcon />} onNavigate={onClose} />
          <DrawerLink href="/settings" label={t("nav.settings")} icon={<SettingsIcon />} onNavigate={onClose} />
        </nav>

        {user ? (
          <div className="mt-auto border-t border-line py-1">
            <AccountSwitcher onDone={onClose} />
          </div>
        ) : null}
      </aside>
    </div>
  );
}

/** Крупный пункт бокового меню; закрывает меню при переходе. */
function DrawerLink({ href, label, icon, onNavigate }: { href: string; label: string; icon: React.ReactNode; onNavigate: () => void }) {
  return (
    <Link href={href} onClick={onNavigate} className="flex items-center gap-4 px-5 py-4 text-lg font-medium transition hover:bg-hover">
      {icon}
      <span>{label}</span>
    </Link>
  );
}

function RightRail() {
  const router = useRouter();
  const { t } = useI18n();
  const { configured, user } = useAuth();
  const [query, setQuery] = useState("");
  const [people, setPeople] = useState<Author[]>([]);
  const [headingKey, setHeadingKey] = useState<"rail.creators" | "rail.newProfiles">("rail.creators");

  useEffect(() => {
    if (!configured) return;
    const supabase = getSupabase();
    if (!supabase) return;
    let active = true;
    const fields = "id, username, display_name, avatar_url, is_verified, badge_text";
    supabase
      .from("profiles")
      .select(fields)
      .eq("is_verified", true)
      .limit(5)
      .then(async ({ data }) => {
        let rows = (data ?? []) as Author[];
        let key: "rail.creators" | "rail.newProfiles" = "rail.creators";
        if (rows.length === 0) {
          const recent = await supabase.from("profiles").select(fields).order("created_at", { ascending: false }).limit(5);
          rows = (recent.data ?? []) as Author[];
          key = "rail.newProfiles";
        }
        if (!active) return;
        setHeadingKey(key);
        setPeople(rows.filter((person) => person.id !== user?.id).slice(0, 4));
      });
    return () => {
      active = false;
    };
  }, [configured, user?.id]);

  return (
    <div className="space-y-4">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const q = query.trim();
          router.push(q ? `/search?q=${encodeURIComponent(q)}` : "/search");
        }}
      >
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("rail.searchPlaceholder")}
          className="h-11 w-full rounded-full bg-surface-2 px-5 outline-none placeholder:text-muted focus:ring-1 focus:ring-accent"
        />
      </form>
      <section className="rounded-2xl bg-surface p-4">
        <h2 className="text-xl font-extrabold">{t(headingKey)}</h2>
        {!configured ? <p className="mt-3 text-sm text-muted">{t("rail.notConfigured")}</p> : null}
        {configured && people.length === 0 ? <p className="mt-3 text-sm text-muted">{t("rail.empty")}</p> : null}
        <ul className="mt-2">
          {people.map((person) => (
            <li key={person.id}>
              <Link href={`/profile/${person.username}`} className="flex items-center gap-3 rounded-xl px-1 py-3 transition hover:bg-hover">
                <Avatar url={person.avatar_url} name={person.display_name} />
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5">
                    <span className="truncate font-bold">{person.display_name}</span>
                    {person.is_verified ? <VerifiedBadge text={person.badge_text} /> : null}
                  </span>
                  <span className="block truncate text-sm text-muted">@{person.username}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <p className="px-2 text-xs text-muted">{t("rail.tagline")}</p>
    </div>
  );
}

function HomeIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-9.5Z" strokeLinejoin="round" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4 4" strokeLinecap="round" />
    </svg>
  );
}

function MessageIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M4 5.5h16a1 1 0 0 1 1 1V17a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6.5a1 1 0 0 1 1-1Z" strokeLinejoin="round" />
      <path d="m4 7 8 5.5L20 7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function GridIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8">
      <rect x="4" y="4" width="7" height="7" rx="1" />
      <rect x="13" y="4" width="7" height="7" rx="1" />
      <rect x="4" y="13" width="7" height="7" rx="1" />
      <rect x="13" y="13" width="7" height="7" rx="1" />
    </svg>
  );
}

function BellIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path
        d="M12 3a6 6 0 0 0-6 6v3.2L4.5 16h15L18 12.2V9a6 6 0 0 0-6-6Z"
        strokeLinejoin="round"
      />
      <path d="M9.5 19a2.5 2.5 0 0 0 5 0" strokeLinecap="round" />
    </svg>
  );
}

function BookmarkIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M6 4.5h12a1 1 0 0 1 1 1V21l-7-4-7 4V5.5a1 1 0 0 1 1-1Z" strokeLinejoin="round" />
    </svg>
  );
}

function SettingsIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="12" cy="12" r="3.2" />
      <path
        d="M19.4 13.5a7.6 7.6 0 0 0 0-3l1.6-1.2-1.8-3-1.9.7a7.7 7.7 0 0 0-2.6-1.5L14.4 3h-3.5l-.3 2.5a7.7 7.7 0 0 0-2.6 1.5l-1.9-.7-1.8 3L5.9 10.5a7.6 7.6 0 0 0 0 3L4.3 14.7l1.8 3 1.9-.7a7.7 7.7 0 0 0 2.6 1.5l.3 2.5h3.5l.3-2.5a7.7 7.7 0 0 0 2.6-1.5l1.9.7 1.8-3-1.6-1.2Z"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function UserIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="12" cy="8.5" r="3.2" />
      <path d="M5.5 19.2a6.5 6.5 0 0 1 13 0" strokeLinecap="round" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}
