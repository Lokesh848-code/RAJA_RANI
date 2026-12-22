"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Eye, EyeOff, X } from "lucide-react";
import { CornerFlourish } from "@/components/darbar/ornaments";
import { RoyalLogo } from "@/components/site/RoyalLogo";
import { cinzel, dmSans } from "@/components/darbar/fonts";
import { WAKING_TEXT, useServerWaking } from "@/lib/api";
import { getPref } from "@/lib/prefs";
import { CourtStage } from "./CourtStage";
import "./landing.css";

/** The crimson-and-gold panel every signed-out form sits in. */
export function GatePanel({
  title,
  subtitle,
  error,
  notice,
  close,
  children,
}: {
  title: string;
  subtitle: string;
  error?: string;
  notice?: string;
  /** A handler, or a link to follow, for the round close button. */
  close: (() => void) | string;
  children: ReactNode;
}) {
  const waking = useServerWaking();
  const closeProps = { "aria-label": "Close and view the palace", className: "rr-medal rr-gate-close" };
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="court-gate-title" className="rr-gate palace-card-in">
      <RoyalLogo className="rr-gate-logo" />
      {["tl", "tr", "bl", "br"].map((c) => (
        <CornerFlourish key={c} className={`rr-gate-corner rr-gate-corner--${c}`} />
      ))}
      {typeof close === "string" ? (
        <Link href={close} {...closeProps}>
          <X />
        </Link>
      ) : (
        <button type="button" onClick={close} {...closeProps}>
          <X />
        </button>
      )}

      <div className="rr-gate-ring">
        <div className="rr-gate-face">
          <h1 id="court-gate-title" className="rr-gate-title">
            {title}
          </h1>
          <div className="rr-gate-rule" aria-hidden="true">
            <span className="rr-ribbon-gem">◆</span>
          </div>
          <p className="rr-gate-sub">{subtitle}</p>
          {waking && (
            <p className="rr-gate-note" role="status">
              {WAKING_TEXT}
            </p>
          )}
          {error && (
            <div className="rr-gate-error" role="alert">
              <AlertCircle aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}
          {notice && (
            <div className="rr-gate-error rr-gate-error--good" role="status">
              <CheckCircle2 aria-hidden="true" />
              <span>{notice}</span>
            </div>
          )}
          {children}
        </div>
      </div>
    </div>
  );
}

/** One labelled field. Passwords get a show/hide button. */
export function GateField({
  id,
  label,
  aside,
  hint,
  type = "text",
  ...input
}: {
  id: string;
  label: string;
  /** Small link on the right of the label. */
  aside?: ReactNode;
  hint?: string;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  const [shown, setShown] = useState(false);
  const isPassword = type === "password";
  return (
    <div>
      <div className="rr-field-head">
        <label htmlFor={id} className="rr-field-label">
          {label}
        </label>
        {aside}
      </div>
      <div className="rr-field-box">
        <input
          id={id}
          type={isPassword && shown ? "text" : type}
          aria-describedby={hint ? `${id}-hint` : undefined}
          className={`rr-field ${isPassword ? "rr-field--eye" : ""}`}
          {...input}
        />
        {isPassword && (
          <button
            type="button"
            className="rr-field-eye"
            aria-label={shown ? "Hide password" : "Show password"}
            aria-pressed={shown}
            onClick={() => setShown((s) => !s)}
          >
            {shown ? <EyeOff /> : <Eye />}
          </button>
        )}
      </div>
      {hint && (
        <p id={`${id}-hint`} className="rr-field-hint">
          {hint}
        </p>
      )}
    </div>
  );
}

/** Links under a form, between two gold hairlines. */
export function GateLinks({ links }: { links: { href: string; label: string }[] }) {
  return (
    <nav className="rr-ribbon rr-gate-ribbon" aria-label="More">
      {links.map((l, i) => (
        <span key={l.href} className="contents">
          {i > 0 && (
            <span className="rr-ribbon-gem" aria-hidden="true">
              ◆
            </span>
          )}
          <Link href={l.href} className="rr-ribbon-link">
            {l.label}
          </Link>
        </span>
      ))}
    </nav>
  );
}

/** The living courtyard with a form open in front of it (register, recover access). */
export function CourtGatePage({ children }: { children: ReactNode }) {
  const [motion, setMotion] = useState(true);
  useEffect(() => {
    setMotion(getPref("rr-motion") !== "off" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);
  return (
    <div className={`rr-root flex flex-col ${cinzel.variable} ${dmSans.variable}`} data-motion={motion ? "on" : "off"} data-returning="true">
      <CourtStage motion={motion} dim />
      <div className="rr-gate-wrap">{children}</div>
    </div>
  );
}
