"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { useAuth } from "@/components/auth-provider";
import { Avatar, VerifiedBadge } from "@/components/ui";
import { errorText, getSupabase } from "@/lib/supabase";
import type { Author } from "@/lib/types";

const AUTHOR_FIELDS = "id, username, display_name, avatar_url, is_verified, badge_text";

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
  const { configured } = useAuth();
  const [draft, setDraft] = useState<string | null>(null);
  const [results, setResults] = useState<Author[]>([]);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState("");
  const query = draft ?? initial;

  useEffect(() => {
    if (!configured) return;
    const q = cleanQuery(initial);
    if (!q) return;
    let active = true;
    searchProfiles(q)
      .then((rows) => {
        if (!active) return;
        setResults(rows);
        setSearched(true);
        setError("");
      })
      .catch((cause) => {
        if (!active) return;
        setError(errorText(cause));
        setSearched(true);
      });
    return () => {
      active = false;
    };
  }, [configured, initial]);

  function run(value: string) {
    const q = cleanQuery(value);
    setSearched(true);
    setError("");
    if (!configured || !q) {
      setResults([]);
      return;
    }
    void searchProfiles(q)
      .then((rows) => setResults(rows))
      .catch((cause) => setError(errorText(cause)));
  }

  return (
    <AppShell title="Поиск">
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
          placeholder="Имя или никнейм"
          className="h-11 w-full rounded-full bg-surface-2 px-5 outline-none placeholder:text-muted focus:ring-1 focus:ring-accent"
        />
      </form>
      {!configured ? <p className="px-4 py-8 text-muted">Поиск заработает после подключения Supabase.</p> : null}
      {error ? <p className="px-4 py-6 text-danger">{error}</p> : null}
      {searched && configured && !error && results.length === 0 ? (
        <p className="px-4 py-8 text-muted">Никого не нашли</p>
      ) : null}
      <ul>
        {results.map((person) => (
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
    </AppShell>
  );
}
