import type { Metadata } from "next";
import Link from "next/link";
import { CourtMessage } from "@/components/site/CourtMessage";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <CourtMessage title="Lost Path" ribbon="No Such Chamber In The Palace" heading="This door leads nowhere">
      <p>The page you asked for has moved, or was never built.</p>
      <Link href="/" className="darbar-btn darbar-btn--decree">
        Return to the palace
      </Link>
    </CourtMessage>
  );
}
