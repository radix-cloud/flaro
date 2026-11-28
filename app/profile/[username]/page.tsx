import type { Metadata } from "next";
import { Suspense } from "react";
import { ProfileScreen } from "@/components/profile-screen";

export const metadata: Metadata = {
  title: "Профиль — Flaro",
};

export default function ProfilePage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-background" />}>
      <ProfileScreen />
    </Suspense>
  );
}
