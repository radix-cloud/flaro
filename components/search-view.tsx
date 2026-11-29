"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { PostCard } from "@/components/post-card";
import { useAuth } from "@/components/auth-provider";
import { useI18n } from "@/components/i18n-provider";
import { Avatar, VerifiedBadge } from "@/components/ui";
import { formatCount } from "@/lib/format";
import { fetchTrendingHashtags, type Trend } from "@/lib/hashtags";
import { fetchPosts } from "@/lib/posts";
import { errorText, getSupabase } from "@/lib/supabase";
import type { Author, Post } from "@/lib/types";

const AUTHOR_FIELDS = "id, username, display_name, avatar_url, is_verified, badge_text";

/** Очищает запрос для поиска людей (без символа # и лишних знаков). */
function cleanQuery(value: string) {
  return value.trim().replace(/[^\p{L}\p{N}_\- ]/gu, "");
}

async function searchProfiles(query: string) {
  const supabase = getSupabase();
  if (!supabase) return [] as Author[];
  const { data, error } = await supabase
    .from("profiles")
    .select(AUTHOR_FIELDS)
    .or(`username.ilike.%${query}%,display_name.ilike.%${query}%`)
    .limit(20);
  if (error) throw error;
  return (data ?? []) as Author[];
}

export function SearchView() {
  const params = useSearchParams();
  const initial = params.get("q") ?? "";
  const { configured, user } = useAuth();
  const { t } = useI18n();
  const [draft, setDraft] = useState<string | null>(null);
  const [people, setPeople] = useState<Author[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [trends, setTrends] = useState<Trend[]>([]);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState("");
  const query = draft ?? initial;
  const trimmed = query.trim();

  // Тренды показываем, пока пользователь не ввёл запрос.
  useEffect(() => {
    if (!configured || initial.trim()) return;
    let active = true;
    fetchTrendingHashtags(8)
      .then((rows) => {
        if (active) setTrends(rows);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [configured, initial]);

  // Поиск по запросу из адресной строки (например, при клике на хэштег).
  useEffect(() => {
    if (!configured) return;
    const value = initial.trim();
    let active = true;
    const request: Promise<[Author[], Post[]]> = value
      ? search(value, user?.id)
      : Promise.resolve<[Author[], Post[]]>([[], []]);
    request
      .then(([nextPeople, nextPosts]) => {
        if (!active) return;
        setPeople(nextPeople);
        setPosts(nextPosts);
        setSearched(Boolean(value));
        setError("");
      })
      .catch((cause) => {
        if (!active) return;
        setError(errorText(cause, t));
        setSearched(true);
      });
    return () => {
      active = false;
    };
  }, [configured, initial, user, t]);

  async function run(value: string) {
    const raw = value.trim();
    setError("");
    if (!configured || !raw) {
      setPeople([]);
      setPosts([]);
      setSearched(false);
      return;
    }
    setSearched(true);
    try {
      const [nextPeople, nextPosts] = await search(raw, user?.id);
      setPeople(nextPeople);
      setPosts(nextPosts);
    } catch (cause) {
      setError(errorText(cause, t));
    }
  }

  const empty = searched && !error && people.length === 0 && posts.length === 0;

  return (
    <AppShell title="search.title">
      <form
        className="border-b border-line p-4"
        onSubmit={(event) => {
          event.preventDefault();
          void run(query);
        }}
      >
        <input
          value={query}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={t("search.placeholder")}
          className="h-11 w-full rounded-full bg-surface-2 px-5 outline-none placeholder:text-muted focus:ring-1 focus:ring-accent"
        />
      </form>
      {!configured ? <p className="px-4 py-8 text-muted">{t("search.notConfigured")}</p> : null}
      {error ? <p className="px-4 py-6 text-danger">{error}</p> : null}

      {configured && !trimmed ? <TrendsBlock trends={trends} /> : null}

      {empty ? <p className="px-4 py-8 text-muted">{t("search.empty")}</p> : null}

      {posts.length > 0 ? (
        <section>
          <h2 className="border-b border-line px-4 py-3 text-lg font-extrabold">{t("search.posts")}</h2>
          {posts.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
        </section>
      ) : null}

      {people.length > 0 ? (
        <section>
          <h2 className="border-b border-line px-4 py-3 text-lg font-extrabold">{t("search.people")}</h2>
          <ul>
            {people.map((person) => (
              <li key={person.id} className="border-b border-line">
                <Link href={`/profile/${person.username}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-hover">
                  <Avatar url={person.avatar_url} name={person.display_name} />
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold">{person.display_name}</span>
                      {person.is_verified ? <VerifiedBadge text={person.badge_text} /> : null}
                    </span>
                    <span className="block text-sm text-muted">@{person.username}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </AppShell>
  );
}

/** Ищет одновременно людей и посты по одному запросу. */
async function search(raw: string, currentUserId?: string): Promise<[Author[], Post[]]> {
  const peopleQuery = cleanQuery(raw);
  const [people, posts] = await Promise.all([
    peopleQuery ? searchProfiles(peopleQuery) : Promise.resolve<Author[]>([]),
    fetchPosts({ text: raw }, currentUserId),
  ]);
  return [people, posts];
}

function TrendsBlock({ trends }: { trends: Trend[] }) {
  const { t, locale } = useI18n();
  return (
    <section className="border-b border-line">
      <h2 className="px-4 py-3 text-xl font-extrabold">{t("trends.title")}</h2>
      {trends.length === 0 ? (
        <p className="px-4 pb-6 text-muted">{t("trends.empty")}</p>
      ) : (
        <ul>
          {trends.map((trend, index) => (
            <li key={trend.tag} className="border-b border-line last:border-b-0">
              <Link href={`/search?q=${encodeURIComponent(`#${trend.tag}`)}`} className="flex items-center justify-between gap-3 px-4 py-3 transition hover:bg-hover">
                <span className="min-w-0">
                  <span className="block text-sm text-muted">{t("trends.topic", { index: index + 1 })}</span>
                  <span className="block truncate font-bold">#{trend.tag}</span>
                </span>
                <span className="shrink-0 text-sm text-muted">{t("trends.postsCount", { count: formatCount(trend.count, locale) })}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
