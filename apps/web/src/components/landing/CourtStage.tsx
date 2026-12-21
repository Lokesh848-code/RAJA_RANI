"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { DEFAULT_ROLE_CONFIGS } from "@raja-rani/shared";
import { seeded } from "@/components/PalaceAmbience";
import { CourtParticles } from "./CourtParticles";
import {
  DOMES,
  FLAGS,
  HOTSPOTS,
  LAMPS,
  PLAQUE,
  RAYS,
  THIEF,
  URNS,
  at,
} from "./courtAnchors";

const rand = seeded(2026);
// Organic, staggered lamp flicker (1.4 s to 2.8 s), fixed so server and client agree
const FLICKER = LAMPS.map(() => ({
  dur: `${(1.4 + rand() * 1.4).toFixed(2)}s`,
  delay: `${(-rand() * 2.8).toFixed(2)}s`,
}));
const SMOKE_PUFFS = [0, 1, 2, 3];

interface CourtStageProps {
  /** Living motion (parallax, particles, smoke, sweeps). Off for reduced motion or the motion toggle. */
  motion: boolean;
  dim?: boolean;
  /** Plays the 0.65 s zoom toward the throne. */
  zooming?: boolean;
  showHotspots?: boolean;
  /**
   * Optional looping video to use instead of the still artwork, e.g.
   * { src: "/video/court.mp4", poster: "/images/login-bg-desktop.webp" }.
   * It fills the same 16:9 stage, so every anchored effect stays aligned.
   */
  video?: { src: string; poster: string };
}

/**
 * The courtyard: an aspect-locked stage (16:9, or 9:16 on portrait screens)
 * that covers the viewport while keeping the throne at a fixed height. All
 * effects are positioned in stage percentages, so each one stays on its object
 * in the artwork on any screen.
 */
