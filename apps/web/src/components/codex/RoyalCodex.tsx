"use client";

import { getPref, setPref } from "@/lib/prefs";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, List, Swords } from "lucide-react";
import { CODEX_CHAPTERS, CODEX_PAGE_COUNT } from "@/data/royalCodex";
import { sounds } from "@/lib/soundEffects";
import { RoyalLibraryBackground } from "./RoyalLibraryBackground";
import { AncientBook, type PageFlip } from "./AncientBook";
import { BookPage } from "./BookPage";
import { ChapterOpening, ChapterRules } from "./RulesContent";
import { OathText, PlayerAcknowledgement } from "./PlayerAcknowledgement";
import { TableOfContents } from "./TableOfContents";
import { PageTurnControls } from "./PageTurnControls";
import { RoyalBookmark } from "./RoyalBookmark";
import { CodexSvgDefs } from "./ornaments";
import { pad2, toRoman } from "./codexIcons";
import "./codex.css";

// Two-page spread only where the painted book fits the screen (see codex.css).
const SPREAD_QUERY = "(min-width: 900px) and (min-height: 600px) and (min-aspect-ratio: 6/5)";
const OATH_INDEX = CODEX_CHAPTERS.length;

/** Only allow returning to the game or the lobby, never to an outside address. */
function safeReturn(from: string | null) {
  if (from && /^\/game\/[A-Za-z0-9]{4,10}$/.test(from)) return from;
  return "/lobby";
}

function savedPage(): number | null {
  const raw = getPref("rr-bookmark");
  const n = raw === null ? NaN : Number(raw);
  return Number.isInteger(n) && n >= 0 && n < CODEX_PAGE_COUNT ? n : null;
}

