import type { CSSProperties } from "react";

/**
 * Gentle motion layered over the palace artwork: sun rays, lamp-light flicker,
 * rising gold dust and drifting marigold petals. Pure CSS (see globals.css),
 * switched off for people who ask for reduced motion.
 */

// Seeded random so server and client render identical particles (no hydration mismatch).
export function seeded(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = seeded(1798);
const between = (min: number, max: number) => min + rand() * (max - min);

const MOTES = Array.from({ length: 28 }, () => {
  const duration = between(14, 26);
  return {
    left: `${between(2, 98).toFixed(1)}%`,
    size: `${between(2, 5).toFixed(1)}px`,
    duration: `${duration.toFixed(1)}s`,
    delay: `${(-between(0, duration)).toFixed(1)}s`,
    drift: `${between(-60, 60).toFixed(0)}px`,
    opacity: between(0.45, 0.9).toFixed(2),
  };
});

const PETALS = Array.from({ length: 12 }, () => {
  const duration = between(16, 28);
  return {
    left: `${between(0, 100).toFixed(1)}%`,
    scale: between(0.7, 1.3).toFixed(2),
    duration: `${duration.toFixed(1)}s`,
    delay: `${(-between(0, duration)).toFixed(1)}s`,
    drift: `${between(-120, 120).toFixed(0)}px`,
    spin: `${between(240, 720).toFixed(0)}deg`,
    sway: `${between(2.5, 4.5).toFixed(1)}s`,
    hue: rand() > 0.35 ? "marigold" : "rose",
  };
});

export function PalaceAmbience() {
  return (
    <div aria-hidden="true" className="fixed inset-0 -z-[15] pointer-events-none overflow-hidden">
      <div className="palace-rays" />
      <div className="palace-lamplight" />

      {MOTES.map((m, i) => (
        <span
          key={`m${i}`}
          className="palace-mote"
          style={
            {
              left: m.left,
              width: m.size,
              height: m.size,
              animationDuration: `${m.duration}, 3s`,
              animationDelay: `${m.delay}, ${m.delay}`,
              "--drift": m.drift,
              "--o": m.opacity,
            } as CSSProperties
          }
        />
      ))}

      {PETALS.map((p, i) => (
        <span
          key={`p${i}`}
          className="palace-petal-fall"
          style={
            {
              left: p.left,
              animationDuration: p.duration,
              animationDelay: p.delay,
              "--drift": p.drift,
              "--spin": p.spin,
            } as CSSProperties
          }
        >
          <span
            className={`palace-petal palace-petal--${p.hue}`}
            style={{ animationDuration: p.sway, transform: `scale(${p.scale})` }}
          />
        </span>
      ))}
    </div>
  );
}
