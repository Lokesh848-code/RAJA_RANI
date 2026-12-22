"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import type { User } from "@/context/AuthContext";
import { WAKING_TEXT, useServerWaking } from "@/lib/api";
import { DarbarScene } from "./DarbarScene";
import { DarbarHeader } from "./DarbarHeader";
import { MandalaRing } from "./ornaments";
import { darbarFontVars } from "./fonts";
import type { useDarbarSound } from "./useDarbarSound";
import "./darbar.css";

interface DarbarShellProps {
  user: User | null;
  onLogout: () => void;
  sound: ReturnType<typeof useDarbarSound>;
  /** Show the door-parting entrance (the lobby only). */
  entrance?: boolean;
  /** "page" darkens the hall a little more so dense content stays readable. */
  variant?: "hall" | "page";
  children: ReactNode;
}

/** The Royal Darbar frame shared by the lobby and inner pages: fonts, palace scene and header. */
export function DarbarShell({ user, onLogout, sound, entrance = false, variant = "page", children }: DarbarShellProps) {
  return (
    <div className={`darbar darbar--${variant} ${darbarFontVars}`}>
      <DarbarScene entrance={entrance} variant={variant} />
      <DarbarHeader
        user={user}
        onLogout={onLogout}
        soundOn={sound.enabled}
        onToggleSound={sound.toggle}
        onChime={sound.chime}
      />
      <main className="darbar-main">{children}</main>
      <footer className="darbar-footer">
        <span aria-hidden="true">◆</span>
        <p>Raja Rani Online</p>
        <nav aria-label="Footer">
          <Link href="/rules">Rules</Link>
          <Link href="/cookies">Cookies</Link>
        </nav>
      </footer>
    </div>
  );
}

/** Full-screen Darbar loading state. */
export function DarbarLoading({ text = "Opening the palace doors…" }: { text?: string }) {
  const waking = useServerWaking();
  return (
    <div className={`darbar darbar--loading ${darbarFontVars}`}>
      <MandalaRing className="darbar-loader" />
      <p className="darbar-loader-text" role="status">
        {waking ? WAKING_TEXT : text}
      </p>
    </div>
  );
}
