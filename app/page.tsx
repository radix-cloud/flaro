import type { Metadata } from "next";
import { HomeFeed } from "@/components/home-feed";

export const metadata: Metadata = {
  title: "Главная — Flaro",
};

export default function HomePage() {
  return <HomeFeed />;
}
