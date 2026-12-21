import type { CSSProperties } from "react";
import { seeded } from "@/components/PalaceAmbience";

/**
 * The royal palace archives behind the Codex: a painted library hall
 * (shelves of manuscripts, velvet curtains, brass candelabra and the carved
 * reading desk with its open book). The art sits in one 1468×704 "stage"
 * that covers the screen; the book pages, ribbon and the bottom controls
 * are laid over the same stage in codex.css so they line up with the paint.
 * Styles live in codex.css (classes prefixed `lib-`).
 */

const rand = seeded(4021);
const between = (a: number, b: number) => a + rand() * (b - a);

const DUST = Array.from({ length: 18 }, () => {
  const duration = between(18, 30);
  return {
    left: `${between(8, 92).toFixed(1)}%`,
    size: `${between(1.5, 3.5).toFixed(1)}px`,
    duration: `${duration.toFixed(1)}s`,
    delay: `${(-between(0, duration)).toFixed(1)}s`,
    drift: `${between(-40, 40).toFixed(0)}px`,
    opacity: between(0.25, 0.6).toFixed(2),
  };
});

/** Painted flames, in art pixels (1468×704), that get a live flicker. */
const FLAMES: { x: number; y: number; r: number }[] = [
  { x: 72, y: 432, r: 34 },
  { x: 98, y: 432, r: 34 },
  { x: 175, y: 428, r: 40 },
  { x: 253, y: 482, r: 46 },
  { x: 1215, y: 482, r: 46 },
  { x: 1293, y: 428, r: 40 },
  { x: 1370, y: 432, r: 34 },
  { x: 1396, y: 432, r: 34 },
];

export function RoyalLibraryBackground() {
  return (
    <div aria-hidden="true" className="lib-root">
      <div className="lib-stage">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/codex/codex-library.webp"
          alt=""
          className="lib-art"
          width={2936}
          height={1408}
          decoding="async"
          fetchPriority="high"
        />
        {FLAMES.map((f, i) => (
          <span
            key={i}
            className="lib-flame-glow"
            style={
              {
                left: `${((f.x / 1468) * 100).toFixed(3)}%`,
                top: `${((f.y / 704) * 100).toFixed(3)}%`,
                "--r": `${((f.r / 1468) * 100).toFixed(3)}%`,
                animationDelay: `${(-i * 0.43).toFixed(2)}s`,
              } as CSSProperties
            }
          />
        ))}
        <div className="lib-beam" />
      </div>

      <div className="lib-vignette" />

      {DUST.map((d, i) => (
        <span
          key={i}
          className="palace-mote"
          style={
            {
              left: d.left,
              width: d.size,
              height: d.size,
              animationDuration: `${d.duration}, 3s`,
              animationDelay: `${d.delay}, ${d.delay}`,
              "--drift": d.drift,
              "--o": d.opacity,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
