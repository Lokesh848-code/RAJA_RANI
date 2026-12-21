import { Suspense } from "react";
import type { Metadata } from "next";
import { RoyalCodex } from "@/components/codex/RoyalCodex";

export const metadata: Metadata = {
  title: "The Royal Codex",
  description: "The rules and regulations of Raja Rani Online, bound in an ancient royal book.",
};

export default function RulesPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#120604]" />}>
      <RoyalCodex />
    </Suspense>
  );
}
