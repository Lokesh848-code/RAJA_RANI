"use client";

import { useCallback } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { DarbarLoading } from "@/components/darbar/DarbarShell";

// The hall is painted for the visitor's own screen shape, which the server cannot know
const PracticeCourt = dynamic(() => import("./PracticeCourt").then((m) => m.PracticeCourt), {
  ssr: false,
  loading: () => <DarbarLoading text="Setting the practice table…" />,
});

/** The practice round as a page of its own. Signed-out visitors may play it too. */
export function TutorialRoom() {
  const router = useRouter();
  const leave = useCallback(() => router.push("/lobby"), [router]);
  return <PracticeCourt onClose={leave} />;
}
