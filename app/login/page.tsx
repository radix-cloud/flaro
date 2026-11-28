import type { Metadata } from "next";
import { LoginScreen } from "@/components/auth-screens";

export const metadata: Metadata = {
  title: "Вход — Flaro",
};

export default function LoginPage() {
  return <LoginScreen />;
}
