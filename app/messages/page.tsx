import type { Metadata } from "next";
import { MessagesView } from "@/components/messages-view";

export const metadata: Metadata = {
  title: "Сообщения — Flaro",
};

export default function MessagesPage() {
  return <MessagesView />;
}
