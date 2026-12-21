"use client";

import { useEffect, useRef } from "react";

/**
 * Golden dust motes and lamp embers drawn on one canvas.
 * Capped at ~44 particles, paused while the tab is hidden,
 * and not started at all for people who prefer reduced motion.
 */

// Lamp positions as fractions of the 16:9 palace artwork
const LAMPS = [
  { x: 0.288, y: 0.61 },
  { x: 0.712, y: 0.61 },
];
const ART_RATIO = 16 / 9;
const MOTES = 30;
const EMBERS = 14;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  max: number;
  ember: boolean;
  phase: number;
}

export function DarbarParticles() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let w = 0;
    let h = 0;
    let dpr = 1;
    // Where the cover-fitted artwork sits, so embers rise from the painted lamps
    let art = { x: 0, y: 0, w: 0, h: 0 };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const aw = Math.max(w, h * ART_RATIO);
      const ah = aw / ART_RATIO;
      art = { x: (w - aw) / 2, y: (h - ah) / 2, w: aw, h: ah };
    };

    const spawn = (p: Partial<Particle> = {}, ember = false): Particle => {
      if (ember) {
        const lamp = LAMPS[Math.random() < 0.5 ? 0 : 1];
        return {
          x: art.x + lamp.x * art.w + (Math.random() - 0.5) * 18,
          y: art.y + lamp.y * art.h,
          vx: (Math.random() - 0.5) * 0.25,
          vy: -(0.35 + Math.random() * 0.5),
          r: 0.8 + Math.random() * 1.4,
          life: 0,
          max: 90 + Math.random() * 110,
          ember: true,
          phase: Math.random() * Math.PI * 2,
          ...p,
        };
      }
      return {
        x: Math.random() * w,
        y: h + Math.random() * 40,
        vx: (Math.random() - 0.5) * 0.15,
        vy: -(0.12 + Math.random() * 0.28),
        r: 0.8 + Math.random() * 1.8,
        life: 0,
        max: 600 + Math.random() * 600,
        ember: false,
        phase: Math.random() * Math.PI * 2,
        ...p,
      };
    };

    resize();
    const particles: Particle[] = [
      ...Array.from({ length: MOTES }, () => {
        const m = spawn();
        m.y = Math.random() * h; // start scattered, not all at the bottom
        m.life = Math.random() * m.max;
        return m;
      }),
      ...Array.from({ length: EMBERS }, () => {
        const e = spawn({}, true);
        e.life = Math.random() * e.max;
        return e;
      }),
    ];

    let raf = 0;
    let running = true;
    const tick = () => {
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < particles.length; i++) {
        let p = particles[i];
        p.life += 1;
        p.phase += p.ember ? 0.25 : 0.02;
        p.x += p.vx + Math.sin(p.phase) * (p.ember ? 0.25 : 0.12);
        p.y += p.vy;
        if (p.life > p.max || p.y < -20) {
          p = particles[i] = spawn({}, p.ember);
        }
        const t = p.life / p.max;
        const fade = Math.min(1, t * 6) * (1 - t);
        const flicker = p.ember ? 0.6 + 0.4 * Math.sin(p.phase * 3) : 0.75 + 0.25 * Math.sin(p.phase);
        const a = fade * flicker * (p.ember ? 0.9 : 0.55);
        const glow = p.r * (p.ember ? 4 : 3.2);
        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, glow);
        grad.addColorStop(0, p.ember ? `rgba(255,190,90,${a})` : `rgba(255,236,170,${a})`);
        grad.addColorStop(0.35, p.ember ? `rgba(255,120,40,${a * 0.5})` : `rgba(246,215,123,${a * 0.35})`);
        grad.addColorStop(1, "rgba(255,140,40,0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, glow, 0, Math.PI * 2);
        ctx.fill();
      }
      if (running) raf = requestAnimationFrame(tick);
    };

    const onVisibility = () => {
      if (document.hidden) {
        running = false;
        cancelAnimationFrame(raf);
      } else if (!running) {
        running = true;
        raf = requestAnimationFrame(tick);
      }
    };

    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", onVisibility);
    raf = requestAnimationFrame(tick);
    return () => {
      running = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return <canvas ref={canvasRef} className="darbar-particles" aria-hidden="true" />;
}
