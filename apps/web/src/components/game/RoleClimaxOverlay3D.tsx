"use client";

import { useEffect } from "react";
import { sounds } from "@/lib/soundEffects";
import { framedAvatar } from "@/components/avatar/PlayerAvatar";
import { RoyalCrown } from "@/components/darbar/ornaments";
import "./moments.css";

export type ClimaxType = "CROWN_DESCEND" | "THIEF_CAPTURED" | null;

interface RoleClimaxOverlay3DProps {
  climaxType: ClimaxType;
  /** The portrait the moment is about. */
  avatar?: string;
  message?: string;
  onClose: () => void;
}

const SHOWN_MS = 3200;

/** The two big moments: a crown lowered onto the Raja, and the Chor behind bars. */
export function RoleClimaxOverlay3D({ climaxType, avatar, message, onClose }: RoleClimaxOverlay3DProps) {
  useEffect(() => {
    if (!climaxType) return;
    if (climaxType === "CROWN_DESCEND") sounds.playRoyalFanfare();
    else sounds.playHandcuffsSnap();
    const timer = setTimeout(onClose, SHOWN_MS);
    return () => clearTimeout(timer);
  }, [climaxType, onClose]);

  if (!climaxType) return null;
  const crowned = climaxType === "CROWN_DESCEND";

  return (
    <div className={`moment ${crowned ? "moment--crown" : "moment--arrest"}`} onClick={onClose} role="status">
      <div className="moment-rays" aria-hidden="true" />
      <div className="moment-portrait">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={avatar ? framedAvatar(avatar) : "/images/court-thief.webp"} alt="" />
        {crowned ? <RoyalCrown className="moment-crown" /> : <span className="moment-bars" aria-hidden="true" />}
      </div>
      <h2>{crowned ? "All hail the Raja" : "Captured"}</h2>
      <p>{message}</p>
    </div>
  );
}
