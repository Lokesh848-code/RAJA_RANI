/**
 * Small display settings (sound, motion, reading position) kept in cookies.
 *
 * They are written to cookies only after the player accepts preference cookies.
 * Until then, or when only essential cookies are allowed, they last for the
 * visit in sessionStorage. The sign-in cookie is separate: the server sets it,
 * it is HttpOnly, and no script can read it.
 */
const CONSENT = "rr-consent";
const YEAR = 60 * 60 * 24 * 365;
export type Consent = "all" | "essential";
export const PREF_KEYS = ["rr-sound", "rr-motion", "rr-visited", "rr-bookmark", "rr-oath", "rr-tutorial"] as const;
export type PrefKey = (typeof PREF_KEYS)[number];
/** Fired when the choice changes, so the notice and the cookies page stay in step. */
export const CONSENT_EVENT = "rr-consent-change";

/** Where earlier versions of the game kept the same settings. */
const LEGACY: Record<PrefKey, string> = {
  "rr-sound": "darbar-sound",
  "rr-motion": "rr-motion",
  "rr-visited": "rr-visited",
  "rr-bookmark": "raja-rani:codex-bookmark",
  "rr-oath": "raja-rani:codex-oath",
  "rr-tutorial": "rr-tutorial",
};

function readCookie(name: string): string | null {
  const hit = document.cookie.split("; ").find((c) => c.startsWith(`${name}=`));
  return hit ? decodeURIComponent(hit.slice(name.length + 1)) : null;
}

function writeCookie(name: string, value: string | null) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${name}=${encodeURIComponent(value ?? "")}; Path=/; Max-Age=${value === null ? 0 : YEAR}; SameSite=Lax${secure}`;
}

/** Storage can be blocked by the browser; settings are never worth an error. */
function quiet<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

export function getConsent(): Consent | null {
  return quiet(() => {
    const v = readCookie(CONSENT);
    return v === "all" || v === "essential" ? v : null;
  }, null);
}

export function setConsent(choice: Consent) {
  quiet(() => {
    const current = PREF_KEYS.map((k) => [k, getPref(k)] as const);
    writeCookie(CONSENT, choice);
    for (const [key, value] of current) {
      writeCookie(key, choice === "all" ? value : null);
      localStorage.removeItem(LEGACY[key]);
      if (choice === "essential" && value !== null) sessionStorage.setItem(key, value);
    }
  }, undefined);
  window.dispatchEvent(new Event(CONSENT_EVENT));
}

export function getPref(key: PrefKey): string | null {
  return quiet(() => readCookie(key) ?? sessionStorage.getItem(key) ?? localStorage.getItem(LEGACY[key]), null);
}

export function setPref(key: PrefKey, value: string | null) {
  quiet(() => {
    localStorage.removeItem(LEGACY[key]);
    if (getConsent() === "all") writeCookie(key, value);
    else if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
  }, undefined);
}
