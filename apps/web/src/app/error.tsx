"use client";

import { useEffect } from "react";
import { CourtMessage } from "@/components/site/CourtMessage";

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <CourtMessage title="A Stumble" ribbon="The Court Pauses For A Moment" heading="Something went wrong">
      <p>This page could not be shown. Your account and scores are safe.</p>
      <button type="button" className="darbar-btn darbar-btn--decree" onClick={reset}>
        Try again
      </button>
    </CourtMessage>
  );
}
