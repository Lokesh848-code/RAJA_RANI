"use client";

import { useEffect, useRef } from "react";
import { Bookmark, X } from "lucide-react";
import { CODEX_CHAPTERS, CODEX_OATH } from "@/data/royalCodex";
import { CODEX_ICONS, pad2 } from "./codexIcons";
import { Flourish } from "./ornaments";

export interface TocEntry {
  index: number;
  number: string;
  title: string;
  icon: keyof typeof CODEX_ICONS;
  conduct?: boolean;
}

export const TOC_ENTRIES: TocEntry[] = [
  ...CODEX_CHAPTERS.map((c, i) => ({
    index: i,
    number: pad2(c.number),
    title: c.title,
    icon: c.icon,
    conduct: c.category === "conduct",
  })),
  { index: CODEX_CHAPTERS.length, number: "✦", title: CODEX_OATH.title, icon: "oath" as const },
];

/** Royal table of contents, as a carved teak drawer that slides over the library. */
export function TableOfContents({
  open,
  current,
  bookmark,
  onSelect,
  onClose,
}: {
  open: boolean;
  current: number;
  bookmark: number | null;
  onSelect: (index: number) => void;
  onClose: () => void;
}) {
  const activeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    activeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <div className={`codex-toc-layer ${open ? "is-open" : ""}`} aria-hidden={!open}>
      <div className="codex-toc-backdrop" onClick={onClose} />
      <nav
        role="dialog"
        aria-modal="true"
        aria-label="Table of contents"
        className="codex-toc"
        // Keep closed drawer out of the tab order
        {...(!open ? { inert: "" as unknown as boolean } : {})}
      >
        <div className="codex-toc-head">
          <p className="codex-toc-kicker">The Royal Codex</p>
          <h2 className="codex-toc-title">Table of Contents</h2>
          <Flourish className="codex-toc-flourish" />
          <button type="button" onClick={onClose} className="codex-toc-close" aria-label="Close table of contents">
            <X className="w-5 h-5" />
          </button>
        </div>

        <ol className="codex-toc-list">
          {TOC_ENTRIES.map((entry) => {
            const Icon = CODEX_ICONS[entry.icon];
            const active = entry.index === current;
            return (
              <li key={entry.index}>
                {entry.conduct && <p className="codex-toc-divider">Multiplayer conduct</p>}
                <button
                  ref={active ? activeRef : undefined}
                  type="button"
                  onClick={() => onSelect(entry.index)}
                  aria-current={active ? "page" : undefined}
                  className={`codex-toc-item ${active ? "is-active" : ""}`}
                >
                  <span className="codex-toc-num">{entry.number}</span>
                  <span className="codex-toc-icon">
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className="codex-toc-name">{entry.title}</span>
                  {bookmark === entry.index && (
                    <Bookmark className="w-4 h-4 text-rose-400 fill-rose-500 shrink-0" aria-label="Bookmarked" />
                  )}
                  {active && <span className="codex-toc-reading">Reading</span>}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>
    </div>
  );
}
