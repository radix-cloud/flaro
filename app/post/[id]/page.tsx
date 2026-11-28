import type { Metadata } from "next";
import { Suspense } from "react";
import { PostView } from "@/components/post-view";

export const metadata: Metadata = {
  title: "Пост — Flaro",
};

async function PostContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PostView id={id} />;
}

export default function PostPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-background" />}>
      <PostContent params={params} />
    </Suspense>
  );
}
