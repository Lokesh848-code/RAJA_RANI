"use client";

import { useEffect, useRef, useState } from "react";
import { Pencil } from "lucide-react";
import { avatarOf } from "@/components/avatar/PlayerAvatar";
import { useAuth } from "@/context/AuthContext";
import { RoyalButton } from "./RoyalButton";

/** The player's name as a heading, with a pencil that turns it into a small form. */
export function UsernameEditor() {
  const { user, refreshProfile } = useAuth();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const pencilRef = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);

  // Focus follows the form in and out
  useEffect(() => {
    if (editing) inputRef.current?.select();
    else if (wasEditing.current) pencilRef.current?.focus();
    wasEditing.current = editing;
  }, [editing]);

  if (!user) return null;

  const open = () => {
    setName(user.username);
    setError("");
    setSaved(false);
    setEditing(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const wanted = name.trim();
    if (wanted === user.username) return setEditing(false);
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/players/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        // A player who never chose a portrait is lent one by name. It stays theirs under the new one.
        body: JSON.stringify({ username: wanted, avatar: avatarOf(user) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setError(data.error || "Your name could not be saved. Please try again.");
        return;
      }
      await refreshProfile();
      setEditing(false);
      setSaved(true);
    } catch {
      setError("Your name could not be saved. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  if (!editing) {
    return (
      <>
        <div className="darbar-name">
          <h2 className="royal-card-title darbar-hero-name">{user.username}</h2>
          <button ref={pencilRef} type="button" className="darbar-name-edit" onClick={open} aria-label="Change your username" title="Change your username">
            <Pencil aria-hidden="true" />
          </button>
        </div>
        <p className={saved ? "darbar-name-note is-saved" : "sr-only"} role="status">
          {saved ? "Your new name is saved." : ""}
        </p>
      </>
    );
  }

  return (
    <form
      className="darbar-name-form"
      onSubmit={save}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !saving) setEditing(false);
      }}
    >
      <label htmlFor="username" className="darbar-label">
        Username
      </label>
      <input
        ref={inputRef}
        id="username"
        type="text"
        value={name}
        onChange={(e) => {
          setName(e.target.value);
          setError("");
        }}
        maxLength={20}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        aria-invalid={!!error}
        aria-describedby="username-note"
        className="darbar-input darbar-input--text"
      />
      <p id="username-note" className={`darbar-name-note ${error ? "is-error" : ""}`} role={error ? "alert" : undefined}>
        {error || "3 to 20 letters, numbers or underscores."}
      </p>
      <div className="darbar-name-actions">
        <RoyalButton type="submit" variant="decree" disabled={saving || name.trim().length < 3}>
          {saving ? "Saving…" : "Save"}
        </RoyalButton>
        <RoyalButton variant="seal" disabled={saving} onClick={() => setEditing(false)}>
          Cancel
        </RoyalButton>
      </div>
    </form>
  );
}
