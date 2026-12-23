"use client";

import { useEffect, useRef, useState } from "react";
import { DarbarParticles } from "./DarbarParticles";

/**
 * The full-viewport Royal Darbar behind the lobby:
 *  - the palace hall (back plane, ±8px parallax)
 *  - lamp, chandelier and throne light (mid plane, ±14px)
 *  - the carved teak doors on both edges (front plane, ±22px)
 *  - sunbeams, a particle canvas, and a short door-parting entrance.
 * Every plane shares one 16:9 "stage" box, so painted lamps and glows stay aligned.
 */
export function DarbarScene({ entrance = true, variant = "hall" }: { entrance?: boolean; variant?: "hall" | "page" }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [entering, setEntering] = useState(entrance);
  // The entrance doors only exist for a moment
  useEffect(() => {
    if (!entrance) return;
    const t = setTimeout(() => setEntering(false), 1100);
    return () => clearTimeout(t);
  }, [entrance]);

  // Mouse-driven parallax: eased toward the pointer, idle once settled
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const fine = window.matchMedia("(pointer: fine)");
    if (reduce.matches || !fine.matches) return;

    let tx = 0;
    let ty = 0;
    let x = 0;
    let y = 0;
    let raf = 0;

    const step = () => {
      x += (tx - x) * 0.08;
      y += (ty - y) * 0.08;
      root.style.setProperty("--px", x.toFixed(4));
      root.style.setProperty("--py", y.toFixed(4));
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.001 ? requestAnimationFrame(step) : 0;
    };
    const onMove = (e: PointerEvent) => {
      tx = (e.clientX / window.innerWidth) * 2 - 1;
      ty = (e.clientY / window.innerHeight) * 2 - 1;
      if (!raf && !document.hidden) raf = requestAnimationFrame(step);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div ref={rootRef} className={`darbar-scene darbar-scene--${variant}`} aria-hidden="true">
      {/* Back plane: the hall */}
      <div className="darbar-plane darbar-plane--hall">
        <div className="darbar-stage">
          <picture>
            <source media="(orientation: portrait)" srcSet="/images/darbar/darbar-hall-mobile.webp?v=2" type="image/webp" />
            <source srcSet="/images/darbar/darbar-hall-desktop.avif?v=2" type="image/avif" />
            <img
              src="/images/darbar/darbar-hall-desktop.webp?v=2"
              alt=""
              className="darbar-hall-img"
              decoding="async"
              fetchPriority="high"
            />
          </picture>
        </div>
      </div>

      {/* Sunbeams from the upper windows */}
      <div className="darbar-beams">
        <span className="darbar-beam darbar-beam--1" />
        <span className="darbar-beam darbar-beam--2" />
        <span className="darbar-beam darbar-beam--3" />
      </div>

      {/* Mid plane: light on the painted lamps, chandelier and throne */}
      <div className="darbar-plane darbar-plane--glow">
        <div className="darbar-stage">
          <span className="darbar-glow darbar-glow--throne" style={{ left: "50%", top: "57%" }} />
          <span className="darbar-glow darbar-glow--chandelier" style={{ left: "50%", top: "37%" }} />
          <span className="darbar-glow darbar-glow--diya" style={{ left: "28.8%", top: "61%" }} />
          <span className="darbar-glow darbar-glow--diya darbar-glow--late" style={{ left: "71.2%", top: "61%" }} />
          <span className="darbar-glow darbar-glow--small" style={{ left: "45.2%", top: "60.5%" }} />
          <span className="darbar-glow darbar-glow--small darbar-glow--late" style={{ left: "54.8%", top: "60.5%" }} />
          {[
            [48.6, 35.5], [51.3, 36.2], [50, 39.4], [49.2, 38], [50.9, 34.4],
          ].map(([l, t], i) => (
            <span key={i} className="darbar-glint" style={{ left: `${l}%`, top: `${t}%`, animationDelay: `${i * 0.7}s` }} />
          ))}
        </div>
      </div>

      {/* Front plane: the carved teak doors */}
      <div className="darbar-plane darbar-plane--doors">
        <div className="darbar-stage">
          <img src="/images/darbar/darbar-door-left.webp" alt="" className="darbar-door darbar-door--left" loading="lazy" decoding="async" />
          <img src="/images/darbar/darbar-door-right.webp?v=2" alt="" className="darbar-door darbar-door--right" loading="lazy" decoding="async" />
        </div>
      </div>

      <DarbarParticles />
      <div className="darbar-vignette" />

      {/* Entrance: the great doors part to reveal the court */}
      {entering && (
        <div className="darbar-entrance">
          <span className="darbar-entrance-door darbar-entrance-door--left" />
          <span className="darbar-entrance-door darbar-entrance-door--right" />
        </div>
      )}
    </div>
  );
}
