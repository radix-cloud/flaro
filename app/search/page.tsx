import type { Metadata } from "next";
import { Suspense } from "react";
import { SearchView } from "@/components/search-view";

export const metadata: Metadata = {
  title: "Поиск — Flaro",
};

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-background" />}>
      <SearchView />
    </Suspense>
  );
}
