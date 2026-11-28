import type { Metadata } from "next";
import { BookmarksView } from "@/components/bookmarks-view";

export const metadata: Metadata = {
  title: "Закладки — Flaro",
};

export default function BookmarksPage() {
  return <BookmarksView />;
}
