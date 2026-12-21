"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getPref, setPref } from "@/lib/prefs";

/**
 * Optional ambient sound for the Darbar: soft bell chimes on hover and click.
 * Muted by default; the choice is remembered (see lib/prefs).
 */
export function useDarbarSound() {
  const [enabled, setEnabled] = useState(false);
  const ctxRef = useRef<AudioContext | null>(null);
  const lastChime = useRef(0);

  useEffect(() => {
    setEnabled(getPref("rr-sound") === "on");
  }, []);

  const toggle = useCallback(() => {
    setEnabled((on) => {
      const next = !on;
      setPref("rr-sound", next ? "on" : "off");
      return next;
    });
  }, []);

  /** A short temple-bell chime. `strong` is used for clicks. */
  const chime = useCallback(
    (strong = false) => {
      if (!enabled || typeof window === "undefined") return;
      const now = performance.now();
      if (!strong && now - lastChime.current < 120) return; // no machine-gun hovers
      lastChime.current = now;
      try {
        const Ctx = window.AudioContext || (window as any).webkitAudioContext;
        if (!Ctx) return;
        const ctx = (ctxRef.current ??= new Ctx());
        if (ctx.state === "suspended") ctx.resume();
        const t = ctx.currentTime;
        const master = ctx.createGain();
        master.gain.setValueAtTime(0.0001, t);
        master.gain.exponentialRampToValueAtTime(strong ? 0.07 : 0.035, t + 0.01);
        master.gain.exponentialRampToValueAtTime(0.0001, t + (strong ? 1.1 : 0.6));
        master.connect(ctx.destination);
        // Bell partials
        for (const [freq, level] of [
          [strong ? 988 : 1319, 1],
          [strong ? 1976 : 2637, 0.35],
          [strong ? 2794 : 3520, 0.15],
        ] as const) {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = "sine";
          osc.frequency.value = freq;
          g.gain.value = level;
          osc.connect(g).connect(master);
          osc.start(t);
          osc.stop(t + 1.2);
        }
      } catch {
        /* audio is decorative only */
      }
    },
    [enabled]
  );

  return { enabled, toggle, chime };
}
