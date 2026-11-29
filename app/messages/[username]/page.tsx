import type { Metadata } from "next";
import { Suspense } from "react";
import { ChatView } from "@/components/chat-view";

export const metadata: Metadata = {
  title: "Сообщения — Flaro",
};

export default function ChatPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-background" />}>
      <ChatView />
    </Suspense>
  );
}
