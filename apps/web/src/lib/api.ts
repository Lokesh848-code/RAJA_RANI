import { useSyncExternalStore } from "react";

// On free hosting the game server sleeps when nobody plays and needs about a minute to wake.
const NOTICE_AFTER_MS = 4000;
const RETRY_MS = 3000;
const GIVE_UP_MS = 100_000;

let slowCalls = 0;
const listeners = new Set<() => void>();
function countSlow(change: number) {
  slowCalls += change;
  listeners.forEach((notify) => notify());
}

/**
 * Calls the game server. While it is still waking, its host answers with a web page or a
 * gateway error instead of JSON, so the call has not reached the game yet and is sent again.
 */
export async function callServer(url: string, init?: RequestInit): Promise<Response> {
  const started = Date.now();
  let slow = false;
  const timer = window.setTimeout(() => {
    slow = true;
    countSlow(1);
  }, NOTICE_AFTER_MS);
  try {
    while (true) {
      const res = await fetch(url, init).catch(() => {
        throw new Error("Could not reach the court. Check your connection and try again.");
      });
      if (res.headers.get("content-type")?.includes("application/json")) return res;
      if (Date.now() - started > GIVE_UP_MS) throw new Error("The court is not answering. Please try again in a minute.");
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    }
  } finally {
    window.clearTimeout(timer);
    if (slow) countSlow(-1);
  }
}

/** True while a call has been waiting long enough that the server is probably waking. */
export function useServerWaking() {
  return useSyncExternalStore(
    (notify) => {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    () => slowCalls > 0,
    () => false
  );
}

export const WAKING_TEXT = "The court is waking up. This can take about a minute.";
