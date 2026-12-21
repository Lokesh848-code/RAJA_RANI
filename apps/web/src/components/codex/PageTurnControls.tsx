"use client";

import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { pad2 } from "./codexIcons";

/** Previous / Next buttons around the page indicator ("PAGE 01 / 09"). */
export function PageTurnControls({
  current,
  total,
  onPrev,
  onNext,
  children,
}: {
  current: number;
  total: number;
  onPrev: () => void;
  onNext: () => void;
  children?: ReactNode;
}) {
  return (
    <div className="codex-controls">
      <button
        type="button"
        onClick={onPrev}
        disabled={current === 0}
        className="codex-ctrl"
        aria-label="Previous page"
      >
        <ChevronLeft className="w-5 h-5" />
        <span className="hidden sm:inline">Previous</span>
      </button>

      <div className="flex items-center gap-2 sm:gap-4">
        <p className="codex-indicator" aria-live="polite">
          <span className="hidden sm:inline">Page </span>
          <span className="codex-indicator-num">{pad2(current + 1)}</span>
          <span className="opacity-60"> / {pad2(total)}</span>
        </p>
        {children}
      </div>

      <button
        type="button"
        onClick={onNext}
        disabled={current === total - 1}
        className="codex-ctrl"
        aria-label="Next page"
      >
        <span className="hidden sm:inline">Next</span>
        <ChevronRight className="w-5 h-5" />
      </button>
    </div>
  );
}
