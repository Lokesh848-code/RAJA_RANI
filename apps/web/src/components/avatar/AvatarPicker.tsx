"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { AVATAR_SETS, avatarName } from "@raja-rani/shared";
import { useAuth } from "@/context/AuthContext";
import { framedAvatar } from "./PlayerAvatar";
import "./avatar.css";

/** Seven families of five portraits. Choosing one saves it to the player's profile at once. */
export function AvatarPicker({ onSaved }: { onSaved?: () => void }) {
  const { user, refreshProfile } = useAuth();
  const [group, setGroup] = useState(() => {
    const own = AVATAR_SETS.find((s) => s.faces.some((f) => f.id === user?.avatar));
    return (own ?? AVATAR_SETS[0]).group;
  });
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState("");
  if (!user) return null;

  const set = AVATAR_SETS.find((s) => s.group === group)!;
  const worn = avatarName(user.avatar);

  const choose = async (id: string) => {
    if (saving || id === user.avatar) return;
    setSaving(id);
    setError("");
    try {
      const res = await fetch("/api/players/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ avatar: id }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error);
      await refreshProfile();
      onSaved?.();
    } catch {
      setError("Your portrait could not be saved. Please try again.");
    } finally {
      setSaving(null);
    }
  };

  return (
    <div className="avatar-picker">
      <div className="avatar-tabs" role="group" aria-label="Portrait families">
        {AVATAR_SETS.map((s) => (
          <button key={s.group} type="button" aria-pressed={s.group === group} onClick={() => setGroup(s.group)}>
            {s.label}
          </button>
        ))}
      </div>
      <ul className="avatar-grid" aria-label={`${set.label} portraits`}>
        {set.faces.map((f) => {
          const on = f.id === user.avatar;
          return (
            <li key={f.id}>
              <button
                type="button"
                className={`avatar-choice ${on ? "is-on" : ""} ${saving === f.id ? "is-saving" : ""}`}
                aria-pressed={on}
                disabled={!!saving}
                onClick={() => choose(f.id)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={framedAvatar(f.id)} alt="" draggable={false} />
                <span>{f.name}</span>
                {on && (
                  <i>
                    <Check aria-hidden="true" />
                  </i>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      <p className={`avatar-status ${error ? "is-error" : ""}`} role="status">
        {error || (worn ? `You appear as the ${worn}. It is only a face: it never hints at your chit.` : "Choose a face to wear at the table.")}
      </p>
    </div>
  );
}
