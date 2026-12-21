"use client";

import { useRef, useState } from "react";
import { ArrowRight } from "lucide-react";

/** Rajput-style diamond finial with filigree curls, flanking the button. */
function DiamondOrnament({ flip = false }: { flip?: boolean }) {
  return (
    <svg
      className={`rr-cta-orn ${flip ? "rr-cta-orn--r" : "rr-cta-orn--l"}`}
      viewBox="0 0 40 40"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id="rr-orn-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFF0B3" />
          <stop offset="0.5" stopColor="#D4A13B" />
          <stop offset="1" stopColor="#7D5315" />
        </linearGradient>
      </defs>
      <g transform={flip ? "translate(40 0) scale(-1 1)" : undefined}>
        <path d="M34 20 C27 13 22 12 17 14 C21 16 22 18 20 20 C22 22 21 24 17 26 C22 28 27 27 34 20 Z" fill="url(#rr-orn-gold)" stroke="#5a3a0c" strokeWidth="0.6" />
        <path d="M14 20 L8 13 L2 20 L8 27 Z" fill="url(#rr-orn-gold)" stroke="#5a3a0c" strokeWidth="0.8" />
        <path d="M8 16.5 L5.2 20 L8 23.5 L10.8 20 Z" fill="#7a1018" />
        <circle cx="8" cy="20" r="1.1" fill="#FFF0B3" />
        <circle cx="16" cy="20" r="1.6" fill="url(#rr-orn-gold)" />
      </g>
    </svg>
  );
}

/** Embossed crown, dark bronze on the gold face. */
function CrownMark() {
  return (
    <svg className="rr-cta-crown" viewBox="0 0 32 24" aria-hidden="true" focusable="false">
      <path
        d="M3 19 L1.5 6.5 L9 12 L16 2.5 L23 12 L30.5 6.5 L29 19 Z"
        fill="#4a2208"
        stroke="#2a1003"
        strokeWidth="0.8"
        strokeLinejoin="round"
      />
      <path d="M3.2 20.5 H28.8 V23 H3.2 Z" fill="#4a2208" stroke="#2a1003" strokeWidth="0.8" />
      <circle cx="16" cy="13.5" r="2" fill="#9b1b24" stroke="#2a1003" strokeWidth="0.5" />
      <circle cx="9" cy="15" r="1.2" fill="#9b1b24" />
      <circle cx="23" cy="15" r="1.2" fill="#9b1b24" />
    </svg>
  );
}

/**
 * The hero "ENTER THE COURT" button: a burnished gold face set in a crimson
 * enamel ring and a bevelled gold rim, with a specular sweep every few seconds,
 * a hover bloom with rising embers, and a springy press. The sign-in form uses
 * it too, as a full-width submit button (`type="submit" block`).
 */
export function RoyalEnterButton({
  onEnter,
  onHover,
  disabled = false,
  label = "Enter the Court",
  type = "button",
  block = false,
}: {
  onEnter?: () => void;
  onHover?: () => void;
  disabled?: boolean;
  label?: string;
  type?: "button" | "submit";
  /** Stretch to the width of the container. */
  block?: boolean;
}) {
  const [burst, setBurst] = useState(0);
  const lastBurst = useRef(0);

  const hover = () => {
    const now = Date.now();
    if (now - lastBurst.current > 900) {
      lastBurst.current = now;
      setBurst((b) => b + 1);
    }
    onHover?.();
  };

  return (
    <div className={`rr-cta-wrap ${block ? "rr-cta-wrap--block" : ""}`}>
      <DiamondOrnament />
      <button type={type} className="rr-cta" onClick={onEnter} onPointerEnter={hover} onFocus={onHover} disabled={disabled}>
        <span className="rr-cta-ring">
          <span className="rr-cta-face">
            <CrownMark />
            <span className="rr-cta-label">{label}</span>
            <ArrowRight className="rr-cta-arrow" aria-hidden="true" strokeWidth={2.6} />
            <span className="rr-cta-sweep" aria-hidden="true" />
          </span>
        </span>
        {burst > 0 && (
          <span key={burst} className="rr-cta-embers" aria-hidden="true">
            {Array.from({ length: 7 }, (_, i) => (
              <span
                key={i}
                style={
                  {
                    left: `${12 + i * 12.5 + (Math.random() * 6 - 3)}%`,
                    "--dx": `${(Math.random() * 24 - 12).toFixed(0)}px`,
                    "--rise": `${(28 + Math.random() * 26).toFixed(0)}px`,
                    animationDelay: `${(Math.random() * 0.18).toFixed(2)}s`,
                  } as React.CSSProperties
                }
              />
            ))}
          </span>
        )}
      </button>
      <DiamondOrnament flip />
    </div>
  );
}
