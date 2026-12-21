"use client";

import type { ReactNode } from "react";
import { useAuth } from "@/context/AuthContext";
import { DarbarShell } from "@/components/darbar/DarbarShell";
import { RoyalCard } from "@/components/darbar/RoyalCard";
import { RoyalCrest } from "@/components/darbar/RoyalCrest";
import { useDarbarSound } from "@/components/darbar/useDarbarSound";
import "./site.css";

/** A full page with one message: lost pages and unexpected errors. */
export function CourtMessage({ title, ribbon, heading, children }: { title: string; ribbon: string; heading: string; children: ReactNode }) {
  const { user, logout } = useAuth();
  const sound = useDarbarSound();
  return (
    <DarbarShell user={user} onLogout={logout} sound={sound}>
      <RoyalCrest compact title={title} ribbon={ribbon} subline="" />
      <div className="darbar-page court-message">
        <RoyalCard index={1} title={heading} headingId="court-message-heading">
          {children}
        </RoyalCard>
      </div>
    </DarbarShell>
  );
}
