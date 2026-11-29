"use client";

import Link from "next/link";
import { HASHTAG_RE } from "@/lib/hashtags";

/** Текст поста с автоматической подсветкой и кликабельными хэштегами. */
export function RichText({ text }: { text: string }) {
  const nodes: React.ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(HASHTAG_RE)) {
    const index = match.index ?? 0;
    if (index > last) nodes.push(text.slice(last, index));
    const tag = match[0];
    nodes.push(
      <Link
        key={`${index}-${tag}`}
        href={`/search?q=${encodeURIComponent(tag)}`}
        className="text-accent hover:underline"
        onClick={(event) => event.stopPropagation()}
      >
        {tag}
      </Link>,
    );
    last = index + tag.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return <>{nodes}</>;
}