export function RoyalCodex() {
  const router = useRouter();
  const params = useSearchParams();
  const returnTo = safeReturn(params.get("from"));
  const fromGame = returnTo.startsWith("/game/");

  const [mode, setMode] = useState<"spread" | "single" | null>(null);
  const [index, setIndex] = useState(0);
  const [flip, setFlip] = useState<PageFlip | null>(null);
  const [opening, setOpening] = useState(true);
  const [tocOpen, setTocOpen] = useState(false);
  const [bookmark, setBookmark] = useState<number | null>(null);
  const [swornAt, setSwornAt] = useState<string | null>(null);
  const reducedMotion = useRef(false);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  // Layout, motion preference and saved reading position (browser only).
  useEffect(() => {
    const spread = window.matchMedia(SPREAD_QUERY);
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setMode(spread.matches ? "spread" : "single");
    sync();
    spread.addEventListener("change", sync);
    reducedMotion.current = motion.matches;
    if (motion.matches) setOpening(false);

    const saved = savedPage();
    setBookmark(saved);
    const requested = Number(params.get("page"));
    if (Number.isInteger(requested) && requested >= 1 && requested <= CODEX_PAGE_COUNT) setIndex(requested - 1);
    else if (saved !== null) setIndex(saved);

    setSwornAt(getPref("rr-oath"));
    return () => spread.removeEventListener("change", sync);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The turn in progress, mirrored in a ref so the end handler and the
  // safety timer can both finish it exactly once.
  const flipRef = useRef<PageFlip | null>(null);

  const goTo = useCallback(
    (target: number) => {
      const to = Math.max(0, Math.min(CODEX_PAGE_COUNT - 1, target));
      if (to === index || flipRef.current) return;
      setOpening(false);
      if (reducedMotion.current) {
        setIndex(to);
        return;
      }
      sounds.playPaperRustle();
      const turn: PageFlip = { from: index, to, dir: to > index ? "next" : "prev" };
      flipRef.current = turn;
      setFlip(turn);
    },
    [index]
  );

  const finishFlip = useCallback(() => {
    const turn = flipRef.current;
    if (!turn) return;
    flipRef.current = null;
    setIndex(turn.to);
    setFlip(null);
  }, []);

  // Safety net: if the browser skips the animation (hidden tab, power saving),
  // finish the turn and the cover opening anyway so the book never sticks.
  useEffect(() => {
    if (!flip) return;
    const t = window.setTimeout(finishFlip, 1200);
    return () => window.clearTimeout(t);
  }, [flip, finishFlip]);

  useEffect(() => {
    if (!opening || !mode) return;
    const t = window.setTimeout(() => setOpening(false), 2600);
    return () => window.clearTimeout(t);
  }, [opening, mode]);

  const next = useCallback(() => goTo(index + 1), [goTo, index]);
  const prev = useCallback(() => goTo(index - 1), [goTo, index]);

  // Arrow keys turn pages (not while typing or with the contents open).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (tocOpen || e.altKey || e.ctrlKey || e.metaKey) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === "ArrowRight") next();
      if (e.key === "ArrowLeft") prev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, prev, tocOpen]);

  const toggleBookmark = () => {
    const value = bookmark === index ? null : index;
    setBookmark(value);
    setPref("rr-bookmark", value === null ? null : String(value));
  };

  const enterCourt = () => {
    setPref("rr-oath", new Date().toISOString());
    router.push(returnTo);
  };

  const selectChapter = (i: number) => {
    setTocOpen(false);
    goTo(i);
  };

  const closeToc = useCallback(() => setTocOpen(false), []);

  // ---- page renderers -----------------------------------------------------
  const leftFooter = (i: number) =>
    i < OATH_INDEX ? `Chapter ${toRoman(CODEX_CHAPTERS[i].number)} · The Royal Codex` : "The Royal Codex";
  const rightFooter = (i: number) => `Page ${pad2(i + 1)} of ${pad2(CODEX_PAGE_COUNT)}`;

  const leftContent = (i: number) =>
    i < OATH_INDEX ? <ChapterOpening chapter={CODEX_CHAPTERS[i]} /> : <OathText />;
  const rightContent = (i: number) =>
    i < OATH_INDEX ? (
      <ChapterRules chapter={CODEX_CHAPTERS[i]} />
    ) : (
      <PlayerAcknowledgement swornAt={swornAt} onEnter={enterCourt} />
    );

  // Keyed by page so every turn starts at the top of the new page.
  const renderLeft = (i: number) => (
    <BookPage key={`l${i}`} side="left" footer={leftFooter(i)}>
      {leftContent(i)}
    </BookPage>
  );
  const renderRight = (i: number) => (
    <BookPage key={`r${i}`} side="right" footer={rightFooter(i)}>
      {rightContent(i)}
    </BookPage>
  );
  const renderSingle = (i: number) => (
    <BookPage key={`s${i}`} side="single" footer={rightFooter(i)}>
      {leftContent(i)}
      <div className="codex-single-divider" aria-hidden="true" />
      {rightContent(i)}
    </BookPage>
  );

  // Swipe left/right on touch screens.
  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    touchStart.current = { x: t.clientX, y: t.clientY };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      if (dx < 0) next();
      else prev();
    }
  };

  return (
    <div className={`codex-root ${mode ? `codex-root--${mode}` : ""}`}>
      <CodexSvgDefs />
      <RoyalLibraryBackground />

      <header className="codex-topbar">
        <div className="flex items-center justify-start">
          <Link href="/" className="codex-ctrl codex-ctrl--icon" title="Back to the Royal Darbar">
            <ArrowLeft className="w-5 h-5" />
            <span className="hidden md:inline">Back to Royal Darbar</span>
          </Link>
        </div>

        <div className="codex-title">
          <h1>
            The Royal Codex
            <span className="sr-only"> – Laws of the Kingdom</span>
          </h1>
          <p aria-hidden="true">Laws of the Kingdom</p>
          <span className="codex-title-crest" aria-hidden="true" />
        </div>

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setTocOpen(true)}
            className="codex-ctrl codex-ctrl--icon"
            aria-haspopup="dialog"
            aria-expanded={tocOpen}
            title="Table of Contents"
          >
            <List className="w-5 h-5" />
            <span className="hidden lg:inline">Table of Contents</span>
          </button>
          <Link
            href={returnTo}
            className="codex-ctrl codex-ctrl--icon"
            title={fromGame ? "Return to your match" : "Return to the game lobby"}
          >
            <Swords className="w-5 h-5" />
            <span className="hidden lg:inline">Return to Game</span>
          </Link>
        </div>
      </header>

      <main className="codex-stage" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        {mode && (
          <AncientBook
            mode={mode}
            index={index}
            flip={flip}
            bookmark={bookmark}
            opening={opening}
            renderLeft={renderLeft}
            renderRight={renderRight}
            renderSingle={renderSingle}
            onFlipEnd={finishFlip}
            onOpened={() => setOpening(false)}
          />
        )}
      </main>

      <footer className="codex-footer">
        <PageTurnControls current={index} total={CODEX_PAGE_COUNT} onPrev={prev} onNext={next}>
          <RoyalBookmark
            current={index}
            bookmark={bookmark}
            onToggle={toggleBookmark}
            onGoTo={() => bookmark !== null && goTo(bookmark)}
          />
        </PageTurnControls>
      </footer>

      <TableOfContents
        open={tocOpen}
        current={index}
        bookmark={bookmark}
        onSelect={selectChapter}
        onClose={closeToc}
      />
    </div>
  );
}
