"use client";

import { useEffect, useState } from "react";
import { Cookie, KeyRound } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { DarbarShell } from "@/components/darbar/DarbarShell";
import { RoyalCard } from "@/components/darbar/RoyalCard";
import { RoyalCrest } from "@/components/darbar/RoyalCrest";
import { useDarbarSound } from "@/components/darbar/useDarbarSound";
import { getConsent, setConsent } from "@/lib/prefs";
import "@/components/site/site.css";

const ESSENTIAL = [
  ["Signing in", "Keeps you signed in. No script on the page can read it, and it is removed when you leave the palace.", "7 days"],
  ["Cookie choice", "Remembers the answer you gave here.", "1 year"],
];
const PREFERENCES = [
  ["Sound and motion", "Whether the chimes and the moving courtyard are on.", "1 year"],
  ["Codex bookmark", "The page you marked in the Royal Codex, and when you took the oath.", "1 year"],
  ["Tutorial", "Remembers that you have seen or skipped it, so it opens only once.", "1 year"],
  ["Returning visitor", "Plays a shorter entrance when you come back.", "1 year"],
];

function CookieList({ rows }: { rows: string[][] }) {
  return (
    <dl className="cookie-list">
      {rows.map(([name, use, life]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{use}</dd>
          <dd>{life}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function CookiesPage() {
  const { user, logout } = useAuth();
  const sound = useDarbarSound();
  const [keep, setKeep] = useState(false);
  useEffect(() => setKeep(getConsent() === "all"), []);

  return (
    <DarbarShell user={user} onLogout={logout} sound={sound}>
      <RoyalCrest title="Royal Seals" ribbon="The Cookies This Court Keeps" subline="No ads, no tracking" />
      <div className="darbar-page" style={{ maxWidth: 860 }}>
        <RoyalCard index={1} icon={<KeyRound className="w-6 h-6" />} title="Essential" subtitle="The game cannot work without these." headingId="essential-heading">
          <CookieList rows={ESSENTIAL} />
        </RoyalCard>
        <RoyalCard index={2} icon={<Cookie className="w-6 h-6" />} title="Preferences" subtitle="Yours to allow or refuse, at any time." headingId="preferences-heading">
          <CookieList rows={PREFERENCES} />
          <label htmlFor="keep-prefs" className="darbar-check darbar-check--row" style={{ marginTop: 14 }}>
            <input
              id="keep-prefs"
              type="checkbox"
              className="sr-only"
              checked={keep}
              onChange={(e) => {
                setKeep(e.target.checked);
                setConsent(e.target.checked ? "all" : "essential");
              }}
            />
            <span className="darbar-check-box" aria-hidden="true" />
            <span>
              Remember my preferences
              <span className="darbar-muted darbar-check-hint">When this is off, your settings last until you close the tab.</span>
            </span>
          </label>
        </RoyalCard>
      </div>
    </DarbarShell>
  );
}
