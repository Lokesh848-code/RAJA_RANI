import { useCallback, useEffect, useRef, useState } from "react";

/** The server forgets a page that has been silent for 12 seconds, so one lost call does no harm. */
const ASK_EVERY_MS = 3000;

interface Search {
  /** Leaves the queue. Resolves once the server knows. */
  stop: () => Promise<void>;
}

interface Handlers {
  onWaiting: (players: number) => void;
  onMatch: (roomCode: string) => void;
  onRefused: (reason: string) => void;
}

const post = (path: "join" | "cancel", groupSize: number) =>
  fetch(`/api/matchmaking/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ groupSize }),
    keepalive: path === "cancel", // still sent while the page is closing
  });

/** Waits in the queue: asks again and again until there is a table, a refusal, or `stop`. */
function search(groupSize: number, after: Promise<void> | undefined, on: Handlers): Search {
  let live = true;
  let wake = () => {};

  const leave = () => void post("cancel", groupSize).catch(() => {});
  const finish = () => {
    live = false;
    window.removeEventListener("pagehide", leave);
  };

  const ask = async () => {
    let res: Response;
    let data: any;
    try {
      res = await post("join", groupSize);
      data = await res.json();
    } catch {
      return; // offline, or the server is waking up: ask again
    }
    if (!live) return;
    if (res.ok && data.matched) {
      finish();
      on.onMatch(data.roomCode);
    } else if (res.ok) {
      on.onWaiting(data.status?.totalInQueue ?? 1);
    } else if (res.status < 500 && res.status !== 429) {
      finish();
      on.onRefused(data.error || "Matchmaking is not available right now");
    }
  };

  const asking = (async () => {
    await after;
    while (live) {
      await ask();
      if (!live) break;
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, ASK_EVERY_MS);
        wake = () => {
          clearTimeout(timer);
          resolve();
        };
      });
    }
  })();
  window.addEventListener("pagehide", leave);

  return {
    stop: async () => {
      if (!live) return;
      finish();
      wake();
      // The last question must be answered first, or it would put the player back in the queue
      await asking;
      await post("cancel", groupSize).catch(() => {});
    },
  };
}

/** Quick matchmaking for the lobby. Leaving the page leaves the queue. */
export function useMatchmaking({ onMatch, onRefused }: Pick<Handlers, "onMatch" | "onRefused">) {
  /** Court size being searched for, or null. */
  const [size, setSize] = useState<number | null>(null);
  const [waiting, setWaiting] = useState(1);
  /** A table is ready and the player is on their way to it. */
  const [found, setFound] = useState(false);
  const current = useRef<Search | null>(null);
  const handlers = useRef({ onMatch, onRefused });
  useEffect(() => {
    handlers.current = { onMatch, onRefused };
  });

  const stop = useCallback(async () => {
    const search = current.current;
    current.current = null;
    setSize(null);
    await search?.stop();
  }, []);

  const start = useCallback((groupSize: number) => {
    const before = current.current?.stop();
    setSize(groupSize);
    setWaiting(1);
    current.current = search(groupSize, before, {
      onWaiting: setWaiting,
      onMatch: (roomCode) => {
        setFound(true);
        handlers.current.onMatch(roomCode);
      },
      onRefused: (reason) => {
        setSize(null);
        handlers.current.onRefused(reason);
      },
    });
  }, []);

  useEffect(
    () => () => {
      void current.current?.stop();
      current.current = null;
    },
    []
  );

  return { size, waiting, found, start, stop };
}
