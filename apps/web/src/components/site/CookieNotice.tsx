"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CONSENT_EVENT, getConsent, setConsent } from "@/lib/prefs";
import "./site.css";

/** Asks once. It waits outside the match, so nothing ever covers the table. */
export function CookieNotice() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const sync = () => setOpen(getConsent() === null);
    sync();
    window.addEventListener(CONSENT_EVENT, sync);
    return () => window.removeEventListener(CONSENT_EVENT, sync);
  }, []);

  if (!open || pathname.startsWith("/game/") || pathname === "/tutorial" || pathname === "/cookies") return null;

  return (
    <aside className={`cookie-notice ${pathname === "/lobby" ? "cookie-notice--low" : ""}`} aria-labelledby="cookie-notice-title">
      <div>
        <h2 id="cookie-notice-title">A word on cookies</h2>
        <p>
          One keeps you signed in. A few more can remember your sound, motion, reading page and tutorial. None are for ads or tracking.{" "}
          <Link href="/cookies">See the list</Link>
        </p>
      </div>
      <div className="cookie-notice-actions">
        <button type="button" onClick={() => setConsent("essential")}>
          Essential only
        </button>
        <button type="button" className="is-gold" onClick={() => setConsent("all")}>
          Accept all
        </button>
      </div>
    </aside>
  );
}
