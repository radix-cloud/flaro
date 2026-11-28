import type { Metadata } from "next";
import { RegisterScreen } from "@/components/auth-screens";

export const metadata: Metadata = {
  title: "Регистрация — Flaro",
};

export default function RegisterPage() {
  return <RegisterScreen />;
}
