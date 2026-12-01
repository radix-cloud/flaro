import type { Metadata } from "next";
import { PrivacyView } from "@/components/privacy-view";

export const metadata: Metadata = {
  title: "Политика конфиденциальности — Flaro",
};

export default function PrivacyPage() {
  return <PrivacyView />;
}
