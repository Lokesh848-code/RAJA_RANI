"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Courtyard sound, synthesized with WebAudio (no audio files):
 *  - a soft temple-bell chime for the Enter button,
 *  - a quiet ambient bed: a tanpura drone plucking Pa-Sa-Sa-Sa, and a breath of wind.
 * Muted by default; the browser only allows sound after the player turns it on.
 */
export function useCourtAudio() {
  const [enabled, setEnabled] = useState(false);
  const ctxRef = useRef<AudioContext | null>(null);
  const masterRef = useRef<GainNode | null>(null);
  const stopAmbient = useRef<(() => void) | null>(null);

  const ensure = () => {
    if (!ctxRef.current) {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      if (!Ctx) return null;
      const ctx: AudioContext = new Ctx();
      const master = ctx.createGain();
      master.gain.value = 0;
      master.connect(ctx.destination);
      ctxRef.current = ctx;
      masterRef.current = master;
    }
    return ctxRef.current;
  };

  const startAmbient = (ctx: AudioContext, out: AudioNode) => {
    const bed = ctx.createGain();
    bed.gain.value = 0.55;
    bed.connect(out);

    // Wind: looping noise through a slowly wandering band-pass
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const wind = ctx.createBufferSource();
    wind.buffer = noise;
    wind.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 420;
    band.Q.value = 0.7;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.018;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 180;
    lfo.connect(lfoDepth).connect(band.frequency);
    wind.connect(band).connect(windGain).connect(bed);
    wind.start();
    lfo.start();

    // Drone: Sa and Pa held very softly underneath the plucks
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.012;
    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = "lowpass";
    droneFilter.frequency.value = 700;
    droneFilter.connect(droneGain).connect(bed);
    const drones = [130.81, 196].map((f) => {
      const o = ctx.createOscillator();
      o.type = "triangle";
      o.frequency.value = f;
      o.connect(droneFilter);
      o.start();
      return o;
    });

    // Tanpura plucks: Pa, Sa', Sa', Sa, one every 1.3 s
    const pattern = [196, 261.63, 261.63, 130.81];
    let step = 0;
    const pluck = () => {
      const t = ctx.currentTime;
      const o = ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.value = pattern[step++ % pattern.length];
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.setValueAtTime(2400, t);
      f.frequency.exponentialRampToValueAtTime(500, t + 1.6);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.03, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
      o.connect(f).connect(g).connect(bed);
      o.start(t);
      o.stop(t + 2.5);
    };
    pluck();
    const timer = window.setInterval(pluck, 1300);

    return () => {
      window.clearInterval(timer);
      try {
        wind.stop();
        lfo.stop();
        drones.forEach((o) => o.stop());
      } catch {
        /* already stopped */
      }
      bed.disconnect();
    };
  };

  const toggle = useCallback(() => {
    const ctx = ensure();
    if (!ctx || !masterRef.current) return;
    const master = masterRef.current;
    const t = ctx.currentTime;
    if (!enabled) {
      ctx.resume();
      master.gain.cancelScheduledValues(t);
      master.gain.setValueAtTime(master.gain.value, t);
      master.gain.linearRampToValueAtTime(1, t + 1.2);
      stopAmbient.current ??= startAmbient(ctx, master);
      setEnabled(true);
    } else {
      master.gain.cancelScheduledValues(t);
      master.gain.setValueAtTime(master.gain.value, t);
      master.gain.linearRampToValueAtTime(0, t + 0.4);
      window.setTimeout(() => {
        stopAmbient.current?.();
        stopAmbient.current = null;
        ctx.suspend();
      }, 450);
      setEnabled(false);
    }
  }, [enabled]);

  /** A soft temple bell; `strong` for the click, quieter for hover. */
  const chime = useCallback(
    (strong = false) => {
      const ctx = ctxRef.current;
      if (!enabled || !ctx || !masterRef.current) return;
      const t = ctx.currentTime;
      const level = strong ? 0.07 : 0.03;
      [
        [1318.5, 1],
        [1975.5, 0.45],
        [2637, 0.25],
      ].forEach(([f, k]) => {
        const o = ctx.createOscillator();
        o.type = "sine";
        o.frequency.value = f;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(level * k, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + (strong ? 2.2 : 1.2));
        o.connect(g).connect(masterRef.current!);
        o.start(t);
        o.stop(t + 2.3);
      });
    },
    [enabled]
  );

  useEffect(
    () => () => {
      stopAmbient.current?.();
      ctxRef.current?.close();
    },
    []
  );

  return { enabled, toggle, chime };
}
