import { useId } from "react";
import { RoyalLogo } from "@/components/site/RoyalLogo";

interface RoyalCrestProps {
  title: string;
  ribbon: string;
  subline?: string;
}

/** The lobby's hero: the full logo, which already carries the game's name. */
export function RoyalHero() {
  return (
    <div className="darbar-crest darbar-crest--hero darbar-rise" style={{ ["--i" as string]: 0 }}>
      <h1>
        <RoyalLogo large alt="Raja Rani: The Royal Darbar" className="darbar-hero-logo" />
      </h1>
      <p className="darbar-subline">Online Multiplayer</p>
    </div>
  );
}

/** The title of inner pages: logo, filigree title plaque and scroll ribbon. */
export function RoyalCrest({ title, ribbon, subline }: RoyalCrestProps) {
  const id = useId().replace(/:/g, "");
  const words = title.split(" ");
  return (
    <div className="darbar-crest darbar-crest--compact darbar-rise" style={{ ["--i" as string]: 0 }}>
      <RoyalLogo className="darbar-crest-logo" />

      <div className="darbar-plaque">
        {/* Filigree frame with scrolled end caps */}
        <svg className="darbar-plaque-frame" viewBox="0 0 600 120" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id={`pf${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#FFF0B3" />
              <stop offset="0.5" stopColor="#D9A441" />
              <stop offset="1" stopColor="#8F5E17" />
            </linearGradient>
            <radialGradient id={`pv${id}`} cx="0.5" cy="0.4" r="0.75">
              <stop offset="0" stopColor="#8E1C24" />
              <stop offset="0.65" stopColor="#5C0F14" />
              <stop offset="1" stopColor="#2E070A" />
            </radialGradient>
          </defs>
          <path
            d="M46 8 H554 C566 8 572 22 584 24 C594 26 596 40 588 46 C598 54 598 66 588 74 C596 80 594 94 584 96 C572 98 566 112 554 112 H46 C34 112 28 98 16 96 C6 94 4 80 12 74 C2 66 2 54 12 46 C4 40 6 26 16 24 C28 22 34 8 46 8 Z"
            fill={`url(#pv${id})`}
            stroke={`url(#pf${id})`}
            strokeWidth="4"
          />
          <path
            d="M54 18 H546 C556 18 560 30 568 32 V88 C560 90 556 102 546 102 H54 C44 102 40 90 32 88 V32 C40 30 44 18 54 18 Z"
            fill="none"
            stroke={`url(#pf${id})`}
            strokeWidth="1.5"
            opacity="0.8"
          />
          {/* End jewels */}
          <circle cx="14" cy="60" r="6" fill="#B3141F" stroke="#FFE6A0" strokeWidth="1.5" />
          <circle cx="586" cy="60" r="6" fill="#B3141F" stroke="#FFE6A0" strokeWidth="1.5" />
        </svg>
        <h1 className="darbar-title">
          {words.map((w, i) => (
            <span key={i}>
              {i > 0 && " "}
              {w}
            </span>
          ))}
        </h1>
      </div>

      <div className="darbar-ribbon">
        <span className="darbar-ribbon-roll darbar-ribbon-roll--left" aria-hidden="true" />
        <p className="darbar-ribbon-text">{ribbon}</p>
        <span className="darbar-ribbon-roll darbar-ribbon-roll--right" aria-hidden="true" />
      </div>
      {subline && <p className="darbar-subline">{subline}</p>}
    </div>
  );
}
