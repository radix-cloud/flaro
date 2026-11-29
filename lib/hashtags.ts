import { getSupabase } from "@/lib/supabase";

/** Регулярное выражение для хэштегов: #слово (буквы, цифры, подчёркивание). */
export const HASHTAG_RE = /#[\p{L}\p{N}_]+/gu;

/** Извлекает хэштеги из текста в нижнем регистре без символа #. */
export function extractHashtags(text: string): string[] {
  const matches = text.match(HASHTAG_RE);
  if (!matches) return [];
  return matches.map((tag) => tag.slice(1).toLowerCase());
}

export type Trend = { tag: string; count: number };

/** Считает самые популярные хэштеги по последним постам. */
export async function fetchTrendingHashtags(limit = 8): Promise<Trend[]> {
  const supabase = getSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("posts")
    .select("content")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw error;

  const counts = new Map<string, number>();
  for (const row of (data ?? []) as { content: string }[]) {
    const seen = new Set<string>();
    for (const tag of extractHashtags(row.content ?? "")) {
      if (seen.has(tag)) continue; // один пост считается один раз
      seen.add(tag);
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }

  return Array.from(counts, ([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}
