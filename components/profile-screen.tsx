"use client";

import { useParams } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { ProfileView } from "@/components/profile-view";

export function ProfileScreen() {
  const params = useParams<{ username: string }>();
  const username = decodeURIComponent(params.username ?? "");
  return (
    <AppShell title="profile.title">
      <ProfileView username={username} />
    </AppShell>
  );
}