export function CourtStage({
  motion,
  dim = false,
  zooming = false,
  showHotspots = false,
  video,
}: CourtStageProps) {
  const worldRef = useRef<HTMLDivElement>(null);
  const [openSpot, setOpenSpot] = useState<string | null>(null);
  const [touch, setTouch] = useState(false);

  // Spring-smoothed pointer parallax (desktop pointers only)
  useEffect(() => {
    // Parallax values go on the page root, so the floating controls can share them
    const el =
      (worldRef.current?.closest(".rr-root") as HTMLElement | null) ??
      worldRef.current;
    if (!el) return;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    setTouch(!fine.matches);
    if (!motion || !fine.matches) {
      el.style.setProperty("--mx", "0");
      el.style.setProperty("--my", "0");
      return;
    }
    const target = { x: 0, y: 0 };
    const pos = { x: 0, y: 0 };
    const vel = { x: 0, y: 0 };
    let raf = 0;
    const onMove = (e: PointerEvent) => {
      target.x = (e.clientX / window.innerWidth) * 2 - 1;
      target.y = (e.clientY / window.innerHeight) * 2 - 1;
      if (!raf) raf = requestAnimationFrame(step);
    };
    const onLeave = () => {
      target.x = 0;
      target.y = 0;
      if (!raf) raf = requestAnimationFrame(step);
    };
    const step = () => {
      // critically-damped-ish spring
      for (const k of ["x", "y"] as const) {
        vel[k] += (target[k] - pos[k]) * 0.06;
        vel[k] *= 0.78;
        pos[k] += vel[k];
      }
      el.style.setProperty("--mx", pos.x.toFixed(4));
      el.style.setProperty("--my", pos.y.toFixed(4));
      const settled =
        Math.abs(target.x - pos.x) < 0.001 &&
        Math.abs(target.y - pos.y) < 0.001 &&
        Math.abs(vel.x) + Math.abs(vel.y) < 0.001;
      raf = settled || document.hidden ? 0 : requestAnimationFrame(step);
    };
    window.addEventListener("pointermove", onMove);
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, [motion]);

  // Close an open hotspot card on Escape or when hotspots are hidden
  useEffect(() => {
    if (!showHotspots) setOpenSpot(null);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenSpot(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showHotspots]);

  return (
    <div
      ref={worldRef}
      className={`rr-world ${zooming ? "is-zooming" : ""} ${dim ? "is-dim" : ""} ${touch && motion ? "is-touch" : ""}`}
      data-motion={motion ? "on" : "off"}
    >
      <div className="rr-settle">
        <div className="rr-breathe">
          {/* Court layer: the artwork and everything attached to its objects (±6 px parallax) */}
          <div className="rr-stage rr-par-court">
            {video ? (
              <video
                className="rr-media"
                autoPlay
                loop
                muted
                playsInline
                poster={video.poster}
                aria-hidden="true"
              >
                <source src={video.src} />
              </video>
            ) : (
              <picture>
                <source
                  media="(orientation: portrait)"
                  srcSet="/images/login-bg-mobile.webp"
                />
                <img
                  className="rr-media"
                  src="/images/login-bg-desktop.webp"
                  alt="The Raja Rani royal courtyard: the Raja and Rani on their throne, with the court arranged on the steps below"
                  fetchPriority="high"
                />
              </picture>
            )}

            {/* The Chor, creeping through the court with his loot */}
            {!video && (
              <img
                className="rr-at rr-thief"
                style={at(THIEF)}
                src="/images/court-thief.webp"
                alt="A masked thief sneaking through the court with a sack of loot"
                width={296}
                height={440}
              />
            )}

            {/* Sunset haze drifting behind the chhatri domes */}
            <div className="rr-haze" aria-hidden="true" />
            {DOMES.map((d, i) => (
              <span
                key={i}
                className="rr-at rr-dome-glow"
                style={at(d)}
                aria-hidden="true"
              />
            ))}

            {/* Title plaque glint */}
            <span
              className="rr-plaque-glint"
              aria-hidden="true"
              style={
                {
                  "--l": `${PLAQUE.d[0]}%`,
                  "--t": `${PLAQUE.d[1]}%`,
                  "--w": `${PLAQUE.d[2]}%`,
                  "--h": `${PLAQUE.d[3]}%`,
                  "--pl": `${PLAQUE.p[0]}%`,
                  "--pt": `${PLAQUE.p[1]}%`,
                  "--pw": `${PLAQUE.p[2]}%`,
                  "--ph": `${PLAQUE.p[3]}%`,
                } as CSSProperties
              }
            />

            {/* Lamps and braziers */}
            {LAMPS.map((l, i) => (
              <span
                key={i}
                className="rr-at rr-lamp"
                aria-hidden="true"
                style={
                  {
                    ...at(l),
                    "--s": l.size,
                    animationDuration: FLICKER[i].dur,
                    animationDelay: FLICKER[i].delay,
                  } as CSSProperties
                }
              />
            ))}

            {/* Incense smoke over both urns */}
            {URNS.map((u, i) => (
              <span
                key={i}
                className="rr-at rr-smoke"
                style={at(u)}
                aria-hidden="true"
              >
                {SMOKE_PUFFS.map((k) => (
                  <span
                    key={k}
                    className="rr-puff"
                    style={
                      {
                        animationDelay: `${-(k * 2.1 + i * 1.1).toFixed(1)}s`,
                      } as CSSProperties
                    }
                  />
                ))}
              </span>
            ))}

            {/* A slow glint passing over the banners */}
            {FLAGS.map((f, i) => (
              <span
                key={i}
                className="rr-at rr-flag"
                style={{ ...at(f), animationDelay: `${i * 1.7}s` }}
                aria-hidden="true"
              />
            ))}
          </div>

          {/* Light layers: god-rays (screened onto the court) and particles, ±12 px parallax */}
          <div className="rr-stage rr-par-fx rr-light" aria-hidden="true">
            <span className="rr-at rr-rays" style={at(RAYS)}>
              <span className="rr-rays-cone" />
              <span className="rr-rays-cone rr-rays-cone--b" />
            </span>
          </div>
          <div className="rr-stage rr-par-fx" aria-hidden="true">
            <CourtParticles active={motion} />
          </div>

          {showHotspots && (
            <div className="rr-stage rr-par-court rr-spots">
              {/* Courtyard role inspection, above the light so the cards stay crisp */}
              {HOTSPOTS.map((h) => {
                const isOpen = openSpot === h.id;
                const below = h.at.d[1] < 40;
                return (
                  <div key={h.id} className="rr-at rr-spot" style={at(h.at)}>
                    <button
                      type="button"
                      className="rr-spot-ring"
                      aria-expanded={isOpen}
                      aria-controls={`spot-${h.id}`}
                      aria-label={`${h.title}: ${h.roles.map((r) => DEFAULT_ROLE_CONFIGS[r].name).join(" and ")}`}
                      onClick={() => setOpenSpot(isOpen ? null : h.id)}
                      onMouseEnter={() => setOpenSpot(h.id)}
                      onMouseLeave={() =>
                        setOpenSpot((s) => (s === h.id ? null : s))
                      }
                      onFocus={() => setOpenSpot(h.id)}
                      onBlur={() => setOpenSpot((s) => (s === h.id ? null : s))}
                    />
                    <div
                      id={`spot-${h.id}`}
                      role="tooltip"
                      className={`rr-spot-card ${below ? "is-below" : ""} ${h.edge ? "is-edge" : ""} ${isOpen ? "is-open" : ""}`}
                    >
                      <p className="rr-spot-title">{h.title}</p>
                      <ul className="rr-spot-roles">
                        {h.roles.map((r) => (
                          <li key={r}>
                            <span>{DEFAULT_ROLE_CONFIGS[r].name}</span>
                            <strong>
                              {DEFAULT_ROLE_CONFIGS[r].points.toLocaleString(
                                "en-IN",
                              )}
                            </strong>
                          </li>
                        ))}
                      </ul>
                      <p className="rr-spot-text">{h.text}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="rr-vignette" aria-hidden="true" />
      <div className="rr-flash" aria-hidden="true" />
      <div className="rr-curtain rr-curtain--l" aria-hidden="true" />
      <div className="rr-curtain rr-curtain--r" aria-hidden="true" />
    </div>
  );
}
