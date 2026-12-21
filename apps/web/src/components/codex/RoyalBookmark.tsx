"use client";

import { Bookmark, BookmarkCheck, CornerDownRight } from "lucide-react";
import { pad2 } from "./codexIcons";

/** Ribbon that hangs from the top of a bookmarked page. */
export function BookmarkRibbon({ visible }: { visible: boolean }) {
  return <div className={`codex-ribbon-mark ${visible ? "is-visible" : ""}`} aria-hidden="true" />;
}

/**
 * Bookmark controls: toggle the bookmark on the page being read, and jump
 * back to the saved page from anywhere else in the book.
 */
export function RoyalBookmark({
  current,
  bookmark,
  onToggle,
  onGoTo,
}: {
  current: number;
  bookmark: number | null;
  onToggle: () => void;
  onGoTo: () => void;
}) {
  const here = bookmark === current;
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={here}
        title={here ? "Remove the bookmark from this page" : "Bookmark this page"}
        className={`codex-ctrl codex-ctrl--icon ${here ? "is-on" : ""}`}
      >
        {here ? <BookmarkCheck className="w-5 h-5" /> : <Bookmark className="w-5 h-5" />}
        <span className="hidden lg:inline">{here ? "Bookmarked" : "Bookmark"}</span>
      </button>
      {bookmark !== null && !here && (
        <button
          type="button"
          onClick={onGoTo}
          title={`Go to your bookmark on page ${pad2(bookmark + 1)}`}
          className="codex-ctrl codex-ctrl--icon"
        >
          <CornerDownRight className="w-5 h-5" />
          <span className="hidden lg:inline">Page {pad2(bookmark + 1)}</span>
        </button>
      )}
    </div>
  );
}
