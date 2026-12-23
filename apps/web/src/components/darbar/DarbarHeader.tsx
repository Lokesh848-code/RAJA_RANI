"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BookOpen, Check, Copy, LogOut, Settings, Swords, Trophy, UserRound, Users } from "lucide-react";
import type { User } from "@/context/AuthContext";
import { PlayerAvatar } from "@/components/avatar/PlayerAvatar";
import { copyToClipboard } from "@/lib/clipboard";
import { TrumpetIcon, TurbanIcon } from "./ornaments";
import { spawnRipple } from "./RoyalButton";

interface DarbarHeaderProps {
  /** Without a user the header offers Log In / Sign Up instead of the settings. */
  user: User | null;
  onLogout: () => void;
  soundOn: boolean;
  onToggleSound: () => void;
  onChime: (strong?: boolean) => void;
}

const NAV = [
  { href: "/lobby", label: "Play", Icon: Swords },
  { href: "/teams", label: "Teams", Icon: Users },
  { href: "/leaderboard", label: "Leaderboard", Icon: Trophy },
  { href: "/rules", label: "Codex", Icon: BookOpen },
];

/** Ribbon navigation (top-left) and one settings medallion (top-right): profile, sound and leaving. */
export function DarbarHeader({ user, onLogout, soundOn, onToggleSound, onChime }: DarbarHeaderProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const popRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  // Close the settings card on outside click or Escape
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!popRef.current?.contains(t) && !btnRef.current?.contains(t)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const copyCode = async () => {
    if (user && (await copyToClipboard(user.playerCode))) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <header className="darbar-header">
      <nav className="darbar-nav" aria-label="Main">
        {NAV.filter((n) => user || n.href === "/leaderboard" || n.href === "/rules").map(({ href, label, Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              className={`darbar-nav-link ${active ? "is-active" : ""}`}
              aria-current={active ? "page" : undefined}
              onPointerEnter={() => onChime()}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
              <span className="darbar-nav-label">{label}</span>
            </Link>
          );
        })}
      </nav>

      {!user ? (
        <div className="darbar-medallions">
          <Link href="/login" className="darbar-nav-link">
            <span>Log In</span>
          </Link>
          <Link href="/register" className="darbar-nav-link is-active">
            <span>Sign Up</span>
          </Link>
        </div>
      ) : (
      <div className="darbar-medallions">
        <button
          ref={btnRef}
          type="button"
          className={`darbar-medallion ${open || pathname === "/profile" ? "is-on" : ""}`}
          aria-label="Settings"
          title="Settings"
          aria-haspopup="dialog"
          aria-expanded={open}
          onPointerDown={spawnRipple}
          onClick={() => {
            onChime(true);
            setOpen((o) => !o);
          }}
        >
          <Settings className="w-6 h-6" aria-hidden="true" />
        </button>

        {open && (
          <div ref={popRef} className="darbar-profile-card" role="dialog" aria-label="Settings">
            <div className="darbar-profile-who">
              <PlayerAvatar avatar={user.avatar} username={user.username} className="darbar-profile-avatar" />
              <div>
                <p className="darbar-profile-name">{user.username}</p>
                <button type="button" className="darbar-seal" onClick={copyCode} aria-label={`Copy player code ${user.playerCode}`}>
                  <span className="darbar-seal-code">{user.playerCode}</span>
                  {copied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                </button>
              </div>
            </div>
            <span className="sr-only" aria-live="polite">
              {copied ? "Player code copied" : ""}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={soundOn}
              aria-label="Sound"
              className="darbar-profile-link darbar-profile-sound"
              onClick={onToggleSound}
            >
              <TrumpetIcon className="w-5 h-5" muted={!soundOn} />
              <span>Sound</span>
              <span className="darbar-profile-state">{soundOn ? "On" : "Off"}</span>
              <span className="darbar-switch" aria-hidden="true" />
            </button>
            <div className="darbar-profile-links">
              <Link href="/profile" className="darbar-profile-link" onClick={() => setOpen(false)}>
                <UserRound className="w-4 h-4" aria-hidden="true" /> My profile
              </Link>
              <Link href="/profile#portrait" className="darbar-profile-link" onClick={() => setOpen(false)}>
                <TurbanIcon className="w-4 h-4" /> Portrait
              </Link>
              <Link href="/leaderboard" className="darbar-profile-link" onClick={() => setOpen(false)}>
                <Trophy className="w-4 h-4" aria-hidden="true" /> Leaderboard
              </Link>
              <Link href="/teams" className="darbar-profile-link" onClick={() => setOpen(false)}>
                <Users className="w-4 h-4" aria-hidden="true" /> Teams
              </Link>
            </div>
            <button type="button" className="darbar-profile-logout" onClick={onLogout}>
              <LogOut className="w-4 h-4" aria-hidden="true" /> Leave the Palace
            </button>
          </div>
        )}
      </div>
      )}
    </header>
  );
}
