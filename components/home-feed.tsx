"use client";

import { AppShell } from "@/components/app-shell";
import { ComposeBox } from "@/components/compose-box";
import { Feed } from "@/components/feed";

export function HomeFeed() {
  return (
    <AppShell title="Главная">
      <ComposeBox />
      <Feed />
    </AppShell>
  );
}
