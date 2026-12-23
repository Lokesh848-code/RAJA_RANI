import type { Metadata } from "next";
import { TutorialRoom } from "@/components/tutorial/TutorialRoom";

export const metadata: Metadata = {
  title: "How to Play",
  description: "Learn Raja Rani in one practice round at the royal table, guided by the characters themselves.",
};

export default function TutorialPage() {
  return <TutorialRoom />;
}
