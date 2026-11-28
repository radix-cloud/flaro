"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { RefreshProvider, useAuth } from "@/components/auth-provider";
import { ComposeBox } from "@/components/compose-box";
import { Avatar, Logo, VerifiedBadge } from "@/components/ui";
import { getSupabase } from "@/lib/supabase";
import type { Author } from "@/lib/types";

export function AppShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <RefreshProvider>
      <ShellFrame title={title}>{children}</ShellFrame>
    </RefreshProvider>
  );
}

function ShellFrame({ title, children }: { title: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const { profile, user, loading } = useAuth();
  const [composeOpen, setComposeOpen] = useState(false);
  const profileHref = profile ? `/profile/${profile.username}` : "/login";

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
              <NavItem href="/" label="Главная" active={pathname === "/"} icon={<HomeIcon />} />
              <NavItem href="/search" label="Поиск" active={pathname.startsWith("/search")} icon={<SearchIcon />} />
              <NavItem href="/notifications" label="Уведомления" active={pathname.startsWith("/notifications")} icon={<BellIcon />} />
              <NavItem href="/bookmarks" label="Закладки" active={pathname.startsWith("/bookmarks")} icon={<BookmarkIcon />} />
              <NavItem href="/settings" label="Настройки" active={pathname.startsWith("/settings")} icon={<SettingsIcon />} />
              <NavItem href={profileHref} label="Профиль" active={pathname.startsWith("/profile")} icon={<UserIcon />} />
            </nav>
            <button
              type="button"
              onClick={() => setComposeOpen(true)}
              aria-label="Опубликовать"
              className="mt-4 grid h-12 w-12 place-items-center rounded-full bg-contrast text-xl font-bold text-contrast-ink transition hover:opacity-90 xl:h-12 xl:w-[92%]"
            >
              <span className="xl:hidden">+</span>
              <span className="hidden xl:inline">Опубликовать</span>
            </button>
          </div>
          <div className="pb-3">
            {loading ? null : user && profile ? (
              <Link
                href={profileHref}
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
              </Link>
            ) : (
              <Link href="/login" className={`${navClass(false)} xl:w-full`}>
                <UserIcon />
                <span className="hidden xl:inline">Войти</span>
              </Link>
            )}
          </div>
        </header>

        <main className="min-h-dvh w-full min-w-0 max-w-[600px] border-line pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:border-x md:pb-0">
          <div className="sticky top-0 z-20 border-b border-line bg-background/80 backdrop-blur-md" style={{ paddingTop: "env(safe-area-inset-top)" }}>
            <h1 className="px-4 py-3 text-xl font-bold">{title}</h1>
          </div>
          {children}
        </main>

        <aside className="sticky top-0 hidden h-dvh w-[350px] shrink-0 px-6 py-3 xl:block">
          <RightRail />
        </aside>
      </div>

      <nav
        className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-background/90 backdrop-blur-md md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <MobileLink href="/" label="Главная" active={pathname === "/"}>
          <HomeIcon />
        </MobileLink>
        <MobileLink href="/search" label="Поиск" active={pathname.startsWith("/search")}>
          <SearchIcon />
        </MobileLink>
        <MobileLink href="/notifications" label="Уведомления" active={pathname.startsWith("/notifications")}>
          <BellIcon />
        </MobileLink>
        <button
          type="button"
          aria-label="Новый пост"
          className="flex flex-1 items-center justify-center py-2"
          onClick={() => setComposeOpen(true)}
        >
          <span className="grid h-9 w-9 place-items-center rounded-full bg-accent text-xl font-bold text-white">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </span>
        </button>
        <MobileLink href="/bookmarks" label="Закладки" active={pathname.startsWith("/bookmarks")}>
          <BookmarkIcon />
        </MobileLink>
        <MobileLink href="/settings" label="Настройки" active={pathname.startsWith("/settings")}>
          <SettingsIcon />
        </MobileLink>
        <MobileLink href={profileHref} label="Профиль" active={pathname.startsWith("/profile")}>
          <UserIcon />
        </MobileLink>
      </nav>

      {composeOpen ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 px-3 pt-[10vh]" onClick={() => setComposeOpen(false)}>
          <div className="w-full max-w-[600px] overflow-hidden rounded-2xl border border-line bg-background shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-center justify-between px-4 pt-3">
              <button type="button" className="text-sm text-muted" onClick={() => setComposeOpen(false)}>
                Закрыть
              </button>
              <span className="font-bold">Новый пост</span>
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
    <Link href={href} aria-label={label} className={`flex flex-1 justify-center py-3 ${active ? "text-foreground" : "text-muted"}`}>
      {children}
    </Link>
  );
}

function RightRail() {
  const router = useRouter();
  const { configured, user } = useAuth();
  const [query, setQuery] = useState("");
  const [people, setPeople] = useState<Author[]>([]);
  const [heading, setHeading] = useState("Создатели");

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
        let title = "Создатели";
        if (rows.length === 0) {
          const recent = await supabase.from("profiles").select(fields).order("created_at", { ascending: false }).limit(5);
          rows = (recent.data ?? []) as Author[];
          title = "Новые профили";
        }
        if (!active) return;
        setHeading(title);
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
          placeholder="Поиск в Flaro"
          className="h-11 w-full rounded-full bg-surface-2 px-5 outline-none placeholder:text-muted focus:ring-1 focus:ring-accent"
        />
      </form>
      <section className="rounded-2xl bg-surface p-4">
        <h2 className="text-xl font-extrabold">{heading}</h2>
        {!configured ? <p className="mt-3 text-sm text-muted">Профили появятся после подключения Supabase.</p> : null}
        {configured && people.length === 0 ? <p className="mt-3 text-sm text-muted">Здесь пока никого нет.</p> : null}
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
      <p className="px-2 text-xs text-muted">Flaro · социальная сеть</p>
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
