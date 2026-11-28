"use client";

import { useState } from "react";
import { AppShell } from "@/components/app-shell";
import { ComposeBox } from "@/components/compose-box";
import { Feed } from "@/components/feed";

type Tab = "for-you" | "following";

export function HomeFeed() {
  const [tab, setTab] = useState<Tab>("for-you");

  return (
    <AppShell title="Главная">
      <div className="flex border-b border-line">
        <FeedTab label="Для вас" active={tab === "for-you"} onClick={() => setTab("for-you")} />
        <FeedTab label="Подписки" active={tab === "following"} onClick={() => setTab("following")} />
      </div>
      <ComposeBox />
      {tab === "for-you" ? <Feed key="for-you" /> : <Feed key="following" mode="following" />}
    </AppShell>
  );
}

function FeedTab({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className="relative flex-1 py-4 text-[15px] font-semibold transition hover:bg-hover"
    >
      <span className={active ? "text-foreground" : "text-muted"}>{label}</span>
      {active ? <span className="absolute inset-x-0 bottom-0 mx-auto h-1 w-14 rounded-full bg-accent" /> : null}
    </button>
  );
}
