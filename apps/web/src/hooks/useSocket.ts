"use client";

import { useEffect, useState } from "react";
import type { Socket } from "socket.io-client";
import { useAuth } from "@/context/AuthContext";
import { ServerToClientEvents, ClientToServerEvents } from "@raja-rani/shared";

type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socketInstance: GameSocket | null = null;
let socketUserId: string | null = null;

/**
 * Where the realtime server lives.
 * - NEXT_PUBLIC_SOCKET_URL wins (e.g. https://api.example.com, or "/" for same origin behind a proxy)
 * - otherwise the current host on port 4000, matching the page's protocol
 */
function resolveSocketUrl(): string | undefined {
  const configured = process.env.NEXT_PUBLIC_SOCKET_URL;
  if (configured === "/" || configured === "same-origin") return undefined; // same origin
  if (configured) return configured;
  const { protocol, hostname } = window.location;
  return `${protocol}//${hostname || "localhost"}:4000`;
}

/**
 * The realtime server may be on another domain, where the session cookie is not
 * sent. So each connection (and reconnection) asks the API for a one-time ticket.
 */
async function connectionAuth(cb: (data: { ticket?: string }) => void) {
  try {
    const res = await fetch("/api/auth/socket-ticket", { method: "POST" });
    const data = await res.json();
    cb({ ticket: data.ticket });
  } catch {
    cb({}); // the server refuses, and the next attempt asks again
  }
}

export function useSocket() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [socket, setSocket] = useState<GameSocket | null>(socketInstance);
  const [connected, setConnected] = useState(socketInstance?.connected ?? false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    if (!userId) {
      if (socketInstance) {
        socketInstance.disconnect();
        socketInstance = null;
        socketUserId = null;
      }
      setSocket(null);
      setConnected(false);
      return;
    }

    // A different login needs a fresh, re-authenticated connection
    if (socketInstance && socketUserId !== userId) {
      socketInstance.disconnect();
      socketInstance = null;
    }

    let isMounted = true;
    let retry: number | undefined;
    const onConnect = () => isMounted && setConnected(true);
    // Socket.IO stops retrying when the server refuses a connection; a ticket may
    // simply have run out, so try once more with a fresh one.
    const onRefused = () => {
      if (!isMounted || socketInstance?.active) return;
      window.clearTimeout(retry);
      retry = window.setTimeout(() => socketInstance?.connect(), 3000);
    };
    const onDisconnect = () => isMounted && setConnected(false);

    const attach = (instance: GameSocket) => {
      instance.on("connect", onConnect);
      instance.on("disconnect", onDisconnect);
      instance.on("connect_error", onRefused);
      setSocket(instance);
      setConnected(instance.connected);
    };

    if (socketInstance) {
      attach(socketInstance);
    } else {
      import("socket.io-client").then(({ io }) => {
        if (!isMounted) return;
        if (!socketInstance) {
          const url = resolveSocketUrl();
          const opts = {
            auth: connectionAuth,
            transports: ["websocket", "polling"],
            withCredentials: true,
            reconnection: true,
            reconnectionDelay: 800,
            reconnectionDelayMax: 6000,
          };
          socketInstance = (url ? io(url, opts) : io(opts)) as GameSocket;
          socketUserId = userId;
        }
        attach(socketInstance);
      });
    }

    return () => {
      isMounted = false;
      window.clearTimeout(retry);
      socketInstance?.off("connect", onConnect);
      socketInstance?.off("disconnect", onDisconnect);
      socketInstance?.off("connect_error", onRefused);
    };
  }, [userId]);

  return { socket, connected };
}
