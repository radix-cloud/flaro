import type { Metadata } from "next";
import { TermsView } from "@/components/terms-view";

export const metadata: Metadata = {
  title: "Условия использования — Flaro",
};

export default function TermsPage() {
  return <TermsView />;
}
