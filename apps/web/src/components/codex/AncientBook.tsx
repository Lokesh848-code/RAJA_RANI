"use client";

import type { AnimationEvent, ReactNode } from "react";
import { CornerOrnament, RoyalEmblem } from "./ornaments";
import { BookmarkRibbon } from "./RoyalBookmark";

export interface PageFlip {
  from: number;
  to: number;
  dir: "next" | "prev";
}

/**
 * The open royal book. In "spread" mode it shows two facing pages and turns
 * a real leaf over the spine; in "single" mode (phones, portrait tablets) it
 * shows one page and turns it like a sheet lifted from the left edge.
 */
export function AncientBook({
  mode,
  index,
  flip,
  bookmark,
  opening,
  renderLeft,
  renderRight,
  renderSingle,
  onFlipEnd,
  onOpened,
}: {
  mode: "spread" | "single";
  index: number;
  flip: PageFlip | null;
  bookmark: number | null;
  opening: boolean;
  renderLeft: (i: number) => ReactNode;
  renderRight: (i: number) => ReactNode;
  renderSingle: (i: number) => ReactNode;
  onFlipEnd: () => void;
  onOpened: () => void;
}) {
  // Only react to the leaf's own animation, not to animations inside the page.
  const ownEnd = (cb: () => void) => (e: AnimationEvent) => {
    if (e.target === e.currentTarget) cb();
  };

  const showRibbon = !flip && !opening && bookmark === index;

  const cover = opening && (
    <button
      type="button"
      className="codex-cover"
      onAnimationEnd={ownEnd(onOpened)}
      onClick={onOpened}
      aria-label="Open the Royal Codex"
    >
      <span className="codex-cover-inner">
        <RoyalEmblem className="codex-cover-emblem" />
        <span className="codex-cover-title">The Royal Codex</span>
        <span className="codex-cover-sub">Laws of the Kingdom</span>
      </span>
    </button>
  );

  const corners = (
    <>
      <CornerOrnament className="codex-corner codex-corner--tl" />
      <CornerOrnament className="codex-corner codex-corner--tr" />
      <CornerOrnament className="codex-corner codex-corner--bl" />
      <CornerOrnament className="codex-corner codex-corner--br" />
    </>
  );

  if (mode === "single") {
    // next: the old page lifts away over the new one; prev: the earlier page settles back on top.
    const base = flip ? (flip.dir === "next" ? flip.to : flip.from) : index;
    const leaf = flip ? (flip.dir === "next" ? flip.from : flip.to) : null;
    return (
      <div className="codex-book codex-book--single">
        {corners}
        <div className="codex-ribbon-deco" aria-hidden="true" />
        <div className="codex-block">
          <div className="codex-single">
            {renderSingle(base)}
            <BookmarkRibbon visible={showRibbon} />
            {flip && leaf !== null && (
              <div
                key={`${flip.from}-${flip.to}`}
                className={`codex-leaf-single codex-leaf-single--${flip.dir}`}
                onAnimationEnd={ownEnd(onFlipEnd)}
              >
                {renderSingle(leaf)}
              </div>
            )}
            {cover}
          </div>
        </div>
      </div>
    );
  }

  // Spread: while a leaf turns, the pages under it already show where it lands.
  const leftIndex = flip ? (flip.dir === "next" ? flip.from : flip.to) : index;
  const rightIndex = flip ? (flip.dir === "next" ? flip.to : flip.from) : index;

  return (
    <div className="codex-book codex-book--spread">
      {corners}
      <div className="codex-ribbon-deco" aria-hidden="true" />
      <div className="codex-block">
        <div className="codex-spread">
          <div className="codex-half codex-half--left">{renderLeft(leftIndex)}</div>
          <div className="codex-half codex-half--right">
            {renderRight(rightIndex)}
            <BookmarkRibbon visible={showRibbon} />
          </div>
          <div className="codex-spine" aria-hidden="true" />
          {/* The silk ribbon that lies in the gutter, under any turning leaf */}
          <div className="codex-ribbon-art" aria-hidden="true" />

          {flip && (
            <div
              key={`${flip.from}-${flip.to}`}
              className={`codex-leaf codex-leaf--${flip.dir}`}
              onAnimationEnd={ownEnd(onFlipEnd)}
              aria-hidden="true"
            >
              <div className="codex-leaf-face codex-leaf-front">
                {flip.dir === "next" ? renderRight(flip.from) : renderLeft(flip.from)}
              </div>
              <div className="codex-leaf-face codex-leaf-back">
                {flip.dir === "next" ? renderLeft(flip.to) : renderRight(flip.to)}
              </div>
            </div>
          )}
          {cover}
        </div>
      </div>
    </div>
  );
}
