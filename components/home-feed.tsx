"use client";

import { useState } from "react";
import { AppShell } from "@/components/app-shell";
import { ComposeBox } from "@/components/compose-box";
import { Feed } from "@/components/feed";
import { useI18n } from "@/components/i18n-provider";

type Tab = "for-you" | "following";

export function HomeFeed() {
  const { t } = useI18n();
  const [tab, setTab] = useState<Tab>("for-you");

  return (
    <AppShell title="home.title">
      <div className="flex border-b border-line">
        <FeedTab label={t("home.forYou")} active={tab === "for-you"} onClick={() => setTab("for-you")} />
        <FeedTab label={t("home.following")} active={tab === "following"} onClick={() => setTab("following")} />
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
