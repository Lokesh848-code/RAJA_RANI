"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { callServer } from "@/lib/api";
import { Volume2, VolumeX, Sparkles, Compass } from "lucide-react";
import { CourtStage } from "@/components/landing/CourtStage";
import { RoyalEnterButton } from "@/components/landing/RoyalEnterButton";
import { useCourtAudio } from "@/components/landing/useCourtAudio";
import { cinzel, dmSans } from "@/components/darbar/fonts";
import { GateField, GateLinks, GatePanel } from "@/components/landing/CourtGate";
import { getPref, setPref } from "@/lib/prefs";
import "@/components/landing/landing.css";

const ZOOM_MS = 650;

// Runs before first paint: returning players get a faster entrance.
const RETURNING_SCRIPT = `try{if(/(^|; )rr-visited=1/.test(document.cookie))document.currentScript.parentElement.setAttribute("data-returning","true")}catch(e){}`;

/**
 * The home page: the living palace courtyard with the "Enter the Court"
 * button. Entering zooms toward the throne behind crimson curtains, then goes
 * to the lobby (signed in) or opens the sign-in form (guests). /login renders
 * this with the form already open. There is no site header here.
 */
export function PalaceLogin({ startOpen = false }: { startOpen?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  const [zooming, setZooming] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [motionPref, setMotionPref] = useState(true);
  const [explore, setExplore] = useState(false);
  const audio = useCourtAudio();
  const zoomTimer = useRef<number>(undefined);
  const motion = motionPref && !reduced;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const { user, loading, login } = useAuth();
  const router = useRouter();

  // Already signed in: go straight to the lobby (unless the enter animation is taking them there).
  useEffect(() => {
    if (!loading && user && !zooming) router.replace("/lobby");
  }, [loading, user, router, zooming]);

  // Reduced-motion preference, the saved motion toggle, and remembering the visit
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    if (getPref("rr-motion") === "off") setMotionPref(false);
    setPref("rr-visited", "1");
    return () => {
      mq.removeEventListener("change", sync);
      window.clearTimeout(zoomTimer.current);
    };
  }, []);

  const toggleMotion = () => {
    setMotionPref((m) => {
      setPref("rr-motion", m ? "off" : "on");
      return !m;
    });
  };

  const enterCourt = () => {
    if (zooming) return;
    audio.chime(true);
    setExplore(false);
    const go = () => {
      if (user) {
        router.push("/lobby");
      } else {
        setOpen(true);
        setZooming(false);
      }
    };
    if (!motion) return go();
    setZooming(true);
    if (user) router.prefetch("/lobby");
    zoomTimer.current = window.setTimeout(go, ZOOM_MS);
  };

  // Escape closes the form and returns to the full palace view.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      const res = await callServer("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Login failed");
      }

      login(data.user);
      router.push("/lobby");
    } catch (err: any) {
      setError(err.message || "Failed to log in");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className={`rr-root flex flex-col ${cinzel.variable} ${dmSans.variable}`}
      data-motion={motion ? "on" : "off"}
      suppressHydrationWarning
    >
      <script dangerouslySetInnerHTML={{ __html: RETURNING_SCRIPT }} />
      <CourtStage motion={motion} dim={open} zooming={zooming} showHotspots={explore && !open} />
      <div className="rr-intro" aria-hidden="true" />

      {/* Floating utility medallions */}
      <div className="rr-utils">
        {!open && (
          <button
            type="button"
            className="rr-medal"
            aria-pressed={explore}
            aria-label={explore ? "Hide the court guide" : "Explore the court hierarchy"}
            title={explore ? "Hide the court guide" : "Explore the court hierarchy"}
            onClick={() => setExplore((e) => !e)}
          >
            <Compass />
          </button>
        )}
        <button
          type="button"
          className="rr-medal"
          aria-pressed={motionPref && !reduced}
          aria-label={reduced ? "Motion is reduced by your system settings" : motionPref ? "Pause court motion" : "Play court motion"}
          title={reduced ? "Motion is reduced by your system settings" : motionPref ? "Pause court motion" : "Play court motion"}
          onClick={toggleMotion}
          disabled={reduced}
        >
          <Sparkles />
        </button>
        <button
          type="button"
          className="rr-medal"
          aria-pressed={audio.enabled}
          aria-label={audio.enabled ? "Mute court sounds" : "Play court sounds"}
          title={audio.enabled ? "Mute court sounds" : "Play court sounds"}
          onClick={audio.toggle}
        >
          {audio.enabled ? <Volume2 /> : <VolumeX />}
        </button>
      </div>

      {!open && (
        <div className="rr-hero">
          <h1 className="sr-only">Raja Rani: Kingdom Royal Hierarchy</h1>
          <RoyalEnterButton onEnter={enterCourt} onHover={() => audio.chime(false)} disabled={zooming} />
          <nav className="rr-ribbon" aria-label="More">
            <Link href="/register" className="rr-ribbon-link">
              Create an Account
            </Link>
            <span className="rr-ribbon-gem" aria-hidden="true">
              ◆
            </span>
            <Link href="/how-to-play" className="rr-ribbon-link">
              How to Play
            </Link>
          </nav>
        </div>
      )}

      {open && (
        <div className="rr-gate-wrap" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
          <GatePanel
            title="Court Entrance"
            subtitle="Sign in to take your seat in the royal match"
            error={error}
            close={() => setOpen(false)}
          >
            <form onSubmit={handleSubmit} className="rr-gate-form">
              <GateField
                id="court-email"
                label="Email Address"
                type="email"
                required
                autoFocus
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
              <GateField
                id="court-password"
                label="Password"
                type="password"
                aside={
                  <Link href="/forgot-password" className="rr-field-link">
                    Forgot?
                  </Link>
                }
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
              <RoyalEnterButton
                type="submit"
                block
                label={submitting ? "Entering..." : "Enter Match Room"}
                onHover={() => audio.chime(false)}
                disabled={submitting}
              />
            </form>
            <p className="rr-gate-note">Don&apos;t have a title yet?</p>
            <GateLinks
              links={[
                { href: "/register", label: "Create an Account" },
                { href: "/how-to-play", label: "How to Play" },
              ]}
            />
          </GatePanel>
        </div>
      )}
    </div>
  );
}
