"use client";

import { useEffect, useRef } from "react";
import { LAMPS, RAYS, URNS, type Anchor } from "./courtAnchors";

type Kind = "dust" | "ember" | "petal";
interface P {
  kind: Kind;
  x: number; // stage fractions
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  rot: number;
  vr: number;
  hue: number;
  phase: number;
  src?: number;
}

const DUST = 22;
const EMBERS = 18;
const PETALS = 8; // 48 particles in all

/**
 * One light canvas over the courtyard: sunlit dust rising through the throne
 * rays, embers over the urns and braziers, and the odd rose petal tumbling
 * across. Sized to the stage, so emitters stay on their urns and lamps.
 * Stops entirely when motion is off, and pauses while the tab is hidden.
 */
export function CourtParticles({ active }: { active: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    if (!active) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    const portrait = window.matchMedia("(orientation: portrait)");
    const pt = (a: Anchor) => {
      const [x, y] = portrait.matches ? a.p : a.d;
      return [x / 100, y / 100] as const;
    };
    const fireSources = () => [
      ...URNS.map((u) => ({ at: pt(u), spread: 0.012, weight: 2 })),
      ...LAMPS.filter((l) => l.size >= 1).map((l) => ({ at: pt(l), spread: 0.006, weight: 1 })),
    ];

    let w = 0;
    let h = 0;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const r = canvas.getBoundingClientRect();
      w = r.width;
      h = r.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    let sources = fireSources();
    const pickSource = () => {
      const total = sources.reduce((s, x) => s + x.weight, 0);
      let r = Math.random() * total;
      for (let i = 0; i < sources.length; i++) {
        r -= sources[i].weight;
        if (r <= 0) return i;
      }
      return 0;
    };

    const spawn = (kind: Kind, fresh: boolean): P => {
      if (kind === "dust") {
        const [rx, ry] = pt(RAYS);
        return {
          kind,
          x: rx + rnd(-0.17, 0.17),
          y: fresh ? rnd(ry, 0.62) : 0.62,
          vx: rnd(-0.004, 0.004),
          vy: -rnd(0.006, 0.014),
          life: fresh ? rnd(0, 20) : 0,
          max: rnd(18, 30),
          size: rnd(0.8, 2.2),
          rot: 0,
          vr: 0,
          hue: rnd(40, 52),
          phase: rnd(0, 6.28),
        };
      }
      if (kind === "ember") {
        const s = pickSource();
        const src = sources[s];
        return {
          kind,
          src: s,
          x: src.at[0] + rnd(-src.spread, src.spread),
          y: src.at[1],
          vx: rnd(-0.004, 0.004),
          vy: -rnd(0.02, 0.045),
          life: fresh ? rnd(0, 2) : 0,
          max: rnd(1.6, 3.2),
          size: rnd(0.8, 1.8),
          rot: 0,
          vr: 0,
          hue: rnd(22, 42),
          phase: rnd(0, 6.28),
        };
      }
      // Petals drift diagonally across the middle of the court
      const fromLeft = Math.random() < 0.6;
      return {
        kind,
        x: fromLeft ? rnd(-0.08, 0.35) : rnd(0.65, 1.08),
        y: fresh ? rnd(0.2, 0.7) : rnd(0.12, 0.35),
        vx: (fromLeft ? 1 : -1) * rnd(0.012, 0.022),
        vy: rnd(0.012, 0.02),
        life: fresh ? rnd(0, 12) : 0,
        max: rnd(22, 34),
        size: rnd(4, 7),
        rot: rnd(0, 6.28),
        vr: rnd(-1.4, 1.4),
        hue: Math.random() < 0.6 ? 345 : 330,
        phase: rnd(0, 6.28),
      };
    };

    const ps: P[] = [
      ...Array.from({ length: DUST }, () => spawn("dust", true)),
      ...Array.from({ length: EMBERS }, () => spawn("ember", true)),
      ...Array.from({ length: PETALS }, () => spawn("petal", true)),
    ];
    const onOrient = () => {
      sources = fireSources();
      for (let i = 0; i < ps.length; i++) ps[i] = spawn(ps[i].kind, true);
    };
    portrait.addEventListener("change", onOrient);

    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, w, h);
      // Scale speeds by the stage's shorter side so motion feels the same on any screen
      const ar = w / h;

      for (let i = 0; i < ps.length; i++) {
        let p = ps[i];
        p.life += dt;
        if (p.life > p.max || p.y < -0.05 || p.y > 1.05 || p.x < -0.12 || p.x > 1.12) {
          p = ps[i] = spawn(p.kind, false);
        }
        const t = p.life / p.max;
        p.phase += dt;
        if (p.kind === "petal") {
          p.x += (p.vx + Math.sin(p.phase * 1.3) * 0.006) * dt;
          p.y += p.vy * dt * ar * 0.6;
          p.rot += p.vr * dt;
        } else {
          p.x += (p.vx + Math.sin(p.phase * 0.9) * 0.002) * dt;
          p.y += p.vy * dt;
        }

        const px = p.x * w;
        const py = p.y * h;
        const fade = Math.sin(Math.PI * Math.min(1, Math.max(0, t)));

        if (p.kind === "dust") {
          const a = 0.55 * fade * (0.6 + 0.4 * Math.sin(p.phase * 2.1));
          ctx.fillStyle = `hsla(${p.hue}, 90%, 78%, ${a})`;
          ctx.beginPath();
          ctx.arc(px, py, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === "ember") {
          const a = 0.9 * (1 - t) * Math.min(1, t * 6);
          const r = p.size * (1.2 - t * 0.5);
          const g = ctx.createRadialGradient(px, py, 0, px, py, r * 4);
          g.addColorStop(0, `hsla(${p.hue}, 100%, 70%, ${a})`);
          g.addColorStop(1, `hsla(${p.hue}, 100%, 50%, 0)`);
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(px, py, r * 4, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(p.rot);
          ctx.scale(1, 0.55 + 0.35 * Math.abs(Math.sin(p.phase * 1.7))); // tumbling
          ctx.globalAlpha = 0.85 * fade;
          const g = ctx.createLinearGradient(-p.size, 0, p.size, 0);
          g.addColorStop(0, `hsl(${p.hue}, 80%, 82%)`);
          g.addColorStop(0.6, `hsl(${p.hue}, 72%, 52%)`);
          g.addColorStop(1, `hsl(${p.hue}, 70%, 34%)`);
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.62, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
      raf = requestAnimationFrame(frame);
    };

    const start = () => {
      if (raf) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };
    const onVisibility = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", onVisibility);
    if (!document.hidden) start();

    return () => {
      stop();
      ro.disconnect();
      portrait.removeEventListener("change", onOrient);
      document.removeEventListener("visibilitychange", onVisibility);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [active]);

  return <canvas ref={ref} className="rr-particles" aria-hidden="true" />;
}
