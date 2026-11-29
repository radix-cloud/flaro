import type { Metadata } from "next";
import { BattleView } from "@/components/battle-view";

export const metadata: Metadata = {
  title: "Пиксель-Батл — Flaro",
};

export default function BattlePage() {
  return <BattleView />;
}
